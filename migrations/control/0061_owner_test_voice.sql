-- Immutable configuration review and version-pinned private audio assets.
-- No calling authorization, no seeded balance and no provider request.
CREATE TABLE IF NOT EXISTS ai_owner_test_reviews (
 tenant_id TEXT NOT NULL, agent_id TEXT NOT NULL, revision INTEGER NOT NULL,
 config_sha256 TEXT NOT NULL CHECK(length(config_sha256)=64),
 scope_hash TEXT NOT NULL CHECK(length(scope_hash)=64),
 decision TEXT NOT NULL CHECK(decision IN('approved','rejected')),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 10 AND 300),
 reviewed_by TEXT NOT NULL REFERENCES human_users(id), reviewed_at TEXT NOT NULL,
 PRIMARY KEY(tenant_id,agent_id,revision),
 FOREIGN KEY(tenant_id,agent_id,revision) REFERENCES ai_behavior_versions(tenant_id,agent_id,revision)
);
CREATE TRIGGER IF NOT EXISTS trg_ai_owner_test_review_insert
BEFORE INSERT ON ai_owner_test_reviews
WHEN NOT EXISTS(SELECT 1 FROM ai_behavior_versions v JOIN human_users u ON u.id=NEW.reviewed_by
 WHERE v.tenant_id=NEW.tenant_id AND v.agent_id=NEW.agent_id AND v.revision=NEW.revision
 AND v.config_sha256=NEW.config_sha256 AND v.created_by=NEW.reviewed_by
 AND u.global_role='super_admin' AND u.status='active')
BEGIN SELECT RAISE(ABORT,'invalid owner test review'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_owner_test_review_immutable BEFORE UPDATE ON ai_owner_test_reviews
BEGIN SELECT RAISE(ABORT,'behavior review is immutable'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_owner_test_review_no_delete BEFORE DELETE ON ai_owner_test_reviews
BEGIN SELECT RAISE(ABORT,'behavior review is immutable'); END;

CREATE TABLE IF NOT EXISTS ai_owner_test_audio_assets (
 tenant_id TEXT NOT NULL, agent_id TEXT NOT NULL, revision INTEGER NOT NULL,
 prompt_id TEXT NOT NULL CHECK(length(prompt_id) BETWEEN 1 AND 40),
 config_sha256 TEXT NOT NULL CHECK(length(config_sha256)=64),
 speech_sha256 TEXT NOT NULL CHECK(length(speech_sha256)=64),
 source TEXT NOT NULL CHECK(source IN('uploaded','generated')),
 state TEXT NOT NULL DEFAULT 'claimed' CHECK(state IN('claimed','ready','failed','approved','rejected')),
 reserved_micros INTEGER NOT NULL CHECK(typeof(reserved_micros)='integer' AND reserved_micros BETWEEN 0 AND 100000000),
 funding_sequence INTEGER REFERENCES provider_balance_snapshots(sequence),
 claimed_by TEXT NOT NULL REFERENCES human_users(id), claimed_at TEXT NOT NULL,
 finished_at TEXT, audio_sha256 TEXT, byte_count INTEGER,
 reviewed_by TEXT REFERENCES human_users(id), reviewed_at TEXT, review_reason TEXT,
 PRIMARY KEY(tenant_id,agent_id,revision,prompt_id),
 FOREIGN KEY(tenant_id,agent_id,revision) REFERENCES ai_owner_test_reviews(tenant_id,agent_id,revision),
 CHECK((source='uploaded' AND reserved_micros=0 AND funding_sequence IS NULL) OR
 (source='generated' AND reserved_micros>0 AND funding_sequence IS NOT NULL)),
 CHECK((state='claimed' AND finished_at IS NULL) OR (state<>'claimed' AND finished_at IS NOT NULL)),
 CHECK((state IN('claimed','failed') AND audio_sha256 IS NULL AND byte_count IS NULL) OR
 (state IN('ready','approved','rejected') AND audio_sha256 IS NOT NULL AND length(audio_sha256)=64
 AND audio_sha256 NOT GLOB '*[^0-9a-f]*' AND byte_count BETWEEN 4 AND 524288)),
 CHECK((state IN('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL
 AND review_reason IS NOT NULL AND length(review_reason) BETWEEN 10 AND 300 AND reviewed_by=claimed_by)
 OR (state NOT IN('approved','rejected') AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_reason IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_ai_owner_test_audio_funding ON ai_owner_test_audio_assets(source,state,finished_at);
CREATE TRIGGER IF NOT EXISTS trg_ai_owner_test_audio_insert BEFORE INSERT ON ai_owner_test_audio_assets
WHEN NEW.state<>'claimed' OR NOT EXISTS(SELECT 1 FROM ai_owner_test_reviews r
 WHERE r.tenant_id=NEW.tenant_id AND r.agent_id=NEW.agent_id AND r.revision=NEW.revision
 AND r.config_sha256=NEW.config_sha256 AND r.decision='approved' AND r.reviewed_by=NEW.claimed_by)
 OR (NEW.source='generated' AND NOT EXISTS(SELECT 1 FROM provider_balance_snapshots s
 WHERE s.sequence=NEW.funding_sequence AND s.provider='sarvam'))
BEGIN SELECT RAISE(ABORT,'invalid behavior audio claim'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_owner_test_audio_transition BEFORE UPDATE ON ai_owner_test_audio_assets
WHEN NEW.tenant_id<>OLD.tenant_id OR NEW.agent_id<>OLD.agent_id OR NEW.revision<>OLD.revision
 OR NEW.prompt_id<>OLD.prompt_id OR NEW.config_sha256<>OLD.config_sha256 OR NEW.speech_sha256<>OLD.speech_sha256
 OR NEW.source<>OLD.source OR NEW.reserved_micros<>OLD.reserved_micros OR NEW.funding_sequence IS NOT OLD.funding_sequence
 OR NEW.claimed_by<>OLD.claimed_by OR NEW.claimed_at<>OLD.claimed_at
 OR NOT ((OLD.state='claimed' AND NEW.state IN('ready','failed'))
 OR (OLD.state='ready' AND NEW.state IN('approved','rejected') AND NEW.finished_at IS OLD.finished_at
 AND NEW.audio_sha256 IS OLD.audio_sha256 AND NEW.byte_count IS OLD.byte_count))
BEGIN SELECT RAISE(ABORT,'immutable behavior audio reservation'); END;
CREATE TRIGGER IF NOT EXISTS trg_ai_owner_test_audio_no_delete BEFORE DELETE ON ai_owner_test_audio_assets
BEGIN SELECT RAISE(ABORT,'behavior audio history is immutable'); END;
