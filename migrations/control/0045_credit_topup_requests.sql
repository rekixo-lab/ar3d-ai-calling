-- Isolated Calling Control. No seed, payment collection, or provider activation.
-- Each externally verified top-up uses the existing immutable credit purchase ledger.
CREATE TABLE IF NOT EXISTS tenant_credit_topups (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 requested_seconds INTEGER NOT NULL CHECK(typeof(requested_seconds)='integer' AND requested_seconds BETWEEN 60 AND 6000000 AND requested_seconds%60=0),
 requested_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 requested_at TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'requested' CHECK(state IN('requested','quoted','submitted','credited','cancelled','rejected')),
 quoted_paise INTEGER CHECK(quoted_paise IS NULL OR (typeof(quoted_paise)='integer' AND quoted_paise BETWEEN 1 AND 1000000000)),
 quoted_by TEXT REFERENCES human_users(id) ON DELETE RESTRICT,
 quoted_at TEXT,
 quote_expires_at TEXT,
 receipt_ref TEXT COLLATE NOCASE CHECK(length(receipt_ref) BETWEEN 4 AND 120),
 submitted_by TEXT REFERENCES human_users(id) ON DELETE RESTRICT,
 submitted_at TEXT,
 closed_by TEXT REFERENCES human_users(id) ON DELETE RESTRICT,
 closed_at TEXT,
 close_reason TEXT CHECK(length(close_reason) BETWEEN 10 AND 200),
 CHECK((quoted_paise IS NULL AND quoted_by IS NULL AND quoted_at IS NULL AND quote_expires_at IS NULL)
 OR (quoted_paise IS NOT NULL AND quoted_by IS NOT NULL AND quoted_at IS NOT NULL AND quote_expires_at IS NOT NULL AND quoted_at>=requested_at AND quote_expires_at>quoted_at)),
 CHECK((receipt_ref IS NULL AND submitted_by IS NULL AND submitted_at IS NULL)
 OR (receipt_ref IS NOT NULL AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL AND quoted_at IS NOT NULL AND submitted_at>=quoted_at AND submitted_at<quote_expires_at)),
 CHECK((closed_by IS NULL AND closed_at IS NULL AND close_reason IS NULL)
 OR (closed_by IS NOT NULL AND closed_at IS NOT NULL AND close_reason IS NOT NULL AND closed_at>=COALESCE(submitted_at,quoted_at,requested_at))),
 CHECK((state='requested' AND quoted_paise IS NULL AND receipt_ref IS NULL AND closed_at IS NULL)
 OR (state='quoted' AND quoted_paise IS NOT NULL AND receipt_ref IS NULL AND closed_at IS NULL)
 OR (state='submitted' AND quoted_paise IS NOT NULL AND receipt_ref IS NOT NULL AND closed_at IS NULL)
 OR (state='cancelled' AND receipt_ref IS NULL AND closed_at IS NOT NULL)
 OR (state IN('credited','rejected') AND quoted_paise IS NOT NULL AND receipt_ref IS NOT NULL AND closed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_topup_one_open ON tenant_credit_topups(tenant_id) WHERE state IN('requested','quoted','submitted');
CREATE INDEX IF NOT EXISTS idx_topup_history ON tenant_credit_topups(tenant_id,requested_at DESC,id);
CREATE INDEX IF NOT EXISTS idx_topup_receipt ON tenant_credit_topups(tenant_id,receipt_ref) WHERE state='submitted';
CREATE TRIGGER IF NOT EXISTS trg_topup_insert BEFORE INSERT ON tenant_credit_topups
 WHEN NEW.state<>'requested' OR EXISTS(SELECT 1 FROM tenant_credit_purchases p WHERE p.id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'invalid top-up request'); END;
CREATE TRIGGER IF NOT EXISTS trg_topup_transition BEFORE UPDATE ON tenant_credit_topups
 WHEN NEW.id<>OLD.id OR NEW.tenant_id<>OLD.tenant_id OR NEW.requested_seconds<>OLD.requested_seconds OR NEW.requested_by<>OLD.requested_by OR NEW.requested_at<>OLD.requested_at
 OR (NOT(OLD.state='requested' AND NEW.state='quoted') AND (NEW.quoted_paise IS NOT OLD.quoted_paise OR NEW.quoted_by IS NOT OLD.quoted_by OR NEW.quoted_at IS NOT OLD.quoted_at OR NEW.quote_expires_at IS NOT OLD.quote_expires_at))
 OR (NOT(OLD.state='quoted' AND NEW.state='submitted') AND (NEW.receipt_ref IS NOT OLD.receipt_ref OR NEW.submitted_by IS NOT OLD.submitted_by OR NEW.submitted_at IS NOT OLD.submitted_at))
 OR NOT((OLD.state='requested' AND NEW.state IN('quoted','cancelled')) OR (OLD.state='quoted' AND NEW.state IN('submitted','cancelled')) OR (OLD.state='submitted' AND NEW.state IN('credited','rejected')))
 OR (NEW.state='submitted' AND EXISTS(SELECT 1 FROM tenant_credit_purchases p WHERE p.id=NEW.id))
 OR (NEW.state='credited' AND NOT EXISTS(SELECT 1 FROM tenant_credit_purchases p WHERE p.id=NEW.id AND p.tenant_id=NEW.tenant_id AND p.receipt_ref=NEW.receipt_ref AND p.paid_paise=NEW.quoted_paise AND p.purchased_seconds=NEW.requested_seconds AND p.actor=NEW.closed_by AND p.created_at=NEW.closed_at))
 BEGIN SELECT RAISE(ABORT,'invalid top-up transition'); END;
CREATE TRIGGER IF NOT EXISTS trg_topup_no_delete BEFORE DELETE ON tenant_credit_topups
 BEGIN SELECT RAISE(ABORT,'immutable top-up history'); END;
-- Unverified claims must never reserve a global bank reference or let a
-- tenant probe another tenant's paid receipts. Global uniqueness belongs to
-- tenant_credit_purchases. The old manual purchase entry point must respect
-- an open claim for the SAME company and must not reuse a top-up ID.
CREATE TRIGGER IF NOT EXISTS trg_topup_purchase_guard BEFORE INSERT ON tenant_credit_purchases
 WHEN EXISTS(SELECT 1 FROM tenant_credit_topups q WHERE (q.id=NEW.id OR (q.tenant_id=NEW.tenant_id AND q.state='submitted' AND q.receipt_ref=NEW.receipt_ref))
 AND NOT(q.id=NEW.id AND q.tenant_id=NEW.tenant_id AND q.state='submitted' AND q.receipt_ref=NEW.receipt_ref
 AND q.quoted_paise=NEW.paid_paise AND q.requested_seconds=NEW.purchased_seconds AND NEW.created_at>=q.submitted_at))
 BEGIN SELECT RAISE(ABORT,'top-up receipt reserved or scope changed'); END;
CREATE TRIGGER IF NOT EXISTS trg_topup_purchase_close AFTER INSERT ON tenant_credit_purchases
 WHEN EXISTS(SELECT 1 FROM tenant_credit_topups WHERE id=NEW.id AND state='submitted')
 BEGIN
 UPDATE tenant_credit_topups SET state='credited',closed_by=NEW.actor,closed_at=NEW.created_at,close_reason='External payment confirmed by operator' WHERE id=NEW.id AND state='submitted';
 END;
