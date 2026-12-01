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

## Deployable private relay code

The dedicated Worker entry points and private Wrangler configurations now implement the internal contracts above. They relay only an exact, fresh, independently returned proof from an account-approved HTTPS authority adapter. They do not read CRM evidence, manufacture clearance, make calls, or assume that Plivo's messaging DND feature supports voice. The authority adapters must implement the normalized request and response contracts above using the actual approved registrar or access-provider API.

Each private Worker requires its own three secrets: AUTHORITY_URL (the exact approved HTTPS check endpoint), AUTHORITY_TOKEN (a dedicated bearer credential), and AUTHORITY_APPROVAL_REF (the operator's independently reviewed provider approval reference). Do not enter a dummy endpoint or approval, reuse credentials across authorities, or commit secrets. Missing, malformed, denied, stale and redirected responses fail closed.

After the actual source integrations have been independently verified, deploy only the two production Workers using their dedicated configuration files:

    npx --yes wrangler@4.169.0 deploy --config deploy/private-consent.jsonc --secrets-file /private/path/consent-secrets.json
    npx --yes wrangler@4.169.0 deploy --config deploy/private-dnd.jsonc --secrets-file /private/path/dnd-secrets.json

The JSON files must contain the three secret keys described above and must remain outside the repository. No public or version URLs are enabled. Do not deploy an unverified source simply to pass the existence preflight. Check both Workers and provider acceptance before leaving the readiness flags enabled. Provider-specific credential/response mapping remains dependent on the actual authorized authority API contract.

## Guarded production deployment workflow

After independently verifying the real authority endpoints and access permissions, add the following JSON objects as GitHub **production environment secrets**:

- `AR3D_PRIVATE_CONSENT_SECRETS_JSON`: AUTHORITY_URL, AUTHORITY_TOKEN, AUTHORITY_APPROVAL_REF.
- `AR3D_PRIVATE_DND_SECRETS_JSON`: the separate DND authority's AUTHORITY_URL, AUTHORITY_TOKEN, AUTHORITY_APPROVAL_REF.

Use Actions → Deploy private production authorities → Run workflow, select **calling-authorities**, and confirm actual authority review. The job validates the private configuration and all selected credentials before uploading only the named private Workers. It neither contacts customers nor changes readiness flags. Do not use synthetic credentials to pass this step.

The same workflow can deploy the notice record/identity pair and GST IRP relay after their respective real upstream contracts are implemented. See `docs/private-industry-authorities.md` and `docs/gst-irp-production-setup.md`.

## One-run main production release

When the actual authority services have been independently accepted and the existing readiness variables are configured, use the main workflow instead of running the two deployment workflows separately.

1. Add the two real private authority secret JSON objects to the production environment (or the selected optional issuer/IRP secrets).
2. Confirm the readiness variables for the selected bindings. Do not set them until authorized provider acceptance is complete.
3. Open Actions → AR3D AI Calling - guarded main auto deployment → Run workflow on main. Enter AR3D_MAIN_ONLY, choose deploy, select calling-authorities (or all when every authority is independently reviewed), and confirm authority_reviewed.
4. The single run validates the exact production identity and selected secrets, deploys only the selected private services, rechecks required Worker existence, applies the exact reviewed schema upgrades, validates the complete schema and publishes the main Worker. The standalone private deployment workflow remains available for recovery. Both use the same deployment concurrency group.

Preflight remains read-only. The workflow cannot create real upstream authority access, prove customer consent by itself, bypass failed proof checks, or confirm live carrier/GST acceptance. Existing readiness variables and runtime safeguards are not automatically overridden. If a selected private upload fails, the main release stops and the summary identifies the failing service; previously uploaded private Workers may remain deployed.
