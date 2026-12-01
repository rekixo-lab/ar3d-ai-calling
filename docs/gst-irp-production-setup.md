# GST IRP production adapter setup

The Calling Worker already builds and verifies a narrowly scoped B2B tax-invoice request. Actual IRN registration is deliberately delegated to a separate private GSP/IRP adapter. The adapter is not included in this repository and must not be represented as live until it has the provider's written authorization and its signed response is verified.

## Required private service

Create and independently review the Cloudflare Worker service:

- Service name: \`ar3d-calling-gst-irp\`
- Service binding: \`GST_IRP_SERVICE\`
- Private internal paths: \`POST /v1/lookup\` and \`POST /v1/register\`

The main Worker adds the binding only when the GitHub production environment variable \`AR3D_GST_IRP_BINDING_READY=true\` is set. Set that variable only after the adapter exists, is deployed, and passes its own authentication, logging, rate-limit, tenant isolation and provider-contract checks.

If statutory e-invoicing is marked approved using \`AR3D_GST_IRP_ENABLED=approved\` in the GitHub production environment, the production deployment gate refuses to publish without the binding readiness variable.

## Adapter contract

The main Worker sends JSON with no customer call audio or transcript:

- \`/v1/lookup\`: \`{version:1,supplierGstin,document:{Typ,No,Dt}}\`
- \`/v1/register\`: \`{version:1,invoice:<validated IRP invoice payload>}\`

The lookup adapter may return exactly \`{status:"not_found"}\` when no IRN exists. Otherwise both paths must return an object with:

- \`status: "active"\`
- a 64-character lowercase-hex IRN
- numeric-string \`ackNo\`
- \`ackDate\` in \`YYYY-MM-DD HH:mm:ss\` format
- \`signedInvoice\` and \`signedQrCode\` as compact RS256 JWS strings

Both JWS payloads must contain the configured issuer in \`iss\` and a JSON-encoded string in \`data\`. The main Worker verifies the RS256 signatures with the pinned public key, checks invoice number, GSTINs, tax totals, QR fields and IRN, and only then marks the invoice registered.

The adapter must perform its own GSP/IRP authentication and must never trust a client-supplied token, IRN, QR image or signature. Keep GSP secrets inside the adapter service, not in the main Worker or browser.

## Main Worker production variables

Configure these only after the written GSP/IRP approval and public-key verification:

- \`AR3D_GST_IRP_ENABLED=approved\`
- \`AR3D_GST_IRP_ISSUER\` — exact issuer expected in both signed JWS payloads
- \`AR3D_GST_IRP_APPROVAL_REF\` — written provider authorization reference
- \`AR3D_GST_IRP_APPROVAL_UNTIL\` — ISO timestamp no later than the authorization expiry
- \`AR3D_GST_IRP_PUBLIC_KEY_SPKI\` — base64 DER SubjectPublicKeyInfo for the provider's RS256 verification key

Do not set the enabled variable to \`approved\` merely to expose a UI. Without a valid binding, issuer, unexpired approval and pinned key, the main Worker returns IRP unavailable and will not submit an invoice.

## Current activation boundary

Code-side payload validation, immutable registration claims, lookup-before-register recovery and signed invoice/QR verification are present. The private adapter, GSP credentials, written approval and live acceptance are external operator tasks. No live IRN registration is claimed by this repository change.
