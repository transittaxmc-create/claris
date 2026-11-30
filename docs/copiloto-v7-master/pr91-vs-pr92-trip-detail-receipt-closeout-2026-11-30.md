# PR #91 vs PR #92 — formal Trip Detail / Receipt comparison and closeout inventory

Date: 2026-11-30 (America/New_York)
Repository: `transittaxmc-create/claris`
Canonical tracking: GitHub Issue #87
Working decision: PR #92 remains the selected Trip Detail + independent Receipt review base. This report documents evidence and does not authorize merge, deployment, live DDL, customer communication, or payment.

## 1. Exact GitHub state and CI

### PR #91 — Trip Detail aligned to original handout
- URL: https://github.com/transittaxmc-create/claris/pull/91
- State: OPEN / DRAFT / UNMERGED.
- Base: `main` at `3429729554e4eb0171f730033b643c9a0db742d3`.
- Head: `feat/copiloto-v7-trip-detail-handout` at `f3b87d386df1c3abfed62af2a4dce41e3b9e7b74`.
- Changed files: 21; additions 1,521; deletions 92.
- Exact-head CRM synthetic push validation run #568 (`46449874971`): SUCCESS.
- The run is the CRM workflow only; it does not prove every button, live authenticated persistence, RLS owner isolation, mobile rendering, or physical printing.

### PR #92 — Independent Trip Receipt Preview
- URL: https://github.com/transittaxmc-create/claris/pull/92
- State: OPEN / DRAFT / UNMERGED.
- Base: `feat/copiloto-v7-reservation-scanner-audit` at `5e48eb59aadf9e42dbc056c2fd100b3ca9ae56f8` (not `main`).
- Head at this audit: `28c6aff2ae7f395498e0d51122b9b23d5763c5ab`.
- Changed files: 19; additions 1,390; deletions 58.
- Exact-head CRM synthetic push validation run #653 (`46509551411`): SUCCESS. Both jobs completed:
  1. Synthetic push endpoint tests — SUCCESS.
  2. Next.js source build — changed-scope TypeScript step SUCCESS; Next.js build SUCCESS.
- Exact-head Square payment/OAuth security run #579 (`46509550381`): SUCCESS.
- Historical requested SHA `3f5fef9df24b407daafb30f9c683c4140fe8ebc1`: CRM run #652 SUCCESS, including changed-scope TypeScript and Next.js build; Square security run #578 SUCCESS. This is historical evidence, not a replacement for #92 current head #28c6.
- Vercel exact-head Preview and rendered browser/iPhone screenshots are not verified. Earlier Vercel Preview attempts were rate-limited; an older READY Preview is not evidence for this head.

## 2. Formal branch and scope comparison

| Dimension | PR #91 | PR #92 |
|---|---|---|
| Intended role | Original-handout Trip Detail implementation | Selected integration base for Trip Detail plus independent receipt-management/print surface |
| Target base | `main` | Scanner audit branch `feat/copiloto-v7-reservation-scanner-audit` |
| Scope | Trip Detail UI, mapping, GPS-arrival route/helper, photos, wait/stage logic, tests and specification | Trip Detail/Receipt, CRM mapping/state changes, arrival logic, receipt snapshot/print components, receipt security regression test, continuity docs |
| Receipt architecture | Earlier Trip Detail receipt panel/receipt-choice behavior in the lineage; not a durable independent receipt ledger | Separate dark receipt-management screen and text-only B/W 80 mm browser-print document; no durable receipt ledger yet |
| Tip | Migration/mapping work in lineage; live authenticated write/read still not demonstrated | Tip mapping and total calculation included; live authenticated write/read still not demonstrated |
| CI | Exact branch-head CRM workflow #568 PASS | Exact current head CRM #653 PASS and Square #579 PASS |
| Main unresolved proof | authenticated Supabase POST/GET, RLS isolation, mobile visual QA, button E2E | same, plus immutable receipt storage/history and print/email behavior |
| Merge status | Draft; no merge | Draft; no merge |

GitHub compare of the two branch tips reports a divergent history (merge base `37770c0ec2d803bb4be93f40102ac4ef6a18447f`; PR #92 branch tip 348 commits ahead and 90 behind PR #91 branch tip). This is a branch-history comparison, not a claim that 348 PR #92 changes are all unique user-facing functionality. PR #92's actual review diff is against the scanner-audit base above. Do not rebase, retarget, or merge either PR as part of this audit. The selected PR #92 base decision is preserved; the dependency on the scanner-audit base must remain visible during merge planning.

## 3. Live CRM read-only audit (project `mimgwleghecseoymgdug`)

- Project status: ACTIVE_HEALTHY; PostgreSQL 17.
- `crm_reservations` exists and RLS is enabled. Owner-scoped authenticated SELECT/INSERT/UPDATE/DELETE policies are present.
- `crm_messages` exists and RLS is enabled. Owner-scoped authenticated SELECT/INSERT/UPDATE/DELETE policies are present.
- No anonymous `crm_messages` INSERT policy exists; named policy `crm_messages_anon_insert` is absent; anon has no table INSERT grant.
- `crm_messages_fill_owner()` EXECUTE privilege is absent for anon, authenticated, and PUBLIC.
- Receipt tables `crm_trip_receipts` and `crm_trip_receipt_deliveries` do not exist in the live database.
- The receipt SQL is a review-only proposal. No live DDL or data write was performed during this audit.
- The above is a read-only audit of the live CRM project; it is not a runtime RLS test using two authenticated users and does not prove that all app API paths enforce owner isolation.

## 4. Tip persistence — evidence and limitation

Verified:
- `CRMReservation.tipAmount` is optional numeric model data.
- `reservationToRow` maps it to `tip_amount`; `rowToReservation` maps `tip_amount` back to `tipAmount`.
- Live `crm_reservations.tip_amount` exists and has a nonnegative check.
- Trip Detail state POST uses a strict reservation upsert; it does not strip tip/route fields and then acknowledge success.
- Receipt calculation uses the shared `chargeTotal` and renders a separate Tip line. The code path avoids adding tolls twice for all-inclusive fares.

NOT VERIFIED:
- No authenticated POST followed by GET/read-back using a synthetic reservation was run.
- No new row was written to the live CRM; no approved isolated Supabase test branch/project is available in this work session.
- Existing CI run #653 does not run a disposable PostgreSQL persistence test for tip; its two jobs are synthetic source/endpoint regression tests and source build.
- Cross-session/cross-device restore and two-owner isolation are not proven.

Required next action: run POST/GET and owner-isolation tests against an approved isolated CRM test database or a disposable PostgreSQL/Supabase Auth harness. Do not write test rows into the live CRM.

## 5. Function-by-function inventory — Trip Detail

Classification uses Miguel's rule: code presence or static source assertions are not interaction proof. Unless a specific interaction plus resulting behavior is evidenced, the function is NOT VERIFIED.

| Function / control | Source status | Test/evidence | Closeout status |
|---|---|---|---|
| Passenger Call | Call control is present when a phone is available | No click/device call-result test | NOT VERIFIED |
| Pickup Google Maps | Pickup navigation affordance/source exists | No individual click/encoded destination assertion or device handoff evidence | NOT VERIFIED |
| Pickup Waze | Navigation component exposes Waze choice/source | No individual click/encoded destination assertion or device handoff evidence | NOT VERIFIED |
| Pickup stage action | Stage controls/helper are present in Trip Detail flow | No rendered click + persisted transition E2E on this head | NOT VERIFIED |
| Destination Google Maps | Destination navigation affordance/source exists | No individual click/encoded destination assertion or device handoff evidence | NOT VERIFIED |
| Destination Waze | Navigation component exposes Waze choice/source | No individual click/encoded destination assertion or device handoff evidence | NOT VERIFIED |
| Destination stage action | Stage controls/helper are present in Trip Detail flow | No rendered click + persisted transition E2E on this head | NOT VERIFIED |
| “I've arrived” quick message | Source queues an approval-pending outbound item; UI states it has not been sent | Static source assertion in `tests/trip-receipt-security.test.mjs`; no outbox-to-phone dispatch or delivery receipt | NOT VERIFIED as an end-to-end function; actual sending BLOCKED pending D-2 and connected dispatcher |
| Edit reservation | Edit sheet and tip/luggage fields are present | No per-control open/edit/save/reload E2E | NOT VERIFIED |
| Delete reservation | Delete confirmation text/flow is present | No confirm/cancel + resulting DB state E2E | NOT VERIFIED |
| Add Photo | File picker, local-first copy and optional signed cloud upload code are present | No upload/download/delete/authenticated storage E2E | NOT VERIFIED |
| Add Note | Note action/field is present in Trip Detail | No add/save/reopen E2E | NOT VERIFIED |
| FULL ROUTE | Completed-trip route action exists | Static source assertion only; no external Maps launch test | NOT VERIFIED |
| Flight status controls | Operator-entered status and landed timestamp fields exist | No provider confirmation; no full persistence/reload test | NOT VERIFIED |
| Live traffic ETA | No verified traffic routing provider/result | No evidence | NOT IMPLEMENTED / BLOCKED |
| GPS arrival | Server endpoint validates pickup pin, <=100m distance, <=50m accuracy and <=60s age; conditional stage update is present | Prior branch lineage has synthetic helper/route checks; current #92 run #653 does not run boundary/integration test suite | NOT VERIFIED on current head; boundary/E2E BLOCKED |
| Tip and luggage | Form/model/mapping/charge calculation source exists | Static source assertions only; no real write/read-back | NOT VERIFIED |
| Wait timer | Timestamp-based timing helper/source exists | No current-head live persistence/reload interaction evidence | NOT VERIFIED |

## 6. Function-by-function inventory — Receipt

| Function / control | Source status | Test/evidence | Closeout status |
|---|---|---|---|
| Create / View Receipt | Builds a client-side snapshot and opens dark management screen | Static source assertion only; no saved row exists | NOT VERIFIED as durable receipt creation |
| Receipt business identity | Transport = Island City Transit; taxes = Brakha Group Tax Services mapping exists | Source inspection; Trip Detail call site selects transport | NOT VERIFIED for Taxes workflow; no Tax-area issuance call site in this PR |
| Receipt snapshot immutability | Snapshot object is frozen in client memory | No durable server snapshot/hash/version record | NOT IMPLEMENTED / BLOCKED by absent receipt tables/API |
| Print Receipt | Calls browser `window.print()`; separate black-text-on-white thermal document and 80mm print CSS exist | Static source assertion only; no print dialog/browser/physical printer evidence | NOT VERIFIED |
| Email Receipt | Opens a prefilled `mailto:` draft if an email exists | Source inspection; no SMTP/provider send or delivery receipt | NOT VERIFIED as email delivery; draft-only behavior |
| Done / Close | Closes local receipt overlay state | No rendered click test | NOT VERIFIED |
| Receipt history | Live `crm_trip_receipts` and `crm_trip_receipt_deliveries` tables are absent | Live schema read-only query returned no matching tables | NOT IMPLEMENTED / BLOCKED |
| Reprint from saved snapshot | No durable snapshot/history lookup path | No saved receipt row or reprint endpoint | NOT IMPLEMENTED / BLOCKED |
| Print delivery history | SQL proposal supports append-only browser_print events, but is not applied and no API writes events | No row/API evidence | NOT IMPLEMENTED / BLOCKED |
| Business-specific thermal print | B/W text layout maps business identity by area | Source only; no rendered output or physical printer result | NOT VERIFIED |

## 7. Receipt schema and security gate

The SQL proposal at `supabase/proposals/20261130_independent_trip_receipts.sql` defines owner-linked receipt snapshots and append-only browser-print delivery events with forced RLS, authenticated read-only access, service-role-only writes, and immutable-row triggers. It remains REVIEW ONLY and has not been applied.

The live database does not contain these tables. Miguel's separately recorded backup confirmation / exact migration approval is required before live DDL. No migration was executed.

## 8. D-2 — deliberately not a blocker for this work

Miguel has not yet answered whether the Samsung S26 Ultra → Muse/Amani bridge should become the authenticated automatic SMS dispatch route. This leaves actual phone dispatch BLOCKED. It does not block code audit, receipt design, synthetic tests, branch comparison, or documentation. No SMS is sent by this report.

## 9. Safety and merge gates

- PR #92 remains OPEN / DRAFT / UNMERGED.
- No Production deployment.
- No live CRM test writes or receipt DDL.
- No real customer payments or messages.
- No message to Mr. Shah.
- The `crm_messages_anon_insert` policy remains absent and anonymous INSERT remains revoked.
- No merge until CI is green on the exact current PR head and Miguel explicitly approves merge.
