# Razorpay production checkout

One-time prepaid calling minutes use a fixed client quote and Razorpay-hosted Standard Payment Links. No payment cards or UPI credentials are collected by AR3D. Existing externally recorded purchases remain supported only when no hosted link has been claimed. No real provider request is made by CI or deployment.

## Final operator setup (after code deployment)

Complete Razorpay merchant KYC, business and website verification, payment-method and capture settings. Add these values to the isolated production ar3d-ai-calling Worker as secrets (never commit keys or put them in client JavaScript): AR3D_RAZORPAY_KEY_ID (live key), AR3D_RAZORPAY_KEY_SECRET, AR3D_RAZORPAY_WEBHOOK_SECRET (independent), AR3D_RAZORPAY_ACCOUNT_ID (acc_...). Set AR3D_RAZORPAY_LIVE_ENABLED to true only after the webhook is configured. Existing webhook reconciliation continues if new checkout creation is paused. Do not rotate the merchant identity while outstanding links exist.

Webhook: https://aicalling.ar3dstudio.in/v1/provider/razorpay/webhook
Events: payment_link.paid, payment_link.expired, payment_link.cancelled. Use the matching live webhook secret. The raw signed body and merchant ID are checked, then the link and payment are independently fetched with merchant credentials. Browser return query parameters never grant credits; the return endpoint redirects to the authenticated wallet without the untrusted parameters. Raw payment IDs and the RAZORPAY: receipt namespace are reserved for verified gateway credits. Legacy raw payment receipts require reconciliation rather than a second allocation.

Use the Client Admin Wallet: request a quote, have Super Admin issue the agreed total, create Razorpay checkout, pay on the hosted page, and refresh payment status. Credit only follows a matching captured, non-refunded payment for the immutable INR quote. One verified receipt maps to one purchase ledger entry. A captured payment can remain pending allocation if the tenant is suspended or the wallet has reached its limit.

Uncertain creation: do not create another link or accept a manual payment for the same quote. Refresh by the unique reference; investigate the merchant dashboard if no link can be recovered. A confirmed expired/cancelled unpaid link can be cancelled locally and a new quote issued. Late payment after terminal closure, refund, dispute, chargeback and merchant settlement reconciliation require operator review. Subscription mandates, recurring billing and GST invoices are separate work; this integration does not create them.

Official docs: https://razorpay.com/docs/api/payments/payment-links/create-standard/ ; https://razorpay.com/docs/api/payments/payment-links/fetch-all-standard/ ; https://razorpay.com/docs/api/payments/payment-links/fetch-id-standard/ ; https://razorpay.com/docs/api/payments/fetch-with-id/ ; https://razorpay.com/docs/webhooks/payment-links/ ; https://razorpay.com/docs/webhooks/validate-test/

### Settlement detail cross-check

A matched combined reconciliation report is not sufficient to mark settlement evidence verified. The read-only reconciliation route also fetches `GET /v1/settlements/{settlement_id}` and requires the exact settlement ID, processed status and matching nonblank UTR. Incomplete, conflicting, future-dated or unavailable evidence stays unconfirmed. The aggregate settlement amount is not attributed to an individual purchase; an operator must still match the batch UTR and total against actual bank evidence. No checkout, credits, refunds or wallet mutation occurs during this check.
