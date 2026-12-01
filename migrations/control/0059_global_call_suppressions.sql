-- Platform-wide caller opt-out. This is intentionally separate from each
-- tenant's CRM opt-out: a customer who presses "stop further AR3D calls" is
-- suppressed across all clients. The registry is append-only.
CREATE TABLE IF NOT EXISTS global_call_suppressions (
  mobile_e164 TEXT PRIMARY KEY
    CHECK(length(mobile_e164)=13 AND mobile_e164 GLOB '+91[6-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  source TEXT NOT NULL CHECK(source IN('customer_request','operator_action','legal_requirement')),
  reason TEXT CHECK(reason IS NULL OR length(reason)<=500),
  actor TEXT NOT NULL CHECK(length(actor) BETWEEN 1 AND 160),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_global_call_suppressions_created
  ON global_call_suppressions(created_at DESC,mobile_e164);
CREATE TRIGGER IF NOT EXISTS trg_global_call_suppressions_no_update
BEFORE UPDATE ON global_call_suppressions
BEGIN SELECT RAISE(ABORT,'global call suppression is append-only'); END;
CREATE TRIGGER IF NOT EXISTS trg_global_call_suppressions_no_delete
BEFORE DELETE ON global_call_suppressions
BEGIN SELECT RAISE(ABORT,'global call suppression is permanent'); END;
