-- Separate owner-funded language-model allowance. Store no transcript,
-- selected answer, customer data, token, or raw provider response.
CREATE TABLE IF NOT EXISTS ai_semantic_request_claims (
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 session_id TEXT NOT NULL REFERENCES scripted_phone_pilots(id) ON DELETE RESTRICT,
 turn INTEGER NOT NULL CHECK(typeof(turn)='integer' AND turn BETWEEN 0 AND 59),
 day_utc TEXT NOT NULL CHECK(length(day_utc)=10),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0 AND day_utc=strftime('%Y-%m-%d',created_at/1000,'unixepoch')),
 approval_ref TEXT NOT NULL CHECK(length(approval_ref) BETWEEN 10 AND 160),
 request_bytes INTEGER NOT NULL CHECK(typeof(request_bytes)='integer' AND request_bytes BETWEEN 1 AND 4096),
 PRIMARY KEY(session_id,turn)
);
CREATE INDEX IF NOT EXISTS idx_ai_semantic_daily_claim ON ai_semantic_request_claims(day_utc);
CREATE TRIGGER IF NOT EXISTS trg_ai_semantic_claim_insert BEFORE INSERT ON ai_semantic_request_claims
 WHEN (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE day_utc=NEW.day_utc)>=1000
 OR (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE session_id=NEW.session_id)>=2
 OR NOT EXISTS(SELECT 1 FROM scripted_phone_pilots s JOIN tenants t ON t.id=s.tenant_id
 WHERE s.id=NEW.session_id AND s.tenant_id=NEW.tenant_id AND t.status='active'
 AND s.phase='question' AND s.hangup_at IS NULL AND s.turn=NEW.turn AND s.expires_at>NEW.created_at
 AND json_extract(s.survey_json,'$.phoneMeta.mode')='ai_behavior_call_v1'
 AND json_extract(s.survey_json,'$.phoneMeta.streamState')='claimed')
 BEGIN SELECT RAISE(ABORT,'invalid or excessive semantic claim'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_semantic_claim_update BEFORE UPDATE ON ai_semantic_request_claims BEGIN SELECT RAISE(ABORT,'immutable semantic claim'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_semantic_claim_delete BEFORE DELETE ON ai_semantic_request_claims BEGIN SELECT RAISE(ABORT,'immutable semantic claim'); END;
