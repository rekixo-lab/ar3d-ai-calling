# Private consent and DND Worker services

The main Calling Worker deliberately refuses outbound dispatch unless two independent private Worker services exist and return fresh scope-bound proofs. The current production deployment correctly stopped because the configured service names were not present in the Cloudflare account.

## Required Worker names

Deploy these private Workers in the same Cloudflare account as `ar3d-ai-calling`:

- `ar3d-calling-consent` — service binding `CALLING_CONSENT_SERVICE`
- `ar3d-calling-dnd` — service binding `CALLING_DND_SERVICE`

Do not expose either service through a public custom domain. They should be reachable only through Cloudflare service bindings.

## Consent proof contract

The main Worker calls `POST https://calling-consent.internal/v1/check` with:

```json
{
  "version": 1,
  "tenantId": "tenant UUID",
  "leadId": "lead UUID",
  "destination": "+91XXXXXXXXXX",
  "purpose": "property_information",
  "consentReference": "registrar reference",
  "nonce": "fresh UUID"
}
```

The private service must resolve the reference against an authoritative consent registrar or access-provider source. The local `lead_consent_evidence` intake table is only pending customer-supplied evidence; it is not proof of consent and must never be used to return `allowed` by itself.

A successful response must be JSON with exactly these fields:

- `version: 1`
- `audience: "ar3d_calling_consent"`
- the same `tenantId`, `leadId`, `destination`, `purpose` and `consentReference`
- the exact request `nonce`
- `decision: "allowed"`
- `evidenceSha256` — 64 lowercase hexadecimal characters
- `consentRecordedAt` — Unix milliseconds, not in the future
- `expiresAt` — Unix milliseconds, no more than 60 seconds ahead

The service must return a denial or non-200 response if the registrar cannot verify the evidence, the purpose differs, the record is withdrawn/expired, or the upstream source is unavailable. Never mint proof from a client-supplied reference alone.

## DND / NCPR proof contract

The main Worker calls `POST https://calling-dnd.internal/v1/check` with:

```json
{
  "tenantId": "tenant UUID",
  "destination": "+91XXXXXXXXXX",
  "purpose": "property_information",
  "nonce": "fresh UUID"
}
```

The private service must check the approved access-provider / telemarketer voice-scrubbing source for the relevant Indian calling category and purpose. A local CRM flag, an SMS opt-out list, or a prior inquiry is not a substitute for NCPR / voice preference scrubbing.

A successful response must be JSON with exactly:

- the same `tenantId`, `destination`, `purpose` and `nonce`
- `decision: "allowed"`
- `expiresAt` — Unix milliseconds, no more than 60 seconds ahead

Unknown, blocked, stale, category-mismatched or unavailable results must deny. Do not reuse cached `allowed` decisions beyond the proof expiry.

## Deployment preflight

The production workflow now checks the exact Cloudflare Worker scripts before any D1 migration. The deployment token needs permission to read Worker scripts as well as the existing deployment permissions.

Only set these GitHub production environment variables after the services are deployed and independently tested:

- `AR3D_CONSENT_BINDING_READY=true`
- `AR3D_DND_BINDING_READY=true`

The workflow then verifies that the named Workers exist before proceeding. A missing Worker, inaccessible script, redirect, or Cloudflare API error blocks deployment. This check does not prove the upstream registrar integration is correct; the service owner must run the provider acceptance tests. The production `CLOUDFLARE_API_TOKEN` also needs the Cloudflare `Workers Scripts Read` permission for this preflight in addition to the existing D1 and deployment permissions; a 403 is treated as a blocker, not as proof that the service exists.

## Provider boundary

Plivo's public DND filtering material describes messaging suppression. Do not treat an SMS suppression feature as proof that an Indian voice call has been scrubbed against the applicable access-provider voice preference source. Confirm the correct voice-scrubbing function, consent registrar, purpose/category mapping, sender registration and evidence retention with the access provider before enabling outbound calls.

Useful references:
- Plivo messaging DND filtering: https://www.plivo.com/changelog/announcements/plivo-adds-dnd-filtering-for-indian-numbers
- TRAI UCC / NCPR guidance: https://www.trai.gov.in/faqcategory/unsolicited-commercial-communicationsucc

No outbound calling gate should be bypassed to make a deployment appear green.
