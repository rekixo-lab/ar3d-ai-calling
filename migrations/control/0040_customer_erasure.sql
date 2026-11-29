-- Independent recovery register for CRM erasures. Restricted to the operator workflow.
CREATE TABLE IF NOT EXISTS customer_erasure_cases (
 tenant_id TEXT NOT NULL REFERENCES tenants(id), lead_id TEXT NOT NULL,
 case_ref TEXT NOT NULL, mobile_e164 TEXT NOT NULL, lead_version TEXT NOT NULL,
 actor TEXT NOT NULL, opened_at TEXT NOT NULL, completed_at TEXT,
 PRIMARY KEY(tenant_id,lead_id), UNIQUE(tenant_id,case_ref)
);
CREATE TRIGGER IF NOT EXISTS trg_erasure_block_session BEFORE INSERT ON scripted_phone_pilots
WHEN EXISTS(SELECT 1 FROM customer_erasure_cases WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id)
BEGIN SELECT RAISE(ABORT,'privacy case blocks new phone sessions'); END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_case_identity BEFORE UPDATE OF tenant_id,lead_id,case_ref,mobile_e164,lead_version,actor,opened_at ON customer_erasure_cases
BEGIN SELECT RAISE(ABORT,'immutable erasure case identity'); END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_case_completion BEFORE UPDATE OF completed_at ON customer_erasure_cases
WHEN OLD.completed_at IS NOT NULL AND OLD.completed_at IS NOT NEW.completed_at
BEGIN SELECT RAISE(ABORT,'immutable erasure completion'); END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_case_delete BEFORE DELETE ON customer_erasure_cases
BEGIN SELECT RAISE(ABORT,'immutable erasure case'); END;
