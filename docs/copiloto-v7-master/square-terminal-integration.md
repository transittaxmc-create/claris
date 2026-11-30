# Square Terminal integration — Copiloto V7

**Status:** implementation plan / sandbox gate. No live payment integration is enabled.
**Branch:** `feat/copiloto-square-terminal-sandbox`
**Parent:** PR #94 head `acdd88821f01ee9f8fb4f3486b492a65499b054f`
**Date:** 2026-11-30

## Product decision

Copiloto is the POS control surface. Miguel starts a card-present checkout from the reservation's payment sheet; the paired Square Terminal in the vehicle displays the amount and collects the customer's card/contactless payment. Miguel should not need to open Square POS for the ordinary checkout flow.

Use **Square Terminal API** for the physical Square Terminal. Do not substitute Square Web Payments SDK (browser-entered card data) or Tap to Pay on iPhone (native iOS SDK) for this requirement.

## Important Sandbox constraint

Square's current Devices API documentation states that **Devices API pairing is not supported in Sandbox**. Sandbox checkout tests must use Square's documented Terminal API Sandbox test device IDs. Real device pairing is a separate merchant-authorized step in Production, performed with Miguel present.

## Proposed flow

1. The authenticated Copiloto user opens a reservation and taps **CHARGE WITH SQUARE**.
2. The server validates the reservation, amount, owner, currency, merchant connection and paired device. The browser never receives an access token.
3. The server creates an itemized Square Order (preferred, to preserve trip details in Square) and a Terminal checkout with a unique idempotency key and the configured Terminal device ID.
4. Copiloto displays **WAITING FOR CUSTOMER** and the Square Terminal displays the payment request.
5. Square sends `terminal.checkout.updated` webhooks. The webhook handler validates the Square signature against the exact configured notification URL and raw request body.
6. A webhook is a notification, not payment proof by itself. The server retrieves the corresponding checkout/payment from Square and only treats a payment as successful when Square's authoritative payment status is `COMPLETED`, the amount/currency match the stored attempt, and the merchant/owner mapping matches.
7. Only then does the server persist the Square payment ID/reference and update the reservation to paid. Canceled, failed, expired, pending, mismatched or unverifiable events never mark a reservation paid.
8. Copiloto offers the Square Terminal receipt action for the confirmed payment. Reprints use `RECEIPT` with `is_duplicate: true`; a reprint never creates a payment or changes the reservation's payment state.

## Server-side components to implement

- OAuth authorization/callback with minimum required permissions and CSRF/state protection.
- Encrypted, owner-scoped storage for merchant tokens, merchant ID, location ID and paired device ID. No credentials in client code, browser storage, logs, Git, or unencrypted database fields.
- Device-code pairing route for Production. Display the short-lived code only to the authenticated owner; Miguel enters it on the physical Terminal. Subscribe to `device.code.paired` and persist the returned device ID.
- Sandbox-only checkout route using documented Sandbox device IDs (no real device pairing).
- Checkout status route and signed webhook receiver for `terminal.checkout.updated`.
- Receipt / reprint route using Terminal Actions and the confirmed Square `payment_id`.
- Owner-scoped payment-attempt records with unique idempotency keys, immutable amount/currency/reservation association, Square checkout/payment IDs, state transitions and audit timestamps.

## Minimum Square OAuth permissions

- `DEVICE_CREDENTIAL_MANAGEMENT` — pair the Terminal in Production.
- `MERCHANT_PROFILE_READ` — resolve the seller/location context.
- `PAYMENTS_READ` and `PAYMENTS_WRITE` — create/check Terminal checkouts, retrieve payments and request receipt actions.

Square API version verified from the current API reference on 2026-11-30: `2026-11-18`. Pin the version explicitly in server requests and review before upgrades.

## Required safety invariants

- Live checkout is OFF unless an explicit server-side environment/configuration gate is enabled after merchant authorization and security review.
- Sandbox and Production credentials, device IDs, webhook secrets and data are strictly separated.
- No "simulate approved", fake payment references, client-side paid mutation, or optimistic paid UI.
- A reservation is never marked paid based on a browser response, redirect, checkout-created event, or unverified webhook.
- Verify webhook signatures using the raw body and exact notification URL; reject invalid signatures.
- Enforce idempotency for checkout creation and webhook event processing.
- Validate amount, currency, merchant, reservation owner and payment status before recording payment.
- Do not store PAN, CVV or other cardholder data.
- Refunds/voids are separate explicit workflows; a receipt reprint never triggers them.
- Do not use real customer data or live charges during development.

## Acceptance tests

1. Unauthenticated requests cannot create a checkout, pair a device, read status or print a receipt.
2. Sandbox checkout is created only for the documented Sandbox test device ID and the exact expected amount/currency.
3. Duplicate submit with the same idempotency key does not create a second checkout.
4. Pending, canceled, failed, expired, malformed and invalid-signature webhook cases never mark a reservation paid.
5. A valid signed completion event triggers a server-side Square retrieval; only a matching `COMPLETED` payment updates the reservation once.
6. Duplicate webhook delivery is idempotent.
7. Amount, currency, merchant, device or reservation-owner mismatch is rejected and audited.
8. A confirmed payment can request the official Square Terminal receipt; a reprint sends `is_duplicate: true` and creates no new payment.
9. Printing Copiloto's trip-service receipt remains a separate operation and is not represented as an official Square payment receipt.
10. No live payment path can be activated by changing browser state or submitting client-provided payment fields.

## External gates (do not bypass)

- Miguel must authorize the Square merchant OAuth connection.
- Production pairing requires Miguel physically present at the vehicle Terminal and entering the device code.
- Production webhook endpoint registration and Square application configuration require the merchant/developer account.
- Live charges remain disabled until Sandbox tests, security review, and explicit activation authorization pass.
- No merge, Production deployment, or real charge is authorized by this implementation task.

## Official references

- [Terminal API overview](https://developer.squareup.com/docs/terminal-api/overview)
- [Create Terminal Checkout](https://developer.squareup.com/reference/square/terminal-api/create-terminal-checkout)
- [Devices API — Create Device Code and pairing](https://developer.squareup.com/reference/square/devices-api/create-device-code)
- [Terminal checkout updated webhook](https://developer.squareup.com/reference/square/terminal-api/webhooks/terminal.checkout.updated)
- [Square OAuth permissions](https://developer.squareup.com/docs/oauth-api/square-permissions)
- [Terminal receipt actions / reprints (Beta)](https://developer.squareup.com/docs/terminal-api/advanced-features/issue-receipts)
- [Terminal API Quickstart — Sandbox device IDs and pairing limitation](https://developer.squareup.com/docs/terminal-api/quickstart)
- [Terminal API Sandbox test values](https://developer.squareup.com/docs/devtools/sandbox/testing#terminal-api-checkouts)


## Audit update — 2026-11-30 (repository inspection)

**Verified branch head:** `231de865244f1d7fa17a1f71cca696827f595833` (`feat/copiloto-square-terminal-sandbox`). Its two commits after PR #94 head are documentation-only: the integration design and the continuity/manual update.

**Verified implementation inventory at this branch head:**
- No Square-specific route exists under `app/api` (the recursive repository tree was inspected).
- `package.json` does not include a Square SDK dependency.
- No Square payment-attempt migration or Square credential table exists in the CRM migration directory.
- `lib/crm/supabase-server.ts` uses the authenticated user's Supabase SSR session and explicitly documents that there is no CRM service-role key. Do not introduce service-role access or reuse the legacy financial Supabase project to shortcut this integration.
- PR #94 remains open, Draft, and unmerged. Its source removes the simulated Square approval and leaves the live Square action disabled. This is a payment-safety improvement, not a working Square connection.

**CI / Preview evidence for the documentation commit:**
- `copiloto-v7-review`: Vercel status SUCCESS; deployment completed at https://vercel.com/island-city/copiloto-v7-review/59SvZbn37EV7FBcjbqvRNk3ankXi.
- `claris-lime`, `claris`, and `deploy`: Vercel status FAILURE due to the daily API deployment quota (more than 100 deployments; retry after 24 hours).
- The READY Preview is for the documentation commit. It is not evidence of a Square payment, physical-terminal, printer, or iPhone E2E test.

**Next implementation work (not yet completed):**
1. Inspect the existing CRM reservation/payment schema, auth/RLS policies, migration conventions, and Trip Detail payment UI before changing them.
2. Decide and implement a secure owner-scoped Square OAuth token store. The current CRM Supabase helper is user-session/RLS based and has no service-role client; do not store plaintext access or refresh tokens.
3. Implement server-side OAuth state/CSRF protection, Sandbox configuration, Terminal checkout creation/status, signed webhook verification against the exact notification URL and raw body, authoritative payment retrieval, idempotent payment persistence, and owner-scoped audit records.
4. Add synthetic tests and migrations, then run CI/build. Do not enable live charges.
5. Implement and verify official Square payment receipt actions/reprints separately from Copiloto's branded trip receipt.
6. Verify iPhone/browser print behavior on a current Preview and test the physical terminal/printer only when the owner can perform the required device steps.

**Do not cross these gates:** no real charges, production credentials, physical pairing, production webhook activation, merge, or Production deployment without the required owner authorization. The Sandbox/production pairing limitations must be rechecked against the current Square docs before implementation; do not assume a physical terminal can be paired in Sandbox.


## Receipt API clarification — official documentation checked 2026-11-30

Square's current guide labels Terminal receipt issuance as a **Beta release** and describes it as supporting receipts for cash payments and previous transactions. The flow uses a `RECEIPT` Terminal Action with a `payment_id` and a `receipt_options` configuration:
- `is_duplicate: true` identifies a reprint.
- `print_only: true` asks the Terminal to print without showing the receipt-choice screen.
- Leaving `print_only` false allows the receipt options screen.

This capability is not yet proven on Miguel's specific vehicle Terminal. Implement the action only after the payment/receipt linkage is correct, then test on the supported Sandbox simulation and physically on the actual Terminal. It does not establish that arbitrary Copiloto-branded HTML/PDF receipts can be printed through the Square Terminal API; preserve and test Copiloto's own print path separately.

**Current API evidence:** Square's Create Terminal Checkout reference reports API version `2026-11-18` and requires `PAYMENTS_WRITE`. The official Quickstart explicitly states Sandbox does not support Devices API pairing; use a documented Sandbox test device ID for checkout tests. Production pairing uses Devices API and requires `DEVICE_CREDENTIAL_MANAGEMENT`. Do not attempt to pair the vehicle's physical Terminal in Sandbox.


## Payment concurrency and cancellation hardening — 2026-11-30

Three further database migrations were applied to CRM Supabase:

- 20261130194500_crm_square_payment_lock
- 20261130200000_crm_square_concurrency_guards
- 20261130203000_crm_square_stateless_webhook
- 20261130210000_crm_square_aal2_rls

The database now serializes manual payment updates and Square checkout creation using a per-owner transaction lock. A reservation with an active Square Terminal checkout cannot be marked paid through cash or another payment method until the Square checkout is confirmed canceled or completed. The Square completion RPC settles the checkout and reservation rows in one transaction, so a partial state cannot be committed. If a Terminal create request has an uncertain network outcome, Copiloto retries using the persisted Square idempotency key. The PaySheet now offers a cancel-request action and verifies the terminal state before releasing the reservation.

The new cancellation endpoint is owner-scoped and never treats a cancel request alone as proof of cancellation. If the Square payment completed before cancellation took effect, Copiloto verifies the Payment and marks the reservation paid instead of unlocking it for a second payment.

### Current test/deployment status

Run 576 passed the previous Square core tests, scoped TypeScript check and Next build. The latest concurrency/cancellation additions require the newest CI run to pass. All four additive migrations have been applied to the dedicated CRM Supabase project. No Square credentials have been placed in source control. Live charges remain disabled, and the actual vehicle terminal plus Sandbox merchant credentials are still required for end-to-end verification.


## RLS-only webhook correction — 2026-11-30

The CRM project has an explicit no-service-role requirement: all CRM reads and writes must remain owner-session/RLS scoped. The webhook event ledger and its service-role insert path were therefore removed. Migration 20261130203000_crm_square_stateless_webhook drops the unused ledger. The webhook endpoint now validates Square's HMAC signature and event envelope, then acknowledges without database writes. Duplicate webhook deliveries are harmless because the webhook has no side effects. Checkout/payment and receipt state continue to be reconciled only through authenticated owner sessions and RLS.

The final Square-specific CRM schema consists of three owner-scoped tables: connections, checkout attempts, and receipt actions. No CRM service-role key is required by this integration.


## MFA and Preview configuration — 2026-11-30

Square operations now require a Supabase Auth AAL2 session. The Square Settings panel supports TOTP authenticator enrollment and challenge/verification. The following server routes reject AAL1 sessions: OAuth connect/callback, device-code pairing/status, checkout create/status/cancel, receipt create/status and disconnect. The status endpoint remains available at AAL1 and reports whether the current session is MFA-verified so the user can complete enrollment.

Vercel Preview variables are configured only for branch fix/copiloto-v7-ios-receipt-print:
- CRM Supabase URL and publishable key for project mimgwleghecseoymgdug
- SQUARE_ENVIRONMENT=sandbox
- SQUARE_SANDBOX_DEVICE_ID=9fa747a2-25ff-48ee-b078-04381f7c828f
- SQUARE_API_VERSION=2026-11-18
- SQUARE_LIVE_PAYMENTS_ENABLED=false
- SQUARE_TOKEN_ENCRYPTION_KEY and SQUARE_OAUTH_STATE_SECRET stored as encrypted Vercel Preview variables
- SQUARE_OAUTH_REDIRECT_URI=https://copiloto-v7-review.vercel.app/api/crm/square/callback

The selected Square Sandbox device ID simulates successful card-present checkouts only up to $25 USD; larger amounts remain pending and time out. Use a synthetic reservation under $25 for the first Sandbox success test. Sandbox does not support Devices API physical pairing. Vercel must redeploy for the new Preview environment variables to become active.

Square Application ID/Secret and webhook signature key are not configured because they must be obtained from the Square Developer Console. The Preview project has SSO protection, so the webhook endpoint must be made safely reachable before registering Square webhooks. Webhooks are optional for the current polling-based reconciliation path.

Supabase Auth currently reports the project-level warning Leaked Password Protection Disabled. Enable this setting before onboarding real customers. The Square code itself does not use a CRM service-role key; all CRM reads/writes remain authenticated owner-session/RLS scoped.


## Database-enforced MFA — 2026-11-30

Migration 20261130210000_crm_square_aal2_rls was applied to the CRM Supabase project. Square connection insert/update/delete, checkout insert/update, and receipt-action insert/update policies now require JWT AAL2 in addition to owner ID. The checkout owner guard and atomic settlement RPC independently reject AAL1 sessions. Read-only connection/status views remain owner-scoped so the Settings screen can show the MFA enrollment state. Square API routes also enforce AAL2 before OAuth, pairing, charging, cancellation, printing/reprinting and disconnect.

The Square Settings panel supports TOTP enrollment, QR/manual secret display and per-session challenge/verification. The user must complete setup and verify the current session before Square operations are unlocked.

Supabase security advisor: no critical security findings. One warning remains: Leaked Password Protection Disabled. Enable Supabase Auth leaked-password protection before onboarding real customers.


## Final source verification — 2026-11-30

GitHub Actions run 598 completed successfully across all jobs: Square crypto/OAuth-state/webhook-signature/amount tests, all six Square migrations applied twice in disposable PostgreSQL, owner RLS/AAL2 assertions, existing synthetic CRM tests, scoped TypeScript validation and the Next.js build.

The Settings panel now reports whether Square OAuth credentials and webhook configuration are present. The Square Developer Application ID/Secret and webhook signature key are intentionally not fabricated; they must come from the owner's Square Developer Console. Until those values are configured, the UI disables OAuth connect and reports the missing setup. The current Preview uses Sandbox mode and keeps live payments disabled.

Supabase security check after all six migrations: zero critical security findings. One project-level warning remains — Leaked Password Protection Disabled — and must be enabled in Supabase Auth before onboarding real customers.

Vercel Preview environment variables are prepared for the feature branch, but the latest source has not been redeployed because the Vercel daily deployment quota previously rejected the deployment request. Production remains untouched.


## Current verified status supersedes older audit notes — 2026-11-30

This addendum is the latest source-of-truth correction. Earlier sections in this document that describe Square routes, migrations or implementation as absent are historical audit snapshots and are superseded by this section and PR #94.

- PR #94 is OPEN, DRAFT and unmerged. Current head branch: `fix/copiloto-v7-ios-receipt-print`; head commit at checkpoint: `b745784d6725839e9f25fab3c8ba88a434743d31`.
- PR #94 now contains Square OAuth, encrypted token storage, AAL2-gated owner-scoped persistence, Sandbox checkout, authoritative payment reconciliation, concurrency/cancellation guards, stateless signed webhook validation, device-code pairing, Terminal receipt/reprint actions, and synthetic tests. These are source/CI claims; provider end-to-end and physical hardware verification remain open.
- GitHub Actions run #599 associated with the exact HEAD completed successfully.
- The dedicated CRM Supabase project `mimgwleghecseoymgdug` lists all six Square migrations as applied.
- Supabase security advisor still reports Leaked Password Protection Disabled (WARN) and eight RLS-enabled/no-policy tables (INFO). Review before real customer onboarding.
- Latest READY Preview found for branch `fix/copiloto-v7-ios-receipt-print` deploys commit `60ee32d0d53f8389201d11ccce22ab4a6a9904bb`, which is behind the current HEAD. No deployment for exact HEAD `b745784d6725839e9f25fab3c8ba88a434743d31` was found at checkpoint.
- Square Application ID/Secret, OAuth redirect registration, optional webhook signing/registration, owner TOTP/AAL2 enrollment, Sandbox checkout proof, physical Production Terminal pairing and receipt printer test, and iPhone E2E remain external/operational gates.
- Live payments remain disabled. No merge or Production deployment is authorized by this implementation checkpoint.

For the complete project-wide connector inventory, deployment evidence, migration list, security follow-ups, next actions and new-chat handoff prompt, see [CONTINUITY-2026-11-30.md](CONTINUITY-2026-11-30.md).
