-- Apply as one atomic D1 file import. Preserve existing rows and rebuild the

-- phone checks with patterns shorter than the D1 LIKE/GLOB limit.

-- Copy dependent jobs before dropping their parents, then restore parents first.

CREATE TABLE phone_check_copy_lead_consent_claims AS SELECT * FROM lead_consent_claims;

CREATE TABLE phone_check_copy_industry_notice_jobs AS SELECT * FROM industry_notice_jobs;

CREATE TABLE phone_check_copy_ai_behavior_call_jobs AS SELECT * FROM ai_behavior_call_jobs;

CREATE TABLE phone_check_copy_ai_behavior_followups AS SELECT * FROM ai_behavior_followups;

CREATE TABLE phone_check_copy_ai_handoff_attempts AS SELECT * FROM ai_handoff_attempts;

DROP TABLE ai_handoff_attempts;

DROP TABLE ai_behavior_followups;

DROP TABLE ai_behavior_call_jobs;

DROP TABLE industry_notice_jobs;

DROP TABLE lead_consent_claims;

CREATE TABLE lead_consent_claims (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  lead_id TEXT NOT NULL,
  destination TEXT NOT NULL CHECK(length(destination)=13 AND (destination GLOB '+91[6-9]?????????' AND substr(destination,4) NOT GLOB '*[^0-9]*' AND length(CAST(destination AS BLOB))=13)),
  declared_status TEXT NOT NULL CHECK(declared_status IN('yes','no','unknown')),
  consent_type TEXT CHECK(consent_type IS NULL OR consent_type IN('explicit','inferred','service')),
  purpose_code TEXT CHECK(purpose_code IS NULL OR (
    length(purpose_code) BETWEEN 3 AND 64 AND
    purpose_code GLOB '[a-z]*' AND purpose_code NOT GLOB '*[^a-z0-9_]*'
  )),
  channel TEXT CHECK(channel IS NULL OR channel IN(
    'website_form','signed_form','in_person','phone','whatsapp','sms','email',
    'referral','existing_relationship','other'
  )),
  evidence_reference TEXT CHECK(evidence_reference IS NULL OR length(evidence_reference) BETWEEN 4 AND 160),
  captured_at TEXT,
  expires_at TEXT,
  source_name TEXT CHECK(source_name IS NULL OR length(source_name) BETWEEN 1 AND 80),
  source_reference TEXT CHECK(source_reference IS NULL OR length(source_reference) BETWEEN 4 AND 160),
  submitted_by TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK(review_status IN('pending','approved','rejected')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  review_reason TEXT CHECK(review_reason IS NULL OR length(review_reason)<=500),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY(tenant_id,lead_id) REFERENCES leads(tenant_id,id) ON DELETE CASCADE,
  CHECK(
    (review_status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_reason IS NULL)
    OR
    (review_status='approved' AND declared_status='yes' AND consent_type IS NOT NULL
      AND purpose_code IS NOT NULL AND channel IS NOT NULL AND evidence_reference IS NOT NULL
      AND captured_at IS NOT NULL AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL
      AND (consent_type='explicit' OR expires_at IS NOT NULL)
      AND review_reason IS NULL)
    OR
    (review_status='rejected' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL
      AND review_reason IS NOT NULL AND length(trim(review_reason)) BETWEEN 4 AND 500)
  )
);

INSERT INTO lead_consent_claims SELECT * FROM phone_check_copy_lead_consent_claims;

DROP TABLE phone_check_copy_lead_consent_claims;

CREATE TABLE industry_notice_jobs (
 tenant_id TEXT NOT NULL,id TEXT NOT NULL UNIQUE,lead_id TEXT NOT NULL,
 snapshot_id TEXT NOT NULL,graph_sha256 TEXT NOT NULL CHECK(length(graph_sha256)=64 AND graph_sha256 NOT GLOB '*[^0-9a-f]*'),
 template_id TEXT NOT NULL CHECK(template_id IN('appointment_reminder_v1','finance_due_notice_v1','banking_service_v1','insurance_renewal_v1')),
 language TEXT NOT NULL CHECK(language IN('hi','en')),
 delivery_mode TEXT NOT NULL CHECK(delivery_mode IN('general','verified')),
 destination TEXT NOT NULL CHECK((destination GLOB '+91[6-9]?????????' AND substr(destination,4) NOT GLOB '*[^0-9]*' AND length(CAST(destination AS BLOB))=13)),
 lead_updated_at TEXT NOT NULL,
 review_sha256 TEXT NOT NULL CHECK(length(review_sha256)=64 AND review_sha256 NOT GLOB '*[^0-9a-f]*'),
 consent_ref TEXT NOT NULL CHECK(length(consent_ref) BETWEEN 4 AND 160),
 dnd_ref TEXT NOT NULL CHECK(length(dnd_ref) BETWEEN 4 AND 160),
 provider_ref TEXT NOT NULL CHECK(length(provider_ref) BETWEEN 10 AND 160),
 private_speech_ref TEXT CHECK(private_speech_ref IS NULL OR length(private_speech_ref) BETWEEN 10 AND 160),
 reviewed_by TEXT NOT NULL,reviewed_at INTEGER NOT NULL,review_expires_at INTEGER NOT NULL CHECK(review_expires_at>reviewed_at AND review_expires_at<=reviewed_at+7776000000),
 state TEXT NOT NULL DEFAULT 'reviewed' CHECK(state IN('reviewed','authorized','claiming','funded','claimed','posting','submitted','unknown','no_post','not_submitted','blocked','revoked','receipt','settled')),
 actor_id TEXT,authorized_at INTEGER,release_expires_at INTEGER,
 claimed_at INTEGER,session_id TEXT UNIQUE,
 revoked_at INTEGER,revoked_by TEXT,
 updated_at INTEGER NOT NULL CHECK(updated_at>=reviewed_at),
 request_id TEXT UNIQUE,call_uuid TEXT UNIQUE,hangup_at INTEGER,
 billed_seconds INTEGER CHECK(billed_seconds BETWEEN 0 AND 90 AND billed_seconds%30=0),
 connected_seconds INTEGER CHECK(connected_seconds BETWEEN 0 AND billed_seconds),
 reported_amount TEXT CHECK(length(reported_amount) BETWEEN 1 AND 32),
 result TEXT CHECK(result IN('announcement_issued','declined','ended','needs_review')),
 verified_at INTEGER,
 PRIMARY KEY(tenant_id,id),FOREIGN KEY(tenant_id,lead_id) REFERENCES leads(tenant_id,id) ON DELETE RESTRICT,
 CHECK((delivery_mode='verified')=(private_speech_ref IS NOT NULL)),
 CHECK((actor_id IS NULL AND authorized_at IS NULL AND release_expires_at IS NULL) OR
       (actor_id IS NOT NULL AND authorized_at>=reviewed_at AND release_expires_at>authorized_at AND release_expires_at<=authorized_at+3600000 AND release_expires_at<=review_expires_at)),
 CHECK(state IN('reviewed','revoked') OR actor_id IS NOT NULL),
 CHECK(claimed_at IS NULL OR (authorized_at IS NOT NULL AND claimed_at>=authorized_at AND claimed_at<release_expires_at)),
 CHECK(state NOT IN('claiming','funded','claimed','posting','submitted','unknown','no_post','not_submitted','receipt','settled') OR claimed_at IS NOT NULL),
 CHECK(state NOT IN('claimed','posting','submitted','receipt','settled') OR session_id IS NOT NULL),
 CHECK((revoked_at IS NULL)=(revoked_by IS NULL)),
 CHECK((state IN('receipt','settled') AND request_id IS NOT NULL AND call_uuid IS NOT NULL AND hangup_at IS NOT NULL AND billed_seconds IS NOT NULL AND connected_seconds IS NOT NULL AND reported_amount IS NOT NULL AND result IS NOT NULL AND verified_at IS NOT NULL) OR
       (state NOT IN('receipt','settled') AND request_id IS NULL AND call_uuid IS NULL AND hangup_at IS NULL AND billed_seconds IS NULL AND connected_seconds IS NULL AND reported_amount IS NULL AND result IS NULL AND verified_at IS NULL))
);

INSERT INTO industry_notice_jobs SELECT * FROM phone_check_copy_industry_notice_jobs;

DROP TABLE phone_check_copy_industry_notice_jobs;

CREATE TABLE ai_behavior_call_jobs (
 tenant_id TEXT NOT NULL,id TEXT NOT NULL UNIQUE,lead_id TEXT NOT NULL,
 agent_id TEXT NOT NULL CHECK(length(agent_id)=36),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 100),
 config_sha256 TEXT NOT NULL CHECK(length(config_sha256)=64 AND config_sha256 NOT GLOB '*[^0-9a-f]*'),
 manifest_sha256 TEXT NOT NULL CHECK(length(manifest_sha256)=64 AND manifest_sha256 NOT GLOB '*[^0-9a-f]*'),
 purpose_code TEXT NOT NULL CHECK(length(purpose_code) BETWEEN 3 AND 64 AND purpose_code NOT GLOB '*[^a-z0-9_]*'), 
 max_seconds INTEGER NOT NULL CHECK(typeof(max_seconds)='integer' AND max_seconds BETWEEN 90 AND 600 AND max_seconds%30=0),
 language TEXT NOT NULL CHECK(language IN('hi','en')),
 destination TEXT NOT NULL CHECK((destination GLOB '+91[6-9]?????????' AND substr(destination,4) NOT GLOB '*[^0-9]*' AND length(CAST(destination AS BLOB))=13)),
 lead_updated_at TEXT NOT NULL,
 review_sha256 TEXT NOT NULL CHECK(length(review_sha256)=64 AND review_sha256 NOT GLOB '*[^0-9a-f]*'),
 consent_ref TEXT NOT NULL CHECK(length(consent_ref) BETWEEN 4 AND 160),
 dnd_ref TEXT NOT NULL CHECK(length(dnd_ref) BETWEEN 4 AND 160),
 provider_ref TEXT NOT NULL CHECK(length(provider_ref) BETWEEN 10 AND 160),
 provider_account_id TEXT NOT NULL CHECK(length(provider_account_id) BETWEEN 8 AND 64),
 caller TEXT NOT NULL CHECK((caller GLOB '+91[1-9]?????????' AND substr(caller,4) NOT GLOB '*[^0-9]*' AND length(CAST(caller AS BLOB))=13)),
 reviewed_by TEXT NOT NULL,reviewed_at INTEGER NOT NULL,review_expires_at INTEGER NOT NULL CHECK(review_expires_at>reviewed_at AND review_expires_at<=reviewed_at+7776000000),
 state TEXT NOT NULL DEFAULT 'reviewed' CHECK(state IN('reviewed','authorized','claiming','funded','claimed','posting','submitted','unknown','no_post','not_submitted','blocked','revoked','receipt','settled')),
 actor_id TEXT,authorized_at INTEGER,release_expires_at INTEGER,
 claimed_at INTEGER,session_id TEXT UNIQUE,
 revoked_at INTEGER,revoked_by TEXT,
 updated_at INTEGER NOT NULL CHECK(updated_at>=reviewed_at),
 request_id TEXT UNIQUE,call_uuid TEXT UNIQUE,hangup_at INTEGER,
 billed_seconds INTEGER CHECK(billed_seconds BETWEEN 0 AND max_seconds AND billed_seconds%30=0),
 connected_seconds INTEGER CHECK(connected_seconds BETWEEN 0 AND billed_seconds),
 reported_amount TEXT CHECK(length(reported_amount) BETWEEN 1 AND 32),
 result TEXT CHECK(result IN('completed','declined','ended','needs_review','callback_requested','transfer_requested','opted_out')),
 result_json TEXT CHECK(result_json IS NULL OR (length(result_json)<=12000 AND json_valid(result_json) AND json_type(result_json)='object')),
 verified_at INTEGER,
 PRIMARY KEY(tenant_id,id),FOREIGN KEY(tenant_id,lead_id) REFERENCES leads(tenant_id,id) ON DELETE RESTRICT,
 CHECK((actor_id IS NULL AND authorized_at IS NULL AND release_expires_at IS NULL) OR
       (actor_id IS NOT NULL AND authorized_at>=reviewed_at AND release_expires_at>authorized_at AND release_expires_at<=authorized_at+3600000 AND release_expires_at<=review_expires_at)),
 CHECK(state IN('reviewed','revoked') OR actor_id IS NOT NULL),
 CHECK(claimed_at IS NULL OR (authorized_at IS NOT NULL AND claimed_at>=authorized_at AND claimed_at<release_expires_at)),
 CHECK(state NOT IN('claiming','funded','claimed','posting','submitted','unknown','no_post','not_submitted','receipt','settled') OR claimed_at IS NOT NULL),
 CHECK(state NOT IN('claimed','posting','submitted','receipt','settled') OR session_id IS NOT NULL),
 CHECK((revoked_at IS NULL)=(revoked_by IS NULL)),
 CHECK((state IN('receipt','settled') AND request_id IS NOT NULL AND call_uuid IS NOT NULL AND hangup_at IS NOT NULL AND billed_seconds IS NOT NULL AND connected_seconds IS NOT NULL AND reported_amount IS NOT NULL AND result IS NOT NULL AND result_json IS NOT NULL AND verified_at IS NOT NULL) OR
       (state NOT IN('receipt','settled') AND request_id IS NULL AND call_uuid IS NULL AND hangup_at IS NULL AND billed_seconds IS NULL AND connected_seconds IS NULL AND reported_amount IS NULL AND result IS NULL AND result_json IS NULL AND verified_at IS NULL))
);

INSERT INTO ai_behavior_call_jobs SELECT * FROM phone_check_copy_ai_behavior_call_jobs;

DROP TABLE phone_check_copy_ai_behavior_call_jobs;

CREATE TABLE ai_behavior_followups (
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

INSERT INTO ai_behavior_followups SELECT * FROM phone_check_copy_ai_behavior_followups;

DROP TABLE phone_check_copy_ai_behavior_followups;

CREATE TABLE ai_handoff_attempts (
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

INSERT INTO ai_handoff_attempts SELECT * FROM phone_check_copy_ai_handoff_attempts;

DROP TABLE phone_check_copy_ai_handoff_attempts;

DROP TRIGGER trg_industry_job_insert;

CREATE TRIGGER trg_industry_job_insert BEFORE INSERT ON industry_call_jobs
 WHEN NEW.state<>'prepared' OR NOT EXISTS(
  SELECT 1 FROM industry_campaigns c JOIN industry_recipient_reviews v ON v.tenant_id=c.tenant_id AND v.campaign_id=c.id
  JOIN leads l ON l.tenant_id=v.tenant_id AND l.id=v.lead_id
  WHERE c.tenant_id=NEW.tenant_id AND c.id=NEW.campaign_id AND c.archived_at IS NULL
  AND c.snapshot_id=NEW.snapshot_id AND c.graph_sha256=NEW.graph_sha256 AND c.purpose=NEW.purpose
  AND v.lead_id=NEW.lead_id AND v.revision=NEW.review_revision
  AND v.revision=(SELECT MAX(r.revision) FROM industry_recipient_reviews r WHERE r.tenant_id=v.tenant_id AND r.campaign_id=v.campaign_id AND r.lead_id=v.lead_id)
  AND v.decision='cleared' AND v.expires_at=NEW.review_expires_at AND v.expires_at>NEW.created_at
  AND v.destination=l.mobile_e164 AND v.lead_updated_at=l.updated_at
  AND (l.mobile_e164 GLOB '+91[6-9]?????????' AND substr(l.mobile_e164,4) NOT GLOB '*[^0-9]*' AND length(CAST(l.mobile_e164 AS BLOB))=13)
  AND l.consent_status<>'denied' AND l.dnd_status<>'blocked'
  AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id))
 BEGIN SELECT RAISE(ABORT,'invalid prepared industry job'); END;

CREATE UNIQUE INDEX idx_notice_active_lead ON industry_notice_jobs(tenant_id,lead_id)
 WHERE state NOT IN('settled','not_submitted','blocked','revoked');

CREATE INDEX idx_notice_queue ON industry_notice_jobs(state,release_expires_at,tenant_id,id);

CREATE INDEX idx_notice_tenant ON industry_notice_jobs(tenant_id,reviewed_at DESC,id);

CREATE TRIGGER trg_notice_job_insert BEFORE INSERT ON industry_notice_jobs
 WHEN NEW.state<>'reviewed' OR NEW.updated_at<>NEW.reviewed_at OR NEW.actor_id IS NOT NULL OR NEW.claimed_at IS NOT NULL OR NEW.session_id IS NOT NULL OR NEW.revoked_at IS NOT NULL
 OR EXISTS(SELECT 1 FROM calling_jobs p WHERE p.id=NEW.id)
 OR EXISTS(SELECT 1 FROM industry_call_jobs p WHERE p.id=NEW.id)
 OR NOT EXISTS(SELECT 1 FROM leads l WHERE l.tenant_id=NEW.tenant_id AND l.id=NEW.lead_id
  AND l.mobile_e164=NEW.destination AND l.updated_at=NEW.lead_updated_at AND l.consent_status<>'denied' AND l.dnd_status<>'blocked'
  AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id))
 BEGIN SELECT RAISE(ABORT,'invalid notice review'); END;

CREATE TRIGGER trg_notice_job_update BEFORE UPDATE ON industry_notice_jobs
 WHEN NEW.tenant_id<>OLD.tenant_id OR NEW.id<>OLD.id OR NEW.lead_id<>OLD.lead_id
 OR NEW.snapshot_id<>OLD.snapshot_id OR NEW.graph_sha256<>OLD.graph_sha256 OR NEW.template_id<>OLD.template_id
 OR NEW.language<>OLD.language OR NEW.delivery_mode<>OLD.delivery_mode OR NEW.destination<>OLD.destination
 OR NEW.lead_updated_at<>OLD.lead_updated_at OR NEW.review_sha256<>OLD.review_sha256 OR NEW.consent_ref<>OLD.consent_ref
 OR NEW.dnd_ref<>OLD.dnd_ref OR NEW.provider_ref<>OLD.provider_ref OR NEW.private_speech_ref IS NOT OLD.private_speech_ref
 OR NEW.reviewed_by<>OLD.reviewed_by OR NEW.reviewed_at<>OLD.reviewed_at OR NEW.review_expires_at<>OLD.review_expires_at
 OR NEW.updated_at<OLD.updated_at
 OR (NOT(OLD.state='reviewed' AND NEW.state='authorized') AND (NEW.actor_id IS NOT OLD.actor_id OR NEW.authorized_at IS NOT OLD.authorized_at OR NEW.release_expires_at IS NOT OLD.release_expires_at))
 OR (NOT(OLD.state='authorized' AND NEW.state='claiming') AND NEW.claimed_at IS NOT OLD.claimed_at)
 OR (NOT(OLD.state='funded' AND NEW.state='claimed') AND NEW.session_id IS NOT OLD.session_id)
 OR (OLD.revoked_at IS NOT NULL AND (NEW.revoked_at IS NOT OLD.revoked_at OR NEW.revoked_by IS NOT OLD.revoked_by))
 OR (OLD.state='receipt' AND (NEW.request_id IS NOT OLD.request_id OR NEW.call_uuid IS NOT OLD.call_uuid OR NEW.hangup_at IS NOT OLD.hangup_at
   OR NEW.billed_seconds IS NOT OLD.billed_seconds OR NEW.connected_seconds IS NOT OLD.connected_seconds OR NEW.reported_amount IS NOT OLD.reported_amount
   OR NEW.result IS NOT OLD.result OR NEW.verified_at IS NOT OLD.verified_at))
 OR NOT(
 (OLD.state='reviewed' AND NEW.state IN('authorized','revoked'))
 OR (OLD.state='authorized' AND NEW.state IN('claiming','revoked'))
 OR (OLD.state='claiming' AND NEW.state IN('funded','blocked','unknown','no_post'))
 OR (OLD.state='funded' AND NEW.state IN('claimed','no_post'))
 OR (OLD.state='claimed' AND NEW.state IN('posting','no_post'))
 OR (OLD.state='posting' AND NEW.state IN('submitted','unknown','no_post','receipt'))
 OR (OLD.state='submitted' AND NEW.state IN('unknown','receipt'))
 OR (OLD.state='unknown' AND NEW.state='receipt' AND OLD.session_id IS NOT NULL)
 OR (OLD.state='no_post' AND NEW.state='not_submitted')
 OR (OLD.state='receipt' AND NEW.state='settled')
 OR (OLD.state=NEW.state AND OLD.state IN('claiming','funded','claimed','posting','submitted','unknown','receipt','no_post') AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL)
 )
 BEGIN SELECT RAISE(ABORT,'immutable notice job transition'); END;

CREATE TRIGGER trg_notice_job_delete BEFORE DELETE ON industry_notice_jobs
 BEGIN SELECT RAISE(ABORT,'immutable notice job'); END;

CREATE UNIQUE INDEX idx_behavior_call_active_lead ON ai_behavior_call_jobs(tenant_id,lead_id)
 WHERE state NOT IN('settled','not_submitted','blocked','revoked');

CREATE INDEX idx_behavior_call_queue ON ai_behavior_call_jobs(state,release_expires_at,tenant_id,id);

CREATE INDEX idx_behavior_call_tenant ON ai_behavior_call_jobs(tenant_id,reviewed_at DESC,id);

CREATE TRIGGER trg_behavior_call_job_insert BEFORE INSERT ON ai_behavior_call_jobs
 WHEN NEW.state<>'reviewed' OR NEW.updated_at<>NEW.reviewed_at OR NEW.actor_id IS NOT NULL OR NEW.claimed_at IS NOT NULL OR NEW.session_id IS NOT NULL OR NEW.revoked_at IS NOT NULL
 OR EXISTS(SELECT 1 FROM calling_jobs p WHERE p.id=NEW.id)
 OR EXISTS(SELECT 1 FROM industry_call_jobs p WHERE p.id=NEW.id)
 OR EXISTS(SELECT 1 FROM industry_notice_jobs p WHERE p.id=NEW.id)
 OR EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=NEW.tenant_id AND (e.lead_id=NEW.lead_id OR e.mobile_e164=NEW.destination))
 OR NOT EXISTS(SELECT 1 FROM leads l WHERE l.tenant_id=NEW.tenant_id AND l.id=NEW.lead_id
  AND l.mobile_e164=NEW.destination AND l.updated_at=NEW.lead_updated_at AND l.consent_status<>'denied' AND l.dnd_status<>'blocked'
  AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id))
 BEGIN SELECT RAISE(ABORT,'invalid behavior call review'); END;

CREATE TRIGGER trg_behavior_call_job_update BEFORE UPDATE ON ai_behavior_call_jobs
 WHEN NEW.tenant_id<>OLD.tenant_id OR NEW.id<>OLD.id OR NEW.lead_id<>OLD.lead_id
 OR NEW.agent_id<>OLD.agent_id OR NEW.revision<>OLD.revision OR NEW.config_sha256<>OLD.config_sha256 OR NEW.manifest_sha256<>OLD.manifest_sha256
 OR NEW.purpose_code<>OLD.purpose_code OR NEW.max_seconds<>OLD.max_seconds OR NEW.language<>OLD.language OR NEW.destination<>OLD.destination
 OR NEW.lead_updated_at<>OLD.lead_updated_at OR NEW.review_sha256<>OLD.review_sha256 OR NEW.consent_ref<>OLD.consent_ref
 OR NEW.dnd_ref<>OLD.dnd_ref OR NEW.provider_ref<>OLD.provider_ref OR NEW.provider_account_id<>OLD.provider_account_id OR NEW.caller<>OLD.caller
 OR NEW.reviewed_by<>OLD.reviewed_by OR NEW.reviewed_at<>OLD.reviewed_at OR NEW.review_expires_at<>OLD.review_expires_at
 OR NEW.updated_at<OLD.updated_at
 OR (NOT(OLD.state='reviewed' AND NEW.state='authorized') AND (NEW.actor_id IS NOT OLD.actor_id OR NEW.authorized_at IS NOT OLD.authorized_at OR NEW.release_expires_at IS NOT OLD.release_expires_at))
 OR (NOT(OLD.state='authorized' AND NEW.state='claiming') AND NEW.claimed_at IS NOT OLD.claimed_at)
 OR (NOT(OLD.state='funded' AND NEW.state='claimed') AND NEW.session_id IS NOT OLD.session_id)
 OR (OLD.revoked_at IS NOT NULL AND (NEW.revoked_at IS NOT OLD.revoked_at OR NEW.revoked_by IS NOT OLD.revoked_by))
 OR (OLD.state='receipt' AND (NEW.request_id IS NOT OLD.request_id OR NEW.call_uuid IS NOT OLD.call_uuid OR NEW.hangup_at IS NOT OLD.hangup_at
   OR NEW.billed_seconds IS NOT OLD.billed_seconds OR NEW.connected_seconds IS NOT OLD.connected_seconds OR NEW.reported_amount IS NOT OLD.reported_amount
   OR NEW.result IS NOT OLD.result OR NEW.result_json IS NOT OLD.result_json OR NEW.verified_at IS NOT OLD.verified_at))
 OR NOT(
 (OLD.state='reviewed' AND NEW.state IN('authorized','revoked'))
 OR (OLD.state='authorized' AND NEW.state IN('claiming','revoked'))
 OR (OLD.state='claiming' AND NEW.state IN('funded','blocked','unknown','no_post'))
 OR (OLD.state='funded' AND NEW.state IN('claimed','no_post'))
 OR (OLD.state='claimed' AND NEW.state IN('posting','no_post'))
 OR (OLD.state='posting' AND NEW.state IN('submitted','unknown','no_post','receipt'))
 OR (OLD.state='submitted' AND NEW.state IN('unknown','receipt'))
 OR (OLD.state='unknown' AND NEW.state='receipt' AND OLD.session_id IS NOT NULL)
 OR (OLD.state='no_post' AND NEW.state='not_submitted')
 OR (OLD.state='receipt' AND NEW.state='settled')
 OR (OLD.state=NEW.state AND OLD.state IN('claiming','funded','claimed','posting','submitted','unknown','receipt','no_post') AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL)
 )
 BEGIN SELECT RAISE(ABORT,'immutable behavior call job transition'); END;

CREATE TRIGGER trg_behavior_call_job_delete BEFORE DELETE ON ai_behavior_call_jobs
 BEGIN SELECT RAISE(ABORT,'immutable behavior call job'); END;

CREATE INDEX idx_behavior_followup_queue ON ai_behavior_followups(tenant_id,state,created_at DESC,job_id);

CREATE TRIGGER trg_behavior_followup_insert BEFORE INSERT ON ai_behavior_followups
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

CREATE TRIGGER trg_behavior_followup_update BEFORE UPDATE ON ai_behavior_followups
 WHEN OLD.state<>'open' OR NEW.state<>'closed' OR NEW.tenant_id<>OLD.tenant_id OR NEW.job_id<>OLD.job_id OR NEW.lead_id<>OLD.lead_id OR NEW.kind<>OLD.kind OR NEW.created_at<>OLD.created_at
 OR (NEW.resolution='handled' AND NOT EXISTS(SELECT 1 FROM ai_behavior_call_jobs j JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
 WHERE j.tenant_id=OLD.tenant_id AND j.id=OLD.job_id AND j.lead_id=OLD.lead_id AND l.mobile_e164=j.destination AND l.consent_status<>'denied' AND l.dnd_status<>'blocked'
 AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id)
 AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164))))
 BEGIN SELECT RAISE(ABORT,'immutable or suppressed behavior followup'); END;

CREATE TRIGGER trg_behavior_followup_delete BEFORE DELETE ON ai_behavior_followups
 BEGIN SELECT RAISE(ABORT,'immutable behavior followup'); END;

CREATE TRIGGER trg_behavior_followup_settled AFTER UPDATE OF state ON ai_behavior_call_jobs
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

CREATE TRIGGER trg_behavior_followup_closed AFTER UPDATE OF state ON ai_behavior_followups
 WHEN OLD.state='open' AND NEW.state='closed'
 BEGIN
 INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at)
 VALUES(NEW.tenant_id,'ai-behavior-followup-closed:'||NEW.job_id,'human:'||NEW.closed_by,'calling.custom_followup_'||NEW.resolution,NEW.job_id,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.closed_at/1000.0,'unixepoch'));
 END;

CREATE INDEX idx_handoff_recovery ON ai_handoff_attempts(state,deadline,tenant_id,job_id);

CREATE TRIGGER trg_handoff_attempt_insert BEFORE INSERT ON ai_handoff_attempts
 WHEN NEW.state<>'claiming' OR NEW.staff_uuid IS NOT NULL OR NEW.dial_status IS NOT NULL OR NEW.optout_at IS NOT NULL OR NEW.optout_saved_at IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM ai_behavior_call_jobs j WHERE j.tenant_id=NEW.tenant_id AND j.id=NEW.job_id AND j.session_id=NEW.session_id AND j.state IN('posting','submitted') AND j.revoked_at IS NULL AND j.release_expires_at>NEW.created_at)
 OR EXISTS(SELECT 1 FROM ai_behavior_call_jobs WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM calling_jobs WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM industry_call_jobs WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM industry_notice_jobs WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'invalid handoff claim'); END;

CREATE TRIGGER trg_handoff_attempt_update BEFORE UPDATE ON ai_handoff_attempts
 WHEN NEW.tenant_id<>OLD.tenant_id OR NEW.job_id<>OLD.job_id OR NEW.id<>OLD.id OR NEW.session_id<>OLD.session_id OR NEW.route_revision<>OLD.route_revision OR NEW.primary_uuid<>OLD.primary_uuid OR NEW.created_at<>OLD.created_at OR NEW.deadline<>OLD.deadline OR NEW.reserved_seconds<>OLD.reserved_seconds OR NEW.updated_at<OLD.updated_at
 OR (OLD.staff_uuid IS NOT NULL AND NEW.staff_uuid IS NOT OLD.staff_uuid)
 OR (OLD.dial_status IS NOT NULL AND NEW.dial_status IS NOT OLD.dial_status)
 OR (OLD.optout_at IS NOT NULL AND NEW.optout_at IS NOT OLD.optout_at)
 OR (OLD.optout_saved_at IS NOT NULL AND NEW.optout_saved_at IS NOT OLD.optout_saved_at)
 OR (OLD.state<>'claiming' AND NEW.offered_at IS NOT OLD.offered_at)
 OR (OLD.state IN('receipt','settled') AND (NEW.billed_seconds IS NOT OLD.billed_seconds OR NEW.connected_seconds IS NOT OLD.connected_seconds OR NEW.reported_amount IS NOT OLD.reported_amount OR NEW.verified_at IS NOT OLD.verified_at))
 OR NOT((OLD.state='claiming' AND NEW.state IN('offered','unused','released')) OR (OLD.state='unused' AND NEW.state='released') OR (OLD.state='offered' AND NEW.state IN('offered','receipt')) OR (OLD.state='receipt' AND NEW.state IN('receipt','settled')) OR (OLD.state='settled' AND NEW.state='settled'))
 BEGIN SELECT RAISE(ABORT,'immutable handoff attempt'); END;

CREATE TRIGGER trg_handoff_attempt_delete BEFORE DELETE ON ai_handoff_attempts
 BEGIN SELECT RAISE(ABORT,'immutable handoff attempt'); END;

CREATE TRIGGER trg_behavior_followup_note AFTER INSERT ON ai_behavior_followups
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

CREATE UNIQUE INDEX idx_lead_consent_claim_dedupe
  ON lead_consent_claims(tenant_id,lead_id,destination,purpose_code,evidence_reference,captured_at)
  WHERE evidence_reference IS NOT NULL AND captured_at IS NOT NULL;

CREATE INDEX idx_lead_consent_claim_review
  ON lead_consent_claims(tenant_id,review_status,submitted_at,id);

CREATE INDEX idx_lead_consent_claim_purpose
  ON lead_consent_claims(tenant_id,lead_id,purpose_code,submitted_at);

CREATE TRIGGER trg_lead_consent_claim_update
BEFORE UPDATE ON lead_consent_claims
WHEN NEW.tenant_id<>OLD.tenant_id OR NEW.id<>OLD.id OR NEW.lead_id<>OLD.lead_id
 OR NEW.destination<>OLD.destination OR NEW.declared_status<>OLD.declared_status
 OR NEW.consent_type IS NOT OLD.consent_type OR NEW.purpose_code IS NOT OLD.purpose_code
 OR NEW.channel IS NOT OLD.channel OR NEW.evidence_reference IS NOT OLD.evidence_reference
 OR NEW.captured_at IS NOT OLD.captured_at OR NEW.expires_at IS NOT OLD.expires_at
 OR NEW.source_name IS NOT OLD.source_name OR NEW.source_reference IS NOT OLD.source_reference
 OR NEW.submitted_by<>OLD.submitted_by OR NEW.submitted_at<>OLD.submitted_at
 OR OLD.review_status<>'pending' OR NEW.review_status NOT IN('approved','rejected')
BEGIN
  SELECT RAISE(ABORT,'immutable consent claim or invalid review transition');
END;

CREATE TRIGGER trg_lead_consent_claim_no_delete
BEFORE DELETE ON lead_consent_claims
WHEN NOT EXISTS(
  SELECT 1 FROM customer_erasure_receipts e
  WHERE e.tenant_id=OLD.tenant_id AND (e.lead_id=OLD.lead_id OR e.mobile_e164=OLD.destination)
)
BEGIN
  SELECT RAISE(ABORT,'consent claim evidence is retained and immutable outside customer erasure');
END;
