-- IRP registration claim and signed proof are distinct from a numbered
-- working copy and from supplier-issued PDF. No provider calls in migration.
CREATE TABLE IF NOT EXISTS credit_gst_irp_registrations (
 document_id TEXT PRIMARY KEY REFERENCES credit_gst_documents(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 snapshot_sha256 TEXT NOT NULL CHECK(length(snapshot_sha256)=64 AND snapshot_sha256 NOT GLOB '*[^0-9a-f]*'),
 payload_json TEXT NOT NULL CHECK(length(payload_json)<=8000 AND json_valid(payload_json) AND json_type(payload_json)='object'),
 payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64 AND payload_sha256 NOT GLOB '*[^0-9a-f]*'),
 approval_ref TEXT NOT NULL CHECK(length(approval_ref) BETWEEN 10 AND 160),
 created_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN('reserved','posting','registered')),
 posted_at TEXT,
 irn TEXT UNIQUE COLLATE NOCASE CHECK(irn IS NULL OR (length(irn)=64 AND irn NOT GLOB '*[^0-9a-f]*')),
 ack_no TEXT CHECK(ack_no IS NULL OR (length(ack_no) BETWEEN 1 AND 18 AND ack_no NOT GLOB '*[^0-9]*')),
 ack_date TEXT CHECK(ack_date IS NULL OR length(ack_date)=19),
 signed_invoice TEXT CHECK(signed_invoice IS NULL OR length(signed_invoice) BETWEEN 100 AND 32768),
 signed_qr TEXT CHECK(signed_qr IS NULL OR length(signed_qr) BETWEEN 100 AND 4096),
 registered_at TEXT,
 CHECK((state='reserved' AND posted_at IS NULL AND irn IS NULL AND ack_no IS NULL AND ack_date IS NULL AND signed_invoice IS NULL AND signed_qr IS NULL AND registered_at IS NULL)
 OR (state='posting' AND posted_at IS NOT NULL AND posted_at>=created_at AND irn IS NULL AND ack_no IS NULL AND ack_date IS NULL AND signed_invoice IS NULL AND signed_qr IS NULL AND registered_at IS NULL)
 OR (state='registered' AND irn IS NOT NULL AND ack_no IS NOT NULL AND ack_date IS NOT NULL AND signed_invoice IS NOT NULL AND signed_qr IS NOT NULL AND registered_at IS NOT NULL AND registered_at>=COALESCE(posted_at,created_at)))
);
CREATE TRIGGER IF NOT EXISTS trg_gst_irp_insert BEFORE INSERT ON credit_gst_irp_registrations
 WHEN NEW.state<>'reserved' OR NOT EXISTS(SELECT 1 FROM credit_gst_documents d JOIN human_users u ON u.id=NEW.created_by
 WHERE d.id=NEW.document_id AND d.tenant_id=NEW.tenant_id AND d.state='numbered' AND d.kind='tax_invoice' AND d.linked_voucher_id IS NULL AND d.snapshot_sha256=NEW.snapshot_sha256 AND json_extract(d.snapshot_json,'$.irpRequired')=1 AND u.global_role='super_admin' AND u.status='active'
 AND json_extract(NEW.payload_json,'$.DocDtls.No')=d.document_no AND json_extract(NEW.payload_json,'$.DocDtls.Typ')='INV' AND json_extract(NEW.payload_json,'$.SellerDtls.Gstin')=d.supplier_gstin)
 BEGIN SELECT RAISE(ABORT,'invalid IRP registration scope'); END;
CREATE TRIGGER IF NOT EXISTS trg_gst_irp_update BEFORE UPDATE ON credit_gst_irp_registrations
 WHEN NEW.document_id<>OLD.document_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.snapshot_sha256<>OLD.snapshot_sha256 OR NEW.payload_json<>OLD.payload_json OR NEW.payload_sha256<>OLD.payload_sha256 OR NEW.approval_ref<>OLD.approval_ref OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at
 OR NOT ((OLD.state='reserved' AND NEW.state IN('posting','registered')) OR (OLD.state='posting' AND NEW.state='registered' AND NEW.posted_at IS OLD.posted_at))
 OR NOT EXISTS(SELECT 1 FROM credit_gst_documents d WHERE d.id=NEW.document_id AND d.tenant_id=NEW.tenant_id AND d.state='numbered')
 BEGIN SELECT RAISE(ABORT,'immutable IRP registration'); END;
CREATE TRIGGER IF NOT EXISTS trg_gst_irp_delete BEFORE DELETE ON credit_gst_irp_registrations BEGIN SELECT RAISE(ABORT,'immutable IRP registration'); END;
CREATE TRIGGER IF NOT EXISTS trg_gst_irp_document_gate BEFORE UPDATE ON credit_gst_documents
 WHEN (NEW.state='issued' AND json_extract(OLD.snapshot_json,'$.irpRequired')=1 AND NOT EXISTS(SELECT 1 FROM credit_gst_irp_registrations i WHERE i.document_id=OLD.id AND i.tenant_id=OLD.tenant_id AND i.snapshot_sha256=OLD.snapshot_sha256 AND i.state='registered'))
 OR (NEW.state='void' AND EXISTS(SELECT 1 FROM credit_gst_irp_registrations i WHERE i.document_id=OLD.id))
 BEGIN SELECT RAISE(ABORT,'IRP registration requires verified issuance or statutory cancellation review'); END;
