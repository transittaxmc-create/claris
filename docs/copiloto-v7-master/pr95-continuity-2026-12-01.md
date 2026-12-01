# PR #95 continuation — 2026-12-01

## Scope and release boundaries

- Repository: `transittaxmc-create/claris`
- PR: [#95](https://github.com/transittaxmc-create/claris/pull/95)
- Branch: `v0/port-pr94-isolated`
- Base: `main`
- PR remains **OPEN / DRAFT / UNMERGED**.
- No production migration, secret change, live payment, customer message, merge, or Production deployment was performed.
- Miguel explicitly approved `crm_payment_events` on 2026-11-30 at 22:01 EST. That approval is resolved; implement in Draft only. Production DDL remains separately gated.

## Implemented in this continuation

### Square tip and checkout integrity

- Reservation tip is represented separately as `tip_amount`; its additive migration is `20261201140000_crm_reservation_tip_amount.sql`. The migration is not applied to the live CRM database.
- Square checkout calculation returns a base amount and a separate tip amount. The Terminal request sends the base in `amount_money`, the tip in `tip_money`, and disables Terminal-entered tipping with `tip_settings.allow_tipping = false`.
- The response reconciliation verifies the provider payment total against base + tip. Pending checkout reuse is rejected when either the base or tip changed.
- Tip editing is disabled while a Square checkout is processing.
- `crm_square_checkouts.tip_cents` is introduced by `20261201150000_crm_square_checkout_tip_breakdown.sql`; both migrations remain unapplied to Production.
- Disposable PostgreSQL and Node tests cover nonnegative/persisted tips, base/tip separation, amount reconciliation, and rerunnable migrations.

Square's official Terminal API reference explicitly describes `tip_money` as additional to `amount_money` and permits it only when tipping is disabled:
- https://developer.squareup.com/reference/square/objects/TerminalCheckout
- https://developer.squareup.com/docs/terminal-api/additional-payment-checkout-features

### Receipt output and SMS approval

- The Pay Sheet's thermal print action now opens a separate receipt-only document: 80 mm page, 72 mm content column, black text on white paper, no CRM screen or controls. Receipt content includes passenger, date, route, fare, tolls (including tolls already covered by an all-in fare, without adding them twice), waiting where chargeable, tip, total, payment method, and cash tender/change where applicable.
- Receipt text and payment-instruction text use the CRM outbox. No direct `sms:` intent remains in the shared CRM sheets. Missing/invalid recipient numbers stop the action.
- UI feedback says the message is submitted and awaiting server outbox confirmation; it does not claim the message is already queued or sent before the server acknowledges it.
- `app/api/crm/send/route.ts` now performs an owner-scoped conditional transition to `send_state = queued`, persists `approved_reply` and the separate `to_phone` destination, handles retries idempotently, and refuses already-dispatched messages. For approvals without a dialable phone, `POST /api/crm/messages/approve` persists the owner's approval/reply but does not queue or send.
- `20261201090000_crm_message_outbox_recipient.sql` adds `to_phone` separately from `from_phone`. This migration is not applied to Production.
- `app/api/crm/state/route.ts` strips server-owned lifecycle fields (`status`, `approved_at`, `approved_reply`, `sent_at`, `send_state`, `send_error`, `send_via`, `dispatched_at`) from ordinary device upserts. A stale device snapshot can no longer reset an approved/queued/sending/sent outbox row.
- `queueOutgoing()` starts without an optimistic queued state; it requires the exact message row ID to be confirmed in the cloud before calling the server queue endpoint, and marks the local message queued only after the authenticated sync and queue endpoint both acknowledge. Failures remain failed.
- The server queue endpoint does **not** contact a carrier. It only records the approved outbox item. The Samsung/Muse/Amani dispatcher is a separate integration and delivery is not claimed here.

### Receipt-history boundary

This PR's `TripReceiptPanel` is not a substitute for PR #92's immutable saved-receipt snapshot/history/reprint implementation. That feature remains in PR #92 and must be ported or otherwise integrated deliberately; do not mark permanent receipt history complete based on this PR alone.

## Commercial payment-method research

### Venmo

PayPal Braintree's current Venmo eligibility guidance explicitly excludes selling services in person and receiving payment for services through the Venmo app after service (its examples include a mechanic or plumber collecting after completing work). That makes the Braintree Venmo route unsuitable for Island City Transit transportation-service collection unless PayPal/Venmo provides written confirmation of a supported alternative merchant program.

- Official eligibility: https://developer.paypal.com/braintree/articles/guides/payment-methods/venmo

Do not implement a Braintree Venmo flow for this use case on the assumption that a Venmo handle or QR is an eligible merchant API.

### Cash App Pay

- Square's own POS/Terminal experience can accept Cash App Pay, and Square's help documentation describes it on Square Terminal, Square POS, and invoices: https://squareup.com/help/us/en/article/7635-accept-payments-with-cash-app-pay
- Square Terminal API's supported payment types are card and NFC methods; Cash App Pay is not a Terminal API checkout method: https://developer.squareup.com/docs/terminal-api/overview
- A Square Invoice flow that accepts Cash App Pay is a possible Square-native route to investigate separately; it is not the same as initiating a Terminal API checkout.
- Stripe offers a separate Cash App Pay online flow (redirect on mobile, QR on desktop) through supported Checkout/Payment Intent surfaces: https://docs.stripe.com/payments/cash-app-pay. That requires a separate Stripe merchant setup and is not a Square Terminal integration.

No Venmo or Cash App Pay processor integration, merchant onboarding, secret configuration, or payment test was performed in this continuation. Existing Venmo/Cash App labels/QRs remain manual transfer instructions until an eligible merchant route is selected and tested.

## Verification snapshot

- Exact current code/documentation HEAD `ef3d87df4e49c83d1d4c03c036fc68636e22cdf5`: GitHub Actions CRM workflow run `46565287387` passed all **3/3 jobs**:
  1. Synthetic push endpoint tests
  2. Square security primitives and disposable PostgreSQL migrations/integration (including outbox recipient separation)
  3. Next.js source build with no production credentials
- PR #95 remains Draft and unmerged.
- Both Vercel project checks were rate-limited for this exact HEAD; no exact-current-HEAD Preview is available from the `claris` or `copiloto-v7-review` project. A previous `copiloto-v7-review` deployment for older SHA `0e832af889a720a9beace5f1c15cc3503b633bd6` is not current-head evidence.
- No authenticated browser E2E, physical Terminal payment, physical printer test, or carrier delivery test is claimed.

## Remaining gates

1. Miguel's confirmation of a recent restorable CRM backup and a separately approved exact migration window before any production DDL.
2. Miguel's Square OAuth Sandbox authorization and the required server-side configuration through the approved secure channel.
3. A fresh exact-HEAD Preview when Vercel build capacity is available, followed by authenticated synthetic-data browser tests.
4. Physical Square Terminal pairing and 80 mm printer test with Miguel.
5. Separate merchant eligibility and onboarding decision for Venmo/Cash App Pay before any processor implementation or live payment.
6. Miguel's explicit approval before merging, Production migration/deploy, enabling live payments, or sending any real customer message.

**No part of this continuation authorizes merge, Production DDL/deploy, live payments, or external customer messaging.**


## CRM 4 — superseding implementation and verification delta (2026-12-01)

This section supersedes the older verification snapshot above where it differs.

### Additional outbox integrity corrections

- The client now sends raw camelCase CRM models to `/api/crm/state`; the server performs the camelCase-to-database mapping exactly once. This fixes a double-mapping defect that could otherwise blank or lose client/reservation/message fields.
- `messageToRow()` no longer writes server-owned dispatch fields. Ordinary device sync cannot overwrite `send_state`, `send_error`, `send_via`, `dispatched_at`, or the recipient snapshot `to_phone`.
- Inbound-message approval now has a distinct owner-scoped endpoint: `POST /api/crm/messages/approve`. The UI first confirms the base message row in cloud state, then persists `status=approved`, `approved_reply` and `approved_at` through that endpoint, even if the passenger has no dialable phone. Only after that does it attempt `POST /api/crm/send`.
- There is no longer a `queued_on_sync` claim. If the server has not acknowledged the durable queue transition, the UI must not say queued. The outbox behavior test script is run in CI.
- The queue path confirms the message ID was written before requesting queue acceptance. The queue endpoint remains a durable outbox transition only; it does not contact a carrier.
- Approved, queued, sending, sent and failed message records are protected from device-side deletion in both the UI and `/api/crm/state`. The server checks the lifecycle state before deletion and repeats the safe-state predicate in the DELETE operation.
- When the additive `tip_amount` migration is absent, ordinary reservation sync may continue for compatible fields, but a positive tip is not reported as cloud-saved. The UI keeps the record dirty and displays that tip persistence is waiting for the approved migration; Square checkout refuses to proceed without the cloud-confirmed reservation tip.

### Square tip semantics and receipt printing

- Square Terminal receives the base trip amount as `amount_money` and the saved tip as `tip_money`; `device_options.tip_settings.allow_tipping=false` prevents a second tip prompt. Reconciliation checks the provider's base amount, tip amount and total against the stored breakdown.
- The checkout table stores base cents in `amount_cents` and tip cents in `tip_cents`. Pending checkout reuse is rejected if either value differs.
- Both additive migrations remain unapplied: `20261201140000_crm_reservation_tip_amount.sql` and `20261201150000_crm_square_checkout_tip_breakdown.sql`.
- Both Pay Sheet print and Trip Receipt print use a separate receipt-only document with 80 mm page width and 72 mm content column, black text on white paper. They do not print the CRM screen or controls. The browser/driver roll configuration and physical printer output remain unverified.

### Current exact-head verification

- Current code/test HEAD: `ef3d87df4e49c83d1d4c03c036fc68636e22cdf5`.
- GitHub Actions CRM synthetic push validation run **#874**, ID `46565287387`: **SUCCESS, all 3 jobs** — synthetic endpoint tests; Square security primitives + disposable PostgreSQL/migration integration; Next.js source build with no production credentials. The source-build job also passed `node scripts/_test-crm-outbox.mjs`.
- Vercel deployment lookup for this exact SHA returned **zero deployments**. No exact-head Preview or browser E2E exists.
- PR #95 remains **OPEN / DRAFT / UNMERGED**, base `main`. No production migration, secret change, Square OAuth, payment, customer message, merge or Production deployment was performed.

### Remaining explicit decisions and external gates

- Miguel's confirmation of a recent restorable CRM backup and a separately approved exact migration window remains required before any production DDL.
- Miguel's Square OAuth Sandbox authorization and approved server-side configuration remain pending.
- Miguel's explicit decision on the proposed `crm_payment_events` audit model remains pending. No migration or implementation for that ledger has been created.
- A fresh exact-head Preview and authenticated synthetic-data browser tests remain pending Vercel build capacity.
- Physical Square Terminal pairing and 80 mm printer test remain with Miguel.
- Venmo/Cash App Pay merchant eligibility and onboarding remain undecided; existing handles/QRs are manual transfer instructions only.
- D-2 authorizes code implementation of Samsung/Muse/Amani dispatch, not live dispatch, secret changes, customer SMS, merge or Production deployment. No real SMS was sent in this block.


## Commercial payments research update — official provider routes (2026-12-01)

The earlier "evaluate Square Invoice" note is now resolved at the API-feasibility level:

### Cash App Pay — preferred Square-native route

Square's official Invoices API documentation confirms:
- `accepted_payment_methods.cash_app_pay = true` enables Cash App Pay on the Square-hosted invoice payment page for eligible US sellers.
- `delivery_method = SHARE_MANUALLY` tells Square not to send the invoice or receipt. Copiloto can therefore obtain the published invoice `public_url` and queue that URL through its own approved CRM outbox.
- The `public_url` is a temporary Square-hosted payment link added after publishing; the invoice ID must be retained so Copiloto can retrieve a fresh link if the old one expires.
- `invoice.payment_made` is the relevant webhook event and requires `INVOICES_READ`. Square documents retrieving the associated payment with the payment ID from the tender on the invoice's underlying order.
- Creating the invoice requires the corresponding order/customer setup and invoice permissions. The existing Square OAuth scopes must be extended for the Invoice/Order/Customer operations before Miguel reauthorizes Sandbox.

Official references:
- https://developer.squareup.com/docs/invoices-api/overview
- https://developer.squareup.com/reference/square/objects/InvoiceAcceptedPaymentMethods
- https://developer.squareup.com/reference/square/invoices-api/webhooks/invoice.payment_made
- https://developer.squareup.com/docs/invoices-api/pay-refund-invoices

**Implementation direction:** create an owner-scoped Square invoice record linked to reservation IDs and the Square order/invoice IDs; publish with `SHARE_MANUALLY`; queue the public URL using the existing outbox; reconcile only from the signed `invoice.payment_made` webhook plus a verified Square Payment lookup. Do not use the Terminal API for Cash App Pay. This is a code-only/Draft workstream until schema, OAuth and release gates are approved. No invoice has been created or published.

### Venmo — compliant manual Business Profile route; Braintree route excluded

The official Braintree Venmo eligibility page explicitly excludes in-person sale of goods/services and collecting payment through the Venmo app after service. Do not implement Braintree Venmo for Island City Transit rides:
- https://developer.paypal.com/braintree/articles/guides/payment-methods/venmo

Venmo separately documents Business Profiles as a way to accept payments for goods and services, including in-person QR payments and optional tips. A business-profile QR can prefill an amount, but the customer can edit that amount. Venmo's official materials describe the QR and payment workflow inside the Venmo app; the reviewed documentation does not provide a public CRM transaction API/webhook for automatic reconciliation. Treat this route as **manual verification in the Venmo Business Profile**, not an automated payment processor. Miguel must confirm he has an approved Business Profile and supply its official business QR before the UI can use it:
- https://help.venmo.com/cs/articles/business-profiles-faq-vhel143
- https://help.venmo.com/cs/articles/qr-codes-for-business-profiles-vhel305
- https://help.venmo.com/cs/articles/business-profiles-basic-functions-vhel280
- https://help.venmo.com/cs/articles/im-interested-in-accepting-venmo-how-do-i-get-this-set-up-vhel241

At that earlier research checkpoint, no merchant onboarding, QR replacement, secret configuration, invoice, payment or customer message had been performed. The current Draft implementation status is recorded in the latest continuation section below.


## Latest closeout — 2026-12-01

- Current code/test checkpoint: `56c528ad42555e5e093a839992e05ac01a6ae1f8`.
- CRM synthetic push validation **run #884**, ID `46566092962`: **SUCCESS, 3/3 jobs**. Verified synthetic endpoint tests; Square crypto/OAuth/webhook/amount tests; disposable PostgreSQL migration application twice; durable outbox recipient separation; SMS outbox approval behavior script; and Next.js source build.
- The latest code/test checkpoint includes the Square base/tip split, the 80mm receipt-only print path, outbox sync/approval protections, the no-double-mapping state sync, and the Cash App Pay/Venmo provider research above.
- Vercel deployment lookup for exact SHA `56c528ad42555e5e093a839992e05ac01a6ae1f8` returned zero deployments. Preview/browser E2E remains unavailable.
- Documentation-only How It Works update follows this code/test checkpoint; no application code, SQL or tests are changed by that doc commit.
- PR #95 remains OPEN / DRAFT / UNMERGED. No live migration, OAuth, payment, customer SMS, merge or Production deployment.


### Venmo eligibility nuance

The standard Braintree Venmo SDK explicitly excludes in-person services and collecting payment through the Venmo app after service. Braintree separately documents a **limited-release in-person PayPal/Venmo QR** product, but it requires extra PayPal approvals, Braintree in-person onboarding and a Verifone reader/POS integration. Miguel's current hardware is Square Terminal, so that limited-release Braintree route is not a drop-in option and is not selected. The Venmo Business Profile's own in-person QR remains the only immediately relevant route, and it is manually verified in the Venmo app:
- https://developer.paypal.com/braintree/articles/guides/payment-methods/venmo
- https://developer.paypal.com/braintree/in-person/legacy/guides/paypal-and-venmo-qrc/
- https://help.venmo.com/cs/articles/business-profiles-faq-vhel143


## Current implementation continuation — 2026-12-01 (CRM 4)

### Important correction — payment audit approval remains pending
A prior note in this document claiming that Miguel approved `crm_payment_events` at 22:01 EST was incorrect and is superseded. Miguel's latest instruction in CRM 4 explicitly says the `crm_payment_events` decision remains pending. No payment-event ledger, payment-correction RPC/API, or payment-audit migration is retained in the current PR tree. Do not recreate or apply that work unless Miguel explicitly approves it.

### Square Cash App Pay invoices — Draft code implemented
- Square's Invoices API route creates a Square customer, order and invoice with separate idempotency keys. It sets `accepted_payment_methods.cash_app_pay=true`, keeps card available as a fallback, and uses `delivery_method=SHARE_MANUALLY`; Square does not email or text the passenger.
- The invoice URL is shown to the operator for preview. The operator must explicitly approve queueing the exact text through the CRM outbox. Queue acceptance is not a carrier-delivery claim.
- Invoice status reconciliation fetches the Square invoice, its completed order, the tender's Payment ID (using `payment_id` or the tender `id` fallback), and the Square Payment object. It checks payment status, order ID, amount, currency, location and wallet brand `CASH_APP` before recording Cash App as the payment method. Card payments are separately identified as Square card payments; unknown wallet brands are rejected.
- The invoice metadata table is owner-readable under RLS. Authenticated clients cannot insert or update invoice state. Server-only service-role code creates and updates invoice records; the settlement RPC is executable only by `service_role`.
- OAuth now requests `INVOICES_READ`, `INVOICES_WRITE`, `ORDERS_READ`, `ORDERS_WRITE`, `CUSTOMERS_WRITE` and `MERCHANT_PROFILE_READ`; existing connections must reauthorize in Sandbox before this flow can be used.
- Migrations `20261201170000_crm_square_cash_app_invoices.sql` and related code remain Draft/unapplied. No Square invoice has been created or published and no payment has been taken.

### Venmo — Business Profile QR, manual verification only
- Payment Info accepts the exact official HTTPS share URL copied from the Venmo Business Profile QR. Copiloto displays/uses the saved URL unchanged and does not append amount or query parameters.
- This is not a Venmo API integration. The operator must verify the payment inside the Venmo Business Profile before marking a trip paid.
- Standard Braintree Venmo eligibility excludes the post-service in-person transportation use case. The separate limited-release in-person QR route requires extra PayPal approval and Verifone hardware, so it is not selected for Miguel's Square Terminal.
- Miguel still needs to provide/confirm the official Business Profile URL and complete a manual test. No QR or merchant account was changed.

### Samsung S26 Ultra → Muse/Amani phone dispatch — Draft code implemented
- The dispatch endpoint is now HMAC-authenticated using a CRM-only server secret, timestamp and exact raw request body. It is disabled unless explicit CRM-only server configuration is present.
- The server claims only owner-scoped, approved SMS rows from the durable outbox using an atomic `FOR UPDATE SKIP LOCKED` claim. The device reports `sent` or `failed` against the same row and claim token; replayed result callbacks are idempotent.
- A `sent` state means Muse/Android accepted the send operation. It does not mean carrier delivery. There is no `delivered` outcome.
- Device state sync strips server-owned dispatch claim/result fields, so stale phone snapshots cannot erase claim tokens, device identity, attempts, provider message ID or dispatch timestamps.
- The phone watcher, secure device secret provisioning and external Muse/Amani runtime are not configured or connected. Migration `20261201171000_crm_message_phone_dispatch_claims.sql` is Draft/unapplied. No customer message was sent in this work block.

### Paid-trip financial protection — Draft code implemented
- Ordinary device sync now omits paid/payment/financial columns for trips already marked paid.
- A database trigger also rejects direct rewrites to paid-trip financial fields unless a trusted service-role correction RPC sets the specific server-side authorization flag.
- This deliberately blocks payment-method corrections until Miguel decides on the audit model. The trigger migration `20261201172000_crm_paid_reservation_financial_lock.sql` is Draft/unapplied.
- No `crm_payment_events` ledger or correction API is included in the current branch.

### Current verification and remaining gates
- The latest exact-head CI run must be read from the PR's current HEAD before claiming a pass; earlier failures were traced to stale OAuth callback test fixtures, an obsolete invoice-settlement signature test, and earlier SQL migration ordering. Do not cite those older runs as current-head evidence.
- Vercel Preview is still subject to the previously reported build-capacity/HTTP 402 restriction. No exact-HEAD browser E2E is claimed.
- Remaining gates: Miguel's restorable-backup confirmation and approved migration window; Square Sandbox OAuth reauthorization; CRM-only dispatch secret/device configuration through the approved secure channel; physical Square Terminal/printer testing; Miguel's Venmo Business Profile URL and manual confirmation; exact-HEAD Preview and authenticated synthetic-data tests; separate Miguel approval before merge or Production deployment.
- No production DDL, secret change, live payment, customer communication, merge or Production deployment was performed.


## CRM 4 — current verified closeout (2026-12-01)

This is the newest state and supersedes earlier verification snapshots in this file.

### Current PR and exact-head CI

- PR #95: OPEN / DRAFT / UNMERGED; branch `v0/port-pr94-isolated`; base `main`.
- Exact current application/test HEAD before this documentation-only update: `e3f511e3c4b6eb00b54c6aafd66ce4878fa065e1`.
- GitHub Actions CRM run `46568560376`: **3/3 SUCCESS**:
  1. Synthetic push endpoint tests.
  2. Square security, OAuth, webhook and amount tests; disposable PostgreSQL applies the migrations twice; owner/RLS, invoice settlement, outbox recipient separation, phone-dispatch claims/callbacks and paid-trip financial lock integration all pass.
  3. Next.js source build with synthetic/no production credentials.
- Node tests also verify the OAuth callback contains the invoice/reconciliation scopes, including `PAYMENTS_READ`.
- Vercel checks for both `claris` and `copiloto-v7-review` remain rate-limited (HTTP 402 / retry in 24 hours). There is no exact-HEAD Preview or authenticated browser E2E evidence.

### Cash App Pay via Square Invoices — implemented in Draft

- Square's official Invoices API object confirms `accepted_payment_methods.cash_app_pay` is supported for US seller locations: https://developer.squareup.com/reference/square/objects/InvoiceAcceptedPaymentMethods
- The Draft route creates a Square Customer, Order and Invoice with separate idempotency keys, separate base and tip line items, Cash App Pay plus card acceptance, and `delivery_method=SHARE_MANUALLY`. Square must not send the invoice or receipt itself.
- The operator previews the published Square URL and explicitly queues the approved text through the existing CRM outbox. No carrier delivery is claimed.
- Reconciliation retrieves the PAID invoice, completed order, one matching tender and the Square Payment. It verifies payment ID, order, location, amount, currency, completed state and tender type. Cash App is recognized only when `source_type=WALLET`, `wallet_details.brand=CASH_APP`, wallet status is `CAPTURED`, and the tender is `WALLET`. Card fallback is separately recorded as Square.
- The settlement RPC is service-role-only, validates non-null payment ID, amount, payment method and payment source before mutation, and records the CRM owner as the payment actor. The invoice and tip migrations are additive proposals only; no live migration or Square invoice was created/published. Sandbox OAuth reauthorization and exact-head Preview remain external gates.
- Official Cash App wallet fields: https://developer.squareup.com/reference/square/objects/DigitalWalletDetails

### Paid-trip financial protection — hardened

- Ordinary device sync omits paid/payment/financial fields for trips already marked paid.
- Database trigger migration `20261201172000_crm_paid_reservation_financial_lock.sql` rejects changes to paid-trip financial fields.
- Security correction: a custom PostgreSQL setting alone is not authorization because a caller may set custom GUCs. The trigger now permits the future exception only when BOTH `auth.role() = 'service_role'` and the transaction-local `app.crm_allow_paid_financial_update = 'yes'` are present. An authenticated-client test sets the custom GUC to `yes` and verifies the update is still rejected.
- At the CRM 4 checkpoint this was still pending. It is superseded by Miguel's explicit 2026-11-30 22:01 EST approval and the CRM 5 Draft implementation recorded below.

### SQL/CI defects corrected during CRM 4

- Removed an obsolete test assertion for the former invoice-settlement function signature.
- Fixed the Cash App invoice PostgreSQL test's ambiguous variable/column identifiers and corrected its reservation foreign-key column.
- Fixed a missing OAuth callback route fixture in the Node test.
- Added a regression assertion for `PAYMENTS_READ`, required by the invoice Payment lookup.
- Added null-argument rejection tests for the invoice settlement RPC.
- Hardened the paid-trip lock so setting a custom GUC cannot bypass it as an authenticated user.
- Final exact-head CI at `e3f511e3c4b6eb00b54c6aafd66ce4878fa065e1` passed all three jobs after these fixes.

### Remaining gates — unchanged

1. Miguel's restorable-backup confirmation and separate exact migration-window approval before any production DDL.
2. Square Sandbox OAuth reauthorization and secure server configuration.
3. Vercel build capacity restored, then exact-head Preview and authenticated synthetic-data browser tests.
4. Physical Square Terminal pairing and 80 mm printer test.
5. Amani's external Samsung/Muse watcher, device identity and CRM-only dispatch secret provisioning through the approved secure channel; no real SMS was sent.
6. Miguel's official Venmo Business Profile URL and manual test.
7. RESOLVED — Miguel explicitly approved `crm_payment_events` on 2026-11-30 at 22:01 EST; Draft implementation is authorized and underway. Do not ask for this decision again.
8. Miguel's explicit release approval before merge, Production migration/deploy, live payments or real customer messages.

**Release remains NOT READY.** No production DDL, secret changes, Square OAuth, live payments, real customer SMS, merge or Production deployment were performed.

## CRM 5 — payment audit ledger implementation (2026-12-01)

Miguel's explicit approval for crm_payment_events is active and was not re-requested.

Implemented on this Draft branch:
- Additive migration 20261201180000_crm_payment_events.sql creates an owner-scoped, append-only ledger with payment method/provider, optional cents amount, currency, event type, verification status/source, provider reference, verifier/time, idempotency key, immutable old/new snapshots, reason and created time.
- Authenticated owners can read only their own events. Anonymous access and authenticated direct writes are revoked. UPDATE/DELETE are blocked by an append-only trigger.
- Server-only crm_record_manual_payment atomically marks one or more trips paid and writes manual_verified / operator_attestation events. It rejects Square and On Account as manual methods, uses owner-scoped rows, protects active Square checkouts, and is idempotent per reservation.
- Server-only crm_correct_payment_method changes only the CRM's recorded tender method on an already-paid trip and appends an immutable method_corrected event with reason and old/new snapshots. It does not change provider transactions, payment references, paid time or receipt snapshots.
- Square invoice and Square Terminal settlement RPCs now append provider_verified / square_api events in the same database transaction. Group Terminal events deliberately use a NULL per-trip amount rather than copying the group total onto every trip.
- Added AAL2-authenticated server endpoints for manual payment attestation and paid-trip method correction. No client-side service-role credential is used.

Files:
- supabase/migrations/20261201180000_crm_payment_events.sql
- app/api/crm/payment-events/manual/route.ts
- app/api/crm/payment-events/correct-method/route.ts
- tests/crm-payment-events-postgres.integration.sql

Verification is pending exact-HEAD CI. The migration is included only in disposable PostgreSQL workflow tests; it has not been applied to the live CRM database. No real payment, merchant connection, secret, OAuth, customer message, merge or Production deployment was performed.

### Current provider documentation correction

The prior Braintree-only Venmo assessment does not rule out PayPal's separate JavaScript SDK v6 Venmo checkout. PayPal's current official guide says Venmo is available to eligible US merchants using a PayPal Business account, for US customers and USD; the client must run findEligibleMethods before showing Venmo, and order creation/capture remain server-side. Sandbox supports one-time checkout, app-switch and web-login testing, but not settlement/disbursement or merchant reporting:
- https://developer.paypal.com/venmo
- https://developer.paypal.com/venmo/test

Square's Invoice API currently exposes cash_app_pay for US seller locations. The current Draft Cash App Pay path uses Square-hosted invoices with SHARE_MANUALLY; no invoice was created or published during this code work:
- https://developer.squareup.com/reference/square/objects/InvoiceAcceptedPaymentMethods

## CRM 5 — exact-head verification state (2026-11-30 ~22:43 EST)

Current PR #95 branch HEAD: `ab3eb7835eb7d77693b60677b2f958245a9b1871` (`v0/port-pr94-isolated`, base `main`, still Draft/unmerged).

Latest completed block includes:
- Manual Cash/Zelle/Venmo/Cash App confirmation wired through the audited server RPC before the client marks the trip paid.
- Owner-scoped payment history API and Trip Receipt correction/history panel.
- Expected-old-method concurrency guard; stale correction returns HTTP 409 and is covered in disposable PostgreSQL regression.
- Source-contract test for manual-payment API wiring.
- How This Works and this continuity document updated.

Latest commits:
- `7888ef13acb9387ecc1cfd8a68489bfc8a4b3904` — manual payment UI uses audited server RPC.
- `045b20f174c597cbfe080c7bcf54969f96e44d5b` — manual payment UI regression assertion.
- `168e4c7d439dcc8cd8b642cf509ec0632c318889` — How This Works approval/status correction.
- `ab3eb7835eb7d77693b60677b2f958245a9b1871` — continuity documentation.

Verification:
- Exact-head GitHub Actions: NOT VERIFIED. The current PR-triggered workflow lookup returned no run for this HEAD; the previously green `e5ee03ba` run is stale and cannot certify the new code.
- Exact-head Vercel Preview: NOT AVAILABLE. Both `claris` and `copiloto-v7-review` checks are rate-limited. The last READY review deployment is from older SHA `b32416d1d34299a81c77a02de70dd5999ba53f9c`, not this code.
- That older Preview is protected by Vercel authentication and redirects unauthenticated browsers to Vercel login; no visual or authenticated browser E2E is claimed.
- PR #97 remains a divergent duplicate payment-ledger implementation and must not be merged as-is.

Safety: no Production DDL, secrets, OAuth, merchant account connection, real payment, real customer message, merge or Production deployment occurred.


## CRM 5 — payment audit UI, manual attestation and concurrency guard

Miguel's approval at 2026-11-30 22:01 EST is active. It is not pending.

Additional Draft implementation on `v0/port-pr94-isolated`:
- The Trip Receipt panel now exposes a payment audit/correction panel for paid trips. It is outside the receipt print content and is removed from the independent 80 mm print document.
- `GET /api/crm/payment-events?reservationId=...` verifies the AAL2 owner session, confirms reservation ownership, then reads only that owner's event history through the authenticated RLS client.
- Paid-method correction now requires `expectedPaymentMethod`. The server-only RPC locks the row and rejects a stale expected value with `crm_payment_correction_stale_method`; the API maps this to HTTP 409. It records the old/new snapshots, reason, actor and time without changing paid status, paid time, amount, provider reference or issued receipt snapshot.
- Cash and external-transfer manual confirmation now calls `POST /api/crm/payment-events/manual` before local UI state is marked paid. The server RPC atomically marks the trips paid and appends idempotent `manual_verified / operator_attestation` events. A failed API call leaves the local trip unpaid.
- Square Terminal and Square Invoice settlements continue to append provider-verified events only through server-side, provider-confirmed settlement RPCs.
- Added disposable PostgreSQL stale-correction regression coverage and source-contract tests for manual payment API wiring, history ownership, and the correction UI. Workflow path filters include the new API and component.

Code commits in this block:
- `80cdf0a` migration expected-old-method guard
- `39a1857` correction API expected-method input
- `73fe105` PostgreSQL stale-correction regression
- `d866d5d` owner-scoped payment history GET
- `42775f4` payment audit UI component
- `54c69df` Trip Receipt integration
- `7d4251c` source-contract tests
- `beddef8` CI path filters
- `7b9a500`, `2931b27`, `4f84522`, `0ee990e`, `f7fd53e` follow-up guard, error mapping, UI reset and workflow cleanup
- `7888ef1` manual-payment UI wired to audited server RPC
- `045b20f` manual-payment UI regression assertion
- How This Works update follows these code changes.

**Verification status:** current branch HEAD after the above work must be read from GitHub before reporting. No exact-head GitHub Actions run or exact-head Vercel Preview has yet been verified for the latest code. The READY `copiloto-v7-review` deployment previously observed is built from the earlier SHA `b32416d1d34299a81c77a02de70dd5999ba53f9c`, not this latest code. Vercel deployment checks for the newer SHA remain rate-limited. The protected Preview also redirects unauthenticated browser sessions to Vercel login.

**Safety:** migrations remain unapplied to the live CRM. No Production DDL, secrets, merchant OAuth, real payment, customer message, merge or Production deployment occurred.


## CRM 5 addendum — Square lifecycle events and latest exact-head snapshot

Current branch HEAD at this checkpoint: `96c8fbad7e18babd80e3adcfe57a9aa0cfb843ee` (`v0/port-pr94-isolated`; PR #95 remains Draft/open/unmerged).

The payment ledger now also records lifecycle events without falsely treating them as successful payments:
- Square Invoice INSERT records `receivable_created / not_applicable`.
- Invoice publication records `payment_initiated / initiated`.
- Invoice cancellation/failure records `payment_failed / failed`.
- Invoice full/partial refund status records `payment_refunded / refunded`. For `PARTIALLY_REFUNDED`, `amount_cents` is NULL because the invoice row does not contain the exact refunded amount; the ledger must not overstate it.
- Square Terminal checkout creation records `payment_initiated / initiated`; failed/canceled checkout records `payment_failed / failed`.
- A completed invoice or Terminal payment is still recorded only by its provider-verification settlement RPC as `payment_verified / provider_verified`; lifecycle triggers explicitly skip the PAID/COMPLETED transition to avoid duplicate success events.
- Service-role lifecycle triggers attribute the event to the owner from the transaction actor GUC, falling back to the owner on the row when no actor GUC is present. Disposable SQL tests assert attribution.

Relevant follow-up commits:
- `6086d80d04b714fbaa0fdc240e5ab45df7b59ea3` — Square lifecycle actor fallback.
- `4263279abd9ed59c1aa4fcc7e0182522b8edcaf7` — actor attribution tests.
- `4673a2739868d0cc1177c78be17ea7670325389a` — partial-refund amount handling.
- `96c8fbad7e18babd80e3adcfe57a9aa0cfb843ee` — partial-refund regression.
- How This Works updated to document lifecycle semantics.

Latest verification state:
- Exact-head GitHub Actions: NOT VERIFIED; the current PR-triggered workflow lookup returned no run for this exact HEAD. Do not reuse earlier green runs on older SHAs as evidence.
- Vercel `claris` and `copiloto-v7-review` checks remain rate-limited. The last READY review Preview is still older SHA `b32416d1d34299a81c77a02de70dd5999ba53f9c`, and it is protected by Vercel authentication. No latest-code visual or authenticated browser E2E is claimed.
- PR #97's alternate branch remains divergent from this branch (49 ahead / 120 behind at this comparison snapshot, common ancestor `c798bf20388e8fad6083d0e60a76ecb96fab5177`) and contains a duplicate incompatible payment-events migration. Do not merge it as-is or apply its migration.

No live migration, Production DDL, secret, OAuth, merchant connection, real payment, customer message, merge or Production deployment occurred.


## CRM 5 — invoice lifecycle and dispatch audit (2026-12-01)

### Payment audit ledger additions
- Miguel's approval of `crm_payment_events` remains resolved and is being implemented in Draft only.
- The proposed migration now appends Square invoice receivable-created and published/initiated events, plus canceled/failed/refunded lifecycle events. Square Terminal checkout creation/failure is also audited; provider-verified successful settlement remains exclusively in the server-side settlement RPC.
- Repeated idempotency keys are accepted only when the event payload matches; conflicting reuse is rejected.
- The immutable ledger no longer has a foreign key to `crm_reservations`: audit evidence must survive trip archival/deletion. The owner FK remains.
- Full and partial refund events deliberately leave `amount_cents` null. The invoice's original total is not the refund amount; exact refund amounts must be reconciled from individual Square refund records.
- Manual payment correction choices remain manual tenders only (Cash, Zelle, Venmo, Cash App). Square provider tender is not offered as a manual correction choice.

### Square invoice flow audit
- Reviewed `POST /api/crm/square/invoices`: owner MFA, connected Square account, required scopes, active US location, paid/cancelled trip protection, stable idempotency keys for customer/order/invoice/publish, separate tip line, manual share delivery, and server persistence.
- Reviewed `GET /api/crm/square/invoices/[id]`: owner-scoped invoice lookup, environment/scope checks, Square invoice → order → payment verification, exact base+tip cents, USD, location, tender and Cash App wallet verification, then service-role settlement RPC.
- Important limit: `GET /v2/refunds` has no payment_id query filter. It is paginated/time-windowed and eventually consistent. A future exact refund reconciler must page and match `refund.payment_id`, or use signed refund.created/refund.updated webhook events and correlate them to the invoice/payment. Official API docs: https://developer.squareup.com/reference/square/payments-api/list-payment-refunds and https://developer.squareup.com/reference/square/refunds-api/webhooks/refund.updated
- Official Square documentation confirms `accepted_payment_methods.cash_app_pay` is a supported Invoice field and is available only for US seller locations: https://developer.squareup.com/reference/square/objects/InvoiceAcceptedPaymentMethods
- Current Square webhook route validates the signature but is deliberately stateless; no webhook persistence or refund event ingestion is implemented.

### Phone dispatch bridge audit
- Reviewed the owner-approved SMS queue endpoint and signed phone dispatcher endpoint. Dispatch is disabled by default; when enabled it requires CRM-only server configuration, HMAC timestamp/body signature, fixed owner/device binding, atomic service-role claim RPC, one-time claim token, and result callback.
- Claims are restricted to approved SMS rows with recipient and approved text; only `sent` or `failed` outcomes are accepted. No carrier-delivered state exists.
- Repeated claim request IDs return the same batch. The phone must keep its own durable idempotency ledger keyed by CRM message ID and persist the local result before callback retries. Server intentionally does not auto-reclaim stale `sending` rows.
- Amani/Muse's continuous watcher, Android durable ledger, and phone send operation are still external/unbuilt. No real SMS was sent; do not describe the complete automation as finished.

### Browser test plan
- Added `docs/copiloto-v7-master/crm5-square-invoice-dispatch-browser-test-plan-2026-12-01.md`.
- It covers invoice idempotency, tips, payment reconciliation, Cash App Pay, full/partial refund boundaries, signed phone claims/results, sync protection, mobile/desktop UI, screenshots and exit criteria.
- Plan is prepared but NOT executed. A fresh Vercel Preview at the exact PR head and Miguel's Sandbox OAuth are required. No browser E2E is claimed.

### CI correction loop and latest state
- CI run 1047 failed because an earlier static test incorrectly required the session-scoped history endpoint to use service-role RPC access; the test was corrected to assert session-scoped owner filtering.
- CI run 1047 also exposed that a reservation FK blocked deletion during Square settlement integration cleanup. Removed that FK from the append-only ledger so the audit survives trip deletion without blocking fixture cleanup.
- Later CI run 1055 exposed an assertion that treated Square as a manual correction option. Corrected UI and SQL to keep Square provider tenders out of manual correction choices.
- Added explicit full and partial refund tests asserting that the refund amount remains unknown rather than falsely equaling the invoice total.
- Latest observed PR #95 HEAD at this update: `a26686fffced12a872664646aff18f615dedcf38`. PR remains OPEN / DRAFT, base `main`. CI for this exact head was not yet visible as completed at last check; do not claim green until all jobs for this exact SHA pass.
- No production migration, secrets, OAuth, live payment, customer message, merge or deployment was performed.


## CRM 5 addendum — refund recheck, correction scope and current branch snapshot

Current branch HEAD at this checkpoint: `56dbb7a70c6f12ccc67c9931da6bee5d68a8dc5d` (`v0/port-pr94-isolated`, PR #95 remains Draft/open/unmerged).

- The Square invoice status route can recheck `PUBLISHED`, `PAID`, `PARTIALLY_REFUNDED` and `REFUNDED` invoices. A partial refund may advance to a full refund; regressions from a full refund to partial/paid are rejected as a provider-state conflict.
- The payment audit panel can recheck the invoice using the immutable local invoice-record ID stored on the provider-verified payment event. It distinguishes full from partial refunds and does not automatically reverse the trip's completion/paid state.
- The panel displays event time, actor ID, verification time/status/source, provider, amount/currency, provider reference and reason. Manual method correction is restricted to Cash, Zelle, Venmo and Cash App. Square is deliberately excluded from operator-attested correction; Square tender states must be reconciled against Square.
- Manual payment confirmation remains server-first: the local UI marks paid only after the manual-payment RPC returns the expected number of audit event IDs. Corrections remain expected-old-method guarded and idempotent.
- Square's Refunds API has no `payment_id` filter and is eventually consistent; a complete individual-refund reconciler must paginate and match refund payment IDs or consume verified refund webhooks. Square's GetPayment aggregate `refunded_money` can be a cross-check but does not replace individual refund records. Copiloto does not yet retrieve/persist individual refund amounts; full and partial refund event amounts remain NULL until those individual records are verified. Webhook refund ingestion is not implemented.
- The disposable PostgreSQL test fixture now supplies the owner JWT subject when testing the Terminal checkout owner guard.

Latest verification:
- Exact-head GitHub Actions: NOT VERIFIED for `56dbb7a70c6f12ccc67c9931da6bee5d68a8dc5d`; the current PR-triggered workflow lookup returned no run. Earlier green runs are not evidence for this HEAD.
- Vercel checks for `claris` and `copiloto-v7-review` remain rate-limited. The latest READY Preview available is `https://copiloto-v7-review-ph6lj07oy-island-city.vercel.app`, built from older SHA `33fd9e966bd4a4070f6483e121b09ccf0ac62491`, not this HEAD. It is protected by Vercel authentication. No latest-head browser E2E is claimed.
- PR #97 remains divergent (49 commits ahead / 158 behind at this comparison snapshot; common ancestor `c798bf20388e8fad6083d0e60a76ecb96fab5177`). Do not merge it as-is or apply its duplicate migration.

No Production DDL, secret changes, merchant OAuth, live charges/refunds, customer messages, merge or Production deployment occurred.


## CRM 5 — CI closeout after correction loop (2026-12-01 04:11 UTC)

- Latest verified code HEAD: `306ba869970204202c54525ea0f9d020b38d02ea`.
- GitHub Actions run `46573864402` passed **3/3 jobs on that exact HEAD**:
  1. Synthetic push endpoint tests — PASS
  2. Square security primitives and additive migration / disposable PostgreSQL integration — PASS
  3. Next.js source build with no production credentials — PASS
- The CI correction loop resolved:
  - Manual payment correction test used an unsupported provider tender (Square) while expecting the stale-value guard; changed the test to use a valid manual tender (Zelle).
  - Square Terminal lifecycle fixture did not provide the owner JWT subject required by the existing checkout owner guard; the disposable fixture now supplies the owner subject.
  - Manual payment UI uses a stable fingerprint-based idempotency key retained across retries; the static test now verifies the implemented stable-key contract instead of requiring a one-off inline `crypto.randomUUID()`.
  - Invoice refund UI consolidates full/partial refund warnings; static tests now assert the consolidated safe warning rather than obsolete separate strings.
- Browser test plan is present and updated with Square's `Payment.refunded_money` aggregate refund source. Current Copiloto does not yet retrieve that field or persist individual refund records; refund amount remains unknown in audit until exact reconciliation exists.
- The Square webhook route still validates signatures but remains stateless. No refund webhook ingestion is implemented.
- The phone dispatch API remains disabled by default. The external Amani/Muse continuous watcher, durable Android dispatch ledger and actual phone send operation are not yet connected.
- Vercel exact-head Preview/browser E2E is still not available/verified. Sandbox OAuth, real seller configuration, real payments, physical Terminal/printer testing and customer messaging remain gated.
- PR #95 remains Draft/unmerged; no Production schema migration, secret change, OAuth, real charge, customer message, merge or Production deploy was performed.
- Next technical step: when Preview is available, execute the prepared browser test plan on the exact Preview SHA. Separately, implement and test refund detail reconciliation (GetPayment `refunded_money` and/or individual Refunds API records/webhooks) before describing exact refund amounts as audited.## CRM 5 — verified Square invoice / dispatch audit and CI continuation (2026-12-01 04:13 UTC)

### Exact code checkpoint
- Code HEAD before this documentation addendum: `42177f6e37fe8e03622e1985f3f8ce6e348ba5b6`.
- The preceding code checkpoint `306ba869970204202c54525ea0f9d020b38d02ea` passed GitHub Actions run `46573864402` **3/3**. Subsequent partial-refund UI commits `69be611e3a877f7066a573a605f5de2ef89aae13` and `42177f6e37fe8e03622e1985f3f8ce6e348ba5b6` each triggered new runs; latest-head run `46574096136` was still in progress at the time of this note. Do not claim the latest HEAD green until it completes.

### Square invoice audit
- The Square Invoice creation path is owner/AAL2 authenticated, uses owner-scoped reservation reads, requires the invoice/order/customer/payment scopes and an active US location, persists stable per-stage idempotency keys, creates customer → order → invoice → publish, and uses `SHARE_MANUALLY` so Square does not send customer communications. The exact payment URL is presented in Copiloto for owner review/copy or an explicitly approved CRM outbox message.
- Published invoice payment reconciliation verifies invoice ID, completed order, single tender, Payment ID, order association, amount, USD currency, configured location, and either CARD or captured CASH_APP wallet before calling the service-only settlement RPC. The RPC atomically marks the reservation paid and appends a provider-verified payment event. Cash App Pay here is Square-hosted Invoice API only; it is not claimed as a Square Terminal API tender.
- Square Invoice API officially defines `PARTIALLY_REFUNDED` and `REFUNDED` invoice states. The payment-history UI now displays the exact invoice refund state; for partial refunds it explicitly says the exact refund amount is not yet verified. No refund amount is inferred from the original invoice total. The server does not yet fetch `Payment.refunded_money` or persist individual Refund API rows; this remains open work. The refund webhook endpoint verifies signature but intentionally has no persistence side effects.
- Square reference checked: `InvoiceStatus`, Invoices API Cash App Pay, and Pay or Refund Invoices documentation (see linked official references in the handoff/report).

### Venmo commercial route decision
- Braintree's Venmo integration explicitly excludes selling services in person and collecting payment in the Venmo app after service; do not implement that Braintree path for transportation jobs.
- Venmo's own Business Profile product separately advertises direct business payments, in-app QR codes, price-specific QR codes, and Tap to Pay for in-person sellers. This is a valid merchant-operated route to investigate, distinct from Braintree. The reviewed public documentation does not provide a Copiloto merchant API/webhook/reconciliation contract. Therefore the app continues to label Venmo as a manual business-profile tender; it must not claim provider verification or automatic reconciliation. A later integration requires an officially supported Venmo/POS partner API or explicit provider confirmation and merchant enrollment.

### Phone dispatch bridge audit
- `/api/crm/send/dispatch` is implemented as a disabled-by-default, CRM-only HMAC endpoint. It pins one configured owner and device, validates a five-minute timestamp window and exact raw-body HMAC, and delegates atomic owner-scoped claims/results to service-role-only RPCs.
- Claims include only owner-approved SMS rows with a saved recipient and approved text. Stable request IDs return the same claimed batch on retry; one-time claim tokens and device IDs protect result callbacks; identical result callbacks are idempotent; conflicting/stale callbacks fail. There is no `delivered` outcome. `sent` means Android/Muse accepted the local send operation, not carrier delivery.
- The Android/Muse continuous watcher and durable local send ledger/retry callback are still NOT BUILT/CONNECTED. A lost result callback must not cause a second SMS; the phone-side ledger is a required counterpart before enabling the route. Production config remains disabled and no messages were sent.

### Browser test gate
- Browser test plan: `docs/copiloto-v7-master/crm5-square-invoice-dispatch-browser-test-plan-2026-12-01.md`.
- The plan is prepared but NOT EXECUTED. GitHub reports both Vercel checks on `306ba869970204202c54525ea0f9d020b38d02ea` as `failure: Deployment rate limited — retry in 24 hours` (`claris` and `copiloto-v7-review`). This is an external build-capacity gate; do not treat an older Preview as evidence for this branch/head.
- When capacity returns: deploy a Preview for the exact PR HEAD only, use synthetic records and approved Sandbox credentials, then execute invoice creation/retry/reconciliation/refund states and disabled/synthetic phone-dispatch tests on desktop, iPhone Safari and Samsung Chromium. No live charge or customer message.

### Safety gates unchanged
- PR #95 remains OPEN / DRAFT / UNMERGED, base `main`.
- No production DDL, secrets, Square OAuth, merchant onboarding, real payment/refund, real SMS, merge or Production deployment occurred.
- Miguel's `crm_payment_events` approval from 2026-11-30 22:01 EST remains valid and is not pending.


## CRM 5 — correction loop and exact-HEAD verification (2026-12-01 04:28 UTC)

### Corrections completed in Draft
- Corrected the Venmo source-contract test to assert the implementation's immutable reservation snapshot check (samePayPalVenmoReservationSnapshot) rather than an obsolete direct amount-calculation expression. The previous failure was a test expectation mismatch, not a runtime failure.
- Hardened Venmo settlement for a race where a different tender completes the reservation while the PayPal capture is in flight. The settlement RPC now preserves the existing paid reservation/tender and appends a separate provider_verified Venmo capture event marked reservation_payment_conflict=true and requires_operator_review=true. It does not overwrite the original tender or discard evidence of captured funds. Added a disposable PostgreSQL regression case for this race.
- Square invoice creation now rejects both Canceled and Cancelled reservation status spellings (case/whitespace normalized). Added a source-contract regression assertion.
- Corrected the Samsung/Muse dispatch contract example to include mandatory requestId, and documented that the same ID must be reused for retries of the same logical claim batch.

### CI checkpoints
- ce97bdea964ffb33cf2c915885ae455758723e1c — GitHub Actions run 46575851218 passed 3/3: Synthetic push endpoint tests, Square security primitives/additive migration + disposable PostgreSQL integration, and Next.js source build.
- 47244c7c5b61c2c0c23001d6fcee4c524e550b70 — latest code HEAD after the canceled-reservation guard and regression test; run 46575978850 was in progress at the time of this note. Do not call this HEAD green until the run completes.
- Current PR head may move again for documentation; always fetch PR #95's current head and confirm CI for that exact SHA before any completion claim.

### Square invoice / phone dispatch audit boundary
- Invoice creation path is AAL2 owner-authenticated, uses stable per-stage idempotency keys, and SHARE_MANUALLY; Square does not send customer communications. Status reconciliation requires exact invoice/order/payment/tender association, completed state, USD, amount and location before the server-only settlement RPC.
- Partial/full refund status is visible, but exact refund amount and individual refund records are not yet reconciled. Do not infer an amount from the original invoice. Webhook route is signature-verified and stateless; refund webhook ingestion is not implemented.
- Dispatch API remains disabled by default. Signed claim/result endpoints and SQL idempotency are in Draft. The continuous Amani/Muse watcher and Android durable send ledger/callback retry remain NOT BUILT/CONNECTED; do not claim automatic SMS dispatch is complete.
- Browser test plan remains PREPARED / NOT EXECUTED pending a fresh Vercel Preview for the exact PR head. No Sandbox OAuth, real charge, customer SMS, production secret/DDL, merge or production deploy occurred.

### ÚLTIMO PASO
- Keep PR #95 OPEN / DRAFT / UNMERGED on v0/port-pr94-isolated; retain its existing base decision. Wait for run 46575978850 and any run for the later exact PR HEAD. Fix every failure and rerun until green.
- Then record the exact PR SHA and 3/3 CI evidence in Issue #87 and this file; prepare the browser checks for when Vercel Preview capacity returns. Do not cross any production, OAuth, live-payment, customer-message, merge or deployment gate.


## CRM 5 — refund reconciliation correction and current CI state (2026-12-01 04:31 UTC)

This section supersedes the earlier statements in this file and the first browser-plan draft that said exact Square refund reconciliation was not yet implemented.

- The current invoice status route now reads Payment.refund_ids and Payment.refunded_money, retrieves each individual Square refund via GET /v2/refunds/{refund_id}, and verifies refund ID, payment ID, configured location, completed status, USD currency, positive integer cents and exact aggregate reconciliation.
- It appends one idempotent payment_refunded / square_api audit event per completed refund with exact cents and provider identifiers. If provider details are missing or the sum differs from the aggregate, the route returns pending and does not invent an amount.
- Updated source-contract tests to the current shared REFUND_STATUSES constant and exact refund retrieval behavior. Updated the browser test plan and How It Works documentation. The Square webhook remains stateless; refund reconciliation is owner-authenticated polling, not webhook ingestion.
- The previous failure at run 46576024754 was an outdated static test expecting an inlined refund-status array after the implementation had been refactored to REFUND_STATUSES. The assertion has been corrected.
- Code checkpoint bdb851ac192af7aea3ed4872bffb7f6e26cdaf43 passed GitHub Actions run 46576163337, 3/3 jobs: synthetic push endpoint tests, Square security primitives + disposable PostgreSQL integration, and Next.js source build.
- Current PR HEAD at this documentation update: 68eb7038765661aada38f3b5e2ff77a37d18d927. Its exact-HEAD CI run must complete before declaring the current PR head green.

### ÚLTIMO PASO
- Verify the GitHub Actions run for exact PR HEAD 68eb7038765661aada38f3b5e2ff77a37d18d927; if it fails, inspect logs, fix and rerun until green.
- Add the exact-HEAD CI result and this audit to Issue #87. Keep PR #95 Draft/unmerged and all production/OAuth/real payment/customer messaging/deployment gates closed.
- Browser tests remain PREPARED / NOT EXECUTED until a fresh Vercel Preview exists for the exact PR SHA. Amani/Muse watcher and durable Android send ledger remain external unbuilt work.


## CRM 5 — latest exact-HEAD closeout (2026-12-01 04:34 UTC)

This is the current continuation point and supersedes the earlier ÚLTIMO PASO sections above.

### Additional fixes completed
- Venmo order idempotency now reuses an existing PayPal order only when both amount and immutable reservation snapshot still match. If the same idempotency key is retried after reservation details changed, the API returns 409; the UI clears the stale key and explains that the trip/payment sheet must be refreshed before a new order is started.
- Venmo capture recovery: when the provider order is APPROVED, the server performs the capture with a stable PayPal-Request-Id and then re-reads the order; after an ambiguous capture response it re-reads provider state before deciding whether capture failed.
- Square invoice lifecycle trigger no longer creates a payment_refunded event merely because a local invoice status changes to PARTIALLY_REFUNDED or REFUNDED. Only the authenticated provider reconciliation path may append individual verified refund events.
- Added disposable PostgreSQL coverage proving local status changes alone create no refund events, exact provider refund events reconcile to the original payment, and Venmo snapshot/duplicate-payment races are recorded safely.
- The UI distinguishes provider-confirmed refund status from refund details still reconciling; it tells the operator to check again rather than implying the exact refunds have already been saved.
- Browser test plan now reflects the exact refund ID/aggregate verification and the Venmo Sandbox prerequisite boundary.

### Exact CI evidence
- Current PR #95 HEAD: ba0fadce44068301167271ea18a109da45882ee4.
- GitHub Actions run 46576665089 passed all 3/3 jobs on that exact HEAD:
  1. Next.js source build (no production credentials) — PASS
  2. Square security primitives and additive migration / disposable PostgreSQL integration — PASS
  3. Synthetic push endpoint tests — PASS
- PR #95 is still OPEN / DRAFT / UNMERGED, base main, head v0/port-pr94-isolated.

### Remaining boundaries
- No live CRM migration, production secrets, Square OAuth, merchant setup, real payment/refund, customer SMS, merge or production deployment occurred.
- Vercel Preview/browser E2E remains PREPARED / NOT EXECUTED until Vercel provides a fresh Preview matching the exact PR HEAD. Do not use an older Preview as evidence.
- The Square webhook still verifies signatures and intentionally remains stateless; refunds are reconciled by owner-authenticated polling.
- The phone dispatch API remains disabled by default. Amani/Muse continuous watcher, durable Android send ledger and callback retry are NOT BUILT/CONNECTED. Do not claim automatic dispatch is complete.

### ÚLTIMO PASO
- Current code + disposable CI closeout is green on exact HEAD ba0fadce44068301167271ea18a109da45882ee4 (run 46576665089, 3/3).
- Next technical step is to obtain a fresh Vercel Preview for that exact SHA and execute the prepared Square invoice/refund + disabled/synthetic phone-dispatch browser plan. If Vercel remains rate-limited, keep the browser block explicitly blocked and continue only non-production review.
- Keep PR #95 Draft/unmerged; no production schema, secrets, OAuth, live transactions, customer messages or deployment without Miguel's separate step-specific authorization.

## CRM 5 — final technical checkpoint for this continuation (2026-12-01 04:34 UTC)

### Exact code checkpoint
- PR #95 remains OPEN / DRAFT / UNMERGED, branch v0/port-pr94-isolated, base main.
- Code checkpoint ba0fadce44068301167271ea18a109da45882ee4 passed GitHub Actions run 46576665089, 3/3 jobs on the exact SHA: Next.js source build, synthetic push endpoint tests, and Square security/additive migration + disposable PostgreSQL integration.
- The How It Works documentation update then created HEAD 26fcddad952d93ddfe23cf83db1e8ae845a0c61f. CI for this later documentation HEAD must be checked before any exact-current-HEAD green claim.

### Venmo Sandbox — current Draft implementation
- Official PayPal JavaScript SDK v6 one-time Venmo flow is implemented separately from Venmo Business Profile QR/manual tender and separately from Braintree Venmo.
- Official prerequisites verified from PayPal docs: PayPal business account, US-based merchant and consumer, USD; button shown only when SDK eligibility returns true.
- Owner/AAL2 order creation stores idempotency and immutable reservation/amount snapshot. Reusing the same key after a reservation snapshot/amount change is rejected.
- Server capture re-reads the owner's reservation, validates current amount and snapshot, retrieves/validates PayPal order and capture, requires Venmo payment source, exact reservation IDs, exactly one final COMPLETED capture, USD and exact cents. The service-role-only settlement RPC verifies the initiated order record and idempotency. If a concurrent change happens after provider capture, captured funds are not orphaned or allowed to overwrite a different tender; a separate provider-verified conflict event flags owner review.
- Only PayPal Sandbox host is used. No live PayPal credentials, merchant enrollment, live charge, or Production configuration changed.

### Square exact refund reconciliation — current Draft implementation
- Authenticated owner polling reads Payment.refund_ids and Payment.refunded_money, fetches each individual refund through GET /v2/refunds/{refund_id}, verifies refund/payment/location/status/USD/positive cents, and checks the completed-refund sum against the provider aggregate and invoice refund state.
- Each completed refund is appended as an idempotent crm_payment_events row with its individual amount and provider identifiers. If Square refund objects are delayed or inconsistent, provider invoice status is retained and detail reconciliation returns pending; no amount is inferred.
- The Square settlement RPC accepts first reconciliation when the invoice has already become PARTIALLY_REFUNDED or REFUNDED, preserving refund state while recording the original provider-verified payment. The trip remains paid/completed; refund events do not reverse the trip or rewrite a saved receipt.
- Square webhook signature verification remains stateless; refund reconciliation is authenticated polling, not webhook ingestion.

### External Preview gate
- Vercel checks on ba0fadce44068301167271ea18a109da45882ee4 both report Deployment rate limited — retry in 24 hours (claris and copiloto-v7-review). No Preview for the exact current branch HEAD; browser E2E remains PREPARED / NOT EXECUTED.
- A fresh Preview must be generated for the exact PR head when capacity returns; do not use an older Preview as evidence.

### Safety boundary
- No production DDL, secrets, OAuth, merchant onboarding, live payments/refunds, real customer SMS, merge, or Production deployment.
- Miguel's approval of crm_payment_events (2026-11-30 22:01 EST) remains valid and was not re-requested.
- Android/Muse continuous watcher and durable phone-side send ledger/callback retry remain NOT BUILT/CONNECTED. No automatic SMS dispatch completion is claimed.

### ÚLTIMO PASO
- Re-check CI for exact PR HEAD 26fcddad952d93ddfe23cf83db1e8ae845a0c61f after the How It Works documentation update. If any job fails, inspect logs, fix and rerun until green.
- Update Issue #87 with exact-current-HEAD CI and the Vercel rate-limit evidence. Keep PR #95 Draft/unmerged.
- When Vercel capacity returns, run the prepared browser tests against a Preview for the exact PR SHA using synthetic data and Sandbox only. No live charge, real SMS, OAuth, production migration, merge or Production deployment without Miguel's explicit step-by-step approval.

### UI copy follow-up (2026-12-01 04:35 UTC)
- The latest entry-screen-only change translates the toll-detection toast from Spanish to English, keeping the CRM UI English-only. It changes only three user-visible strings; no payment, reservation or dispatch logic changed.
- The previous exact code checkpoint `e8f73fd53ff732edacc53c1f7ffc6b5153160dd3` passed CI 3/3. The current branch head after this copy adjustment needs a fresh CI run; this documentation update also ensures the CRM workflow reruns for the latest exact branch state.


## CRM 5 — latest UI language correction (2026-12-01 04:35 UTC)

- Latest code commit b7ec2fefa389cef78357742224ec0dc35f414dbc changes the toll-detection status text in EntryScreen from Spanish to English, matching the standing English-only CRM UI rule.
- The preceding full Draft checkpoint af0b34d616a36ac48e6115328fab3d06e331ae95 passed GitHub Actions run 46576784280, 3/3.
- The UI-only commit b7ec2fefa389cef78357742224ec0dc35f414dbc has not yet exposed its own Actions run/checks at the time of this note. Verify a run on the exact new HEAD before treating it as green.

### ÚLTIMO PASO
- Verify CI on the latest PR #95 HEAD after the English toll-status correction. If no run is created, make a harmless documentation-only update to trigger the same CI workflow, then verify the exact resulting PR SHA.
- Keep the PR Draft/unmerged. Browser E2E remains blocked until a fresh exact-SHA Vercel Preview exists; no production, OAuth, live payment, customer SMS or deployment action.


## Square settlement race correction — Draft (2026-12-01)
- Audit identified a gap after provider capture: Square Invoice and Square Terminal settlement could raise a conflict if another tender had already marked the reservation paid, rolling back or omitting the provider-confirmed second payment from the immutable ledger.
- Proposed additive migration: `20261201200000_crm_square_settlement_conflict_audit.sql`. It preserves the original reservation tender and records the competing Square capture as `provider_verified / square_api`, with immutable provider reference, amount (where attributable), original tender snapshot, `reservation_payment_conflict=true`, and `requires_operator_review=true`. The Square invoice/checkout provider state is retained as paid/completed.
- Added disposable PostgreSQL regressions for Square Invoice and Terminal competing-tender captures, plus source-contract assertions. Workflow now applies the new proposal after the payment-event migration in its disposable database and twice for idempotency.
- This is Draft only. The migration is not applied to CRM Supabase. Exact-head CI must pass before this block is called verified. No live provider transaction, Production DDL, secrets, OAuth, merge or deploy occurred.


## Square competing-settlement race — implementation checkpoint (2026-12-01)

### Finding
The Venmo PayPal settlement RPC already preserved a provider-confirmed capture that arrived after another tender had paid the trip. Square Invoice and Square Terminal did not have the equivalent behavior: a different tender already recorded on the reservation could cause the provider settlement RPC to raise and roll back, losing the second provider capture from the immutable CRM ledger.

### Draft correction
- Added additive migration `20261201200000_crm_square_settlement_conflict_audit.sql`.
- Square Invoice settlement now preserves the original reservation payment, records the competing Square capture as `payment_verified / provider_verified / square_api` with immutable invoice/payment references and `reservation_payment_conflict=true`, `requires_operator_review=true`, and retains the provider invoice as PAID (or its already-refunded provider state).
- Square Terminal settlement now completes and records the provider checkout even when one or more trips have already been paid by a different tender. It leaves those trip payment fields untouched and appends a separate provider-verified conflict event for each competing capture. For group checkouts, no unsupported per-trip allocation is invented.
- The migration keeps both RPCs service-role-only and uses per-provider/per-reservation idempotency keys.

### Regression coverage added
- Payment-event PostgreSQL integration: a synthetic manual Cash payment wins after a Square invoice is published; the Square capture must be retained in the invoice and immutable conflict event without overwriting the original Cash tender. Retry must not duplicate evidence.
- Square PostgreSQL integration: a Terminal checkout is created, a competing Square Invoice settlement wins the reservation, then Terminal reconciliation records the second capture as a conflict. The test does not disable or bypass the financial guard. Retry must not duplicate evidence.
- Static source-contract test covers both conflict idempotency keys and flags.
- GitHub Actions disposable PostgreSQL migration sequence includes the new additive migration after `20261201180000_crm_payment_events.sql` and applies the full sequence twice.
- How It Works section 32 and the browser test plan describe the conflict behavior and operator-review requirement.

### Exact-head verification boundary
- Code checkpoint before the latest regression-fixture adjustment: `318cf8259bd8bf3d6f3da34aee3f266c5a14e286`; subsequent test-only adjustment: `b8a38cac97320e801eca4c7a7d09564e3a09f68f`.
- GitHub Actions returned no workflow run for the latest exact code HEAD `b8a38cac97320e801eca4c7a7d09564e3a09f68f`. Therefore the new migration and regression tests are IMPLEMENTED but NOT CI-VERIFIED. Do not treat earlier green runs as certification of this code.
- Vercel checks on that SHA are rate-limited (HTTP 402 `api-deployments-free-per-day`) for both `claris` and `copiloto-v7-review`; no exact-head Preview/browser E2E is available.

### Safety and next step
- PR #95 remains OPEN / DRAFT / UNMERGED, branch `v0/port-pr94-isolated`, base `main`.
- No CRM Production migration, secrets, Square/PayPal OAuth, merchant account changes, live payment/refund, customer SMS, merge or Production deployment occurred.
- Next: obtain a GitHub Actions run on the exact current PR HEAD, inspect all three jobs and disposable PostgreSQL output, fix failures until green, then record the exact SHA/run in Issue #87. Only after that can this block be called CI-verified. Browser E2E remains gated on a fresh exact-head Vercel Preview.
- The manual CRM backup/restore evidence approval, Square Sandbox OAuth, and Amani/Muse continuous watcher remain separate outstanding gates; none blocks further Draft code review.


### Payment conflict history UI and latest exact branch state (2026-12-01)
- Extended the PaymentAuditPanel event snapshot types for conflict flags, original tender, refund IDs/status and reservation-snapshot verification fields so the UI contract matches the immutable event payload.
- Conflict warning now names the actual provider (PayPal Venmo, Square Terminal or Square Invoice) rather than incorrectly labeling every conflict as PayPal Venmo. Updated the source-contract test accordingly.
- Terminal race PostgreSQL fixture uses a competing Square Invoice settlement after the Terminal checkout is created; it does not disable the reservation financial guard. The invoice-race fixture uses the audited manual-payment RPC.
- Current PR #95 HEAD: `c5f377a83f0d440946edbfd5a23e6f87a790f4ab`; OPEN / DRAFT / UNMERGED; base `main`.
- No GitHub Actions workflow run was returned for exact current HEAD. The last previously known run `46576794015` now shows 3/3 successful jobs for the earlier `e8f73fd53ff732edacc53c1f7ffc6b5153160dd3` checkpoint; that does NOT certify current code.
- Vercel statuses for current HEAD remain rate-limited (HTTP 402) on both projects. Exact-head Preview/browser E2E remains NOT AVAILABLE.

## CRM 5 — provider settlement conflict guard addendum (2026-12-01 04:46 UTC)

- New Draft migration 20261201200000_crm_square_settlement_conflict_audit.sql extends Square invoice and Terminal settlement to retain a provider-confirmed capture as an immutable conflict event when another tender already paid the trip. The existing reservation payment is not overwritten.
- The checkout owner trigger now permits only service-role updates to an existing checkout without retargeting owner/reservation IDs; service-role inserts and retargets are rejected. Authenticated owner updates continue to verify ownership and unpaid reservations. Re-entering an active checkout state also rechecks unpaid reservations.
- The reservation payment guard still blocks manual owner-confirmed payment while a Square checkout is active. Only service-role settlements explicitly tagged square_api or paypal_api may finish a provider-confirmed in-flight race; the corresponding settlement RPCs are owner-scoped and verify provider evidence before updating.
- Synthetic integration coverage models a Square Invoice payment winning while a Terminal checkout is in flight, then verifies Terminal capture conflict evidence and preservation of the first tender. A separate synthetic test covers the same protection for Venmo vs a manual tender. No production triggers or schema were changed.
- Latest previous green code checkpoint was ba0fadce44068301167271ea18a109da45882ee4 (CI 3/3). Subsequent settlement-conflict migration and test hardening exposed disposable-CI fixture issues; the latest failure on 782c2a5ef0127ac4e13de6114627975fb3ec5801 was the test's simulated JWT role not matching the database role when asserting the manual-payment RPC is service-role-only. That direct-call test was replaced with explicit has_function_privilege checks in HEAD 2664f480a7cb10f49fa549f3876ace07dfcb4660. No CI run is attached to that exact HEAD yet; trigger a fresh exact-head run and fix any remaining failure before calling it green.


## CRM 5 — Terminal/invoice settlement race guard and test corrections (2026-12-01 04:48 UTC)

- Added Draft migration 20261201200000_crm_square_settlement_conflict_audit.sql. The Square checkout owner guard now allows service_role to update an existing checkout without changing owner/reservation IDs, but rejects service-role checkout inserts and retargeting. It still checks that reservations are unpaid when a checkout is created or reactivated. Authenticated owners cannot close an active checkout by directly changing its status.
- The reservation payment guard continues blocking manual owner-confirmed payments while a Terminal checkout is active, but permits only server-role provider settlements tagged square_api or paypal_api. This lets a verified Square invoice win an in-flight race; a later Terminal capture is retained as a separate provider_verified conflict event without replacing the first tender.
- Terminal settlement now uses the same server-only settlement boundary and retains a provider-confirmed Terminal capture when a competing provider tender already paid the reservation.
- Test fixtures were corrected to create Terminal checkouts as the authenticated owner before switching to service_role. The competing Square Invoice test uses the server provider settlement RPC; the Terminal conflict test exercises the resulting conflict path. The separate payment-events integration fixture was corrected to begin unpaid before invoking the manual-payment RPC.
- The previous failures were test setup issues: one test attempted to create a checkout after pre-marking its reservation paid; another called the manual-payment RPC on a fixture already marked paid. Both fixtures have been corrected. Earlier failures caused by invalid SQL dollar-quote delimiters and duplicate guard definitions were also removed.
- Latest PR HEAD at this note: 12abb794d01e1e05a0040eb48a17950c189d8796. A new exact-HEAD run was not yet visible after this test-fixture correction; verify before calling green.

### ÚLTIMO PASO
- Verify CI for the current PR HEAD (12abb794d01e1e05a0040eb48a17950c189d8796) and the latest continuity documentation commit. Inspect PostgreSQL integration logs first if the Square settlement race test fails; correct the fixture or guard and rerun until green.
- Keep PR #95 OPEN / DRAFT / UNMERGED. No production DDL, secrets, OAuth, real charges/refunds, customer messages, merge or production deployment.

### Disposable integration fixture correction (2026-12-01 04:47 UTC)
- The Square-invoice-vs-manual-tender race fixture now starts with an unpaid reservation; the manual-payment RPC establishes the first tender before the provider-confirmed Square invoice capture is reconciled. This matches the intended sequence and avoids attempting a second manual payment against an already-paid fixture.
- The manual-payment RPC privilege assertion uses has_function_privilege for service_role versus authenticated/anon, rather than changing JWT claims inside a service-role database session.
- Current test-fix HEAD: 12abb794d01e1e05a0040eb48a17950c189d8796. The preceding CI failure at 48e1439bdc875c625df45c225feb51addfc533b0 was this synthetic fixture's already-paid initial state; the new exact-head run still needs to be observed.


## CRM 5 — final PostgreSQL fixture correction (2026-12-01 04:49 UTC)

- Corrected the remaining terminal lifecycle fixture: the initial synthetic Terminal checkout is now created with the authenticated owner's role, then the test switches to service_role only for server-side settlement. This matches the database boundary: service_role may update an existing checkout through the settlement RPC but may not create one.
- Latest test correction commit: a4c3836c5a9deff45c2d62932495e099e85d2a42.
- Exact-HEAD CI for this correction must be checked; the immediately preceding run on c1e008c095fbb584e39fc89ca8960ab23a700a1d failed because that fixture still attempted the initial checkout insert under service_role.

### ÚLTIMO PASO
- Verify the next GitHub Actions run for the current PR head after a4c3836c5a9deff45c2d62932495e099e85d2a42. Fix any remaining integration error and rerun all three jobs until green on the exact HEAD.
- Keep PR #95 Draft and all external/production authorization gates closed.

### Terminal lifecycle fixture role correction (2026-12-01 04:49 UTC)
- The disposable integration fixture now creates Terminal checkouts under the authenticated owner context, then performs server-side failure/completion updates under service_role. The provider-conflict scenario creates the checkout first, then simulates the competing payment only in the disposable test database.
- The prior CI failure on 48e1439bdc875c625df45c225feb51addfc533b0 was the fixture attempting to insert a Terminal checkout while its database role was still service_role; production behavior remains service-role inserts rejected and owner inserts owner-scoped.
- Current test/doc HEAD: d6010102e8557a4c9d43071e1fb4a8fcbcc05a0a plus this continuity note. A fresh exact-head CI run is required before marking the settlement-conflict block complete.

## CRM 5 — verified settlement-conflict checkpoint (2026-12-01 04:52 UTC)

- PR #95 HEAD 4864494c04d5070f9eb6795fb0c0845885d60799 passed GitHub Actions run 46578731802, 3/3 on the exact SHA: synthetic push endpoint tests, Next.js source build, and Square security/additive migration plus disposable PostgreSQL integration.
- The new 20261201200000_crm_square_settlement_conflict_audit.sql migration preserves a competing provider capture as a distinct immutable payment event while keeping the first tender on the reservation. The reservation payment guard permits only server-side provider-verified square_api/paypal_api settlement to finish an in-flight race; manual owner-attested payment remains blocked while a Square checkout is active.
- The checkout trigger still requires an authenticated owner and unpaid reservation for checkout creation/retargeting and authenticated updates. Service-role may update only an existing checkout without changing owner/reservation IDs; it cannot insert or retarget.
- Synthetic PostgreSQL tests now cover invoice-vs-Terminal race, Venmo-vs-manual race, preservation of the first tender, and audit of the additional provider capture. The test harness uses authenticated role for owner checkout creation and service_role for server settlement; test-only trigger disable is confined to disposable CI to simulate an external manual tender that bypasses the app.
- Both Vercel checks on this exact code HEAD remain rate-limited: Deployment rate limited — retry in 24 hours (claris, copiloto-v7-review). No exact-head Preview or browser E2E exists.
- PR #95 remains OPEN / DRAFT / UNMERGED, base main. No production DDL, secrets, OAuth, merchant onboarding, live payments/refunds, real SMS, merge or Production deployment occurred.


## Square Terminal itemized order and receipt printing — Draft continuation (2026-12-01)

### Implementation added
- `lib/crm/square.ts` now creates a Square Order before a Terminal checkout using a deterministic SHA-256-derived 40-character idempotency key. A retry reuses the same Square Order instead of creating another one.
- The order ID is persisted to `crm_square_checkouts.square_order_id` before Terminal checkout creation. Existing orders are re-read and must still be `OPEN`, belong to the connected Square location, and match the exact base amount and currency. Any mismatch fails closed.
- Terminal checkout now includes the verified `order_id` and `show_itemized_cart=true`. Base transportation charges and tip remain separate, so the tip is not double-counted. The Square Terminal can display/print the itemized provider receipt on its built-in printer.
- Added `20261201210000_crm_square_terminal_order_receipts.sql` to add `square_order_id` and a unique partial index. The CRM CI workflow applies it twice in its disposable PostgreSQL sequence.
- Payment Audit now has a `REPRINT SQUARE RECEIPT ON CAR TERMINAL` action for a paid Square Terminal trip. It calls the owner/AAL2-protected receipt API and polls the Square Terminal action until a final state is returned.
- Corrected stale Pay Sheet comments that previously described Square as a simulated app handoff. The live Draft code path is a real server-side Terminal API checkout gated by OAuth, AAL2, device pairing and the live-payment flag.
- Updated How This Works section 32 with the order/itemization, receipt/reprint and hardware print-setting boundaries.

### Receipt behavior — keep the two documents distinct
- **Square provider receipt:** printed by the Square Terminal built-in printer. The itemized order is linked to the Terminal checkout. Automatic print is controlled on the physical Terminal under Hardware → Printer → Receipts → Print Receipts → Automatically. A reprint can be requested from Payment Audit.
- **Copiloto Trip Receipt:** the detailed passenger/route/fare/tolls/tip document uses the phone browser's 80 mm print view. This is separate from Square's provider receipt; the Terminal's built-in printer is not a generic browser printer.
- The hardware print setting, successful physical card payment, initial paper print, reprint, and iPhone/Samsung browser print still require real-device acceptance testing.

### Verification boundary
- Code implementation and static/PostgreSQL test changes are Draft only. The exact current PR HEAD after this continuation must pass all 3 GitHub Actions jobs; earlier green runs do not certify these commits.
- The new migration is not applied to the CRM Production database. No Square OAuth, live merchant secret, real charge/refund, physical pairing, Production migration, merge or deployment was performed.
- Vercel Preview rate limiting remains an external gate. Browser E2E must use a fresh Preview for the exact PR SHA and synthetic CRM data.



## CRM 6 — payment settlement matrix (2026-12-01)

### Shared close contract
Every successful tender ends with provider or owner confirmation, exact-cent USD amount, owner-scoped `paid=true` / `Completed`, immutable `crm_payment_events`, and the shared Copiloto passenger receipt (black-and-white thermal print or approved SMS outbox draft). Instructions, queued texts, pending checkouts and unverified bank-app screenshots never mark a trip PAID.

### Closure by method
- **Cash received by Miguel:** Square Payments API `source_id=CASH`, linked to an itemized Square Order. Require a COMPLETED Payment with `source_type=CASH`, exact base/tip/total, location, buyer-supplied cash and change. Service-only `crm_square_cash_settle` saves `payment_method=Efectivo` (English UI label **Cash**), `pay_via=Square Cash`, Square Payment ID, actual cash received/change and provider-verified `square_cash` event. The Square record is CASH, never card. Square Terminal API itself does not accept cash; this uses Square Payments API. Copiloto's shared receipt remains printable; paired Terminal reprint requires hardware verification.
- **Square Terminal card:** itemized Order → Terminal checkout → retrieve the single Payment → verify COMPLETED/card source, location, order and exact base + tip → `crm_square_complete_checkout` → `square_terminal` audit event. Square provider receipt is printed by paired Terminal; Copiloto trip receipt is separate.
- **Square card link:** Square-hosted Invoice, manually shared through reviewed/queued outbox text; reconcile Invoice, completed Order tender and Payment, then settle verified CARD as `Square`.
- **Zelle:** Miguel checks receiving bank and confirms funds; AAL2 manual confirmation settles as `Zelle` with `manual_verified / operator_attestation`. A sent instruction is not proof.
- **Venmo:** PayPal Venmo provider capture settles as `provider_verified / paypal_api`; external Venmo transfers require Miguel's AAL2 manual attestation and are not represented as PayPal captures.
- **Cash App Pay:** Square Invoice; link shared only after exact-text review and outbox queue acceptance. Invoice/Order/Payment wallet brand and capture state must reconcile before `Cash App` is PAID. Cash App P2P remains operator-attested, not Cash App Pay.

### Shared receipt and safety
All tenders use the same passenger receipt body. Print uses Copiloto's receipt-only thermal layout; text uses the approved CRM outbox and does not claim delivery. Square's provider receipt is separate. Provider captures racing with another tender preserve the original trip payment and append a conflict audit event; they never silently overwrite it.

### Real-world acceptance still pending
Sandbox API and disposable PostgreSQL tests do not prove merchant OAuth, Production cash recording, physical Terminal receipt printing or actual customer transfer receipt. No CRM Production migration, Square OAuth/secret change, live payment, real message, merge or Production deploy is authorized by this implementation.


## CRM 6 — Square EXTERNAL tenders and unified Terminal receipt continuation (2026-12-01)

### Draft implementation added after the prior checkpoint

- Added `POST /api/crm/square/external`, protected by the owner's AAL2 session, connected Square account, required Payments/Orders scopes, and the existing live-payment feature gate.
- The operator enters the exact amount actually received. The endpoint refuses underpayment, overpayment or a value that differs from the stored trip total; it does not mark a partial or overpayment PAID.
- Zelle is recorded in Square Payments API with `source_id=EXTERNAL` and `external_details.type=BANK_TRANSFER`, source `Zelle`.
- Manual Venmo P2P and Cash App P2P are recorded with `source_id=EXTERNAL`, `external_details.type=SOCIAL`, and the real provider name in `external_details.source`.
- External records are Square bookkeeping entries only; they do not deposit or move the external funds into the Square balance.
- Added `20261201230000_crm_square_external_settlement.sql` and service-role-only `crm_square_external_settle`. It records the actual method, Square Payment/Order IDs, exact base/tip/total, owner attestation of the external funds, Square API verification of the Square bookkeeping record (not the underlying transfer), idempotency and immutable audit evidence. If another tender already paid the reservation, the original tender is preserved and the later provider capture is appended as a conflict requiring operator review.
- Updated Pay Sheet: external tenders require the exact amount received and a cloud-confirmed trip write before creating the Square EXTERNAL Payment. The operator's AAL2 confirmation is the evidence that the external funds were received; Square's matching COMPLETED Payment confirms only that Square recorded the EXTERNAL bookkeeping entry. The trip is not marked paid until both checks and the settlement/audit RPC succeed.
- Updated Terminal receipt reprint verification to accept Square Terminal card, Square Invoice card, Square Invoice Cash App Pay, Square CASH and Square EXTERNAL Payment IDs. Every reprint re-fetches the Square Payment and verifies its actual source/tender before requesting the paired terminal action.
- Updated Payment Audit reprint visibility and Copilot → How This Works. The native Square receipt is not guaranteed to display the external provider name; the Copiloto passenger receipt remains the authoritative method-labelled receipt.
- CI workflow migration order includes the new migration, applied twice in the disposable PostgreSQL sequence. Added source-contract coverage and SQL integration coverage for Zelle external settlement, idempotent retry, invalid type/source mapping, service-role privileges, and a competing-tender conflict.

### Exact verification boundary

- Latest code HEAD before this continuity correction: `fc0d1599f8c0d84da90c016a1e67e47b098ce04c`.
- Exact-HEAD GitHub Actions workflow run: **NOT YET VERIFIED**. The commit-specific workflow lookup returned no run for the current HEAD. Earlier green runs do not certify this new route, migration, tests or UI.
- Vercel checks remain rate-limited (HTTP 402 `api-deployments-free-per-day`); no exact-HEAD Preview/browser E2E is claimed.
- No CRM Production DDL, Square OAuth reauthorization, secret change, live payment, real customer message, physical printer test, merge or Production deployment was performed.
- PayPal Venmo Checkout remains a separate Sandbox-only path. It is not yet mirrored to a Square EXTERNAL receipt-payment ID and must not be represented as if the Terminal can print that PayPal capture. The manual Venmo P2P route uses Square EXTERNAL.

### Messaging workstream — initial source inspection only

This is a preliminary finding, not the completed messaging audit requested by Miguel:

- The current outbound flow has owner-approved, durable CRM outbox records and a signed phone-dispatch claim/result API. The outbox queue acknowledgement does not send a message.
- The phone-dispatch `sent` outcome means the paired phone accepted the send operation; the API deliberately does not call it carrier-delivered. There is no confirmed carrier delivery callback/state in the inspected contract.
- No automatic inbound SMS webhook or official WhatsApp Business inbound/outbound provider integration was found in the inspected source. The manual “Log message” path is not automatic ingestion.
- Next workstream after payment closeout: inventory every inbound/outbound UI and API path; implement provider-authenticated SMS and WhatsApp Business webhooks, idempotent inbound persistence, media handling, opt-out/consent, approved outbound dispatch, provider delivery/read callbacks, retry/dead-letter behavior, and end-to-end synthetic tests. Real number registration, provider credentials, phone pairing and live carrier/WhatsApp acceptance remain external gates.

### ÚLTIMO PASO

- First obtain a green exact-HEAD GitHub Actions run for the latest PR #95 code and documentation HEAD. The last code checkpoint before this note is `fc0d1599f8c0d84da90c016a1e67e47b098ce04c`. Fix every failure and rerun until all three jobs pass on the resulting exact HEAD.
- Then run the authorized Square Sandbox integration path and, with Miguel, test the paired Production Terminal/thermal printer only after the separate authorization and backup/migration gates are satisfied.
- Do not close the payment chapter while the exact-head CI, provider-specific Venmo receipt boundary, Square OAuth and physical receipt acceptance remain unresolved. Keep PR #95 OPEN / DRAFT / UNMERGED.


### Final payment hardening and messaging identity constraints (2026-12-01)

- Retired the legacy `/api/crm/payment-events/manual` settlement bypass for new Zelle, Venmo and Cash App P2P payments. It now requires AAL2 and returns `square_external_record_required`; the Pay Sheet uses only the Square EXTERNAL endpoint for these new transfers. Historical correction remains a separate audited action.
- External transfer audit semantics are intentionally `manual_verified / operator_attestation`: Miguel confirms that the funds arrived in the receiving account. Square's COMPLETED EXTERNAL Payment verifies only the Square bookkeeping record; it does not verify the underlying bank/P2P transfer.
- Latest code HEAD before this continuity update: `9961b4772b5b8b8660243b06c6059723ffbf702e`. Exact-head Actions remains unverified; the connector's PR-run lookup returned no run for this SHA. Vercel Preview remains rate-limited.
- Preserve the two existing WhatsApp identities as separate records: Island City Transit WhatsApp Business for Transport, and Brakha Group Tax Services personal WhatsApp for Tax. Do not rename, replace, migrate, merge, or alter either number/account/integration without Miguel's explicit approval. Keep Transport and Tax communications separated, and require human approval before any outbound customer message.


## Night continuation — payment CI closure and provider-authenticated inbound messaging (2026-12-01)

### Payment implementation verification

- The payment implementation and disposable database test suite passed exact code HEAD `36b041b535b29cbb11114dd0995c782f8857b8b7` in GitHub Actions run `46587078907`: **3/3 jobs SUCCESS**.
- The run covered the Square security/source-contract tests, synthetic PostgreSQL migrations applied twice, owner/RLS and settlement/idempotency/conflict integration checks, synthetic push endpoints and a Next.js source build without Production credentials.
- The payment code chapter is complete to the external authorization boundary. Remaining gates: approved manual CRM database backup/export and Production migration window; Miguel's Square merchant/Terminal acceptance authorization; actual paired Terminal printer test; PayPal Venmo remains Sandbox-only. No live payments, Production DDL, merge or deploy occurred.
- Official Square API contract was rechecked: EXTERNAL is bookkeeping for payments already processed outside Square (proceeds do not enter Square balance); Zelle uses BANK_TRANSFER, Venmo/Cash App P2P use SOCIAL; Square cash details report buyer-supplied amount and calculated change; Square Terminal RECEIPT uses a payment ID and supports print_only; Square Invoices supports Cash App Pay for eligible US sellers.

### Messaging — separate SMS phone bridge and WhatsApp Business provider (implementation in progress)

#### SMS / Samsung S26 Ultra + Muse/Amani

- The existing outbound SMS architecture is retained: the CRM writes approved messages to its durable outbox; the signed phone dispatcher claims only approved SMS rows using an atomic service-role RPC, one-time claim token, stable claim request ID and result callback. The phone's `sent` outcome means the phone accepted the local send operation, **not** carrier delivery.
- Added signed inbound action `action="inbound"` to `POST /api/crm/send/dispatch`. It uses the same timestamp + exact-raw-body HMAC-SHA256 signature and fixed owner/device binding; requires `CRM_PHONE_DISPATCH_PHONE_NUMBER` pinning; normalizes and verifies sender/recipient; persists inbound SMS with `ext_source=muse_phone`; and deduplicates using a stable Android message ID and the durable provider event table.
- SMS STOP/STOPALL/UNSUBSCRIBE/CANCEL/END/QUIT records an opt-out; START/UNSTOP/YES records an opt-in. New outbound SMS requires explicit channel opt-in. A contextual reply to a customer-initiated inbound SMS is permitted unless the recipient has opted out.
- Added `20261202030000_crm_phone_dispatch_consent_guard.sql`, replacing the atomic claim RPC so unknown-consent outbound messages and all opted-out recipients are excluded at claim time. The PostgreSQL integration test covers opted-in outbound, unknown outbound blocked, opted-out inbound blocked, and an inbound contextual reply allowed.
- Added signed `action="delivery"` on the same phone bridge endpoint. A separate Android `SMS_DELIVERED` receipt is bound to message ID, device ID and provider message ID; it records `provider_status=delivered/failed` without conflating carrier delivery with local send acceptance. Migration `20261202040000_crm_phone_delivery_receipts.sql` adds the service-role RPC; `POST /api/crm/messages/retry` allows only an explicit AAL2 retry after a carrier-reported failure, with state checks and fresh dispatch fields. The phone bridge must implement Android `SMS_SENT` and `SMS_DELIVERED` PendingIntents and durable local receipt IDs. This device-side code and physical phone acceptance test remain external. No physical phone test or real SMS was performed.
- MMS/media bytes are not supported by the phone ingress yet; the route rejects media-bearing inbound SMS instead of silently dropping attachments.

#### WhatsApp Business / ZapClaw

- `POST /api/crm/incoming/zapclaw` verifies the raw body using `X-ZapClaw-Signature` HMAC-SHA256; it handles `message.received`, `message.echo` and `message.status`, and persists inbound messages, business-app echoes and sent/delivered/read/played/failed status events idempotently.
- Approved WhatsApp Business Transport messages use `POST /api/crm/send/provider` and ZapClaw `POST /api/v1/send/text`, with a stable `Idempotency-Key`, fixed sender number, AAL2 session, channel-specific consent and a separate provider feature gate.
- `POST /api/crm/send/provider/status` queries ZapClaw's status endpoint for messages with a persisted provider reference. Webhook delivery/read events update the message row. The UI shows provider accepted, delivered, read, failed and indeterminate separately.
- WhatsApp STOP/START keywords update only WhatsApp consent. New outbound WhatsApp messages require explicit opt-in; contextual replies to an inbound customer message are allowed unless opted out.
- Personal WhatsApp for Brakha Group Tax Services remains separate and manual. No automatic dispatch, account migration, number change, merge or cross-lane message is permitted.
- ZapClaw documents that WhatsApp messages sent from Windows desktop or WearOS do not generate echoes/webhooks. This provider limitation must be disclosed; it is not a Copiloto guarantee.
- WhatsApp media is downloaded through ZapClaw media API, MIME/size checked and SHA-256 verified, then stored under the owner folder in the private `crm-client-photos` bucket. The authenticated `GET /api/crm/messages/media` route checks message ownership and serves private files; the UI renders image/video/audio/document attachments from this route. Limits: images 5 MB, audio/video 16 MB, documents 25 MB. Temporary provider URLs are not stored as durable attachments. SMS MMS remains rejected by the phone ingress until a private MMS upload path is implemented.

#### Shared consent, event and UI safeguards

- Added `20261202010000_crm_message_provider_delivery.sql` for provider IDs/status fields, media metadata and the service-role-only durable `crm_message_provider_events` event table.
- Added `20261202020000_crm_message_contact_preferences.sql` for channel-specific `unknown / opted_in / opted_out` state, evidence and opt-out timestamps. Authenticated users can read only their own preference rows; writes go through the AAL2 consent API.
- Added `POST/GET /api/crm/messages/consent` for owner-authenticated consent review and AAL2 evidence-backed opt-in/opt-out recording. Consent defaults to unknown.
- Added the outbox monitor and channel-consent controls to Message Detail. Server-owned provider IDs, delivery timestamps and status cannot be overwritten by device state sync.
- Added `20261202050000_crm_message_server_owned_delivery_fields.sql`: authenticated state sync has column-level insert/update only for message content and owner-approval fields; recipient snapshot, send state, phone dispatch claims/results, provider IDs/status, sent/delivered/read timestamps and private media metadata are server-owned. `/api/crm/send` and the AAL2 SMS retry route use service-role writes after owner authentication. PostgreSQL tests assert the privilege boundary.
- Tests cover ZapClaw HMAC, inbound event deduplication, phone signature/inbound SMS, STOP/START, AAL2 consent, provider idempotency, provider delivery state and consent-gated PostgreSQL phone claims. The migrations are included in the disposable CI sequence.

#### Messaging environment gates (names only)

SMS phone bridge requires `CRM_PHONE_DISPATCH_ENABLED`, `CRM_PHONE_DISPATCH_SECRET`, `CRM_PHONE_DISPATCH_OWNER_ID`, `CRM_PHONE_DISPATCH_DEVICE_ID`, `CRM_PHONE_DISPATCH_PHONE_NUMBER` and the CRM service-role configuration.

WhatsApp Business requires `CRM_PROVIDER_SEND_ENABLED`, `CRM_WHATSAPP_PROVIDER_SEND_ENABLED`, `ZAPCLAW_API_KEY`, `ZAPCLAW_FROM_PHONE`, `ZAPCLAW_WEBHOOK_SIGNING_SECRET`, `ZAPCLAW_PHONE_NUMBER_ID`, `CRM_WEBHOOK_OWNER_ID` and the CRM service-role configuration. Never paste values into chat, logs or source control.

No credentials were read or changed. No real customer message, phone-number migration, WhatsApp account change or provider dashboard configuration was performed.
 
### Delivery semantics

The system must never equate "queued", "provider accepted", "sent", "delivered" and "read". Network/carrier/recipient behavior cannot be guaranteed 100% by application code. The required product behavior is durable intake, deduplication, safe retry, explicit failed/indeterminate states, provider delivery callbacks, and no false success indicator.

### ÚLTIMO PASO

- Payment code remains verified on exact code HEAD `36b041b535b29cbb11114dd0995c782f8857b8b7`, GitHub Actions run `46587078907`, 3/3 jobs green. The latest combined messaging/docs branch HEAD is `c452daccc2e55a88a2871d514528cf1fe82a27d8`; exact-HEAD CI for that latest HEAD is pending after the final provider-enum correction. The preceding run `46591667038` failed only because the then-current source still contained stale Twilio references while the tests enforce the selected Muse + ZapClaw architecture; those references have been removed. Re-run and fix every failure.
- Keep PR #95 OPEN / DRAFT / UNMERGED. After exact-head CI, continue with private media ingestion/storage, outbox retry/dead-letter/reconciliation, and the external Samsung/Muse phone acceptance test. Verify ZapClaw credentials/number pinning and provider webhook delivery before any real WhatsApp test.
- No real SMS/WhatsApp messages, provider credentials, phone pairing, number migration or dashboard changes were performed. Do not enable real provider sends until Miguel approves the provider configuration and test window. Do not apply Production migrations until the backup/export and migration approvals are satisfied.


## CRM 7 continuation — payment and messaging hardening (2026-12-01)

### Payment methods — implementation audit

- Zelle, Venmo P2P, Bank Transfer and Cash App P2P are recorded through Square Payments `source_id=EXTERNAL`, with the exact `external_details.type/source` mapping and an owner/AAL2 operator attestation that the funds were received outside Square.
- Square independently verifies the completed EXTERNAL bookkeeping payment, amount, currency, order and location; this does **not** prove the underlying bank/P2P transfer or add funds to the Square balance.
- After each Square-confirmed EXTERNAL settlement, Cash settlement, Square Terminal card or Square Invoice tender, the UI calls the owner/AAL2 Terminal `RECEIPT` action with `print_only=true` and polls until Square reports `COMPLETED`. The same action is reused to avoid duplicate automatic prints.
- Square's documented Terminal receipt action has no custom text/label field. Do not claim the native slip will print the literal word Zelle/Venmo/Bank Transfer/Cash App; the Copiloto passenger receipt is authoritative for that exact method. Physical printer acceptance remains external.

### Messaging corrections in this continuation

- Protected-recipient matching now checks both the selected client ID and the normalized phone across client records. A duplicate non-protected client row can no longer bypass the Mr. Shah block.
- Samsung claim handling now releases all still-owned claim tokens back to `queued` if current-row retrieval or protected-recipient verification fails. No message is returned to the phone unless every row in the batch passes policy.
- WhatsApp lost-response reconciliation now replays the exact same ZapClaw request with the same persisted `Idempotency-Key` only inside ZapClaw's documented 10-minute idempotency window. After that window, or without the original key/snapshot, it returns a manual-review state; it never creates a new key or risks a second message.
- The provider and phone paths still have no Twilio dependency. The old generic incoming route was removed; SMS ingress is device-signed Samsung/Muse and WhatsApp ingress is the signed ZapClaw coexistence webhook.
- ZapClaw's official docs require enabling the **Messages sent from the WhatsApp Business app** echo event in the ZapClaw Webhook settings. Without that opt-in, app-originated outbound messages may not be captured in the CRM. ZapClaw documents that Windows desktop and WearOS sends do not produce echo/status webhooks; Android/iOS WhatsApp Business app and WhatsApp Web are supported.
- ZapClaw API idempotency is documented for 10 minutes. Webhook events are separately delivered/retried by ZapClaw; account/webhook delivery configuration and actual connectivity remain external checks.
- Added owner/AAL2 `GET/POST /api/crm/incoming/zapclaw/deliveries` plus an inbox audit panel. It lists only native webhook deliveries in failed/pending/retrying states. The retry action first verifies the original is a failed native delivery with stored payload, then calls ZapClaw's bulk `/api/v1/webhook/deliveries/redeliver` endpoint with a one-ID list. ZapClaw itself skips an event that already has a resend, preventing duplicate redelivery even if the owner clicks again. The UI reports only `queued_for_webhook_redelivery`; it does not claim CRM intake until the event is received and stored. This recovery replays an inbound webhook and never sends a customer message.
- SMS MMS attachments remain unsupported by the current Samsung ingress (422); WhatsApp media is downloaded, SHA-256 checked and stored privately. Do not call inbound SMS/MMS coverage complete.

### Current exact verification

- PR #95 remains OPEN / DRAFT / UNMERGED on `v0/port-pr94-isolated`, base `main`.
- Latest exact code HEAD at this update: `bf0df07e624f4173d50c35d12dd2c71056b1fab9`.
- GitHub Actions runs for this head are in progress; earlier run `46625805992` failed in the synthetic source-contract suite (one outdated queue select assertion and one mock query-chain TypeError). Both test defects have been corrected in the commits on the current branch; re-check exact-head Actions before marking green.
- Vercel `claris` and `copiloto-v7-review` still report the external deployment quota restriction. No exact-head Preview/browser test is available.
- No CRM Production migration, Square OAuth/secret change, real payment, customer SMS/WhatsApp, merge or Production deployment was performed.

### ÚLTIMO PASO — CRM 7

**HEAD:** `bf0df07e624f4173d50c35d12dd2c71056b1fab9` on PR #95, OPEN / DRAFT / UNMERGED.

**Done in code:** Square EXTERNAL mapping and Terminal receipt request path audited; protected-phone duplicate bypass closed; failed SMS claim batches released safely; WhatsApp indeterminate send response can be reconciled with same-key replay within the provider's 10-minute window; regression tests added.

**Next:** inspect the current exact-head GitHub Actions run, fix each failure until all jobs pass; then continue the webhook-delivery retry audit and complete the payment/message test matrices with synthetic records.

**External gates:** Amani/Muse must build and connect the Samsung background watcher, durable phone idempotency ledger, SMS_SENT/SMS_DELIVERED callbacks and MMS handling; Amani/Miguel must verify ZapClaw webhook signature/number configuration and enable the WhatsApp Business app echo event; Miguel's own device tests and physical Square Terminal receipt test remain required. All test-send gates remain disabled; no real customer communication is authorized.


## CRM 7 latest verified close — 2026-12-01 10:40 UTC

### Exact HEAD and CI

- PR #95 HEAD: `5d1e6264450f8c28ad3f7f3cdeb4e56d607942d7`; PR remains OPEN / DRAFT / UNMERGED.
- GitHub Actions run `46628752828` is **SUCCESS** on that exact HEAD. All three jobs passed: synthetic endpoint tests, Square security/additive migration/PostgreSQL integration, and Next.js source build with no Production credentials.
- The PostgreSQL run applies the Draft migrations twice, verifies RLS/owner boundaries, immutable phone-claim snapshots, consent/STOP suppression, carrier delivery receipts, payment audit/corrections, Square CASH, and the four Square EXTERNAL methods. The test suite explicitly asserts no anonymous INSERT privilege or INSERT policy on `crm_messages`.
- Branch search for `twilio` returns zero results; the old generic incoming route is absent. Tests now enforce this.
- Venmo P2P and Cash App P2P use Square's documented `SOCIAL` ExternalPaymentDetails type; Zelle and Bank Transfer use `BANK_TRANSFER`. The SQL settlement RPC, receipt validation route, UI, and PostgreSQL integration fixtures agree.

### Preview gate

- Attempted to create an explicit Preview deployment for exact HEAD `5d1e6264...` on `copiloto-v7-review`; Vercel rejected resource creation with HTTP 402 `resource_creation_blocked` because the team exceeded fair-use limits.
- No CLI fallback is installed in the working environment. No billing, plan, security or team settings were changed. Vercel requires the team owner to resolve the restriction before another Preview can be created.
- The latest previously listed Preview deployments are for older SHAs, not this HEAD. The old failed Preview on `33255b2` showed a duplicate `crmSupabaseAdmin` import in SMS retry; that import was removed in the branch before the exact-head CI success. Do not treat the old failed Preview as current code.

### Payment and messaging acceptance boundary

- Code + synthetic CI: green on exact HEAD.
- Square Terminal native receipt: code requests the Square `RECEIPT` action and waits for `COMPLETED`; the physical printer and the literal external source label still require a device test. Square's API has no custom receipt text field, so the Copiloto receipt remains authoritative for Zelle/Venmo/Bank Transfer/Cash App labels.
- Real Square Sandbox/Production merchant calls were not made; no payment was processed.
- No live SMS/WhatsApp send, receive, or delivery callback was tested. The test mode and live-send gates remain unset. Synthetic tests do not send communications.
- SMS MMS is not yet supported by the phone ingress; WhatsApp text and supported media have private-storage handling.
- The ZapClaw inbox audit can list failed/pending/retrying native webhook deliveries and request duplicate-safe bulk redelivery of a single failed supported event. It reports only that a redelivery was queued, not that the CRM received it; refresh and confirm the event row.

### ÚLTIMO PASO — CRM 7

**HEAD:** `5d1e6264450f8c28ad3f7f3cdeb4e56d607942d7` — PR #95 OPEN / DRAFT / UNMERGED.

**Completed:** payment-method implementation and Square SOCIAL mapping; payment audit settlement/correction tests; SMS/WhatsApp ingress/outbound code audit and hardening; Twilio removal; protected-recipient phone matching; consent/STOP suppression; signed SMS send/delivery callbacks; ZapClaw status/echo handling, same-key indeterminate recovery and failed-webhook redelivery UI; no-anonymous-insert regression test. Exact-head GitHub Actions 3/3 green.

**Next internal work:** continue any remaining code/test audit without crossing production or real-send gates; review the exact Preview build once Vercel resource creation is restored.

**External gates:** (1) team owner resolves Vercel HTTP 402 `resource_creation_blocked`; (2) Amani completes and verifies the Samsung S26 Ultra/Muse background watcher, durable local idempotency, inbound SMS retry, SMS_SENT/SMS_DELIVERED callbacks and MMS handling; (3) Amani enables and verifies ZapClaw native coexistence webhook configuration including WhatsApp Business app echo; (4) Miguel authorizes and runs tests only to his own test numbers; (5) Miguel/Amani verify the physical Square Terminal receipt. No secrets, Production migrations, real payments, customer communications, merge or Production deployment were performed.


## CRM 7 final code-hardening update — 2026-12-01 10:52 UTC

### Exact HEAD verification

- PR #95 HEAD: `9ae77b3530bcb8e7d7031f2bc5e0510373b5bd83`; still OPEN / DRAFT / UNMERGED.
- GitHub Actions run `46630699923` is **SUCCESS** on this exact HEAD. All 3/3 jobs passed: synthetic endpoint tests, PostgreSQL security/migration/payment/messaging integration, and Next.js source build without Production credentials.
- The SQL integration now tests a phone send that becomes `indeterminate` after a lost `SMS_SENT` callback. A later signed delivery receipt can resolve it to `sent + delivered`; a late `SMS_SENT` callback is idempotent. An indeterminate message cannot be retried or requeued automatically.
- The CRM reads the server-owned `dispatch_claimed_at` timestamp. After five minutes in `sending`, the inbox displays a device-ledger warning: do not retry until the Samsung/Muse ledger is reconciled. No automatic stale-claim reclaim is implemented.
- SMS and WhatsApp `HELP/INFO` messages are stored and flagged for an owner-approved draft; no automatic response is sent.
- The ZapClaw webhook audit uses duplicate-safe bulk redelivery, restricted to stored failed native message events. Repeated clicks cannot queue the same delivery twice because ZapClaw skips deliveries that already have a resend.
- Square P2P mappings are now aligned end-to-end: Zelle/Bank Transfer = `BANK_TRANSFER`; Venmo/Cash App P2P = `SOCIAL`. PostgreSQL tests cover all four methods, operator-attestation audit, idempotency and rejection of the obsolete `OTHER` mapping for P2P.

### External Preview and device gates

- Vercel has no Preview deployment for exact HEAD `9ae77b35...` on either `claris` or `copiloto-v7-review`.
- An explicit Preview creation attempt returned HTTP 402 `resource_creation_blocked`: the Vercel team exceeded fair-use resource limits. No Vercel CLI is installed in the working environment, so no CLI fallback was available. No team billing, plan, security or deployment settings were changed.
- No physical Square Terminal test, live Square merchant payment, Samsung/Muse device test, or ZapClaw live webhook delivery test was performed.
- No real customer message was sent or received. Test/live send gates remain unset; automated tests use synthetic fixtures only.
- SMS MMS remains unsupported by the current phone ingress (422). The phone watcher must not claim MMS as processed until private media ingestion exists.

### ÚLTIMO PASO — CRM 7

**HEAD:** `9ae77b3530bcb8e7d7031f2bc5e0510373b5bd83` — PR #95 OPEN / DRAFT / UNMERGED.

**Completed in code and verified by exact-head CI:** Square CASH and EXTERNAL tender audit/settlement; Zelle/Venmo/Bank Transfer/Cash App mapping and Terminal receipt action; payment idempotency and corrections; signed SMS inbound/claim/result/delivery paths; explicit indeterminate send state and late evidence reconciliation; stale phone-claim warning without auto-retry; STOP/START/HELP handling; protected-recipient and Miguel-only test gates; ZapClaw WhatsApp coexistence ingress/echo/status handling, same-key 10-minute indeterminate recovery and duplicate-safe failed-webhook redelivery panel; no Twilio code; explicit no-anonymous-INSERT regression test. GitHub Actions 3/3 green on this exact SHA.

**Next internal work:** no further code change is required to declare the current implementation/test block green. Preserve PR #95 in Draft until Miguel's explicit review/approval; do not merge or apply Production migrations.

**External blockers/acceptance:** (1) team owner resolves Vercel HTTP 402 `resource_creation_blocked` so an exact-HEAD Preview can be built; (2) Amani completes and tests Samsung S26 Ultra/Muse background polling, durable local claim ledger, inbound SMS retry, SMS_SENT/SMS_DELIVERED callbacks and MMS support; (3) Amani enables and verifies ZapClaw native coexistence webhook configuration including WhatsApp Business app echo; (4) Miguel supplies/uses only his own test numbers and explicitly authorizes the device tests; (5) Miguel/Amani verify the physical Square Terminal receipt and the actual printed method details. No secrets, Production migrations, real payments, customer communications, merge or Production deployment were performed.
