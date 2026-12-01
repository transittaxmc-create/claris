# Copiloto V7 — Continuity and status report
Date: 2026-11-29
Branch: `feat/copiloto-v7-reservation-scanner-audit`
PR #89 (Draft, open, unmerged): https://github.com/transittaxmc-create/claris/pull/89
Master tracking Issue #87: https://github.com/transittaxmc-create/claris/issues/87

## Work completed in this continuation
- Reviewed PR #89 status and latest branch head.
- Implemented additional endpoint validation in commit `09b7d8c1e78f0a88dc5f97c0917974042fa30fc7`: decoded signature verification for JPEG/PNG/WebP, MIME/signature matching, decoded-byte size enforcement and allow-listed/sanitized AI result fields with bounds.
- Confirmed branch contains scanner UI, server-side Gemini extraction route, manual editable review and handoff to existing reservation form, initial EN/ES labels and continuity sections §29-§30.
- Documented this checkpoint in hardening doc, PR #89 and Issue #87.
- PR head as of checkpoint: `c38ac073f4da13caa5d6f593e242330a9c75a025`; PR updated to 22 commits / 9 files. Subsequent continuity/report commit may move head.
- Status checks queried for checkpoint head: four Vercel checks fail because deployment rate-limited / retry in 24 hours. This is a provider quota block, not evidence of successful or failed compilation. Workflow run list returned empty.

## Scanner implementation summary (code exists; verification not established)
- Authenticated endpoint; server-held Gemini key; batch 1-8 screenshots.
- MIME allow-list JPEG/PNG/WebP, payload limits, request-size guard, base64 and signature checks, provider timeout/error handling.
- Extracted fields include platform, name/phone, service date, pickup time, Online by, pickup/stop/drop-off, passengers, fare/tolls, distance/duration, reference, notes, uncertainty/missing markers, image indices.
- Scanner allows review/edit and prefill of existing reservation form; does not auto-save booking or auto-create clients.
- Best-effort client match phone then exact name; metadata not represented in current schema is carried in notes.

## Payments audit snapshot (code inspection, not live transaction testing)
- Cash: manually recorded in existing payment sheet; reconciliation not verified.
- Zelle: destination/payment info, QR/text, manually recorded; no payment confirmation API verified.
- Venmo: payment link/QR/text and manual confirmation; no provider confirmation API verified.
- Cash App: payment information/link/QR/manual flow; no provider confirmation API verified.
- Square: simulated approval/reference path only; no actual Terminal/payment API integration verified.
- On Account: receivable tracking, outstanding entries appear in CHARGES; lifecycle/reconciliation not verified.
- Settings include payment details which must be reviewed and configured by owner; demo/preloaded data should not be used as real destination.

## Task status
1. AI Reservation Scanner: implementation partial; build/tests/dedup/fixture verification pending.
2. BOOKINGS integration: scanner placement and form prefill code present; E2E and client association tests pending.
3. TODAY: integration not verified.
4. AGENDA: integration not verified.
5. UI/mobile/iPhone/accessibility/EN-ES audit: not performed in a running app; remains open.
6. Payments audit/configuration: preliminary code inspection only; sandbox and reconciliation tests pending.
7. Serverless shared rate limiting: not implemented/verified.
8. CI/build/typecheck: no successful evidence. Vercel quota is current blocker; alternate build environment not established.
9. How This Works and continuity: update being added; Issue #87/PR #89 are tracking records.

## Blockers and actions required
- Build and tests: quota reset or owner-approved alternate build environment with repo dependencies.
- Shared rate limit: configure a supported shared backend/store and test abuse/limits; avoid instance-local counters.
- Synthetic image tests: create fixtures to test grouping/dedup, complementary views, time vs Online by, uncertain/missing data, numeric parsing, clients and form prefill.
- Image processing: signature check is not a complete decoder/re-encode or malware check; establish safe processing.
- Full visual/mobile/accessibility/translation audit: run the app in supported browser/device test environment.
- Payments: configure provider sandbox credentials and webhooks/API flows where supported; verify payment state and reconciliation, receipts and idempotency. No live money without explicit authorization.
- Production: no CRM migrations, deploy, merge or customer activation in this checkpoint.

## Overall completion verdict
**NOT ALL TASKS COMPLETED.** No false completion claims. Work remains open and is tracked. The current session cannot run indefinitely in the background or continue autonomously after this response; it can resume in subsequent turns.

## Additional verification attempt
- Attempted to clone the public branch into a local temporary workspace to run tests/build outside Vercel. The runtime could not resolve/connect to github.com (network/DNS unavailable), so no repository checkout, npm install, build or tests could be run here. This is a separate environment/network blocker.


## Live continuation checkpoint — 2026-11-29 (after repository reinspection)

### Repository state verified
- Master Issue #87 remains open.
- PR #89 remains open, Draft and unmerged; feature branch: `feat/copiloto-v7-reservation-scanner-audit`.
- Separate PR #88 remains open, Draft and unmerged; its Square integration work is not yet wired into this branch's CRM payment sheet.
- The scanner endpoint and UI exist, but the current scanner is a review-to-form prefill, not the originally requested CRM-native AI message/inbox card with a source attachment and confirmed booking/audit linkage.
- The reservation model has no explicit booking-origin/source field. The scanner currently carries source/platform and Online by/distance/duration/reference in notes; these fields are not first-class persisted fields.
- The server extraction endpoint authenticates with CRM Supabase claims and keeps the Gemini key server-side. It has request/image size guards, JPEG/PNG/WebP signature checks and output allow-listing. No shared serverless rate limit or complete image decode/re-encode safety layer is present or verified.
- The repository has no scanner-specific synthetic test script visible in package.json; package scripts currently expose build and CRM push validation only. No build/typecheck/test was run in this continuation because this execution environment has not checked out dependencies or a local working tree. Vercel quota failures are not treated as build evidence.

### Payment checkout safety correction committed
- Commit `82bb8b319a430dad8eea2bc7712fad430c73d39e`: removed the Square simulated-success action from the CRM payment sheet. Square checkout now states that it is not connected in this branch and cannot mark a reservation paid. This prevents a simulated `SQ-SIM-` reference from being recorded as a real paid transaction.
- Commit `33f825a45e1da71b66abc685813c10c6bc97a892`: added Spanish translations for the new safety/status messages.
- Receipt labels were corrected to avoid false delivery claims: print is a requested print dialog, text is queued with delivery unconfirmed, and email is a draft request rather than an automatically sent receipt.
- Zelle/Venmo/Cash App now display an explicit manual-verification warning before the user marks a payment paid; the action label requires the operator to attest that receipt was verified. These remain manual flows, not provider-connected payment APIs.
- Cash remains a manual cash-tender/change confirmation. On Account remains an accounts-receivable state, not immediate collection.

### Current audit verdict — not complete
1. **Visual certification:** NOT VERIFIED. Code inspection is not a rendered visual audit. No device/browser screenshots, viewport matrix, or accessibility run has been performed. No claim of polished/finished typography or layout is made.
2. **Scanner:** PARTIAL. Existing extraction/review code is present. Missing: scanner-native inbox message/provenance attachment, explicit source-type model, reliable duplicate/complementary screenshot grouping tests, confirmation and durable link into BOOKINGS/TODAY/AGENDA, first-class Online by/time fields, client-match confirmation UX, shared rate limiting, complete image decoder pipeline and synthetic E2E evidence.
3. **Payments:** PARTIAL / SAFE-BLOCKED. Cash and wallet instructions/manual attestation exist. Square false-success control removed in this branch; the actual Sandbox foundation is separate PR #88 and is not wired or E2E verified here. On Account lifecycle and reconciliation remain unverified. Receipt generation/delivery/reprint/persistence are not end-to-end certified.
4. **Build and tests:** NOT VERIFIED in this execution. No successful build, typecheck, scanner synthetic test, or browser test is claimed for the new commits.
5. **Production readiness:** NOT READY. No migration, merge, deployment, live payment, customer activation, or external communication was performed.

### Required next work
- Create scanner domain contract/tests before adding persisted source metadata; inspect and align existing CRM reservation and message schemas/cloud mappers. Present any schema/migration plan for approval before DDL.
- Implement scanner provenance/message inbox workflow and only persist a reservation after explicit human confirmation; add duplicate grouping and synthetic fixtures.
- Complete payment reconciliation/receipt lifecycle and connect Square Sandbox code only after reviewing PR #88 against this branch; keep provider credentials and OAuth setup owner-controlled.
- Run automated checks in a real build environment and perform rendered 390px iPhone and desktop visual/accessibility/EN-ES review. Record screenshots/findings and fix/retest each defect.
- Continue updates in Issue #87, PR #89 and How This Works. No production steps without separate approval.


## Reservation scanner validation tests — 2026-11-29

- Added `lib/crm/reservation-scan-validation.ts` and refactored the authenticated scan endpoint to use the shared, testable MIME-signature and response-sanitization helpers.
- Added `tests/reservation-scan-validation.test.ts` covering supported JPEG/PNG/WebP signatures, MIME mismatch/truncated images, allow-list/bounded text, invalid numeric values, multiple booking parsing, malformed/oversized response shape, and invalid booking entries.
- Added the scanner test command to `package.json` and the PR validation workflow path filters.
- CI workflow run #308 on commit `2f49c42f2f9a9a38e93081f921873fff982a4634`: the synthetic test job passed **11/11 tests** (4 existing CRM push tests + 7 scanner validation tests). Next.js build job was still in progress at the time this checkpoint was written; refresh before claiming it passed.
- Workflow setup correction: first attempt #307 failed because pnpm was not installed in the test job. The workflow was corrected to invoke Node 24 directly; run #308 confirms the test job now passes.


## CI final result — run #308
- Synthetic tests: PASS, 11/11.
- Next.js source build with synthetic/no production credentials: PASS.
- Tested code commit: `2f49c42f2f9a9a38e93081f921873fff982a4634`.
- Vercel deployment checks still show the provider daily deployment quota. GitHub Actions is the verified build evidence; no deployment was made.


## Square PR CI cross-check — 2026-11-29

- Rechecked PR #88 current head `2cc13e4af41eaffb6f19a23eb1aa0f680a7c2d08`.
- GitHub Actions Square security workflow #421: PASS.
- Disposable PostgreSQL reconciliation workflow #112: PASS.
- CRM synthetic validation workflow #283: PASS.
- These are code/security/transaction tests, not provider end-to-end tests. No Square Sandbox seller OAuth connection, real provider API call, webhook delivery, live payment, invoice publish/send, CRM Supabase migration, merge or production deploy was verified or performed.
- PR #88 remains OPEN / DRAFT / UNMERGED. Its Square foundation is still separate from the CRM payment sheet in PR #89; integration between those branches is an outstanding task.


## Messaging channels — SMS/Amani and WhatsApp/ZapClaw audit (2026-11-29)

### Preserve existing channels and identities
- **SMS/Amani:** the existing user-reported SMS path is the paired Samsung phone → Amani/Muse bridge. Keep its current number/provider and do not replace it with Twilio. This is an external phone/agent path, not a verified direct carrier integration inside the CRM.
- The current CRM branch's `POST /api/crm/send` only validates and queues an approved draft; it does not contact a carrier. `POST /api/crm/send/dispatch` is deliberately disabled (501) until the real authenticated Amani callback contract is recovered and verified. The CRM inbox still has manual logging/entry and does not have a provider inbound webhook. Therefore, SMS is active in the external phone/Amani workflow but not fully wired end-to-end into the CRM inbox/outbox in this branch.
- **WhatsApp Business:** the existing number remains connected externally through ZapClaw / Meta Coexistence. Do not unlink, migrate, re-register, replace the number, change accounts or disable the existing app connection.
- **WhatsApp Personal:** regular WhatsApp personal accounts are not the same as the WhatsApp Business App and are not eligible for ZapClaw's Business App Coexistence connection. Keep a separate CRM lane/manual source unless a separately approved, supported integration is identified. Do not move a personal number into Business as part of this work.
- Multiple WhatsApp Business numbers can be delivered to one ZapClaw native webhook; each is identified by `account.phone_number_id`. This is the path for additional Business senders, not personal accounts.

### ZapClaw provider contract verified from its current official docs
- Inbound event: `message.received`; phone-app/WhatsApp Web outbound echo: `message.echo` (must be explicitly enabled in ZapClaw's webhook event settings); delivery updates: `message.status`; account restrictions/disconnection alerts: `account.*`.
- Webhook signature: `X-ZapClaw-Signature`, HMAC-SHA256 over the exact raw request body, prefixed `sha256=`; compare in constant time. Acknowledge valid events with a 2xx response.
- Message identity: `data.message_id` (Meta WAMID); inbound contact identity: `data.user_id` (BSUID, durable) and optional `data.from` phone; profile name is untrusted display data. Echoes use `data.to` for the customer. Status events use the same message ID.
- ZapClaw redeliveries retain the original message ID and include `X-ZapClaw-Redelivery`. Persist idempotently; do not create duplicate CRM message rows.
- Outbound API: `POST https://api.zapclaw.app/api/v1/send/text`, API key only in `X-API-Key`, with an `Idempotency-Key`. A 201 means the provider accepted/sent the message, not that the recipient received it; wait for `message.status` before recording delivered/read/failed. A 202 indeterminate result must not be treated as success or blindly retried.
- Coexistence constraints: group messages are not supported through the API; messages sent from WhatsApp for Windows or WearOS are not echoed. Messages sent from the Business app on Android/iOS and WhatsApp Web can be echoed.
- WhatsApp policy: capture WhatsApp-specific opt-in separately from SMS; free-form replies only inside the 24-hour customer-service window; outside it use an approved template. All outbound messages still require Miguel's explicit approval.

Official references:
- https://zapclaw.app/docs.html
- https://zapclaw.app/whatsapp-official-api.html
- https://github.com/zapclaw/whatsapp-api-examples

### Live repository/database/configuration verification
- PR #89 feature branch has no ZapClaw webhook route or outbound sender yet.
- Added pure helper `lib/crm/zapclaw-webhook.ts` (commit `75e81a9`) for raw-body HMAC verification and safe parsing of inbound, echo, status and account events.
- Added synthetic tests `tests/zapclaw-webhook.test.ts` (commit `b00bb5b`) for signature validity/tampering, missing/short signatures, inbound text, username-only contacts, app echoes/media, delivery status, account alerts, unknown and malformed payloads.
- Added the test script and CI path/command coverage in commits `bfaa105`, `db14aa6`, `c66bfae`. GitHub Actions #315 completed successfully on the PR merge ref containing code commit `c66bfae`: 19/19 synthetic tests and the Next.js source build passed. The four Vercel deployment checks remain blocked by the daily build quota, not by a GitHub Actions build failure.
- Read-only live CRM schema check on project `mimgwleghecseoymgdug`: `public.crm_messages` exists with RLS enabled and 12 rows; its current columns include base channel/body/status and SMS outbox fields, but not `lane`, `ext_source`, `ext_id`, direction or provider identity. No row contents were read.
- The prepared migration `20261128143000_crm_lanes_and_payments.sql` is not in the live migration history and its `lane/ext_source/ext_id` columns are not present in the live table. Do not assume it has been applied.
- Vercel environment metadata was read with decrypt=false. `CRM_SUPABASE_SERVICE_ROLE_KEY` is Preview-only; no `ZAPCLAW_*` or `TWILIO_*` variables were found. No secret values were decrypted, printed, changed or requested.
- No webhook was configured in ZapClaw; no WhatsApp message was sent; no external account/number was changed; no database migration or deployment was performed.

### Consolidated model requiring Miguel's approval before SQL/DDL
1. Extend `crm_messages` with explicit `direction`, `lane`, provider, sender/account identity, external message ID, external contact BSUID, provider timestamp/sequence, media metadata, and delivery state. Unique identity must be scoped by owner + provider + business phone_number_id + external message ID.
2. Add an append-only `crm_message_events` table for delivery/status/redelivery/account events with event idempotency and minimal, redacted provider metadata.
3. Add `crm_channel_connections` to map each existing WhatsApp Business sender (phone_number_id) to its CRM owner and lane. Signing/API secrets remain server-side environment secrets, never database plaintext or frontend.
4. Add `crm_channel_consents` to track separate per-client, per-channel (SMS vs WhatsApp) transactional/marketing consent, source, timestamp, evidence reference and opt-out/revocation. No consent = outbound blocked.
5. Keep all data owner-scoped with RLS. Webhook signature validation happens before parsing/persistence. Provider webhook uses a narrowly scoped server-only ingestion path; no service-role key is exposed to an agent or client.
6. Preserve SMS/Amani and WhatsApp/ZapClaw as separate providers/adapters while presenting a unified, channel-labelled CRM timeline. AI may draft only; Miguel approves each outbound send.

**Approval gate:** this is a proposed model only. No SQL/migration file was created or applied. Before any DDL, Miguel must approve the consolidated model and the server-side webhook ingestion authorization pattern.

### ZapClaw helper CI evidence — run #315
- Synthetic validation job: **19/19 passed** (4 CRM push, 7 reservation scanner, 8 ZapClaw webhook cases).
- Next.js source build with no production credentials: **PASS**.
- Tested PR merge ref: `8b28f38fcf1b07d77747c6e2ffcedcb33e1e117c`, which includes feature-branch code commit `c66bfae6e9a58811a929a7c541328e700c035348`.
- The following commits `c811790` and `5eb1c42` only update continuity documentation.
- Vercel deployment checks continue to fail with the provider's build/deployment quota URL. No deployment was created.


## Owner clarification — separate WhatsApp Tax and Transport reservation lanes (2026-11-29)

Miguel clarified that WhatsApp is needed for Tax Return clients and separately for detection/intake of Transport work reservations. This is now a required CRM boundary:
- **WhatsApp Tax Preparation / Brakha Group:** customer questions and tax workflow. Keep tax records/documents and permissions inside the Tax domain. Never run transport reservation extraction on this lane.
- **WhatsApp Transport Reservations:** new work, booking requests, reservation changes, confirmations and pickup details. Inbound messages may produce an AI reservation suggestion/draft, but never create or confirm a booking or send a reply without owner review/approval.
- **SMS/Amani:** preserve the existing paired Samsung → Muse/Amani transport path; it remains a separate adapter/provider.
- **Personal WhatsApp:** separate/manual; do not assume it is part of ZapClaw Business Coexistence or migrate it.

Preferred deterministic routing maps each WhatsApp Business `phone_number_id` to exactly one owner + business lane (`taxes` or `transport_reservations`). One ZapClaw webhook can receive several connected Business senders, so the sender ID determines the lane. If a sender is intentionally shared, route to a review queue; never classify the business from message text by default. A person may have separate Tax and Transport records, but phone equality alone must not merge the records or documents.

Added `docs/copiloto-v7-master/whatsapp-business-lane-routing-2026-11-29.md` and How This Works §34. This records the owner's clarification and implementation contract only. It does not authorize a migration, secret/config change, webhook setup or outbound test.

**Current status:** ZapClaw parser/signature verification and synthetic CI are verified; sender-to-lane mapping, durable CRM inbound persistence, Tax workflow, Transport reservation detection E2E, WhatsApp outbound/status callbacks and real provider setup remain pending. No WhatsApp or SMS message was sent, no existing number/account was changed, and no migration/deployment was performed.


### WhatsApp lane-routing documentation CI checkpoint
- Final documentation branch head for this checkpoint: `5a9714634511293285c444f5e7b55240e6926873` (PR #89, open/draft/unmerged).
- GitHub Actions run `46313874865` on that head completed successfully. Synthetic validation: **19/19 passed** (4 CRM push, 7 reservation scanner, 8 ZapClaw webhook). Next.js source build with synthetic/no production credentials: **PASS**.
- Build output confirms the existing `/api/crm/incoming` route is present, but no dedicated ZapClaw webhook persistence route or WhatsApp outbound sender exists yet. A passing source build does not mean WhatsApp is connected.
- Issue #87 comment `7263123378` records the Tax-vs-Transport WhatsApp requirement and links the routing design.


### Deterministic WhatsApp business-lane resolver added (CI pending)
- Added `lib/crm/whatsapp-lane-routing.ts` (commit `f22e707d77e352405b5a07256b3edf554bb6f9d6`). It resolves a ZapClaw Business `phone_number_id` to exactly one of `taxes` or `transport_reservations`; missing, unknown or duplicate mappings return an explicit review/unmapped state. It never inspects message text to infer the business.
- Added `tests/whatsapp-lane-routing.test.ts` (commit `18ed8c42ec6f87e59fad10e86f52415ec4e4125a`) for Tax mapping, Transport mapping, unknown/missing sender, duplicate sender mapping and unsupported lane values.
- Added package script `test:whatsapp-lane-routing` and wired the tests/path filters into `.github/workflows/crm-push-tests.yml` (commits `d6fd94b2760985482117b15afb4cfa4d0fc6996d`, `a382de91182ece94a8f8741b623a294872ba5e5e`).
- Latest observed branch head at this note: `a382de91182ece94a8f8741b623a294872ba5e5e`. GitHub Actions run for this head was not yet visible in the Actions lookup; Vercel statuses still show the known daily build-rate-limit failures. Do not claim the new lane-resolver tests passed until a matching run completes.
- No real sender IDs were entered, no WhatsApp number was mapped/configured, no webhook or outbound send occurred, and no DDL was applied.


### CI workflow correction — WhatsApp lane tests (2026-11-29)
- Run `46314142255` on intermediate head `1e9e20ed1bd5d093162e4b9cc67f55bfa02e7e9f` passed its then-configured 19/19 tests and the build was still running when first inspected. Inspection of the workflow log/config revealed the newly added lane resolver test was not yet included in the actual test command (the path filter line had been edited instead).
- Corrected `.github/workflows/crm-push-tests.yml` in commits `36a188e6cc8a6cbcd3503b1ba7738739fa708ccb` and `19475536a9ba87ed7a4524339c017b5522404620`: the new test is now an individual PR path, included in the Node test command, and included in main push path filters.
- Latest workflow-correction head at this note: `19475536a9ba87ed7a4524339c017b5522404620`. A matching Actions run was not yet visible. **The new lane resolver tests are not yet verified by CI.** Do not reuse the earlier 19/19 result as evidence for these six new tests.


### WhatsApp lane resolver synthetic tests — PASS (source build pending)
- Corrected workflow run `46314273027` is now running on the latest workflow/docs head at the time of check. Its synthetic test job completed **25/25 PASS**, including all 6 new WhatsApp lane resolver tests, all 8 ZapClaw webhook parser/signature tests, 7 reservation scanner tests and 4 CRM push validation tests.
- The separate Next.js source-build job was still `in_progress` at the time of this note. Do not mark the overall run fully successful until that job completes.
- The resolver remains pure logic only: no real sender IDs configured, no database mapping/persistence, no provider webhook setup or message send.


### Final CI result — WhatsApp lane resolver + source build PASS
- GitHub Actions run `46314273027` completed with both jobs **SUCCESS** on the source containing resolver/workflow commits `f22e707`, `18ed8c4`, `d6fd94b`, `a382de9`, `36a188e` and `1947553`.
- Synthetic test job: **25/25 PASS** (4 CRM push + 7 reservation scanner + 8 ZapClaw webhook + 6 WhatsApp lane routing).
- Next.js source build with synthetic/no production credentials: **PASS**.
- Subsequent commits `82443e8` and `2719dc0` update continuity/How This Works documentation only; they do not change the tested application code or test command.
- This confirms parser, signature validation, sender-lane resolver unit tests and source compilation. It does not prove a real WhatsApp number is connected, mapped, receiving, sending, or persisting in CRM.


### Latest PR-head verification — 2026-11-29
- PR #89 latest head at verification: `1d16269724409e17f1836c0dc64ba7e6461dac46` (open, Draft, unmerged).
- GitHub Actions run `46314393689` on that head: both jobs **SUCCESS**.
- Synthetic test log: **25 tests, 25 pass, 0 fail**, including six Tax/Transport WhatsApp lane-routing tests.
- Next.js source build with synthetic/no production credentials: **SUCCESS**.
- Vercel checks remain rate-limit failures and are separate from this successful GitHub Actions source build. No Vercel deployment, merge, DDL, real provider configuration or external message send occurred.


## WhatsApp ingestion schema audit and proposal — 2026-11-29

### Newly verified repository facts
- `crm_messages` is already defined in `20261126120000_crm_account_photos_messages.sql` with owner-scoped RLS and links to Transport `crm_clients` / `crm_reservations`.
- Prepared migration `20261128143000_crm_lanes_and_payments.sql` adds `lane`, `fn`, `ext_source`, `ext_id` and a uniqueness index on `(user_id, ext_source, ext_id)`. Its lane CHECK currently permits only `sms_transport`, `wa_business_transport`, `wa_personal`.
- Prepared migration `20261128190000_crm_lote_p0_p4.sql` adds `direction`, `chat_id`, `chat_name`, `ref_code`, `approved_reply`, `delivered_at`, `read_at` and other unrelated CRM fields. These are repository definitions, not proof of live application.
- Existing `POST /api/crm/incoming` accepts a generic `x-webhook-secret`, maps generic SMS/WhatsApp channel keys, runs reservation text parsing and inserts a pending message. It does not verify ZapClaw's exact raw-body HMAC, identify `phone_number_id`, enforce Taxes vs Transport routing, preserve provider message/contact identity or record provider status/media.
- `lib/crm/whatsapp-lane-routing.ts` correctly returns `taxes` or `transport_reservations`, which exposes a schema mismatch with the prepared migration's current lane CHECK. This must be reconciled in one controlled migration; do not add a second lane vocabulary.
- The server Supabase helper uses the CRM publishable key plus user session/RLS; it is not an authorized webhook ingestion credential. Do not expose service-role keys or grant broad anonymous writes to solve this.

### Design proposal created
- Added `docs/copiloto-v7-master/whatsapp-ingestion-schema-proposal-2026-11-29.md`.
- Reuse `crm_messages`; add provider/sender identity, provider timestamp, media metadata, routing and delivery fields; create owner-managed sender registry `crm_channel_connections`; append-only callback ledger `crm_message_events`; and per-purpose/per-channel `crm_channel_consents`.
- Canonical lanes proposed: `taxes`, `transport_reservations`, `sms_transport`, `wa_personal`. Tax messages must not link to Transport client/reservation rows. A separate Tax client/document domain and private storage boundary is required before Tax customer records/documents are persisted.
- Idempotency key: owner + provider + sender `phone_number_id` + external message ID.
- Inbound ZapClaw path: verify raw-body HMAC, map sender ID without reading message body, quarantine missing/unknown/duplicate senders, persist normalized message/event using a narrowly scoped server-only database permission.
- Outbound: explicit owner approval, consent and provider policy checks; provider accepted, sent, delivered and read are separate states.
- Migration steps and explicit owner approval gate are in the proposal.

### Latest CI verification
- PR #89 head verified as `86394e392831783cf75a0e4cbbdd3357b0e49b92`; PR remains OPEN / DRAFT / UNMERGED.
- GitHub Actions run #46314479825 completed SUCCESS. Both jobs completed SUCCESS: synthetic validation tests and Next.js source build with synthetic/no production credentials. The synthetic test command covers 25 tests (CRM push, scanner, ZapClaw parser and WhatsApp lane resolver).
- This verifies the code/build at that PR head, not a real ZapClaw connection, live database schema, provider E2E or production deployment.

### Approval and remaining work
- No DDL/migration, live database change, ZapClaw webhook setup, secret update, sender-number change, message send, merge or deployment was performed.
- **Owner approval is required before any DDL/migration.** The complete design is ready for review; no schema change is being applied in this continuation.
- After design approval: read-only confirm live CRM migration history and duplicate data; finalize compatibility/backfill; implement the isolated webhook route and scoped ingestion permission; then run synthetic and provider sandbox E2E.
- SMS/Amani remains separate and unchanged; exact authenticated Amani callback contract remains pending.


## Owner-approved WhatsApp workflow clarification — 2026-11-29

Miguel approved proceeding with the WhatsApp design and clarified the Transport use case as two independent operational flows under the Transport Business account:

1. **Transport Job Search / Dispatch Offers:** monitor specifically configured dispatcher chats, groups or broadcast sources. Each detected offer becomes a Job Offer Review draft with original source evidence and an evaluation checklist: dispatcher/company, date/time, pickup, destination/stops, passengers, vehicle/service requirements, compensation/tolls/wait terms, availability/conflicts, and owner decision accept/decline/clarify. Explicit owner acceptance is required before creating a work/reservation record.
2. **Transport Customer Inbox:** designated direct customer chats requesting rides/services, changes or confirmations. These create Customer Request / Reservation Review drafts, not dispatch-offer cards. Explicit owner confirmation is required before durable reservation create/update.
3. **Tax inbox:** remains its own Brakha Group Tax workflow, never runs Transport job/reservation extraction.

The routing is two-level: Business `phone_number_id` maps to Taxes or Transport; then exact provider chat/conversation ID maps Transport messages to `job_broadcast` or `customer_inbox`. Missing/unknown/duplicate chat IDs are quarantined for manual routing. Message text is never used alone to infer the source purpose.

### Code added in this continuation
- `lib/crm/zapclaw-webhook.ts` now captures optional `chat_id` / `conversation_id` / `thread_id`, chat name and chat type fields when present in the provider payload.
- Added `lib/crm/whatsapp-chat-routing.ts`: deterministic mapping of explicitly configured Transport chat IDs to `job_broadcast` or `customer_inbox`; unknown, missing, disabled or duplicate mappings require review.
- Added `createTransportJobOfferDraft`: source-linked draft plus 9-item acceptance checklist. It does not accept work, create reservations or send messages.
- Added `tests/whatsapp-chat-routing.test.ts` with synthetic cases for dispatch broadcast, customer inbox, unknown/missing/disabled/duplicate sources and owner acceptance checklist.
- Added package script `test:whatsapp-chat-routing` and updated CRM CI filters/test command. Workflow correction verified in source: both new helper and test file are in PR and push path filters, and test file is in Node test command.
- Commits in this implementation segment: parser `034226a`, chat router `ce82c2f`, tests `75455dd`, package script `9a8f511`, corrected CI workflow `764dc1c`.

### Important provider capability constraint
The existing procedures manual says WhatsApp Business Coexistence does not carry group messages. Therefore, do not promise automatic group/broadcast monitoring until the exact ZapClaw/Meta capability, chat ID and webhook payload for the user's dispatch sources are verified. If unsupported, offer a supported forwarding/manual share flow or another explicitly authorized integration. No personal WhatsApp scraping or bypass. The two Transport queues remain distinct even if provider source types differ.

### Verification status
- Source changes are committed to PR #89 branch; synthetic CI run for the latest head is pending.
- No real ZapClaw messages, broadcast/group messages, provider payload or account permissions were tested. Chat routing is helper-level synthetic logic only.
- No DDL/migration, live DB change, secret/number configuration, message send, job acceptance, reservation creation, merge or deployment occurred.
- Owner approval is confirmed for proceeding with this design and technical implementation; actual DDL still requires the live schema/migration audit and a separately explicit execution confirmation because no live migration was applied.


### CI follow-up for Transport WhatsApp source routing
- Latest test commit: `28a2731ce8836c531b570c5a3969c26059271815`.
- GitHub Actions run #46315657190: synthetic test job completed SUCCESS with **31/31 tests, 0 failures**, including the new parser test for chat_id/chat_name/chat_type and dispatch/customer routing checklist tests.
- Next.js build job was still running at last poll; do not mark the complete workflow successful until it concludes.
- PR remains open/Draft/unmerged. Vercel deployment checks remain blocked by the existing build-rate-limit; they are not a substitute for GitHub Actions source build.


## Latest PR-head CI verification — 2026-11-29 17:05 EST

- PR #89 feature branch head: `0710e0dc93763eabeae30e98e0ef0aa912e0637b` (documentation index update after the scanner/payment checkpoint).
- GitHub Actions run `46315744310` ran on PR merge ref `25e5ac0eacbffe7e6b68dbb0206fe0946c180472`, which includes the stated PR head and the current base.
- Both jobs completed SUCCESS:
  - Synthetic push endpoint tests: **31/31 passed, 0 failed**. Coverage includes 4 push-validation, 7 reservation-scan validation, 8 ZapClaw webhook, 6 WhatsApp lane-routing and 5 WhatsApp chat-routing tests.
  - Next.js production source build with no production credentials: **PASS**. The build log explicitly says TypeScript validation is skipped by the project build configuration; do not describe this run as a typecheck.
- The preceding code checkpoint run `46315657190` also completed both jobs SUCCESS on the change set containing commit `28a2731ce8836c531b570c5a3969c26059271815`.
- Vercel deployment checks remain blocked by the deployment-rate quota. GitHub Actions success is not a Vercel preview or production deployment.
- PR #89 remains OPEN / DRAFT / UNMERGED. PR #88 remains separate and must be reviewed before any checkout integration. No merge, deployment, migration, secret configuration, live payment, or customer contact occurred.

## Next authorized development sequence — reservation scanner native inbox

1. Replace the current scanner-to-form-only handoff with a native pending CRM message in the Transport reservation-review lane.
2. Retain original screenshot evidence in private CRM Storage under the authenticated owner's folder; store only private object paths and bounded metadata in the message. Evidence must be viewable only through owner-authorized short-lived signed URLs.
3. Add explicit source type/platform/reference and structured extraction payload; keep the original message/source immutable while allowing the extracted draft fields to be corrected.
4. Add deterministic deduplication: exact screenshot SHA-256 plus a conservative booking fingerprint when stable identifying fields exist. Ambiguous matches must be flagged for owner review, not silently merged or discarded.
5. Reservation creation must open the existing reservation form from the scanner message and require the owner's normal save action. Link the source message to the reservation only after that save succeeds. No automatic client or reservation creation.
6. Prepare the additive CRM schema migration and storage-path policy review as a proposal. **Do not execute SQL or alter live Supabase** until Miguel reviews and explicitly authorizes the exact migration.
7. Add synthetic tests for duplicate images, complementary screenshots, same booking across scans, insufficient identity, evidence upload failure, duplicate-key races, and confirm-only reservation linkage.
8. Then complete the rendered iPhone/desktop and EN/ES accessibility audit and the payment/Square Sandbox gates.

## Current blockers carried forward

- Native scanner message persistence requires the additive schema proposal to be reviewed and approved; no migration has been executed.
- Private Storage bucket policy is owner-folder scoped. Scanner evidence paths must remain under the authenticated user's first folder segment; no public bucket or public URL.
- Square PR #88 has no configured/verified Sandbox seller connection in this work. Do not configure secrets or invoke provider operations without specific authorization.
- Payment-method lifecycle, On Account reconciliation, receipt delivery/reprint, and end-to-end status callbacks remain unverified.
- Rendered UI certification remains NOT DONE. A source build does not establish visual, mobile, accessibility or translation quality.


## Reservation Scanner native-message / provenance model proposal — 2026-11-29

- Prepared the design document `docs/copiloto-v7-master/reservation-scanner-provenance-dedup-proposal-2026-11-29.md`.
- Prepared the exact SQL review artifact `docs/copiloto-v7-master/reservation-scanner-provenance-migration-proposal-2026-11-29.sql`. It is a proposal file outside `supabase/migrations/`; it has NOT been executed and must not be applied without Miguel's explicit approval.
- Canonical design reuses `crm_messages` as the native inbox item; scanner records use `source_type=reservation_scan`, `lane=transport_reservations`, `channel=Other`, `direction=inbound`, pending human review, original + owner-reviewed extraction JSON, private evidence metadata, exact-image SHA-256 hashes and a conservative server-computed booking dedupe key.
- Existing private `crm-client-photos` Storage bucket is proposed for original screenshot bytes under the authenticated owner's first path segment: `<user_id>/reservation-scans/<message_id>/<evidence_id>.<ext>`. No public bucket, public URL, broad policy or new bucket is proposed. Re-verify live bucket/policies before enabling.
- Dedup rules: use platform + stable reference where available; otherwise require passenger identity + date/time + pickup/drop-off. Weak identity yields no auto-merge; exact screenshot hash overlap is a manual-review warning. Unique partial index prevents concurrent duplicate strong booking keys.
- Human flow: scanner creates only a pending CRM message. Owner reviews/edits, explicitly selects or creates a client file, then uses the existing reservation form and presses Save. Only after Save succeeds is the message linked to the reservation. No auto-client or auto-reservation creation.
- Important lane compatibility finding: prepared migration `20261128143000_crm_lanes_and_payments.sql` constrains lane to `sms_transport`, `wa_business_transport`, `wa_personal`; scanner and WhatsApp canonical model need `transport_reservations` and `taxes`. Proposal retains legacy `wa_business_transport` for compatibility while allowing canonical values; no existing rows are rewritten.
- The proposal includes preflight guards for unexpected lane/direction values, JSON shape checks, duplicate dedupe keys, owner-scoped RLS preservation and post-migration verification.
- **Approval gate:** no SQL execution, live schema mutation, Storage change or live CRM row/object operation occurred. Miguel must review the exact proposal and authorize execution separately after read-only migration-history/schema reconciliation.
- Code implementation remains pending approval of the model: native AI Scanner message view, private evidence upload/short-lived signed view, server-side commit/dedupe, scanner-specific tests and confirm-only reservation linkage.
- Last verified PR #89 code-bearing checkpoint `c7e2d6abd6c6f1c0da936c60c8892e31eb04160c`: GitHub Actions run #46316553799 completed both jobs SUCCESS; synthetic suite **31/31 PASS** and Next.js source build **PASS**. The build configuration skips TypeScript validation; this was not a typecheck. Proposal-only commits after that checkpoint require their own CI refresh.
- PR #88 head `2cc13e4af41eaffb6f19a23eb1aa0f680a7c2d08`: Square security, disposable PostgreSQL transaction and CRM synthetic workflows all completed SUCCESS. These are code/synthetic tests; no Sandbox OAuth/customer/payment/webhook/invoice/receipt E2E has run. Required secrets remain unconfigured.
- Vercel deployment checks remain rate-limited. PR #89 and PR #88 remain OPEN / DRAFT / UNMERGED. No merge, deploy, real payment, customer contact or secret configuration.

## WhatsApp Tax clients + SMS channel continuation — 2026-11-29

### Owner decision
Miguel approved one-time classification inside Copiloto for each Tax WhatsApp contact, rather than relying on WhatsApp labels. Tax clients are marked CLIENTE TAX and future messages should use the dedicated Tax workflow. Brakha Group is Tax-only; Island City Transit remains Transport-only. Tax messages must never attach to Transport client/reservation rows.

### Work completed in this session
- Re-fetched Issue #87, Issue #85, PR #89 and the latest PR #89 head before changes. PR #89 remains OPEN / DRAFT / UNMERGED.
- Latest PR #89 head before this session's commits: 25a771bd5a9a36cda16e2b263ab04efcced29006. New commits below advance the same feature branch.
- Added pure resolver lib/crm/whatsapp-tax-contact-routing.ts (commit edd248b5aa54d8501cb94616cd18ff4292c031a1). It scopes labels to exact sender Business account, prefers provider contact ID/BSUID, falls back to a unique normalized phone, and quarantines unknown/duplicate/missing/disabled identities. It does not inspect message text.
- Added six synthetic cases to tests/whatsapp-lane-routing.test.ts (commit a5c9ae3e9ab78d556975e370748ed8c154509d56): BSUID match, phone fallback, sender-account isolation, unknown/missing identity, duplicate ambiguity, disabled contact.
- Added docs/copiloto-v7-master/whatsapp-tax-client-and-channel-verification-2026-11-29.md (commit dddb8b6a027563e269d7e9026800b800c1cdbf63), including the Tax inbox design, call limitation, ZapClaw setup checklist, Transport separation, SMS/Amani facts and end-to-end acceptance sequence.
- Updated Copilot → How This Works with §39 (commit cb5a92e6567bb1db57cac33cb32da8f0c4d45766).

### Verified provider limitations (ZapClaw official docs, last updated 2026-11-12)
- Native webhook supports message.received, message.status, opt-in message.echo, and account.* alerts.
- Exact phone_number_id identifies which connected Business sender received/sent the event.
- message.echo is opt-in; Android/iOS Business App and WhatsApp Web echoes are supported; Windows/WearOS messages do not echo.
- WhatsApp Business Coexistence API does not support voice/video calls, groups, view-once or ephemeral messages. No automatic WhatsApp call capture can be promised.
- Contact BSUID should be preferred where present; phone may be absent for first-touch username contacts.
Source: https://zapclaw.app/docs.html

### SMS/Amani — exact current repository state
- Preserve paired Samsung S26 Ultra → Muse/Amani; no Twilio substitution.
- app/api/crm/send/route.ts only validates/queues; it does not send.
- app/api/crm/send/dispatch/route.ts returns 501 phone_dispatch_not_connected.
- The paired-phone worker and authenticated callback contract are not in this repo. Issue #85 records that historical code did not prove the real agent worker and that the old ordinary-session callback must not be reactivated.
- Do not mark sent/delivered without authenticated device dispatch and real carrier receipt.

### Not yet implemented / not verified
- The pure Tax resolver is not wired to a ZapClaw webhook, durable cloud contact-label registry, or Tax inbox UI.
- No dedicated ZapClaw HMAC webhook route exists yet; do not configure the ZapClaw dashboard until it exists and passes tests.
- No Brakha Group logo asset was found in the current repository search; do not invent or reuse the Island City Transport logo.
- No Tax reply/send workflow, manual callback UI, or private Tax document storage has been implemented.
- No ZapClaw dashboard configuration, WhatsApp provider E2E, SMS/Amani bridge E2E, live test message, migration, secret change, merge or deployment occurred.
- CI for the new resolver tests must be fetched and checked on the latest head; no pass is claimed until the run completes.

### Exact next steps
1. Verify latest PR #89 branch head and CI after these commits.
2. Extend the approved schema proposal with an owner-only Tax contact label registry keyed by sender account + BSUID/unique phone; reconcile lane CHECK compatibility and webhook least-privilege lookup. Present exact SQL for review; do not execute DDL.
3. Implement and test a dedicated ZapClaw raw-body HMAC receiver, provider identity/status/media persistence, idempotency and deterministic sender/contact routing. Keep the existing SMS incoming path separate.
4. Implement the Tax contact enrollment action and dedicated Brakha Group Tax inbox/reply draft/follow-up UI. Add manual missed-call/callback tracking only; no false automatic call capture.
5. Verify private Tax document access boundary and cross-device persistence.
6. Recover the real Muse/Amani phone worker/callback contract from the paired agent/device; implement dedicated authentication, replay protection, idempotency and kill switch only after contract evidence. Keep issue #85 open until E2E.
7. Configure ZapClaw only after route readiness: public HTTPS native webhook, exact sender phone_number_id mapping, message.received, message.status, opt-in message.echo, account alerts, signing secret in server env. Do not change numbers/accounts.
8. Run synthetic then owner-controlled test-contact E2E with separate explicit approval for any live message; verify inbox while open/background/reopened and iPhone/desktop/EN/ES/accessibility.
9. At each meaningful stage update this report, How This Works, Issue #87 and PR #89; re-fetch and verify all writes.

### Safety gates unchanged
No live DDL, secrets, ZapClaw settings, number/provider/account changes, customer communications, SMS/WhatsApp sends, production deployment or merge without the required separate explicit authorization. Never use the financial Supabase project zrcnpmipdhpjdjkfrrgt for CRM work.


## Square foundation integrated into PR #89 — verified CI checkpoint 2026-11-29 17:27 EST

- Non-production feature commit `8e4a629bddf33a85a927ec046759a825043f75da` copied the 54 changed-file Square foundation from PR #88 into the PR #89 scanner branch. This is a normal feature-branch integration commit; no PR was merged and the base remains `main`.
- Current PR #89 head at this checkpoint: `12f083b015bfea088860e80823bc5f6c838a46dc`. PR #89 remains OPEN / DRAFT / UNMERGED; PR #88 remains separately OPEN / DRAFT / UNMERGED.
- Checkout uses PR #88's `SquareCardCheckout` Sandbox component and server payment routes. Charges now renders Square Sandbox invoice list, unpublished DRAFT creation and completed-payment receipt retrieval. Settings includes the connection panel; Client detail includes explicit customer sync. Cash distinguishes Square Sandbox recording from Claris-only manual confirmation. Zelle/Venmo/Cash App warnings and honest receipt labels from PR #89 were preserved. Stale simulated Square approval copy was removed.
- Merged 70 Square i18n pairs, Square package scripts, and CRM workflow path coverage. The workflow now runs scanner/WhatsApp/Square synthetic tests, a scoped changed-file TypeScript gate and Next.js production build; Square security and disposable PostgreSQL reconciliation run as separate workflows.
- GitHub Actions on exact current head:
  - CRM synthetic push validation run `46317778129`: **SUCCESS**, **38/38 tests passed**.
  - Square payment/OAuth security run `46317778133`: **SUCCESS**.
  - Square transactional reconciliation on disposable PostgreSQL run `46317778128`: **SUCCESS**.
  - Next.js source build within CRM synthetic run: **SUCCESS**; routes include the Square checkout, customer, invoice, receipt and webhook endpoints.
  - Scoped TypeScript check found no errors in the changed CRM/Square integration scope. The repository-wide TypeScript command still reports unrelated legacy errors outside that scope; the workflow explicitly records and excludes those from this scoped gate.
- Earlier integrated CI attempt failed one duplicate Tax-contact test and exposed a malformed i18n separator. Fixed in commits `ccdc4133d4eb5924e3c10e51e051033b72d36699`, `57dc0785e863ef9b18763ec36d673ba59391a774` and `4d1a79ab553be60d21b8b7b89c57f6ea30a09960`. The current 38/38 run verifies duplicate/ambiguous sender identity handling and the corrected bilingual dictionary.
- Vercel preview/deploy checks remain blocked by platform build-rate quota. GitHub Actions success is not a Vercel deployment or provider E2E.
- Nine Square migrations `20261129010000` through `20261129090000` are staged in the branch and have NOT been applied. Required server-side Sandbox secrets remain unconfigured. No OAuth, customer sync, card/cash payment, webhook delivery, invoice or receipt E2E has run against a Square Sandbox seller.
- Reservation Scanner still does not create native pending CRM messages or persist private screenshot evidence. The design and exact SQL review proposal are documented in `reservation-scanner-provenance-dedup-proposal-2026-11-29.md` and `reservation-scanner-provenance-migration-proposal-2026-11-29.sql`. The SQL is outside `supabase/migrations/`, unexecuted and requires Miguel's explicit approval after read-only live schema/migration-history and Storage-policy reconciliation.
- No live migration, secret configuration, OAuth, real payment/refund, invoice publish/send, customer contact, merge or deployment occurred.

### CI verification update — 2026-11-29 (after Tax resolver changes)
- PR #89 checkpoint commit `12f083b015bfea088860e80823bc5f6c838a46dc`:
  - CRM synthetic workflow #46317778129: **38/38 tests PASS**, 0 failures. The run includes the WhatsApp Tax resolver cases and ZapClaw parser tests.
  - Scoped CRM/Square TypeScript check: PASS.
  - Next.js source build with synthetic/no production credentials: PASS.
  - Disposable PostgreSQL reconciliation workflow #46317778128: PASS.
  - Square payment/OAuth security workflow #46317778133: PASS.
- The resolver was strengthened to reject conflicts when the provider contact ID and phone resolve to different Tax contact records; the corresponding regression test is included in the 38/38 run.
- Vercel deployment checks still fail due the platform build-rate quota. CI success does not equal a Vercel preview deployment or provider E2E.
- No ZapClaw webhook, dashboard configuration, secret, live message, SMS/Amani dispatch, database migration, merge or production deployment was performed.


## Documentation head / numbering reconciliation — 2026-11-29

- Latest observed PR #89 branch head before this reconciliation: `926a4b7189e6f4b499642fd122577b724dffdfe1`; it contains the verified code checkpoint `12f083b015bfea088860e80823bc5f6c838a46dc` plus subsequent documentation/How This Works updates.
- The code checkpoint's CI evidence remains: CRM synthetic 38/38 PASS (#46317778129), Square security PASS (#46317778133), disposable PostgreSQL PASS (#46317778128), Next.js source build PASS and changed CRM/Square scoped type-check PASS. No new CI run is recorded for the subsequent documentation-only commits.
- Reconciled Copilot → How This Works numbering to unique sequential sections: §39 Square integration overview, §40 WhatsApp Tax client workflow, §41 exact-head Square/CRM CI verification. This avoids duplicate §39/§40 headings from parallel continuity updates.
- The AI Scanner native-message implementation remains pending. Design and SQL proposal are ready for owner review; no DDL was executed. No Sandbox secrets, OAuth or provider E2E were performed.


## Shared conversation decisions incorporated — 2026-11-29

The user-provided shared conversation confirms these requirements; it is a specification, not proof that implementation is complete:

- **Origin distinction:** AI Scanner imports platform bookings from screenshots (Uber/Lyft/other), while direct customer requests remain conversation-origin records. Platform imports must not require or invent a passenger phone when the source does not expose one. Direct customer reservations retain the contact details required for follow-up. The current Client save permits a blank phone, but the reservation form does not yet enforce origin-aware contact requirements.
- **Source/time fidelity:** retain platform, external reference, `Online by`, booking time, pickup time and estimated arrival as distinct structured fields. One booking may span complementary screenshots; one screenshot may contain multiple bookings. Human confirmation of grouping is required.
- **WhatsApp separation:** Tax Preparation and Transport use separate Business numbers and CRM lanes. Route by exact `phone_number_id`/sender-account identity, never by message text/display name. Tax contact identity prefers BSUID/provider ID and uses unique normalized phone only as fallback; duplicates, conflicts, unknown or disabled contacts remain in review.
- **Transport job offers:** dispatch/job offers are separate from direct customer booking requests and require a dedicated review queue. No automatic client/reservation creation. ZapClaw Coexistence documents group messages as unsupported; group-only offers need a group-capable approved provider path.
- **Visual audit:** the full rendered audit remains NOT DONE: TODAY, CLIENTS, BOOKINGS, AGENDA, MESSAGES, CHARGES, SETTINGS, forms/modals, typography, spacing, alignment, iPhone, accessibility and EN/ES.
- **Payments:** all six methods remain in scope — Cash, Zelle, Venmo, Cash App, Square and On account. Square code is integrated but no provider E2E has run; Cash, external manual methods, On account and receipt lifecycle still need end-to-end certification.
- Design changes recorded in `reservation-scanner-provenance-dedup-proposal-2026-11-29.md` and Copilot → How This Works §42. No live migration or provider operation was performed.


## AI Reservation Scanner native CRM message implementation — owner-approved design checkpoint (2026-11-29)

### Approval boundary
Miguel approved the provenance/origin/deduplication model and exact SQL proposal for implementation in the non-production PR #89 branch. This approval does NOT authorize applying/executing SQL, production changes, secrets, provider operations, merge or deployment. A separate explicit migration-execution authorization is still required after a read-only audit of actual CRM schema, migration history, RLS and Storage policies.

### Implemented on `feat/copiloto-v7-reservation-scanner-audit`
- Added `lib/crm/reservation-scan-provenance.ts`: owner-scoped SHA-256 booking fingerprint, exact image hash, human-readable source summary and same-batch retry idempotency key.
- Extended extraction allow-list and Gemini prompt to preserve booking creation time, Online by, pickup time and estimated arrival separately.
- Added `POST /api/crm/reservation-scan/persist`: cookie-authenticated user identity, RLS-only database/storage access, schema preflight, one native message per booking, private original screenshot upload under `<auth.uid()>/reservation-scans/<message_id>/...`, SHA-256 evidence metadata, conservative dedupe and retry idempotency. Partial uploads are removed if any upload or message insert fails. Same screenshot can be attached to distinct bookings in the same batch; cross-batch overlap is flagged `needs_review`.
- The endpoint returns 409 and saves nothing while the new schema/lane constraint is absent. No service-role key.
- Extended `CRMMessage`, cloud row mapping and `MESSAGE_EXTRA_FIELDS` so provenance survives cloud pulls/merges. CRM state sync refuses the legacy fallback if it would strip scanner provenance.
- Added a dedicated AI Scanner inbox lane and detail sheet, with no suggested-reply or Approve & Queue actions. Evidence is shown only through owner-authorized 5-minute signed URLs. Original AI extraction is preserved separately from reviewed extraction.
- UI requires explicit per-booking image grouping before saving. No client/reservation is created by extraction or source-message persistence. Existing reservation form remains the only reservation creation surface; the owner selects a client and saves. Only after Save does the source receive `reservation_id` and `source_review_state=linked`; UI blocks relinking an already-linked source.
- SQL proposal now includes one-to-one source/reservation link state and a unique owner-scoped index preventing multiple scanner sources from linking to the same reservation.
- Updated EN/ES strings, CI path coverage and changed-scope TypeScript gate to include the new route, helper, cloud mapping, classifier, CRM context and inbox files.
- Updated Copilot → How This Works §43 and the provenance design proposal.

### Verification
- GitHub Actions CRM synthetic run `46321462856`: **44/44 PASS** (synthetic push validation job).
- Square security run `46321462839`: SUCCESS.
- Disposable PostgreSQL reconciliation run `46321462811`: SUCCESS.
- Next.js source build on code checkpoint `a32579b65ae60e41ce0c3f120e32e31c3affa055`: **SUCCESS**, compiled successfully and included `/api/crm/reservation-scan/persist`.
- Changed-scope TypeScript gate: **no errors** in scanner persistence route, scanner provenance helper, CRM cloud mapping, classifier, CRM types/context/inbox/forms/i18n, state route or Square integration. Repository-wide tsc still reports unrelated legacy errors outside the changed scope.
- Documentation-only commits followed the tested code checkpoint; no claim is made that the latest documentation head itself received a new build run.
- No live CRM schema/RLS/Storage inspection was performed in this implementation pass. No migration was executed. The new persistence route is intentionally schema-gated (409) until migration execution is separately approved and completed.
- No real passenger screenshots, live Gemini extraction, private Storage upload, signed URL, database persistence or reservation-link E2E was run.
- No client/reservation, live CRM row or Storage object was created. No secret, payment, customer contact, PR merge or deployment occurred.

### Next step
1. Complete/inspect workflow `46321462856` source-build job and resolve any changed-scope TypeScript errors.
2. Add route-level synthetic tests for schema-not-ready, auth, upload compensation, duplicate key, same-batch retry and evidence overlap (without live Supabase).
3. Run read-only CRM schema/migration/RLS/Storage policy audit; reconcile the migration proposal with actual state. Do not execute DDL.
4. Continue visual audit and remaining payment/WhatsApp E2E work.


## Follow-up hardening: durable concurrent retry idempotency — 2026-11-29

- Added `scan_attempt_key` as a separate schema field from `dedupe_key`. Weak booking identity continues to leave `dedupe_key=NULL`, while repeated requests for the same booking payload + selected evidence in the same scan batch have a stable attempt key.
- Added unique partial index `crm_messages_reservation_scan_attempt_uidx` on `(user_id, scan_attempt_key)` for scanner rows. The API now looks up and resolves unique-index races by attempt key first, then by strong booking fingerprint.
- Updated CRM message types, cloud row mapping and `MESSAGE_EXTRA_FIELDS` so the attempt key survives sync/merge. The migration remains a proposal only.
- Latest code-bearing checkpoint: `99eef1618b48026449cc5866bf3eb3f1edefe710`.
- Exact-head workflows on that code checkpoint: CRM synthetic `46321829323` **44/44 PASS**; Square security `46321829331` **SUCCESS**; disposable PostgreSQL `46321829506` **SUCCESS**; Next.js source build **SUCCESS** including `/api/crm/reservation-scan/persist`; changed-scope TypeScript gate found no errors in changed CRM/Scanner/Square files. Unrelated repository-wide TypeScript errors remain outside scope.
- No migration or live Supabase inspection was performed. Persistence remains gated by the schema preflight. No real evidence upload or customer data processing.


## Immutable extraction snapshot and latest code verification — 2026-11-29

- The extraction endpoint now signs the original AI booking array with an HMAC derived from the existing server-only `GEMINI_API_KEY`; the signed token is bound to the authenticated owner and expires after 30 minutes.
- The persist endpoint verifies the token (strict base64url signature encoding, constant-time comparison, owner match, expiry and booking index) before decoding evidence or accepting owner-edited values. It reads `extraction_original` from the verified signed snapshot and stores owner-reviewed fields separately in `extraction_reviewed`. The browser cannot silently overwrite the original extraction snapshot.
- Adding/changing source images invalidates the old token and extracted review set; owner must rescan. Expired/missing token requires a new scan.
- Latest code checkpoint after scanner UI state fix and corrected CI changed-scope regex: `5f3c60ae431b07355d0c3db7a0cf726909775efb`.
- Exact-head GitHub Actions: CRM synthetic run `46322795255` **45/45 PASS**; Square security `46322795270` **SUCCESS**; disposable PostgreSQL reconciliation `46322795281` **SUCCESS**; Next.js source build job **SUCCESS** and includes `/api/crm/reservation-scan/persist`; changed-scope TypeScript gate reports no errors in changed CRM/Scanner/Square files. Existing unrelated repository-wide TypeScript errors remain outside scope.
- The scanner inbox now counts review state (pending/needs_review/linked/dismissed) separately from send status, so linked records do not remain falsely counted as pending messages.
- The workflow's changed-scope TypeScript grep was corrected to match actual `.ts/.tsx` paths. The previous run exposed and fixed a stale `setOriginalItems` reference; latest exact-head build/typecheck has no changed-scope errors.
- No live schema/RLS/Storage audit, migration, private evidence upload, signed URL or reservation-link E2E was run. Endpoint remains schema-gated. No production deployment or merge.


## Read-only live CRM schema reconciliation — 2026-11-29

### Project and applied migration history
- Supabase CRM project `mimgwleghecseoymgdug` is ACTIVE, PostgreSQL 17, US East 2.
- Five applied migrations only: `20261126024701_crm_auth_clients_reservations_rls`, `20261126033314_crm_reservations_owner_fk_index`, `20261126035245_crm_database_hardening_airport_validation`, `20261127224018_copiloto_v7_agent_gateway_core`, `20261127224752_copiloto_v7_agent_gateway_recovery_state`.
- Prepared branch migrations `20261128143000_crm_lanes_and_payments.sql` and `20261128190000_crm_lote_p0_p4.sql` are NOT in live migration history and have not been executed.
- Live `crm_messages` currently has its base fields (id/user_id/client_id/reservation_id/channel/from_name/from_phone/body/draft_reply/status/approved_at/sent_at/created_at/updated_at/needs_follow_up/send_state/send_error/send_via/dispatched_at). It does not yet have lane, fn, direction or scanner provenance columns.
- Live `crm_reservations` does not yet have fare/tolls/payment/toll_hits columns from the prepared migration batches. Scanner fare/tolls remain structured in the linked source message until those migrations are separately approved/applied.

### RLS and Storage audit
- RLS is enabled on crm_messages, crm_clients, crm_reservations and storage.objects. Four authenticated owner-scoped policies exist for each CRM core table.
- The private `crm-client-photos` bucket exists. Authenticated Storage SELECT/INSERT/UPDATE/DELETE policies constrain the first folder to `auth.uid()`; the proposed path `<user_id>/reservation-scans/<message_id>/<evidence_id>.<ext>` matches. No Storage policy/bucket change is needed.
- The bucket has no configured file-size or MIME restriction. The scanner route enforces JPEG/PNG/WebP signature validation and a 6 MiB per-image limit itself.
- **High-priority separate security finding:** `crm_messages_anon_insert` grants role `anon` INSERT with `WITH CHECK (true)`, and anon has table INSERT privilege. A SECURITY DEFINER `crm_messages_fill_owner` trigger fills owner ID when `user_id` is null, but returns a supplied user_id unchanged. This can permit unauthenticated message injection and bypass the app route's `CRM_WEBHOOK_SECRET` if the table is reachable via Data API. The exact Data API exposure setting was not confirmed in this SQL audit. No policy/trigger/grant was changed. Finding: `docs/copiloto-v7-master/crm-messages-anon-insert-security-finding-2026-11-29.md`. Resolve with a separately approved secure webhook design before production.
- The scanner endpoint itself requires verified authenticated claims and uses the authenticated owner RLS policy; it does not rely on the anon insert policy.

### Migration proposal reconciliation
- Fixed the scanner SQL proposal so all scanner source columns are added before backfill/validation (the prior draft ordered source-field updates before column creation).
- Scanner insert payload and CRM mapping now omit unrelated WhatsApp external-identity/delivery columns that do not exist in the live schema. The scanner requires only lane/fn/direction plus the new provenance columns.
- `/api/crm/reservation-scan/persist` preflight now checks lane/fn/direction and provenance columns and returns 409 before any evidence upload if any are absent.
- `/api/crm/state` sync now splits scanner source rows from regular conversation rows: regular rows keep legacy cascade fallback, while scanner provenance rows fail closed and are never downgraded/stripped.
- The scanner migration proposal does not change RLS or Storage policies. It is still only a reviewed proposal, not a migration in `supabase/migrations/` and not executed.

### Remaining gates
- Read-only schema, applied migration history, RLS policies, trigger definition, grants and Storage policies were inspected. No customer/client/reservation/message row content was read.
- No SQL DDL/DML, migration, secret configuration, Storage upload, signed URL creation, webhook operation, payment, deployment, merge or customer contact occurred.
- Need a separate approval for the anon-insert/webhook security remediation; the AI Scanner design approval does not authorize it.


## Exact-head CI after live-schema reconciliation — 2026-11-29

- Code checkpoint `bedaac900e6e16b9a82a45bea7a3f040f935d7db` includes the corrected scanner migration proposal ordering, API schema preflight, scanner-only column mapping and split strict/legacy CRM state sync.
- CRM synthetic workflow `46323286510`: **45/45 PASS**.
- Square security workflow `46323286511`: **SUCCESS**.
- Disposable PostgreSQL reconciliation workflow `46323286448`: **SUCCESS**.
- Next.js source build: **SUCCESS**, compiled and included `/api/crm/reservation-scan/persist`.
- Changed-scope TypeScript check: no errors in changed CRM/Scanner/Square files; unrelated repository-wide TypeScript errors remain outside scope.
- Documentation-only updates followed; no new build is claimed for the latest docs head.
- The SQL proposal is corrected but remains a documentation proposal. No DDL was executed.


## CRM sync ordering for reservation-linked scanner sources — 2026-11-29

- Added explicit dependency ordering to CRM sync: before reservation upsert, ensure the selected client is confirmed in the cloud; before a scanner source message with `reservationId` is upserted, ensure its client and reservation parent rows are confirmed in the cloud.
- Required order is Client → Reservation → linked source message. If any parent is not hydrated or not successfully written, the scanner source message remains dirty and is not marked synced.
- Scanner rows are upserted separately and strictly; legacy conversation rows retain their existing fallback path. This avoids both foreign-key races and accidental stripping of scanner provenance.
- Implementation is in `components/copiloto/crm-screen.tsx`; CI workflow path/typecheck coverage now explicitly includes this file. Exact-head CI is pending.


## Foreign-key sync order verification — 2026-11-29

- Code checkpoint `f74216a4b039eaed5efc243b754a981cd4efc9fe` passed CRM synthetic workflow `46323668634` (45/45), Square security `46323668726`, disposable PostgreSQL `46323668549`, Next.js source build and changed-scope TypeScript check with no errors in `components/copiloto/crm-screen.tsx`.
- Added an additional guard in code commit `c1a2a8f558116a3727c32b699404f41a8893e957`: `pushCollection("messages")` now treats server `messagesPending` as a sync failure so scanner messages remain dirty and the cloud-error retry effect can run. This small follow-up is not yet covered by a fresh exact-head run.
- CI workflow path and changed-scope matcher include `components/copiloto/crm-screen.tsx`; latest workflow comment commit is `557e4b75fa42b7cd9f5aff1311ad4cd0b3a89682`.


## Final exact-head verification for CRM sync ordering — 2026-11-29

- Latest code checkpoint `557e4b75fa42b7cd9f5aff1311ad4cd0b3a89682` includes the Client → Reservation → linked scanner source ordering and the `messagesPending` guard.
- CRM synthetic workflow `46323839138`: **45/45 PASS**.
- Square security workflow `46323839243`: **SUCCESS**.
- Disposable PostgreSQL reconciliation workflow `46323839150`: **SUCCESS**.
- Next.js source build job `141537938030`: **SUCCESS**, compiled successfully and included `/api/crm/reservation-scan/persist`.
- Changed-scope TypeScript gate: no errors in changed scanner persistence/token/provenance files, CRM cloud/state/sync files, scanner inbox/forms/i18n or `components/copiloto/crm-screen.tsx`. Repository-wide legacy TypeScript errors remain outside changed scope.
- No production database migration, Storage upload, customer data processing, signed URL, webhook, payment, deployment or merge.


## Secure CRM incoming webhook remediation — code checkpoint (2026-11-29)

- Replaced the old static `x-webhook-secret` + publishable-key insert in `app/api/crm/incoming/route.ts` with a server-only CRM admin writer.
- Added timestamp-bound HMAC-SHA256 verification over the exact raw request body; signatures outside a five-minute clock-skew window fail closed.
- Added exact provider-account mapping from server-only `CRM_WEBHOOK_ACCOUNT_MAP` to an explicit owner UUID and canonical Tax/Transport lane. Payload-supplied owner IDs are never trusted.
- The route requires a stable provider message ID and preflights `lane`, `fn`, `direction`, `provider_account_id`, and `external_message_id`; until the independent schema change is authorized/applied it returns HTTP 409 before writing.
- Added owner-scoped provider-event idempotency proposal and separate SQL proposal file. SQL is outside `supabase/migrations`; it is not executed.
- Added helper unit tests and wired them into CRM synthetic CI. Route-level mocked Supabase tests and exact-head CI/build/typecheck remain to be completed/verified.
- The five-minute signature window mitigates stale replay; durable deduplication depends on the proposed unique database index.
- No policy, trigger, grant, schema, row, secret, provider config, customer data, payment, deployment or merge was changed.
- Separate execution authorization is still required after a fresh read-only schema/policy/trigger audit. The owner-fill trigger was deliberately not modified because its exact live function body must be inspected before authoring a safe replacement.


### Exact-head CI verification — secure webhook remediation

- Exact code/documentation head: `1ff5c3d1f661eaf61098d8fbc133a9ffd2c43fca`.
- CRM synthetic workflow #46327721920: **51/51 PASS**, including the new incoming-webhook signature, replay-window, account-map and channel tests.
- Next.js source build in the CRM workflow: **SUCCESS**.
- Changed-scope TypeScript gate: **SUCCESS**, including `app/api/crm/incoming/route.ts` and `lib/crm/incoming-webhook-security.ts`.
- Square security workflow #46327721916: **SUCCESS**.
- Disposable PostgreSQL reconciliation workflow #46327721951: **SUCCESS**.
- Vercel's four checks remain rate-limited; no preview/deployment is claimed.
- Route-level mocked Supabase tests remain pending. The endpoint is still HTTP 409 schema-gated until the separate SQL proposal is independently authorized and applied.
- No SQL, migration, policy, grant, trigger, live data, secret configuration, provider connection, customer contact, payment, merge or deployment occurred.


## Incoming CRM webhook — mocked endpoint coverage and exact code CI (2026-11-30)

- Refactored the inbound route into framework-independent `lib/crm/incoming-webhook-handler.ts`; `app/api/crm/incoming/route.ts` now adapts its status/body to NextResponse. The handler accepts an injected admin-client factory so tests never contact Supabase.
- Added `tests/incoming-webhook-handler.test.ts` with 12 endpoint-path cases: invalid HMAC before DB access, unmapped provider account, missing external message ID, unavailable admin writer, missing schema (409/no INSERT), already-seen event, successful Transport write, separate Tax mapping, unique-key race (23505), and controlled database failure, non-string channel rejection, and idempotency lookup failure.
- The successful-write assertion proves that the configured provider account selects the exact owner/lane and that a conflicting payload `user_id` is ignored.
- Added the `test:incoming-webhook` package script and included the handler/test in CRM CI pull-request and push path filters. Enabled `allowImportingTsExtensions` in tsconfig to support the repository's Node strip-types test imports with no emit.
- Exact code checkpoint `deb2e7d9c2b72b7b8bc19e53b2967c648cbae05a` (the only later commit before this report is the helper comment-only commit `391e4d84a9c554ae29e7d012e716a7277e4203c6)):
  - CRM synthetic workflow #46329097223: **63/63 PASS**.
  - Changed-scope TypeScript gate and Next.js source build: **SUCCESS**.
  - Disposable PostgreSQL reconciliation workflow #46329097172: **SUCCESS**, including concurrent-session test.
  - Square security workflow #46329097206: **SUCCESS**.
- The first endpoint-test run exposed a mismatch between the expected phone normalization and the route's digit-only behavior; the correction passed. A further hardening change now rejects non-string channel values instead of silently treating them as SMS, and explicitly tests idempotency lookup failures.
- The endpoint remains fail-closed with HTTP 409 until the separately approved schema change is applied. The HMAC timestamp window is not a substitute for durable database uniqueness.
- No live Supabase request, SQL/migration, policy/grant/trigger change, secret configuration, provider connection, customer data write, payment, deployment or merge occurred. PR #89 remains OPEN / DRAFT / UNMERGED.


## CRM webhook — fresh read-only trigger, policy and grants audit (2026-11-30)

- Confirmed the dedicated CRM project `mimgwleghecseoymgdug` is `ACTIVE_HEALTHY`, PostgreSQL 17.12.0, region `us-east-2`.
- Migration history currently lists five applied migrations: `20261126024701`, `20261126033314`, `20261126035245`, `20261127224018`, `20261127224752`.
- Re-read live `public.crm_messages` columns: it still lacks `lane`, `fn`, `direction`, `provider_account_id`, and `external_message_id`. The incoming route therefore remains correctly fail-closed at HTTP 409.
- RLS is enabled (not forced). Policies: `crm_messages_anon_insert` is PERMISSIVE INSERT TO anon WITH CHECK (true); authenticated INSERT/SELECT/UPDATE/DELETE policies are owner-scoped using `auth.uid() = user_id`.
- Table ACL confirms explicit INSERT for `anon`; no PUBLIC INSERT grant was found. `authenticated` and `service_role` retain their existing table privileges.
- Exact trigger inspected: `crm_messages_fill_owner`, BEFORE INSERT on `public.crm_messages`, calls `public.crm_messages_fill_owner()`. The function is SECURITY DEFINER with fixed `search_path=public, auth`; if `NEW.user_id` is present it returns unchanged, otherwise it fills the owner from a fixed owner identity. Function ACL currently includes EXECUTE for PUBLIC, anon and authenticated.
- Security conclusion: the demonstrated direct anonymous write exposure is the combination of the explicit anon table INSERT grant and the permissive anon INSERT policy. The current remediation proposal drops that policy and revokes anon INSERT. No trigger replacement is presently proposed because the existing trigger's explicit-owner pass-through is compatible with the new server-only route and the authenticated owner policy after anon writes are removed. The broad function EXECUTE ACL remains a separate least-privilege review item; do not change it without a trigger compatibility test.
- Updated the SQL proposal and remediation note with the exact inspected trigger behavior. The SQL remains outside `supabase/migrations` and NOT EXECUTED.
- All operations in this audit were catalog/metadata SELECTs plus project/migration reads. No client row contents were queried; no DDL/DML, grants, policies, trigger/function, schema, secret, provider or production data was changed.


## Final review package — anonymous webhook INSERT remediation (2026-11-30)

- Prepared a review-only SQL package with explicit project identity checks, read-only preflight queries, transactional guards, duplicate-event preflight, postflight verification and a safe recovery plan.
- Critical dependency clarified: the webhook route requires `lane`, `fn`, `direction`, `provider_account_id`, `external_message_id`. The remediation SQL adds ONLY the two provider identity columns. The first three must be delivered by the separate Scanner/CRM schema migration. The SQL now aborts before changes if those three fields are missing or RLS is disabled.
- The two changes must remain separate review/authorization items: (A) Scanner schema fields and canonical lane semantics; (B) provider event identity + unique index + revoke anonymous INSERT policy/grant.
- Preflight review now requires fresh confirmation of CRM project ref, column types, RLS, exact policy/grants, trigger/function body and ACL, existing index definitions, duplicate identities and PostgREST schema cache.
- Postflight requires anon has no INSERT, authenticated owner policies unchanged, unique index correct, cross-owner/cross-lane synthetic tests pass, and PostgREST recognizes new columns before any provider delivery.
- Recovery: pre-COMMIT errors roll back transaction. After COMMIT, never restore anon INSERT or the permissive policy; disable provider delivery/keep route disabled and repair forward. Retain additive schema objects rather than dropping columns with possible event data.
- This is documentation/design only. No SQL, migration, DDL/DML, policy/grant, trigger, secret, provider, customer data, deployment or merge was performed. PR #89 remains OPEN / DRAFT / UNMERGED.


## Exact-head CI verification — webhook remediation review package (2026-11-30)

- Verified PR #89 head at start of this check: `17bd1bba87156c343bb4ec452a7329ef549df9d0` (branch `feat/copiloto-v7-reservation-scanner-audit`). PR state: OPEN, DRAFT, UNMERGED.
- CRM synthetic workflow #46330482862: **63/63 PASS**. This includes the route-level mocked webhook cases; no live Supabase request was made.
- Next.js source build job #141558908718: **SUCCESS**. Build compiled successfully and included `/api/crm/incoming` and `/api/crm/reservation-scan/persist`; the workflow explicitly skips its separate full type validation, so this result is not a repository-wide TypeScript certification.
- Disposable PostgreSQL workflow #46330482831: **SUCCESS**.
- Square payment/OAuth security workflow #46330482884: **16/16 PASS**.
- Vercel checks (copiloto-v7-review, claris-lime, claris and deploy) report failure with the platform build-rate-limit URL. This is a quota block; no successful preview/deployment is claimed.
- This verifies the CI runs for the exact code/documentation head `17bd1bba87156c343bb4ec452a7329ef549df9d0`. Any subsequent documentation commit creates a new head and must not be described as having these workflows rerun unless fresh runs are observed.
- No SQL/migration, live DB mutation, policy/grant/trigger change, secret/provider setup, customer-data operation, payment, merge or deployment occurred.


## Reservation Scanner migration read-only technical review — 2026-11-30

- Exact-head CI at code/documentation head `f96297efb8be01c901011f5c1ac22b6851e18948`: CRM synthetic 63/63, Next.js source build SUCCESS, disposable PostgreSQL SUCCESS, Square security 16/16. Subsequent documentation commit creates a new head; these checks are not claimed on that new head without rerun.
- Fresh read-only catalog verification against CRM project `mimgwleghecseoymgdug`: scanner columns and `lane/fn/direction` remain absent; `client_id` and `reservation_id` are UUIDs with owner composite FK constraints; RLS enabled; authenticated owner policies intact; anon INSERT policy/grant still present; existing channel CHECK is compatible with Scanner's `Other` channel.
- Reviewed the Scanner migration proposal. Design elements include additive columns, JSON shape checks, separate dedupe and attempt keys, owner-scoped indexes and one-to-one reservation linkage checks.
- Review findings require refinement before execution approval: conservative legacy direction backfill (consider send_state/send_via/dispatched_at in addition to status/sent_at); lock-duration rehearsal at representative synthetic volume; verify stable attempt-key/fingerprint generation and race handling; validate server/Storage evidence path integrity; test source/lane/channel/status/link invariants and owner composite-FK isolation.
- Review-only note created: `docs/copiloto-v7-master/reservation-scanner-migration-read-only-review-2026-11-30.md`. Proposal is not execution-ready; no DDL/DML or row contents accessed, and no permissions, Storage, provider, customer operations, deployment or merge changed. Anonymous INSERT remediation remains separate.


## Independent trip receipt / print workflow — non-production checkpoint (2026-11-30)

- Created isolated branch `feat/copiloto-v7-independent-trip-receipts` from PR #89's reservation/scanner/Square review branch. PR #89 remains OPEN / DRAFT / UNMERGED; this branch does not merge or deploy anything.
- Read-only source inspection confirmed `components/copiloto/crm/square-receipt.tsx` retrieves and opens a receipt URL for an existing Square payment; `app/api/square/payments/receipt/route.ts` requires an authenticated owner, a matching CRM Square payment ledger row and `status=completed`. Neither component implements custom trip receipt generation or terminal print jobs.
- The reservation type currently has payment/receipt-choice fields but no immutable receipt snapshot or append-only print/delivery history. The existing Square panel and receipt API are Sandbox-oriented. PR #89 states Sandbox secrets are not configured and provider E2E has not run.
- Existing synthetic fixture retained (not newly created): `Pasajero Reserva Prueba`, reservation `275351ae-460c-416b-8e40-62654a0ec25c`, Completed, fare $1.00, `paid=false`, payment_method/receipt_choice `TEST_ONLY`. No Square payment, receipt, message, invoice or print job was created. Mr. Chad was not touched.
- Added design/test plan `docs/copiloto-v7-master/independent-trip-receipt-print-plan-2026-11-30.md`. It defines payment-independent receipt creation, immutable trip snapshot, local/browser print handoff, append-only delivery events, thermal/standard layouts, security/idempotency tests and a separately gated Square Terminal adapter. It explicitly prohibits interpreting print request as print success or using a fabricated payment.
- Current phase is design and isolated branch setup only. No receipt schema/migration was applied or executed, no source implementation has yet been added, no Square Sandbox OAuth/secrets configured, no terminal paired or contacted, no SMS/email, no live payment, merge or deployment occurred.
- Next steps: inspect live schema/RLS read-only and prepare (not execute) receipt/delivery schema proposal; implement authenticated snapshot + preview/browser print in this branch; add tests and run exact-head CI; research official Square Terminal capabilities before deciding if custom receipt printing is supported. Preview secrets, Sandbox OAuth, physical terminal command, migration execution, merge and deployment each remain separate approval gates.


## Independent trip receipt / print workflow — implementation checkpoint (2026-11-30)

- Current branch: `feat/copiloto-v7-independent-trip-receipts`, isolated from PR #89's review branch. No PR opened, merge or deployment performed.
- Implemented `components/copiloto/crm/independent-trip-receipt-print.tsx` and mounted it in `components/copiloto/crm/reservas.tsx`. Completed Reservation Detail now exposes a **PRINT RECEIPT** action. It calls only the browser's `window.print()`; print CSS isolates the receipt and targets 80 mm thermal paper.
- Receipt preview fields: Island City Transit heading, receipt/trip reference, issue timestamp, passenger and phone when present, service date/time, passenger count, pickup/optional stop/drop-off, airport/airline/flight/terminal/gate when applicable, configured vehicle/driver, fare, tolls, additional waiting where chargeable, total, truthful PAID vs UNPAID state, payment method/reference/date when verified, and cash received/change for paid cash trips.
- Payment logic explicitly excludes `TEST_ONLY`: it cannot be rendered as a payment method or as PAID. The current synthetic fixture was re-read from CRM Supabase and remains: `Pasajero Reserva Prueba`, ID `275351ae-460c-416b-8e40-62654a0ec25c`, service date 2026-11-30, 09:15, Completed, fare $1.00, paid=false, payment_method/receipt_choice TEST_ONLY, updated_at `2026-11-30 14:27:38.041303+00`. No changes were made to the fixture in this checkpoint.
- Read-only schema inspection confirmed `public.crm_reservations` fields including fare/tolls/fare_all_in/payment state, cash tender/change, wait_minutes, passenger, route, flight and timestamps. Existing `crm_reservations` RLS policies remain owner-scoped. There are currently no `crm_trip_receipts` or `crm_trip_receipt_deliveries` tables.
- Added `docs/copiloto-v7-master/independent-trip-receipt-schema-proposal-2026-11-30.sql`: review-only additive proposal for owner-scoped immutable snapshots and append-only browser-print events. NOT EXECUTED. No grants/policies/schema were changed.
- Preview explicitly says it is not saved to receipt history. The implementation does not yet provide authenticated snapshot persistence, a durable receipt number, append-only event persistence, or protection against reservation edits changing a subsequently reopened preview. Those are required before claiming the complete durable receipt workflow.
- Validation state: source files were fetched back from the branch; Supabase schema/RLS and exact synthetic fixture were read-only verified. GitHub returned no workflow runs for implementation commit `6882ca348bdc3fa1bfecf33ba6ca4aa695f55b9b`. No build, unit/security test, browser preview, or physical print has been verified. Do not represent these as passing.
- No Square API/Terminal request, OAuth/secrets, payment, invoice, SMS/email, customer contact, physical print, SQL execution, merge, or deployment occurred. Mr. Chad remains excluded and untouched.
- Next steps, in order:
  1. Obtain an isolated non-production runtime and run typecheck/build plus focused receipt tests on the exact current branch head.
  2. Correct any build/test findings; verify the receipt visually in browser using only the synthetic fixture and inspect 80 mm print preview. No physical print unless separately authorized.
  3. Implement authenticated owner-checked snapshot API, canonical snapshot hash, durable receipt history and append-only print-request event using the reviewed proposal; first test against disposable PostgreSQL and a non-production Supabase environment.
  4. Re-read fixture and verify it remains unpaid; test reprint snapshot invariance, owner isolation, idempotency, and unknown/failed print outcomes.
  5. Once all local tests are green, request only the specific permission needed for the next Sandbox/device step. Square Terminal custom Copiloto receipt printing is not documented as supported; do not promise it. Square Terminal receipt action is for an existing Square payment or genuine cash payment recorded in Square.


## Independent trip receipt — preview-first correction and SQL proposal hardening (2026-11-30)

- Current work branch: `feat/copiloto-v7-independent-trip-receipts`; work remains separate from PR #89's reservation/scanner branch.
- Corrected the UI path: completed Reservation Detail now opens the reviewable `TripReceiptPrint` modal. The operator sees the receipt before pressing PRINT RECEIPT. Printing calls only the browser/system `window.print()` handoff. The duplicate component that printed immediately without a preview was removed.
- The preview includes an explicit notice that it is not saved to receipt history and does not confirm physical print output. Print CSS targets 80 mm paper and hides the preview toolbar/actions/note.
- Payment safety: `TEST_ONLY` is recognized from either payment_method or receipt_choice, is omitted from the displayed payment method, and forces `paid=false` in the receipt snapshot. Regression coverage added in `tests/trip-receipt-security.test.mjs`; package script `test:trip-receipt` added; CRM PR workflow updated to run it.
- SQL review identified divergence between the two proposal copies. Both are now aligned to the hardened design: composite reservation/owner FK; unique receipt/owner key for delivery FK; forced RLS; authenticated read-only grants; service-role-only inserts; no service-role UPDATE/DELETE grants; immutable-row triggers. Both remain outside migrations and are NOT EXECUTED.
- Read-only verification against CRM Supabase project `mimgwleghecseoymgdug` confirmed the existing reservation schema has the fields needed for the receipt, receipt tables do not exist, and fixture `Pasajero Reserva Prueba` / `275351ae-460c-416b-8e40-62654a0ec25c` remains Completed, $1.00, paid=false, payment_method/receipt_choice TEST_ONLY. No data was changed.
- Current remaining verification gates: inspect the exact branch head and test wiring; create/retain a draft PR against the scanner branch to trigger CI; observe CRM synthetic tests and source build on the exact head; obtain a non-production Preview if platform quota permits; open the existing fixture, inspect the modal, and then initiate the browser print dialog as the controlled local test.
- No receipt migration or SQL was run; no payment, invoice, SMS/email, Square OAuth/Terminal action, physical print, Mr. Chad contact, merge or Production deployment occurred.


## PR #92 exact-head verification checkpoint — 2026-11-30

- Draft PR #92: https://github.com/transittaxmc-create/claris/pull/92; base `feat/copiloto-v7-reservation-scanner-audit`; head branch `feat/copiloto-v7-independent-trip-receipts`.
- Current code head at verification start: `253255b688b25fcf76d4dba98e02cf3633536e82`.
- Source-level regression assertions executed against the current branch files: **18/18 PASS**. These verify TEST_ONLY handling, preview-before-print wiring, browser-only print side effect, 80 mm styling, test registration, CI command wiring, SQL copy equality/owner constraints/RLS/server-only writes/immutability, and documentation index/continuity. This is a direct source assertion pass, not a Node test-runner or browser E2E result.
- GitHub Actions has **no workflow run or check-run** associated with the current head or the PR's synthetic merge commit. Do not claim the Node test suite or Next.js build passed.
- Vercel contexts `copiloto-v7-review`, `claris-lime`, `claris`, and `deploy` report build-rate-limit failures. The only READY Vercel deployment returned for this branch was built from older commit `df74d553876870597562454df5a2897b06ac4f5a`, not the current head; it is not valid evidence for the updated preview-first implementation.
- The existing CRM fixture was rechecked read-only and remains Completed / $1.00 / paid=false / TEST_ONLY. No row was changed.
- Next gate: obtain exact-head CI and a fresh non-production Preview after the Vercel quota block clears; then visually inspect the receipt and explicitly open the browser print dialog using only the existing synthetic reservation.
- No migration/SQL execution, payment, invoice, communication, Mr. Chad contact, Square Terminal action, physical print, merge or Production deployment occurred.


## CI results — exact code head f06e5b11 (2026-11-30)

- GitHub Actions ran on exact branch/PR head `f06e5b11a214bd0f5335160537d56bacda9deac5` (PR #92).
- CRM synthetic workflow #46443602627: **66/66 PASS**, including all three independent receipt regression tests.
- Next.js source build job: **SUCCESS**; Next.js compiled successfully and generated all application routes.
- Changed-scope TypeScript gate: **PASS** for the CRM/Square integration files. The workflow observed pre-existing repository-wide TypeScript errors outside the changed scope (for example legacy `components/copiloto/storage.ts`, `types.ts`, `toll-audit.ts` and `trip-edit-sheet.tsx`); those are not represented as fixed or globally type-clean.
- Square security workflow #46443602675: **16/16 PASS**.
- Vercel Preview checks still fail with the platform build-rate-limit URL. The READY deployment listed for this branch belongs to older commit `df74d553876870597562454df5a2897b06ac4f5a`; it is not the current receipt implementation. No fresh Preview URL or rendered browser/iPhone test is claimed.
- The existing synthetic reservation remains Completed / $1.00 / paid=false / TEST_ONLY. No row was changed.
- Next gate remains a fresh Preview deployment after quota recovery, followed by visual review and a deliberate browser print-dialog test. No physical print has been attempted.

## Approved Trip Detail handout replacement — implementation checkpoint (2026-11-30)

- Recovered and read the authoritative Library PDF Instrucciones_Copiloto_V7.pdf (3 pages), “Copiloto V7 - Trip Detail - Instrucciones para el constructor.” Its explicit rule is to keep the same original design, colors, typography and structure; apply the listed corrections only. The handout's second screenshot is the target layout. Do not create a parallel reservation detail page.
- Replaced the legacy ReservationDetail markup in components/copiloto/crm/reservas.tsx in-place on feat/copiloto-v7-independent-trip-receipts. The new single detail view now follows the handout hierarchy: passenger heading/call action; status and trip metadata; airport flight check; full pickup/stop/destination; Google Maps/Waze launch actions; completed-trip FULL ROUTE; trip details and vehicle/plate; concise fare summary; always-visible receipt area; photos/add-photo/add-note; bottom status selector, Edit and confirmed Delete.
- Fare display now uses one total and hides zero toll/change rows. PAID cash is highlighted green. The receipt control is always visible as CREATE / VIEW TRIP RECEIPT, including before completion; it opens the existing preview.
- Updated components/copiloto/crm/trip-receipt-print.tsx so the receipt action is no longer hidden for non-completed trips. PRINT RECEIPT still invokes only window.print() from the reviewable preview. The preview is still NOT saved to durable receipt history; do not call this a persistent REPRINT implementation yet.
- Added regression assertions to tests/trip-receipt-security.test.mjs for the handout-driven page replacement and always-visible receipt action. Automated tests have not yet been run on the resulting exact head.
- Important handout gaps identified from the actual CRM model: CRMReservation and its cloud mapping do not currently define persisted tip or luggageCount; UI only reads these as optional values and does not claim cloud persistence. The GPS context does not currently provide geocoded pickup/destination coordinates or a verified 100 m arrival-radius engine; live traffic ETA is also not implemented. One-tap quick SMS/WhatsApp sending is deliberately not wired or sent. These remain explicit follow-up implementation gates, not fabricated functionality.
- components/copiloto/how-it-works-screen.tsx now includes §57 and its index entry, documenting the exact handout replacement, current capabilities, known gaps and safety boundaries.
- Latest change commits in order: 815d3ed3564f45aa54f524a7f18809d6ea422036 (ReservationDetail replacement), e2747f4697457ffd89e0ef19b579acfa30b19d74 (always-visible receipt action), 2244c7ee9a026647ca37a5df575a5291ae4b9be4 (regression tests), 40fafd3347e0f10bb023835fef29d945b060148d (How This Works).
- Next: run the receipt/security test suite and exact-scope TypeScript/build on the latest branch head; fix failures; verify the exact head and PR #92; obtain a fresh non-production preview after Vercel quota recovery; inspect the actual screen on iPhone/browser and the browser print dialog using only the existing synthetic fixture. Do not edit a real trip for testing.
- No SQL or migration executed, no live schema/data changed, no payment/invoice, no customer communication, no Square OAuth/Terminal, no physical print, no Mr. Chad access, no merge and no Production deployment.

## Post-implementation source audit and PR scope sync (2026-11-30)

- Removed the now-unused NavLogos/fmtDateTime imports after the in-place detail-page replacement. Latest code commit: e8b953f039a9a1120297e8a4e215d4838a32b842.
- Re-fetched the changed page, receipt component and regression test from the branch and ran 12 direct source assertions: new page root, flight check, both navigation destinations, completed FULL ROUTE, receipt mount, bottom Edit/Delete, delete confirmation, receipt always visible, browser-print-only behavior, 80 mm CSS, new regression cases and TEST_ONLY safety all passed. This is source inspection only, not execution of node --test, TypeScript, Next.js build or browser E2E.
- Updated PR #92 description to match the actual replacement scope and explicitly list known handout gaps. PR #92 remains OPEN / DRAFT / UNMERGED; no merge or deployment.
- Current verification blocker remains: no GitHub Actions workflow run was returned for exact head e8b953f039a9a1120297e8a4e215d4838a32b842; Vercel checks report platform build-rate quota failures. A fresh Preview and rendered iPhone/browser inspection are not available yet.
- Reprint is not yet durable: current preview has no persisted receipt record/history or append-only print event. The button currently opens the current reservation-derived preview; do not claim immutable receipt reprint until the separately gated schema/API is implemented.
- No SQL/migration, Supabase data change, payment, invoice, message, provider, Square Terminal, physical print, Mr. Chad access, merge or Production deployment occurred.

- Final visual-source correction: address text now inherits the approved dark-screen foreground instead of risking a dark fallback on navy; the trip detail labels the stored appointment as “Pickup time” rather than implying a live traffic ETA. Commit c3460e3404ae8b4f09dc1b31956b510af9a2b092. Live ETA remains explicitly unimplemented.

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


## 2026-11-30 — PR #92 exact audit and handoff correction

- Current PR #92 head at the time of this checkpoint: 4b3279cef0bfb2f08868e29abc23799af08236db (OPEN / DRAFT / UNMERGED).
- Follow-up source commit 78f9c77bf6934e79d098fef666aea140f230a2fd adds a completed-trip FULL ROUTE Google Maps action and visible Vehicle Details / Plate. Test corrections: a549bd81b3f2169b67398da29d46e7d40acbb7e4 aligns the business-area assertion with the implemented BUSINESS[businessArea] selection; 4b3279cef0bfb2f08868e29abc23799af08236db updates the toll label assertion to the actual “Tolls (included)” output.
- Previous CRM synthetic push validation #645 failed four of 72 receipt/Trip Detail assertions. Two assertions were stale source expectations (old toll label and a nonexistent businessArea comparison); two exposed missing FULL ROUTE and visible vehicle plate, which were added. The previous Next.js build and changed-scope TypeScript job passed; Square security passed. A new GitHub Actions run on the resulting exact head has NOT yet been observed; do not claim green CI.
- Read-only Supabase audit confirms the CRM project mimgwleghecseoymgdug is ACTIVE_HEALTHY and migration 20261130070549 (copiloto_v7_trip_detail_fields_20261130) is already present in the live migration ledger. The live crm_reservations table includes tip_amount, luggage_count, coordinates, stage, toll/payment and flight/arrival fields. The earlier statement that the 14-column migration was not applied is stale. ChatGPT did not apply this migration.
- Read-only security audit: crm_reservations and crm_messages have RLS enabled and owner-scoped authenticated policies; no anon grants or policies were found; crm_messages_anon_insert is absent; crm_messages_fill_owner() EXECUTE is false for anon/authenticated. The 29-Nov security closure remains intact.
- The live database does NOT contain crm_trip_receipts or its delivery-history table. The SQL proposal remains NOT EXECUTED. Receipt numbering, immutable snapshots, reprint and delivery history are not durable. No authenticated tip write/read round-trip was run.
- The per-card navigation + stage-action layout, live traffic ETA, 100 m GPS arrival, rendered browser/iPhone comparison, exact-head Preview/screenshots and physical printer test remain unverified. Email opens a prepared mail draft only. Vercel lookup for exact commit 4b3279cef0bfb2f08868e29abc23799af08236db returned no deployment; a READY Preview for an earlier commit is not exact-head evidence.
- PR #92 description was updated with current implementation, live DB evidence and remaining gaps. No live data writes, receipt migration, customer communications, payments, merge or Production deployment occurred.
- Next: obtain exact-head GitHub Actions CI; continue the receipt persistence API/schema design without bypassing the SQL approval gate; finish pickup/destination card controls; verify safe authenticated persistence in a synthetic environment; then obtain an exact-head Preview for rendered QA. Keep the PR Draft.


## 2026-11-30 — Miguel expanded mandatory closeout standard (Issue #87)

This is an ADDITION to the PR #92 six-step implementation plan and the exact-head CI-first blocker order. It is not a declaration that any newly listed integration is complete.

### 1) Square Terminal + receipt printer
- Required Sandbox E2E: server creates checkout/payment request using the owner-scoped reservation and server-calculated amount; Square Terminal receives it; terminal approves/completes; webhook/provider reconciliation confirms the authoritative payment; CRM persists paid state exactly once; business-specific B/W receipt is generated and its terminal/print path is verified.
- Terminal connection must serve both taking payment and printing the receipt. Browser window.print alone does not meet this requirement.
- Preserve redacted request/response IDs, idempotency, webhook/reconciliation, payment-ledger and print-result evidence. Miguel's physical test on his actual terminal/printer is a named exception only; Sandbox E2E remains required.

### 2) Payment methods — each separately verified
- Square payment link by text (actual customer send remains specifically approval-gated).
- Manual card entry through approved hosted/Web Payments SDK tokenization; never store raw PAN/CVV.
- Tap to Pay on a supported Miguel device.
- Square Terminal card payment.
- Zelle, Venmo and Cash App QR display/scan plus external payment recording/reconciliation; never mislabel external wallet payments as Square card payments.
- Per method: success, cancel/decline, retry/idempotency, timeout/ambiguous result, reconciliation and receipt evidence, from UI through server/provider. No real charges or customer messages in development.

### 3) GPS + navigation
- Arrival must be server-verified from a fresh, accurate device fix strictly under 100 m from the verified pickup pin, with owner-scoped write and idempotency. Test inside/exactly 100 m/outside, poor accuracy, stale/future/invalid fix, wrong stage, duplicate and cross-owner attempts.
- Test Google Maps and Waze independently from pickup and destination cards with correct encoded address/coordinates. Never invent a traffic ETA.

### 4) Button-by-button evidence inventory
- Trip Detail: Call; Google Maps and Waze from pickup; pickup stage action; Google Maps and Waze from destination; destination stage action; quick “I've arrived” message (approval-gated outbox); Edit; Delete with explicit confirmation; Add Photo; Add Note.
- Receipt: create/open, Print, Email, Done/close, and durable history/reprint actions when implemented.
- Every control needs interaction evidence plus resulting state/navigation/API response, including cancel/error/disabled paths. No decorative/no-op buttons.

### Preliminary code inspection (not completion evidence)
- PR #88's inspected code has server-side Square CreatePayment for CASH and card Web Payments SDK source tokens, server-calculated amount and idempotency. Inspected source does not establish Terminal API, Tap to Pay, text payment link, or Zelle/Venmo/Cash App QR/reconciliation. Prior handoff says Sandbox OAuth/provider E2E has not been run and nine Square migrations remain unapplied. Those remain OPEN.
- PR #92 has GPS arrival route/client logic with a 100 m radius, 50 m accuracy maximum and 60-second freshness limit. This does not prove the requested boundary tests, live authenticated E2E, or all per-card navigation/stage controls.
- Receipt Print currently calls browser window.print; Email opens mailto draft. Neither is terminal-linked printing nor verified email delivery. crm_trip_receipts remains absent from the live DB.

### Mandatory closeout report — four evidence lines
1. Terminal/printer: Sandbox E2E evidence; Miguel physical terminal/printer test explicitly named as exception.
2. Payments: separate result/evidence for every payment method above.
3. GPS/navigation: boundary tests and separate Maps/Waze pickup/destination evidence.
4. Buttons: individual test evidence for every Trip Detail and Receipt control.
Anything without proof is NOT VERIFIED or BLOCKED, never marked complete by assertion. Keep PRs Draft and preserve no-merge/no-Production/no-real-customer-payment/no-unapproved-message gates.


## 2026-11-30 — Miguel final precision: exhaustive 100% page-function inventory

This clarification supersedes any interpretation of the earlier “button-by-button” checklist as a limited sample. The closeout scope is **every function exposed anywhere on both Trip Detail and Receipt**, not merely the controls already named in prior checklists. Discover the actual rendered UI and enumerate every action, control, link, menu item, state transition, and receipt operation. The examples below are minimum known scope, not a closed list.

### Required inventory row for EACH function
1. Page and exact section/control label (include any additional discovered control).
2. Expected behavior and relevant preconditions.
3. Exact test identifier or reproducible manual exercise steps that invoked that function.
4. Observed outcome (including resulting state, navigation, API/provider response, or persisted record as appropriate).
5. Evidence pointer (CI run/job/test output, redacted request/response IDs, screenshot/recording, or other reproducible artifact).
6. Negative/cancel/error/disabled-path result where applicable.
7. Final classification: VERIFIED, FAILED, NOT VERIFIED, or BLOCKED; for the latter three, state cause and exact next action.

### Classification and completion rule
- VERIFIED: the individual function was exercised and its expected behavior passed, with evidence directly tied to that function.
- FAILED: it was exercised and produced an incorrect result.
- NOT VERIFIED: adequate exercise/evidence is absent.
- BLOCKED: a named dependency, permission, external action, or environment prevents the test; state the exact blocker and next action.
- A function without its own proof must appear only in Exceptions, never in the completed inventory.
- Source-code presence, a rendered/decorative control, generic page-level testing, a green unrelated workflow, or an unexercised screenshot is not functional proof.
- **100% closeout means every discovered function on both pages is VERIFIED.** Any FAILED, NOT VERIFIED, or BLOCKED item prevents a full-closeout claim. External Miguel-only physical terminal/printer test may be called out as an explicit exception, but it does not waive the required Sandbox E2E.

### Minimum known coverage (expand after rendered UI discovery)
- Trip Detail: Call; pickup Google Maps; pickup Waze; pickup-stage action; destination Google Maps; destination Waze; destination-stage action; quick “I've arrived” message; Edit; Delete and confirmation/cancel; Add Photo; Add Note; plus every other visible action/control discovered.
- Receipt: create/open; Print; Email; Done/close; history/reopen/reprint when implemented; plus every other visible action/control discovered.
- For every control, test the success path and relevant cancel/error/disabled paths, and record the actual resulting state/navigation/API response.

### Final report format
The final report must be an exhaustive table/list with one row per function, not a high-level summary. Keep the four roll-up lines (terminal/printer, payments by method, GPS/navigation, buttons) only as an index to the detailed inventory; they cannot replace it. Every exception must state cause, evidence of the blocker, owner/dependency, and next exact action. No function may be described as complete until its own evidence is recorded.


## 2026-11-30 — durable receipt API, immutable history and test checkpoint

- Work continued on PR #92 branch `feat/copiloto-v7-independent-trip-receipts`; PR #92 remains OPEN / DRAFT / UNMERGED. Exact code head verified: `be6400e72d27c75c9a1d80088bab37069fa87860`.
- Added `lib/crm/trip-receipt-snapshot.ts`: server-generated snapshot from the authenticated owner's reservation row, with fare/tolls/wait/tip total, business identity, vehicle settings, test-only protection and SHA-256 content digest. Content identity excludes generated receipt ID/version/issued timestamp so an unchanged reservation reuses its existing saved receipt rather than creating duplicate versions.
- Added `app/api/crm/receipts/route.ts`: authenticated GET history/detail and POST create/reuse plus `print_requested` event. Session claims provide the owner; POST reads the reservation through the session client with `id + user_id` filters before privileged server-only write. The request body cannot supply owner or snapshot. Server writer uses only `CRM_SUPABASE_SERVICE_ROLE_KEY` and the CRM-project URL allowlist; no finance Supabase key.
- Updated `components/copiloto/crm/trip-receipt-print.tsx`: create/open uses the API, saved history is listed per reservation, selecting a prior version reopens that exact immutable snapshot, Print logs a browser-dialog request before `window.print()`, and the screen explicitly states that a physical print is not confirmed. Email remains a prepared mailto draft only.
- Updated the review-only SQL proposal `supabase/proposals/20261130_independent_trip_receipts.sql` with the composite `crm_reservations(id,user_id)` unique index required by the receipt owner/reservation FK. Receipt and print-event tables use owner-scoped SELECT RLS, no authenticated writes, service-role INSERT only, and append-only mutation triggers. The proposal remains NOT EXECUTED in the live CRM.
- Added API source-contract tests and a disposable PostgreSQL 17 integration job. CRM synthetic validation run **#680** on exact head: SUCCESS; all four jobs succeeded (synthetic tests, Trip Detail PostgreSQL, receipt ownership/immutability PostgreSQL, Next.js changed-scope TypeScript + source build). Square payment/OAuth security run **#606** on the same exact head: SUCCESS.
- PostgreSQL receipt test evidence: owner A reads only owner A's receipt and print event; owner B reads neither; service-role cross-owner reservation association is rejected by the composite FK; duplicate owner/reservation/version is rejected; UPDATE/DELETE mutation triggers reject changes. This is a disposable PostgreSQL/RLS test, not a live Supabase write.
- **Not yet verified:** authenticated API POST→GET against a real isolated Supabase Auth/PostgREST harness; no synthetic auth users were created in the live CRM. Static route-contract tests do not substitute for API E2E. The Vercel Preview deployment for exact head was requested on the isolated `copiloto-v7-review` project but Vercel rejected deployment creation with HTTP 402 `api-deployments-free-per-day` (retry after 24 hours). No exact-head Preview URL or screenshots exist yet.
- **Buttons and print:** source-level assertions and wiring are present, but no individual browser click/navigation/state tests were performed because there is no exact-head Preview. The B/W 80 mm print CSS is source/test verified only; browser print-dialog output and physical printer/terminal output remain NOT VERIFIED. Miguel's physical device test remains the named external gate.
- **Migration exception:** do not execute the receipt migration in production until Miguel confirms a verified backup/restore path and explicitly approves the migration window. No live DDL or production data write was made.
- No merge, Production deployment, real customer communication, payment, Square action, or message dispatch occurred.

### ÚLTIMO PASO — 2026-11-30
1. After Vercel's 24-hour deployment quota reset, create an exact-head Preview on `copiloto-v7-review`, then capture rendered desktop/mobile screenshots and compare against the approved Trip Detail/receipt design.
2. Use a dedicated isolated authenticated Supabase test project/harness (two synthetic owners) to exercise actual API POST→GET, receipt history, reprint event and cross-owner denial. Do not use live CRM customers or create test users in the live CRM.
3. With Preview available, test every discovered Trip Detail and Receipt control individually, recording success/cancel/error and resulting state/navigation/API evidence. Mark each control NOT VERIFIED until its own artifact exists.
4. Miguel performs the named physical B/W printer/terminal check only after Preview and the safe print-dialog review.
5. Receipt migration remains the explicit backup-confirmation exception. Do not apply, merge or deploy Production.


## 2026-11-30 — Receipt API hardening and exact-head closeout update

- PR #92 remains OPEN / DRAFT / UNMERGED on base feat/copiloto-v7-reservation-scanner-audit. Exact HEAD: 7d8005619565110ed09141a65571479289add2da.
- Receipt API request parsing was corrected to use an explicit unknown-to-object validation path, eliminating the TypeScript never inference.
- Updated receipt tests now cover the persisted create/view flow, history loading, immutable saved-snapshot selection, print-request audit, mailto draft semantics, TEST_ONLY handling and the current 80 mm black-on-white print surface.
- The API security test now rejects only the legacy finance environment variable process.env.SUPABASE_SERVICE_ROLE_KEY while allowing the dedicated CRM-only CRM_SUPABASE_SERVICE_ROLE_KEY.
- Receipt creation now uses a stable content fingerprint excluding generated receiptId, receiptVersion and issuedAt. Unchanged trips reuse the latest saved immutable snapshot; changed business content creates a new version. Full and content SHA-256 hashes serialize nested object keys deterministically.
- Corrected the disposable PostgreSQL cross-owner FK test to use a quoted PL/pgSQL body after the dollar-quote delimiter was reduced by the file-write path.
- Exact-head GitHub Actions evidence: CRM synthetic validation run #687 SUCCESS, all four jobs SUCCESS (synthetic endpoint tests; Trip Detail PostgreSQL 17 integration; receipt ownership/immutability PostgreSQL 17 integration; TypeScript + Next.js source build). Square security run #613 SUCCESS.
- Current Vercel statuses for claris and copiloto-v7-review report build-rate-limit. No exact-head Preview or screenshots are verified.
- No live CRM DDL or data writes, no customer data, no customer messages, no payment actions, no merge and no Production deploy.

### ÚLTIMO PASO — 2026-11-30
HEAD 7d8005619565110ed09141a65571479289add2da; PR #92 remains Draft and unmerged.
Next: after Vercel build quota reset, create an exact-head Preview and capture screenshots; perform authenticated API POST→GET and two-owner isolation only in a dedicated synthetic Supabase Auth harness; test each Trip Detail/Receipt control individually. Keep the receipt migration review-only until Miguel confirms backup/restore and separately approves the exact migration.


## 2026-11-30 — Miguel's expanded approval + latest verification (17:23 EST)

- Miguel explicitly approved continuing the full Trip Detail/Receipt work, including individual button verification, permanent receipt storage/history/reprint and authenticated testing. This approval does **not** confirm the CRM database backup and does **not** answer D-2 automatic phone dispatch; both remain separate open items for Amani to clarify with Miguel.
- New standing rule from Miguel: every assigned workstream is to be completed the same day, with evidence/preview visible to Miguel that same day; publication may wait for the deployment window, but finished work must not be deferred.
- Exact PR #92 branch head at this checkpoint: `edaea9ed51b332f384d6708fbc78def4df39ec28`. PR remains OPEN / DRAFT / UNMERGED.
- CRM synthetic validation run **#694 SUCCESS** on that exact HEAD. All four jobs passed: synthetic endpoint/control assertions; disposable PostgreSQL 17 receipt ownership + append-only test; disposable PostgreSQL 17 Trip Detail migration/write-read test; changed-scope TypeScript + Next.js build. Square security run **#620 SUCCESS**.
- Source-level button inventory is recorded in `docs/copiloto-v7-master/trip-detail-receipt-control-inventory-2026-11-30.md`. It inventories reservation selection/search/create/back, passenger call, trip-stage actions, pickup/destination Maps/Waze, Full Route, arrival-message preparation, flight actions, note, fare/charge, photos, status/edit/delete, form fields/save/cancel, receipt create/history/reopen/print/email/done. Static wiring tests passing are not button-click evidence; every control remains NOT VERIFIED until individually exercised in a rendered Preview.
- Authenticated API POST→GET and true two-owner Auth/PostgREST tests still require a dedicated isolated Supabase Auth test branch. The CRM project has no existing test branch. Supabase quoted branch compute cost for this organization is **US$0.01344/hour**; branch creation was not performed pending explicit approval of that recurring charge. This cost gate does not authorize or imply any production migration.
- Exact-head Vercel Preview attempt for `copiloto-v7-review` remains blocked by HTTP 402 `api-deployments-free-per-day`, retryAfter 86400 seconds. No exact-head URL/screenshots exist. Do not change Vercel plan/billing/security automatically.
- **Production migration exception:** receipt migration proposal remains NOT EXECUTED pending Miguel's explicit verified backup/restore confirmation and migration approval.
- **Physical B/W printing:** 80 mm black-on-white CSS and source assertion are present; no rendered print-dialog evidence or physical terminal/printer evidence. Miguel's physical check remains an external test after Preview.
- No merge, Production deploy, live receipt DDL, live synthetic users/records, customer communications, Square actions or real payments occurred.

### ÚLTIMO PASO — 2026-11-30
1. Obtain explicit approval for Supabase isolated Auth test branch compute cost of US$0.01344/hour; create the branch, use two synthetic owners, execute actual authenticated API POST→GET/history/print-request and cross-owner denial, then delete the branch to stop compute charges.
2. Retry exact-head Preview only after Vercel's 24-hour free-deployment quota resets; if blocked, keep the precise quota evidence and do not alter plan/billing.
3. Once Preview exists, capture desktop/mobile screenshots and test each control in the inventory individually, including cancel/error and resulting state/navigation evidence.
4. Review browser print dialog and produce rendered B/W preview evidence; Miguel performs physical B/W printer/terminal check.
5. Keep PR #92 Draft/unmerged; no production receipt migration until backup confirmation. D-2 remains open and only blocks actual phone dispatch.


## 2026-11-30 — button source-inventory checkpoint

- Added `docs/copiloto-v7-master/trip-detail-receipt-control-inventory-2026-11-30.md`, enumerating source-discovered Trip Detail, reservation-form, photo, navigation, and Receipt controls. It explicitly distinguishes handler presence from interaction proof and leaves every control NOT VERIFIED pending Preview clicks.
- Added source-level control wiring assertions in `tests/trip-receipt-security.test.mjs` for reservation open/create, Call, stage/car mode, Full Route, Google Maps/Waze, arrival queue, flight actions, notes, fare/charge, photos, status, edit/delete, GPS/place-fill, form save/cancel, receipt create/history/print/email/close/done.
- CRM run **#694** passed all four jobs on source head `edaea9ed51b332f384d6708fbc78def4df39ec28`, including the new source-inventory assertions, both disposable PostgreSQL integrations, changed-scope TypeScript and Next.js build. Square security **#620** also passed on that head.
- A final identifier-width hardening change uses 12 UUID hex characters in deterministic receipt numbers. Exact-head CRM run **#695** on `322f9b7b7020e9a68aa5089f25cda5196c88b487` is still running; synthetic tests, TypeScript and Trip Detail PostgreSQL have passed, while receipt PostgreSQL and Next.js build are still in progress at this note.
- Source inventory is not button E2E: no Preview URL/captures due Vercel's HTTP 402 daily deployment quota, so no real click/navigation/state tests have been run. The 80 mm B/W stylesheet is source/test verified only; no print dialog or physical paper output.
- **ÚLTIMO PASO:** wait for exact-head run #695. After Vercel quota reset, create Preview on `copiloto-v7-review`, capture desktop/mobile, run isolated authenticated API POST→GET with two owners, then exercise every listed control individually. Miguel performs the physical B/W printer check. Production receipt migration stays blocked on verified backup/restore confirmation; no merge or Production deploy.


## 2026-11-30 — final exact-code verification for receipt block

- Final code head tested: `322f9b7b7020e9a68aa5089f25cda5196c88b487` (deterministic receipt number uses a 12-character UUID prefix). CRM synthetic validation **#695 SUCCESS**; all four jobs passed: synthetic/source-control tests, Trip Detail disposable PostgreSQL, receipt RLS/owner-isolation/immutability PostgreSQL, changed-scope TypeScript and Next.js build. Square payment/OAuth security **#621 SUCCESS** on the same code head.
- The new source-discovered Trip Detail/Receipt control inventory and static handler-wiring assertions passed in run #694; the same assertions also passed in #695. This is not click-level evidence.
- Documentation-only commits after the tested code head brought the branch to `c9713037c4ccbcd880aa745b101a22bd6f3f32cb`; application code is unchanged after tested code head `322f9b7...`.
- **Still blocked:** no exact-head Vercel Preview or screenshots because Vercel rejected deployment creation with HTTP 402 daily quota (retry after 24 hours); no authenticated API POST→GET through isolated Supabase Auth/PostgREST; no individual browser click/navigation tests; no browser print-dialog capture or physical B/W printer output.
- **Production migration exception remains:** receipt SQL proposal NOT EXECUTED. Await Miguel's verified backup/restore confirmation and separate approval. No live DDL/data write, merge, Production deploy, payment or customer communication.
- **ÚLTIMO PASO:** after Vercel quota reset, create exact-head Preview on `copiloto-v7-review`; capture desktop/mobile; run isolated two-owner Auth API POST→GET and denial tests; click every inventory row and record state/navigation/API evidence; then Miguel performs physical B/W terminal/printer test. Keep PR #92 Draft/unmerged; do not execute the production migration before the backup gate.


## 2026-11-30 18:09 EST — saved receipt resend by SMS outbox

- Implemented Miguel's narrowly scoped instruction in PR #92 branch `feat/copiloto-v7-independent-trip-receipts`.
- `components/copiloto/crm/trip-receipt-print.tsx`: added one **RESEND SAVED RECEIPT BY TEXT** action in the existing saved-receipt management overlay. The SMS body is composed only from the currently selected immutable `receipt.snapshot` (receipt number/version, passenger, trip, itemized charges, total and payment state); it does not recalculate from the live reservation.
- The action uses the existing `ctx.queueOutgoing()` path with the current reservation/client IDs, `SMS`, `sms_transport`, transport lane, and the passenger phone stored in the saved snapshot. No new send endpoint, provider, direct dispatch or alternate queue was added.
- `components/copiloto/crm/reservas.tsx`: only the existing `TripReceiptPrint` call site was given `ctx={ctx}` so the receipt component can access the existing outbox. No other Trip Detail logic was changed.
- Added guardrails: signed-in CRM session required; test-only receipts cannot be queued; saved passenger phone must be valid; messages over the existing 1,600-character outbox limit are rejected before queueing. The button is unavailable when the saved snapshot has no passenger phone.
- Added a status indicator tied to the queued CRM message: `IN OUTBOX — NOT SENT YET`, `SEND FAILED`, `SENDING`, or actual sent/delivery states only when the outbox message reports them. The existing CRM `/api/crm/send` route only authenticates/validates and confirms queue acceptance; it does not contact a carrier. No real SMS was sent.
- Existing CREATE/VIEW, SAVED RECEIPTS, PRINT SAVED RECEIPT, history, immutable reprint and OPEN EMAIL DRAFT were not modified. Email remains mailto. No migration, production write, merge or deployment.
- Focused source-contract test added to `tests/trip-receipt-security.test.mjs`, checking snapshot-only text content, existing queue use, status feedback, test-only/phone guards, and preservation of the email draft path.
- Exact branch HEAD: `d929295de545aba82a2e9533a6726f2cef85e8b9`.
- Exact-head CI: CRM synthetic validation **#705 SUCCESS**, all four jobs passed (synthetic tests, receipt PostgreSQL ownership/immutability, Trip Detail PostgreSQL integration, changed-scope TypeScript + Next.js build). Square payment/OAuth security **#631 SUCCESS** on the same SHA.
- **ÚLTIMO PASO:** retain PR #92 OPEN / DRAFT / UNMERGED. The new action queues an SMS receipt snapshot but does not deliver it; phone/provider dispatch remains a separate integration and must not be represented as sent. No production migration until Miguel confirms verified backup/restore and separately approves execution.

## 2026-11-30 18:42 EST — completed-job return path and payment correction requirement

- Miguel requires a clear route from today's processed/completed jobs to the exact passenger trip record, where receipt reprint/resend and payment-method correction are available.
- Source audit of PR #92 branch HEAD `e5676c265f2f47881bee06f796726c878a5c6efd`: `ReservasTab` has a mixed `PAST & COMPLETED` list with passenger/address search and direct row navigation through `ctx.openReservation`. It includes today's completed records, but there is no dedicated TODAY'S COMPLETED JOBS / processed-today grouping. Therefore navigation is PARTIAL, not fully accepted.
- The completed Trip Detail already shows receipt management persistently, so the prior post-text → paid trip → reprint path remains source-verified. Browser click E2E is still NOT VERIFIED.
- Payment method is displayed for paid records but cannot be corrected from Trip Detail. The model stores `paymentMethod`, `payVia`, `paidAt` and `payRef`; no dedicated correction UI or append-only audit record exists. This requirement is MISSING.
- Design requirement before implementation: correction must capture old/new method, actor, timestamp and reason in append-only audit history; it must correct the CRM record only and must not silently reverse, refund, or modify Square/provider transactions. Preserve immutable receipt snapshots and create a corrected receipt version/record when appropriate.
- No code change to payment records or live data was made in this audit.
- **ÚLTIMO PASO:** implement dedicated today's processed/completed jobs list with passenger search and exact-trip opening; implement guarded paid-trip payment-method correction with audit trail and receipt-version handling; add synthetic regression tests. Then run exact-head CI and Preview/browser click verification when Vercel quota permits. Keep PR #92 OPEN / DRAFT / UNMERGED; retain all existing migration, production and payment authorization gates.
