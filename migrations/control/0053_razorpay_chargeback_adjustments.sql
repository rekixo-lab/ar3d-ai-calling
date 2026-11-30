-- Reviewed chargeback changes are signed NET recovery deltas. Positive
-- delta recovers previously purchased credits; negative delta restores only
-- previously recovered credits. Never alter a historical purchase/refund.
CREATE TABLE IF NOT EXISTS razorpay_chargeback_adjustments (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 purchase_id TEXT NOT NULL REFERENCES tenant_credit_purchases(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 account_id TEXT NOT NULL,
 payment_id TEXT NOT NULL CHECK(substr(payment_id,1,4)='pay_'),
 refunded_paise INTEGER NOT NULL CHECK(typeof(refunded_paise)='integer' AND refunded_paise>=0),
 deducted_paise INTEGER NOT NULL CHECK(typeof(deducted_paise)='integer' AND deducted_paise BETWEEN 0 AND 5000000000),
 net_loss_paise INTEGER NOT NULL CHECK(typeof(net_loss_paise)='integer' AND net_loss_paise>=refunded_paise AND net_loss_paise<=refunded_paise+deducted_paise),
 previous_revision INTEGER NOT NULL CHECK(typeof(previous_revision)='integer' AND previous_revision>=0),
 previous_recovered_seconds INTEGER NOT NULL CHECK(typeof(previous_recovered_seconds)='integer' AND previous_recovered_seconds BETWEEN 0 AND 999999960),
 target_seconds INTEGER NOT NULL CHECK(typeof(target_seconds)='integer' AND target_seconds BETWEEN 0 AND 999999960),
 delta_seconds INTEGER NOT NULL CHECK(typeof(delta_seconds)='integer' AND delta_seconds<>0 AND delta_seconds=target_seconds-previous_recovered_seconds),
 evidence_json TEXT NOT NULL CHECK(length(evidence_json)<=4000 AND json_valid(evidence_json) AND json_type(evidence_json)='array' AND json_array_length(evidence_json) BETWEEN 1 AND 5),
 evidence_digest TEXT NOT NULL CHECK(length(evidence_digest)=64 AND evidence_digest NOT GLOB '*[^0-9a-f]*'),
 settlement_ref TEXT NOT NULL CHECK(length(settlement_ref) BETWEEN 8 AND 160),
 actor TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 UNIQUE(purchase_id,settlement_ref)
);
CREATE INDEX IF NOT EXISTS idx_razorpay_chargeback_adjustment_purchase ON razorpay_chargeback_adjustments(tenant_id,purchase_id,created_at);
-- Old immutable records remain readable. All new chargeback writes use
-- the cumulative compare-and-set register so a later loss can be recovered.
CREATE TRIGGER IF NOT EXISTS trg_razorpay_legacy_chargeback_freeze BEFORE INSERT ON razorpay_chargeback_recoveries
 BEGIN SELECT RAISE(ABORT,'legacy chargeback register is read only'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_chargeback_adjustment_insert BEFORE INSERT ON razorpay_chargeback_adjustments
 WHEN NOT EXISTS(SELECT 1 FROM tenant_credit_purchases p WHERE p.id=NEW.purchase_id AND p.tenant_id=NEW.tenant_id AND p.actor='system:razorpay' AND p.receipt_ref='RAZORPAY:'||upper(NEW.payment_id) AND NEW.net_loss_paise<=p.paid_paise AND NEW.target_seconds=(p.purchased_seconds*NEW.net_loss_paise)/p.paid_paise AND NEW.previous_recovered_seconds<=p.purchased_seconds AND NEW.created_at>=p.created_at AND (
 EXISTS(SELECT 1 FROM razorpay_topup_links t WHERE t.topup_id=p.id AND t.tenant_id=p.tenant_id AND t.account_id=NEW.account_id AND t.state='credited' AND t.payment_id=NEW.payment_id)
 OR EXISTS(SELECT 1 FROM razorpay_subscription_charges c JOIN razorpay_subscriptions s ON s.id=c.subscription_id AND s.tenant_id=c.tenant_id WHERE c.id=p.id AND c.tenant_id=p.tenant_id AND s.account_id=NEW.account_id AND c.state='credited' AND c.payment_id=NEW.payment_id)))
 OR NEW.refunded_paise<>COALESCE((SELECT MAX(r.refunded_paise) FROM razorpay_refund_recoveries r WHERE r.purchase_id=NEW.purchase_id),0)
 OR NEW.previous_revision<>(SELECT COUNT(*) FROM razorpay_refund_recoveries r WHERE r.purchase_id=NEW.purchase_id AND r.state='applied')+(SELECT COUNT(*) FROM razorpay_chargeback_recoveries c WHERE c.purchase_id=NEW.purchase_id)+(SELECT COUNT(*) FROM razorpay_chargeback_adjustments a WHERE a.purchase_id=NEW.purchase_id)
 OR NEW.previous_recovered_seconds<>COALESCE((SELECT SUM(r.applied_delta_seconds) FROM razorpay_refund_recoveries r WHERE r.purchase_id=NEW.purchase_id AND r.state='applied'),0)+COALESCE((SELECT SUM(c.applied_delta_seconds) FROM razorpay_chargeback_recoveries c WHERE c.purchase_id=NEW.purchase_id),0)+COALESCE((SELECT SUM(a.delta_seconds) FROM razorpay_chargeback_adjustments a WHERE a.purchase_id=NEW.purchase_id),0)
 OR NOT EXISTS(SELECT 1 FROM human_users u WHERE u.id=NEW.actor AND u.status='active' AND u.global_role='super_admin')
 OR EXISTS(SELECT 1 FROM json_each(NEW.evidence_json) e WHERE
 json_type(e.value,'$.id') IS NOT 'text' OR substr(json_extract(e.value,'$.id'),1,5)<>'disp_' OR
 json_type(e.value,'$.phase') IS NOT 'text' OR json_extract(e.value,'$.phase') NOT IN('fraud','retrieval','chargeback','pre_arbitration','arbitration') OR
 json_type(e.value,'$.status') IS NOT 'text' OR json_extract(e.value,'$.status') NOT IN('lost','won','closed') OR
 json_type(e.value,'$.amountPaise') IS NOT 'integer' OR json_extract(e.value,'$.amountPaise')<1 OR
 json_extract(e.value,'$.amountPaise')>(SELECT paid_paise FROM tenant_credit_purchases WHERE id=NEW.purchase_id) OR
 json_type(e.value,'$.deductedPaise') IS NOT 'integer' OR json_extract(e.value,'$.deductedPaise')<0 OR json_extract(e.value,'$.deductedPaise')>json_extract(e.value,'$.amountPaise') OR
 (json_extract(e.value,'$.status')='lost' AND (json_extract(e.value,'$.deductedPaise')=0 OR json_extract(e.value,'$.phase') NOT IN('chargeback','pre_arbitration','arbitration'))) OR
 (json_extract(e.value,'$.status')<>'lost' AND json_extract(e.value,'$.deductedPaise')<>0))
 OR (SELECT COUNT(DISTINCT json_extract(value,'$.id')) FROM json_each(NEW.evidence_json))<>json_array_length(NEW.evidence_json)
 OR NEW.deducted_paise<>(SELECT SUM(json_extract(value,'$.deductedPaise')) FROM json_each(NEW.evidence_json))
 OR NEW.net_loss_paise<COALESCE((SELECT MAX(json_extract(value,'$.deductedPaise')) FROM json_each(NEW.evidence_json)),0)
 OR EXISTS(SELECT 1 FROM (
 SELECT json_extract(e.value,'$.id') AS dispute_id FROM razorpay_chargeback_recoveries c,json_each(c.evidence_json) e WHERE c.purchase_id=NEW.purchase_id
 UNION SELECT json_extract(e.value,'$.id') FROM razorpay_chargeback_adjustments a,json_each(a.evidence_json) e WHERE a.purchase_id=NEW.purchase_id
 UNION SELECT object_id FROM razorpay_adjustment_events WHERE topup_id=NEW.purchase_id AND account_id=NEW.account_id AND tenant_id=NEW.tenant_id AND kind LIKE 'payment.dispute.%'
 UNION SELECT object_id FROM razorpay_subscription_adjustment_events WHERE charge_id=NEW.purchase_id AND account_id=NEW.account_id AND tenant_id=NEW.tenant_id AND kind LIKE 'payment.dispute.%'
 ) known WHERE NOT EXISTS(SELECT 1 FROM json_each(NEW.evidence_json) x WHERE json_extract(x.value,'$.id')=known.dispute_id))
 OR (NEW.delta_seconds>0 AND NEW.deducted_paise=0)
 OR (NEW.delta_seconds<0 AND NOT EXISTS(
 SELECT 1 FROM json_each(NEW.evidence_json) x WHERE json_extract(x.value,'$.status')='won' AND EXISTS(
 SELECT 1 FROM (
 SELECT e.value AS ev FROM razorpay_chargeback_recoveries c,json_each(c.evidence_json) e WHERE c.purchase_id=NEW.purchase_id AND c.applied_delta_seconds>0
 UNION ALL SELECT e.value FROM razorpay_chargeback_adjustments a,json_each(a.evidence_json) e WHERE a.purchase_id=NEW.purchase_id AND a.delta_seconds>0
 ) prior WHERE json_extract(prior.ev,'$.id')=json_extract(x.value,'$.id') AND json_extract(prior.ev,'$.status')='lost' AND json_extract(prior.ev,'$.deductedPaise')>0 AND json_extract(prior.ev,'$.amountPaise')=json_extract(x.value,'$.amountPaise')
 )))
 BEGIN SELECT RAISE(ABORT,'invalid or stale reviewed chargeback adjustment'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_chargeback_adjustment_update BEFORE UPDATE ON razorpay_chargeback_adjustments BEGIN SELECT RAISE(ABORT,'immutable chargeback adjustment'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_chargeback_adjustment_delete BEFORE DELETE ON razorpay_chargeback_adjustments BEGIN SELECT RAISE(ABORT,'immutable chargeback adjustment'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_chargeback_adjustment_ledger AFTER INSERT ON razorpay_chargeback_adjustments
 BEGIN
 INSERT INTO tenant_minute_ledger(id,tenant_id,kind,delta_seconds,previous_seconds,balance_seconds,actor,reason,created_at)
 SELECT 'chargeback-adjustment:'||NEW.id,NEW.tenant_id,CASE WHEN NEW.delta_seconds<0 THEN 'allocation' ELSE 'recovery' END,-NEW.delta_seconds,b,b-NEW.delta_seconds,NEW.actor,CASE WHEN NEW.delta_seconds<0 THEN 'Reviewed Razorpay chargeback reversal restoration' ELSE 'Reviewed Razorpay net chargeback recovery' END,NEW.created_at
 FROM (SELECT COALESCE((SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=NEW.tenant_id ORDER BY sequence DESC LIMIT 1),0) AS b);
 END;
DROP TRIGGER IF EXISTS trg_razorpay_refund_recovery_update;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_refund_recovery_update BEFORE UPDATE ON razorpay_refund_recoveries
 WHEN OLD.state<>'verified' OR NEW.state<>'applied' OR NEW.id<>OLD.id OR NEW.purchase_id<>OLD.purchase_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.account_id<>OLD.account_id OR NEW.payment_id<>OLD.payment_id OR NEW.refunded_paise<>OLD.refunded_paise OR NEW.target_seconds<>OLD.target_seconds OR NEW.evidence_digest<>OLD.evidence_digest OR NEW.verified_at<>OLD.verified_at
 OR NEW.applied_delta_seconds<>MAX(0,NEW.target_seconds-COALESCE((SELECT SUM(r.applied_delta_seconds) FROM razorpay_refund_recoveries r WHERE r.purchase_id=NEW.purchase_id AND r.state='applied'),0)-COALESCE((SELECT SUM(c.applied_delta_seconds) FROM razorpay_chargeback_recoveries c WHERE c.purchase_id=NEW.purchase_id),0)-COALESCE((SELECT SUM(a.delta_seconds) FROM razorpay_chargeback_adjustments a WHERE a.purchase_id=NEW.purchase_id),0))
 OR NOT EXISTS(SELECT 1 FROM human_users u WHERE u.id=NEW.applied_by AND ((u.id='system:razorpay' AND u.status='disabled' AND u.global_role='user') OR (u.status='active' AND u.global_role='super_admin')))
 BEGIN SELECT RAISE(ABORT,'immutable or excessive refund recovery'); END;
