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


## Mandatory chat/session handoff rule — 2026-11-29

Miguel explicitly requires that every Copiloto V7 work session leave a durable continuity handoff before the chat/session ends, so a new chat can resume without redoing work or losing context.

### Required handoff contents
- Repository, active branch, PR/Issue and exact verified HEAD commit.
- Files inspected/changed and concise description of each change.
- Commands/checks/workflows actually run, exact run IDs and commits tested, results and failures.
- What is implemented vs merely proposed, code-inspected, or awaiting runtime/provider verification.
- Decisions/approvals, unresolved questions, blockers, and all safety/authorization gates.
- Exact next action, files/functions to continue from, and work explicitly not to repeat.
- Links to relevant GitHub records and this report.

### Session close procedure
1. Stop before any unapproved merge, deployment, migration, secret/config change, live payment, customer communication or external account/number change.
2. Re-fetch the actual branch/PR head and relevant CI status; never assume the last remembered SHA is current.
3. Append a dated entry to this continuity report and update Copilot → How This Works with the same verified state.
4. Add a concise handoff comment to master Issue #87 and the active implementation PR when relevant.
5. Re-fetch the written files/comments to verify the handoff was actually saved. Report exact resulting commit(s) and links.
6. If any write or verification fails, state that explicitly; never claim the handoff was saved.

### Current session handoff — 2026-11-29
- User reiterated the mandatory continuity requirement. This rule is now being recorded in this report and How This Works.
- Repository: `transittaxmc-create/claris`.
- PR #89 is OPEN / DRAFT / UNMERGED. Actual head observed: `0710e0dc93763eabeae30e98e0ef0aa912e0637b`. Do not reset it to the older checkpoint `3dfa723b7d1e2ce3fdc95dc9906f86982646f429`.
- PR #88 remains the separate Square foundation; its CI evidence is not provider Sandbox E2E and its code is not yet verified wired into PR #89 checkout.
- Latest Actions run observed for current PR head: #46315744310 and #46315657190; both report completed SUCCESS for synthetic push endpoint tests and Next.js source build. These runs verify those workflow jobs at the corresponding run heads only; inspect run metadata/head SHA before attributing them to any later commit.
- Additional repository inspection identified existing CRM photo storage code in `lib/crm/crm-photos.ts`: localStorage is the device cache; private Supabase Storage upload is attempted when a CRM session exists; upload errors return null and can leave a photo device-only. How This Works already warns that another device may not see it. This is not the requested scanner evidence attachment workflow and must not be represented as durable scanner provenance.
- CRM message save logic is in `components/copiloto/crm-screen.tsx`; it queues message IDs as dirty for cloud sync. The current scanner UI and reservation form still require a native CRM message/provenance workflow and explicit human confirmation before durable reservation creation.
- This session has not modified application logic, database schema, secrets, providers, payment flows or production. No migration, merge, deployment, live payment, customer message or external account change was performed.
- A documentation-only branch was created from the observed PR #89 head: `docs/copiloto-v7-session-continuity-2026-11-29`. Documentation commits must remain separate from product implementation until reviewed; no PR or merge has been created.

### Exact next steps for the next chat
1. Read this report, Issue #87, latest PR #89/PR #88 discussions and How This Works before editing.
2. Re-fetch current PR #89 head and Actions runs; branch may have moved after this handoff.
3. Inspect scanner message model, client-side save/cloud sync, CRM photo upload behavior and reservation cloud mapping together. Define source provenance and duplicate/complementary screenshot grouping before changing persistence.
4. Present the proposed SQL/migration and RLS/owner isolation design to Miguel for approval before executing any DDL.
5. Build the CRM-native scanner review message with private source evidence, review/edit fields, possible client match, and explicit human confirmation before create/update reservation.
6. Review PR #88 Square foundation against PR #89 and implement Sandbox-only checkout integration without production secrets or live charges; then finish manual payment/on-account states, reconciliation and truthful receipt statuses.
7. Run exact-head CI, synthetic E2E and rendered iPhone/desktop visual/accessibility/EN-ES audit. Record evidence and failures.
8. Update this report, How This Works, Issue #87 and the active PR at the end of each meaningful stage and before ending the chat.

**Handoff status:** continuity rule documented in this branch; awaiting write verification and issue/PR handoff comments. No product task is declared complete by this documentation update.
