# Copiloto V7 — Payment readiness audit

**Snapshot:** 2026-11-30  
**Review branch:** `v0/port-pr94-isolated`  
**Review PR:** #95 (Draft; do not merge or deploy from this audit)  
**CRM Supabase project:** `mimgwleghecseoymgdug`

## Executive result

Payment code is not yet production-ready as a connected merchant system. The Square Terminal implementation has a protected server-side flow and automated tests, but the CRM has no connected Square merchant row, no checkout history, and no receipt-action history. The Sandbox/Production merchant authorization and physical Terminal pairing have not been completed.

This document distinguishes code readiness from account connection, provider verification, and real-world acceptance. No live payment, customer message, production deployment, or new production migration was performed for this audit.

## Verified database state

The CRM database contains the Square Terminal tables:

- `crm_square_connections`
- `crm_square_checkouts`
- `crm_square_receipt_actions`

Current row counts at audit time:

| Table | Rows |
| --- | ---: |
| `crm_square_connections` | 0 |
| `crm_square_checkouts` | 0 |
| `crm_square_receipt_actions` | 0 |

The Terminal schema is present, but no merchant is connected and no payment/receipt action has been recorded. The refresh-lease migration and the AAL2 RLS/index optimization migration in this branch are proposals for the next deployment; neither has been applied to the live CRM database.

## Square Terminal — current implementation and gates

The Terminal API path is `/api/crm/square/*`. It uses owner authentication and AAL2 for connection, checkout, cancellation, pairing, disconnection, and receipt actions. A reservation is marked paid only after the server retrieves the Square Payment and validates its completed status, amount, currency, and configured location before calling the atomic settlement RPC.

The code uses Square's server-side authorization-code OAuth flow. The following server-side settings must be present in the target Vercel environment before OAuth can start:

- `SQUARE_APPLICATION_ID`
- `SQUARE_APPLICATION_SECRET`
- `SQUARE_OAUTH_REDIRECT_URI` — must exactly match the URL registered in the Square Developer Console
- `SQUARE_OAUTH_STATE_SECRET`
- `SQUARE_TOKEN_ENCRYPTION_KEY`

Additional settings:

- `SQUARE_SANDBOX_DEVICE_ID` for Sandbox Terminal checkout tests
- `SQUARE_WEBHOOK_SIGNATURE_KEY` and `SQUARE_WEBHOOK_NOTIFICATION_URL` if Square webhooks are enabled
- `SQUARE_LIVE_PAYMENTS_ENABLED=true` only after a separate live-payment approval and Production readiness review
- `SQUARE_ENVIRONMENT=sandbox` for Sandbox, or `production` only after the separate Production gate

The Vercel project inspection showed only Preview-scoped legacy variables such as `SQUARE_SANDBOX_APPLICATION_ID`, `SQUARE_SANDBOX_REDIRECT_URI`, `SQUARE_SANDBOX_LOCATION_ID`, `SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY`, and `SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL`. The configured legacy redirect URL is `https://claris-git-feat-claris-square-customer-payments-island-city.vercel.app/api/square/callback`, and its webhook URL ends in `/api/square/webhooks`. The Terminal routes instead use `/api/crm/square/callback` and `/api/crm/square/webhook`, and their current generic environment-variable contract is separate. Do not copy or alias the legacy values blindly. The Terminal-specific OAuth ID/secret, redirect, state secret, Sandbox device ID, and Terminal webhook variables were not present in the inspected variable-name list. No Square variables were found targeted to Production. Secret values were not decrypted or exposed. The Square token-encryption key and environment selector are Preview-only. No `PAYPAL_*`, `VENMO_*`, `CASH_APP_*`, or `ZELLE_*` environment variables were present in the inspected project variable list; no PayPal/Venmo merchant integration is configured.

### Token lifecycle hardening added in this branch

- A database lease serializes refresh operations across serverless instances.
- A second worker waits for the first worker's refreshed access token instead of racing the refresh request.
- Expired leases can be reclaimed.
- Transient refresh failures release the lease without incorrectly marking the merchant connection expired.
- The OAuth flow now validates that the callback request matches the exact HTTPS URL configured in `SQUARE_OAUTH_REDIRECT_URI`. Square's confidential code flow uses the redirect URL registered in the Developer Console; it does not send `redirect_uri` in the authorization URL or token-exchange body. OAuth scopes are encoded as a space-separated list. Unit tests verify the Sandbox/Production session flag, scopes, and token-body contract.
- The integration uses Square's confidential server-side code flow. Its refresh token is not assigned an artificial 90-day expiry; the optional expiry column remains null for this flow.

The OAuth contract helpers are covered by unit tests for space-separated scopes, Sandbox/Production session behavior, and omission of PKCE-only `redirect_uri` fields. The new lease migration and RLS/index optimization migration are additive and idempotent. Disposable PostgreSQL tests apply both twice, verify lease acquisition/concurrency/expired-lease reclaim, assert the optimized AAL2 policy expressions, and confirm the receipt-owner foreign-key index. They must not be applied to production until Miguel confirms a recent restorable backup and approves the exact migration window.

The access-token refresh cadence is now checked at each server-side Square API use: a token is considered fresh only when it was refreshed within the last seven days and has more than seven days remaining before expiry. If the application has been idle, the next use refreshes before calling Square. No background cron refresh is configured yet; proactive refresh while the app is idle requires a separately approved server-only CRM service credential and cron secret. Square's confidential code-flow refresh token remains non-expiring unless revoked.

## Payment-method readiness matrix

| Method shown in Copiloto | Current behavior | Automated provider confirmation |
| --- | --- | --- |
| Square Terminal | Terminal API checkout code; not connected | **Not verified** — no merchant OAuth connection, Sandbox checkout, or physical pairing |
| Cash | Cash amount/change can be manually confirmed in CRM | **Manual only** — Square Terminal API does not accept cash |
| Zelle | Displays saved Zelle email/phone and can queue payment instructions | **Manual only** — ordinary Zelle receiving is enrolled through a participating bank; enterprise disbursement APIs are not a general self-serve merchant checkout |
| Venmo | Displays saved Venmo handle/phone and can queue payment instructions | **Manual only** — PayPal's Venmo checkout integration is available to eligible US business merchants using PayPal's SDK and credentials; none are configured here |
| Cash App | Displays saved Cash App details and can queue payment instructions | **Manual only** — Cash App Pay can be integrated through Square Web Payments SDK or an approved Cash App partner, but it is not supported by Square Terminal API checkouts |
| On Account | Internal receivable; remains owed | **Not a payment processor** — must never be counted as paid until a later payment is confirmed |

### Provider capability boundaries

The existing Venmo handle and Cash App tag/QR fields in Copiloto are peer-to-peer transfer instructions. They are not the same as a PayPal/Venmo merchant checkout or Square Cash App Pay merchant checkout. Replacing them with provider-backed checkout requires separate order/capture flows, merchant eligibility, and credentials; a username/tag alone cannot verify that the merchant received funds.


- Square Terminal API supports card payments and NFC wallets such as Apple Pay and Google Pay. It does not support cash or Cash App Pay through Terminal API checkouts.
- Square's own Square POS experience can accept Cash App Pay on Square Terminal, but that is a different control path from Copiloto's custom Terminal API integration. For Copiloto-controlled Cash App Pay, use a separate Square Web Payments SDK flow or a provider-approved partner integration.
- Venmo can be offered online through PayPal's JavaScript SDK v6 for eligible US merchants and buyers in USD. This requires a PayPal Business account and server-side PayPal credentials.
- Standard Zelle receiving uses an enrolled email address or US mobile number through a participating bank. Automated reconciliation would require a supported bank-data integration or an eligible financial-institution partner arrangement; the current CRM has neither configured for Zelle verification.

Official provider references:
- Square Terminal API and supported payment types: https://developer.squareup.com/docs/terminal-api/overview
- Square Cash App Pay through Web Payments SDK: https://developer.squareup.com/docs/web-payments/add-cash-app-pay
- Square Cash App Pay acceptance on Square Terminal/POS: https://squareup.com/help/us/en/article/7635-accept-payments-with-cash-app-pay
- PayPal/Venmo JavaScript SDK v6: https://developer.paypal.com/venmo/
- Zelle receiving/disbursement information: https://www.zellepay.com/faq/i-was-asked-send-money-zelle-tag-small-business

## Legacy Square Web Payments integration conflict

The separate PR #92 branch contains an older Square Web Payments / invoice integration. Its migration `20261129030000_claris_square_oauth_connections.sql` defines `crm_square_connections` using columns such as `connection_status`, `encrypted_tokens`, `encryption_iv`, and `access_token_expires_at`.

The Terminal schema already present in the CRM database defines the same table name using `status`, `access_token_ciphertext`, `refresh_token_ciphertext`, and `token_expires_at`. These are incompatible schemas. The legacy migrations for `crm_square_payments`, invoice drafts, webhook inbox, and billing claims are not part of the applied Terminal schema.

**Do not merge both Square stacks or apply the legacy migration unchanged.** Before consolidation, choose one canonical encrypted OAuth vault and payment ledger, then adapt the Web Payments and Terminal flows to that shared schema or retire the unused path. The current Terminal schema is the live CRM schema.

## Security and operational findings

- Supabase Security Advisor reports leaked-password protection is disabled. Enable it before real client onboarding.
- The advisor also reports 11 RLS init-plan warnings (7 on Square AAL2 policies and 4 on finance_sync_doc), 7 unindexed foreign keys (including the Square receipt-owner FK), two duplicate indexes on crm_clients/crm_reservations, 8 RLS-enabled tables with no policies, and additional unused-index findings. The new RLS/index migration addresses the 7 Square policy warnings and the Square receipt FK index when approved and applied; unrelated findings remain. RLS-enabled/no-policy tables deny access through RLS and must be checked against their intended service-only use, not opened by adding broad policies.
- The CRM's Square connection/checkout/receipt tables are currently empty. The UI now explicitly warns that Zelle, Venmo and Cash App are manual transfer instructions rather than provider-connected payments, and requires the operator to verify funds before selecting MARK AS PAID. The Square disconnect route now clears local credentials only after Square returns an explicit successful revocation response.
- The Terminal webhook route validates the signature, while owner-session polling retrieves the authoritative checkout/payment state. No Terminal-specific webhook subscription was confirmed in Square Developer Console.
- Official Square Terminal receipt actions are a separate Terminal action from Copiloto's own printable trip receipt; physical receipt output still requires a real device test.
- SMS/email receipt actions that open the phone's native app are drafts/handoffs, not proof of delivery.

## Latest code validation

- Tested code HEAD: `a2335ef77c47bf1260d357a191489ee2c1ab6bbb`.
- GitHub Actions CRM workflow run **811**: all 3 jobs SUCCESS — synthetic push endpoint tests, Square OAuth/security/disposable PostgreSQL integration, and Next.js production build.
- The tested commit includes the confidential OAuth code-flow helpers, callback URL validation, seven-day access-token refresh cadence, provider-confirmed disconnect, manual-payment warnings, refresh-lease migration, and AAL2 RLS/index migration.
- Commits after this tested code HEAD in the feature branch are documentation-only.

## Release and test gates

1. Finish code review and CI on the exact final commit.
2. Reconcile PR #92's latest CRM/receipt/SMS changes with PR #95's Terminal payment stack without merging incompatible Square schemas.
3. Configure the Terminal-specific Sandbox OAuth variables and register the exact callback URL in Square Developer Console.
4. Connect Miguel's Square Sandbox merchant, run a successful and a declined Sandbox checkout, verify cancellation, retry/idempotency, amount mismatch rejection, and payment reconciliation.
5. Pair the physical Square Terminal only in the separately approved Production setup window; verify actual payment and receipt output with Miguel present.
6. Build provider-specific flows for Venmo and Cash App only after the respective merchant account/eligibility and credentials are available. Keep Zelle and manual transfer methods explicitly manual unless a supported bank verification path is approved.
7. Obtain Miguel's separate approval for Production secrets, live charges, production migrations, merge, and Production deployment.

**Current status:** code hardening in progress; live provider connections and end-to-end payment verification are NOT VERIFIED.

## UI control static audit

All 71 `components/copiloto/**/*.tsx` files on this branch were scanned: 482 native `<button>` tags and 514 `onClick` attributes. No empty/no-op `onClick={() => {}}`, `onClick={undefined}`, unconditional `disabled={true}`, or actual FIXME / “coming soon” / “not implemented” placeholders were found. This is static source inspection only; it does not prove each control works against authenticated backend state. A full click-by-click browser E2E remains NOT VERIFIED because the official `claris` Preview is blocked by Vercel HTTP 402 and the separate `deploy` preview has not been used for an authenticated provider test.


## Payment audit model — APPROVED by Miguel (2026-11-30 22:01 EST)

Miguel explicitly approved implementation of the owner-scoped, append-only `crm_payment_events` ledger and continued Square, Venmo and Cash App Pay integration work. The previous pending approval is resolved; implementation must continue without waiting for another response.

The approved model records:
- `id`, `user_id`, `reservation_id`, `payment_method`, `provider`, optional `amount_cents`, `currency`
- `event_type` and `verification_status` (`initiated`, `manual_verified`, `provider_verified`, `failed`, `refunded`, `disputed`, plus method/detail corrections)
- `verification_source` (`operator_attestation`, `square_api`, `paypal_api`, `bank_reconciliation`, or `crm_sync`)
- `provider_reference`, `verified_by`, `verified_at`, `idempotency_key`, immutable old/new snapshots, reason and creation time.

No full card numbers, CVV, bank credentials, or raw sensitive provider payloads belong in this ledger. Manual confirmations record who attested that funds were received and when. Square Terminal and invoice events reference Square payment IDs; Venmo Business Profile, Zelle and cash remain explicitly manual unless a separately approved provider-verification source is established. On Account creates a receivable, not a paid event.

The migration and correction API are Draft-only implementation work. Production DDL still requires Miguel's separate restorable-backup confirmation and approved migration window.


The workflow in this branch now includes Square paths in its `pull_request` filter and a feature-branch `push` trigger. The base `main` workflow did not yet include Square-specific paths, which is why the later Square-only commits did not automatically trigger the custom PR workflow. Run 811 was triggered through the feature-branch push rule. After this workflow update is merged, Square-only pull-request changes will be covered by the updated path filter.


## Continuation verification — 2026-11-30 21:02 EST

### CI and Preview reconciliation
- PR #95 current HEAD: `e8fa8f6c698ce7f4ec69ece03d4839d9feb8291f`, Draft/open.
- Last tested code HEAD: `a2335ef77c47bf1260d357a191489ee2c1ab6bbb`; run #811 (CRM synthetic push validation) completed **3/3 SUCCESS**: synthetic endpoint tests, Square security/migration PostgreSQL integration, and Next.js source build.
- Comparing tested code HEAD to current PR HEAD shows only documentation files changed afterward: `components/copiloto/how-it-works-screen.tsx` and this audit document. Thus the current PR code is the code tested in run #811.
- A Vercel Preview deployment is now READY at `https://claris-b5bn3w76d-island-city.vercel.app`, but it is built from older commit `78c2b052817136f6bcbf2b4a57a3d6b20a7cda85`, not the tested/current code HEAD. It is not suitable as proof of the current PR.
- The official `claris` Preview environment still lacks the current Terminal OAuth variables. The only Square variables found are legacy `SQUARE_SANDBOX_*` values and a Preview-only `SQUARE_TOKEN_ENCRYPTION_KEY`; there are no current `SQUARE_APPLICATION_ID`, `SQUARE_APPLICATION_SECRET`, `SQUARE_OAUTH_REDIRECT_URI`, or `SQUARE_OAUTH_STATE_SECRET` values. No Square, PayPal/Venmo, Cash App, or Zelle credentials were added or changed.

### Live CRM schema and security
- Supabase project `mimgwleghecseoymgdug` is `ACTIVE_HEALTHY`.
- Live Square row counts remain 0 connections / 0 checkouts / 0 receipt actions.
- Live `crm_square_connections` does **not yet** have `token_refreshed_at`, `refresh_token_expires_at`, `refresh_lock_id`, or `refresh_lock_until`. These are supplied by migration `20261201120000_crm_square_token_refresh_lock.sql`, which is still pending and was not applied.
- The live Square RLS policies are owner-scoped; SELECT is owner-only and INSERT/UPDATE/DELETE require AAL2. The settlement function is SECURITY INVOKER and is executable by authenticated (not anon). The proposed init-plan policy migration has not been applied, so the existing policy-performance warning remains.
- Supabase Security Advisor currently reports leaked-password protection disabled (WARN) and eight internal Agent Gateway tables with RLS enabled but no policies (INFO). No change was made to Auth settings or Agent Gateway access controls.

### Official Square contract check
- Square's current OAuth docs confirm that for this confidential authorization-code flow, the token request uses client ID, client secret, and authorization code; `redirect_uri` is required in the token request only if it was included in the authorization URL for dynamic-port PKCE. This implementation does not use dynamic ports and intentionally omits it. No code change is needed for this point.
- Square Terminal OAuth scopes in code match Square's published minimum scope list: `DEVICE_CREDENTIAL_MANAGEMENT`, `MERCHANT_PROFILE_READ`, `PAYMENTS_READ`, and `PAYMENTS_WRITE`.
- Sandbox Terminal testing uses Square's predefined test device IDs and does not connect to physical hardware. The physical Terminal can only be paired in Production through the Devices API, after a separate approval.

### Remaining readiness gates
1. Apply the refresh-token lease migration only after Miguel confirms a recent restorable CRM backup and approves the exact production migration window.
2. Configure current Square Terminal Sandbox credentials and callback URL in Preview through the approved secure channel; then connect a Sandbox seller and execute success, decline, timeout, cancellation, and reconciliation scenarios.
3. Build a fresh Preview from the tested/current PR code only when safe; current Preview environment shares the live CRM Supabase project, so do not run write-path E2E against potentially real CRM records. Use isolated synthetic test data/database for browser E2E.
4. Complete the provider-specific integrations for Venmo/Cash App and the approved manual-payment ledger only after Miguel explicitly approves the payment-event schema contract and the respective merchant accounts/credentials are available.
5. Enable leaked-password protection before onboarding real users.
6. Keep PR #95 Draft; no live charges, production secrets, migration, merge, or Production deploy without the separate approvals.


## Persistence hardening continuation — 2026-11-30 21:08 EST

The Square Terminal routes and reconciliation helpers previously awaited several Supabase UPDATE calls but did not inspect the returned error or verify that an owner-scoped row was actually updated. This could report pairing, checkout state, or receipt state from Square while the CRM database still lacked the identifier/state needed for the next request.

The following writes now require both no database error and a returned owner-scoped row before reporting success:

- Save a newly issued Terminal device-code ID before returning the one-time pairing code to the UI.
- Save the paired physical device ID and clear the pairing-code fields before returning `paired: true`.
- Save the Square checkout ID and initial status before returning the created checkout.
- Save pending/in-progress/canceled checkout status before returning that state.
- Save the Square receipt-action ID and status before returning the action.
- Save the reservation receipt-choice and receipt-action terminal status before reporting the receipt action complete.

Provider rejections also attempt to persist `FAILED`; a database persistence failure is surfaced rather than silently returning a stale state. A transient lease-release write may still leave a lock until its 60-second expiry, but it cannot cause a false payment-success result.

**Verification:** CRM synthetic push validation workflow on exact code HEAD `66a84b68c7e54a73f12feb037d4c86fdb23ff837`, run `46558679752`, completed **3/3 SUCCESS**:
- Synthetic push endpoint tests
- Square security primitives and additive migration PostgreSQL integration
- Next.js source build

GitHub Advanced Security AI scan runs were still in progress at the time of this snapshot. Vercel status contexts remain failing and the only READY Preview is still the older `78c2b052...` build, not this code HEAD. No browser E2E was run against the shared live CRM database.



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


## CRM 6 — payment implementation verification checkpoint (2026-12-01 ~01:10 EST)

### Code paths implemented and exact-HEAD CI

- Cash received by the driver: Square Payments API `source_id=CASH`, itemized Order, exact buyer-supplied cash, provider-calculated change, owner-scoped settlement and immutable Square Cash audit.
- Square Terminal card: itemized Order → Terminal checkout → completed Payment verification → reservation settlement and audit.
- Square Invoice card and Cash App Pay: hosted invoice is shared manually after approval; invoice/order/payment and wallet tender are reconciled before marking PAID.
- Zelle: after Miguel confirms the bank deposit, Copiloto creates a Square `EXTERNAL / BANK_TRANSFER` bookkeeping record and keeps the actual tender label Zelle.
- Venmo P2P and Cash App P2P: after Miguel confirms funds, Copiloto creates Square `EXTERNAL / SOCIAL` records and keeps the actual tender label. These are not represented as CASH.
- Every Terminal receipt reprint re-fetches the Payment and verifies the tender mapping before issuing the Terminal `RECEIPT` action. The Copiloto thermal receipt remains the authoritative passenger-facing receipt because Square does not guarantee that its native slip prints the external source label.
- Cash App Pay invoice payments are distinct from Cash App P2P. PayPal Venmo remains a separate Sandbox-only provider checkout and is not represented as a Square EXTERNAL capture or production-ready Terminal receipt route.

**Square contract check:** Square documents `EXTERNAL` as a record of payments already processed outside Square; the proceeds are not credited to the seller's Square balance. The ExternalPaymentDetails enum includes `BANK_TRANSFER` and `SOCIAL`, and requires both `type` and `source`. Square's cash object exposes buyer-supplied money and calculates change from the amount due. Square's Terminal receipt feature uses a `RECEIPT` action with a `payment_id` and supports `print_only=true`. Square Invoices supports `cash_app_pay` for eligible US sellers.

Official references:
- https://developer.squareup.com/docs/payments-api/take-payments/external-payments
- https://developer.squareup.com/reference/square/objects/ExternalPaymentDetails
- https://developer.squareup.com/docs/payments-api/take-payments/cash-payments
- https://developer.squareup.com/docs/terminal-api/advanced-features/issue-receipts
- https://developer.squareup.com/docs/invoices-api/overview

### Exact verification evidence

- PR #95 branch: `v0/port-pr94-isolated`
- Exact HEAD: `36b041b535b29cbb11114dd0995c782f8857b8b7`
- GitHub Actions run: `46587078907` — **3/3 jobs SUCCESS**: Square security/source-contract tests + disposable PostgreSQL integration; synthetic push endpoint tests; Next.js source build.
- The disposable PostgreSQL workflow applies the included additive migrations twice and passes the Square owner/RLS, settlement, idempotency and competing-tender checks.
- Vercel checks remain rate-limited (Free/Hobby build quota); there is no exact-HEAD Preview/browser E2E. The physical paired Terminal and printer have not been tested.

### Payment chapter — implementation status and remaining external gates

The payment code and automated CI workstream is complete to the external-access boundary. The remaining actions are not code tasks that can be safely simulated:

1. Miguel/Amani must complete the required manual backup/export and approve the CRM Production migration window before applying the Cash and EXTERNAL settlement migrations. The CRM Supabase Free plan does not provide a restorable backup; do not apply these migrations until the approved backup gate is satisfied.
2. Miguel must authorize the Square merchant connection/required scopes and the real-device acceptance session. No live charge, invoice publication, refund or real-customer payment is permitted during this development stage.
3. On the paired physical Square Terminal, test a synthetic/authorized low-risk receipt workflow and confirm that CASH and EXTERNAL payment IDs print. Square's native slip may not show Zelle/Venmo/Cash App as the external source; the Copiloto receipt must show the actual tender.
4. PayPal Venmo remains Sandbox-only and requires a separate production-eligibility/onboarding decision before it can be called a production payment method. Manual Venmo P2P is the implemented EXTERNAL path.

No Production migration, real payment, merchant secret change, physical printer action, merge or Production deployment was performed. PR #95 remains OPEN / DRAFT / UNMERGED.


## Square EXTERNAL tenders and Terminal receipt dispatch — 2026-12-01

### Square API contract verified

- External funds are bookkeeping records, not funds deposited into the seller's Square balance. The Payments API uses `source_id: "EXTERNAL"` and `external_details`.
- Current Square `ExternalPaymentDetails.type` documentation explicitly includes `SOCIAL` for peer-to-peer payment applications. The earlier audit note claiming `SOCIAL` was invalid was incorrect and is superseded by the current API reference.
- Method mapping: Zelle → `BANK_TRANSFER` / source `Zelle`; Venmo P2P → `SOCIAL` / source `Venmo`; Bank Transfer → `BANK_TRANSFER` / source `Bank Transfer`; Cash App P2P → `SOCIAL` / source `Cash App`.
- When an EXTERNAL payment is attached to an Order, Square requires delayed capture (`autocomplete: false`) and the Orders API `PayOrder` call before the order/payment can be verified as completed. The route now checks the final Payment and Order objects before settling the reservation.
- Terminal paper receipts use a Terminal API `RECEIPT` action with `receipt_options.payment_id`, `print_only: true` and a unique idempotency key. The app reuses active/completed receipt actions to prevent duplicate automatic prints; explicit reprints create a duplicate receipt action.
- The payment UI requests a Terminal receipt after Square Terminal card, Square invoice card, Square Cash App Pay, Square CASH and Square EXTERNAL payments. The terminal checkout suppresses its separate receipt screen so the print action is the single receipt path.

### Physical terminal prerequisite / verification gate

The Square Terminal must be paired in Production and its built-in printer must be enabled. Square's Terminal guide specifies the device setting: **Hardware → Printer → Receipts → Print Receipts → Automatically**. The Terminal receipt action is a Beta feature and the API's `print_only` option requires the printer to be enabled. Code does not claim a receipt was printed until Square reports the Terminal action as `COMPLETED`.

### Official Square references

- External Payments: https://developer.squareup.com/docs/payments-api/take-payments/external-payments
- ExternalPaymentDetails: https://developer.squareup.com/reference/square/objects/ExternalPaymentDetails
- PayOrder: https://developer.squareup.com/reference/square/orders-api/pay-order
- Print or Issue Receipts: https://developer.squareup.com/docs/terminal-api/advanced-features/issue-receipts
- ReceiptOptions: https://developer.squareup.com/reference/square/objects/ReceiptOptions

### Remaining external test

The sandbox/Preview CI validates request construction, SQL settlement, idempotency and method mapping. Physical receipt printing and Square dashboard visibility still require the authorized Production Preview session and Miguel's paired Terminal. No Production migration, merge or live payment is performed by this work.


## Native Square Terminal receipt limitation — 2026-12-01

The official Terminal API `RECEIPT` action documents `payment_id`, `is_duplicate`, and `print_only` as its receipt options; it does not expose a custom text/label field. Square's ExternalPaymentDetails object records the external `type` and `source` on the Payment record, but the API documentation does not guarantee that the native Terminal slip prints the exact source label (Zelle, Venmo, or Bank Transfer). Therefore:

- Copiloto sends the verified receipt action for every completed Square tender and waits for Square's `COMPLETED` status.
- The native Square slip is expected to show the Square payment/tender details; the exact external source label must be verified on the physical Terminal and is not claimed as guaranteed by the API.
- The Copiloto passenger receipt remains the authoritative document for the exact method name and amount.
- Do not add a zero-price line item or mutate order totals to force a label onto the native slip without a separate Square-supported design and test.

Official references:
- https://developer.squareup.com/docs/terminal-api/advanced-features/issue-receipts
- https://developer.squareup.com/reference/square/objects/ExternalPaymentDetails
