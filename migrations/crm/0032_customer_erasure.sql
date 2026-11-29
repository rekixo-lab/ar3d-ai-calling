-- Keep only a tenant-scoped suppression key and an operator case receipt outside the CRM profile.
CREATE TABLE IF NOT EXISTS customer_erasure_receipts (
 tenant_id TEXT NOT NULL,
 lead_id TEXT NOT NULL,
 mobile_e164 TEXT NOT NULL,
 case_ref TEXT NOT NULL,
 actor TEXT NOT NULL,
 erased_at TEXT NOT NULL,
 PRIMARY KEY(tenant_id,lead_id),
 UNIQUE(tenant_id,mobile_e164),
 UNIQUE(tenant_id,case_ref)
);
CREATE TRIGGER IF NOT EXISTS trg_erasure_receipt_immutable_update BEFORE UPDATE ON customer_erasure_receipts
BEGIN SELECT RAISE(ABORT,'immutable erasure receipt'); END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_receipt_immutable_delete BEFORE DELETE ON customer_erasure_receipts
BEGIN SELECT RAISE(ABORT,'immutable erasure receipt'); END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_guard_insert BEFORE INSERT ON leads
WHEN EXISTS(SELECT 1 FROM customer_erasure_receipts WHERE tenant_id=NEW.tenant_id AND (lead_id=NEW.id OR mobile_e164=NEW.mobile_e164))
BEGIN SELECT RAISE(ABORT,'erased contact is suppressed'); END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_guard_update BEFORE UPDATE OF tenant_id,id,mobile_e164 ON leads
WHEN EXISTS(SELECT 1 FROM customer_erasure_receipts WHERE tenant_id=NEW.tenant_id AND (lead_id=NEW.id OR mobile_e164=NEW.mobile_e164))
BEGIN SELECT RAISE(ABORT,'erased contact is suppressed'); END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_apply AFTER INSERT ON customer_erasure_receipts
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM leads WHERE tenant_id=NEW.tenant_id AND (id=NEW.lead_id OR mobile_e164=NEW.mobile_e164) AND NOT (id=NEW.lead_id AND mobile_e164=NEW.mobile_e164))
   THEN RAISE(ABORT,'erasure target changed') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM calls WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id)
   OR EXISTS(SELECT 1 FROM calling_jobs WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id)
   OR EXISTS(SELECT 1 FROM industry_campaign_candidates WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id)
   OR EXISTS(SELECT 1 FROM industry_notice_jobs WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id)
   OR EXISTS(SELECT 1 FROM whatsapp_messages WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id AND status IN ('unknown','submitted'))
   OR EXISTS(SELECT 1 FROM whatsapp_event_receipts WHERE tenant_id=NEW.tenant_id AND event_key LIKE 'batch:%' AND processed_at IS NULL)
   THEN RAISE(ABORT,'retained or unresolved delivery history') END;
 UPDATE whatsapp_event_receipts SET payload_json='{}',processed_at=COALESCE(processed_at,NEW.erased_at)
 WHERE tenant_id=NEW.tenant_id AND event_key LIKE 'status:%' AND
 (json_extract(payload_json,'$.recipient') IN (NEW.mobile_e164,substr(NEW.mobile_e164,2))
  OR json_extract(payload_json,'$.id') IN (SELECT provider_message_id FROM whatsapp_messages WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id));
 DELETE FROM whatsapp_messages WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id;
 DELETE FROM whatsapp_inbound_messages WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id;
 DELETE FROM whatsapp_threads WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id;
 DELETE FROM whatsapp_permissions WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id;
 DELETE FROM site_visits WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id;
 DELETE FROM lead_opt_out_events WHERE tenant_id=NEW.tenant_id AND lead_id=NEW.lead_id;
 DELETE FROM leads WHERE tenant_id=NEW.tenant_id AND id=NEW.lead_id;
END;
CREATE TRIGGER IF NOT EXISTS trg_erasure_late_status AFTER INSERT ON whatsapp_event_receipts
WHEN NEW.event_key LIKE 'status:%' AND EXISTS(SELECT 1 FROM customer_erasure_receipts WHERE tenant_id=NEW.tenant_id AND mobile_e164 IN (json_extract(NEW.payload_json,'$.recipient'),'+'||json_extract(NEW.payload_json,'$.recipient')))
BEGIN
 UPDATE whatsapp_event_receipts SET payload_json='{}',processed_at=COALESCE(NEW.processed_at,NEW.received_at)
 WHERE tenant_id=NEW.tenant_id AND event_key=NEW.event_key;
END;
