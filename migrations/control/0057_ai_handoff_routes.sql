-- Tenant-specific immutable routing proposals and operator-reviewed versions.
-- A reviewed route is NOT authorization to place or transfer a call.
CREATE TABLE IF NOT EXISTS ai_handoff_routes (
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 1000000),
 state TEXT NOT NULL CHECK(state IN('proposed','approved','revoked')),
 staff_user_id TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 staff_number TEXT NOT NULL CHECK(length(staff_number)=13 AND substr(staff_number,1,3)='+91' AND substr(staff_number,4,1) IN('6','7','8','9') AND substr(staff_number,4) NOT GLOB '*[^0-9]*'),
 consent_ref TEXT NOT NULL CHECK(length(consent_ref) BETWEEN 4 AND 160),
 provider_ref TEXT CHECK(provider_ref IS NULL OR length(provider_ref) BETWEEN 10 AND 160),
 expires_at INTEGER CHECK(expires_at IS NULL OR typeof(expires_at)='integer'),
 actor_id TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 PRIMARY KEY(tenant_id,revision),
 CHECK((state='proposed' AND provider_ref IS NULL AND expires_at IS NULL) OR
 (state='approved' AND provider_ref IS NOT NULL AND expires_at IS NOT NULL AND expires_at>created_at AND expires_at<=created_at+2592000000) OR
 (state='revoked' AND provider_ref IS NULL AND expires_at IS NULL))
);
CREATE TRIGGER IF NOT EXISTS trg_handoff_route_insert BEFORE INSERT ON ai_handoff_routes
BEGIN
 SELECT CASE WHEN NEW.revision<>COALESCE((SELECT MAX(revision) FROM ai_handoff_routes WHERE tenant_id=NEW.tenant_id),0)+1
 THEN RAISE(ABORT,'handoff route revision conflict') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM tenants t JOIN human_users u ON u.id=NEW.actor_id
 WHERE t.id=NEW.tenant_id AND t.status='active' AND t.storage_mode='shared' AND u.status='active'
 AND ((u.global_role='super_admin' AND EXISTS(SELECT 1 FROM human_mfa_settings m WHERE m.user_id=u.id AND m.enabled_at IS NOT NULL))
 OR (NEW.state<>'approved' AND u.global_role='user' AND EXISTS(SELECT 1 FROM tenant_memberships m WHERE m.tenant_id=t.id AND m.user_id=u.id AND m.role='client_admin' AND m.status='active'))))
 THEN RAISE(ABORT,'handoff route actor unauthorized') END;
 SELECT CASE WHEN NEW.state<>'revoked' AND NOT EXISTS(SELECT 1 FROM tenant_memberships m JOIN human_users u ON u.id=m.user_id
 WHERE m.tenant_id=NEW.tenant_id AND m.user_id=NEW.staff_user_id AND m.status='active' AND u.status='active')
 THEN RAISE(ABORT,'handoff staff not active') END;
 SELECT CASE WHEN NEW.state IN('approved','revoked') AND NOT EXISTS(SELECT 1 FROM ai_handoff_routes p
 WHERE p.tenant_id=NEW.tenant_id AND p.revision=NEW.revision-1 AND p.staff_user_id=NEW.staff_user_id AND p.staff_number=NEW.staff_number AND p.consent_ref=NEW.consent_ref
 AND p.created_at<=NEW.created_at AND ((NEW.state='approved' AND p.state='proposed') OR (NEW.state='revoked' AND p.state IN('proposed','approved'))))
 THEN RAISE(ABORT,'handoff route transition invalid') END;
END;
CREATE TRIGGER IF NOT EXISTS trg_handoff_route_no_update BEFORE UPDATE ON ai_handoff_routes
 BEGIN SELECT RAISE(ABORT,'immutable handoff route'); END;
CREATE TRIGGER IF NOT EXISTS trg_handoff_route_no_delete BEFORE DELETE ON ai_handoff_routes
 BEGIN SELECT RAISE(ABORT,'immutable handoff route'); END;
CREATE TRIGGER IF NOT EXISTS trg_handoff_route_audit AFTER INSERT ON ai_handoff_routes
 BEGIN
 INSERT INTO tenant_audit_events(id,tenant_id,actor,action,target_id,detail_json,created_at)
 VALUES('handoff-route:'||NEW.tenant_id||':'||NEW.revision,NEW.tenant_id,NEW.actor_id,'handoff.route_'||NEW.state,NEW.staff_user_id,json_object('revision',NEW.revision),strftime('%Y-%m-%dT%H:%M:%fZ',NEW.created_at/1000.0,'unixepoch'));
 END;
