# Commercial launch acceptance

Start with one consenting Hindi property-enquiry client on the provider-approved route. The release deploys software. Commercial traffic requires separate tenant clearance, funding, and a carrier suppression decision. Record provider approvals and evidence in the private operator system. Keep telephone numbers, recordings, credentials, and customer records out of GitHub.

| Area | Evidence to retain privately | Release decision |
| --- | --- | --- |
| Carrier and consent | Written caller ID and traffic-category approval, per-purpose consent, revocation, independent DND decision, recording notice | Missing, expired, or mismatched evidence blocks dialing |
| Hindi survey | Consenting speakers, noisy and mixed-language samples, refusal, corrected budget and date, human review of stored answers | Zero incorrect opt-outs and zero unreviewed wrong critical values in acceptance calls |
| Billing | Same tenant and job across CRM result, signed hangup, verified Plivo CDR, billed seconds, currency, rate and closed hold | One charge per accepted call, match provider rounding and settle late CDRs. Reconcile no-answer and ambiguous attempts before release |
| WhatsApp | Client-owned Meta account, approved template, recipient permission, delivered event, reply and opt-out | No duplicate sends. Initial target is 95% of eligible follow-ups submitted within five minutes. Report provider delivery separately |
| Scale | Peak traffic and a second tenant in an isolated load test, oldest due item, expired messages, D1 operation count, provider rate limit | Publish only the volume measured. Retain the default single tenant and send per tick until measured |
| Personal notices | Separate trusted identity and service-of-record issuers, current record, verified recipient and cancellation | No private speech for a wrong recipient, stale notice, withdrawn permission or an unavailable issuer |
| Inbound and WhatsApp voice | Approved incoming number or WhatsApp sender, staffed destination, permission, handoff and after-hours fallback | Advertise each channel only after independent end-to-end acceptance |
| Languages and accessibility | Hear actual phone audio for each offered language. Exercise key actions by keyboard, screen reader and narrow viewport | Browser samples are previews. Publish the live language list per client |
| Recovery and privacy | Encrypted snapshots, key recovery, deletion and opt-out register, billing reconciliation after restore | Isolated restore only. Confirm every class of data before re-enabling dispatch |
| Incident handling | Owner for stalled queue, unknown outcome, late CDR, provider fault, wrong-recipient report, or unexplained debit | Pause affected dispatch. Preserve evidence, reconcile records and have operator review before resumption |

## Commercial calling consent policy

Owner activation defaults companies to `reviewed` consent mode. The legacy `client_declared` mode is rejected for new policy changes and blocks campaign start for existing tenants until they are migrated to reviewed evidence. Legacy `client-declared:` references are excluded from dispatch and rejected by the final submission gate. A client checkbox or historical enquiry is not evidence of permission to place a call.

The production deployment workflow refuses to publish a new Worker until both the independent consent verifier and carrier DND bindings are explicitly marked ready in the `production` environment. This prevents a green code merge from silently deploying a Worker that cannot safely authorize calls.

## Private service bindings

* `AR3D_CONSENT_BINDING_READY` binds `CALLING_CONSENT_SERVICE` to the separately deployed private Worker `ar3d-calling-consent`. Deploy and verify that Worker and its authoritative consent-source integration before setting this environment variable to `true`. The independent issuer must resolve the exact tenant, lead, destination, calling purpose and consent reference; it must reject `client-declared:` references and never trust a client checkbox or arbitrary reference. It must return an exact nonce-bound JSON proof with audience `ar3d_calling_consent`, a SHA-256 evidence digest, `consentRecordedAt` and `expiresAt` as Unix epoch milliseconds, a recorded-at timestamp no later than the request time, and an expiry no more than 60 seconds ahead. Unknown, expired, revoked, mismatched, opted-out, or unavailable consent must deny the call.

The deploy workflow accepts two GitHub environment variables set to the literal value `true` after the named Workers exist in the Calling account. Configure the services without public routes. Secrets belong to the service that needs them.

* `AR3D_DND_BINDING_READY` binds `ar3d-calling-dnd`. Its authoritative source must be the provider-approved suppression service. The Worker receives a private POST at `/v1/check` with tenantId, destination, purpose and a one-use nonce. Only a JSON 200 response that echoes all four fields, has decision "allowed" and expiresAt within the next 60 seconds permits submission. A provider outage, blocked recipient, or missing configuration must deny clearance. A local allowlist cannot establish a carrier decision.
* `AR3D_NOTICE_BINDINGS_READY` binds `ar3d-calling-notice-record` and `ar3d-calling-notice-identity`. Configure each tenant's separate issuer keys and connect its real appointment, bank, loan, or insurance system. Use the payloads, purpose scopes, proof expiry and signature verification in `industry-notice-connectors.mjs` and `industry-verified-notice.mjs`.

## Capacity and operations

The member-scoped operations report shows outstanding minute holds, due WhatsApp messages and the oldest timestamps. Public reachability runs every 15 minutes. Keep a private alert on due-message age and unsettled CDR age. Each minute starts a fair rotation. A minute with eligible connections can run up to four serial queue invocations, each with its own D1 budget and at most one tenant and one send. Polling continues past idle connections until the eligible rotation or the four-pass budget is exhausted. Monitor both queue operation quotas and oldest due age as traffic grows. Billing-pulse mismatches require operator review. Treat any duplicate debit or dispatch after opt-out as a release blocker.

## Isolated disaster-recovery drill

Proposed pilot targets are a recovery point within 15 minutes and a four-hour recovery time. Measure these before committing them to a client. The two D1 exports are sequential. Record the capture window and keep dispatch paused in the restored environment while reconciling it. Include any provisioned dedicated tenant databases separately.

1. Prepare an operator-only local directory and a separate 0600 file with a 32-byte random key. Escrow the recovery key through the approved secret manager. Use the existing backup-export command with the exact Calling databases. It now restores each dump in memory before saving its encrypted archive.
2. Configure a bucket-read-only rclone remote named `callingr2` for the Calling account. Run `python3 scripts/backup-r2-local.py PRIVATE_DIRECTORY KEY_FILE`. This copies the Calling bucket into a new encrypted local snapshot and compares downloaded contents. Schedule snapshots using the operator's protected backup host and verify available capacity and snapshot retention.
3. Run the same command with `--restore-from SNAPSHOT_DIRECTORY` to restore into a new private directory. Run the D1 archive's verify-restore command. Recover to an isolated target with telecom and messaging credentials absent. Test object metadata, recordings, prompts, applications, policy requests and dedicated stores as applicable.
4. Match a sample of CRM jobs, signed sessions, payment records and provider evidence, including writes from the capture window. Replay current suppression and erasure decisions from the independent private register. Verify a restored contact who opted out cannot enter a calling queue. Record actual recovery point, elapsed time, discrepancies, operator and date.

## Erasure and retention

In Super Admin → Customer privacy requests, review the shared CRM tenant and customer IDs, record the private case UUID, verify the requester, and release applicable retention holds before confirming. The operation removes the eligible profile and linked notes, consent, visits and WhatsApp records. Call history, industry history and unresolved submissions require private case review. A tenant-scoped receipt retains the phone number to prevent reimport. Check provider recordings, exports, raw event payloads, backups and dedicated stores separately. Close the customer request after recording the disposition of each applicable copy.

For a shared CRM restore, freeze writes or otherwise reconcile the final register cutover. On the private recovery host obtain a current Control export independently of the snapshot. Run `python3 scripts/replay-restored-erasures.py RESTORED_CONTROL.sqlite RESTORED_CRM.sqlite CURRENT_CONTROL.sqlite PRIVATE_DIRECTORY`. Use the newly verified pair for further reconciliation. The tool holds publication on contradictory, pending or unsupported cases. Protect and independently back up current erasure decisions. Losing all copies newer than the snapshot makes automatic replay incomplete.

The regression drill in `tests/test_erasure_restore.py` restores an encrypted snapshot predating the erasure schema, replays a later completed case and checks the surviving tenant and suppression guard. The 16-client regression starts with a full minute until the first cron and exercises the actual producer and consumer with a stub Meta API. Each queue delivery waits two seconds and each provider request takes half a second. All 16 recipients must receive exactly one provider submission within five minutes of becoming due, including duplicate deliveries. Run the same drill against elapsed wall time with `AR3D_WA_TIMED_DRILL=1 node --test --test-name-pattern='simultaneous 16-client' tests/whatsapp-followups.test.mjs`. Provider receipt and handset delivery require independent observations.

## Voice quality evidence

Use a private 0600 JSON file with one entry per independently reviewed pilot. Each entry contains a unique pseudonymous `case`, an `expected` object from the listener, a `stored` object from CRM, a Boolean `expectedOptOut`, and the observed Boolean `suppressed`. Include critical fields such as budget, location, date and interest using the CRM's normalized types. Run `python3 scripts/verify-pilot-answers.py PRIVATE_JSON`. Any differing answer or opt-out fails the batch. Store the original consent and listening evidence privately. A passing score is meaningful only for the reviewed sample.

For the restored shared tenant, run `python3 scripts/verify-restored-tenant.py CONTROL_SQLITE CRM_SQLITE SUPPRESSION_JSON TENANT_ID` against private 0600 SQLite files. The suppression register is an independently current private JSON array of E.164 Indian numbers. The check verifies each settled hold against the matching provider receipt and flags restored leads whose suppression flags regressed. Review the number of holds and entries actually checked. Zero observations cannot demonstrate a successful billed call or opt-out. The check reports aggregate counts and does not modify the restore.

## Inbound team routing

For an approved India number, set AR3D_INBOUND_NUMBER and AR3D_INBOUND_TEAM_NUMBER to distinct E.164 numbers. Set AR3D_INBOUND_DAYS to comma-separated English abbreviations such as Mon,Tue,Wed,Thu,Fri and AR3D_INBOUND_OPEN_IST / AR3D_INBOUND_CLOSE_IST to the staffed same-day window in 24-hour HH:MM format. Configure the Plivo voice application's Answer URL as https://aicalling.ar3dstudio.in/v1/provider/plivo/inbound-team with GET. The existing inbound-unavailable POST endpoint remains available for numbers awaiting approval. The team endpoint verifies the Plivo V3 signature and incoming destination, rings the fixed team number for up to 20 seconds, and provides a spoken website fallback outside working hours. Confirm answered, unanswered and after-hours calls with the staffed team before publishing the number.
