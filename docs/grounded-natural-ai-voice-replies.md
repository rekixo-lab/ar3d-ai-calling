# Grounded natural AI voice replies

## Behavior

A reviewed live conversational agent may answer a natural-language question with a short spoken paraphrase of exactly one approved public FAQ answer.

The Sarvam conversation model receives only:
- The current customer utterance, after the existing conservative public-question filter.
- Up to four candidate FAQ question/answer pairs from the exact immutable, reviewed agent version.

Before sending, the transcript must pass a strict public-vocabulary filter: personal/possessive requests, private-data terms and tokens not anchored in the approved FAQ or safe question vocabulary are rejected. It does not receive tenant IDs, lead IDs, CRM records, call history, phone numbers, payment details, private account data, or tools. It cannot look up private records or take actions. The output must select one FAQ index, and every factual word in a generated paraphrase must occur in that FAQ question or answer. All nontrivial source-answer facts, numbers, negation, restrictions and timing qualifiers must be preserved; otherwise the exact reviewed answer is used. FAQ candidates containing private-data terms, phone/email/financial identifiers or sensitive account language are not sent to the model. Numbers must occur in the approved source. Private-data terms and unsafe values are rejected.

If the model is uncertain, the request is unsupported/private, the answer fails the grounding check, or generation is unavailable, the caller hears the exact independently reviewed FAQ audio or the approved unknown-answer fallback. No world-knowledge answer is invented.

## Spoken audio

A grounded paraphrase is synthesized using the same selected Bulbul speaker and G.711 mu-law 8 kHz telephony format as the live call. Dynamic audio is sent directly to the authenticated Plivo stream; it is not stored as a reusable prompt asset. If dynamic TTS fails, the exact reviewed static FAQ audio is used instead.

The versioned opening consent identifies live speech processing and explains that Sarvam prepares short spoken answers from the company's approved public information. A new version and independent consent-audio review are required for changed wording.

## Limits and accounting

- One model request per eligible customer turn.
- Maximum 20 model requests per call, further capped at one request per 30 seconds of funded call duration; 40 across all tenants per minute, and 1,000 per UTC day.
- Maximum four FAQ candidates and 4 KB per model request.
- Maximum 260 Unicode characters per spoken paraphrase.
- Maximum 80 KB of dynamic telephony audio per response and a five-second TTS request timeout.
- LLM input/output tokens and Bulbul v3/v4 character counts are stored as bounded aggregate usage only. No transcript or generated answer is written to the call session.
- TTS character cost is included in the Sarvam cost reconciliation. Unknown provider usage keeps the conservative reservation rather than releasing money.

## Activation prerequisites

No separate feature-enable checkbox or new provider is required. Eligible new agent versions automatically include grounded replies when the builder has:
- Conversational mode, real-time live delivery, G.711 8 kHz audio and company-specific consent.
- At least one structured public FAQ (retrieval version 3).
- The existing separate `SARVAM_CONVERSATION_API_KEY`, written funding approval reference, daily cap and expiry.
- The existing approved `SARVAM_API_KEY`, speech disclosure approval, provider funding and live-call authorization.

Grounded calls require the existing Sarvam manual funding pulse to be at least INR 3.10 per 30 seconds, which reserves for one maximum-length TTS reply plus STT and model usage in each 30-second interval. The conversation key must be distinct from the speech key. An explicit emergency `AR3D_SEMANTIC_CONVERSATION_ENABLED=disabled` remains a safety stop. When funding or service configuration is unavailable, deterministic approved FAQ audio continues to work.

This feature does not grant Plivo permission, create customer consent, override DND/opt-out, enable promotional routes, or authorize regulated/private customer-specific notices. Those independent gates remain mandatory.
