# AR3D AI Calling production backup

The scheduled workflow is `.github/workflows/backup-production.yml`. It runs every six hours (UTC) and can also be started with **Actions → AR3D AI Calling - encrypted production backup → Run workflow**.

## What it protects

- Exports only the two verified Calling databases: `ar3d-calling-control` and `ar3d-calling-shared-crm`.
- Verifies both exports against the repository's current complete schemas, tenant scope, wallet/receipt links, opt-out/erasure evidence and restore invariants before packaging.
- Encrypts the paired D1 archive with AES-256-GCM.
- Copies the Calling recordings R2 bucket into an rclone-crypt snapshot with encrypted filenames and an HMAC over every object.
- Signs a PII-free manifest with HMAC-SHA256.
- Uploads only the encrypted bundle to a separate private R2 backup bucket.
- Downloads the uploaded bundle again, verifies the manifest and D1 archive, and decrypts/checks the R2 snapshot into an isolated temporary directory.
- Deletes ephemeral plaintext SQL exports and the encryption key file at the end of the job. No backup is attached to a GitHub artifact.

It never restores or modifies production. The restore test is isolated and read-only with respect to live resources.

## One-time operator configuration

Add these GitHub **production environment** secrets:

| Secret | Purpose |
|---|---|
| `AR3D_BACKUP_ENCRYPTION_KEY_B64` | Base64 of exactly 32 cryptographically random bytes. Keep a separately secured offline recovery copy. |
| `AR3D_CALLING_R2_ACCESS_KEY_ID` | Read-only R2 credentials scoped to `ar3d-calling-recordings`. |
| `AR3D_CALLING_R2_SECRET_ACCESS_KEY` | Secret for the read-only recordings bucket credential. |
| `AR3D_BACKUP_R2_ACCESS_KEY_ID` | Write/read credentials scoped only to the separate backup bucket. |
| `AR3D_BACKUP_R2_SECRET_ACCESS_KEY` | Secret for the backup bucket credential. |

Add this GitHub **production environment variable**:

| Variable | Purpose |
|---|---|
| `AR3D_BACKUP_R2_BUCKET` | Name of the separate private R2 backup bucket. |

The workflow also uses the existing `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `AR3D_MAIN_CONTROL_DB_ID` and `AR3D_MAIN_CRM_DB_ID` secrets. The Cloudflare token must be allowed to inspect the two exact Calling D1 databases and the recordings bucket. Do not reuse a broad write token for the source R2 access key; the source key should be read-only.

Create the backup bucket separately, in the intended Cloudflare account. Keep it private, do not expose public bucket access, and configure an appropriate retention/lifecycle policy after reviewing your legal and operational retention requirements. The workflow never deletes older backup generations.

Generate the encryption key on a trusted machine with a cryptographically secure random source, for example:

```bash
umask 077
openssl rand -base64 32
```

Store the result directly as the GitHub secret and keep the offline recovery copy in an approved password/key vault. Never commit it, paste it into chat, or put it in a workflow file. Loss of this key makes the encrypted backups unrecoverable.

## Independent daily restore drill

The separate workflow \`.github/workflows/restore-drill.yml\` runs daily at 04:47 UTC and can be started manually. It reads the newest timestamped encrypted bundle from the private backup bucket, refuses a backup older than 36 hours, verifies the paired D1 archive with the repository's isolated SQLite restore invariants, and decrypts/restores the recordings R2 snapshot into temporary runner storage.

For least privilege, add these additional **production environment** secrets for the restore drill:

| Secret | Purpose |
|---|---|
| \`AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID\` | Read-only access scoped to the separate backup bucket |
| \`AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY\` | Secret for that read-only backup-bucket credential |

The restore drill does not receive a Cloudflare API token, production D1 database IDs, or source recordings-bucket credentials. It cannot deploy, migrate, or write to production. Temporary plaintext restore data and the key file are removed in an always-run cleanup step.

A green restore-drill run means the latest encrypted D1 pair and R2 snapshot were actually decrypted and restored into isolated runner storage and passed the integrity checks. It is not a live production restore.

## Verification and recovery boundary

A green scheduled run means the two encrypted D1 exports passed the isolated paired restore checks, the R2 snapshot HMAC matched, the uploaded objects were downloaded and rechecked, and the encrypted R2 snapshot was decrypted into a temporary isolated directory.

It does **not** mean that production has been restored. A live disaster recovery operation still requires an authorized operator, a separate incident/change approval, a fresh pre-restore backup, a tenant/receipt reconciliation and an explicit restore plan. The workflow deliberately has no production restore command.

If required secrets are absent, the scheduled workflow fails explicitly so a skipped backup cannot appear successful. Both backup and restore reject the live recordings bucket as the backup vault. The daily restore drill also checks the authenticated manifest timestamp and rejects stale or future-dated backups. It does not invent credentials, fall back to a public location, or store plaintext exports in GitHub artifacts.
