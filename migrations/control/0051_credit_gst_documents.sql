-- Immutable tax-document register. No seeded GSTIN, tax rate or document issuance.
CREATE TABLE IF NOT EXISTS credit_gst_documents (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 purchase_id TEXT NOT NULL REFERENCES tenant_credit_purchases(id) ON DELETE RESTRICT,
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN('tax_invoice','receipt_voucher')),
 supplier_gstin TEXT NOT NULL CHECK(length(supplier_gstin)=15),
 fiscal_year INTEGER NOT NULL CHECK(typeof(fiscal_year)='integer' AND fiscal_year BETWEEN 2020 AND 2099),
 series TEXT NOT NULL CHECK(length(series) BETWEEN 2 AND 4 AND series NOT GLOB '*[^A-Z0-9]*'),
 serial_no INTEGER NOT NULL CHECK(typeof(serial_no)='integer' AND serial_no BETWEEN 1 AND 999999),
 document_no TEXT NOT NULL CHECK(length(document_no)<=16 AND document_no=series||'/'||printf('%02d%02d',fiscal_year%100,(fiscal_year+1)%100)||'/'||printf('%06d',serial_no)),
 issue_date TEXT NOT NULL CHECK(length(issue_date)=10),
 gross_paise INTEGER NOT NULL CHECK(typeof(gross_paise)='integer' AND gross_paise>0 AND gross_paise<=1000000000),
 snapshot_json TEXT NOT NULL CHECK(length(snapshot_json)<=12000 AND json_valid(snapshot_json) AND json_type(snapshot_json)='object'),
 snapshot_sha256 TEXT NOT NULL CHECK(length(snapshot_sha256)=64 AND snapshot_sha256 NOT GLOB '*[^0-9a-f]*'),
 linked_voucher_id TEXT REFERENCES credit_gst_documents(id) ON DELETE RESTRICT,
 approval_ref TEXT NOT NULL CHECK(length(approval_ref) BETWEEN 8 AND 160),
 reviewed_by TEXT NOT NULL REFERENCES human_users(id) ON DELETE RESTRICT,
 numbered_at TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'numbered' CHECK(state IN('numbered','issued','void')),
 finalized_at TEXT,
 finalized_by TEXT REFERENCES human_users(id) ON DELETE RESTRICT,
 finalization_ref TEXT CHECK(finalization_ref IS NULL OR length(finalization_ref) BETWEEN 8 AND 160),
 pdf_base64 TEXT CHECK(pdf_base64 IS NULL OR length(pdf_base64) BETWEEN 32 AND 699052),
 pdf_sha256 TEXT CHECK(pdf_sha256 IS NULL OR (length(pdf_sha256)=64 AND pdf_sha256 NOT GLOB '*[^0-9a-f]*')),
 UNIQUE(supplier_gstin,fiscal_year,document_no),
 UNIQUE(supplier_gstin,fiscal_year,series,serial_no),
 CHECK((state='numbered' AND finalized_at IS NULL AND finalized_by IS NULL AND finalization_ref IS NULL AND pdf_base64 IS NULL AND pdf_sha256 IS NULL)
 OR (state='issued' AND finalized_at IS NOT NULL AND finalized_at>=numbered_at AND finalized_by IS NOT NULL AND finalization_ref IS NOT NULL AND pdf_base64 IS NOT NULL AND pdf_sha256 IS NOT NULL)
 OR (state='void' AND finalized_at IS NOT NULL AND finalized_at>=numbered_at AND finalized_by IS NOT NULL AND finalization_ref IS NOT NULL AND pdf_base64 IS NULL AND pdf_sha256 IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_gst_active_kind ON credit_gst_documents(purchase_id,kind) WHERE state<>'void';
CREATE INDEX IF NOT EXISTS idx_credit_gst_tenant ON credit_gst_documents(tenant_id,numbered_at DESC,id);
CREATE TRIGGER IF NOT EXISTS trg_credit_gst_document_insert BEFORE INSERT ON credit_gst_documents
 WHEN NEW.state<>'numbered' OR NEW.serial_no<>1+COALESCE((SELECT MAX(d.serial_no) FROM credit_gst_documents d WHERE d.supplier_gstin=NEW.supplier_gstin AND d.fiscal_year=NEW.fiscal_year AND d.series=NEW.series),0)
 OR NOT EXISTS(SELECT 1 FROM tenant_credit_purchases p JOIN tenant_minute_ledger l ON l.id='purchase:'||p.id AND l.tenant_id=p.tenant_id AND l.kind='allocation' AND l.delta_seconds=p.purchased_seconds WHERE p.id=NEW.purchase_id AND p.tenant_id=NEW.tenant_id AND p.paid_paise=NEW.gross_paise)
 OR NOT EXISTS(SELECT 1 FROM human_users u WHERE u.id=NEW.reviewed_by AND u.global_role='super_admin' AND u.status='active')
 OR json_extract(NEW.snapshot_json,'$.supplier.gstin') IS NOT NEW.supplier_gstin
 OR json_extract(NEW.snapshot_json,'$.purchase.id') IS NOT NEW.purchase_id
 OR json_extract(NEW.snapshot_json,'$.purchase.tenantId') IS NOT NEW.tenant_id
 OR json_extract(NEW.snapshot_json,'$.calculation.grossPaise') IS NOT NEW.gross_paise
 OR json_extract(NEW.snapshot_json,'$.documentKind') IS NOT NEW.kind
 OR (NEW.kind='receipt_voucher' AND (NEW.linked_voucher_id IS NOT NULL OR EXISTS(SELECT 1 FROM credit_gst_documents d WHERE d.purchase_id=NEW.purchase_id AND d.kind='tax_invoice' AND d.state<>'void')))
 OR (NEW.kind='tax_invoice' AND (
 (NEW.linked_voucher_id IS NULL AND EXISTS(SELECT 1 FROM credit_gst_documents d WHERE d.purchase_id=NEW.purchase_id AND d.kind='receipt_voucher' AND d.state<>'void'))
 OR (NEW.linked_voucher_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM credit_gst_documents d WHERE d.id=NEW.linked_voucher_id AND d.purchase_id=NEW.purchase_id AND d.tenant_id=NEW.tenant_id AND d.kind='receipt_voucher' AND d.state='issued' AND d.supplier_gstin=NEW.supplier_gstin AND d.gross_paise=NEW.gross_paise AND json_extract(d.snapshot_json,'$.recipient')=json_extract(NEW.snapshot_json,'$.recipient') AND json_extract(d.snapshot_json,'$.supplier')=json_extract(NEW.snapshot_json,'$.supplier') AND json_extract(d.snapshot_json,'$.calculation')=json_extract(NEW.snapshot_json,'$.calculation') AND json_extract(d.snapshot_json,'$.sac')=json_extract(NEW.snapshot_json,'$.sac') AND json_extract(d.snapshot_json,'$.placeOfSupplyCode')=json_extract(NEW.snapshot_json,'$.placeOfSupplyCode')))))
 BEGIN SELECT RAISE(ABORT,'invalid GST document numbering or purchase evidence'); END;
CREATE TRIGGER IF NOT EXISTS trg_credit_gst_document_update BEFORE UPDATE ON credit_gst_documents
 WHEN OLD.state<>'numbered' OR NEW.state NOT IN('issued','void')
 OR NEW.id<>OLD.id OR NEW.purchase_id<>OLD.purchase_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.kind<>OLD.kind OR NEW.supplier_gstin<>OLD.supplier_gstin OR NEW.fiscal_year<>OLD.fiscal_year OR NEW.series<>OLD.series OR NEW.serial_no<>OLD.serial_no OR NEW.document_no<>OLD.document_no OR NEW.issue_date<>OLD.issue_date OR NEW.gross_paise<>OLD.gross_paise OR NEW.snapshot_json<>OLD.snapshot_json OR NEW.snapshot_sha256<>OLD.snapshot_sha256 OR NEW.linked_voucher_id IS NOT OLD.linked_voucher_id OR NEW.approval_ref<>OLD.approval_ref OR NEW.reviewed_by<>OLD.reviewed_by OR NEW.numbered_at<>OLD.numbered_at
 OR NOT EXISTS(SELECT 1 FROM human_users u WHERE u.id=NEW.finalized_by AND u.global_role='super_admin' AND u.status='active')
 BEGIN SELECT RAISE(ABORT,'immutable GST document'); END;
CREATE TRIGGER IF NOT EXISTS trg_credit_gst_document_delete BEFORE DELETE ON credit_gst_documents
 BEGIN SELECT RAISE(ABORT,'immutable GST document history'); END;
