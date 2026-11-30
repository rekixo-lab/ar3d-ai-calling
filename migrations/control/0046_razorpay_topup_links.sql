-- Calling Control only. No payment API, no live credentials, no new credits.
-- Reserved, disabled audit identity. It can never be used for login.
INSERT OR IGNORE INTO human_users(id,email,password_salt,password_hash,password_iterations,global_role,status,created_at,updated_at)
 VALUES('system:razorpay','razorpay-system@ar3d.invalid','disabled','disabled',200000,'user','disabled','2026-11-30T00:00:00.000Z','2026-11-30T00:00:00.000Z');
CREATE TRIGGER IF NOT EXISTS trg_razorpay_actor_update BEFORE UPDATE ON human_users
 WHEN OLD.id='system:razorpay' OR NEW.id='system:razorpay' BEGIN SELECT RAISE(ABORT,'immutable payment audit identity'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_actor_delete BEFORE DELETE ON human_users
 WHEN OLD.id='system:razorpay' BEGIN SELECT RAISE(ABORT,'immutable payment audit identity'); END;
CREATE TABLE IF NOT EXISTS razorpay_topup_links (
 topup_id TEXT NOT NULL PRIMARY KEY REFERENCES tenant_credit_topups(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 account_id TEXT NOT NULL CHECK(length(account_id) BETWEEN 8 AND 80),
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise BETWEEN 1 AND 1000000000),
 purchased_seconds INTEGER NOT NULL CHECK(typeof(purchased_seconds)='integer' AND purchased_seconds BETWEEN 60 AND 6000000 AND purchased_seconds%60=0),
 expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>0),
 created_at TEXT NOT NULL,
 created_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 state TEXT NOT NULL DEFAULT 'creating' CHECK(state IN('creating','ready','captured','credited','closed')),
 link_id TEXT UNIQUE CHECK(length(link_id) BETWEEN 7 AND 80),
 checkout_url TEXT CHECK(length(checkout_url)<=200 AND checkout_url LIKE 'https://rzp.io/%'),
 payment_id TEXT UNIQUE CHECK(length(payment_id) BETWEEN 7 AND 80),
 order_id TEXT UNIQUE CHECK(length(order_id) BETWEEN 9 AND 80),
 paid_at TEXT,
 verified_at TEXT,
 credited_at TEXT,
 closed_at TEXT,
 CHECK((link_id IS NULL AND checkout_url IS NULL) OR (link_id IS NOT NULL AND checkout_url IS NOT NULL)),
 CHECK((payment_id IS NULL AND order_id IS NULL AND paid_at IS NULL AND verified_at IS NULL)
 OR (payment_id IS NOT NULL AND order_id IS NOT NULL AND paid_at IS NOT NULL AND verified_at IS NOT NULL AND verified_at>=paid_at)),
 CHECK((state='creating' AND link_id IS NULL AND payment_id IS NULL AND credited_at IS NULL AND closed_at IS NULL)
 OR (state='ready' AND link_id IS NOT NULL AND payment_id IS NULL AND credited_at IS NULL AND closed_at IS NULL)
 OR (state='captured' AND link_id IS NOT NULL AND payment_id IS NOT NULL AND credited_at IS NULL AND closed_at IS NULL)
 OR (state='credited' AND link_id IS NOT NULL AND payment_id IS NOT NULL AND credited_at IS NOT NULL AND credited_at>=verified_at AND closed_at IS NULL)
 OR (state='closed' AND link_id IS NOT NULL AND payment_id IS NULL AND credited_at IS NULL AND closed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_razorpay_topup_company ON razorpay_topup_links(tenant_id,state,created_at);
CREATE TRIGGER IF NOT EXISTS trg_razorpay_link_insert BEFORE INSERT ON razorpay_topup_links
 WHEN NEW.state<>'creating' OR NOT EXISTS(
 SELECT 1 FROM tenant_credit_topups q JOIN tenants t ON t.id=q.tenant_id
 WHERE q.id=NEW.topup_id AND q.tenant_id=NEW.tenant_id AND q.state='quoted'
 AND q.quoted_paise=NEW.amount_paise AND q.requested_seconds=NEW.purchased_seconds
 AND NEW.created_at>=q.quoted_at AND NEW.created_at<q.quote_expires_at
 AND NEW.expires_at=CAST(strftime('%s',q.quote_expires_at) AS INTEGER)
 AND t.status IN('active','trial'))
 BEGIN SELECT RAISE(ABORT,'invalid Razorpay checkout claim'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_link_transition BEFORE UPDATE ON razorpay_topup_links
 WHEN NEW.topup_id<>OLD.topup_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.account_id<>OLD.account_id
 OR NEW.amount_paise<>OLD.amount_paise OR NEW.purchased_seconds<>OLD.purchased_seconds
 OR NEW.expires_at<>OLD.expires_at OR NEW.created_at<>OLD.created_at OR NEW.created_by<>OLD.created_by
 OR (OLD.state<>'creating' AND (NEW.link_id IS NOT OLD.link_id OR NEW.checkout_url IS NOT OLD.checkout_url))
 OR (NOT(OLD.state='ready' AND NEW.state='captured') AND
 (NEW.payment_id IS NOT OLD.payment_id OR NEW.order_id IS NOT OLD.order_id OR NEW.paid_at IS NOT OLD.paid_at OR NEW.verified_at IS NOT OLD.verified_at))
 OR NOT((OLD.state='creating' AND NEW.state='ready') OR (OLD.state='ready' AND NEW.state IN('captured','closed')) OR (OLD.state='captured' AND NEW.state='credited'))
 OR (NEW.state='captured' AND NOT EXISTS(SELECT 1 FROM tenant_credit_topups q WHERE q.id=NEW.topup_id AND q.tenant_id=NEW.tenant_id AND q.state='quoted' AND NEW.paid_at>=q.quoted_at AND NEW.paid_at<q.quote_expires_at))
 BEGIN SELECT RAISE(ABORT,'invalid Razorpay link transition'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_link_delete BEFORE DELETE ON razorpay_topup_links
 BEGIN SELECT RAISE(ABORT,'immutable Razorpay payment history'); END;
-- Once a hosted link is claimed, do not allow a second payment path on the same
-- quote, even after an uncertain provider response. Only a verified unpaid
-- terminal link can be cancelled. The paid transition belongs to the system.
CREATE TRIGGER IF NOT EXISTS trg_razorpay_topup_guard BEFORE UPDATE ON tenant_credit_topups
 WHEN OLD.state='quoted' AND (
 (NEW.state='submitted' AND (NEW.receipt_ref LIKE 'RAZORPAY:%' OR upper(substr(NEW.receipt_ref,1,4))='PAY_' OR EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=OLD.id))
 AND NOT EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=OLD.id AND p.tenant_id=OLD.tenant_id AND p.state='credited'
 AND NEW.submitted_by='system:razorpay' AND NEW.receipt_ref='RAZORPAY:'||upper(p.payment_id) AND NEW.submitted_at=p.paid_at))
 OR (NEW.state='cancelled' AND EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=OLD.id AND p.state<>'closed')))
 BEGIN SELECT RAISE(ABORT,'Razorpay checkout owns this quote'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_purchase_guard BEFORE INSERT ON tenant_credit_purchases
 WHEN (NEW.receipt_ref LIKE 'RAZORPAY:%' OR upper(substr(NEW.receipt_ref,1,4))='PAY_' OR NEW.actor='system:razorpay' OR EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=NEW.id))
 AND NOT EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=NEW.id AND p.tenant_id=NEW.tenant_id AND p.state='credited'
 AND NEW.actor='system:razorpay' AND NEW.receipt_ref='RAZORPAY:'||upper(p.payment_id) AND NEW.paid_paise=p.amount_paise
 AND NEW.purchased_seconds=p.purchased_seconds AND NEW.created_at=p.credited_at)
 BEGIN SELECT RAISE(ABORT,'unverified Razorpay purchase'); END;
-- A single state transition grants exactly the immutable quoted credits.
-- Existing purchase triggers enforce wallet bounds and tenant status, allocate
-- minutes and close the original top-up. Any failure rolls back this transition.
CREATE TRIGGER IF NOT EXISTS trg_razorpay_credit AFTER UPDATE ON razorpay_topup_links
 WHEN OLD.state='captured' AND NEW.state='credited'
 BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM human_users WHERE id='system:razorpay' AND status='disabled' AND global_role='user') THEN RAISE(ABORT,'payment audit identity unavailable') END;
 -- An earlier externally recorded payment may use the raw gateway ID.
 SELECT CASE WHEN EXISTS(SELECT 1 FROM tenant_credit_purchases WHERE receipt_ref=upper(NEW.payment_id)) THEN RAISE(ABORT,'legacy Razorpay receipt requires reconciliation') END;
 UPDATE tenant_credit_topups SET state='submitted',receipt_ref='RAZORPAY:'||upper(NEW.payment_id),submitted_by='system:razorpay',submitted_at=NEW.paid_at
 WHERE id=NEW.topup_id AND tenant_id=NEW.tenant_id AND state='quoted' AND quoted_paise=NEW.amount_paise AND requested_seconds=NEW.purchased_seconds;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'Razorpay quote changed') END;
 INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at)
 VALUES(NEW.topup_id,NEW.tenant_id,'RAZORPAY:'||upper(NEW.payment_id),NEW.amount_paise,NEW.purchased_seconds,
 COALESCE((SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=NEW.tenant_id ORDER BY sequence DESC LIMIT 1),0),'system:razorpay',NEW.credited_at);
 END;
