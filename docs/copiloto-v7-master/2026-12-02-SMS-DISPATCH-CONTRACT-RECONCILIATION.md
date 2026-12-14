# Copiloto V7 — SMS dispatch contract reconciliation
Date: 2026-12-02
Owner: ChatGPT (technical integration)
Status: OPEN — audit evidence only; no production changes

## Scope and safety
This note records a source-level comparison of the current GitHub `main` branch and the dispatch migrations. It does not authorize a production migration, a real SMS, a live payment, or a deploy. No QA message rows were inserted and no provider call was made.

## Exact source baseline
- Repository: `transittaxmc-create/claris`
- Default branch: `main`
- Main HEAD at inspection: `6b2c0dc9fce879dbb799c043f58e120ebffb2160`
- Production state recorded in the existing ACTIVE-HANDOFF: commit `cf73ca9`, deployment `dpl_C9pRK6gFkTtpfyganp4TbL6uMMC2` READY; signed `POST /api/crm/send/dispatch` ping returned `503 crm_api_key_rejected`. This is a prior recorded live probe, not re-run during this audit.
- The existing `docs/copiloto-v7-master/ACTIVE-HANDOFF.md` is stale relative to the 18:08Z main HEAD (it says last checked ~11:25 AM EST). `CURRENT-STATE.md` and `AGENT-HANDOFF.md` were not found on main at those paths.

## Evidence inspected
- `app/api/crm/send/dispatch/route.ts` blob `c7015ee10863f1f87cda415a2fe19bcd4ca14884`
- `lib/crm/message-providers.ts` blob `fc2c51f3ec64b8b79870fd99203c66961f77a696`
- `lib/crm/supabase-admin.ts` blob `7746fc069066a5180716a84885ce0456a1d735ee`
- `lib/crm/phone-dispatch-security.ts` blob `8c1f9853015b9052649bb96fc135470b53ea9325`
- `tests/crm-phone-dispatch.test.ts` blob `865a0c4797fffd6c7de1c54300474b2c13ade6f7`
- `tests/crm-phone-dispatch-security.test.ts` blob `6d1247289aa6c960cd2d6632cf6bf05cc36a4c6e`
- `supabase/migrations/20261201171000_crm_message_phone_dispatch_claims.sql` blob `f7538ce836d9736bfd3cf61fb022ee022aafb3fc`
- `supabase/migrations/20261201173500_crm_phone_dispatch_claim_idempotency.sql` blob `8e33b8983d81ab639e1949d3041d08e9afaea9b3`
- `supabase/migrations/20261202030000_crm_phone_dispatch_consent_guard.sql` blob `c5f5408c343d59b8fe8a3f454ac4fb53be0c12dc`
- `supabase/migrations/20261202040000_crm_phone_delivery_receipts.sql` blob `6784ccd48487a67075ff0abefc0f1c28f0011ceb`
- `supabase/migrations/20261202050000_crm_message_server_owned_delivery_fields.sql` blob `5c02e05d4f20238ff0f4d1383fd9c126c9ba6f85`

## Confirmed source-level mismatches / risks
1. **Dispatch request ledger mismatch.** The route inserts/selects/updates `crm_dispatch_requests`; the idempotency migration creates `crm_phone_dispatch_requests`. These are different tables. The route's fallback can proceed with `ledger=false` when the first table is missing, meaning request replay protection is not guaranteed by that path.
2. **Claim-field mismatch.** The route selects/updates `dispatch_attempt_id` and `dispatch_lease_expires_at`. The inspected claim migration defines `dispatch_claim_token`, `dispatch_claimed_at`, `dispatch_result_at`, `dispatch_device_id`, `dispatch_attempts`, and `provider_message_id`; it does not define the two route fields `dispatch_attempt_id` / `dispatch_lease_expires_at`.
3. **Different claim models coexist.** The migration's SQL RPC `crm_claim_outbox_messages` is owner-scoped and uses `FOR UPDATE SKIP LOCKED`, claim tokens, device IDs and request IDs. The HTTP route performs its own row selection/update and uses attempt IDs/leases. These contracts must be unified, not mixed.
4. **Test-mode enforcement is incomplete at the dispatch boundary.** `message-providers.ts` provides `isMessageRecipientAllowedInMode`, and `app/api/crm/send/route.ts` checks it when queueing. The inspected `app/api/crm/send/dispatch/route.ts` does not import or apply that allowlist before claiming a queued row. The dispatcher uses a privileged service-role client, so it must independently enforce owner scope and test/live mode at the final claim boundary.
5. **Consent guard exists only in the SQL claim function.** The inspected HTTP dispatcher does not call that RPC; it directly queries `crm_messages`. Therefore the SQL consent/opt-out guard does not protect this HTTP path unless the route is changed to use the RPC or equivalent verified checks.
6. **The test suite contains a skipped legacy contract test.** `tests/crm-phone-dispatch.test.ts` explicitly skips a test that expects a different route contract and points to an older stack re-port note. This must be reconciled with the current implementation rather than treated as green coverage.
7. **Status semantics require careful correction.** The SQL migration distinguishes a local send result from a carrier delivery receipt. The HTTP route's `result: sent` branch records `sent`; the UI and tests must never interpret that as `delivered`. The carrier callback path must be verified separately.

## Required repair order
A. Confirm the correct CRM project host and service-role credentials by a non-secret probe; prove CRM succeeds and the legacy finance project is not targeted. Do not expose key material.
B. Choose one canonical dispatch contract: preferably the owner-scoped SQL RPC already implementing atomic claims, request idempotency, consent, and device identity — or explicitly amend the route and migrations as one coherent alternative.
C. Enforce the test-mode allowlist at the final dispatch claim boundary, not only at queue creation. Any non-allowlisted destination must be rejected before the phone/provider can send.
D. Ensure the test path is structurally unable to call the carrier/provider; create clearly tagged synthetic rows only after A–C are proven.
E. Verify simulated inbound/outbound correlation, idempotent retry, duplicate suppression, opt-out rejection, send-vs-delivered state semantics, and no live provider calls.
F. Only after isolated QA is green, separately obtain the backup/restore gate and Miguel's explicit approval for the exact production migration window. Then verify the Samsung/Muse bridge and real SMS handshake with a specifically approved test.

## Agent coordination request
Amani/Muse, Dixie, Claude and Gemini: independently review the seven findings above against the same exact `main` HEAD. Return signed/attributable findings with file/function evidence, proposed single canonical contract, and test coverage. Grok remains pending through Miguel's Transittax account session; do not infer a response.

## Current verified state
- This is a source audit, not an implementation fix.
- Live schema audit previously recorded in `agent_events` sequence 66: live `crm_messages` lacked the dispatch attempt/lease fields expected by the then-inspected route; applied migrations observed at that time ended at `20261130172440`.
- Current channel state observed: SMS/Amani `not_connected`, WhatsApp/ZapClaw `not_connected`, delivery `unknown`.
- No SMS sent, no provider call, no QA rows inserted, no production DDL, no production deploy, no live payments.
- Work remains OPEN. Do not mark Hito A or Hito B green until evidence is recorded in the event store.


## Repository and broader CRM release snapshot — 2026-12-02 18:19Z
- Compared Production baseline `cf73ca9e0898645c324fbe896ecdadf7cadf0161` with `main`: main is **2 commits ahead, 0 behind**. The two changed files relevant to this comparison are Amani/how-it-works and the active handoff document; the SMS dispatch route and migrations are unchanged across that comparison.
- Combined commit status for main HEAD `6b2c0dc9fce879dbb799c043f58e120ebffb2160` reports one Vercel status `success`. This is not proof of all GitHub Actions, a phone bridge, database migrations, or full app E2E.
- Combined status for Production commit `cf73ca9...` also reports Vercel `success`; the existing ACTIVE-HANDOFF separately records deployment READY but a signed dispatch ping failing with `503 crm_api_key_rejected`.
- PR #95 (Square Terminal/receipt stack) remains open/draft/unmerged in its recorded body. It records unit/build successes on earlier code heads, but the latest branch code/Preview/merchant E2E are not certified. Its payment gates include missing Terminal OAuth configuration, unapplied migrations, no merchant connection, no real/sandbox terminal E2E and physical terminal checks.
- PR #89 (scanner/Square integration checkpoint) remains open/draft/unmerged in its recorded body. It records older synthetic workflow passes, but current exact-head UI/browser verification is not certified. The scanner's schema migration and evidence persistence are gated; manual transfer methods remain operator-attested, not provider verified.
- PR #91 (Trip Detail alignment) remains open/draft/unmerged; preview/E2E and migration/schema checks are pending.
- Therefore the overall CRM cannot be described as fully green. A source-only UI scan or prior branch CI does not prove all buttons work in the current production build.

## Next work block
1. Reconcile the SMS route/RPC/migration contract before attempting Hito A.
2. In parallel, Amani's payment team must return a current feature-by-feature payment matrix (Square Terminal, Cash, Zelle, Venmo, Cash App, On Account, receipts, refunds), and CRM flow team must return a page/button/action matrix for Today, Clients, Bookings/Reservations, Agenda, Charges/Money, Trip Detail, Receipt, CRM Inbox, Settings and El Libro.
3. For every control, classify as: implemented + unit tested; implemented + integration tested; browser tested on current exact Preview; simulated only; disabled/gated; or broken. Attach the exact code SHA and evidence. No "all buttons work" claim based only on JSX/static counts.
4. ChatGPT will integrate only against an identified branch/head, fix the agreed canonical contract in a draft PR, run exact-head CI and isolated DB tests, then update this report.


## Correction and deeper reconciliation — current main + live CRM schema (2026-12-02 18:27Z)

This section supersedes any earlier wording that implied no route-supporting migration exists. A deeper GitHub search found an earlier migration trio that matches the HTTP route, as well as a later competing RPC claim model.

### Live CRM schema — rechecked directly
The current live `public.crm_messages` table has exactly 19 columns:
`id,user_id,client_id,reservation_id,channel,from_name,from_phone,body,draft_reply,status,approved_at,sent_at,created_at,updated_at,needs_follow_up,send_state,send_error,send_via,dispatched_at`.

The live table does **not** currently contain:
- `to_phone`, `approved_reply`, `lane`, `fn`, `direction`, `ext_source`, `ext_id`, `media`
- `dispatch_attempt_id`, `dispatch_lease_expires_at`, `dispatch_attempts`
- `dispatch_claim_token`, `dispatch_claimed_at`, `dispatch_result_at`, `dispatch_device_id`
- provider IDs/status/error/idempotency/send-start fields or delivery timestamps.

Read-only checks also returned NULL for all three live relations:
`crm_dispatch_requests`, `crm_phone_dispatch_requests`, and `crm_message_contact_preferences`.

The live migration ledger still ends at `20261130172440`; none of the 20261201/02 messaging migrations listed below is applied. This explains why the source may be present while the live CRM database cannot support it. No DDL was applied.

### Source migration sets found
**HTTP route model (the current `app/api/crm/send/dispatch/route.ts`):**
- `20261201090000_crm_message_outbox_recipient.sql` adds `to_phone`.
- `20261201100000_crm_phone_dispatch_lease.sql` adds `dispatch_attempt_id`, `dispatch_lease_expires_at`, `dispatch_attempts`.
- `20261201110000_crm_phone_dispatch_request_idempotency.sql` creates `crm_dispatch_requests`.
- `20261202010000_crm_message_provider_delivery.sql` adds `approved_reply`, provider/delivery fields and provider event storage.
- `20261202020000_crm_message_contact_preferences.sql` creates the SMS/WhatsApp consent preferences table.

Thus the HTTP route is internally compatible with this older migration set. These migrations are simply absent from the live migration ledger/schema.

**Competing RPC claim model:**
- `20261201171000_crm_message_phone_dispatch_claims.sql` introduces claim-token/device/result fields and `crm_claim_outbox_messages`.
- `20261201173500_crm_phone_dispatch_claim_idempotency.sql` creates a second replay table, `crm_phone_dispatch_requests`, and changes the RPC signature.
- `20261202030000_crm_phone_dispatch_consent_guard.sql` adds consent/opt-out filtering to that SQL RPC.
- `20261202040000_crm_phone_delivery_receipts.sql` adds separate carrier delivery receipts.
- `20261202050000_crm_message_server_owned_delivery_fields.sql` hardens browser/device grants.

**Actual conclusion:** there are two competing dispatch implementations and two request-ledger tables in the source migration history. The HTTP route uses attempt/lease + `crm_dispatch_requests`; the later SQL RPC uses claim-token/device + `crm_phone_dispatch_requests`. The later consent guard protects the RPC, but the HTTP route does not call that RPC. These models must be consolidated into one canonical contract before any migration is applied.

### Amani/Muse consolidated sweep — agent-reported, awaiting raw signed reports
Muse relayed Amani's consolidated results from three teams, messages:
- `74a3eb4c-1370-4662-a05b-9996d9934b2c` (Teams 1 Messaging and 2 Payments)
- `01875a17-ef4a-44d7-8b58-838980e00380` (Team 3 CRM and unified plan)

The original signed reports from Dixie, Claude and Gemini were not attached in those messages; Amani's summary is recorded as agent-reported evidence pending raw report IDs/signatures.

**Team 1 — Messaging (agent-reported):**
- 22 buttons inventoried; 21 connected to UI/outbox paths but the final dispatch consumer is absent; Retry SMS Send is ineffective for carrier-undelivered state.
- Two dispatch models coexist; the HTTP route and the claim-token RPC use different fields, `send_via` values and replay tables.
- Repository search found the dispatch endpoint in route/docs/tests but no live client watcher call. The existing handoff explicitly records the continuous Amani watcher as NOT VERIFIED / still external.
- `lib/crm/phone-dispatch.ts` signs `timestamp.body`; the route's `phone-dispatch-security.ts` verifies `timestamp.requestId.body`. The first helper is unused and must not be treated as the device contract.
- Provider migration `20261202010000` and consent migration `20261202020000` exist but are not applied live. The current live CRM lacks their fields/tables.
- Retry button is rendered only when `sendState === "failed"`; a carrier report of undelivered with `sendState === "sent"` does not expose that retry action.

**Team 2 — Payments (agent-reported; source cross-check underway):**
- 35 controls inventoried: 33 connected and 2 dead (SquareCardCheckout and VenmoPayButton) in the audited code snapshot.
- Critical fare parity: `chargeTotal()` returned fare only for `fareAllIn`, while Square's server calculation adds `tip_amount`; the visible total and provider total could differ.
- Demo Zelle/Venmo/Cash App/PayPal IDs and 555-0100 phone defaults were present in `VEHICLE_DEFAULTS`. The helper marks them placeholders, but they still populated the Settings defaults and must not be shared.
- Legacy Square Sandbox panel and Square Terminal OAuth/Terminal panel were both rendered in Settings. The report's exact claim that `SquareTerminalSettings` was rendered twice is **not confirmed** on current main: source has one `SquareTerminalSettings` and one separate `SquareConnectionPanel`.
- `SquareCardCheckout` was imported but not rendered. VenmoPayButton is orphaned; its PayPal/Venmo Sandbox routes are not the live external manual Venmo path.
- Agent-reported additional issues: Cash action duplication, divergent waiting calculations, silent catches, and saved payment-method values still using Spanish labels. These need exact-main line-by-line follow-up.

**Team 3 — CRM flow (agent-reported):**
- 121 buttons inventoried; no empty-handler/no-destination controls in the audited snapshot, with two intentional disabled gates and the unreachable Venmo component.
- Agenda block-kind values are Spanish literals even though the app UI language is English.
- Payment method values are stored as `Efectivo` / `Cuenta` in the audited code path.
- Navigation tab/detail state uses component state and resets on reload; changing tabs closes an open detail.
- Completed-trip charge rows may be a dead-end for receipt/reprint workflows; the amount control opens payment while the row itself is locked.
- `mensajes.tsx` contains duplicated action blocks; changes may need to be applied in two render branches.
- Amani reconciled the retry control as "connected but ineffective for carrier-failure state" and SquareCardCheckout as "unreachable", not merely an inner button handler issue.

### ChatGPT source verification and corrections started
- Verified on current main `6b2c0dc...`: `chargeTotal()` did not add tip for `fareAllIn`, while `calculateSquareCheckoutBreakdown()` did add `tip_amount`. This is a real display/checkout parity defect.
- Verified `VEHICLE_DEFAULTS` contained fictitious payment identifiers/phone values.
- Verified Settings rendered one `SquareTerminalSettings` plus a separate legacy `SquareConnectionPanel`; `SquareCardCheckout` was imported but not rendered.
- Opened code-only Draft PR #100: https://github.com/transittaxmc-create/claris/pull/100. It changes all-in fare display/breakdown to add tip, empties demo payment defaults, removes the legacy Sandbox Settings panel and unused card-checkout import, and adds regression checks. Exact PR head `9bdb0214e12f83bae01a4965b912a6bf8cc0c805`; no workflow run/status was available at first check. It remains Draft and unmerged.
- Opened documentation-only Draft PR #99: https://github.com/transittaxmc-create/claris/pull/99. It remains Draft and unmerged.

### Revised next steps
1. Select one dispatch contract. Do not apply both migration families. Prefer the one that can be fully hardened and consumed by a real Samsung/Muse watcher; it must enforce owner scope, allowlist/test mode, consent/opt-out, idempotency, retry leases and separate carrier delivery evidence.
2. Build or verify the Amani/Muse watcher as a real, durable consumer with reconnect/reboot recovery. No consumer = no automatic SMS even if API routes are green.
3. Reconcile the full ordered migration chain against the live 19-column table; verify CRM-only credentials; test against a disposable database first.
4. Review PR #100 exact-head CI and isolated regression tests; do not merge/deploy until green and approved.
5. Continue Team 2/3 exact-main audit for Square cash duplication, wait calculation, silent catches, English persisted enums, Agenda, completed trip receipt path and duplicate message action blocks.
6. Keep real SMS, WhatsApp, real payments, production DDL/deploy and physical hardware tests behind their separate approvals.

## Operational checkpoint — 2026-12-02 18:41Z (latest review)

### Agent coordination and ownership
- Received verbatim agent reports via Amani/Muse: Dixie/DeepSeek (466de191-a597-4931-9643-9382954f3086), Claude Sonnet 4.6 (bfd5873c-ed33-48ff-8633-8ffec4ce20ab), Gemini 3.5 Flash Lite (654388d0-1fa9-48f9-aa9c-f8f603f39895). Grok has no report; access awaits Miguel's secure Transittax account session. Do not claim Grok participated.
- Amani owns coordination, backup verification and the Samsung/Muse watcher (Hito B). Bruno owns the money P0 E2-2/E2-3/E2-4 exclusively. ChatGPT owns canonical SMS schema/route integration. Vera owns Production/Preview/CI reconciliation. No overlapping payment edits by ChatGPT.
- Amani's latest report states Production READY at 6b2c0dc at 18:08Z, then main HEAD equals Production. This is agent-reported and must be rechecked before any later deployment.
- Amani corrected an earlier inaccurate audit claim: supabase/migrations/ exists in the repository; the migrations are not applied in the live CRM. This correction supersedes the earlier claim that there were no SQL migration files.

### Backup gate — not yet a restorable full backup
- Amani exported 12 tables / 161 rows to JSON and independently recounted 161 rows. The manifest records observed columns, but Amani explicitly says DDL could not be extracted.
- Amani also reports 15 CRM relations absent from the live project, including payment, receipt, trip receipt, block/group, Square and message preference/event tables.
- This is a data export, not proof of a restorable full-project backup. Before production DDL, require schema/functions/triggers/indexes/constraints/RLS policies and storage/config dependencies to be restored in a disposable project, then verify row counts and behavior. Do not treat the phrase backup verified as satisfying the restore gate.
- bank_state is outside the CRM backup scope and must not be shared with other agents.

### Current branch and test artifact caution
- Experimental branch: fix/2026-12-02-sms-rpc-canonical. Compare against main reported the branch as diverged (6 ahead / 6 behind at the check). Do not merge or apply this branch.
- It contains the proposed migration 20261202060000_crm_phone_dispatch_canonical_hardening.sql, a canonical dispatch workflow, and tests. However, the latest fetched branch version of app/api/crm/send/dispatch/route.ts still contains direct REST selection/update against crm_messages and crm_dispatch_requests, rather than calling crm_claim_outbox_messages. The test tests/crm-phone-dispatch-canonical.test.ts asserts that the route calls the RPC and does not use crm_messages direct access. These artifacts are therefore inconsistent at the observed branch head; exact-head CI has not been shown green. Treat the branch as quarantined/experimental until reconciled.
- The experimental migration assumes the preceding claim-token, request-ledger, provider, preferences, consent and receipt migrations are applied in exact order. No live migration has been applied. It is not approved for Production.
- Draft PR #99 remains open, Draft, unmerged (documentation only).
- Draft PR #100 was closed at 18:39Z by the team; no merge/deploy. Its money work is superseded by Bruno's exclusive ownership. Do not reopen or reapply its patch unless Amani explicitly reconciles it.

### Latest live status
- Supabase agent_channel_states still reports SMS/Amani not_connected and WhatsApp/ZapClaw not_connected; delivery remains unknown. No fresh provider handshake is evidenced.
- Amani's watcher is not yet verified with repository/branch/commit, poll/backoff, persistent idempotency, Android callbacks, carrier delivery callbacks, reconnect/reboot logs. A task request was sent to Muse at 18:39:46Z (message 001cfe00-637e-4250-9847-4358b590d86a) asking for those exact artifacts.
- No SMS/provider call, QA row, live payment, production DDL or deployment was performed by ChatGPT during this checkpoint.

### Immediate next actions (do not repeat the full audit)
1. Receive Amani's exact watcher code/commit and verify it against one chosen RPC contract; if no watcher exists, record it as absent and implement/assign Hito B.
2. Reconcile the experimental route against its own test assertions and run the workflow on the exact branch head with disposable PostgreSQL; first fix the route/test mismatch.
3. Prepare a complete ordered CRM migration inventory for all missing relations, but do not apply any DDL until full restore is demonstrated and Miguel confirms the exact window.
4. Ask Bruno for his branch/commit and local P0 test evidence; ChatGPT does not edit money files.
5. Ask Vera to re-confirm main/Production SHA and exact-head CI/Preview after any changes.
6. Only after isolated test-mode E2E is green, create synthetic messages in the isolated environment and prove zero provider calls, no non-allowlisted send, opt-out rejection, replay dedupe, and honest send-vs-delivered status.