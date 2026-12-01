-- Bounded grounded voice replies: one LLM selection/generation per turn,
-- at most 20 per call and 40 globally per minute. Store no transcript,
-- generated text, audio, customer identifiers or provider response.
CREATE INDEX IF NOT EXISTS idx_ai_semantic_minute_claim ON ai_semantic_request_claims(created_at);
DROP TRIGGER IF EXISTS trg_ai_semantic_claim_insert;
CREATE TRIGGER trg_ai_semantic_claim_insert BEFORE INSERT ON ai_semantic_request_claims
 WHEN (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE day_utc=NEW.day_utc)>=1000
 OR (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE session_id=NEW.session_id)>=20
 OR (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE session_id=NEW.session_id AND created_at>NEW.created_at-30000)>=1
 OR (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE created_at>NEW.created_at-60000)>=40
 OR NOT EXISTS(SELECT 1 FROM scripted_phone_pilots s JOIN tenants t ON t.id=s.tenant_id
 WHERE s.id=NEW.session_id AND s.tenant_id=NEW.tenant_id AND t.status='active'
 AND s.phase='question' AND s.hangup_at IS NULL AND s.turn=NEW.turn AND s.expires_at>NEW.created_at
 AND json_extract(s.survey_json,'$.phoneMeta.mode')='ai_behavior_call_v1'
 AND json_extract(s.survey_json,'$.phoneMeta.streamState')='claimed')
 BEGIN SELECT RAISE(ABORT,'invalid or excessive grounded reply claim'); END;
