-- A settled, verified custom call can create one staff work item, not a new call.
-- No seeded tasks, no automatic contact, no rewrite of existing CRM profile fields.
CREATE TABLE IF NOT EXISTS ai_behavior_followups (
 tenant_id TEXT NOT NULL,job_id TEXT NOT NULL,lead_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN('callback','staff_handoff','human_review','review_not_interested')),
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN('open','closed')),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 closed_at INTEGER,closed_by TEXT,resolution TEXT CHECK(resolution IN('handled','dismissed')),
 PRIMARY KEY(tenant_id,job_id),
 FOREIGN KEY(tenant_id,job_id) REFERENCES ai_behavior_call_jobs(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,lead_id) REFERENCES leads(tenant_id,id) ON DELETE RESTRICT,
 CHECK((state='open' AND closed_at IS NULL AND closed_by IS NULL AND resolution IS NULL) OR
 (state='closed' AND closed_at IS NOT NULL AND typeof(closed_at)='integer' AND closed_at>=created_at AND closed_by IS NOT NULL AND length(closed_by) BETWEEN 1 AND 160 AND resolution IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_behavior_followup_queue ON ai_behavior_followups(tenant_id,state,created_at DESC,job_id);
CREATE TRIGGER IF NOT EXISTS trg_behavior_followup_insert BEFORE INSERT ON ai_behavior_followups
 WHEN NEW.state<>'open' OR NOT EXISTS(
 SELECT 1 FROM ai_behavior_call_jobs j JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
 WHERE j.tenant_id=NEW.tenant_id AND j.id=NEW.job_id AND j.lead_id=NEW.lead_id
 AND j.state='settled' AND j.revoked_at IS NULL AND j.connected_seconds>0 AND j.updated_at=NEW.created_at
 AND json_extract(j.result_json,'$.status')=j.result AND NEW.kind=(CASE
 WHEN j.result='callback_requested' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='request_callback') THEN 'callback'
 WHEN j.result='transfer_requested' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='request_human_transfer') THEN 'staff_handoff'
 WHEN j.result='needs_review' THEN 'human_review'
 WHEN j.result='declined' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='mark_not_interested') THEN 'review_not_interested'
 ELSE NULL END)
 AND l.mobile_e164=j.destination AND l.consent_status<>'denied' AND l.dnd_status<>'blocked'
 AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id)
 AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)))
 BEGIN SELECT RAISE(ABORT,'invalid behavior followup'); END;
CREATE TRIGGER IF NOT EXISTS trg_behavior_followup_update BEFORE UPDATE ON ai_behavior_followups
 WHEN OLD.state<>'open' OR NEW.state<>'closed' OR NEW.tenant_id<>OLD.tenant_id OR NEW.job_id<>OLD.job_id OR NEW.lead_id<>OLD.lead_id OR NEW.kind<>OLD.kind OR NEW.created_at<>OLD.created_at
 OR (NEW.resolution='handled' AND NOT EXISTS(SELECT 1 FROM ai_behavior_call_jobs j JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
 WHERE j.tenant_id=OLD.tenant_id AND j.id=OLD.job_id AND j.lead_id=OLD.lead_id AND l.mobile_e164=j.destination AND l.consent_status<>'denied' AND l.dnd_status<>'blocked'
 AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id)
 AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164))))
 BEGIN SELECT RAISE(ABORT,'immutable or suppressed behavior followup'); END;
CREATE TRIGGER IF NOT EXISTS trg_behavior_followup_delete BEFORE DELETE ON ai_behavior_followups
 BEGIN SELECT RAISE(ABORT,'immutable behavior followup'); END;
CREATE TRIGGER IF NOT EXISTS trg_behavior_followup_settled AFTER UPDATE OF state ON ai_behavior_call_jobs
 WHEN OLD.state='receipt' AND NEW.state='settled'
 BEGIN
 INSERT INTO ai_behavior_followups(tenant_id,job_id,lead_id,kind,created_at)
 SELECT j.tenant_id,j.id,j.lead_id,(CASE
 WHEN j.result='callback_requested' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='request_callback') THEN 'callback'
 WHEN j.result='transfer_requested' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='request_human_transfer') THEN 'staff_handoff'
 WHEN j.result='needs_review' THEN 'human_review'
 WHEN j.result='declined' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='mark_not_interested') THEN 'review_not_interested'
 ELSE NULL END),j.updated_at
 FROM ai_behavior_call_jobs j JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
 WHERE j.tenant_id=NEW.tenant_id AND j.id=NEW.id AND j.revoked_at IS NULL AND j.connected_seconds>0
 AND json_extract(j.result_json,'$.status')=j.result AND (CASE
 WHEN j.result='callback_requested' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='request_callback') THEN 'callback'
 WHEN j.result='transfer_requested' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='request_human_transfer') THEN 'staff_handoff'
 WHEN j.result='needs_review' THEN 'human_review'
 WHEN j.result='declined' AND EXISTS(SELECT 1 FROM json_each(j.result_json,'$.effects') WHERE value='mark_not_interested') THEN 'review_not_interested'
 ELSE NULL END) IS NOT NULL AND l.mobile_e164=j.destination AND l.consent_status<>'denied' AND l.dnd_status<>'blocked'
 AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id)
 AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164));
 END;
CREATE TRIGGER IF NOT EXISTS trg_behavior_followup_note AFTER INSERT ON ai_behavior_followups
 BEGIN
 INSERT INTO lead_notes(tenant_id,id,lead_id,text,actor,created_at)
 VALUES(NEW.tenant_id,'ai-behavior-followup:'||NEW.job_id,NEW.lead_id,
 CASE NEW.kind WHEN 'callback' THEN 'Verified AI call: customer callback requested.'
 WHEN 'staff_handoff' THEN 'Verified AI call: staff handoff requested; no live transfer was performed.'
 WHEN 'human_review' THEN 'Verified AI call: staff review required.'
 ELSE 'Verified AI call: not-interested outcome needs staff review.' END||
 ' See Custom AI calling campaigns for the task. Recheck contact permission before any outreach.',
 'system:ai-behavior',strftime('%Y-%m-%dT%H:%M:%fZ',NEW.created_at/1000.0,'unixepoch'));
 INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at)
 VALUES(NEW.tenant_id,'ai-behavior-followup:'||NEW.job_id,'system:ai-behavior','calling.custom_followup_created',NEW.job_id,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.created_at/1000.0,'unixepoch'));
 END;
CREATE TRIGGER IF NOT EXISTS trg_behavior_followup_closed AFTER UPDATE OF state ON ai_behavior_followups
 WHEN OLD.state='open' AND NEW.state='closed'
 BEGIN
 INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at)
 VALUES(NEW.tenant_id,'ai-behavior-followup-closed:'||NEW.job_id,'human:'||NEW.closed_by,'calling.custom_followup_'||NEW.resolution,NEW.job_id,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.closed_at/1000.0,'unixepoch'));
 END;
