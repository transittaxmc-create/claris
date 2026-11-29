# Claris ↔ Square — project continuity and mandatory instructions

Last verified: 2026-11-28 (America/New_York)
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
