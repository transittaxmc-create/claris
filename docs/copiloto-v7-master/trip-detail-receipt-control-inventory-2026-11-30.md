# Trip Detail + Receipt — control inventory and evidence register

Date: 2026-11-30  
PR: #92 — feat/copiloto-v7-independent-trip-receipts  
Source review: components/copiloto/crm/reservas.tsx, components/copiloto/crm/logos.tsx, components/copiloto/crm/photos-block.tsx, components/copiloto/crm/trip-receipt-print.tsx.

## Evidence rule

This is a source-discovered inventory, not proof of interaction. Static control-wiring assertions check that handlers/links are present. They do not click controls, prove browser navigation, confirm persisted API state, or validate negative paths. Every row remains **NOT VERIFIED** until a Preview/browser exercise records the actual result. Rendered Preview discovery may reveal additional controls; add them before claiming 100% coverage.

## Trip Detail controls

| Control / function | Source behavior present | Evidence / classification |
|---|---|---|
| Select reservation from list | Opens selected reservation detail | Static source assertion; NOT VERIFIED interaction |
| Search reservations | Updates reservation query filter | Source inspected; NOT VERIFIED |
| New reservation | Opens new reservation form | Static source assertion; NOT VERIFIED |
| Back / close detail | Clears selected reservation UI state | Source inspected; NOT VERIFIED |
| Call passenger | tel: link from passenger phone | Static source assertion; NOT VERIFIED device handoff |
| Advance trip stage | Calls advanceStage | Static source assertion; NOT VERIFIED state/persistence |
| Car mode | Opens car mode for current trip | Static source assertion; NOT VERIFIED |
| Full Route | Google route link for trip route | Static source assertion; NOT VERIFIED Maps handoff |
| Pickup Google Maps | NavLogos creates Google Maps link for pickup address/coordinates | Static source assertion; NOT VERIFIED |
| Pickup Waze | NavLogos creates Waze link for pickup address/coordinates | Static source assertion; NOT VERIFIED |
| Destination Google Maps | NavLogos creates Google Maps link for destination address/coordinates | Static source assertion; NOT VERIFIED |
| Destination Waze | NavLogos creates Waze link for destination address/coordinates | Static source assertion; NOT VERIFIED |
| “I've arrived” preparation | Calls GPS arrival verification and queues approval-protected outbound message | Source inspected; NOT VERIFIED end-to-end; never claims dispatch |
| Mark flight landed | Updates flight status + landed timestamp | Static source assertion; NOT VERIFIED persistence |
| Mark flight delayed | Updates flight status | Static source assertion; NOT VERIFIED persistence |
| Mark flight cancelled | Updates flight status | Static source assertion; NOT VERIFIED persistence |
| Track Flight Live | Calls flight lookup handler | Static source assertion; provider/live result NOT VERIFIED |
| Add Note | Opens note editor | Static source assertion; NOT VERIFIED |
| Cancel note | Clears draft and closes editor | Static source assertion; NOT VERIFIED |
| Save Note | Updates reservation notes | Static source assertion; NOT VERIFIED API persistence |
| Set fare | Opens reservation edit form | Static source assertion; NOT VERIFIED |
| CHARGE | Opens payment selection sheet; does not itself prove payment | Static source assertion; payment method E2E NOT VERIFIED |
| View / Hide photos | Toggles photo panel | Static source assertion; NOT VERIFIED |
| Add Photo | Opens file picker; photo block stores local copy and may upload to private cloud | Static source assertion; upload/download/delete/auth E2E NOT VERIFIED |
| Remove photo | Removes local/cloud object and updates reservation photo list | Source inspected; NOT VERIFIED |
| Status selector | Calls reservation update on status change | Static source assertion; NOT VERIFIED persistence |
| Edit | Opens edit form for current reservation | Static source assertion; NOT VERIFIED |
| Delete | Browser confirmation, then remove reservation and close detail | Static source assertion; confirm/cancel + DB E2E NOT VERIFIED |

## Reservation form controls reachable from Trip Detail

| Control / function | Source behavior present | Evidence / classification |
|---|---|---|
| Close form | Calls close | Static source assertion; NOT VERIFIED |
| Pickup GPS capture | Calls GPS handler for pickup address | Source inspected; NOT VERIFIED permission/device/accuracy |
| Destination GPS capture | Calls GPS handler for dropoff address | Source inspected; NOT VERIFIED permission/device/accuracy |
| Suggested pickup/destination places | fillPlace fills selected suggested address | Source inspected; NOT VERIFIED |
| Passenger name / phone | Controlled form fields | Source inspected; NOT VERIFIED save/reload |
| Service date / pickup time | Controlled form fields | Source inspected; NOT VERIFIED save/reload |
| Passenger count | Numeric field with minimum 1 | Source inspected; NOT VERIFIED |
| Pickup kind / airport | Controlled selectors | Source inspected; NOT VERIFIED |
| Airline / flight / date / scheduled arrival | Controlled flight fields | Source inspected; NOT VERIFIED |
| Terminal / gate | Controlled fields | Source inspected; NOT VERIFIED |
| Fare editor | Price edit control opens fare editor | Source inspected; NOT VERIFIED save/reload |
| Wait minutes | Controlled numeric/text field | Source inspected; NOT VERIFIED |
| Status | Controlled selector | Source inspected; NOT VERIFIED |
| Tip | Money field with nonnegative clamp | Source inspected; SQL persistence test exists, API authenticated round-trip NOT VERIFIED |
| Luggage count | Nonnegative integer field | Source inspected; SQL field test exists, API authenticated round-trip NOT VERIFIED |
| Payment method / paid state | Controlled selectors; paid timestamp may be set | Source inspected; provider/payment E2E NOT VERIFIED |
| Notes | Controlled text field | Source inspected; NOT VERIFIED |
| Photos | Reuses photo block for edit form | Source inspected; NOT VERIFIED |
| Cancel | Closes edit form | Static source assertion; NOT VERIFIED |
| Save | Calls reservation save handler | Static source assertion; NOT VERIFIED API POST/GET |

## Receipt controls

| Control / function | Source behavior present | Evidence / classification |
|---|---|---|
| Create / View Receipt | Authenticated POST creates or reuses a server snapshot, then loads history | CRM source-contract tests PASS; authenticated Supabase API POST/GET NOT VERIFIED |
| Saved history entry | Selects and opens the stored snapshot for that version | Static source assertion; NOT VERIFIED browser interaction |
| Close (X) | Closes receipt management overlay | Static source assertion; NOT VERIFIED |
| Print Saved Receipt | POSTs print_requested, then calls window.print() | Source/test assertions PASS; actual print dialog NOT VERIFIED |
| Email Draft | Opens mailto draft only | Source/test assertions PASS; delivery NOT IMPLEMENTED |
| Done | Closes receipt management overlay | Static source assertion; NOT VERIFIED |

## Test and environment evidence

- CRM synthetic validation run #680 passed on source head be6400e72d27c75c9a1d80088bab37069fa87860; the later #687 run also passed all four jobs on source head 7d8005619565110ed09141a65571479289add2da.
- Square payment/OAuth security #606 and #613 passed on the corresponding exact heads.
- The PostgreSQL 17 disposable test proves RLS owner A/B row isolation, composite cross-owner FK rejection, unique receipt versions and append-only receipt/delivery rows. It does not exercise the Next.js API through Supabase Auth.
- Additional static source-control assertions were added in tests/trip-receipt-security.test.mjs; run #688 is pending for the new source-inventory assertions.
- Exact-head Vercel Preview creation for copiloto-v7-review was blocked by HTTP 402 api-deployments-free-per-day (retry after 24 hours). No exact-head screenshots exist.
- B/W 80 mm CSS is source/test verified only. No browser print-dialog capture or physical printer output exists.

## Blockers / next actions

1. After Vercel quota reset, create Preview for the latest exact PR head and capture desktop/mobile screenshots.
2. Run authenticated API POST→GET, history/reprint event, and two-owner denial in an isolated Supabase Auth/PostgREST test project. Do not use live CRM customer data or synthetic live users.
3. Click every row above individually in Preview; record success, cancellation, error, resulting state/navigation/API response, and screenshot/evidence ID. Expand inventory if rendered UI reveals more controls.
4. Miguel performs physical B/W terminal/printer test after safe browser print-dialog review.
5. Receipt production migration remains NOT EXECUTED pending Miguel's verified backup/restore confirmation and separate migration approval. No merge or Production deployment.

## ÚLTIMO PASO

Await run #688 for the new static inventory assertions. Then, after the Vercel quota reset, deploy the latest exact PR #92 head to copiloto-v7-review, run isolated authenticated API tests, and perform the individual Preview button tests. Keep PR #92 Draft/unmerged and the production migration blocked on backup confirmation.


## Latest source-test checkpoint

- Static control wiring inventory assertions passed in CRM run **#694** on source head `edaea9ed51b332f384d6708fbc78def4df39ec28`. This is source-contract evidence only, not click evidence.
- Current exact head `322f9b7b7020e9a68aa5089f25cda5196c88b487` includes a wider deterministic receipt-number identifier. CRM run **#695** is pending final completion; source tests, TypeScript and Trip Detail PostgreSQL passed so far.
- Preview still blocked by HTTP 402 daily quota; no screenshot, click test, print-dialog capture or physical printer evidence.


## Final exact-code CI result

- CRM synthetic validation **#695 SUCCESS** on code head `322f9b7b7020e9a68aa5089f25cda5196c88b487`: all four jobs passed, including this source-control inventory test, both disposable PostgreSQL integrations, changed-scope TypeScript and Next.js build.
- Square security **#621 SUCCESS** on the same code head.
- Current documentation branch head: `c9713037c4ccbcd880aa745b101a22bd6f3f32cb`; later commits were documentation-only.
- No Preview screenshots or real button clicks are available due Vercel HTTP 402 daily quota. All controls remain NOT VERIFIED at interaction level. No authenticated API POST→GET in a real isolated Auth environment and no physical print evidence.

## Miguel production reproduction — receipt action independence (2026-11-30 18:38 EST)

Miguel reproduced the production defect with a customer: selecting **Send receipt by text** in the payment sheet marks the trip paid and closes the only receipt-choice surface. The paid Trip Detail cannot reopen that payment sheet, so the legacy flow offers no later print path. The test text went to a test number; absence of a visible bounce is not delivery confirmation.

**PR #92 source comparison — VERIFIED against this reproduction:** `TripReceiptPrint` is mounted directly in Trip Detail after the fare/payment card, outside the payment sheet and without a `!r.paid` or `receiptChoice` gate. It remains available for a completed/paid trip. From that persistent Trip Detail control, the driver can open/create the saved immutable receipt snapshot and choose **PRINT SAVED RECEIPT** even if the legacy payment-sheet choice was text. The saved-receipt screen also retains **RESEND SAVED RECEIPT BY TEXT** and print independently; printing does not consume text, and text does not consume printing. Reopening the saved receipt from history permits repeat print/text actions.

**Evidence boundary:** this is direct source-level verification of the exact post-text/paid-trip scenario against Miguel's production reproduction, reinforced by the static regression assertion added with this entry. It is not yet Preview/browser click E2E or a physical print test; those remain NOT VERIFIED due the existing Preview/printer gates. The legacy payment sheet still has its one-choice behavior; PR #92's independent Trip Detail receipt actions are the recovery path.

### ÚLTIMO PASO
1. **Verified against Miguel's 18:38 production reproduction:** in PR #92, a completed/paid trip retains `CREATE / VIEW RECEIPT` in Trip Detail; after text was chosen in the payment sheet, the driver can open the saved receipt and print it. Print and saved-text resend remain independent and repeatable from the saved receipt screen. Static regression assertion added; browser click E2E remains NOT VERIFIED.
2. After Vercel quota reset, create exact-head Preview, capture desktop/mobile screenshots, and click the paid-trip → CREATE/VIEW → PRINT SAVED RECEIPT sequence, plus print→text and repeat actions.
3. Run authenticated receipt POST→GET/history and two-owner denial in an isolated Auth/PostgREST test environment after Miguel approves the stated compute cost.
4. Miguel performs the physical B/W 80 mm printer test. Keep PR #92 OPEN / DRAFT / UNMERGED; production receipt migration remains unexecuted pending verified backup/restore and separate approval.

## Miguel return-path requirement — completed jobs and payment correction (2026-11-30 18:42 EST)

Miguel adds a second half to the completed-trip workflow: from a clear list of today's processed jobs, find the passenger, open that exact completed trip, then reprint/resend the receipt and correct an incorrectly recorded payment method.

**Source audit of PR #92 HEAD before this note (`e5676c265f2f47881bee06f796726c878a5c6efd`):**

- **Partially covered — completed-trip navigation:** `ReservasTab` already has a `PAST & COMPLETED` section. Its search matches passenger name and pickup/drop-off addresses; each result row opens that exact reservation via `ctx.openReservation(r.id, "reservations")`. Today's completed trips are included in this mixed historical list. However, there is no distinct `TODAY'S COMPLETED JOBS` / processed-today view or explicit today grouping, so the requested obvious daily return path is not fully delivered.
- **Covered at source level — open exact trip and receipt actions:** selecting a completed row opens its Trip Detail, where the persistent `TripReceiptPrint` control remains available. The prior 18:38 post-text → paid-trip → print recovery finding remains source-verified; browser interaction is NOT VERIFIED.
- **Missing — payment-method correction:** Trip Detail displays `paymentMethod` and payment metadata but has no edit/correction action when `r.paid` is true. The existing CHARGE action only appears while unpaid. The reservation model has `paymentMethod`, `payVia`, `paidAt` and `payRef`; generic `ctx.updateReservation` can persist a patch, but there is no dedicated, guarded, auditable correction flow. No payment method was changed by this work.

**Required implementation:** add a clearly labeled daily processed/completed-jobs entry point with passenger search and direct opening of the selected trip; add a completed-trip payment correction action that records the previous and new method, timestamp, actor and reason in an append-only audit record. Updating the CRM's recorded method must not imply a refund, transfer, reversal or modification of an actual Square/provider transaction. For Square/provider payments, any external correction/reconciliation must remain a separate explicitly authorized operation. Preserve immutable receipt snapshots; if the payment method is corrected, issue a new receipt version or correction record rather than silently mutating an already-issued snapshot.

### ÚLTIMO PASO
1. **Receipt return path:** source-verified in PR #92 — after a completed trip, Trip Detail retains receipt create/view, print and saved-text resend independently. Browser click E2E remains NOT VERIFIED.
2. **Completed-job navigation:** PARTIAL — `PAST & COMPLETED` + passenger/address search + direct row-to-trip navigation exists; a dedicated, obvious today's processed-jobs view/group is still MISSING.
3. **Payment-method correction:** MISSING — no paid-trip correction UI or append-only audit trail. Implement as a guarded CRM-record correction with old/new value, actor, timestamp and reason; never mutate/reverse real provider payments implicitly.
4. Next: implement items 2–3 on PR #92; add regression tests for today's completed list, exact reservation opening, paid-method correction and audit trail; then Preview/click tests after quota reset. Keep PR #92 OPEN / DRAFT / UNMERGED; no production migration, live payment action, or deployment without the existing approval gates.
