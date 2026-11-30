-- Operator-published fixed prepaid packages. No default prices, charges,
-- subscriptions, tax invoices, or provider/calling permissions are seeded.
CREATE TABLE IF NOT EXISTS credit_packages (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 80),
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise BETWEEN 100 AND 1000000000),
 purchased_seconds INTEGER NOT NULL CHECK(typeof(purchased_seconds)='integer' AND purchased_seconds BETWEEN 60 AND 6000000 AND purchased_seconds%60=0),
 published_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 published_at TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'active' CHECK(state IN('active','retired')),
 retired_by TEXT REFERENCES human_users(id) ON DELETE RESTRICT,
 retired_at TEXT,
 CHECK((state='active' AND retired_by IS NULL AND retired_at IS NULL) OR (state='retired' AND retired_by IS NOT NULL AND retired_at IS NOT NULL AND retired_at>=published_at))
);
CREATE INDEX IF NOT EXISTS idx_credit_packages_active ON credit_packages(state,published_at DESC,id);
CREATE TABLE IF NOT EXISTS credit_package_orders (
 id TEXT NOT NULL PRIMARY KEY REFERENCES tenant_credit_topups(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 package_id TEXT NOT NULL REFERENCES credit_packages(id) ON DELETE RESTRICT,
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise BETWEEN 100 AND 1000000000),
 purchased_seconds INTEGER NOT NULL CHECK(typeof(purchased_seconds)='integer' AND purchased_seconds BETWEEN 60 AND 6000000 AND purchased_seconds%60=0),
 created_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL CHECK(expires_at>created_at)
);
CREATE INDEX IF NOT EXISTS idx_credit_package_orders_tenant ON credit_package_orders(tenant_id,created_at DESC,id);
CREATE TRIGGER IF NOT EXISTS trg_credit_package_insert BEFORE INSERT ON credit_packages
 WHEN NEW.state<>'active' OR NOT EXISTS(SELECT 1 FROM human_users WHERE id=NEW.published_by AND status='active' AND global_role='super_admin')
 OR (SELECT COUNT(*) FROM credit_packages WHERE state='active')>=30
 BEGIN SELECT RAISE(ABORT,'invalid credit package publication'); END;
CREATE TRIGGER IF NOT EXISTS trg_credit_package_retire BEFORE UPDATE ON credit_packages
 WHEN OLD.state<>'active' OR NEW.state<>'retired' OR NEW.id<>OLD.id OR NEW.name<>OLD.name OR NEW.amount_paise<>OLD.amount_paise
 OR NEW.purchased_seconds<>OLD.purchased_seconds OR NEW.published_by<>OLD.published_by OR NEW.published_at<>OLD.published_at
 OR NOT EXISTS(SELECT 1 FROM human_users WHERE id=NEW.retired_by AND status='active' AND global_role='super_admin')
 BEGIN SELECT RAISE(ABORT,'immutable credit package'); END;
CREATE TRIGGER IF NOT EXISTS trg_credit_package_no_delete BEFORE DELETE ON credit_packages BEGIN SELECT RAISE(ABORT,'immutable credit package'); END;
CREATE TRIGGER IF NOT EXISTS trg_credit_package_order_insert BEFORE INSERT ON credit_package_orders
 WHEN NOT EXISTS(SELECT 1 FROM credit_packages p JOIN tenants t ON t.id=NEW.tenant_id JOIN tenant_memberships m ON m.tenant_id=t.id JOIN human_users u ON u.id=m.user_id
 WHERE p.id=NEW.package_id AND p.state='active' AND p.amount_paise=NEW.amount_paise AND p.purchased_seconds=NEW.purchased_seconds
 AND m.user_id=NEW.created_by AND m.role='client_admin' AND m.status='active' AND u.status='active' AND t.status IN('active','trial')
 AND NEW.created_at>=p.published_at AND abs((julianday(NEW.expires_at)-julianday(NEW.created_at))-7)<0.000001)
 OR EXISTS(SELECT 1 FROM tenant_credit_topups WHERE id=NEW.id OR (tenant_id=NEW.tenant_id AND state IN('requested','quoted','submitted')))
 OR EXISTS(SELECT 1 FROM tenant_credit_purchases WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'credit package unavailable or another request is open'); END;
-- Automatically issue a quote from the immutable published package. No
-- payment or ledger entry is created. Existing manual quote and Razorpay
-- state machines handle all subsequent payment verification.
CREATE TRIGGER IF NOT EXISTS trg_credit_package_order_quote AFTER INSERT ON credit_package_orders
 BEGIN
 INSERT INTO tenant_credit_topups(id,tenant_id,requested_seconds,requested_by,requested_at)
 VALUES(NEW.id,NEW.tenant_id,NEW.purchased_seconds,NEW.created_by,NEW.created_at);
 UPDATE tenant_credit_topups SET state='quoted',quoted_paise=NEW.amount_paise,quoted_by=(SELECT published_by FROM credit_packages WHERE id=NEW.package_id),quoted_at=NEW.created_at,quote_expires_at=NEW.expires_at
 WHERE id=NEW.id AND tenant_id=NEW.tenant_id AND state='requested';
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'credit package quote not created') END;
 END;
CREATE TRIGGER IF NOT EXISTS trg_credit_package_order_update BEFORE UPDATE ON credit_package_orders BEGIN SELECT RAISE(ABORT,'immutable credit package order'); END;
CREATE TRIGGER IF NOT EXISTS trg_credit_package_order_delete BEFORE DELETE ON credit_package_orders BEGIN SELECT RAISE(ABORT,'immutable credit package order'); END;
