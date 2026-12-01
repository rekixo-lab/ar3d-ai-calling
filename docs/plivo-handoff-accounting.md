# Plivo live staff handoff accounting boundary

The existing transfer-request outcome creates a staff CRM task, not a live B-leg. A new read-only CDR verifier checks each leg separately and rejects child CDRs as ordinary primary jobs. The child must explicitly identify the primary call in the provider's parent_call_uuid field. Missing or mismatched linkage fails closed. No unverified currency conversion or combined billing is produced.

This is a prerequisite, not live transfer implementation. Remaining code integration: tenant-approved staff routing, separate durable B-leg funding and concurrency claims, one-use signed dial and callback path, opt-out and unknown-outcome recovery, end-to-end settlement and UI evidence. Both provider call legs must then pass production acceptance. Do not activate a transfer based only on the verifier.
