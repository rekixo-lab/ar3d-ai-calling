-- Apply as one atomic D1 file import. Preserve existing rows and rebuild the

-- phone checks with patterns shorter than the D1 LIKE/GLOB limit.

-- Copy dependent jobs before dropping their parents, then restore parents first.

CREATE TABLE phone_check_copy_global_call_suppressions AS SELECT * FROM global_call_suppressions;

DROP TABLE global_call_suppressions;

CREATE TABLE global_call_suppressions (
  mobile_e164 TEXT PRIMARY KEY
    CHECK(length(mobile_e164)=13 AND (mobile_e164 GLOB '+91[6-9]?????????' AND substr(mobile_e164,4) NOT GLOB '*[^0-9]*' AND length(CAST(mobile_e164 AS BLOB))=13)),
  source TEXT NOT NULL CHECK(source IN('customer_request','operator_action','legal_requirement')),
  reason TEXT CHECK(reason IS NULL OR length(reason)<=500),
  actor TEXT NOT NULL CHECK(length(actor) BETWEEN 1 AND 160),
  created_at TEXT NOT NULL
);

INSERT INTO global_call_suppressions SELECT * FROM phone_check_copy_global_call_suppressions;

DROP TABLE phone_check_copy_global_call_suppressions;

CREATE INDEX idx_global_call_suppressions_created
  ON global_call_suppressions(created_at DESC,mobile_e164);

CREATE TRIGGER trg_global_call_suppressions_no_update
BEFORE UPDATE ON global_call_suppressions
BEGIN SELECT RAISE(ABORT,'global call suppression is append-only'); END;

CREATE TRIGGER trg_global_call_suppressions_no_delete
BEFORE DELETE ON global_call_suppressions
BEGIN SELECT RAISE(ABORT,'global call suppression is permanent'); END;
