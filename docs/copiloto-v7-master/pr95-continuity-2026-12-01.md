# PR #95 continuation — 2026-12-01

## Scope and release boundaries

- Repository: `transittaxmc-create/claris`
- PR: [#95](https://github.com/transittaxmc-create/claris/pull/95)
- Branch: `v0/port-pr94-isolated`
- Base: `main`
- PR remains **OPEN / DRAFT / UNMERGED**.
- No production migration, secret change, live payment, customer message, merge, or Production deployment was performed.
- The approval request for `crm_payment_events` remains pending Miguel. No migration or implementation for that audit ledger was created.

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

**No Braintree Venmo code, Square Cash App invoice code, merchant onboarding, QR replacement, secret configuration, invoice, payment or customer message was performed.** The existing manual Venmo/Cash App payment instructions remain unchanged.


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


## Miguel approval and commercial-payment implementation continuation — 2026-12-01

### Explicit approval
Miguel approved at 2026-11-30 22:01 EST:
- Implement the `crm_payment_events` payment audit model.
- Continue Square consolidation.
- Continue commercial Venmo and Cash App Pay integration work.

This resolves the earlier pending approval. It does not authorize Production DDL, secret changes, merchant OAuth connection, live invoice publication/payment, real customer communications, merge, or Production deployment. Each remains a separate gate.

### Provider findings used for implementation
- **Cash App Pay:** the selected Square-native route is Square Invoices API with `accepted_payment_methods.cash_app_pay=true` and `delivery_method=SHARE_MANUALLY`. Copiloto must not let Square email or text the customer; the published payment URL can be copied or sent through the already-approved CRM outbox. Settlement must be based on the Square invoice, completed order tender and verified Square Payment object, not a customer screenshot or a QR scan.
- **Square Terminal API:** its supported payment types are card and NFC wallets; Cash App Pay is not a Terminal API checkout method. The Square POS/Terminal product can accept Cash App Pay natively, but that is a Square app flow, not the Copiloto Terminal API route.
- **Venmo:** standard Braintree Venmo merchant eligibility excludes in-person services and receiving payment through the Venmo app after service. The separate limited-release Braintree PayPal/Venmo QR route requires additional approval and Verifone hardware, not Miguel's Square Terminal. The immediately relevant Venmo Business Profile QR is therefore an operator-verified manual payment, not an API-integrated processor. Do not label it provider-verified without a supported API source.

Official references:
- Square Cash App Pay invoices: https://developer.squareup.com/docs/invoices-api/overview
- Square Terminal API supported payment types: https://developer.squareup.com/docs/terminal-api/overview
- Cash App Pay partner onboarding: https://developers.cash.app/cash-app-pay-partner-api/guides/partnerships/partner-with-cash-app-pay
- Braintree Venmo eligibility: https://developer.paypal.com/braintree/articles/guides/payment-methods/venmo
- Limited-release Braintree in-person QR: https://developer.paypal.com/braintree/in-person/legacy/guides/paypal-and-venmo-qrc/
- Venmo Business Profile QR: https://help.venmo.com/cs/articles/qr-codes-for-business-profiles-vhel305

### Draft code now in progress
- Square OAuth requests are being expanded to include `INVOICES_READ`, `INVOICES_WRITE`, `ORDERS_WRITE`, and `CUSTOMERS_WRITE` for the Square invoice flow. Existing seller connections with the older scope set must reauthorize before using it.
- Cash App Pay invoice creation uses a Square customer, order and invoice with independent idempotency keys; invoice delivery is `SHARE_MANUALLY`, and only US active Square locations are accepted.
- Invoice status reconciliation fetches the Square invoice, its completed order tender, and the referenced Payment object, then checks amount, currency, status and location before calling the owner/MFA-scoped settlement RPC.
- Manual payment-method corrections use an owner-scoped MFA-protected RPC; the audit trigger records old/new values and reason. The event ledger is append-only and clients cannot insert/update/delete events directly.
- The Square Terminal settlement RPC is being updated to mark its audit events as `provider_verified` from `square_api`, rather than classifying the Terminal charge as a manual attestation.

All of the above is Draft code/proposed SQL. No migration is applied, no OAuth reauthorization has occurred, no Square invoice has been created or published, no payment has been processed, and no Venmo QR/merchant profile has been changed.
