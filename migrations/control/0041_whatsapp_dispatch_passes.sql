-- Durable claims for up to four independently budgeted consumers per cron minute.
CREATE TABLE IF NOT EXISTS whatsapp_dispatch_passes (
 slot_start_ms INTEGER PRIMARY KEY CHECK(slot_start_ms>=0 AND slot_start_ms%60000 BETWEEN 0 AND 3),
 claimed_at TEXT NOT NULL,
 finished_at TEXT,
 outcome TEXT NOT NULL DEFAULT 'claimed' CHECK(outcome IN('claimed','completed','failed'))
);
