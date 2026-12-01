# Receipt resend outbox acknowledgement — closeout

**Date:** 2026-11-30 (EST)  
**Workstream:** Copiloto V7 CRM — PR #92, Trip Detail / independent receipts  
**Canonical tracking:** GitHub Issue #87  
**Branch:** `feat/copiloto-v7-independent-trip-receipts`  
**PR:** #92 — OPEN / DRAFT / UNMERGED  
**Selected base:** `feat/copiloto-v7-reservation-scanner-audit`  
**No merge, Production deploy, live DDL, real payment, or customer message was performed.**

## Starting state and reconciliation

The supplied handoff named commit `20464edf` as the latest receipt-resend implementation checkpoint. At the start of this work, GitHub reported PR #92 HEAD `131b02b87ac7675a2a0fb65a23fb8999e66aeec8`; this repository HEAD was used as the actual source of truth.

The saved-receipt resend action already existed in `components/copiloto/crm/trip-receipt-print.tsx`. It formats the message from the selected immutable saved receipt snapshot, blocks test-only receipts, requires a signed-in CRM owner and a valid saved passenger phone, and calls `ctx.queueOutgoing()`. The existing queue flow first syncs the outbound row to `/api/crm/state`, then requests the durable owner-scoped transition through `POST /api/crm/send`. The server stores the approved text and outbound destination in `to_phone`. This action does not directly contact a carrier.

## Defect found and correction

Source review found that `queueOutgoing()` initialized local `sendState: "queued"` immediately, before either the authenticated state sync or the server queue endpoint had succeeded. This could briefly display **IN OUTBOX — NOT SENT YET** even though the durable server queue transition was still pending or might fail.

The correction:
1. `components/copiloto/crm-screen.tsx`: initialize outbound state as empty/submitting, not queued.
2. Persist/sync the outbound message, then call `/api/crm/send`.
3. Set local `sendState: "queued"` only after both operations return successful acknowledgements.
4. Preserve failure as `sendState: "failed"` with a visible error. Missing destination or message text is also marked failed instead of remaining in a false queued state.
5. `components/copiloto/crm/trip-receipt-print.tsx`: display **SUBMITTING TO OUTBOX…** while waiting; show **IN OUTBOX — NOT SENT YET** only after the server acknowledgement; preserve failed/sending/sent status wording.
6. Add source-contract regression assertions to the durable-outbox and receipt security test files.

## Commits

- `65583549ab8ffc70163cf918862fd3f03eaa21e4` — fix outbound queue state to wait for server acknowledgement.
- `c79dfeb9bd7d9a2fcb1dbe74d68e7a72cfe29aa2` — distinguish receipt submission-in-progress from confirmed queue state.
- `545339dbd27cd8d851f4e350bd7bf9c8f3056c6d` — assert server acknowledgement precedes queued UI state.
- `a2b28f1925ed4ba14355587539a4da08de795a17` — assert receipt modal's submitting state.
- `4ae29dd8ab289dc713c1befdeefe9016d72672a6` — update Copilot → How This Works and add this §60 closeout record.

## Exact-head CI evidence

Code/test HEAD: `a2b28f1925ed4ba14355587539a4da08de795a17`.

- CRM synthetic push validation run **#818**, run ID `46560962504`: **SUCCESS, 6/6 jobs** — synthetic endpoint tests; TypeScript + Next.js build; Trip Detail migration integration (disposable PostgreSQL); receipt ownership/immutability (disposable PostgreSQL); payment correction audit/owner isolation (disposable PostgreSQL); phone-dispatch schema/replay ledger (disposable PostgreSQL).
- Square payment and OAuth security run **#714**, run ID `46560962492`: **SUCCESS** on the same exact code/test HEAD.

The later documentation-only commit `4ae29dd8ab289dc713c1befdeefe9016d72672a6` does not change application code, SQL, tests or workflows. PR HEAD after the documentation update should be re-read from GitHub before the next work block; do not infer a new code test is needed solely because of this documentation commit.

## Still not verified / external gates

- No exact-head Vercel Preview, desktop/mobile screenshots, browser interaction tests or visual comparison. An older Preview is not evidence for the current HEAD. Vercel had reported the daily build-rate HTTP 402; do not change billing automatically.
- No authenticated Supabase Auth/PostgREST receipt POST→GET or two-owner E2E. Disposable PostgreSQL tests do not prove the full authenticated API path.
- `crm_trip_receipts` and `crm_trip_receipt_deliveries` remain absent from the live CRM. The SQL in `supabase/proposals/20261130_independent_trip_receipts.sql` remains review-only. Do not apply it until Miguel confirms a recent restorable backup and separately approves the exact migration window.
- No automatic Muse/Amani watcher/worker, secret provisioning, phone claim/callback E2E or carrier delivery evidence. A queue acknowledgement means only accepted into the CRM outbox. No SMS was sent to a customer.
- Physical thermal printer make/model compatibility and actual black-and-white output remain unverified. Browser print-request logging is not proof of physical printing.
- Preserve the 29-Nov security closure: no anonymous INSERT into `crm_messages`; `crm_messages_anon_insert` remains absent; EXECUTE on `crm_messages_fill_owner()` remains revoked for anon/authenticated/PUBLIC.
- PR #92 remains Draft/unmerged. No Production deploy, live DDL/data, Square action, real payment or customer communication.

## ÚLTIMO PASO

**Done:** corrected the optimistic queue-state defect; added regression tests; exact code/test HEAD `a2b28f1925ed4ba14355587539a4da08de795a17` passed CRM 6/6 and Square security. How This Works §60 and this continuity record document the change.

**Next:** obtain an authorized exact-head Preview and test with synthetic trip/passenger data: open a saved receipt, resend by text, observe SUBMITTING → IN OUTBOX only after server acknowledgement, and verify the exact snapshot-derived text and destination in Messages/cloud queue. Continue authenticated receipt API test preparation only within approved cost/safety gates.

**Blocked:** Preview quota; live receipt schema pending Miguel's backup confirmation and exact migration-window approval; authenticated Supabase Auth E2E/cost approval; Muse/Amani phone watcher and secrets; physical printer test. No real SMS, no migration, no merge, no Production deployment.
