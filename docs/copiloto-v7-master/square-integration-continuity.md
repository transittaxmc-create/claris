# Claris ↔ Square — project continuity and mandatory instructions

Last verified: 2026-11-29 (America/New_York)
Repository: `transittaxmc-create/claris`
Active work: PR #88 — https://github.com/transittaxmc-create/claris/pull/88
Working branch: `feat/claris-square-customer-payments`

## Purpose

Claris is the primary operations console. Square remains the connected payment processor/customer system. Build the integration so compatible customer, invoice, payment, receipt and reconciliation operations can be managed from Claris, with clear records and categories. Do not create a disconnected parallel workflow.

## Non-negotiable environment boundaries

1. The only Supabase project for this new CRM is `mimgwleghecseoymgdug`.
2. Never connect this work to or modify the legacy finance/Island City Transit database `zrcnpmipdhpjdjkfrrgt`.
3. Do not apply staged migrations to any live database without a separate explicit approval.
4. Use Square Sandbox for all development and integration tests. No real charges, refunds, customer communications, or live OAuth connection during development.
5. Never claim a feature is complete, deployed, tested, or connected unless repository, CI, provider Sandbox, and runtime evidence actually verify that claim.
6. Continue on the existing PR #88 branch unless the owner explicitly approves a different branch. Do not merge the PR or deploy to production as part of implementation.

## Security requirements

- Payment creation and all payment status/provider-field updates must be server-only. The browser must never be able to mark a payment approved/completed, choose Square IDs, or write provider response data.
- Authenticated users may read only their own payment ledger rows. Enforce tenant ownership in RLS and with composite foreign keys for client/reservation relationships.
- OAuth access/refresh tokens and Square secrets belong only in server-side encrypted secret storage/environment secrets. Never expose them to client bundles or browser responses.
- Never store PAN, CVV, raw card data, or full unfiltered Square payloads. Persist only allowlisted non-sensitive fields.
- Card-on-file requires explicit buyer consent and Square's supported secure card flow. Claris must not collect or proxy raw card credentials.
- Use idempotency keys for every Square payment mutation; handle retries and duplicate webhooks safely.
- Verify webhook signatures before processing. Make webhook handlers idempotent and reconcile provider state against the server-side ledger.
- Enforce tenant isolation for customer links, reservations, invoices, receipts, payments and webhook processing.
- Keep audit events for sensitive actions without logging secrets or card data.

## Product scope

1. Customer linking: create/search/upsert Square Customer records from Claris profiles, preserve owner mapping and sync status.
2. Payments: cash and card flows, Square Orders/Payments as appropriate, idempotent server-side requests, explicit states and failure handling.
3. Cards on file: only through Square Cards API/secure buyer-consent flow; no PAN/CVV in Claris.
4. Receipts: print/text/email choice, truthful status, and sandbox-only sending tests. Never say a receipt was sent/printed unless confirmed by the actual channel.
5. Webhooks: signature verification, deduplication, event persistence/reconciliation and safe retry.
6. UI: connect the existing Claris customer/booking/charge workflows; keep Square operations organized inside Claris and clearly show sync/payment state.
7. Invoices/documents: investigate Square-supported invoice capabilities and expose supported operations from Claris without pretending unsupported actions exist.

## Current verified state

- PR #88 is open, draft, unmerged, and targets `main`.
- Original PR head before this continuation: `28601e6ca3464cefe4d52a095c1c568980c8f50d`.
- Original migration staged customer Square IDs and a separate payment ledger.
- Security review found authenticated INSERT/UPDATE grants and policies on the payment ledger, allowing browser-side payment-state forgery; the original foreign keys also did not prove client/reservation ownership matched the payment owner.
- Follow-up migration added on this branch: `supabase/migrations/20261129020000_claris_square_payment_security.sql`.
- Follow-up commit: `5900f24eb268f7d98916c75a1a284c1577b42653`.
- The follow-up migration is staged in GitHub only. It has NOT been applied to Supabase.
- No Square credentials, OAuth connection, live payments, or live customer communications are configured or authorized by this work.

## Next implementation sequence

1. Review and test both staged SQL migrations, including PostgreSQL compatibility and RLS/tenant-isolation cases.
2. Inspect the current auth/session and API route conventions in this repository before writing Square endpoints.
3. Implement server-only Square configuration, OAuth/token lifecycle and Sandbox client; never expose credentials to client code.
4. Implement customer search/upsert and owner-safe Square customer linking.
5. Implement server-only cash/card payment creation, idempotency, allowlisted persistence and safe status transitions.
6. Implement signed webhook verification and idempotent reconciliation.
7. Implement receipt handling and UI wiring against existing Claris screens.
8. Add automated tests for cross-tenant access, forged status writes, duplicate requests/webhooks, failure/retry behavior and secret redaction.
9. Verify build/tests/CI and Sandbox behavior. Update this document and Copiloto → How This Works with exact commit SHAs, evidence, gaps and next action after each meaningful stage.

## Handoff rule for every new chat

Resume from PR #88 and this document. First fetch the current PR, branch head, changed files, CI status and current versions of these instructions. Never assume the SHAs above are still current. Then continue with the next incomplete step without asking the owner to repeat these rules. Do not merge, apply migrations, deploy, enable live Square, charge/refund, or send real communications without fresh explicit approval.

## Progress checkpoint — 2026-11-28

Tested implementation checkpoint: `3539b9634a5dba748e2be1af4925c8aba0e5a41f` (subsequent commits updated continuity documentation only).
PR #88 remains open, draft, unmerged. Seven implementation files were changed before the documentation-only checkpoint commits.

### Work committed
- Security hardening migration: `20261129020000_claris_square_payment_security.sql`.
- Static regression suite: `tests/square-payment-security.test.mjs` (six checks).
- Package command: `npm run test:square-security`.
- GitHub Actions workflow: `.github/workflows/square-payment-security.yml`.
- This continuity file and the Copiloto → How This Works §29 have been updated.

### Verification evidence
- GitHub Actions `Square payment security tests`: SUCCESS, run #2.
- GitHub Actions `CRM synthetic push validation`: SUCCESS, run #22.
- The four Vercel contexts (`copiloto-v7-review`, `claris-lime`, `deploy`, `claris`) report failure with a `build-rate-limit` upgrade URL. Treat these as blocked by the Vercel build limit; they are not green and do not prove a code build succeeded.
- No migration has been applied to Supabase. No Square credentials or Sandbox OAuth connection have been configured. No live payment or communication has occurred.

### Current technical decision
Use Square OAuth PKCE rather than a browser-held token or a shared plaintext token. Square's current official documentation states PKCE token refresh tokens are single-use and expire after 90 days; refresh must therefore rotate and persist the newly returned refresh token safely. Store encrypted token material in a separate service-role-only connection table, never in `crm_square_payments` or client-visible rows. OAuth state and PKCE verifier must be protected with short-lived HttpOnly cookies and validated on callback. Use only the least-privilege scopes actually needed.

Official Square references reviewed:
- https://developer.squareup.com/docs/oauth-api/overview
- https://developer.squareup.com/docs/oauth-api/square-permissions
- https://developer.squareup.com/docs/oauth-api/receive-and-manage-tokens
- https://developer.squareup.com/docs/webhooks/step3validate
- https://developer.squareup.com/docs/payments-api/take-payments

### Next action
Continue by reviewing exact current Square scope names and payment/webhook request contracts, then implement a dedicated encrypted `crm_square_connections` table migration and server-only OAuth PKCE routes. Before writing privileged database code, inspect existing environment-variable names and preserve per-request user authentication using `auth.getClaims()`. Never configure or expose a secret key in a `NEXT_PUBLIC_*` variable. Keep all work on this PR branch and update this checkpoint after each verified stage.


## Progress checkpoint — Square OAuth PKCE foundation (2026-11-28)

Latest implementation commit: `e737af063b99d550c13eb17a9ac4749063f7687a`.
PR #88 remains open, draft and unmerged. The branch now contains 13 changed files.

### Implemented in GitHub
- Added staged migration `20261129030000_claris_square_oauth_connections.sql` for a private per-user Square connection vault. RLS is enabled; anon/authenticated have no table privileges; only `service_role` has database access. Tokens are stored only as encrypted ciphertext, IV and authentication tag.
- Added `lib/crm/supabase-admin.ts`, a server-only privileged CRM client. It requires `CRM_SUPABASE_SERVICE_ROLE_KEY` and hard-rejects any Supabase hostname except `mimgwleghecseoymgdug.supabase.co`, preventing accidental use of legacy finance.
- Added `lib/square/oauth.ts` with Sandbox-only host configuration, allowlisted scopes, PKCE S256 generation and AES-256-GCM token encryption with per-user associated data.
- Added authenticated routes `GET /api/square/connect` and `GET /api/square/callback`. Connect verifies Supabase claims, stores short-lived HttpOnly/SameSite=Lax state and verifier cookies, and redirects to Square Sandbox. Callback checks state in constant time, exchanges the authorization code server-side, encrypts tokens, and stores them through the CRM-only admin client. Tokens are never returned to the browser.
- Redirect URI must be HTTPS outside local development and must use `/api/square/callback`.
- Added seven static OAuth security regression tests and wired them with payment security tests into GitHub Actions.

### Required server environment configuration — NOT SET/VERIFIED
- `CRM_SUPABASE_SERVICE_ROLE_KEY`: service-role key for CRM project `mimgwleghecseoymgdug` only; server-only, never NEXT_PUBLIC.
- `SQUARE_ENVIRONMENT=sandbox`.
- `SQUARE_SANDBOX_APPLICATION_ID`: Sandbox Application ID from Square Developer Dashboard.
- `SQUARE_SANDBOX_REDIRECT_URI`: exact HTTPS callback URL ending in `/api/square/callback`, registered in Square Sandbox OAuth settings.
- `SQUARE_TOKEN_ENCRYPTION_KEY`: base64-encoded cryptographically random 32-byte key, server-only.
- Existing `NEXT_PUBLIC_CRM_SUPABASE_URL` and publishable key remain the user-session client configuration. Do not substitute finance project credentials.
- No secrets were added to GitHub. No Vercel environment variables were changed. OAuth has NOT been connected or end-to-end tested.

### Square documentation basis
- Sandbox authorization and token hosts use `connect.squareupsandbox.com`.
- Requested scopes are limited to `CUSTOMERS_READ`, `CUSTOMERS_WRITE`, `MERCHANT_PROFILE_READ`, `PAYMENTS_READ`, `PAYMENTS_WRITE`.
- PKCE token exchange sends `client_id`, `grant_type=authorization_code`, `code`, `code_verifier` and the registered `redirect_uri`.
- Access tokens expire after 30 days. PKCE refresh tokens are single-use and expire after 90 days; refresh rotation must be implemented before any long-lived connection is relied on.
- Official reference: https://developer.squareup.com/reference/square/o-auth-api/obtain-token
- Official reference: https://developer.squareup.com/docs/oauth-api/create-urls-for-square-authorization
- Official reference: https://developer.squareup.com/docs/oauth-api/square-permissions

### CI at checkpoint
- GitHub Actions run #19 (`Square payment and OAuth security tests`) and run #33 (`CRM synthetic push validation`) were in progress at the time of this checkpoint; re-fetch before claiming a result.
- Vercel contexts still report `build-rate-limit`; not green.
- No Supabase migration applied; no Sandbox OAuth connection; no real Square operation.

### Next actions
1. Wait for and inspect the current GitHub Actions runs; fix any failing tests.
2. Add a safe token decrypt/refresh service that handles Square PKCE single-use refresh-token rotation without concurrent refresh races.
3. Add a connection-status/disconnect server route and a UI entry point only after auth and secret configuration are in place.
4. Add customer search/upsert with tenant-safe Square customer mapping.
5. Continue payments, signed webhooks, receipts and UI integration.
6. Update this document and How This Works after every verified stage.


## Progress checkpoint — PKCE refresh-token rotation (2026-11-28)

Implementation commit containing token refresh and regression coverage: `106b0272369101faef9d4cb73679533136a92987`.
Latest branch/PR head at the time of this documentation update: `106b0272369101faef9d4cb73679533136a92987` (verify live head before resuming).

### Added
- `lib/square/token-service.ts`: server-only helper to return a Sandbox access token to trusted backend code. It decrypts the stored AES-GCM token pair, reuses access tokens with more than five minutes remaining, and refreshes expired/near-expiry access tokens.
- PKCE refresh-token rotation uses a database lease (`refresh_lock_id`, `refresh_lock_until`) to serialize concurrent refresh attempts across server instances. It submits the old refresh token once, encrypts the newly returned access/refresh pair, persists the new access expiry and advances the 90-day refresh expiry.
- Lease acquisition uses atomic conditional updates for an unlocked or expired lease; refresh requests have a 20-second timeout. Invalid-grant responses mark the connection `reauth_required`.
- Migration `20261129030000_claris_square_oauth_connections.sql` now includes the refresh lease fields. Still staged only.

### CI evidence
- GitHub Actions `Square payment and OAuth security tests`, run #28, for commit `106b0272369101faef9d4cb73679533136a92987`: SUCCESS. The workflow's test step completed successfully.
- The earlier OAuth-only run #22 also passed, but run #28 is the relevant later verification for refresh-token rotation.
- Vercel remains blocked by `build-rate-limit`; no successful Vercel build/deployment is claimed.
- Re-fetch CRM synthetic push validation separately before claiming its latest status.

### Remaining blockers / not done
- Required server secrets are still not configured/verified: `CRM_SUPABASE_SERVICE_ROLE_KEY` (CRM project only), `SQUARE_SANDBOX_APPLICATION_ID`, `SQUARE_SANDBOX_REDIRECT_URI`, `SQUARE_TOKEN_ENCRYPTION_KEY`, and `SQUARE_ENVIRONMENT=sandbox`.
- No migration applied, no OAuth seller authorization performed, and no Sandbox API call verified end-to-end.
- No UI connect/status/disconnect screen, customer sync, payments, webhooks or receipts yet.
- Do not enable live mode. Keep Square host hard-pinned to Sandbox.

### Next action
Build a secure connection status/disconnect flow and then customer search/upsert. Before any OAuth test, configure the above secrets only in the server-side environment for the CRM project and register the exact Sandbox redirect URL. Never paste secrets into chat or commit them.


## Progress checkpoint — Square customer linking backend (2026-11-28)

Implementation commit for the customer sync endpoint and tests: `d4044bdd7944ae0592ae49a400bdd99fa26f8baa`.
Latest branch head after the package/test command update: `f1c7154a38f3c9b97b93199a163eb85fa08edfbb` (documentation updates may advance it; always refresh).

### Added
- Migration `20261129040000_claris_square_customer_link_guard.sql` adds a database trigger that prevents authenticated browser sessions from setting or changing `square_customer_id`, `square_sync_state`, or `square_synced_at`. Only `service_role` writes can change those fields.
- `lib/square/customer-sync.ts` uses the authenticated caller's CRM user ID, a server-only Square Sandbox access token, exact email/phone searches, and a stable idempotency key for customer creation. If more than one Square profile matches, it refuses to guess and returns `multiple_matches`.
- `POST /api/square/customers/sync` accepts only a Claris client UUID. It reads the actual customer fields through the cookie-backed Supabase session/RLS, never accepts customer details or user ID from the request body, and returns only the Square customer ID and outcome.
- Square REST requests use API version `2026-11-18`, Sandbox-only host and no-store behavior.
- Added five customer-sync security regression tests. The Square workflow now runs payment, OAuth and customer-link tests through `npm run test:square`.

### Verification
- GitHub Actions `Square payment and OAuth security tests`, run #38, for commit `d4044bdd7944ae0592ae49a400bdd99fa26f8baa`: SUCCESS.
- A later pull-request run #37 for the customer API route at commit `cc71d42b2e3956526f7f1bdc59557d2b9b79bf35`: SUCCESS.
- Vercel remains blocked by `build-rate-limit`; no build/deployment success is claimed.
- CRM synthetic validation run #39 for the previous documentation checkpoint was in progress; re-check current state before claiming it passed.

### Not yet verified / remaining work
- No server secrets configured, no migration applied, no Square OAuth session established, and no live or Sandbox customer sync executed end-to-end.
- The sync backend links an existing exact match or creates a new Square customer. It does not yet update the fields of an already-linked Square customer; that needs a separate version-aware UpdateCustomer flow.
- UI entry point, status/disconnect UI, receipt workflow, payments and signed webhook processing are still pending.

### Next action
Add the connection status API/UI, then version-aware customer update behavior and end-to-end Sandbox tests after secrets are safely configured. Keep all operations behind authenticated CRM ownership and server-only service-role writes.


## Progress checkpoint — Customer sync API and browser-forgery guard (2026-11-28)

Implementation commit for the current customer-sync work: `d4044bdd7944ae0592ae49a400bdd99fa26f8baa`.
Latest PR head before this documentation checkpoint: `4d147f137c1c5f6a0a25d98391a7ec8229c8750c`.
PR #88 remains open, draft, unmerged. 18 changed files.

### Current implementation scope
- Four staged migrations: customer/payment foundation, payment security hardening, OAuth encrypted connection vault + refresh lease fields, and server-only Square customer-link guard.
- Server-only CRM admin client pinned to `mimgwleghecseoymgdug.supabase.co`.
- Sandbox-only OAuth PKCE connect/callback, AES-256-GCM token encryption/decryption and serialized single-use refresh-token rotation.
- `POST /api/square/customers/sync`: accepts only a CRM client UUID, reads actual data through the authenticated RLS session, searches exact email and phone in Square Sandbox, refuses ambiguous matches, and creates with a stable idempotency key.
- Database trigger blocks authenticated browser sessions from setting or changing Square linkage ID/status fields.
- No UI wiring yet.

### Latest CI evidence
- GitHub Actions `Square payment and OAuth security tests`, run #42, latest PR head `4d147f137c1c5f6a0a25d98391a7ec8229c8750c`: SUCCESS.
- GitHub Actions `CRM synthetic push validation`, run #45: synthetic endpoint test job SUCCESS; Next.js source build job was still IN PROGRESS at last check. Re-check before claiming full build success.
- Earlier CRM synthetic validation run #44 for commit `f1c7154a38f3c9b97b93199a163eb85fa08edfbb`: SUCCESS.
- Vercel preview/deploy checks still fail due platform `build-rate-limit`; no Vercel deployment success is claimed.

### Still blocked / not verified
- No required secrets configured or verified: `CRM_SUPABASE_SERVICE_ROLE_KEY`, `SQUARE_SANDBOX_APPLICATION_ID`, `SQUARE_SANDBOX_REDIRECT_URI`, `SQUARE_TOKEN_ENCRYPTION_KEY`, `SQUARE_ENVIRONMENT=sandbox`.
- No migration applied; no OAuth handshake or customer sync executed against Square Sandbox.
- No UI connect/status/disconnect, version-aware Square customer update, payments, receipts or webhooks yet.
- No production or live Square activity.

### Next action
Verify the current Next.js source build result. Then add the connection status UI and version-aware update of an already-linked Square Customer. Only after approved server secrets and the registered Sandbox callback are configured should the OAuth/customer flow be tested end-to-end in Sandbox.


## Progress checkpoint — Square connection and customer UI wiring (2026-11-28)

Implementation commit for current UI work: `b9e88047dd3165f6dc296e151509a2d20a58a738`.
Latest PR head before this documentation update: `b9e88047dd3165f6dc296e151509a2d20a58a738`.

### Added
- `GET /api/square/status`: authenticated CRM-only status endpoint. It reports Sandbox readiness, connection status, merchant ID, authorized scopes and token expiry timestamps. It never returns encrypted or plaintext tokens.
- `components/copiloto/crm/square-panel.tsx`: bilingual Square Sandbox connection card in CRM Settings. It displays configuration readiness, connected state and safe metadata; it only starts OAuth through `/api/square/connect`.
- `components/copiloto/crm/ajustes.tsx`: integrates the Square panel below the CRM cloud account card.
- `components/copiloto/crm/clientes.tsx`: adds a per-client “Sync customer to Square” action. It sends only the client UUID to the server; all customer data is re-read through authenticated CRM RLS.
- Added bilingual English/Spanish labels and four UI security regression tests. `npm run test:square` now runs payment, OAuth, customer-sync and UI checks.

### CI evidence
- GitHub Actions `Square payment and OAuth security tests`, run #52, commit `b9e88047dd3165f6dc296e151509a2d20a58a738`: SUCCESS.
- GitHub Actions `CRM synthetic push validation`, run #53: synthetic endpoint tests SUCCESS; Next.js source build was still running at the last check. Re-check before claiming full build success.
- Vercel contexts still report `build-rate-limit`; not green.
- No Sandbox credentials configured and no real OAuth/customer sync performed.

### Remaining limitations
- Connection UI does not yet offer revoke/disconnect; Square OAuth revocation needs the seller app secret and an explicit safe revoke flow.
- Customer sync links exact matches or creates new customers; version-aware update of existing Square customer profiles remains pending.
- No actual Square OAuth handshake, Sandbox customer search/create, payments, receipts or webhooks have been executed.
- Migrations remain staged and unapplied.

### Next action
Verify run #53's Next.js build. Then add version-aware updates for already-linked Square customers and proceed to the payment foundation. Keep UI status read-only regarding provider tokens and continue to require server-only credentials.


## Progress checkpoint — Version-aware Square customer updates and server-only boundaries (2026-11-28)

Implementation commit for version-aware customer update: `894466b1fb90ffe4ac04c86aecc583a6a2c7f94f`.
Server-only hardening commits: `94657d695a39506d73dad29930c0055a37bae4a3`, `396a145aa8c3a0903c8bef170cc28b37de4bfc5d`, `01f5a90c33df54a78d6d3b455ca7629e5939459b`, `f1f9136e8e5050afec1cefdd32f41bf6cc7e1c8d`.
Regression-test commit: `b3c407eecdafe6cf0b03eef3ba2f415d0f424a00`.

### Added / strengthened
- Existing linked or exact-match Square Customer profiles are now read first and updated using Square's optimistic concurrency `version` field. The code sends only changed profile fields via `PUT /v2/customers/{customer_id}`; it does not overwrite if the Square version cannot be read or the update fails.
- Added `import "server-only"` to the privileged Supabase client, OAuth/token helper, token refresh service and customer sync service. These modules cannot be imported into browser bundles.
- Added tests for version-aware updates and server-only boundaries.
- Square API docs reviewed: UpdateCustomer uses `PUT /v2/customers/{customer_id}` and recommends the current customer `version` for optimistic concurrency. Official reference: https://developer.squareup.com/reference/square/customers-api/update-customer

### CI evidence
- GitHub Actions Square security run #71 for `b3c407eecdafe6cf0b03eef3ba2f415d0f424a00`: SUCCESS.
- Earlier CRM synthetic validation run #53 for UI commit `b9e88047dd3165f6dc296e151509a2d20a58a738`: SUCCESS, including the Next.js source build with synthetic/no production credentials.
- Latest CRM synthetic validation run #61 for the server-only and version-aware update changes: synthetic endpoint tests passed; Next.js source build was still IN PROGRESS at last check. Re-check before claiming latest build success.
- Vercel preview/deploy statuses remain blocked by `build-rate-limit`.

### Not done
- No server secrets configured; no OAuth handshake or customer API calls to Square Sandbox.
- Migrations remain staged and unapplied.
- No payment, refund, receipt, webhook or live operation.

### Next action
Verify run #61's Next.js source build. Then move to the payment backend foundation with server-only CreatePayment, amount/currency validation, stable idempotency, payment ledger writes and tests that browser users cannot forge payment outcomes.


## Progress checkpoint — Square Sandbox cash/card payments and reservation safeguards (2026-11-29)

Payment implementation commits:
- Unified server payment service and card/cash request routes: `99962db226138522399686d6db0f40725b8f1428`, `0dcecf45d8d2cf3d04fe57745729315fbdb106e0`.
- Web Payments SDK card form and non-secret Sandbox app/location status: `f29f58fda994d903160dad4c5ebac39458895e17`, `01fea8781c28821f9db5e6d039f8704dcd76d9cf`.
- Reservation payment database guard: migration `20261129050000_claris_square_reservation_payment_guard.sql`.
- Duplicate/ambiguous outcome protections: `93f142f583a8cbc10150c9c82c6205eab6f05c8b`, `e584efa86a49572a4f92f3c0c224b824ae90595c`, `a342a15168f74f1388d07bc6aae9c17c167b929b`, `abd733a604b09b75e276f781bbdbec2bf2eba505`.
- Same-origin payment request checks and completed-only cash UI confirmation: `ebd511f5c2a7140314c8bc5a28e38b313e802921`, `9a91e45cccc6844be89d740762995b82f2996ea5`, `7ea3e6c5786b436b5507cbc1be7182ba462b5f89`.
- Unified payment security regression suite: `cd6865b21f464b620978e45dbe42aeda14faa5d6`; duplicate unused payment service removed in `3abcdda95383f9230fab1a44b518946a8f48d192`.

### Added
- `lib/square/payment-service.ts` creates Sandbox Payments API payments for cash and card. It calculates the amount from the owner-scoped CRM reservation in server code (fare, tolls, wait fee, and all-inclusive fare rule); the browser's amount is only a consistency check.
- Cash uses Square's `source_id: CASH` and `cash_details.buyer_supplied_money`. Card uses a one-time Web Payments SDK token and optional buyer verification token. Claris never receives or stores PAN/CVV/raw card data.
- `POST /api/square/payments/cash` and `POST /api/square/payments/create` authenticate CRM claims, read the reservation/client through RLS, reject already-paid reservations and use user-scoped idempotency.
- `components/copiloto/crm/square-card-checkout.tsx` loads the Square Sandbox Web Payments SDK, tokenizes card details in Square's hosted fields, calls `verifyBuyer`, and submits only the one-time token to the server.
- `components/copiloto/crm/sheets.tsx` connects the existing cash and card collection surfaces to the Sandbox payment routes. Cash can still be recorded locally in Claris only as a separate manual path; it is not represented as a Square payment.
- A reservation is marked paid by privileged server code only after Square returns `COMPLETED`. `APPROVED`, `PENDING`, or uncertain outcomes do not mark it paid. Network-ambiguous outcomes remain `unknown` and preserve the same idempotency attempt to avoid a second charge.
- `SQUARE_SANDBOX_LOCATION_ID` is required in the server environment. The authenticated status endpoint returns only the non-secret Sandbox application ID and location ID needed by the browser SDK.
- Migration `20261129050000_claris_square_reservation_payment_guard.sql` blocks authenticated browser clients from forging or changing Square-originated payment state on reservations.

### Verification
- GitHub Actions `Square payment and OAuth security tests`, run #138, commit `3abcdda95383f9230fab1a44b518946a8f48d192`: SUCCESS.
- GitHub Actions `Square payment and OAuth security tests`, run #137, commit `7c25d3ec7dc79950c7df92408d536776da44a844`: SUCCESS.
- GitHub Actions `CRM synthetic push validation`, run #95, commit `7c25d3ec7dc79950c7df92408d536776da44a844`: SUCCESS, including the Next.js source build with synthetic/no production credentials.
- Latest Vercel contexts remain failures due to platform `build-rate-limit`; this is not a source build pass and no deployment is claimed.
- No required Sandbox secrets are configured or verified; no live or Sandbox payment was executed end-to-end.

### Webhook implementation checkpoint (2026-11-29)
- Webhook receiver exists at `app/api/square/webhooks/route.ts`; it checks HMAC-SHA256 against the configured notification URL and exact raw body with constant-time comparison.
- Event inbox migration `20261129060000_claris_square_webhook_inbox.sql` stages a private event-ID inbox, processing locks and deduplication; raw webhook bodies are not stored.
- Processing is limited to payment.created/payment.updated, Sandbox merchant ownership, optional configured location match, matching tenant ledger, amount/currency/tender checks, and allowlisted response snapshot fields.
- Stale/out-of-order states are guarded; only verified completed events may mark an owner-scoped reservation paid.
- Static webhook regression tests are included in `tests/square-webhook-security.test.mjs`.
- GitHub Actions: Square payment/OAuth security run #166 on checkpoint `d346a2bc88099294414158f512346a488197bbc4` SUCCESS. CRM synthetic validation run #114 on the same checkpoint SUCCESS, including scoped Square type check and Next.js build. Subsequent PaySheet edits are at PR head `d34b433f5985aaed4fd703d164b0ba2ad7dbc8dd`; rerun validation on that exact head before claiming its build is verified.
- Vercel preview contexts remain blocked by platform build-rate-limit; no deployment is claimed.

### Remaining gaps
- No end-to-end Sandbox webhook test: credentials/signature key/notification URL are not configured and migrations are not applied.
- Invoice/receipt workflow remains Claris-side; no Square invoices or real SMS/email/print delivery.
- OAuth, customer-sync and payment flows have CI/source-build evidence only, not real Sandbox integration testing.
- Six Square migrations are staged and unapplied; PR #88 remains open, draft and unmerged.

### Next action
Audit webhook edge cases and add executable tests (not only static assertions) for signature generation/validation, event deduplication/lock recovery, merchant isolation, mismatched amount/currency/tender, stale state and completed-state protection. Then investigate and integrate Square invoices/receipt workflows in the existing Claris UI, remaining Sandbox-only.


## Progress checkpoint — Square Sandbox card and cash payment foundation (2026-11-28)

Implementation commit for payment backend and reservation guard: `5024548a8a540fa58bef2bc0b9d5df3d70eac43f`.
Subsequent payment UI, translation, and CI commits: `d346a2bc88099294414158f512346a488197bbc4`, `130fe0ccf501327a97c7f53247d5bf1fcdd2d0de`, `d34b433f5985aaed4fd703d164b0ba2ad7dbc8dd`, `d76ac73e7d706ed119f0a00b71a780506eedffed`.

### Added
- Migration `20261129050000_claris_square_reservation_payment_guard.sql`: authenticated browser sessions cannot forge or modify Square-originated reservation paid state; only trusted `service_role` updates it. Existing manual cash/Zelle/etc. workflows remain separate.
- `lib/square/payment-service.ts`: server-only payment service. It calculates amount from the owned reservation (fare, tolls, wait and fare-all-in rule), compares the UI preview, validates cash tender, enforces user-scoped idempotency, and sends requests only to Square Sandbox.
- Card payments accept only one-time Web Payments SDK token and optional buyer verification token. No PAN/CVV/raw card data is accepted or persisted.
- Cash payments use Square's cash source and buyer-supplied tender details.
- Only a Square `COMPLETED` response updates the CRM reservation as paid. Approved/pending/unknown statuses do not mark it paid. Provider timeouts are recorded as unknown and retain the same idempotency key to prevent duplicate charges.
- `POST /api/square/payments/create` is the authenticated card/cash API. The existing `POST /api/square/payments/cash` endpoint now wraps the same server-derived amount logic; it no longer trusts browser totals.
- `components/copiloto/crm/square-card-checkout.tsx` loads the Sandbox Web Payments SDK, tokenizes card data and runs buyer verification. PaySheet no longer simulates a Square approval.
- Existing cash sheet has a Square Sandbox recording action; its success path refreshes CRM data and does not call browser-side `markPaid`.
- Settings now shows if the Sandbox payment location ID is missing. Public app/location identifiers are returned only to the authenticated status endpoint; secrets/tokens are never returned.

### Required server environment (still NOT configured/verified)
- `CRM_SUPABASE_SERVICE_ROLE_KEY` — only for CRM Supabase project `mimgwleghecseoymgdug`, server-only.
- `SQUARE_ENVIRONMENT=sandbox`.
- `SQUARE_SANDBOX_APPLICATION_ID`.
- `SQUARE_SANDBOX_LOCATION_ID`.
- `SQUARE_SANDBOX_REDIRECT_URI` — exact HTTPS callback ending `/api/square/callback`, registered in Square Sandbox.
- `SQUARE_TOKEN_ENCRYPTION_KEY` — base64-encoded random 32-byte key, server-only.
- `SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY` — signature key configured for the Sandbox webhook subscription.
- `SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL` — exact HTTPS URL registered in Square Sandbox.
- Never paste secrets in chat or commit them.

### Verification
- GitHub Actions CRM synthetic validation run #114 for commit `d346a2bc88099294414158f512346a488197bbc4`: SUCCESS. Both synthetic endpoint tests and Next.js source build passed. The Square integration scoped TypeScript gate passed; the repository still has unrelated pre-existing TypeScript errors outside this integration scope.
- GitHub Actions Square security suite run #166 for the same commit: SUCCESS.
- Later webhook suite run #201 passed for commit `d5c7be59d325534b2c04f1fcd796f8ec9bab1559`. New executable webhook unit tests were added afterward; verify their latest CI run before treating them as green.
- Vercel remains blocked by platform `build-rate-limit`; no Vercel deployment success is claimed.

### Limitations / not done
- All six Square migrations remain staged and unapplied.
- No Square secrets configured; no OAuth handshake, Sandbox payment or customer sync executed end-to-end.
- No real payments, refunds, receipts or customer communications.
- Square group payments are intentionally not enabled yet; charge one reservation at a time.
- Receipt preference can be recorded, but actual print/text/email delivery is not implemented.
- The signed webhook receiver, private event inbox and server-side payment reconciliation are implemented in code. They have not yet been exercised end-to-end with configured Sandbox webhook secrets.

### Next action
Verify the latest CRM source build and executable webhook unit-test runs after the status-regression and cash-change checks. Then continue with Square invoice and receipt workflows, and execute Sandbox end-to-end tests only after server secrets and the webhook subscription are configured.


## Progress checkpoint — executable webhook verification and reconciliation guards (2026-11-29)

Implementation commits:
- Private webhook inbox migration: `9f568e137225466b222be727abadd613ac6c8f6c`.
- Signed webhook receiver: `5286d168103b8df4e0184b98a153ce5e9016c824`.
- Executable signature, ownership, lock-recovery, ledger-match and stale-state helpers: `92c7d14a66f37031c60e26da9be2a4da99a7cd7c`.
- Webhook route wired to the shared guards: `a640ad1f2c7d5cca47a971460df5cbdeb8616194`.
- Terminal status regression guard: `782a78776345c71ae3c2ddecd1614b73002a8c77`.
- Executable tests and CI wiring: `7820ef6ac9d9742649991d973c5722c9efcf591c`, `688952681ada928af6ce8a5b8f3202f29f8541c2`, `d8a4e28dff9bb60f0f1eac47431094e91df619d1`, `d5c7be59d325534b2c04f1fcd796f8ec9bab1559`.

### Added
- `POST /api/square/webhooks` verifies the `x-square-hmacsha256-signature` header with HMAC-SHA256 over the exact configured notification URL concatenated with the raw request body. It uses constant-time comparison and rejects oversized or malformed requests.
- Required server-only webhook configuration: `SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY`, `SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL`, and `SQUARE_SANDBOX_LOCATION_ID`. The notification URL must be the exact HTTPS URL registered for the Square Sandbox webhook subscription.
- `lib/square/webhook-security.ts` contains pure executable guards for signature validation, one-owner merchant resolution, event lock/recovery, amount/currency/tender/location matching and monotonic payment-state transitions.
- Migration `20261129060000_claris_square_webhook_inbox.sql` creates a private service-role-only event inbox with unique event IDs, processing leases and retry state. It stores allowlisted event metadata only; no raw webhook body, card data or credentials.
- Receiver handles only `payment.created` and `payment.updated`, maps the signed merchant ID to exactly one Sandbox CRM owner, checks the configured Sandbox location and matches the payment's `reference_id` to the Claris payment-ledger row.
- Reconciliation verifies amount, currency and CASH/CARD tender against the owner-scoped ledger. It rejects stale events and terminal-state regressions. Only a verified `COMPLETED` payment can mark its matching reservation paid; an already-paid reservation with a different payment reference is not overwritten.
- `tests/square-webhook-executable.test.ts` executes real HMAC generation/verification and tests duplicate/lease handling, merchant ownership, payload matching and stale/terminal status rules. Static route/migration regression tests remain in `tests/square-webhook-security.test.mjs`.

### Verification
- GitHub Actions `Square payment and OAuth security tests`, run #201, commit `d5c7be59d325534b2c04f1fcd796f8ec9bab1559`: SUCCESS, including executable webhook tests.
- CRM synthetic validation run #134 for the same commit: synthetic endpoint tests SUCCESS; scoped Square TypeScript check SUCCESS; Next.js build was still IN PROGRESS at the last check. Re-fetch before claiming the build passed.
- Earlier full Next.js source build and scoped Square type-check passed in CRM validation run #114 on checkpoint `d346a2bc88099294414158f512346a488197bbc4`; that is earlier evidence, not a substitute for the current-head build.
- Vercel preview/deploy contexts remain blocked by platform `build-rate-limit`; no Vercel deployment is claimed.

### Still not configured or executed
- No webhook signature key, registered Sandbox webhook subscription or notification URL has been configured/verified.
- No end-to-end webhook delivery or Sandbox payment has been executed.
- All six Square migrations (`20261129010000` through `20261129060000`) remain staged and unapplied. PR #88 remains open, draft and unmerged.
- No Square invoices, actual receipt delivery, SMS/email/print, live payments, refunds or production actions.

### Next action
Complete and verify CRM validation run #134 on the exact current head. Then implement Square invoice and receipt retrieval/management in the existing Claris screens, keeping receipt delivery disabled until an explicit Sandbox test path is configured. Before any end-to-end webhook/payment test, configure the server-only Sandbox credentials and register the exact notification URL in Square Developer Dashboard. Never apply migrations, merge, deploy or enable live mode without fresh explicit approval.


## Latest webhook hardening checkpoint — 2026-11-29

Latest verified code checkpoint: `713a0fbd9423fc7b77fab3c1c4b78275c0a96feb`.

- The pure webhook guards now live in `lib/square/webhook-security.mjs` (JSDoc typed JavaScript), shared by the route and executable tests.
- Merchant resolution now considers only currently `connected` Sandbox seller connections; zero or multiple matches are ignored rather than guessed.
- Webhook reconciliation requires the configured Sandbox location and validates amount, currency, source type, buyer-supplied cash tender and returned cash change against the ledger.
- Payment status is monotonic: a lower-ranked status is ignored even if Square supplies a newer or missing timestamp; terminal statuses cannot transition to a different terminal status.
- `tests/square-webhook-executable.test.ts` covers HMAC, event deduplication/lease recovery, merchant ownership, cash/card payload matching and status ordering. `tests/square-webhook-unit.test.mjs` adds explicit cash tender/change and timestamp-regression cases. Both run through `npm run test:square-webhook`; static route/migration tests remain enabled.
- GitHub Actions Square security run #232 for commit `713a0fbd9423fc7b77fab3c1c4b78275c0a96feb`: SUCCESS.
- CRM synthetic validation run #149 for the same commit: synthetic endpoint tests SUCCESS; scoped Square TypeScript gate and Next.js build were still running at the last check. Re-fetch before claiming build success.
- The earlier checkpoint's reference to `webhook-security.ts` is superseded by `webhook-security.mjs`. The older run #201 is historical; use the latest run numbers above when resuming.
- No webhook secret, registered Sandbox webhook subscription or location configuration has been verified. No end-to-end Sandbox webhook/payment has run. All six migrations remain staged and unapplied. Vercel remains blocked by `build-rate-limit`.

### Next action
Verify CRM validation run #149 on the exact head. Then continue Square invoice and receipt retrieval/management in Claris, with actual print/SMS/email delivery disabled until a controlled Sandbox test is authorized. Do not merge, deploy, apply migrations or enable live Square.


## Exact-head CI verification — 2026-11-29

Latest verified PR head: `5f741bfda6a89f5496b42607579eeec0e7ddccab`.
PR #88 remains open, draft and unmerged.

- Square security suite run #235 on this exact head: SUCCESS.
- CRM synthetic validation run #151 on this exact head: SUCCESS. Both synthetic endpoint tests and the scoped Square TypeScript gate passed, and the Next.js production source build passed with synthetic/no production credentials.
- All six Square migrations remain staged and unapplied.
- Vercel preview/deploy contexts still fail only with the platform `build-rate-limit` URL; no Vercel deployment is claimed.
- No Square secrets or Sandbox OAuth/webhook configuration have been verified. No end-to-end Square customer sync, payment or webhook delivery has occurred.
- Continue with invoice read/create-draft capability and receipt retrieval in Claris. Keep invoice publishing and receipt delivery disabled until controlled Sandbox verification. Preserve all environment and approval boundaries above.


## Concurrency audit — webhook ledger CAS (2026-11-29)

- Freshly refreshed PR head was `5f741bfda6a89f5496b42607579eeec0e7ddccab`; inspection identified that inbox locks are per event ID, so separate events for the same Square payment can race while reading/updating the ledger.
- Added optimistic compare-and-swap to webhook ledger reconciliation in commit `0dd24533f0da633e85baae36511bd01d9ea12366`: the update is conditional on the previously read ledger status and `square_response` snapshot. The update returns the row; if no row is returned, the competing handler is treated as a race loser, does not proceed to update reservation state from its stale read, and returns HTTP 202 retryable after marking its inbox event failed with `payment_ledger_race`.
- Added a regression assertion to `tests/square-webhook-security.test.mjs` in commit `aa0a514a67cead52415b6a505bcf88b01e020c13` for both snapshot/status CAS filters and the retry path.
- Important limitations: this is optimistic concurrency control at the ledger write, not a full transaction covering ledger plus reservation. Sandbox/database-backed concurrency tests have not been executed. Validate JSON equality filters against Supabase/PostgREST in a test environment; if this CAS query is unsupported or reservation-side atomicity is insufficient, the next step is a database RPC/transactional reconciler. Do not claim end-to-end atomicity.
- No migrations applied, no payments performed, no merge or deployment.
- Next: verify exact-head CI, inspect CAS query behavior, then implement a transactional ledger/reservation reconciliation RPC if testing indicates reservation consistency needs atomicity. Keep invoices/receipts pending.


## Exact-head checkpoint — invoice security regression repair (2026-11-29)

- PR #88 head before fix `528d467a8a0bf82396836ffaae0d65dbe8a26e49` failed Square suite run #262: 5/6 invoice/receipt tests passed; the failing assertion required explicit `.eq("environment", "sandbox")` in invoice connection lookup. The implementation had checked `connection.environment !== "sandbox"` after fetching; this was safe but test-required explicit database filtering.
- Fix committed `51771837f67c3e8745ac6f91ff3e25f6a62a3c4b`: invoice route now filters both owner and Sandbox environment at query time. This is a defensive improvement and resolves the test expectation without broadening access.
- Exact-head CI for the fix has not yet been observed; refresh and verify.
- Remaining webhook concurrency gap remains: ledger CAS is not transactional with reservation. No DB RPC/transaction testing yet.
- No migrations applied, no real or Sandbox payment executed, no merge/deployment; CRM project remains `mimgwleghecseoymgdug` only.


## Progress checkpoint — read-only Square invoices and receipt retrieval (2026-11-29)

Implementation checkpoint verified by GitHub Actions at commit `8015bc1e9bf505ddf9cef086e2db429c80d0e343`.

### Added
- OAuth requests the least-privilege `INVOICES_READ` scope. Existing Square connections without this scope are prompted in CRM Settings to reconnect and approve invoice read access.
- `GET /api/square/invoices` lists invoices for the configured Sandbox location, paginates with Square's cursor, and returns only allowlisted invoice metadata and the hosted Square invoice URL.
- The existing `SquareInvoicesPanel` is integrated into the CRM Charges workspace. It supports refresh, pagination and opening the Square-hosted invoice page; it does not create, publish or send invoices.
- `GET /api/square/payments/receipt?paymentId=...` first verifies that the requested Square payment exists in the authenticated user's CRM ledger and is completed. It then retrieves the Square Payment, checks the ledger reference, amount, currency, tender and configured Sandbox location, and stores only a safe receipt snapshot/URL.
- `SquareReceiptButton` is shown for Square-paid reservations in Charges. It retrieves and opens the receipt URL only; no email, SMS, print or other delivery is initiated.
- Invoice/receipt security regression tests are included in `npm run test:square`.

### Verification
- GitHub Actions `Square payment and OAuth security tests`, run #268, commit `8015bc1e9bf505ddf9cef086e2db429c80d0e343`: SUCCESS.
- GitHub Actions `CRM synthetic push validation`, run #172, same commit: SUCCESS. Synthetic endpoint tests, scoped Square TypeScript check and Next.js source build all passed with no production credentials.
- Vercel preview/deploy contexts remain subject to the platform `build-rate-limit`; no Vercel deployment is claimed.

### Remaining gaps
- Invoice list/detail is read-only. Draft invoice creation, order creation, invoice update, publish/send and reconciliation with the existing Claris reservation/client workflows are not implemented.
- Receipt retrieval is implemented, but receipt delivery through Square or any SMS/email/print channel is intentionally not implemented.
- No OAuth reconnection for `INVOICES_READ`, Sandbox invoice list or receipt retrieval has been tested end-to-end because the required server-only Sandbox credentials are not configured.
- All six Square migrations remain staged and unapplied; PR #88 remains open, draft and unmerged.

### Next action
Implement controlled Sandbox draft invoice creation from an owner-scoped Claris reservation. First inspect the reservation-to-order line-item mapping, request the minimum additional OAuth scopes (`ORDERS_WRITE` and `INVOICES_WRITE` only when needed), create a Square Order and an unpublished Invoice, and persist the Square order/invoice IDs in a tenant-safe ledger. Do not call PublishInvoice or send any invoice. Add idempotency and tests for duplicate draft creation, amount reconciliation, customer mapping and cross-tenant isolation.


## Invoice and receipt retrieval checkpoint — 2026-11-29

Implementation checkpoint: `dde4f7606f8012bfa0b6110fcf39ce0bd6d8211d`.

- `GET /api/square/invoices` lists the connected user's Sandbox invoices with pagination and requires the `INVOICES_READ` OAuth scope. Only allowlisted invoice fields are returned; hosted invoice URLs are restricted to HTTPS Square domains.
- `SquareInvoicesPanel` is now visible in the Claris Charges workspace, with refresh and load-more controls. It is read-only: no invoice publish/send action exists.
- `GET /api/square/payments/receipt?paymentId=...` first proves the payment belongs to the authenticated user's CRM ledger and is completed, then retrieves the Square payment, validates its reference/amount/currency/source/location and stores only a safe receipt snapshot.
- Receipt URLs are accepted only over HTTPS from Square domains (`squareup.com` / `square.site`). `SquareReceiptButton` is now available beside Square-originated payments in Claris payment history.
- Receipt lookup reports `delivery: not_sent`; it does not send email/SMS or print. Receipt status may be available/not_available only; delivery is not implemented.
- GitHub Actions Square security suite run #276 on this checkpoint: SUCCESS, including invoice and receipt regression tests.
- CRM synthetic validation run #178: synthetic endpoint tests passed; Next.js source build was still running at last check. Re-check before claiming the build succeeded.
- All six migrations remain staged and unapplied. No Square secrets or end-to-end Sandbox invoice/receipt operations have been configured or executed. Vercel remains blocked by `build-rate-limit`.

### Next action
Verify CRM validation run #178. Then plan draft invoice creation with explicit Square Orders/Invoices scopes and server-only idempotency. Keep invoice publishing, receipt delivery, SMS/email and print disabled until a controlled Sandbox test is authorized.


## Transactional reconciliation hardening — 2026-11-29

- Migration `20261129070000_claris_square_payment_reconcile_rpc.sql` already existed staged in PR #88, providing a service-role-only RPC with row locks (`FOR UPDATE`) on owner-scoped payment ledger and reservation, CAS snapshot/status checking and idempotent retry.
- Wired webhook route to `crm_square_reconcile_payment` for ledger/reservation reconciliation, replacing the route-level CAS followed by separate reservation writes. Stale completed-event reservation repair also routes through this transactional RPC instead of direct reservation update.
- Updated `tests/square-webhook-security.test.mjs` to assert RPC wiring, owner/row locking, service-only execution and retry handling.
- This is code/migration staged only. Tests on the exact latest head have not yet been verified. No database migration applied, no Sandbox payment/webhook executed, no merge/deploy.
- Next verify latest CI exact head, including tests and scoped type/build. Then evaluate RPC behavior in a controlled database test using synthetic fixtures, before requesting approval to apply migrations.


## Progress checkpoint — transactional webhook reconciliation and PostgreSQL integration test (2026-11-29)

Implementation commits:
- Transactional RPC migration: `2080e3202de2c5844ace9cd0a2516d54b4133634`.
- Webhook route uses the transactional RPC for normal reconciliation and stale completed-event repair: `c750d53838ddd7b902061be32ee8c22503de023a` and subsequent branch head.
- RPC security/regression test updates: `32659fc6a0eff251294de27a8c71626a45134ea5`, `de72126e7f30c4b56cc0bf87b3a819e37590af06`, `a175bf2ec1f79670183fad437d59fabdc1bd1c6a`.
- Disposable PostgreSQL bootstrap and transactional SQL test: `6693adec5d3384dd3f20a9c2947514313397a5e1`, `24b08dc2e19fdedb4567d4b0b923d5f6f9173551`.
- PostgreSQL CI workflow: `cbf399fcf2e28a25dde9d790f998a69b4b3fe3f6`.

### Added
- Migration `20261129070000_claris_square_payment_reconcile_rpc.sql` adds service-role-only `crm_square_reconcile_payment`. It locks the owner-matched payment ledger row and reservation row with `FOR UPDATE`, validates a compare-and-swap snapshot, updates the ledger and reservation in one PostgreSQL transaction, and supports idempotent replay after a prior commit.
- The webhook route now calls this RPC for both normal signed payment reconciliation and retries of stale completed events. If a competing event already committed the same completed payment, the RPC re-runs reservation reconciliation without overwriting a newer payment snapshot. A race or conflict remains retryable (HTTP 202); no reservation is updated from an unverified or stale ledger read.
- Added a disposable PostgreSQL 16 integration test harness. It creates only synthetic auth/users, CRM payment and reservation tables, then applies migration 70000 and verifies initial atomic reconciliation, idempotent replay, stale compare-and-swap rejection, cross-tenant isolation, service-role execute restrictions, and rollback of the ledger write when the reservation update is forced to fail.
- The PostgreSQL test runs in a dedicated GitHub Actions workflow and does not connect to the real CRM Supabase project.

### Verification
- Square security suite run #300, commit `24b08dc2e19fdedb4567d4b0b923d5f6f9173551`: SUCCESS.
- CRM synthetic validation run #192, same commit: SUCCESS, including synthetic endpoint tests, scoped Square TypeScript check and Next.js source build with no production credentials.
- Disposable PostgreSQL workflow runs #1 (push) and #2 (pull request), commit `cbf399fcf2e28a25dde9d790f998a69b4b3fe3f6`: SUCCESS. The migration applied to the disposable PostgreSQL service and all transactional SQL assertions passed.
- Vercel preview/deploy contexts remain failures due to platform `build-rate-limit`; no deployment is claimed.

### Remaining gaps
- Migration 70000 and the other six Square migrations remain staged and unapplied to CRM Supabase. The PostgreSQL test uses a synthetic schema and does not establish that the migration has been applied to or tested against the actual CRM project.
- No Square OAuth handshake, Sandbox payment, webhook delivery, invoice read or receipt retrieval has been executed end-to-end; required Sandbox secrets and webhook subscription are not configured.
- Invoice list and receipt retrieval remain read-only; draft invoice creation and publish/send are not implemented. No SMS/email/print receipt delivery.

### Next action
Proceed with controlled Sandbox draft invoice creation from an owner-scoped Claris reservation. Confirm the reservation-to-order line-item mapping, request only `ORDERS_WRITE` and `INVOICES_WRITE` when required, create a Square Order and an unpublished Invoice, and persist their IDs with idempotency and tenant isolation. Do not call PublishInvoice or send an invoice. Add duplicate-draft, amount-reconciliation, customer-mapping and cross-tenant tests. Keep all seven migrations staged pending explicit approval.


## Exact-head hardening checkpoint — 50976d17ec4a

- PR #88 remains open, Draft and unmerged on `feat/claris-square-customer-payments`.
- Exact code head before this checkpoint (`0c99dc4a0d159c3b00fcc466c03999ff0e7e9981`) had successful GitHub Actions runs: Square payment/OAuth security #303, disposable PostgreSQL reconciliation #4, and CRM synthetic validation #195.
- The PR discussion also contains a Vercel Preview marked Ready, but the current combined GitHub status contexts for the latest pre-hardening head still report `build-rate-limit`. Treat preview readiness and commit status contexts separately; do not claim a verified production deployment.
- Added database-level monotonic payment-state enforcement to `crm_square_reconcile_payment`: lower-ranked states and transitions away from terminal `completed`, `failed`, or `cancelled` now return `stale`, even if a privileged caller supplies the current compare-and-swap snapshot.
- Added a disposable PostgreSQL regression assertion proving a completed payment cannot be downgraded to approved through the RPC.
- Commits: migration hardening `7101ca37a46c44b74f4721437e1e1af13b203df5`; SQL regression `50976d17ec4a859a3ed66d7ceda9fb43d45d7067`.
- CI for the new exact head must be refreshed before treating this additional change as verified.
- Important remaining gaps: a genuine two-session concurrent PostgreSQL race test has not yet been added; a reservation already paid under a different Square payment reference is not surfaced as a distinct reconciliation conflict; no configured Square Sandbox OAuth/payment/webhook E2E has been executed; no invoice draft creation; all seven migrations remain unapplied.
- Security boundary unchanged: CRM Supabase `mimgwleghecseoymgdug` only; never use legacy `zrcnpmipdhpjdjkfrrgt`; no real charges, refunds, customer communications, receipt delivery, production deployment, migration application or merge without separate explicit authorization.


## CI correction — database monotonic-state regression assertion

- First PostgreSQL run for the database-level monotonic-state change failed for a test expectation, not a database/migration syntax error: the older stale-CAS assertion expected `race`, while the new earlier terminal-state guard correctly returned `stale`.
- Updated the stale-CAS test to accept either explicit rejection outcome (`race` or `stale`); the separate new completed → approved test continues to require `stale`.
- Test correction commit: `f3b1c63e02b30429611863c53f820b9492dc0076`.
- The security suite passed on preceding code commit `50976d17`; CRM synthetic validation #196 also passed on that code commit. The PostgreSQL test failed on that commit for the assertion mismatch described above. A rerun for `f3b1c63e` has not yet appeared in GitHub Actions at the time of this note.
- Do not mark the new SQL change fully green until the PostgreSQL workflow passes on the corrected commit.

- Follow-up SQL syntax fix: the added regression block had a malformed dollar-quote delimiter (`do $`); changed it to the explicit `$test$` delimiter in commit `762b0b39c41ee1ccbdf3f430ba2da609635b3b6f`. This fixes the SQL parse error reported by PostgreSQL run #12. New-head CI must be checked.


## Two-session PostgreSQL concurrency test added

- Added `tests/square-reconcile-concurrency.sh` and wired it into `.github/workflows/square-reconcile-postgres.yml`.
- The disposable CI test creates a synthetic pending payment/reservation, pauses session A after it acquires the ledger row lock, and starts session B with the same stale snapshot while A is in-flight.
- Session A attempts `completed`; session B attempts `approved`. Expected outcomes: A returns `applied`, B waits for the row lock and then returns `stale`; final assertions verify the ledger remains completed and the reservation remains paid with the same Square payment reference.
- This is an actual two-connection PostgreSQL test, unlike the earlier sequential compare-and-swap assertion. It has been added but is not yet verified green on CI.
- CI wiring commit: `4348883fff81e461bbd95483e757956730e8446e`; concurrency script commit: `4f3f0fbc3256b6cfe4e02ee31d1faa95bc7b0835`.


## Concurrency test JSON correction — 33de7e24ca6

- PostgreSQL workflow run #21 applied the RPC migration and passed all sequential transactional SQL assertions, then failed in the new two-session script before the lock/race assertions could run.
- Root cause from the job log: the SQL command-line quoting stripped JSON double quotes, so PostgreSQL received invalid JSON `{status:APPROVED}`.
- Corrected the competing session's payload to use `jsonb_build_object('status', 'APPROVED')`, avoiding shell/SQL JSON quoting entirely. Commit: `33de7e24ca6b6530eccb6fae486b78d4b1ab7222`.
- Square security and CRM synthetic validation both passed on the preceding source/test checkpoint `4f3f0fbc3256b6cfe4e02ee31d1faa95bc7b0835`; the PostgreSQL workflow failed only in the concurrency script as described. The corrected commit has not yet produced a visible PR workflow run; do not claim the race test passed until a new run executes it.
- PR #88 remains open and Draft. Vercel checks remain affected by platform deployment rate limits. All seven migrations remain staged and unapplied; no Sandbox E2E or production operation is authorized.


## Verified two-session concurrency test — commit 33de7e24ca

- Corrected the concurrency test JSON quoting by constructing the payload with `jsonb_build_object` (commit `33de7e24ca6b6530eccb6fae486b78d4b1ab7222`).
- GitHub Actions PostgreSQL reconciliation run #24: SUCCESS. The sequential SQL/RPC assertions passed and the separate two-session concurrency step passed. Session A returned `applied`; session B, after waiting on the row lock with a stale snapshot, returned `stale`; final ledger/reservation consistency assertions passed.
- Square security suite #317: SUCCESS. CRM synthetic validation #208: SUCCESS. These results are on commit `33de7e24...`; do not conflate them with later reservation-conflict hardening commits.

## Reservation payment-reference conflict hardening — pending CI

- Review found the RPC silently returned `applied, reservation_updated=false` when a reservation was already paid with a different `pay_ref`. The webhook then marked the event processed, hiding a permanent ledger/reservation mismatch.
- Updated the RPC to return explicit permanent outcomes `reservation_payment_conflict` or `reservation_not_found` after preserving the verified Square ledger state. The webhook now marks those inbox events `ignored` with the explicit reason and returns HTTP 200, avoiding an endless retry loop while retaining an auditable exception.
- Added a PostgreSQL regression fixture/test: a completed Square payment cannot overwrite an existing reservation payment reference; the ledger retains the verified Square completion and the RPC reports the permanent conflict.
- Commits: RPC `e940ba8a49926578dad207889c79f2fa109d4a8a`; webhook handling `2cd3e5831cc1a34558a01b7afb28350762697ceb`; SQL regression `fcd338b58373afca7439eb4821b8cffb37c8019f`.
- CI for the conflict-handling changes is still running; do not mark them verified until PostgreSQL, security, CRM synthetic validation and the scoped build finish on the latest source checkpoint.
- PR #88 remains open, Draft and unmerged. Vercel combined statuses continue to show platform `build-rate-limit`; no Vercel deploy is claimed. All seven migrations remain staged and unapplied; no Square Sandbox E2E has been executed.


## Reservation conflict regression verification checkpoint — 2026-11-29

- On code commit `fcd338b58373afca7439eb4821b8cffb37c8019f`, PostgreSQL reconciliation workflow #33 completed SUCCESS. The sequential transactional SQL tests, including the new `reservation_payment_conflict` regression, and the independent two-session concurrency test all passed.
- Square payment/OAuth security suite #325 completed SUCCESS on the same code commit.
- CRM synthetic validation run #214: synthetic endpoint tests passed and the scoped Square TypeScript check passed; its production build step was still in progress at the last poll. Do not claim the complete CRM validation/build is green until the run finishes.
- The latest branch head may include documentation-only commits after `fcd338b`; the code/test results above are specifically for `fcd338b...`.


## Square unpublished invoice draft foundation — 2026-11-29, CI pending on latest head

- Added staged migration `20261129080000_claris_square_invoice_drafts.sql` with a separate owner-scoped invoice-draft ledger. It stores reservation/client references, Square order/invoice IDs, amount snapshot, independent Square idempotency keys, and status/error metadata. It is separate from the payment ledger; browser roles cannot insert/update/delete it; service_role owns writes. Unique owner+reservation and owner+idempotency constraints prevent duplicate drafts.
- Added staged migration `20261129090000_claris_square_reservation_billing_claims.sql` with service-only RPC `crm_square_claim_reservation_billing_mode`. It locks the owner-matched reservation row and atomically selects either payment or invoice billing for that reservation. Retries with the same stable mode key are idempotent; cross-mode or different-claim attempts return conflict. This prevents a Square invoice-associated order from being billed through the direct CreatePayment path at the same time.
- Added `POST /api/square/invoices/draft`. Browser submits only reservation UUID; server reads reservation/client through cookie-backed RLS, requires Completed + unpaid reservation and linked Square customer, calculates amount with existing server-side charge logic, checks Sandbox connection and `ORDERS_WRITE` + `INVOICES_WRITE`, then creates an Orders API order and Invoices API invoice with separate stable idempotency keys. Server verifies order location/customer/reference/total and invoice DRAFT/order/location/recipient before storing IDs.
- Invoice request uses `delivery_method: SHARE_MANUALLY`, one `BALANCE` payment request and card as accepted payment method. The endpoint never calls PublishInvoice and does not email, text, charge or publish. Provider mismatch is quarantined for manual reconciliation; no invoice proceeds on an unverified order.
- Direct payment endpoint now checks for existing invoice draft and active payment attempts, then claims payment mode with stable `payment:<reservation UUID>` key. Invoice endpoint checks active Square payment ledger entries and claims invoice mode with stable `invoice:<reservation UUID>` key. Definitive failed payment attempts may be retried in payment mode; active/unknown attempts block a second payment route.
- Charges UI now lists eligible Completed/unpaid reservations and lets the user create a draft. It refreshes the Square invoice list after creation. Square Settings panel requires reconnect if the new Orders/Invoices write scopes are missing.
- New static security coverage added to `tests/square-invoice-receipt-security.test.mjs`; PostgreSQL workflow applies migrations 80000 and 90000 plus SQL RLS/privilege/idempotency/claim tests in disposable DB. Test bootstrap now includes a minimal synthetic `crm_clients` table and Supabase `auth.uid()` helper.
- Square security suite #381/#382 passed on code checkpoint `a587d999...` / `d9efa5a4...`. The first PostgreSQL attempts exposed missing synthetic bootstrap dependencies (crm_clients, auth.uid) and malformed dollar quoting; fixes were made. The latest PostgreSQL workflow after these fixes and latest TypeScript/build validation are still pending. A prior CRM type-check identified nullable draft-row typing errors, now guarded explicitly in commit `1a5bbf08...`; re-run CI before calling this phase green.
- Current PR head at documentation checkpoint: `1a5bbf08af876606ecd207df4c329d69fdbd4227`. PR #88 remains open and Draft. Migrations 80000/90000 and all earlier Square migrations remain staged/unapplied. No Square Sandbox E2E, production deploy, invoice publishing/delivery, live charges/refunds or real customer communications have occurred.


## Cash endpoint parity and latest test checkpoint — 2026-11-29

- Audited all direct Square payment entry points and found the legacy `POST /api/square/payments/cash` route bypassed the new billing-mode RPC. Added the same invoice-draft exclusion, active-payment/idempotency check, and stable `payment:<reservation UUID>` claim after request amount/client validation. This closes the alternate cash endpoint bypass; direct card/cash route now use the same reservation billing claim.
- Added static regression assertions for the cash route to `tests/square-invoice-receipt-security.test.mjs`.
- Latest Square security suite #396: SUCCESS on commit `8435d71fe51e88c0cd9e7f031464b1a78eb16b2b`. The preceding attempt on `a7e152a...` failed only because the new cash-route regex assertion was double-escaped; corrected in #8435.
- On earlier code checkpoint `1a5bbf08...`, PostgreSQL workflow #81 passed all migrations/SQL assertions and the two-session concurrency test; CRM synthetic validation #254 passed including Square scoped TypeScript and production build. Those checks predate the cash endpoint parity change.
- PostgreSQL workflow #87 and CRM validation #260 are running for the cash endpoint parity code commit `8435d71...`; do not claim this latest change green until both finish.


## Invoice draft + billing exclusivity CI complete — 2026-11-29

- Latest code/test checkpoint: `8435d71fe51e88c0cd9e7f031464b1a78eb16b2b`.
- Square security suite #396: SUCCESS. Includes static regression coverage for invoice draft creation and both direct payment entry points (card/general and separate cash route), plus billing-mode exclusivity assertions.
- Disposable PostgreSQL workflow #87: SUCCESS. Applied staged RPC/table migrations 70000–90000 to disposable PostgreSQL only; transactional, privilege/RLS, idempotency and payment-vs-invoice billing claim SQL tests passed; two-session payment reconciliation concurrency test passed.
- CRM synthetic validation #260: SUCCESS. Synthetic endpoint tests passed, Square integration TypeScript scope passed, and Next.js production build with synthetic/no production credentials passed.
- These CI results are on code commit `8435d71...`; current PR head after continuity/manual documentation commits is `7d3d1ef30e33bbd939e15864be6e7b939fda088c`.
- Remaining external verification: Square Sandbox OAuth seller connection and actual Orders API/CreateInvoice calls have not been exercised end-to-end because Sandbox credentials are not configured. Existing Square connection must reconnect to grant `ORDERS_WRITE` and `INVOICES_WRITE`. No invoice has been created, published, or sent in Square.
- Vercel contexts remain failed due account/platform deployment rate limit `api-deployments-free-per-day` / `api-deployments-flood`; GitHub Actions build is green but this is not a Vercel deployment. PR #88 remains open, Draft and unmerged. All Square migrations remain staged/unapplied.


## 2026-11-29 — invoice claim SQL regression extension

- Reviewed the existing Draft Invoice Creation endpoint, staged invoice ledger and reservation billing-mode RPC. These were already present in the PR branch; no Sandbox credentials or provider calls were used in this review.
- Added synthetic SQL assertions in `tests/square-invoice-drafts.test.sql` for the invoice-mode claim: initial claim, same-key retry, payment-mode conflict, and cross-tenant rejection. Commit: `f8dc22ff478727f2f1f664e3cf0dc77122648441`.
- CRM synthetic push validation #265 is queued for this test-only commit at checkpoint time. Re-fetch before claiming completion. Existing CI at the prior code checkpoint `71b00d8617f053802c997e98bfe2080bb1069907`: Square security run #400 PASS, disposable PostgreSQL run #91 PASS, CRM validation #264 PASS; all are before the new SQL assertions.
- Review caveat: invoice-mode reservation claim is intentionally exclusive and remains in place on failures/ambiguous provider outcomes to prevent duplicate billing. Operational recovery/release must require a verified provider reconciliation; do not add a blind release path.
- No migrations applied to CRM Supabase, no OAuth connection, no Sandbox Orders/Invoice API calls, no publishing/sending, no deploy, no merge, no live payment.


## Test-harness correction — 2026-11-29

- PostgreSQL workflow #95 failed because the added invoice-claim SQL block executed after the synthetic service role was reset. Logs were reviewed; no database migration outside the disposable CI database was involved.
- Test corrected to set and reset the synthetic role around invoice claim assertions. Commit `57e4852e59d396cb492870273a40aabf91a816ac`.
- Square security #404 passed; PostgreSQL #97 and CRM synthetic #268 are in progress. Refresh their terminal results before declaring the latest checkpoint green.


## Invoice claim test suite verified — 2026-11-29

- Corrected test commit `57e4852e59d396cb492870273a40aabf91a816ac` passed Square security workflow #404, CRM synthetic validation #268 (synthetic tests, scoped Square TypeScript check and Next.js build), and disposable PostgreSQL workflow #97 (including SQL assertions and concurrency).
- This verification applies to code commit 57e4852e; subsequent documentation-only commits are not claimed as separately re-run.
- Test suite verifies invoice-mode claim idempotency, cross-mode exclusion and cross-tenant rejection, in addition to previously verified security, RLS/privilege and payment concurrency coverage.
- No CRM migration was applied, no Square Sandbox OAuth/Orders/Invoice API E2E was executed, and no invoice publish/send, real payment, deployment or merge occurred.


## 2026-11-29 — Preflight sequencing correction and CI verification (HEAD 48cd5db3)

- Security review identified a reservation-lock sequencing concern: invoice-mode claim was made before Sandbox connection, scope, location and token preflight, so a configuration failure could reserve invoice mode without a Square mutation.
- Corrected in `68c3edda7ee55ac12e105afa06ad6a4387ca40e9`: Sandbox connection/scopes/location/token preflight now precedes the reservation claim; the claim remains before Order/Invoice provider mutations. Conservative claim retention for ambiguous provider outcomes remains unchanged.
- Added a synthetic sequence regression in `48cd5db394fd3f4e78d655775e4b3b36d27cac70`.
- Verified workflows on code HEAD `48cd5db394fd3f4e78d655775e4b3b36d27cac70`: CRM synthetic validation #272 SUCCESS; disposable PostgreSQL #101 SUCCESS; Square payment/OAuth security #410 SUCCESS. This is CI evidence only, not provider E2E.
- PR #88 remains OPEN/DRAFT/UNMERGED. No CRM migration applied, Sandbox OAuth/API operation, secrets configuration, publish/send, live payment, deployment or merge.
- Next: prepare the precise Sandbox setup/reauthorization checklist; only proceed to configuration with separate explicit approval, then perform controlled Sandbox E2E and reconciliation tests.


## Sandbox OAuth/configuration preflight checklist — prepared, not configured (2026-11-29)

This checklist is a documentation/preparation step only. No credentials have been entered, no external application setting changed, and no OAuth connection or provider request initiated.

### Environment and application identity
- Confirm in Square Developer Console that the selected app and environment are explicitly Sandbox; verify the Sandbox application ID and never mix Production credentials, token or host.
- Confirm a Sandbox seller test account and its target Location ID. Verify the location belongs to the intended test seller and is active/usable.
- Keep the application ID as a configuration value; application secret and OAuth tokens must be secrets, not source code or client-side values.

### Exact callback / OAuth expectations
- Inspect the deployed non-production app's actual callback route and derive the exact redirect URI from that implementation/preview; do not guess or register a placeholder.
- Register that exact URI only in the Sandbox application's OAuth settings after explicit authorization to change external settings. Square documents HTTPS callback requirements (localhost exceptions for local testing).
- OAuth state must be unpredictable, validated on callback and single-use/expiring. Follow the implementation's supported flow and use the Sandbox authorization host only.
- Review requested permissions against features and least privilege. Draft invoice creation requires ORDERS_WRITE and INVOICES_WRITE; any additional scopes must be justified by the specific API paths and reviewed before authorization.
- Reauthorization is required if the seller has not granted the needed scopes. Reauthorization must stay Sandbox-only and be approved before initiating the seller-facing OAuth flow.

### Secret names (values remain unset/unverified)
- CRM_SUPABASE_SERVICE_ROLE_KEY — CRM server secret; never reveal or place in client code.
- SQUARE_ENVIRONMENT=sandbox
- SQUARE_SANDBOX_APPLICATION_ID
- SQUARE_SANDBOX_LOCATION_ID
- SQUARE_SANDBOX_REDIRECT_URI
- SQUARE_TOKEN_ENCRYPTION_KEY
- SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY
- SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL

Do not infer that any variable exists or is correctly populated; verify presence without displaying its value, and only after explicit approval to inspect/configure secrets.

### Webhook registration and verification
- Confirm the exact webhook URL from the implementation and non-production host; do not register a URL until explicitly approved.
- Configure only relevant events and confirm signature validation uses the correct Square webhook signature key and exact notification URL. Reject invalid signatures; deduplicate events and reconcile server-side provider state. Never log secrets or raw sensitive payloads.
- Include authorization-revocation event handling if supported/implemented, and verify behavior without altering an existing external subscription.

### Controlled Sandbox E2E plan (requires separate explicit approval)
1. Inspect secret/config presence safely; never echo values.
2. Confirm app, seller, location, scopes and callback all Sandbox-only and exact.
3. Start OAuth and validate state/callback/token storage/refresh handling and revocation behavior.
4. Create a single synthetic reservation/customer fixture and draft invoice; verify stable idempotency, persisted Order and Invoice identifiers, and provider status DRAFT.
5. Test retry/duplicate request, insufficient scopes, invalid location/customer/amount, timeout/ambiguous provider outcome and reconciliation; avoid blind claim release or duplicate invoice creation.
6. Confirm no publish/send operation, live transaction, real customer data, production deployment or migration.
7. Capture redacted logs/evidence and update issue #87, PR #88 and this continuity record.

### Approval gates
External settings registration, secret inspection/configuration, OAuth initiation, provider E2E, migrations, invoice publish/send, production deployment and PR merge each require explicit authorization as applicable. This checklist itself authorizes none of them.

### Reference documentation consulted
- Square OAuth authorization URL/redirect registration: https://developer.squareup.com/docs/oauth-api/create-urls-for-square-authorization
- Square OAuth overview and Sandbox separation: https://developer.squareup.com/docs/oauth-api/overview
- Square access-token handling: https://developer.squareup.com/docs/build-basics/access-tokens
- Sandbox authorization walkthrough: https://developer.squareup.com/docs/oauth-api/walkthrough


## Progress checkpoint — Preview URL identified and Sandbox configuration plan (2026-11-29)

### Verified branch Preview
Vercel deployment record inspected for exact PR branch `feat/claris-square-customer-payments` and project `claris`. READY deployment ID `dpl_FoiqQ2ACRb5cBTg9bAtCuQpgkb24`, commit `3d4352a48568230eae23f7a63489d0aa5fc61e0a`, source Git metadata matches the branch. Its branch alias is:
- Preview host: `https://claris-git-feat-claris-square-customer-payments-island-city.vercel.app`
- OAuth callback: `https://claris-git-feat-claris-square-customer-payments-island-city.vercel.app/api/square/callback`
- Webhook notification URL: `https://claris-git-feat-claris-square-customer-payments-island-city.vercel.app/api/square/webhooks`

The deployment is READY and branch alias is reported. Vercel API `target` was null, so Preview classification is supported by branch-specific alias/source metadata rather than a target label. Confirm access/protection and callback reachability before registration. Do not use production domains.

### Preview-only variable inventory (secret values must stay secret)
Create/check these in Vercel project `claris`, **Preview only**, and if supported restrict branch scope to `feat/claris-square-customer-payments`. Never Production:
1. `CRM_SUPABASE_SERVICE_ROLE_KEY` — CRM project `mimgwleghecseoymgdug` server-side service-role secret.
2. `SQUARE_ENVIRONMENT` — literal `sandbox`.
3. `SQUARE_SANDBOX_APPLICATION_ID` — owner-provided Sandbox app ID.
4. `SQUARE_SANDBOX_LOCATION_ID` — verified Sandbox location ID.
5. `SQUARE_SANDBOX_REDIRECT_URI` — exact callback above; register identical URI in Sandbox app.
6. `SQUARE_TOKEN_ENCRYPTION_KEY` — 32 random bytes, base64-encoded; generated later and stored as Preview secret only.
7. `SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY` — Sandbox webhook signature secret, secure channel only.
8. `SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL` — exact webhook URL above; identical to registered notification URL.

### Ordered configuration and verification
- **A — CRM key:** securely provision; non-revealing presence/project-host check; never echo/decrypt; server-only, not NEXT_PUBLIC.
- **B — Sandbox identity:** set Sandbox literal and app/location IDs; verify location belongs to the intended Sandbox seller/app and Preview scope.
- **C — OAuth callback:** register/provision exact HTTPS callback; verify exact URL/path and Preview reachability/protection.
- **D — token encryption key:** later generate 32 cryptographically random bytes and base64 encode; store in Preview secret; verify format/length without disclosure. No generation/provisioning yet.
- **E — webhook:** register Sandbox subscription and relevant implemented events using exact URL; securely store signature key; verify subscription details, URL/key presence, signature checks and deduplication.
- **F — audit:** verify presence/scope/format for all eight names without reading values, branch Preview scope, Production absence; synthetic fixtures only.
- **G — controlled E2E after audit:** OAuth and token persistence; synthetic CRM customer sync; one synthetic Sandbox payment; signed webhook/reconciliation; invoice creation confirmed DRAFT; receipt URL retrieval/display. Verify expected IDs/states, retries/idempotency, failure paths, invalid signatures and redacted logs. No invoice publishing/sending, real charges, production changes or migration without separate authorization.

### Status
Preview alias and URLs identified and documented. No secrets created/read/decrypted/changed, no Square settings changed, no OAuth started, no migration applied and no provider E2E executed. Owner supplies app/location through secure channel. Key generation/configuration awaits explicit authorization for those exact actions. E2E follows only after secure Preview audit passes.


## Progress checkpoint — Preview access and branch-scoped variable audit (2026-11-29)

- Re-queried Vercel environment variables with `decrypt=false` and exact Git branch filter `feat/claris-square-customer-payments`. The query returned zero variables; all eight required variable names are absent in that branch-filtered result. No values were accessed or displayed.
- Attempted an authenticated fetch of the branch Preview `/api/square/status`. Vercel returned HTTP 401 `deployment_authentication_required`; its generated share-link path also failed authentication. Therefore the URL is identified, but Preview runtime reachability and endpoint behavior are NOT verified. Before OAuth/webhook registration or E2E, Amani/owner must grant a working Preview access method or adjust Preview protection through an approved Vercel control; do not weaken protection broadly.
- No variables created or modified in this step; no credentials or external Square settings changed; no deployment triggered; no OAuth/provider API call, migration, payment, invoice or receipt action performed.
- Next: obtain secure CRM service-role key and owner-provided Sandbox Application ID/Location ID through the designated secure channel; resolve Preview access; then provision secrets as branch-specific Preview variables only. Generate the 32-byte Base64 AES key only after explicit approval for that exact action. Register callback/webhook only after Preview access and exact URL checks succeed.


## Progress checkpoint — Sandbox Preview redeployed; 7-variable metadata audit and webhook contract (2026-11-29)

### Redeploy
- Created a new Vercel deployment from the exact current PR #88 HEAD `e6a6d4ad4d07b44ab4ec44dde9d4f88fb98dad68` on `feat/claris-square-customer-payments`.
- Deployment ID: `dpl_5EfqKAhzS1mzpfZcvQtwY6aqQK2R`.
- Vercel deployment state verified **READY**; branch alias is the feature-branch Preview alias. The deployment API target field remains null, so branch source metadata/alias—not the target label—is the evidence for Preview classification.
- No Production deployment was created or changed.

### Environment metadata audit (Vercel `decrypt=false`)
The following seven required integration variables each exist exactly once and each has target `preview` only:
- `CRM_SUPABASE_SERVICE_ROLE_KEY` — type `sensitive`.
- `SQUARE_ENVIRONMENT` — type `encrypted`.
- `SQUARE_SANDBOX_APPLICATION_ID` — type `encrypted`.
- `SQUARE_SANDBOX_LOCATION_ID` — type `encrypted`.
- `SQUARE_SANDBOX_REDIRECT_URI` — type `plain`.
- `SQUARE_TOKEN_ENCRYPTION_KEY` — type `encrypted`.
- `SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL` — type `plain`.

`SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY` is absent and remains the eighth required variable. No values were decrypted, copied, or displayed. Vercel metadata currently flags `SQUARE_TOKEN_ENCRYPTION_KEY` with `readable-secret` despite its `encrypted` type; do not call the audit fully clean until this metadata warning is understood/reviewed. No variable was changed.

Additional code prerequisite audit:
- `lib/crm/supabase-server.ts` requires `NEXT_PUBLIC_CRM_SUPABASE_URL` and `NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY`; both names are present in Vercel with targets production/preview/development. These are public Supabase client settings, not the CRM service-role secret.
- `lib/crm/supabase-admin.ts` separately requires `CRM_SUPABASE_SERVICE_ROLE_KEY` and hard-pins the CRM host to `mimgwleghecseoymgdug.supabase.co`.
- The code validates `SQUARE_TOKEN_ENCRYPTION_KEY` as Base64 decoding to exactly 32 bytes; this format has not yet been verified against the live runtime because our Vercel fetch path is still blocked at the deployment-authentication layer.
- The code requires the Square environment to be `sandbox`, a nonempty app ID, an HTTPS redirect URI whose path is exactly `/api/square/callback`, and the encryption key. Runtime validation of encrypted values remains pending.

### Exact webhook event subscription
Source file: `app/api/square/webhooks/route.ts`.
- Processed event types: `payment.created` and `payment.updated` only.
- Every other event type is persisted in the webhook inbox and finalized as ignored with `unsupported_event`; it does not reconcile payment state.
- HMAC-SHA256 validation uses the exact configured notification URL plus raw request body. The handler then checks connected Sandbox merchant ownership, location, payment/ledger identity and amount/currency consistency, event freshness, deduplication/lease state, and transactional reconciliation.
- Register only `payment.created` and `payment.updated` in the Square Sandbox webhook subscription.

### Runtime access note
- Amani reports that Preview SSO protection was temporarily disabled through API and that the webhook URL responds from the app.
- Our Vercel fetch connector still returned HTTP 401 `deployment_authentication_required` at its share-link/fetch layer for both branch alias and deployment URL. This is not an application-generated webhook response and does not override Amani's reported test; we cannot independently claim runtime verification through this connector yet.
- No OAuth, Square provider API call, webhook registration, payment, invoice, receipt, migration, Production action, or PR merge was performed.

### Next actions
1. In Square Developer Dashboard for the **Sandbox** app, register the branch Preview webhook URL and only `payment.created` + `payment.updated`.
2. Miguel places the generated webhook signature key directly into Vercel as `SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY`, Preview only; never send it in chat.
3. Re-audit all eight required variables, including Preview-only targets and the encryption-key warning, without decrypting or exposing values; validate runtime formats/configuration.
4. Run authorized Sandbox E2E in order: OAuth → synthetic customer sync → Sandbox test payment → signed webhook/reconciliation → invoice DRAFT → receipt retrieval. Correct and rerun failures unless a required owner-supplied value or external authorization is missing.
5. Keep PR #88 OPEN/DRAFT/UNMERGED, do not apply migrations, do not publish/send invoices, do not use Production, and do not use the accidentally pasted Sandbox Access Token. Miguel should replace that exposed Sandbox token in Square Credentials; OAuth flow uses the OAuth authorization-code/refresh-token exchange, not that pasted token.


## Follow-up checkpoint — secret classification hardened and CI green (2026-11-29)

- Vercel documentation distinguishes readable `encrypted` Config variables from `sensitive` Secret variables that cannot be read back through the dashboard/API.
- Corrected `SQUARE_TOKEN_ENCRYPTION_KEY` in project `claris`: changed its metadata type from `encrypted` to `sensitive`, visibility `secret`, preserving target `preview` only. The edit supplied no value; the existing key was not decrypted, read, copied, or changed.
- Re-audited with `decrypt=false`: all seven present required integration variables remain exactly once and Preview-only. `SQUARE_TOKEN_ENCRYPTION_KEY` is now `sensitive/secret` with no Vercel securityIssues flag. `SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY` remains absent. CRM service-role key is also `sensitive/secret`, Preview-only.
- GitHub Actions for docs checkpoint `5017ae4ed16f549ce64968e6352431357253b824`: Square security #418 SUCCESS; CRM synthetic validation #280 SUCCESS (synthetic endpoint tests, Square-scoped TypeScript and Next.js build); disposable PostgreSQL #109 SUCCESS (migration harness, transactional assertions and concurrency). These results apply to commit 5017ae4; do not imply they were run on a later docs-only commit.
- The Preview deployment from commit `e6a6d4ad4d07b44ab4ec44dde9d4f88fb98dad68` is READY. Because the encryption-key classification changed after that deployment, redeploy the latest PR branch after the documentation checkpoint so the Preview runtime receives the current environment configuration.
- Exact Square Sandbox webhook events remain `payment.created` and `payment.updated` only. Miguel still needs to register the webhook on the branch Preview URL and put its generated signature key directly into Vercel as `sensitive/secret`, Preview-only.
- Runtime encrypted-value format/consumption remains unverified by our connector: its fetch calls still fail at Vercel share-link authentication (HTTP 401), while Amani reports the webhook URL responds from the app. Do not confuse the connector-layer 401 with an application webhook response.
- No OAuth handshake, customer sync, provider payment, webhook registration, invoice, receipt, migration, Production change, or PR merge has occurred. The accidentally pasted Sandbox Access Token remains prohibited; Miguel must replace it in Square Credentials.


## Deployment quota follow-up — 2026-11-29

- A redeploy was attempted after the sensitive-key classification change, using the latest documentation/security checkpoint. Vercel rejected the deployment creation request with HTTP 402 `payment_required`, resource `api-deployments-free-per-day`, retry-after 24 hours. No deployment was created by that failed request.
- Existing READY Preview deployment remains `dpl_5EfqKAhzS1mzpfZcvQtwY6aqQK2R`, sourced from PR code HEAD `e6a6d4ad4d07b44ab4ec44dde9d4f88fb98dad68`. The encryption-key change was metadata classification only (`encrypted` → `sensitive`); the value was not changed or read. No Production deployment.
- No local Vercel CLI/project checkout is available in this execution environment for the documented CLI fallback. Do not create a paid sandbox or change team billing/security settings automatically. Retry Preview deployment after the quota window or have the owner initiate the Preview redeploy from the linked project.
- Issue #87 checkpoint comment: `7257424695`.


## 2026-11-30 — Miguel payment-method closeout inventory (seven separate acceptance items)

Miguel explicitly requires each method to be configured, exercised end-to-end with currently configured demo/Sandbox data, and supported by evidence. Code presence alone is not completion. His stated owner-side prerequisites are: replace demo Zelle/Venmo/Cash App payment details in CRM Settings and SAVE; complete Square OAuth Sandbox connection. These are Miguel-owned exceptions. All code, QR generation, link creation, outbox integration, payment recording, deduplication and automated tests that can be completed without those actions remain the engineering team's responsibility.

### Evidence reviewed in source (not execution proof)
Inspected PR #88 branch `feat/claris-square-customer-payments`:
- `components/copiloto/crm/ajustes.tsx`: Settings exposes Zelle email/phone, Venmo handle/phone, Cash App ID/phone and explicitly warns the preloaded values are fictitious demo data. SAVE persists the draft through `ctx.saveVehicle`. Square connection panel is integrated.
- `components/copiloto/crm/sheets.tsx`: app-payment popup renders a QR using `QrSvg` and `payQrPayload`; Zelle, Venmo and Cash App have a generic SEND BY TEXT flow that queues an SMS through `ctx.queueOutgoing`. It also exposes COPY PAYMENT INFO and MARK AS PAID with a “manual confirm” payVia value. This is not evidence of a provider-confirmed external payment or duplicate-safe reconciliation.
- `components/copiloto/crm/square-card-checkout.tsx`: Square Sandbox Web Payments SDK card form tokenizes a card and calls `verifyBuyer`, then posts the token to `/api/square/payments/create`. The configuration passes `sellerKeyedIn: false`; this is a customer-entered hosted card form, not verified operator-keyed/manual card entry. It does not establish Tap to Pay.
- `app/api/square/payments/create/route.ts` and `lib/square/payment-service.ts`: authenticated owner-scoped reservation read, server-calculated amount, one-time source token, idempotency key, payment ledger and server-only reservation update. Unknown provider outcome is treated as ambiguous, and the UI instructs not to retry until checked.
- `app/api/square/webhooks/route.ts`: signed webhook inbox and duplicate/retry locking plus transactional reconciliation via `crm_square_reconcile_payment`. Source presence is not a live webhook E2E.
- `app/api/square/status/route.ts` and OAuth routes require server Sandbox config and an owner OAuth connection. Miguel's OAuth is still pending.
- `tests/square-ui-security.test.mjs`, `tests/square-payment-api-security.test.mjs`, `tests/square-payment-security.test.mjs`, `tests/square-oauth-security.test.mjs`, and webhook/reconciliation tests contain static/security assertions and disposable-database tests. These are not evidence that the seven requested user journeys were exercised end-to-end. No individual QR render/scan test or payment-method integration E2E was identified in the inspected files.

### Required seven-line closeout inventory — current honest status
1. **Square payment link sent by text:** NOT VERIFIED / BLOCKED. The inspected UI queues generic payment-info text to the approved outbox; no Square Payment Link creation endpoint or verified Square link delivery flow was found. Square OAuth is also pending. Engineering next action: implement server-side Square payment-link creation with owner-scoped reservation/amount, persist provider link/idempotency, compose the exact SMS and queue it; test generated URL, outbox payload, approval/send gate, retries and reconciliation in Sandbox. Miguel action: complete OAuth Sandbox before provider E2E.
2. **Manual card entry:** NOT VERIFIED. A Web Payments SDK card form exists and is tested for tokenization/security by static assertions, but it sets `sellerKeyedIn: false` and no end-to-end manual/operator-keyed card journey was evidenced. Engineering next action: clarify/implement the approved Square-supported manual-entry flow (never accept/store raw PAN/CVV); test tokenization, verification, payment, cancellation/decline, retry, ambiguous timeout, webhook and exactly-once ledger. Do not mislabel the current buyer-entered card form as manual keyed entry.
3. **Tap to Pay on Miguel's phone:** NOT VERIFIED / BLOCKED. No Tap to Pay SDK/native device integration or test was found. Engineering next action: determine Square Tap to Pay platform/device eligibility and implement the supported native/mobile flow plus Sandbox/device tests. Miguel action: provide/authorize the supported phone/device test when code is ready; no credentials in chat.
4. **Square Terminal (charge + receipt print):** NOT VERIFIED / BLOCKED. No Terminal API create-checkout/terminal-action flow or terminal-connected printer evidence was found; current browser print is not sufficient. Engineering next action: implement Square Terminal API order/checkout, status polling/webhook reconciliation, idempotency and terminal receipt printing; run full Sandbox E2E. Miguel action: physical paired-terminal/printer test after Sandbox E2E.
5. **Zelle QR:** NOT VERIFIED. UI constructs QR via `QrSvg`/`payQrPayload` and displays demo-configured Zelle identity; Settings explicitly says values are fictitious. No QR decoding/scan, external payment confirmation, duplicate-safe payment record or E2E evidence found. Engineering next action: validate payload format and generated SVG by automated decode/scan tests, implement explicit external-payment record/reconciliation and idempotency; test with synthetic configuration. Miguel action: replace demo Zelle details and SAVE before validating his real destination.
6. **Venmo QR:** NOT VERIFIED. UI constructs a QR from `payQrPayload` and demo Venmo handle/phone; no independent Venmo payload decode/scan, provider handoff, external payment confirmation, duplicate-safe recording or E2E evidence found. Engineering next action: validate supported Venmo deep-link/QR format and amount/recipient, decode/scan generated QR, implement external payment recording/reconciliation/idempotency and test. Miguel action: replace demo Venmo details and SAVE.
7. **Cash App QR:** NOT VERIFIED. UI constructs a QR from `payQrPayload` and demo Cash App ID/phone; no independent Cash App payload decode/scan, provider handoff, external payment confirmation, duplicate-safe recording or E2E evidence found. Engineering next action: validate supported Cash App $cashtag/payment-link payload and amount, decode/scan QR, implement external payment recording/reconciliation/idempotency and test. Miguel action: replace demo Cash App details and SAVE.

### Important distinction and safety
- Zelle, Venmo and Cash App payments are external-wallet payments; never report them as Square card payments or claim provider confirmation without a verified source.
- The existing generic `MARK AS PAID` path is manual confirmation only. It is not a verified payment rail and does not demonstrate safe duplicate prevention. Review/harden it before treating external wallet recording as ready.
- Square OAuth and the real payment destination values are the two named Miguel-owned setup dependencies. They do not excuse missing engineering implementation, synthetic tests, QR validation, outbox payload tests, idempotency/reconciliation tests, or Sandbox readiness.
- No real customer payment, customer SMS, Production write/deploy, or unapproved migration is authorized by this inventory request.
- Current classification for all seven rows is NOT VERIFIED; rows with Miguel-owned provider/config dependency are additionally BLOCKED for live provider/customer-destination E2E. Do not report any as ready/working until the exact journey has passed and its evidence is attached.
