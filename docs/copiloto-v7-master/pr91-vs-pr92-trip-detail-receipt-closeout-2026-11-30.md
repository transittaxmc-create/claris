# PR #91 vs PR #92 — formal Trip Detail / Receipt comparison and closeout

**Snapshot:** 2026-11-30 19:42 EST (GitHub timestamps may display as 2026-12-01 UTC)  
**Repository:** `transittaxmc-create/claris`  
**Canonical tracking:** Issue #87  
**Decision:** PR #92 remains the selected Trip Detail + Receipt review base. This comparison is evidence only; it does not authorize merge, Production deployment, live DDL, customer communication, or payment.

## 1. Current GitHub state

| Field | PR #91 | PR #92 |
|---|---|---|
| URL | https://github.com/transittaxmc-create/claris/pull/91 | https://github.com/transittaxmc-create/claris/pull/92 |
| Title | Trip Detail aligned to original handout | Independent Trip Receipt Preview |
| State | OPEN / DRAFT / UNMERGED | OPEN / DRAFT / UNMERGED |
| Mergeable | false at snapshot | true at snapshot |
| Base | `main` | `feat/copiloto-v7-reservation-scanner-audit` |
| Base SHA | `3429729554e4eb0171f730033b643c9a0db742d3` | `5e48eb59aadf9e42dbc056c2fd100b3ca9ae56f8` |
| Head branch | `feat/copiloto-v7-trip-detail-handout` | `feat/copiloto-v7-independent-trip-receipts` |
| Head SHA | `f3b87d386df1c3abfed62af2a4dce41e3b9e7b74` | `ba2077ba6ddac3e95feba04f06285275c4dfd13e` |
| PR diff | 21 files; 1,521 additions; 92 deletions | 32 files; 3,530 additions; 95 deletions |
| Commits in PR metadata | 88 | 176 |

**Important branch distinction:** #91 targets `main`; #92 targets the reservation-scanner-audit branch. #92 is not a direct main-based release candidate. Preserve the previously approved isolated-port plan when preparing the eventual main-based delivery; do not retarget, rebase, merge, or combine branches implicitly.

## 2. Exact-head CI evidence

### PR #91
- CRM synthetic push validation run **#568** (`46449874971`) on exact head `f3b87d386df1c3abfed62af2a4dce41e3b9e7b74`: **SUCCESS**.
- Current PR metadata still reports `mergeable=false`.
- Vercel contexts include rate-limit failures; an older review Preview success is not evidence of a current PR #92 Preview and does not replace a fresh exact-head test.

### PR #92
- Current code head at this snapshot: `ba2077ba6ddac3e95feba04f06285275c4dfd13e`.
- CRM synthetic validation run **#733** (`46545168078`): **SUCCESS**, all five jobs:
  1. Synthetic push endpoint tests — PASS.
  2. Next.js source build — changed-scope TypeScript — PASS.
  3. Next.js production build with synthetic/no production credentials — PASS.
  4. Trip Detail migration integration on disposable PostgreSQL 17 — PASS.
  5. Receipt ownership/immutability on disposable PostgreSQL 17 — PASS.
  6. Paid-trip payment correction audit/owner isolation on disposable PostgreSQL 17 — PASS.
- Square payment/OAuth security run **#659** (`46545167961`): **SUCCESS**.
- The final payment-correction TypeScript fix is in `ba2077b`: async handler uses the stable `paymentReservation` reference. Both workflows above ran after that commit.
- Vercel contexts `Vercel – copiloto-v7-review` and `Vercel – claris` are **FAILURE** because the provider returned HTTP 402 `api-deployments-free-per-day` / build-rate limit. No exact-head Preview URL or screenshots are available. Do not change billing or plan automatically.

## 3. File-by-file scope comparison

### PR #91 — 21 changed files

| File | Purpose in #91 |
|---|---|
| `.github/workflows/crm-push-tests.yml` | Trip Detail test/build workflow coverage. |
| `app/api/crm/state/route.ts` | CRM state persistence contract changes. |
| `app/api/crm/trips/[id]/arrive/route.ts` | GPS arrival API boundary. |
| `components/copiloto/crm/arrival.ts` | Client arrival verification helper. |
| `components/copiloto/crm/hoy.tsx` | Current-day / active-trip view changes. |
| `components/copiloto/crm/photos-block.tsx` | Trip photo UI changes. |
| `components/copiloto/crm/reservas.tsx` | Trip Detail and reservation UI changes. |
| `components/copiloto/crm/sheets.tsx` | Reservation/payment sheets and fare presentation. |
| `components/copiloto/crm/types.ts` | Reservation model additions. |
| `components/copiloto/how-it-works-screen.tsx` | User-facing technical continuity notes. |
| `docs/copiloto-v7-master/TRIP-DETAIL-MIGRATION-PROPOSAL-2026-11-30.sql` | Review-only schema proposal. |
| `docs/copiloto-v7-master/TRIP-DETAIL-SPEC-2026-11-30.md` | Original requirements/specification. |
| `docs/copiloto-v7-master/TRIP-DETAIL-VISUAL-PROPOSAL-AND-APPROVAL-2026-11-30.md` | Visual reference and approval record. |
| `lib/crm/crm-cloud.ts` | Reservation row/type mapping. |
| `lib/crm/trip-arrival.ts` | Server-side GPS arrival rules. |
| `lib/crm/trip-timing.ts` | Trip-stage/wait timing helpers. |
| `package.json` | Test/build script changes. |
| `tests/crm-trip-detail-mapping.test.ts` | Source mapping assertions. |
| `tests/crm-trip-detail-postgres.integration.sql` | Disposable PostgreSQL field persistence/constraint test. |
| `tsconfig.json` | TypeScript project inclusion changes. |
| `tsconfig.trip-detail.json` | Scoped Trip Detail TypeScript configuration. |

### PR #92 — 32 changed files relative to its own scanner-audit base

| File | Purpose in #92 |
|---|---|
| `.github/workflows/crm-push-tests.yml` | Expands CI to receipt, payment correction, Trip Detail PostgreSQL and source-contract checks. |
| `app/api/crm/receipts/route.ts` | Authenticated receipt create/reuse, history/detail and print-request API. |
| `app/api/crm/reservations/[id]/payment-method/route.ts` | Authenticated paid-trip payment-method correction and audit read API. |
| `app/api/crm/state/route.ts` | Strict CRM state persistence/mapping adjustments. |
| `app/api/crm/trips/[id]/arrive/route.ts` | GPS arrival API boundary carried into the selected branch. |
| `components/copiloto/crm/arrival.ts` | Arrival verification helper. |
| `components/copiloto/crm/reservas.tsx` | Trip Detail; today's completed jobs; payment correction UI/history; receipt integration. |
| `components/copiloto/crm/sheets.tsx` | Fare/payment sheet integration and calculation adjustments. |
| `components/copiloto/crm/trip-receipt-print.tsx` | Dark receipt-management UI plus separate text-only B/W 80 mm print document, history, print and text-resend actions. |
| `components/copiloto/crm/trip-receipt.ts` | Receipt presentation/types/helpers. |
| `components/copiloto/crm/types.ts` | Tip, luggage, trip and receipt-related model additions. |
| `components/copiloto/how-it-works-screen.tsx` | Updated operating/security/continuity guidance. |
| `docs/copiloto-v7-master/TRIP-DETAIL-MIGRATION-PROPOSAL-2026-11-30.sql` | Review-only Trip Detail schema proposal; not executed. |
| `docs/copiloto-v7-master/completed-jobs-payment-correction-2026-11-30.md` | Acceptance and safety record for daily completed jobs/payment correction. |
| `docs/copiloto-v7-master/continuity-report-2026-11-29.md` | Expanded continuity history/checkpoints. |
| `docs/copiloto-v7-master/independent-trip-receipt-print-plan-2026-11-30.md` | Screen/document/print behavior and print plan. |
| `docs/copiloto-v7-master/independent-trip-receipt-schema-proposal-2026-11-30.sql` | Receipt schema proposal documentation; review only. |
| `docs/copiloto-v7-master/pr91-vs-pr92-trip-detail-receipt-closeout-2026-11-30.md` | This comparison/evidence register. |
| `docs/copiloto-v7-master/trip-detail-receipt-control-inventory-2026-11-30.md` | Discovered control inventory and evidence boundary. |
| `lib/crm/crm-cloud.ts` | CRM reservation model/row mapping for added fields. |
| `lib/crm/trip-arrival.ts` | Arrival helper carried into this branch. |
| `lib/crm/trip-receipt-snapshot.ts` | Server-built immutable receipt snapshot and deterministic hashes. |
| `lib/crm/trip-timing.ts` | Trip-stage/wait timing helper. |
| `package.json` | Test script update. |
| `supabase/proposals/20261130_independent_trip_receipts.sql` | Receipt storage/RLS/immutability proposal; not executed. |
| `supabase/proposals/20261130_payment_method_correction.sql` | Atomic owner-scoped payment correction/audit proposal; not executed. |
| `tests/crm-payment-method-correction-postgres.integration.sql` | Disposable PostgreSQL payment correction, owner isolation and append-only test. |
| `tests/crm-payment-method-correction.test.mjs` | Source-contract assertions for daily list and correction controls/API. |
| `tests/crm-trip-detail-postgres.integration.sql` | Disposable PostgreSQL Trip Detail migration/write-read test. |
| `tests/crm-trip-receipts-api-security.test.mjs` | Receipt API source security assertions. |
| `tests/crm-trip-receipts-postgres.integration.sql` | Disposable PostgreSQL receipt owner isolation/immutability test. |
| `tests/trip-receipt-security.test.mjs` | Receipt UI/control/source regression assertions. |

**Comparison interpretation:** PR #92's 32-file diff is against its own scanner-audit base, not a direct diff against PR #91. Some scanner infrastructure is inherited from that base and is therefore not repeated in #92's changed-file list. The two PRs have divergent histories (merge base `37770c0ec2d803bb4be93f40102ac4ef6a18447f`; comparing the PR tips reports 443 commits ahead and 90 behind). Do not interpret that raw commit count as unique UI scope. The table above compares each PR's actual changed-file set against its declared base.

## 4. Functional comparison and selected implementation

| Requirement | PR #91 | PR #92 current source |
|---|---|---|
| Trip Detail replaces existing reservation detail | Initial handout implementation | Present; no parallel page. |
| Passenger identity/call/status | Initial pass | Avatar/initials, passenger/call, reservation status and separate IN PROGRESS state. |
| Vehicle and plate | Vehicle identity | Vehicle details and plate shown. |
| Pickup/destination navigation | Initial route controls | Google Maps and Waze actions for pickup/destination; FULL ROUTE for completed trips. |
| Live traffic ETA | Not proven | Still not implemented/verified; scheduled times are not represented as live traffic ETA. |
| Fare/tolls/tip | Tip/persistence remained incomplete | Tip included in total and receipt calculation; all-inclusive fare avoids toll double-counting. Authenticated live write/read remains unverified. |
| Quick “I've arrived” | Arrival helper/API work | Approval-pending outbox item only; no automatic phone dispatch or delivery claim. |
| Receipt screen | Earlier receipt flow | Separate dark management surface and white text-only B/W 80 mm print document. |
| Receipt storage/history | Not durable | Server snapshot/API and history implemented in code; live receipt tables are absent until approved migration. |
| Reprint immutable version | Not durable | Saved snapshot selection/reprint path implemented in code; Auth/PostgREST E2E still pending. |
| Email | Not proven as delivery | Opens a prepared `mailto:` draft only; no send/delivery claim. |
| Today's completed jobs | No dedicated view | **TODAY'S COMPLETED JOBS** entry point, passenger/address search and direct open of the exact trip. Includes service-date-today completions and older trips paid today. |
| Correct paid-trip payment method | Missing | Guarded correction UI; reason required; atomic owner-scoped update + append-only audit proposal. Changes CRM record only, not Square/provider payment. |
| Print output | Not browser/physical verified | B/W print CSS/source assertions; browser print dialog/rendered output and physical printer remain unverified. |

**Selected base:** PR #92 is the stronger current Trip Detail/Receipt implementation and remains the chosen review base. PR #91 remains a reference for its main-based lineage and original handout files; it is not the selected merge target.

## 5. Security, storage and release boundaries

- Receipt and payment-correction SQL files are **PROPOSALS ONLY**. Neither has been applied to the live CRM.
- Receipt history/API code depends on the receipt tables being installed. Until approved storage exists, a missing-schema response is expected; no successful persistent receipt operation against live Supabase is claimed.
- Payment correction API calls an authenticated database function that derives actor/owner from `auth.uid()`, checks that the trip belongs to that owner and is Completed + paid, verifies the expected previous method, then updates and appends audit in one transaction. The proposal is not installed; UI must report storage-not-ready and make no change until then.
- Disposable PostgreSQL tests prove SQL-level behavior in the CI harness. They are **not** authenticated Supabase Auth/PostgREST endpoint POST→GET evidence.
- Isolated Supabase Auth branch for two-owner authenticated receipt API E2E is not created; the quoted compute cost is US$0.01344/hour and requires Miguel's explicit cost approval before branch creation.
- Exact-head Vercel Preview is blocked by HTTP 402 daily build-rate limit. No exact-head screenshots, browser clicks, print-dialog capture or rendered output are available.
- Physical B/W 80 mm print remains Miguel's device/printer test after Preview evidence is available.
- No real customer data or messages, no live payment/Square action, no production DDL, no merge and no Production deploy.
- The 29-Nov security closure remains intact: no anonymous INSERT to `crm_messages`; `crm_messages_anon_insert` remains absent; EXECUTE on `crm_messages_fill_owner()` remains revoked for anon/authenticated/PUBLIC.

## 6. Outstanding evidence and gates

| Item | Current status | Next safe action |
|---|---|---|
| Exact-head CRM/Square CI | **PASS** on #92 code head `ba2077b` (#733 and #659) | Re-run after any code change; doc-only updates must be identified separately. |
| Exact-head Vercel Preview | **BLOCKED** by HTTP 402 daily rate limit | Retry only after quota reset/authorized Preview capacity; do not upgrade billing automatically. |
| Trip Detail/Receipt button-by-button browser E2E | **NOT VERIFIED** | Exercise each control in exact-head Preview with success/cancel/error evidence. |
| Receipt authenticated POST→GET/history/two-owner denial | **NOT VERIFIED** | After Miguel approves isolated Auth branch cost, use two synthetic owners; delete the test branch after evidence capture. |
| Payment correction authenticated API E2E | **NOT VERIFIED** | Test only after approved isolated Auth/storage harness; do not apply the live proposal. |
| Browser print dialog and rendered 80 mm output | **NOT VERIFIED** | Capture from Preview, inspect text-only B/W output. |
| Physical printer/terminal print | **MIGUEL ACTION** | Miguel tests exact printer/terminal after browser evidence; printer make/model compatibility remains separate. |
| Live traffic ETA / route provider | **NOT IMPLEMENTED / NOT VERIFIED** | Do not fabricate ETA; requires a selected route provider and coordinates. |
| “I've arrived” automatic SMS | **BLOCKED outside this PR** | Existing Samsung S26 Ultra → Muse/Amani runtime contract/worker is external; no automatic outbox drain proven. No real send without specific approval. |
| Production migrations | **BLOCKED** | Miguel's verified backup/restore confirmation and separate exact migration-window approval are required. |
| Merge / Production | **NOT AUTHORIZED** | Keep #92 OPEN / DRAFT / UNMERGED. CI success is not merge approval. |

## 7. Latest exact source checkpoint

- PR #92 HEAD: `ba2077ba6ddac3e95feba04f06285275c4dfd13e`.
- Last code change at that head: stable reservation alias in async payment-correction handler; exact-head CRM run #733 and Square run #659 passed.
- Current code includes the daily completed-jobs return path and guarded payment-method correction UI/API/proposal/tests.
- The current docs in this branch had not yet been reconciled with the latest 19:42 EST GitHub state before this revision; this document replaces the earlier stale PR comparison.
- PR #92 remains OPEN / DRAFT / UNMERGED; base remains scanner-audit branch. Preserve the separately approved isolated-port plan for any future main-based delivery.

## ÚLTIMO PASO

1. The formal file-by-file #91/#92 comparison is now reconciled to current PR metadata and the 32-file #92 diff.
2. Record this checkpoint in Issue #87 and update the PR #92 description to reflect current exact-head CI and the completed-jobs/payment-correction additions.
3. Retry exact-head Preview only when the Vercel daily build-rate limit resets or an authorized Preview path is available.
4. Obtain Miguel's explicit approval for the isolated Auth branch compute cost before creating it; then run authenticated synthetic receipt/payment-correction API and two-owner tests.
5. Keep all production DDL unexecuted until verified backup/restore and separate migration approval; keep PR #92 Draft/unmerged and do not deploy Production.
