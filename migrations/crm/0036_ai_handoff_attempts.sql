-- One independent staff-leg claim per exact customer call. No seeded authorizations.
CREATE TABLE IF NOT EXISTS ai_handoff_attempts (
 tenant_id TEXT NOT NULL,job_id TEXT NOT NULL,id TEXT NOT NULL UNIQUE CHECK(length(id)=36),
 session_id TEXT NOT NULL UNIQUE CHECK(length(session_id)=36),
 route_revision INTEGER NOT NULL CHECK(typeof(route_revision)='integer' AND route_revision>0),
 primary_uuid TEXT NOT NULL UNIQUE CHECK(length(primary_uuid)=36),
 staff_uuid TEXT UNIQUE CHECK(staff_uuid IS NULL OR (length(staff_uuid)=36 AND staff_uuid<>primary_uuid)),
 state TEXT NOT NULL CHECK(state IN('claiming','offered','unused','released','receipt','settled')),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 deadline INTEGER NOT NULL CHECK(deadline>created_at AND deadline<=created_at+600000),
 updated_at INTEGER NOT NULL CHECK(updated_at>=created_at),
 reserved_seconds INTEGER NOT NULL DEFAULT 60 CHECK(reserved_seconds=60),
 offered_at INTEGER,dial_status TEXT CHECK(dial_status IS NULL OR dial_status IN('completed','busy','failed','cancel','timeout','no-answer')),
 optout_at INTEGER,optout_saved_at INTEGER,
 billed_seconds INTEGER,connected_seconds INTEGER,reported_amount TEXT,verified_at INTEGER,
 PRIMARY KEY(tenant_id,job_id),
 FOREIGN KEY(tenant_id,job_id) REFERENCES ai_behavior_call_jobs(tenant_id,id) ON DELETE RESTRICT,
 CHECK((state IN('offered','receipt','settled') AND offered_at IS NOT NULL AND offered_at>=created_at AND offered_at<deadline) OR (state IN('claiming','unused','released') AND offered_at IS NULL)),
 CHECK(optout_saved_at IS NULL OR (optout_at IS NOT NULL AND optout_saved_at>=optout_at)),
 CHECK((state IN('receipt','settled') AND staff_uuid IS NOT NULL AND billed_seconds IS NOT NULL AND billed_seconds BETWEEN 0 AND reserved_seconds AND billed_seconds%30=0 AND connected_seconds IS NOT NULL AND connected_seconds BETWEEN 0 AND billed_seconds AND reported_amount IS NOT NULL AND length(reported_amount) BETWEEN 1 AND 32 AND verified_at IS NOT NULL) OR
 (state NOT IN('receipt','settled') AND billed_seconds IS NULL AND connected_seconds IS NULL AND reported_amount IS NULL AND verified_at IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_handoff_recovery ON ai_handoff_attempts(state,deadline,tenant_id,job_id);
CREATE TRIGGER IF NOT EXISTS trg_handoff_attempt_insert BEFORE INSERT ON ai_handoff_attempts
 WHEN NEW.state<>'claiming' OR NEW.staff_uuid IS NOT NULL OR NEW.dial_status IS NOT NULL OR NEW.optout_at IS NOT NULL OR NEW.optout_saved_at IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM ai_behavior_call_jobs j WHERE j.tenant_id=NEW.tenant_id AND j.id=NEW.job_id AND j.session_id=NEW.session_id AND j.state IN('posting','submitted') AND j.revoked_at IS NULL AND j.release_expires_at>NEW.created_at)
 OR EXISTS(SELECT 1 FROM ai_behavior_call_jobs WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM calling_jobs WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM industry_call_jobs WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM industry_notice_jobs WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'invalid handoff claim'); END;
CREATE TRIGGER IF NOT EXISTS trg_handoff_attempt_update BEFORE UPDATE ON ai_handoff_attempts
 WHEN NEW.tenant_id<>OLD.tenant_id OR NEW.job_id<>OLD.job_id OR NEW.id<>OLD.id OR NEW.session_id<>OLD.session_id OR NEW.route_revision<>OLD.route_revision OR NEW.primary_uuid<>OLD.primary_uuid OR NEW.created_at<>OLD.created_at OR NEW.deadline<>OLD.deadline OR NEW.reserved_seconds<>OLD.reserved_seconds OR NEW.updated_at<OLD.updated_at
 OR (OLD.staff_uuid IS NOT NULL AND NEW.staff_uuid IS NOT OLD.staff_uuid)
 OR (OLD.dial_status IS NOT NULL AND NEW.dial_status IS NOT OLD.dial_status)
 OR (OLD.optout_at IS NOT NULL AND NEW.optout_at IS NOT OLD.optout_at)
 OR (OLD.optout_saved_at IS NOT NULL AND NEW.optout_saved_at IS NOT OLD.optout_saved_at)
 OR (OLD.state<>'claiming' AND NEW.offered_at IS NOT OLD.offered_at)
 OR (OLD.state IN('receipt','settled') AND (NEW.billed_seconds IS NOT OLD.billed_seconds OR NEW.connected_seconds IS NOT OLD.connected_seconds OR NEW.reported_amount IS NOT OLD.reported_amount OR NEW.verified_at IS NOT OLD.verified_at))
 OR NOT((OLD.state='claiming' AND NEW.state IN('offered','unused','released')) OR (OLD.state='unused' AND NEW.state='released') OR (OLD.state='offered' AND NEW.state IN('offered','receipt')) OR (OLD.state='receipt' AND NEW.state IN('receipt','settled')) OR (OLD.state='settled' AND NEW.state='settled'))
 BEGIN SELECT RAISE(ABORT,'immutable handoff attempt'); END;
CREATE TRIGGER IF NOT EXISTS trg_handoff_attempt_delete BEFORE DELETE ON ai_handoff_attempts
 BEGIN SELECT RAISE(ABORT,'immutable handoff attempt'); END;

-- Existing notes remain immutable; future notes must not imply a verified connection.
DROP TRIGGER IF EXISTS trg_behavior_followup_note;
CREATE TRIGGER IF NOT EXISTS trg_behavior_followup_note AFTER INSERT ON ai_behavior_followups
 BEGIN
 INSERT INTO lead_notes(tenant_id,id,lead_id,text,actor,created_at)
 VALUES(NEW.tenant_id,'ai-behavior-followup:'||NEW.job_id,NEW.lead_id,
 CASE NEW.kind WHEN 'callback' THEN 'Verified AI call: customer callback requested.'
 WHEN 'staff_handoff' THEN 'Verified AI call: staff handoff requested; check staff-leg evidence for the outcome.'
 WHEN 'human_review' THEN 'Verified AI call: staff review required.'
 ELSE 'Verified AI call: not-interested outcome needs staff review.' END||
 ' See Custom AI calling campaigns for the task. Recheck contact permission before any outreach.',
 'system:ai-behavior',strftime('%Y-%m-%dT%H:%M:%fZ',NEW.created_at/1000.0,'unixepoch'));
 INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at)
 VALUES(NEW.tenant_id,'ai-behavior-followup:'||NEW.job_id,'system:ai-behavior','calling.custom_followup_created',NEW.job_id,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.created_at/1000.0,'unixepoch'));
 END;
