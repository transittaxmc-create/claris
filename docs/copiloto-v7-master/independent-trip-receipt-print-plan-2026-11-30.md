# Copiloto V7 — Independent Trip Receipt & Print Test Plan
Date: 2026-11-30
Status: NON-PRODUCTION DESIGN / IMPLEMENTATION CHECKPOINT
Branch: `feat/copiloto-v7-independent-trip-receipts`
Base: `feat/copiloto-v7-reservation-scanner-audit` (PR #89 head at branch creation)
Scope: independent trip receipt generation and print workflow; Square Terminal adapter remains a separate, gated integration.

## Safety boundary
- Work in this branch only. Do not merge, deploy, run migrations, configure live secrets, connect a live Square merchant, or use Production.
- Use synthetic CRM records only. Never use Mr. Chad or any real customer record.
- Do not create a payment to make a receipt printable. Receipt generation/printing is not proof of payment.
- Never send SMS/email, publish invoices, charge/refund, or send a print command to physical hardware during this phase.
- Square Sandbox is a provider test environment; it does not establish connectivity to the vehicle's physical Square Terminal.

## Existing test fixture (already present; do not create another)
- Reservation label: `Pasajero Reserva Prueba`
- Reservation ID: `275351ae-460c-416b-8e40-62654a0ec25c`
- Service date/time: `2026-11-30 09:15`
- Current CRM status: `Completed`
- Fare: `$1.00` (test value only)
- Paid: `false`
- Payment method: `TEST_ONLY`
- Receipt choice: `TEST_ONLY`
- Last confirmed update: `2026-11-30 14:27:38.041303+00`
- This fixture was updated directly in the CRM database for test preparation. That did not create a Square payment, receipt, or payment transaction. Preserve it until the test owner explicitly authorizes cleanup.
- Mr. Shah was not changed. Mr. Chad was excluded and must remain untouched.

## Code facts verified on PR #89 head
- `components/copiloto/crm/square-receipt.tsx` retrieves a Square receipt URL for an existing Square payment and opens the URL. It is not a print-job sender.
- `app/api/square/payments/receipt/route.ts` authenticates the CRM user, checks that the Square payment belongs to that user's ledger, requires payment status `completed`, then retrieves/validates the Square receipt URL. It is tied to Square payments, not arbitrary CRM reservations.
- `components/copiloto/crm/reservas.tsx` renders the reservation's fare/payment details. The current `CRMReservation` type has payment and receipt-choice fields, but no immutable receipt snapshot or print-delivery event history.
- Existing Square routes are explicitly Sandbox-oriented. PR #89's own description says required Sandbox secrets are not configured and provider E2E has not run.
- No Square Terminal print action, device pairing flow, custom-receipt print endpoint, or hardware print-result ledger was found in the inspected files.

## Intended product behavior
1. Every completed reservation can produce a Copiloto trip receipt, regardless of payment rail (cash, Zelle, Venmo, Cash App, Square, on-account) and regardless of whether a Square payment exists.
2. The receipt is a historical snapshot of the trip and its financial facts at completion/receipt finalization. It must not silently recalculate from subsequently edited reservation fields.
3. Receipt generation is separate from payment state. A receipt may state “Paid” only when the CRM has a verified payment record; otherwise it must clearly state “Unpaid / Balance due”. The test fixture must remain unpaid.
4. Receipt is linked to the reservation/Trip ID and available from Trip Detail and reservation history. Reprints must use the same saved snapshot and must not mutate the original receipt or payment.
5. Each delivery attempt (print, SMS link, email) is a separate auditable event with channel, requested-at, result/status, provider reference where applicable, and actor. “Requested” must never be presented as “printed”, “sent”, or “delivered”.
6. The print layout must be self-contained and printer-friendly (thermal 80 mm as a supported target plus standard page), with business identity/settings, passenger, trip date/time, pickup, stops, destination, fare, tolls/waiting where applicable, total, payment status/method, and receipt/Trip ID. Omit empty fields; do not invent contact or business details.
7. Print from Copiloto first uses a browser/system print handoff. Physical Square Terminal printing is a distinct adapter and must be implemented only after current Square documentation, device eligibility, merchant pairing and an authorized sandbox/device test path are verified. Do not assume the Terminal API can print arbitrary custom HTML or a custom Copiloto receipt.

## Implementation plan (non-production only)
### A. Receipt record and snapshot
- Define a versioned receipt snapshot schema, immutable after finalization, with reservation ID, receipt number/ID, issue timestamp, trip facts, itemized amounts, currency, payment status/method/reference and source timestamps.
- Use server-side authenticated ownership checks and idempotent create-or-return semantics. One canonical receipt per reservation completion/version; reprint does not create a new financial transaction.
- Persist receipt and delivery-event records in a separately reviewed migration proposal. Do not execute SQL until live-schema/RLS review and explicit authorization.

### B. Receipt preview and browser print
- Add a receipt preview from Trip Detail for any completed reservation, including unpaid and non-Square trips.
- Print action invokes the browser/system print dialog only; no provider or terminal call in this phase.
- Print stylesheet supports 80 mm thermal paper and standard paper, hides CRM navigation/actions, preserves readable typography, and handles page breaks.
- Clearly distinguish “Print” (user/system print dialog opened) from “Printed” (not knowable without printer acknowledgement).

### C. Delivery history
- Add append-only delivery events for print requested/handed off/failed where observable; keep provider/device response separate.
- Reprint uses the exact saved snapshot; log each attempt and do not overwrite the first result.
- SMS/email remain disabled until separately authorized provider integrations and consent/recipient validation are implemented.

### D. Square Terminal adapter — later gated phase
- Research the currently supported Square Terminal API and supported receipt-print behavior using official Square documentation.
- Verify whether Terminal API supports the specific custom receipt payload required; do not infer arbitrary HTML/PDF support from the existence of Terminal actions.
- Verify Sandbox support versus physical device behavior and merchant/device pairing requirements.
- Implement only a dedicated adapter with idempotency, timeout/unknown-state reconciliation and auditable result states.
- Run Sandbox E2E only after explicit permission to configure Preview-only secrets and authorize the Square Sandbox OAuth/device test. Physical device testing requires a separate explicit approval; no live payment is needed to test a non-payment print route if Square officially supports it.

## Acceptance tests
- Completed + unpaid synthetic trip can generate and preview a receipt without setting `paid=true`.
- Completed + paid synthetic trip shows paid only with verified payment evidence.
- Cash/manual and non-Square methods can produce the same receipt artifact.
- Reprinting uses byte-equivalent/version-equivalent saved receipt facts and creates a new delivery event only.
- Editing a reservation after receipt finalization does not change the original receipt snapshot.
- Unpaid receipt cannot show “Paid”; test fixture remains `paid=false`.
- Missing passenger phone/email does not block local preview/print and does not trigger communication.
- Print layout is readable on 80 mm and standard page sizes; empty optional rows are omitted.
- Unauthorized user cannot read another owner's receipt or request its print handoff.
- Duplicate requests are idempotent; timeout/unknown results are not reported as success.
- No Square payment, invoice publish, SMS/email, live hardware command, migration or production deployment occurs in this phase.

## Current blockers / exact next gates
1. Inspect the complete current CRM live schema and RLS design for receipt and delivery-event storage; prepare SQL proposal only.
2. Implement receipt snapshot + authenticated API + UI preview/browser print in this feature branch.
3. Add unit/security tests and run the repository's CRM/Square test workflows and build on the exact head.
4. Review official Square Terminal documentation and establish whether the target receipt format is supported.
5. Only then request the specific Preview Sandbox/device permissions needed. Production, live payments, physical terminal commands, merge and deployment remain separately gated.

## Evidence and limitations
This document records source inspection and the existing synthetic fixture state. It does not claim a receipt has been generated, a printer has printed, Square is connected, or an end-to-end test has passed.

## Official Square Terminal documentation review (2026-11-30)
Source: Square Developer, “Print or Issue Receipts for Cash Payments and Previous Transactions” (Beta release), https://developer.squareup.com/docs/terminal-api/advanced-features/issue-receipts

Verified from the official documentation:
- The Terminal API `RECEIPT` action can print/issue a receipt for a pre-existing Square payment, or for a cash payment after that cash payment is recorded through the Square Payments API.
- A Square Terminal must be paired with a POS application using the Devices API.
- The app needs `PAYMENTS_READ` to get/search Terminal action requests and `PAYMENTS_WRITE` to create/cancel them.
- The developer account must be enabled for Terminal API action webhooks; the device software must be up to date.
- The receipt action requires a `payment_id`; optional `is_duplicate` identifies a reprint and `print_only` requests printing without the buyer receipt-choice screen.
- The action is asynchronous: it starts in `PENDING` and becomes `COMPLETED` after the Terminal finishes printing/issuing.

Important scope boundary:
- This is Square's receipt for a Square payment (including a cash payment first recorded in Square). The documentation does not describe sending arbitrary HTML/PDF or a custom third-party CRM receipt layout to the Terminal.
- Therefore the independent Copiloto trip receipt must first be generated and stored by Copiloto. Browser/system printing is the supported first implementation path. Square Terminal may be used for Square's own payment receipt only when a corresponding Square payment exists and all pairing/permission/webhook requirements are met.
- Do not create a Square cash payment record merely to print a Copiloto receipt unless the underlying cash transaction is genuine, reconciled, and explicitly authorized. Never fabricate a payment for the existing $1 TEST_ONLY fixture.
- Terminal API printing is still not tested: no OAuth scopes/secrets, device pairing, webhook subscription or Terminal action was configured or invoked.

This official review refines the Terminal adapter gate; it does not change the existing test fixture or authorize any payment or physical-device operation.


## Implementation checkpoint — local print surface (2026-11-30)
- Added `components/copiloto/crm/independent-trip-receipt-print.tsx` and mounted it in completed Reservation Detail. The component renders a standalone Copiloto trip receipt and invokes only `window.print()`; print CSS targets 80 mm thermal paper.
- The first layout includes Island City Transit heading, passenger name/phone when present, trip date/time, passenger count, pickup/optional stop/drop-off, airport flight details when applicable, configured vehicle/driver details when present, fare, tolls (marked included when the flat fare is all-inclusive), total, truthful payment status, and Trip reference.
- `TEST_ONLY` is never treated as a payment method or proof of payment. The existing synthetic fixture stays unpaid.
- Important limitation: this first-stage preview is generated from current reservation data at view time. It is **not yet a durable immutable snapshot**, and there is no delivery-history row because the live database has no receipt tables. The preview explicitly discloses that it is not saved to receipt history. A reprint after editing the reservation would therefore reflect current fields until the separately approved persistence API/migration exists.
- Added review-only SQL proposal `independent-trip-receipt-schema-proposal-2026-11-30.sql` for owner-scoped receipt snapshots and append-only browser-print delivery events. It grants authenticated users read access only; writes are intended for a server-side owner-checking API. Proposal NOT EXECUTED.
- No Square API, Terminal action, OAuth, secrets, payment, SMS/email, customer contact, physical print command, migration, merge or deployment was used.


## Implementation update — preview-first receipt and SQL hardening (2026-11-30)

- Completed Reservation Detail now uses the modal preview component before the print action. The operator can inspect the receipt before pressing PRINT RECEIPT; that action calls only `window.print()`.
- The duplicate direct-print component was removed. The preview clearly states that it is not saved to receipt history and cannot confirm printer output.
- `TEST_ONLY` is derived from either payment method or receipt choice, omitted as a payment method, and forces the snapshot's paid state to false. A test-only banner remains visible.
- Added `tests/trip-receipt-security.test.mjs` and `test:trip-receipt`; the CRM pull-request workflow now runs the regression test.
- SQL review found that the earlier proposal copies had diverged. The canonical proposal now includes a reservation/owner composite foreign key, a unique receipt/owner key for the delivery-event FK, forced RLS, authenticated read-only access, service-role-only inserts, and immutable-row triggers. Both proposal paths are aligned. This remains a review artifact only and has NOT been executed.
- Live schema and fixture were read-only checked in CRM project `mimgwleghecseoymgdug`. The existing fixture remains Completed / $1.00 / unpaid / TEST_ONLY.
- Not yet verified: exact-head CI, Preview deployment, rendered iPhone/browser preview, and opening the system print dialog. No physical printer, Square Terminal, payment, message, migration, merge or Production deployment was used.


## Draft PR and exact-head verification — 2026-11-30

- Draft PR #92 opened against `feat/copiloto-v7-reservation-scanner-audit`: https://github.com/transittaxmc-create/claris/pull/92. It remains OPEN / DRAFT / UNMERGED.
- Receipt now includes passenger contact when present, airport/airline/flight, terminal/gate when present, and correctly labels tolls as recorded/included for all-inclusive fares.
- Exact source-level regression assertions: 18/18 PASS. This does not substitute for running the committed Node test file or a browser build.
- No GitHub Actions workflow run/check-run is currently associated with the PR head. Vercel checks are blocked by platform build-rate quota. A READY deployment exists for an older branch commit only and is not evidence for current code.
- The controlled local print test is therefore not yet opened. Await exact-head CI and a fresh non-production Preview before the operator inspects the receipt and chooses PRINT RECEIPT.


## CI result — exact code head f06e5b11 (2026-11-30)

- CRM synthetic validation #46443602627: **66/66 PASS**, including the independent trip receipt regression tests.
- Next.js source build: **SUCCESS**; Next.js compilation completed and application routes were generated.
- Changed-scope TypeScript gate: **PASS**. The workflow reports existing repository-wide errors outside the modified CRM/Square scope; no global type-clean claim is made.
- Square security #46443602675: **16/16 PASS**.
- Vercel Preview remains blocked by platform build-rate quota. The existing READY branch deployment is from older commit `df74d553876870597562454df5a2897b06ac4f5a`, not this receipt implementation. Visual browser/iPhone review and the system print-dialog test remain pending.

## 2026-11-30 — Urgent Trip Detail and receipt correction on PR #92

- Work was performed on `feat/copiloto-v7-independent-trip-receipts` (PR #92), without waiting for Vercel's build quota. PR #92 remains review-only; no merge or Production deployment.
- Replaced the PR #92 ReservationDetail body with the approved handout implementation from PR #91 while retaining PR #92's ReservationScanner integration and independent receipt component. Added the passenger avatar, In Progress indicator, top Full Route/vehicle/plate summary, navigation logos/actions, durable stage/timer flow, GPS arrival verification route, and one-tap arrival-message preparation in the approved page.
- The quick-arrival action only queues an SMS draft in Copiloto's approval outbox. It does not send a message; SMS dispatch remains a separate provider gate.
- Added optional persisted `tipAmount`, luggage and route/flight timestamp fields to the CRM model mapping. Reservation cloud writes are now strict for these fields: no fallback strips them and then acknowledges success. The CRM Trip Detail migration was already applied and verified in the dedicated CRM project under the separately approved PR #91 work; this PR does not execute SQL.
- Updated the shared charge total: standard fare = fare + tolls + waiting + tip; all-inclusive fare = flat fare + tip (tolls/wait remain included, not added twice). The receipt snapshot and print document use the same total, with Tip shown as a separate line.
- Receipt manager is now a separate dark screen with Print Receipt / Email Receipt / Done. The print-only document is a separate 80 mm thermal surface with plain black text on white; the print stylesheet hides all screen UI and colors. Cash is rendered as “Cash” in the English receipt.
- Business identity config supports `transport` = Island City Transit and `taxes` = Brakha Group Tax Services. The Trip Detail call site explicitly selects Transport. The current PR #92 scope does not contain a Tax-area receipt issuance component/call site; that integration must pass `businessArea="taxes"` when its actual receipt workflow is wired. No official Brakha logo asset was found in this branch; the current print mark is a monochrome text monogram, not a claim that the official logo has been installed.
- Receipt history is still not durable. Email opens a prepared mail draft only when a client email exists; it does not send automatically. Physical paper output and printer compatibility have not been tested.
- Remaining proof gates: exact-head GitHub Actions, changed-scope TypeScript/build, fresh rendered non-production browser/iPhone preview, review against original handout screenshots, and local print-dialog/physical thermal test. Vercel checks still return build-rate-limit failures; this does not block the GitHub code push.
- No live customer records, payment, invoice, communication dispatch, Square Terminal action, SQL execution, merge or Production deployment occurred.


## Exact implementation and live-schema audit update — 2026-11-30

- PR #92 current code head before this documentation append: 4b3279cef0bfb2f08868e29abc23799af08236db. The completed-trip FULL ROUTE action and visible vehicle/plate details are now present. The previous four failing source assertions were triaged: stale toll label, stale business-area assertion, missing FULL ROUTE and missing visible plate. Test assertions/source were updated in commits 78f9c77bf6934e79d098fef666aea140f230a2fd, a549bd81b3f2169b67398da29d46e7d40acbb7e4 and 4b3279cef0bfb2f08868e29abc23799af08236db. Exact-head CI is still pending; do not claim success.
- Live CRM read-only audit confirms migration 20261130070549 is already in the migration ledger and the reservation table has tip_amount plus the trip fields. RLS is enabled on crm_reservations and crm_messages with owner-only authenticated policies; no anon grants/policies were found, and crm_messages_fill_owner() EXECUTE remains revoked for anon/authenticated.
- The receipt schema is still absent from the live DB (crm_trip_receipts does not exist). The append-only receipt snapshot and browser-print delivery-history SQL remains a proposal and has NOT been executed. No receipt history or durable reprint claim is valid yet.
- Tip serialization mapping and live columns are present, but no authenticated write/read round-trip has been run. No production data was changed.
- Remaining gates: durable receipt schema/API; Tax-area issuance call site; per-card pickup/destination navigation paired with stage actions; live ETA/100 m arrival; exact-head GitHub Actions; exact-head Vercel Preview and rendered mobile/browser comparison; physical printer test. Email action is mailto draft only. PR remains Draft; no merge or Production deploy.


## 2026-11-30 — persistent snapshots and API implementation

### Implemented on PR #92 (review only)
- Server-only snapshot builder: `lib/crm/trip-receipt-snapshot.ts`. The snapshot is built from the reservation row fetched under the verified session owner, not from a browser-provided receipt object. It includes transport/tax business identity, vehicle settings when available, passenger/trip fields, fare, tolls, wait, tip, paid status and test-only guard.
- Canonical SHA-256 snapshot hash plus a content hash excluding receipt ID/version/issued timestamp. Reopening an unchanged trip reuses the latest immutable snapshot; changed receipt content creates a new version.
- Authenticated `GET /api/crm/receipts` supports history and a specific receipt; authenticated `POST /api/crm/receipts` creates/reuses a snapshot and records `print_requested` append-only delivery events. Owner ID comes only from verified session claims; reservation lookup is scoped by both reservation ID and owner. Server writes use the dedicated CRM admin client, not legacy finance credentials.
- Receipt management UI now reads persisted snapshots, shows per-reservation history, reopens selected historical snapshots, and reprints that exact saved snapshot rather than recalculating current trip data. Print intent is logged before opening the browser print dialog. A logged request is not reported as a completed print. Email remains a mailto draft, not delivery.
- The proposal adds the composite reservation owner key needed for the composite FK. Both receipt tables have RLS, owner-only SELECT policies, no authenticated writes, service-role INSERT, append-only triggers, unique receipt version and owner receipt number. The proposal is not applied to live Supabase.

### Verification evidence
- Exact PR #92 code head: `7d8005619565110ed09141a65571479289add2da`.
- CRM synthetic validation **#687: SUCCESS**; Square payment/OAuth security **#613: SUCCESS**.
- The CRM run's four jobs all passed: synthetic endpoint/source assertions; Trip Detail disposable PostgreSQL; receipt owner-isolation/immutability disposable PostgreSQL; changed-scope TypeScript and Next.js source build.
- Disposable PostgreSQL receipt test passed: two authenticated role identities see only their own rows; service-role cross-owner reservation FK attempt fails; duplicate owner/reservation/version is rejected; immutable triggers reject receipt/delivery UPDATE and DELETE.
- These results do not prove authenticated API POST→GET against Supabase Auth/PostgREST. That E2E still needs an isolated Auth harness with two synthetic users. No synthetic users or records were created in the live CRM.
- Vercel exact-head Preview was requested for the isolated `copiloto-v7-review` project; deployment API returned HTTP 402 `api-deployments-free-per-day` (retry after 24 hours). Therefore no exact-head Preview URL, screenshots, button-level browser interaction or print-dialog capture is available.
- The dark management screen and 80 mm black-text/white-paper print CSS are source-level verified. Browser print dialog and physical B/W terminal/printer output remain NOT VERIFIED.

### Exceptions / gates
1. **Production receipt migration:** NOT EXECUTED. Wait for Miguel's verified backup/restore confirmation and separate approval of the exact migration/window.
2. **Authenticated API E2E:** BLOCKED until an isolated Supabase Auth/PostgREST test environment with two synthetic owners is available.
3. **Rendered Preview / screenshots / per-button browser tests:** BLOCKED by Vercel's daily deployment quota; retry after 24 hours. Use exact head only.
4. **Physical B/W output:** NOT VERIFIED; Miguel's actual printer/terminal test remains the named external exception after Preview and print-dialog review.
5. **Email delivery:** NOT IMPLEMENTED; current action opens a draft only.

### ÚLTIMO PASO — 2026-11-30
- Wait for Vercel quota reset, then create exact-head Preview in `copiloto-v7-review`; capture desktop/mobile screenshots and compare with the approved handout.
- Run authenticated POST→GET, owner-A/owner-B denial, saved history and print-event API tests only in an isolated Supabase Auth project.
- Exercise every discovered Trip Detail and Receipt button one by one in Preview; record evidence for success and negative paths.
- Miguel checks actual B/W terminal/printer output after safe print preview.
- Do not apply production migration, merge PR #92, or deploy Production.


### Follow-up hardening — exact head 7d8005619565110ed09141a65571479289add2da
- Receipt request JSON is explicitly parsed as unknown and validated as a non-array object; this resolves the previous TypeScript inference of never.
- Receipt security tests now assert the current persisted API/history/print-request flow and distinguish CRM_SUPABASE_SERVICE_ROLE_KEY from the legacy finance variable SUPABASE_SERVICE_ROLE_KEY.
- Receipt creation now compares a stable content fingerprint that excludes generated receiptId, receiptVersion and issuedAt. Reopening an unchanged reservation reuses the latest immutable snapshot; changed trip content creates a new version.
- Both full snapshot and content fingerprints use deterministic JSON serialization with sorted object keys, avoiding JSONB property-order instability.
- Latest exact-head CI: CRM synthetic validation #687 SUCCESS (all four jobs passed: synthetic endpoint tests, Trip Detail PostgreSQL integration, receipt ownership/immutability PostgreSQL integration, TypeScript and Next.js source build); Square security #613 SUCCESS.
- The receipt PostgreSQL integration test now uses a quoted PL/pgSQL body for the service-role cross-owner FK rejection check. This exact-head run passed.


## 2026-11-30 — source-discovered button inventory

- Added exhaustive source-discovered control inventory at `docs/copiloto-v7-master/trip-detail-receipt-control-inventory-2026-11-30.md`. It covers list/detail controls, navigation links, flight/arrival, notes, fare/payment entry points, photos, status/edit/delete, form fields/actions, and receipt create/history/print/email/done.
- Added static source-wiring tests for the controls. CRM run **#694** passed all four jobs on `edaea9ed51b332f384d6708fbc78def4df39ec28`; Square security **#620** passed.
- The new static test proves code handlers/links exist only. It does not prove that a user clicked a button or that its browser/API/device effect worked. Every row remains NOT VERIFIED until individually exercised in Preview.
- Current exact head after deterministic receipt number hardening: `322f9b7b7020e9a68aa5089f25cda5196c88b487`; CRM run **#695** is in progress. TypeScript, synthetic assertions and Trip Detail PostgreSQL have passed; receipt PostgreSQL and build are still running.
- Preview and screenshots remain blocked by Vercel's daily deployment quota (HTTP 402); physical B/W print remains NOT VERIFIED. Production migration remains NOT EXECUTED pending Miguel's backup confirmation.

### ÚLTIMO PASO
Wait for exact-head run #695. Retry Preview only after Vercel's quota reset, then complete rendered screenshots, isolated Auth API tests, every individual button exercise, and Miguel's physical B/W printer test. Keep the production migration blocked until backup/restore confirmation and separate approval.


## Final exact-code CI closeout — 2026-11-30

- Tested code head `322f9b7b7020e9a68aa5089f25cda5196c88b487`: CRM synthetic validation **#695 SUCCESS**, all four jobs passed (synthetic source/control tests, Trip Detail PostgreSQL, receipt owner/RLS/immutability PostgreSQL, changed-scope TypeScript + Next.js build). Square security **#621 SUCCESS**.
- Source-discovered control inventory assertions also passed. This proves handler/link presence only; all real browser interactions remain NOT VERIFIED.
- Branch documentation head after the CI-tested code is `c9713037c4ccbcd880aa745b101a22bd6f3f32cb`; the later commits are documentation only.
- Exact-head Preview remains blocked by Vercel HTTP 402 daily deployment quota. No screenshot, browser print-dialog or physical B/W output is available. Authenticated API POST→GET against isolated Supabase Auth/PostgREST remains NOT VERIFIED.
- Receipt migration is still NOT EXECUTED pending Miguel's backup/restore confirmation and separate approval.

### ÚLTIMO PASO
After the Vercel quota reset, deploy the latest PR #92 code to the isolated review project, capture screenshots, exercise all listed controls, and run isolated two-owner authenticated API tests. Miguel performs the physical B/W printer test after Preview. Keep PR #92 Draft/unmerged and preserve the production migration exception.


## 2026-11-30 18:09 EST — saved receipt text resend

- Added one **RESEND SAVED RECEIPT BY TEXT** button to the existing receipt management overlay in `trip-receipt-print.tsx`.
- Text content is assembled from the selected immutable saved snapshot, not current reservation fields. It includes receipt number/version, passenger, date/time, trip addresses, fare/tolls/wait/tip, total, payment status and business footer.
- The button uses existing `ctx.queueOutgoing()` → CRM Messages outbox with `SMS` / `sms_transport`; no new send API, provider, dispatch route or queue was created. The existing Trip Detail call site only passes `ctx` into the component.
- Guardrails: CRM sign-in required, no test-only receipt, valid phone required, existing 1,600-character limit. Status reflects the outbox row and distinguishes `IN OUTBOX — NOT SENT YET` from failure/sending/sent/delivery evidence.
- Existing print/reprint, saved receipt history and email draft behavior were left unchanged.
- Important: existing `/api/crm/send` authenticates and accepts the outbox queue request only; it does not contact a carrier. The feature queues the text; it does not claim SMS delivery or send a real text.
- Exact SHA `d929295de545aba82a2e9533a6726f2cef85e8b9`: CRM run **#705 SUCCESS** (all four jobs) and Square security **#631 SUCCESS**.
- Production receipt migration remains NOT EXECUTED pending Miguel's verified backup/restore confirmation and separate approval.

### ÚLTIMO PASO
Keep PR #92 OPEN / DRAFT / UNMERGED. Validate the new queue button in Preview when available using a synthetic client/phone only, verify it appears in Messages with the truthful outbox state, and do not attempt a real carrier send. Preserve the existing migration backup gate.


## 2026-11-30 18:23 EST — Square printer discovery + isolated thermal print correction

### New owner-reported physical symptoms
- Miguel confirms the receipt preview is visible and the print action is available, but the device keeps searching and does not discover the printer. This is consistent with an unresolved Square Terminal / printer compatibility or LAN discovery issue; no connection is confirmed.
- Miguel also reports the print output uses 8.5 × 11 inch Letter paper and includes surrounding screen content. This is a Copiloto browser-print isolation defect, separate from the Square hardware discovery issue.

### Copiloto source correction
- Replaced printing the current CRM page with a dedicated browser print window.
- The new print window receives only the saved `.trip-receipt-print-document` element's `outerHTML`; it does not copy the CRM screen, receipt-management overlay, action buttons, saved-receipt history, or surrounding Trip Detail content.
- The dedicated document has explicit black-on-white thermal styling, 72 mm receipt content width, 80 mm page target, and zero page margins. The browser print dialog still depends on the selected printer driver/paper configuration; Miguel must select the printer's actual 80 mm receipt-roll paper size, monochrome, scale 100% (or fit-to-width), and disable browser headers/footers if exposed.
- The request is still logged as `print_requested`; neither popup creation nor opening the browser print dialog proves that the printer received or physically printed the receipt.
- Updated `tests/trip-receipt-security.test.mjs` to assert isolated popup printing, receipt-only HTML transfer and thermal page styles. These are source-contract assertions, not browser rendering evidence.

### Square hardware boundary
- No remote Copiloto/Square code setting can discover a local Wi-Fi printer or configure the physical Terminal's printer list/profile. Square POS discovery/profile assignment is performed on the Terminal; the printer model/variant must first be confirmed against Square's Terminal-specific compatibility list.
- No Square Dashboard profile or merchant/device setting was changed. No hardware connection, print job or physical output is claimed.

### Remaining physical verification
1. Miguel supplies exact printer make/model/variant (photo of label is acceptable) so Wi-Fi compatibility with Square Terminal can be checked.
2. On Square Terminal, use More → Settings → Hardware → Printers → Printers; select the discovered printer, assign a receipt profile and save.
3. Run Square's printer test and physically verify the test slip.
4. Separately test Copiloto's saved receipt using the isolated print window and select the actual 80 mm roll in the OS/driver print dialog. Verify only the receipt emerges, black on white, with no CRM UI.

### ÚLTIMO PASO
The source correction and source-contract test are committed to PR #92; exact-head CI and rendered browser/print evidence are still pending. The only required input to resolve Square discovery is the exact printer model/variant. Miguel then performs the on-device pairing/profile and physical test. Keep PR #92 OPEN / DRAFT / UNMERGED; no production deploy, migration, Square account changes or physical print claim.


### Code/CI handoff — latest 2026-11-30 18:25 EST
- Source implementation commit: `efaa5f6f32d7e0be0d2cd76c0ee1cb3fcc7eae80` (opens/initializes a dedicated print document before writing content).
- Focused test commit / current branch head at handoff: `f420d48b83b10afc1b07816558b0ef6d39c861f6`.
- CRM synthetic workflow run #714 is running against source commit `efaa5f6f32d7e0be0d2cd76c0ee1cb3fcc7eae80`; the latest focused-test commit is newer, so exact-head test/build evidence is still pending. Vercel checks remain rate-limited (HTTP 402).
- No browser print preview, rendered 80 mm PDF/image, browser click test, or physical printer test is available in this execution.
