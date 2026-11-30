-- Verified monthly product offers; no mandate, debit, renewal or wallet grant.
CREATE TABLE IF NOT EXISTS razorpay_monthly_plans (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
 account_id TEXT NOT NULL CHECK(length(account_id) BETWEEN 8 AND 80),
 provider_plan_id TEXT NOT NULL UNIQUE CHECK(length(provider_plan_id) BETWEEN 6 AND 80 AND substr(provider_plan_id,1,5)='plan_'),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 80),
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise BETWEEN 100 AND 1000000000),
 purchased_seconds INTEGER NOT NULL CHECK(typeof(purchased_seconds)='integer' AND purchased_seconds BETWEEN 60 AND 6000000 AND purchased_seconds%60=0),
 total_count INTEGER NOT NULL CHECK(typeof(total_count)='integer' AND total_count BETWEEN 1 AND 12),
 verified_at TEXT NOT NULL,
 created_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 state TEXT NOT NULL DEFAULT 'prepared' CHECK(state IN('prepared','retired')),
 retired_by TEXT REFERENCES human_users(id) ON DELETE RESTRICT,
 retired_at TEXT,
 CHECK((state='prepared' AND retired_by IS NULL AND retired_at IS NULL) OR (state='retired' AND retired_by IS NOT NULL AND retired_at>=verified_at))
);
CREATE INDEX IF NOT EXISTS idx_razorpay_monthly_plans_state ON razorpay_monthly_plans(state,verified_at DESC,id);
CREATE TRIGGER IF NOT EXISTS trg_razorpay_monthly_plan_insert BEFORE INSERT ON razorpay_monthly_plans
 WHEN NEW.state<>'prepared' OR NOT EXISTS(SELECT 1 FROM human_users WHERE id=NEW.created_by AND global_role='super_admin' AND status='active')
 OR (SELECT COUNT(*) FROM razorpay_monthly_plans WHERE state='prepared')>=30
 BEGIN SELECT RAISE(ABORT,'invalid monthly plan preparation'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_monthly_plan_retire BEFORE UPDATE ON razorpay_monthly_plans
 WHEN OLD.state<>'prepared' OR NEW.state<>'retired' OR NEW.id<>OLD.id OR NEW.account_id<>OLD.account_id OR NEW.provider_plan_id<>OLD.provider_plan_id OR NEW.name<>OLD.name OR NEW.amount_paise<>OLD.amount_paise OR NEW.purchased_seconds<>OLD.purchased_seconds OR NEW.total_count<>OLD.total_count OR NEW.verified_at<>OLD.verified_at OR NEW.created_by<>OLD.created_by
 OR NOT EXISTS(SELECT 1 FROM human_users WHERE id=NEW.retired_by AND global_role='super_admin' AND status='active')
 BEGIN SELECT RAISE(ABORT,'immutable monthly plan'); END;
CREATE TRIGGER IF NOT EXISTS trg_razorpay_monthly_plan_delete BEFORE DELETE ON razorpay_monthly_plans
 BEGIN SELECT RAISE(ABORT,'immutable monthly plan'); END;
