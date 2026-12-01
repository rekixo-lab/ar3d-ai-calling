-- Outbound CRM sync is explicit per tenant. Outbox rows contain identifiers only,
-- never customer names, phone numbers, transcripts, recordings or credentials.
CREATE TABLE IF NOT EXISTS external_crm_sync_settings (
 tenant_id TEXT PRIMARY KEY,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),
 config_version INTEGER NOT NULL DEFAULT 0 CHECK(typeof(config_version)='integer' AND config_version>=0),
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS external_crm_outbox (
 tenant_id TEXT NOT NULL,
 id TEXT NOT NULL CHECK(length(id)=32 AND id NOT GLOB '*[^0-9a-f]*'),
 lead_id TEXT NOT NULL CHECK(length(lead_id)=36),
 event_type TEXT NOT NULL CHECK(event_type IN('lead.upsert','lead.erased')),
 source_updated_at TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN('pending','sending','retry','delivered','failed','suppressed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(typeof(attempts)='integer' AND attempts BETWEEN 0 AND 12),
 due_ms INTEGER NOT NULL CHECK(typeof(due_ms)='integer' AND due_ms>=0),
 lease_id TEXT,
 lease_until INTEGER,
 last_http_status INTEGER CHECK(last_http_status IS NULL OR last_http_status BETWEEN 100 AND 599),
 last_error_code TEXT CHECK(last_error_code IS NULL OR length(last_error_code) BETWEEN 1 AND 80),
 created_at TEXT NOT NULL,
 delivered_at TEXT,
 PRIMARY KEY(tenant_id,id),
 UNIQUE(tenant_id,lead_id,event_type,source_updated_at),
 CHECK((lease_id IS NULL AND lease_until IS NULL) OR (lease_id IS NOT NULL AND typeof(lease_until)='integer' AND lease_until>0)),
 CHECK((state='sending' AND lease_id IS NOT NULL) OR state<>'sending'),
 CHECK((state='delivered' AND delivered_at IS NOT NULL) OR (state<>'delivered' AND delivered_at IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_external_crm_outbox_due ON external_crm_outbox(state,due_ms,tenant_id,id);
CREATE INDEX IF NOT EXISTS idx_external_crm_outbox_tenant ON external_crm_outbox(tenant_id,created_at DESC,id);
CREATE TRIGGER IF NOT EXISTS trg_external_crm_outbox_lead_insert
AFTER INSERT ON leads
WHEN EXISTS(SELECT 1 FROM external_crm_sync_settings s WHERE s.tenant_id=NEW.tenant_id AND s.enabled=1)
BEGIN
 INSERT INTO external_crm_outbox(tenant_id,id,lead_id,event_type,source_updated_at,state,attempts,due_ms,created_at)
 VALUES(NEW.tenant_id,lower(hex(randomblob(16))),NEW.id,'lead.upsert',NEW.updated_at,'pending',0,CAST(strftime('%s','now') AS INTEGER)*1000,NEW.created_at)
 ON CONFLICT(tenant_id,lead_id,event_type,source_updated_at) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS trg_external_crm_outbox_lead_update
AFTER UPDATE OF name,mobile_e164,interest_status,consent_status,dnd_status,preferred_location,budget_min_inr,budget_max_inr,requirements_json,updated_at ON leads
WHEN EXISTS(SELECT 1 FROM external_crm_sync_settings s WHERE s.tenant_id=NEW.tenant_id AND s.enabled=1)
 AND (NEW.name IS NOT OLD.name OR NEW.mobile_e164 IS NOT OLD.mobile_e164 OR NEW.interest_status IS NOT OLD.interest_status
 OR NEW.consent_status IS NOT OLD.consent_status OR NEW.dnd_status IS NOT OLD.dnd_status
 OR NEW.preferred_location IS NOT OLD.preferred_location OR NEW.budget_min_inr IS NOT OLD.budget_min_inr
 OR NEW.budget_max_inr IS NOT OLD.budget_max_inr OR NEW.requirements_json IS NOT OLD.requirements_json
 OR NEW.updated_at IS NOT OLD.updated_at)
BEGIN
 INSERT INTO external_crm_outbox(tenant_id,id,lead_id,event_type,source_updated_at,state,attempts,due_ms,created_at)
 VALUES(NEW.tenant_id,lower(hex(randomblob(16))),NEW.id,'lead.upsert',NEW.updated_at,'pending',0,CAST(strftime('%s','now') AS INTEGER)*1000,NEW.updated_at)
 ON CONFLICT(tenant_id,lead_id,event_type,source_updated_at) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS trg_external_crm_outbox_erasure
AFTER INSERT ON customer_erasure_receipts
WHEN EXISTS(SELECT 1 FROM external_crm_sync_settings s WHERE s.tenant_id=NEW.tenant_id AND s.enabled=1)
BEGIN
 INSERT INTO external_crm_outbox(tenant_id,id,lead_id,event_type,source_updated_at,state,attempts,due_ms,created_at)
 VALUES(NEW.tenant_id,lower(hex(randomblob(16))),NEW.lead_id,'lead.erased',NEW.erased_at,'pending',0,CAST(strftime('%s','now') AS INTEGER)*1000,NEW.erased_at)
 ON CONFLICT(tenant_id,lead_id,event_type,source_updated_at) DO NOTHING;
END;
