-- Recurring credit subscriptions. No seeded plans, live activation, or provider calls.
CREATE TABLE IF NOT EXISTS razorpay_subscriptions (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 plan_id TEXT NOT NULL REFERENCES razorpay_monthly_plans(id) ON DELETE RESTRICT,
 account_id TEXT NOT NULL,
 provider_plan_id TEXT NOT NULL,
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise BETWEEN 100 AND 1000000000),
 purchased_seconds INTEGER NOT NULL CHECK(typeof(purchased_seconds)='integer' AND purchased_seconds BETWEEN 60 AND 6000000 AND purchased_seconds%60=0),
 total_count INTEGER NOT NULL CHECK(typeof(total_count)='integer' AND total_count BETWEEN 1 AND 12),
 created_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>0),
 provider_id TEXT UNIQUE CHECK(provider_id IS NULL OR substr(provider_id,1,4)='sub_'),
 checkout_url TEXT CHECK(checkout_url IS NULL OR (length(checkout_url)<=200 AND checkout_url LIKE 'https://rzp.io/%')),
 status TEXT NOT NULL DEFAULT 'creating' CHECK(status IN('creating','created','authenticated','active','pending','halted','paused','cancelled','completed','expired')),
 cancel_requested_at TEXT,
 checked_at TEXT,
 CHECK((status='creating' AND provider_id IS NULL AND checked_at IS NULL) OR (status<>'creating' AND provider_id IS NOT NULL AND checked_at IS NOT NULL)),
 CHECK(cancel_requested_at IS NULL OR provider_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_razorpay_subscription_one_open ON razorpay_subscriptions(tenant_id) WHERE status NOT IN('cancelled','completed','expired');
CREATE INDEX IF NOT EXISTS idx_razorpay_subscription_tenant ON razorpay_subscriptions(tenant_id,created_at DESC,id);
CREATE TABLE IF NOT EXISTS razorpay_subscription_charges (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 subscription_id TEXT NOT NULL REFERENCES razorpay_subscriptions(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 invoice_id TEXT UNIQUE NOT NULL CHECK(substr(invoice_id,1,4)='inv_'),
 payment_id TEXT UNIQUE COLLATE NOCASE NOT NULL CHECK(substr(payment_id,1,4)='pay_'),
 order_id TEXT UNIQUE NOT NULL CHECK(substr(order_id,1,6)='order_'),
 billing_start INTEGER NOT NULL CHECK(typeof(billing_start)='integer' AND billing_start>0),
 billing_end INTEGER NOT NULL CHECK(typeof(billing_end)='integer' AND billing_end>billing_start),
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise BETWEEN 100 AND 1000000000),
 purchased_seconds INTEGER NOT NULL CHECK(typeof(purchased_seconds)='integer' AND purchased_seconds BETWEEN 60 AND 6000000 AND purchased_seconds%60=0),
 paid_at TEXT NOT NULL,
 verified_at TEXT NOT NULL CHECK(verified_at>=paid_at),
 state TEXT NOT NULL DEFAULT 'captured' CHECK(state IN('captured','credited')),
 credited_at TEXT,
 UNIQUE(subscription_id,billing_start),
 CHECK((state='captured' AND credited_at IS NULL) OR (state='credited' AND credited_at IS NOT NULL AND credited_at>=verified_at))
);
CREATE INDEX IF NOT EXISTS idx_razorpay_subscription_charge_history ON razorpay_subscription_charges(tenant_id,subscription_id,paid_at DESC,id);
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_insert BEFORE INSERT ON razorpay_subscriptions
 WHEN NEW.status<>'creating' OR NEW.cancel_requested_at IS NOT NULL OR NOT EXISTS(
 SELECT 1 FROM razorpay_monthly_plans p JOIN tenants t ON t.id=NEW.tenant_id JOIN tenant_memberships m ON m.tenant_id=t.id JOIN human_users u ON u.id=m.user_id
 WHERE p.id=NEW.plan_id AND p.state='prepared' AND p.account_id=NEW.account_id AND p.provider_plan_id=NEW.provider_plan_id AND p.amount_paise=NEW.amount_paise AND p.purchased_seconds=NEW.purchased_seconds AND p.total_count=NEW.total_count
 AND m.user_id=NEW.created_by AND m.role='client_admin' AND m.status='active' AND u.status='active' AND t.status IN('active','trial'))
 BEGIN SELECT RAISE(ABORT,'invalid recurring subscription claim'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_update BEFORE UPDATE ON razorpay_subscriptions
 WHEN NEW.id<>OLD.id OR NEW.tenant_id<>OLD.tenant_id OR NEW.plan_id<>OLD.plan_id OR NEW.account_id<>OLD.account_id OR NEW.provider_plan_id<>OLD.provider_plan_id OR NEW.amount_paise<>OLD.amount_paise OR NEW.purchased_seconds<>OLD.purchased_seconds OR NEW.total_count<>OLD.total_count OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at OR NEW.expires_at<>OLD.expires_at
 OR (OLD.provider_id IS NOT NULL AND NEW.provider_id IS NOT OLD.provider_id)
 OR (OLD.checkout_url IS NOT NULL AND NEW.checkout_url IS NOT OLD.checkout_url)
 OR (OLD.cancel_requested_at IS NOT NULL AND NEW.cancel_requested_at IS NOT OLD.cancel_requested_at)
 OR (OLD.checked_at IS NOT NULL AND (NEW.checked_at IS NULL OR NEW.checked_at<OLD.checked_at))
 OR (OLD.status IN('cancelled','completed','expired') AND NEW.status<>OLD.status)
 BEGIN SELECT RAISE(ABORT,'immutable recurring subscription terms'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_delete BEFORE DELETE ON razorpay_subscriptions
 BEGIN SELECT RAISE(ABORT,'immutable recurring subscription history'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_charge_insert BEFORE INSERT ON razorpay_subscription_charges
 WHEN NEW.state<>'captured' OR NOT EXISTS(SELECT 1 FROM razorpay_subscriptions s WHERE s.id=NEW.subscription_id AND s.tenant_id=NEW.tenant_id AND s.provider_id IS NOT NULL AND s.amount_paise=NEW.amount_paise AND s.purchased_seconds=NEW.purchased_seconds AND NEW.paid_at>=strftime('%Y-%m-%dT%H:%M:%fZ',strftime('%s',s.created_at),'unixepoch') AND (SELECT COUNT(*) FROM razorpay_subscription_charges c WHERE c.subscription_id=s.id)<s.total_count)
 OR EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.payment_id=NEW.payment_id COLLATE NOCASE OR p.order_id=NEW.order_id)
 OR EXISTS(SELECT 1 FROM tenant_credit_purchases p WHERE p.id=NEW.id OR p.receipt_ref IN(NEW.payment_id,'RAZORPAY:'||upper(NEW.payment_id)))
 BEGIN SELECT RAISE(ABORT,'invalid recurring charge evidence'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_charge_update BEFORE UPDATE ON razorpay_subscription_charges
 WHEN OLD.state<>'captured' OR NEW.state<>'credited' OR NEW.id<>OLD.id OR NEW.subscription_id<>OLD.subscription_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.invoice_id<>OLD.invoice_id OR NEW.payment_id<>OLD.payment_id OR NEW.order_id<>OLD.order_id OR NEW.billing_start<>OLD.billing_start OR NEW.billing_end<>OLD.billing_end OR NEW.amount_paise<>OLD.amount_paise OR NEW.purchased_seconds<>OLD.purchased_seconds OR NEW.paid_at<>OLD.paid_at OR NEW.verified_at<>OLD.verified_at
 BEGIN SELECT RAISE(ABORT,'immutable recurring charge evidence'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_charge_delete BEFORE DELETE ON razorpay_subscription_charges
 BEGIN SELECT RAISE(ABORT,'immutable recurring charge evidence'); END;
-- Preserve every existing one-time purchase guard; allow a second verified
-- source only for a matching credited subscription charge.
DROP TRIGGER IF EXISTS trg_razorpay_purchase_guard;
CREATE TRIGGER trg_razorpay_purchase_guard BEFORE INSERT ON tenant_credit_purchases
 WHEN (NEW.receipt_ref LIKE 'RAZORPAY:%' OR upper(substr(NEW.receipt_ref,1,4))='PAY_' OR NEW.actor='system:razorpay' OR EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=NEW.id) OR EXISTS(SELECT 1 FROM razorpay_subscription_charges c WHERE c.id=NEW.id))
 AND NOT EXISTS(SELECT 1 FROM razorpay_topup_links p WHERE p.topup_id=NEW.id AND p.tenant_id=NEW.tenant_id AND p.state='credited'
 AND NEW.actor='system:razorpay' AND NEW.receipt_ref='RAZORPAY:'||upper(p.payment_id) AND NEW.paid_paise=p.amount_paise
 AND NEW.purchased_seconds=p.purchased_seconds AND NEW.created_at=p.credited_at)
 AND NOT EXISTS(SELECT 1 FROM razorpay_subscription_charges c WHERE c.id=NEW.id AND c.tenant_id=NEW.tenant_id AND c.state='credited'
 AND NEW.actor='system:razorpay' AND NEW.receipt_ref='RAZORPAY:'||upper(c.payment_id) AND NEW.paid_paise=c.amount_paise AND NEW.purchased_seconds=c.purchased_seconds AND NEW.created_at=c.credited_at)
 BEGIN SELECT RAISE(ABORT,'unverified Razorpay purchase'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_subscription_credit AFTER UPDATE ON razorpay_subscription_charges
 WHEN OLD.state='captured' AND NEW.state='credited'
 BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM human_users WHERE id='system:razorpay' AND status='disabled' AND global_role='user') THEN RAISE(ABORT,'payment audit identity unavailable') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM tenant_credit_purchases WHERE receipt_ref=upper(NEW.payment_id)) THEN RAISE(ABORT,'legacy payment receipt requires reconciliation') END;
 INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at)
 VALUES(NEW.id,NEW.tenant_id,'RAZORPAY:'||upper(NEW.payment_id),NEW.amount_paise,NEW.purchased_seconds,COALESCE((SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=NEW.tenant_id ORDER BY sequence DESC LIMIT 1),0),'system:razorpay',NEW.credited_at);
 END;

-- A verified cumulative processed refund has one immutable recovery target.
-- Never mutate prior purchases or holds, never create a negative wallet.
CREATE TABLE IF NOT EXISTS razorpay_refund_recoveries (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 purchase_id TEXT NOT NULL REFERENCES tenant_credit_purchases(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 account_id TEXT NOT NULL,
 payment_id TEXT NOT NULL CHECK(substr(payment_id,1,4)='pay_'),
 refunded_paise INTEGER NOT NULL CHECK(typeof(refunded_paise)='integer' AND refunded_paise BETWEEN 1 AND 1000000000),
 target_seconds INTEGER NOT NULL CHECK(typeof(target_seconds)='integer' AND target_seconds BETWEEN 0 AND 999999960),
 evidence_digest TEXT NOT NULL CHECK(length(evidence_digest)=64 AND evidence_digest NOT GLOB '*[^0-9a-f]*'),
 verified_at TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'verified' CHECK(state IN('verified','applied')),
 applied_delta_seconds INTEGER CHECK(applied_delta_seconds IS NULL OR (typeof(applied_delta_seconds)='integer' AND applied_delta_seconds>=0 AND applied_delta_seconds<=target_seconds)),
 applied_at TEXT,
 applied_by TEXT REFERENCES human_users(id) ON DELETE RESTRICT,
 UNIQUE(purchase_id,refunded_paise),
 CHECK((state='verified' AND applied_delta_seconds IS NULL AND applied_at IS NULL AND applied_by IS NULL) OR (state='applied' AND applied_delta_seconds IS NOT NULL AND applied_at>=verified_at AND applied_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_razorpay_refund_purchase ON razorpay_refund_recoveries(tenant_id,purchase_id,state,refunded_paise DESC);
CREATE TRIGGER IF NOT EXISTS trg_razorpay_refund_recovery_insert BEFORE INSERT ON razorpay_refund_recoveries
 WHEN NEW.state<>'verified' OR NOT EXISTS(
 SELECT 1 FROM tenant_credit_purchases p
 WHERE p.id=NEW.purchase_id AND p.tenant_id=NEW.tenant_id AND p.actor='system:razorpay' AND p.receipt_ref='RAZORPAY:'||upper(NEW.payment_id)
 AND NEW.refunded_paise<=p.paid_paise AND NEW.target_seconds=(p.purchased_seconds*NEW.refunded_paise)/p.paid_paise
 AND NEW.verified_at>=p.created_at AND (
 EXISTS(SELECT 1 FROM razorpay_topup_links r WHERE r.topup_id=p.id AND r.tenant_id=p.tenant_id AND r.account_id=NEW.account_id AND r.payment_id=NEW.payment_id AND r.state='credited' AND r.amount_paise=p.paid_paise AND r.purchased_seconds=p.purchased_seconds AND r.credited_at=p.created_at)
 OR EXISTS(SELECT 1 FROM razorpay_subscription_charges c JOIN razorpay_subscriptions s ON s.id=c.subscription_id AND s.tenant_id=c.tenant_id WHERE c.id=p.id AND c.tenant_id=p.tenant_id AND s.account_id=NEW.account_id AND c.payment_id=NEW.payment_id AND c.state='credited' AND c.amount_paise=p.paid_paise AND c.purchased_seconds=p.purchased_seconds AND c.credited_at=p.created_at)))
 BEGIN SELECT RAISE(ABORT,'invalid refund recovery evidence'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_refund_recovery_update BEFORE UPDATE ON razorpay_refund_recoveries
 WHEN OLD.state<>'verified' OR NEW.state<>'applied' OR NEW.id<>OLD.id OR NEW.purchase_id<>OLD.purchase_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.account_id<>OLD.account_id OR NEW.payment_id<>OLD.payment_id OR NEW.refunded_paise<>OLD.refunded_paise OR NEW.target_seconds<>OLD.target_seconds OR NEW.evidence_digest<>OLD.evidence_digest OR NEW.verified_at<>OLD.verified_at
 OR NEW.applied_delta_seconds<>MAX(0,NEW.target_seconds-COALESCE((SELECT SUM(r.applied_delta_seconds) FROM razorpay_refund_recoveries r WHERE r.purchase_id=NEW.purchase_id AND r.state='applied'),0))
 OR NOT EXISTS(SELECT 1 FROM human_users u WHERE u.id=NEW.applied_by AND ((u.id='system:razorpay' AND u.status='disabled' AND u.global_role='user') OR (u.status='active' AND u.global_role='super_admin')))
 BEGIN SELECT RAISE(ABORT,'immutable or excessive refund recovery'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_refund_recovery_delete BEFORE DELETE ON razorpay_refund_recoveries
 BEGIN SELECT RAISE(ABORT,'immutable refund recovery'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_refund_recovery_ledger AFTER UPDATE ON razorpay_refund_recoveries
 WHEN OLD.state='verified' AND NEW.state='applied' AND NEW.applied_delta_seconds>0
 BEGIN
 INSERT INTO tenant_minute_ledger(id,tenant_id,kind,delta_seconds,previous_seconds,balance_seconds,actor,reason,created_at)
 SELECT 'refund:'||NEW.id,NEW.tenant_id,'recovery',-NEW.applied_delta_seconds,b,b-NEW.applied_delta_seconds,NEW.applied_by,'Verified Razorpay processed refund recovery',NEW.applied_at
 FROM (SELECT COALESCE((SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=NEW.tenant_id ORDER BY sequence DESC LIMIT 1),0) AS b);
 END;
