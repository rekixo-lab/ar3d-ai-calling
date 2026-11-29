CREATE TABLE IF NOT EXISTS team_password_resets (
 user_id TEXT PRIMARY KEY REFERENCES human_users(id) ON DELETE CASCADE,
 issued_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64),
 expires_at INTEGER NOT NULL,
 failures INTEGER NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 5),
 CHECK(user_id<>issued_by)
);
CREATE TRIGGER IF NOT EXISTS clear_team_resets_on_identity_change
AFTER UPDATE OF global_role,status,email,password_hash ON human_users
BEGIN
 DELETE FROM team_password_resets WHERE user_id=NEW.id OR issued_by=NEW.id;
END;
