# Production commercial acceptance

This is an evidence checklist, not a certification. No production calls, charges, statutory submissions, credential creation or restore occur in CI.

## Code gates
- Run the complete repository JavaScript and Python suites in CI. Check both control and CRM migrations, immutable financial records, tenant scope, authorization, suppression, webhook signatures and retries. Review the main production deployment separately.
- Semantic conversation selects reviewed public FAQ audio only. The model gets no intentional customer fields, history or action tools. Explicit caller disclosure, independent funded key, bounded claims and consent rechecks are required. Unrestricted generation is not implemented.
- Private customer notices require independent, private authoritative record and authenticated identity issuer services. Use client-owned sources, independent tenant-specific signing keys, strict purpose/recipient/call binding, short expiry and no public endpoint. Caller number or a yes response alone never authenticates a financial record.
- For reviewed domestic B2B single-service GST invoices, enable the private IRP connector only after accountant and provider review. The adapter contract is POST /v1/lookup and /v1/generate at gst-irp.internal. Lookup takes version, supplierGstin and document; generate takes version and invoice. Return normalized active IRN, acknowledgement, signed invoice and signed QR exactly as validated by credit-gst-irp.mjs; return not_found only on authoritative lookup. Provider-specific authentication, certificate/key rotation, actual response mapping and statutory cancellation remain to be commissioned. Never resubmit an ambiguous create. Final supplier-signed PDF and statutory review remain mandatory.
- Existing Razorpay settlement, renewal, refund and chargeback flows remain independent of IRP.

## Backup and recovery
- On an approved private local host, configure the read-only Cloudflare credentials and callingr2 remote used by the existing export scripts. Keep the 32-byte backup key separate from backup storage and outside the repository. Use an encrypted filesystem and private permissions.
- Scheduler command: python3 scripts/backup-run-local.py BACKUP_AUTHORIZED_CALLING_PRODUCTION <private-dir> <private-key-file>
- The runner locks overlapping executions, performs both independent exports, and exits nonzero if either fails. Schedule and alert on nonzero exit using the host's protected scheduler, not public CI artifacts. Do not delete older recovery points automatically.
- D1 exports are checked against the complete current schema, integrity, foreign keys, tenant scope, wallet/hold/ledger and erasure consistency. Independently exported databases can diverge during writes. Failed paired checks retain an encrypted .unverified.enc archive; never treat this as a validated recovery point.
- Use the backup archive CLI's verify-current-restore operation to check encrypted D1 backups offline. Perform the R2 restore locally using backup-r2-local.py --restore-from, verify object evidence, and reconcile prompt/recording references, provider events, unresolved claims and independently exported suppression/erasure records before any actual restore.
- Sign off on tested recovery time and recovery point objectives, separate offsite encrypted copies, key custody, retention, restoration access, and verified production restore drill. No live database restore is automatic.

## Operator acceptance evidence
Record production commit/deployment, complete CI result, actual provider consent/DND and billing evidence, approved audio quality, authenticated CRM data source verification, IRP registration evidence if applicable, Razorpay settlement/reconciliation, backup/restore evidence, current MFA/access review, abuse/rate-limit and independent security review. Review every unresolved item before commercial sign-off. A configured switch, mocked provider, or successful CI is never live acceptance.
