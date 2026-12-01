# Private industry authorities — production only

The repository contains distinct private Worker entry points for appointment, finance, banking and insurance record and authenticated identity proofs. These are not customer-facing endpoints or business-data sources. They use the existing signed notice contracts and require real normalized, authorized upstream APIs.

## Production environment secrets

Create two separate GitHub production environment secrets `AR3D_PRIVATE_NOTICE_RECORD_SECRETS_JSON` and `AR3D_PRIVATE_NOTICE_IDENTITY_SECRETS_JSON`. Each is a JSON object whose Worker secret values are JSON strings, with keys `NOTICE_AUTHORITIES_JSON` and optionally `NOTICE_AUTHORITIES_JSON_01` through `NOTICE_AUTHORITIES_JSON_16`.

Each shard is a JSON array with these fields per tenant:

| Field | Meaning |
|---|---|
| tenantId | Exact AR3D tenant UUID |
| keyHex | Independent 32-byte HMAC signing key in lowercase hex |
| endpoint | Exact approved HTTPS authority endpoint |
| token | Dedicated tenant/role-specific bearer credential |
| approvalRef | Independently reviewed provider authorization reference |
| approvalUntil | Canonical UTC ISO authorization expiry |

Do not copy credentials or signing keys between tenants or roles. Each secret value must fit the Cloudflare 5 KiB per-variable limit. The legacy single-shard setting is supported; additional shards are validated together. The deployment workflow generates an explicit NOTICE_AUTHORITIES_ACTIVE_SHARDS manifest so old secrets preserved by Wrangler cannot silently remain active after being omitted. For the main Worker, use AR3D_NOTICE_ISSUER_KEYS_ACTIVE_SHARDS (JSON array of the exact active key-shard names) when rotating or removing shards, and explicitly remove obsolete secrets from the dashboard. Main Worker `AR3D_NOTICE_ISSUER_KEYS_JSON` and optional numbered shards contain only tenantId, identityKeyHex and recordKeyHex, matching their respective issuer keys. Keep all secret values outside Git, logs and chat.

## Upstream contracts

The record service requests `{version:1,scope,purpose,source}` from the tenant's authorized current business system. The response must contain exactly `scope,purpose,source,approved,asOf,recordRevision,fields`, with approved=true and current approved typed fields, as defined in src/industry-verified-notice.mjs. A browser record or echoed caller fields are not an authoritative business lookup.

The identity service sends `{version:1,scope,purpose,recordSha256}` to the independent authenticated customer portal. The response must contain exactly `scope,purpose,recordSha256,method,approved,authenticatedAt,expiresAt`, with method=authenticated_customer_portal and a real current approval bound to the call and record digest. Do not implement this as a CRM flag, phone-possession claim, or dummy approval. No business fields go to the identity authority.

Each private service signs only an independently returned valid scoped record/approval with the corresponding tenant-specific key. The main Worker re-verifies both signatures and fresh scope before the sensitive voice delivery path can be used.

## Deployment

Use Actions → Deploy private production authorities → Run workflow, select notice-issuers after provider contract review and independent acceptance. All selected configuration is validated first. The workflow uploads only the exact private Worker scripts, without public/version URLs, using private ephemeral secret files; it does not enable the main binding or place calls. A partially completed deployment may require operator recovery if a later service fails.

Only after the actual source systems and customer-portal integration pass production acceptance, configure the main key registry and readiness flags and run the main production deployment. The normalized relays do not replace provider-specific data-source integration or identity verification.
