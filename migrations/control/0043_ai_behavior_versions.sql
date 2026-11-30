-- Tenant-scoped immutable universal AI behavior drafts. No live calling authorization.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS ai_behavior_versions (
 tenant_id TEXT NOT NULL REFERENCES tenants(id),
 agent_id TEXT NOT NULL CHECK(length(agent_id)=36),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 100),
 config_json TEXT NOT NULL CHECK(json_valid(config_json) AND json_type(config_json)='object' AND length(config_json) BETWEEN 2 AND 24000),
 config_sha256 TEXT NOT NULL CHECK(length(config_sha256)=64 AND config_sha256 NOT GLOB '*[^0-9a-f]*'),
 created_by TEXT NOT NULL REFERENCES human_users(id),
 created_at TEXT NOT NULL,
 PRIMARY KEY(tenant_id,agent_id,revision)
);
CREATE TRIGGER IF NOT EXISTS trg_ai_behavior_version_sequence
BEFORE INSERT ON ai_behavior_versions
WHEN NEW.revision<>COALESCE((SELECT MAX(revision) FROM ai_behavior_versions WHERE tenant_id=NEW.tenant_id AND agent_id=NEW.agent_id),0)+1
BEGIN SELECT RAISE(ABORT,'AI behavior revision must advance once'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_behavior_version_immutable
BEFORE UPDATE ON ai_behavior_versions
BEGIN SELECT RAISE(ABORT,'AI behavior version is immutable'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_behavior_version_no_delete
BEFORE DELETE ON ai_behavior_versions
BEGIN SELECT RAISE(ABORT,'AI behavior version history is immutable'); END;
