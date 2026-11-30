-- Immutable, minimal signed post-payment evidence. No credit or provider mutation.
CREATE TABLE IF NOT EXISTS razorpay_adjustment_events (
 account_id TEXT NOT NULL,
 event_digest TEXT NOT NULL CHECK(length(event_digest)=64 AND event_digest NOT GLOB '*[^0-9a-f]*'),
 topup_id TEXT NOT NULL REFERENCES razorpay_topup_links(topup_id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 payment_id TEXT NOT NULL CHECK(length(payment_id) BETWEEN 5 AND 80 AND substr(payment_id,1,4)='pay_'),
 object_id TEXT NOT NULL CHECK(length(object_id) BETWEEN 6 AND 80),
 kind TEXT NOT NULL CHECK(kind IN ('refund.created','refund.processed','refund.failed','refund.speed_changed','payment.dispute.created','payment.dispute.won','payment.dispute.lost','payment.dispute.closed','payment.dispute.under_review','payment.dispute.action_required')),
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise>0 AND amount_paise<=1000000000),
 provider_created_at INTEGER NOT NULL CHECK(typeof(provider_created_at)='integer' AND provider_created_at>0),
 received_at TEXT NOT NULL,
 PRIMARY KEY(account_id,event_digest)
);
CREATE INDEX IF NOT EXISTS idx_razorpay_adjustment_topup ON razorpay_adjustment_events(tenant_id,topup_id,provider_created_at DESC,event_digest);
CREATE TRIGGER IF NOT EXISTS trg_razorpay_adjustment_insert BEFORE INSERT ON razorpay_adjustment_events
 WHEN NOT EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=NEW.topup_id AND p.tenant_id=NEW.tenant_id AND p.account_id=NEW.account_id AND p.payment_id=NEW.payment_id AND p.state IN('captured','credited') AND NEW.amount_paise<=p.amount_paise)
 OR (NEW.kind LIKE 'refund.%' AND substr(NEW.object_id,1,5)<>'rfnd_')
 OR (NEW.kind LIKE 'payment.dispute.%' AND substr(NEW.object_id,1,5)<>'disp_')
 BEGIN SELECT RAISE(ABORT,'invalid adjustment event identity'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_adjustment_update BEFORE UPDATE ON razorpay_adjustment_events
 BEGIN SELECT RAISE(ABORT,'immutable adjustment event'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_adjustment_delete BEFORE DELETE ON razorpay_adjustment_events
 BEGIN SELECT RAISE(ABORT,'immutable adjustment event'); END;
