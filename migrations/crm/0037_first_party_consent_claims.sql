-- First-party customer source and consent claims captured from CSV/XLSX imports.
-- A client declaration is evidence intake only: it never grants calling clearance.
PRAGMA foreign_keys=ON;

ALTER TABLE leads ADD COLUMN lead_source_detail TEXT
  CHECK(lead_source_detail IS NULL OR length(lead_source_detail) BETWEEN 1 AND 80);
ALTER TABLE leads ADD COLUMN lead_source_reference TEXT
  CHECK(lead_source_reference IS NULL OR length(lead_source_reference) BETWEEN 4 AND 160);
ALTER TABLE leads ADD COLUMN enquiry_at TEXT;
ALTER TABLE lead_opt_out_events ADD COLUMN captured_at TEXT;

CREATE TABLE IF NOT EXISTS lead_consent_claims (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  lead_id TEXT NOT NULL,
  destination TEXT NOT NULL CHECK(length(destination)=13 AND destination GLOB '+91[6-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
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

CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_consent_claim_dedupe
  ON lead_consent_claims(tenant_id,lead_id,destination,purpose_code,evidence_reference,captured_at)
  WHERE evidence_reference IS NOT NULL AND captured_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_consent_claim_review
  ON lead_consent_claims(tenant_id,review_status,submitted_at,id);
CREATE INDEX IF NOT EXISTS idx_lead_consent_claim_purpose
  ON lead_consent_claims(tenant_id,lead_id,purpose_code,submitted_at);

-- Imported claims may be reviewed once, but their submitted facts are immutable.
CREATE TRIGGER IF NOT EXISTS trg_lead_consent_claim_update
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

CREATE TRIGGER IF NOT EXISTS trg_lead_consent_claim_no_delete
BEFORE DELETE ON lead_consent_claims
WHEN NOT EXISTS(
  SELECT 1 FROM customer_erasure_receipts e
  WHERE e.tenant_id=OLD.tenant_id AND (e.lead_id=OLD.lead_id OR e.mobile_e164=OLD.destination)
)
BEGIN
  SELECT RAISE(ABORT,'consent claim evidence is retained and immutable outside customer erasure');
END;
