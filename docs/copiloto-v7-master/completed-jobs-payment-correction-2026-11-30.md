# Copiloto V7 — Completed jobs and payment-method correction

**Checkpoint:** 2026-11-30 19:42 EST  
**PR:** #92 — `feat/copiloto-v7-independent-trip-receipts`  
**Code head with passing CI:** `ba2077ba6ddac3e95feba04f06285275c4dfd13e`  
**Scope:** Transport / Trip Detail return path

## Acceptance behavior — source implemented

- A dedicated **TODAY'S COMPLETED JOBS** entry point is visible in Reservations.
- It lists completed trips whose service date is today, plus older completed trips paid today; the existing passenger/address search filters the list.
- Selecting a row opens that exact reservation in Trip Detail, where the saved receipt history, print and saved-text resend actions remain available.
- Paid, completed trips expose **CORRECT PAYMENT METHOD**. A correction requires a different allowed method and a reason of 5–500 characters.
- The server derives owner and actor from the verified Supabase session. It does not accept owner or actor IDs from the browser.
- A single database function performs the conditional reservation update and append-only audit insert in one transaction. The expected previous method prevents stale concurrent corrections.
- Audit records retain previous method, new method, reason, actor user ID and server timestamp. The owner can read only their own trip audit.
- The action changes only the CRM's recorded method. It does not refund, reverse, transfer, or change a Square/provider transaction.
- Previously issued receipt snapshots are never updated or deleted. A later receipt can be issued as a new snapshot/version through the existing receipt flow.

## Files
- `components/copiloto/crm/reservas.tsx`
- `app/api/crm/reservations/[id]/payment-method/route.ts`
- `supabase/proposals/20261130_payment_method_correction.sql`
- `tests/crm-payment-method-correction.test.mjs`
- `tests/crm-payment-method-correction-postgres.integration.sql`
- `.github/workflows/crm-push-tests.yml`
- `components/copiloto/how-it-works-screen.tsx`

## Exact-head CI evidence

- CRM synthetic validation run **#733** (`46545168078`) passed on exact code head `ba2077ba6ddac3e95feba04f06285275c4dfd13e`.
- All five CRM jobs passed: synthetic endpoint tests; TypeScript + Next.js build; Trip Detail disposable PostgreSQL integration; receipt ownership/immutability disposable PostgreSQL integration; payment correction audit/owner-isolation disposable PostgreSQL integration.
- Square payment/OAuth security run **#659** (`46545167961`) passed on the same code head.
- Later PR commits `295af87d924b15b01fc3e0fa5d6b962ae38f268d` and `2f2e55f5db1b83967a9d87489d8de7176887ef0b` update documentation only. Current PR head at this checkpoint is `2f2e55f5db1b83967a9d87489d8de7176887ef0b`.

## Storage and release boundary

The SQL file is a **review-only proposal**. Do not apply it to the live CRM until Miguel confirms a verified, restorable backup and separately approves the exact migration window. Until the approved storage migration is installed, the API reports that correction storage is not ready and does not change the payment method.

The disposable PostgreSQL integration verifies atomic update/audit behavior, owner isolation, rejection of an ineligible trip, and append-only protection in CI. It is not an authenticated Supabase Auth/PostgREST API test.

No production DDL, customer records, live payments, Square/provider actions, refunds, customer messages, merge or Production deployment are part of this work.

## Remaining verification

- Exact-head Vercel Preview remains blocked by HTTP 402 `api-deployments-free-per-day` / daily build-rate limit. No current exact-head browser screenshot or click test exists.
- After Preview is available, test the daily list and correction form with synthetic records, including cancel, invalid reason, stale old method and storage-not-installed behavior.
- Authenticated Supabase API verification remains distinct from disposable PostgreSQL evidence and requires the previously identified isolated Auth branch approval (quoted compute cost US$0.01344/hour).
- Keep PR #92 OPEN / DRAFT / UNMERGED. No live migration, merge or Production deployment without the existing approvals.

## ÚLTIMO PASO

The daily completed-jobs view and guarded payment-method correction have been implemented and passed the exact-code CI runs #733 and #659. Remaining work is Preview/browser E2E and authenticated Supabase API E2E under the isolated-test approval gate. The production audit migration remains unexecuted.
