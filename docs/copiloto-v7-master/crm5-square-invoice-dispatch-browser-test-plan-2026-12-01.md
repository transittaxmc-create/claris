# CRM 5 — Square invoice and phone-dispatch browser test plan

**Date:** 2026-12-01  
**Branch / PR:** `v0/port-pr94-isolated` / PR #95 (Draft)  
**Tracking:** Issue #87  
**Execution status:** PREPARED — NOT EXECUTED. Requires a fresh Vercel Preview for the exact PR head. No production secrets, live Square OAuth, real charges, real customer messages, merge or deployment are authorized by this test plan.

## Test environment gates

- Use only a fresh Preview whose deployed Git SHA exactly equals the PR head under test.
- Use synthetic CRM reservations and synthetic passenger identities. Never use a real passenger or Mr. Shah.
- Square tests require Miguel's separate Sandbox OAuth authorization and correctly scoped Preview-only server configuration. Until then, UI/API tests must confirm the feature remains safely unavailable; do not bypass the gate.
- Keep the phone-dispatch route disabled unless the separate approved synthetic phone test has been configured. The production route must remain disabled.
- Do not apply proposed migrations to the live CRM. PostgreSQL coverage must use the disposable CI database.
- Capture screenshots of each screen and API response (redact all tokens, phone numbers and identifiers) and record exact Preview URL + SHA + browser/device.

## A. Square invoice creation and publication

1. Open an unpaid synthetic completed trip with fare, tolls and tip.
2. Confirm the displayed amount breakdown and computed Square base/tip cents agree with the reservation snapshot.
3. Start invoice creation twice rapidly. Expect one logical invoice row and one Square invoice/order/customer per stable idempotency key; no duplicate invoice.
4. Confirm the order line items include trip charges and a separate tip line only when tip is positive.
5. Confirm invoice request uses `delivery_method=SHARE_MANUALLY`, one BALANCE request, `automatic_payment_source=NONE`, tipping disabled, and Cash App Pay enabled only in the US seller location.
6. Confirm the response returns a Square-hosted `public_url` and PUBLISHED status only after Square returns the matching invoice ID and public URL.
7. Retry after a simulated network interruption at each stage (customer, order, invoice, publish). Confirm stable idempotency keys resume rather than duplicate resources.
8. Change fare/tolls/tip after a draft or published invoice exists. Expect a conflict requiring cancellation of the prior invoice; never silently change the amount of an existing invoice.
9. Confirm paid or cancelled trips cannot create a new chargeable invoice.
10. Confirm missing scopes, missing location, non-US location, disabled live-payment flags, missing migration or unavailable storage fail closed with a clear non-success state.

## B. Square payment reconciliation

1. Open the published invoice status view. Confirm unpaid remains pending and does not mark the reservation paid.
2. With Square Sandbox test payment, verify the invoice belongs to the stored Square invoice ID and expected environment.
3. Verify order ID and COMPLETED order state; reject missing, incomplete or split-tender orders.
4. Retrieve the payment and require matching payment ID, order ID, COMPLETED status, exact expected cents (base + tip), USD currency and configured location.
5. Card path: require CARD source and CARD tender.
6. Cash App Pay path: require WALLET source, CASH_APP wallet brand, CAPTURED wallet status and WALLET tender.
7. Confirm settlement occurs only through the service-role RPC, writes paid/payment method/reference atomically and appends one `provider_verified` event with `square_api` source.
8. Repeat reconciliation. Expect idempotent success and exactly one provider payment event.
9. Simulate amount, currency, order, location, source-type or wallet-status mismatch. Expect rejection; reservation remains unpaid.
10. Confirm a locally paid invoice is still checked against Square and does not remain permanently PAID when Square reports a later cancellation/refund state.

## C. Refund reconciliation boundary

- Current Copiloto reconciliation reads the Square Payment's `refund_ids` and aggregate `refunded_money`, then retrieves each individual refund by ID from `GET /v2/refunds/{refund_id}`. It verifies each refund ID, payment ID, configured location, completed status, USD currency and positive integer cents.
- The sum of completed individual refunds must equal Payment.refunded_money. It must also be within the original invoice total; a fully refunded invoice must equal the original total, while a partially refunded invoice must be strictly between zero and the original total. If provider data is incomplete or totals do not reconcile, the API returns a pending state and does not invent a refund amount.
- Each verified refund is appended as its own idempotent `payment_refunded` / `square_api` event with its exact cents, refund ID, original payment ID and aggregate total. Repeated status checks must not duplicate the same refund event.
- Test full and partial refunds separately, including missing refund IDs, duplicate IDs, non-completed refunds, mismatched payment/location, non-USD currency, aggregate-vs-detail mismatch and retries. Confirm the original payment event and saved receipt snapshot are not rewritten.
- Verify that webhook signature validation rejects an invalid signature and that a valid webhook currently remains stateless/side-effect free. Refund reconciliation is performed by authenticated owner polling, not webhook ingestion.

## D. Outbox approval and phone-dispatch bridge

1. Create a synthetic inbound SMS message for the owner. Approve it in the CRM and confirm the cloud row stores the exact approved text, separate `to_phone`, `approved_at` and `send_state=queued`.
2. Confirm a device state sync cannot overwrite `send_state`, `send_error`, `send_via`, `dispatched_at`, recipient or provider dispatch metadata.
3. With dispatch disabled/missing configuration, POST to `/api/crm/send/dispatch`; expect HTTP 503 `phone_dispatch_not_configured`. This is the expected current default.
4. In a separately authorized synthetic phone test only: reject malformed/stale HMAC, wrong device, invalid owner configuration and malformed request IDs.
5. Claim with a stable request ID. Expect only owner-approved SMS rows with recipient and text; rows transition atomically queued → sending.
6. Retry the same request ID. Expect the same claimed batch, never a second batch. Reuse that ID with another owner/device and expect conflict.
7. Report sent/failed with the same claim token. Expect idempotent same-result retry; reject stale token, wrong device and conflicting outcome.
8. Confirm the UI distinguishes queued, sending, sent-from-phone and failed. Never display carrier-delivered or read status.
9. Simulate a lost result callback. The phone must persist a durable local ledger keyed by CRM message ID and retry the same result callback; it must not send the SMS again. A stuck sending row must not be auto-reclaimed.
10. Verify no WhatsApp, RCS, email or non-SMS content enters the SMS dispatcher.

## E. Browser and visual checks

- Desktop Chromium: full invoice panel, payment states, history panel and errors.
- Mobile Safari (iPhone) and mobile Chromium (Samsung): no clipped buttons, no horizontal overflow, safe tap targets, stable loading/disabled states.
- Verify all primary actions by click, including Create Invoice, View/Refresh Status, Copy/Share URL where present, retry/error recovery and Done/close.
- Verify paid-trip protections: no second charge; method correction is separately audited and does not rewrite saved receipt snapshots.
- Capture screenshots of the invoice unpaid, pending reconciliation, verified paid, refund-pending, dispatch queued/sending/sent/failed, and disabled-configuration states.
- Confirm UI text is English and that no test/customer message is sent to a real passenger.

## Exit criteria

The browser block is complete only when all cases pass against the exact Preview SHA, screenshots and sanitized logs are attached to Issue #87, and any failures have been fixed and rerun. CI green alone is not browser E2E. A missing Preview, Sandbox OAuth, phone watcher, migration approval or physical Square test remains an explicit gate, not a pass.

## Current verified boundary

- The invoice creation route and owner-scoped status reconciliation exist in Draft.
- Cash App Pay is an officially supported Square Invoice payment option for US seller locations; actual seller eligibility and Sandbox/merchant configuration remain to be proven with Miguel's OAuth.
- The Square webhook route currently verifies the signature but intentionally has no persistence side effects.
- The phone dispatcher API is implemented and disabled by default. Amani/Muse's continuous watcher and durable Android-side send ledger are not yet implemented/connected.
- No browser E2E or real payment/SMS is claimed by this document.

## Addendum — latest implementation review (2026-12-01)

- The payment-history UI renders `Square invoice status: PARTIALLY_REFUNDED` distinctly and displays exact refund amounts only after individual Square refund records reconcile with Payment.refunded_money. Original payment events and saved receipts are not rewritten.
- Square's InvoiceStatus reference confirms PARTIALLY_REFUNDED and REFUNDED are valid invoice states. Copiloto now retrieves Payment.refunded_money and each individual refund record, validates the completed-refund sum, and appends idempotent audit rows. Browser acceptance must verify exact refund details appear only after those checks pass.
- Venmo: do not use Braintree Venmo for completed in-person transportation services; Braintree's published eligibility excludes this use. Keep the Venmo Business Profile QR as a separate manual tender. A distinct PayPal Pay with Venmo Checkout path is now implemented in Sandbox with the PayPal JavaScript SDK v6, AAL2 owner-scoped order creation, server-side capture, provider-source verification and an immutable reservation/amount snapshot. PayPal's official v6 documentation requires a PayPal business account, a US-based merchant and consumer, and USD. Production is not enabled until the merchant business account, eligibility, credentials and end-to-end tests are verified. This is not Braintree and not a Business Profile API.
- Current CI at the time of this addendum: code checkpoint `306ba869970204202c54525ea0f9d020b38d02ea` passed 3/3. The newer partial-refund UI HEAD `42177f6e37fe8e03622e1985f3f8ce6e348ba5b6` has a CI run in progress; re-check exact HEAD before declaring this addendum verified.
- Vercel checks for the earlier exact code checkpoint were rate-limited for 24 hours on both `claris` and `copiloto-v7-review`; the browser plan remains PREPARED / NOT EXECUTED until an exact-HEAD Preview exists.


## PayPal Venmo Sandbox acceptance checks
- Confirm the Venmo button renders only when the SDK reports the Venmo method eligible for the US Sandbox buyer; otherwise show a clear unavailable state.
- Confirm create-order uses a stable idempotency key and writes a `payment_initiated` event with amount, currency, reservation snapshot and Sandbox environment.
- Confirm a reservation-field change before capture returns HTTP 409 and does not call PayPal capture.
- Confirm capture first retrieves the order; it captures only an APPROVED order, then re-reads and requires COMPLETED, exactly one final capture, USD amount equal to the immutable order event, matching reservation reference/custom IDs, and `payment_source.venmo`.
- Confirm a retry after PayPal has already completed the capture recovers from GET order and settles without a second charge.
- Confirm the server settlement RPC writes exactly one `provider_verified / paypal_api` event and marks the trip paid only after provider verification.
- Confirm a reservation edit racing after provider capture does not orphan the captured funds: the settlement records `reservation_snapshot_matches=false` for operator review.
- No live PayPal credentials, merchant onboarding, real customer payment or production checkout during this test.

## Addendum — exact refund records and Venmo merchant prerequisites (2026-12-01)
- Square refund reconciliation now retrieves each PaymentRefund by the Payment.refund_ids list and validates payment_id, location_id, status, USD amount and sum against Payment.refunded_money. Each completed refund is stored as an individual idempotent payment_refunded audit event. A provider consistency gap returns pending, never an inferred amount.
- Square invoice settlement now accepts a first reconciliation after Square has already moved the invoice to PARTIALLY_REFUNDED or REFUNDED, preserving the provider refund state while recording the original payment. The trip remains paid/completed; no automatic financial reversal is inferred.
- Venmo one-time checkout uses PayPal JavaScript SDK v6 and PayPal Orders v2 Sandbox. Official prerequisites are a PayPal business account, US-based merchant and US-based consumer, and USD. The button is rendered only when SDK eligibility returns true. This is distinct from manual Venmo Business Profile QR and from Braintree Venmo.
- Vercel currently reports Deployment rate limited — retry in 24 hours on both Preview projects; browser acceptance remains NOT EXECUTED until a Preview exists for the exact PR HEAD.


## Competing-tender settlement race regression
- Square Invoice: simulate a reservation already paid by Cash, then a provider-confirmed Square Invoice payment. The reservation must remain Cash; the invoice is recorded PAID with its provider payment ID; a separate immutable provider-verified conflict event flags operator review/refund.
- Square Terminal: simulate a reservation already paid by Cash, then a provider-confirmed Terminal checkout. The reservation must remain Cash; the checkout is recorded COMPLETED with its provider payment ID; a separate immutable provider-verified conflict event flags operator review/refund.
- Verify idempotent retry, no duplicate event, no mutation of the original trip payment, and no production resources.

## Addendum — provider settlement conflict acceptance (2026-12-01)
When a Preview for the exact PR HEAD is available, add these synthetic Sandbox-only checks:

1. Create an unpaid reservation and a Square Terminal checkout as the authenticated owner.
2. Simulate a second provider-confirmed Square Invoice payment winning before the Terminal capture callback completes.
3. Complete the Terminal checkout through the service-role settlement path. Verify the first reservation tender is unchanged, the checkout reaches its provider-confirmed terminal state, and a separate immutable conflict event records the additional capture and requires operator review/refund.
4. Verify an authenticated owner cannot change the active checkout state to evade the unpaid-reservation guard, and cannot create/retarget a checkout for a paid reservation.
5. Verify a manual owner-attested payment is blocked while a Square checkout is active; provider-confirmed Square/PayPal settlement is allowed to finish the in-flight race through the service-role RPC only.
6. Repeat the competing-tender scenario with a Venmo Sandbox capture and a manual tender. Verify the original method/reference stays intact and the PayPal capture is separately audited.

These conflict scenarios are source/SQL integration tested in disposable PostgreSQL, not browser-verified yet. Current code checkpoint 4864494c04d5070f9eb6795fb0c0845885d60799 passed GitHub Actions 3/3; Vercel remains rate-limited for 24 hours on both Preview projects. Browser execution is PREPARED / NOT EXECUTED.
