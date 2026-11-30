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


## Implementation update — 2026-11-30

Implemented on PR #94 branch fix/copiloto-v7-ios-receipt-print:

- Square OAuth authorization/callback with signed state and owner binding.
- AES-256-GCM encrypted access and refresh tokens. Tokens never leave server code.
- Owner-scoped RLS tables for connections, checkout attempts and receipt actions.
- Sandbox Terminal checkout creation. Production checkout is disabled unless SQUARE_LIVE_PAYMENTS_ENABLED=true.
- Server-derived fare/toll/wait amount. Client-submitted amounts are ignored.
- Active-checkout reuse, idempotency keys and a database guard preventing overlapping active checkouts for the same reservation.
- Checkout reconciliation retrieves Square's TerminalCheckout and Payment and requires COMPLETED status, exact amount, currency and location before writing paid state under owner RLS.
- Signed webhook raw-body validation and event-ID deduplication. The service role is used only to write metadata-only event IDs.
- Production device-code pairing with authenticated owner-session status polling.
- Terminal RECEIPT action for direct print and duplicate reprint. Terminal Actions are Beta; direct printing requires the Terminal printer to be enabled.
- Settings UI and PaySheet wiring.
- Synthetic tests and CI migration idempotence/RLS checks.

### Database status

Two additive migrations were applied successfully to CRM Supabase project mimgwleghecseoymgdug:
- 20261130190000_crm_square_terminal_integration
- 20261130193000_crm_square_owner_guards

Verified four new Square tables exist and RLS is enabled on each. Receipt-action records use a composite reservation/user foreign key. The checkout guard validates that all reservation IDs belong to the authenticated owner and prevents concurrent overlapping checkouts.

### Required server environment configuration (never commit values)

- SQUARE_ENVIRONMENT=sandbox
- SQUARE_APPLICATION_ID
- SQUARE_APPLICATION_SECRET
- SQUARE_OAUTH_REDIRECT_URI=https://<preview-host>/api/crm/square/callback
- SQUARE_TOKEN_ENCRYPTION_KEY (32 random bytes, Base64)
- SQUARE_OAUTH_STATE_SECRET (at least 32 random bytes, hex)
- SQUARE_SANDBOX_DEVICE_ID (Square-documented Sandbox Terminal test device ID)
- SQUARE_WEBHOOK_SIGNATURE_KEY
- SQUARE_WEBHOOK_NOTIFICATION_URL=https://<host>/api/crm/square/webhook
- CRM_SUPABASE_SERVICE_ROLE_KEY (CRM project only; metadata-only webhook event deduplication)
- SQUARE_API_VERSION=2026-11-18
- SQUARE_LIVE_PAYMENTS_ENABLED=false (must remain false during implementation and Sandbox QA)

Register the OAuth redirect URL and webhook URL in Square Developer Console. Subscribe to terminal.checkout.created, terminal.checkout.updated, terminal.action.created, terminal.action.updated, device.code.paired and oauth.authorization.revoked.

Generate secrets outside source control, for example openssl rand -base64 32 for the AES key and openssl rand -hex 32 for OAuth state. Configure them only as server-side environment variables. Never paste them into chat or commit them.

### Remaining verification gates

1. GitHub Actions must pass the scoped TypeScript check, Next build, Square core tests and migration/RLS tests.
2. Configure Sandbox app credentials and documented Sandbox device ID; authorize the Sandbox seller and verify success, cancellation, failed checkout, duplicate submit, mismatched amount and invalid webhook signature.
3. Configure Production OAuth and pair the vehicle Terminal using a fresh device code. Pairing itself does not charge a card.
4. Verify the Beta Terminal RECEIPT action on the actual device. Confirm printer is enabled and Terminal software is current.
5. Verify iPhone Safari receipt/reprint behavior.
6. Keep live card charges disabled until the owner separately approves activation after these checks. Deployment remains a separate later step.

The webhook service role is intentionally not used to read/decrypt Square credentials or update reservations. Authenticated owner sessions and RLS perform payment and receipt reconciliation.
