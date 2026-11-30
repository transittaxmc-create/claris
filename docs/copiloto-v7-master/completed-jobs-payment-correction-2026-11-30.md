# Copiloto V7 — Completed jobs and payment-method correction
**Date:** 2026-11-30  
**PR:** #92 — \`feat/copiloto-v7-independent-trip-receipts\`  
**Scope:** Transport / Trip Detail return path

## Acceptance behavior
- A dedicated **TODAY'S COMPLETED JOBS** entry point is visible in Reservations.
- It lists completed trips whose service date is today, plus older completed trips paid today; the existing passenger/address search filters the list.
- Selecting a row opens that exact reservation in Trip Detail, where the saved receipt history, print and text-resend actions remain available.
- Paid, completed trips expose **CORRECT PAYMENT METHOD**. A correction requires a different allowed method and a reason of 5–500 characters.
- The server derives owner and actor from the verified Supabase session. It does not accept owner or actor IDs from the browser.
- A single database function performs the conditional reservation update and append-only audit insert in one transaction. The expected previous method prevents stale concurrent corrections.
- Audit records retain previous method, new method, reason, actor user ID and server timestamp. The owner can read only their own trip audit.
- The action changes only the CRM's recorded method. It does not refund, reverse, transfer, or change a Square/provider transaction.
- Previously issued receipt snapshots are never updated or deleted. A later receipt can be issued as a new snapshot/version through the existing receipt flow.

## Files
- \`components/copiloto/crm/reservas.tsx\`
- \`app/api/crm/reservations/[id]/payment-method/route.ts\`
- \`supabase/proposals/20261130_payment_method_correction.sql\`
- \`tests/crm-payment-method-correction.test.mjs\`
- \`tests/crm-payment-method-correction-postgres.integration.sql\`
- \`.github/workflows/crm-push-tests.yml\`
- \`components/copiloto/how-it-works-screen.tsx\`

## Storage and release boundary
The SQL file is a **review-only proposal**. Do not apply it to the live CRM until Miguel confirms a verified, restorable backup and separately approves the exact migration window. Until then, the API reports that correction storage is not ready and does not change the payment method.

No production DDL, customer records, live payments, Square/provider actions, refunds, customer messages, merge or Production deployment are part of this work.

## Verification required
- CRM source-contract test and disposable PostgreSQL integration must pass.
- TypeScript and Next.js production build must pass on the same exact PR head.
- After Preview is available, test the daily list and correction form with synthetic records, including cancel, invalid reason, stale old method and storage-not-installed behavior.
- Authenticated Supabase API verification remains distinct from disposable PostgreSQL evidence and requires the previously identified isolated Auth branch approval.
- Keep PR #92 OPEN / DRAFT / UNMERGED pending exact-head CI, Preview evidence, remaining receipt/browser/print checks and Miguel's merge approval.

## ÚLTIMO PASO
Implementation has been staged in the PR #92 branch. Exact-head CI has not yet run for this change. First verify the inherited JSX parser failure is fixed, then require every CRM/PostgreSQL/TypeScript/Next.js check to pass on the same new head. The production audit migration remains unexecuted.
