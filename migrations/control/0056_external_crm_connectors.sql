-- Tenant-owned external CRM connector credentials are encrypted by the Worker.
-- A connector is inert until a provider schema check succeeds and the client enables sync.
CREATE TABLE IF NOT EXISTS external_crm_connectors (
 tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
 provider TEXT NOT NULL CHECK(provider IN('hubspot','salesforce')),
 state TEXT NOT NULL DEFAULT 'configured' CHECK(state IN('configured','enabled','needs_attention','disabled')),
 settings_json TEXT NOT NULL CHECK(length(settings_json) BETWEEN 2 AND 2048 AND json_valid(settings_json) AND json_type(settings_json)='object'),
 credential_ciphertext TEXT NOT NULL CHECK(length(credential_ciphertext) BETWEEN 80 AND 12000),
 test_state TEXT NOT NULL DEFAULT 'pending' CHECK(test_state IN('pending','verified','failed')),
 tested_at TEXT,
 last_success_at TEXT,
 last_error_code TEXT CHECK(last_error_code IS NULL OR length(last_error_code) BETWEEN 1 AND 80),
 created_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 updated_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 CHECK(state<>'enabled' OR (test_state='verified' AND tested_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_external_crm_connectors_state ON external_crm_connectors(state,updated_at);
