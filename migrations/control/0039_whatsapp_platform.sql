CREATE TABLE whatsapp_platform (
 id INTEGER PRIMARY KEY CHECK(id=1),
 app_id TEXT NOT NULL,
 config_id TEXT NOT NULL,
 secrets TEXT NOT NULL,
 verify_token_hash TEXT NOT NULL
);
