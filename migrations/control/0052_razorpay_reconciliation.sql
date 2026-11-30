-- Recovery is read-only at Razorpay. Every known object is scoped to its merchant and tenant.
CREATE TABLE IF NOT EXISTS razorpay_reconcile_jobs (
 kind TEXT NOT NULL CHECK(kind IN('topup','subscription','refund')),
 object_id TEXT NOT NULL CHECK(length(object_id)=36),
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 account_id TEXT NOT NULL CHECK(length(account_id) BETWEEN 8 AND 80 AND substr(account_id,1,4)='acc_'),
 due_ms INTEGER CHECK(due_ms IS NULL OR (typeof(due_ms)='integer' AND due_ms>=0)),
 generation INTEGER NOT NULL DEFAULT 0 CHECK(typeof(generation)='integer' AND generation>=0),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(typeof(attempts)='integer' AND attempts>=0),
 lease_id TEXT CHECK(lease_id IS NULL OR length(lease_id)=36),
 lease_until INTEGER,
 last_outcome TEXT CHECK(last_outcome IS NULL OR last_outcome IN('waiting','recovered','retry','review_required','pending_credits')),
 checked_ms INTEGER CHECK(checked_ms IS NULL OR (typeof(checked_ms)='integer' AND checked_ms>=0)),
 PRIMARY KEY(kind,object_id),
 CHECK((lease_id IS NULL AND lease_until IS NULL) OR (lease_id IS NOT NULL AND typeof(lease_until)='integer' AND lease_until>0))
);
CREATE INDEX IF NOT EXISTS idx_razorpay_reconcile_due ON razorpay_reconcile_jobs(account_id,due_ms,kind,object_id);
CREATE TRIGGER IF NOT EXISTS trg_razorpay_reconcile_insert BEFORE INSERT ON razorpay_reconcile_jobs
 WHEN NOT (
 (NEW.kind='topup' AND EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=NEW.object_id AND p.tenant_id=NEW.tenant_id AND p.account_id=NEW.account_id))
 OR (NEW.kind='subscription' AND EXISTS(SELECT 1 FROM razorpay_subscriptions p WHERE p.id=NEW.object_id AND p.tenant_id=NEW.tenant_id AND p.account_id=NEW.account_id AND p.provider_id IS NOT NULL))
 OR (NEW.kind='refund' AND EXISTS(SELECT 1 FROM tenant_credit_purchases p WHERE p.id=NEW.object_id AND p.tenant_id=NEW.tenant_id AND p.actor='system:razorpay' AND (
 EXISTS(SELECT 1 FROM razorpay_topup_links t WHERE t.topup_id=p.id AND t.tenant_id=p.tenant_id AND t.account_id=NEW.account_id AND t.state='credited' AND p.receipt_ref='RAZORPAY:'||upper(t.payment_id))
 OR EXISTS(SELECT 1 FROM razorpay_subscription_charges c JOIN razorpay_subscriptions s ON s.id=c.subscription_id AND s.tenant_id=c.tenant_id WHERE c.id=p.id AND c.tenant_id=p.tenant_id AND s.account_id=NEW.account_id AND c.state='credited' AND p.receipt_ref='RAZORPAY:'||upper(c.payment_id))))))
 BEGIN SELECT RAISE(ABORT,'invalid reconciliation identity'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_reconcile_update BEFORE UPDATE ON razorpay_reconcile_jobs
 WHEN NEW.kind<>OLD.kind OR NEW.object_id<>OLD.object_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.account_id<>OLD.account_id OR NEW.generation<OLD.generation
 BEGIN SELECT RAISE(ABORT,'immutable reconciliation identity'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_reconcile_delete BEFORE DELETE ON razorpay_reconcile_jobs
 BEGIN SELECT RAISE(ABORT,'immutable reconciliation identity'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_reconcile_topup AFTER INSERT ON razorpay_topup_links
 BEGIN
 INSERT INTO razorpay_reconcile_jobs(kind,object_id,tenant_id,account_id,due_ms) VALUES('topup',NEW.topup_id,NEW.tenant_id,NEW.account_id,CAST(strftime('%s',NEW.created_at) AS INTEGER)*1000+300000);
 END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_reconcile_subscription AFTER UPDATE ON razorpay_subscriptions
 WHEN OLD.provider_id IS NULL AND NEW.provider_id IS NOT NULL
 BEGIN
 INSERT INTO razorpay_reconcile_jobs(kind,object_id,tenant_id,account_id,due_ms) VALUES('subscription',NEW.id,NEW.tenant_id,NEW.account_id,CAST(strftime('%s',NEW.checked_at) AS INTEGER)*1000+300000);
 END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_reconcile_refund AFTER INSERT ON razorpay_refund_recoveries
 BEGIN
 INSERT INTO razorpay_reconcile_jobs(kind,object_id,tenant_id,account_id,due_ms) VALUES('refund',NEW.purchase_id,NEW.tenant_id,NEW.account_id,CAST(strftime('%s',NEW.verified_at) AS INTEGER)*1000+300000)
 ON CONFLICT(kind,object_id) DO UPDATE SET due_ms=MIN(COALESCE(due_ms,excluded.due_ms),excluded.due_ms),generation=generation+1,attempts=0;
 END;
INSERT INTO razorpay_reconcile_jobs(kind,object_id,tenant_id,account_id,due_ms)
 SELECT 'topup',topup_id,tenant_id,account_id,0 FROM razorpay_topup_links WHERE state IN('creating','ready','captured') ON CONFLICT DO NOTHING;
INSERT INTO razorpay_reconcile_jobs(kind,object_id,tenant_id,account_id,due_ms)
 SELECT 'subscription',id,tenant_id,account_id,0 FROM razorpay_subscriptions WHERE provider_id IS NOT NULL ON CONFLICT DO NOTHING;
INSERT INTO razorpay_reconcile_jobs(kind,object_id,tenant_id,account_id,due_ms)
 SELECT 'refund',purchase_id,tenant_id,account_id,0 FROM razorpay_refund_recoveries WHERE state='verified' ON CONFLICT DO NOTHING;

-- Recurring payments have the same signed adjustment history as one-time links.
CREATE TABLE IF NOT EXISTS razorpay_subscription_adjustment_events (
 account_id TEXT NOT NULL,
 event_digest TEXT NOT NULL CHECK(length(event_digest)=64 AND event_digest NOT GLOB '*[^0-9a-f]*'),
 charge_id TEXT NOT NULL REFERENCES razorpay_subscription_charges(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 payment_id TEXT NOT NULL CHECK(substr(payment_id,1,4)='pay_'),
 object_id TEXT NOT NULL CHECK(length(object_id) BETWEEN 6 AND 80),
 kind TEXT NOT NULL CHECK(kind IN('refund.created','refund.processed','refund.failed','refund.speed_changed','payment.dispute.created','payment.dispute.won','payment.dispute.lost','payment.dispute.closed','payment.dispute.under_review','payment.dispute.action_required')),
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise>0 AND amount_paise<=1000000000),
 provider_created_at INTEGER NOT NULL CHECK(typeof(provider_created_at)='integer' AND provider_created_at>0),
 received_at TEXT NOT NULL,
 PRIMARY KEY(account_id,event_digest)
);
CREATE INDEX IF NOT EXISTS idx_razorpay_subscription_adjustments ON razorpay_subscription_adjustment_events(tenant_id,charge_id,provider_created_at DESC,event_digest);
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_adjustment_insert BEFORE INSERT ON razorpay_subscription_adjustment_events
 WHEN NOT EXISTS(SELECT 1 FROM razorpay_subscription_charges c JOIN razorpay_subscriptions s ON s.id=c.subscription_id AND s.tenant_id=c.tenant_id WHERE c.id=NEW.charge_id AND c.tenant_id=NEW.tenant_id AND s.account_id=NEW.account_id AND c.payment_id=NEW.payment_id AND NEW.amount_paise<=c.amount_paise)
 OR (NEW.kind LIKE 'refund.%' AND substr(NEW.object_id,1,5)<>'rfnd_')
 OR (NEW.kind LIKE 'payment.dispute.%' AND substr(NEW.object_id,1,5)<>'disp_')
 BEGIN SELECT RAISE(ABORT,'invalid recurring adjustment identity'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_adjustment_update BEFORE UPDATE ON razorpay_subscription_adjustment_events BEGIN SELECT RAISE(ABORT,'immutable recurring adjustment'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_adjustment_delete BEFORE DELETE ON razorpay_subscription_adjustment_events BEGIN SELECT RAISE(ABORT,'immutable recurring adjustment'); END;
