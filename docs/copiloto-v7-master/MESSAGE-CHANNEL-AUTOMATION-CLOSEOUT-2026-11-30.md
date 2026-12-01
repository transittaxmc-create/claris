# Copiloto V7 — Automatic Message Channel Closeout
Date: 2026-11-30
Priority: **P0 — highest priority**
Tracking: GitHub Issue #87; SMS intake PR #90
Working branch created from the exact PR #90 head: `feat/copiloto-v7-automatic-message-channel`
Base commit: `885a6afd7a0c0cde825ae092a7fd00022f0094f1`

## Miguel's required outcomes

The channel must operate automatically without Amani manually reading or dispatching from Miguel's phone:
1. SMS/RCS inbound to the business number appears in the CRM inbox automatically.
2. Miguel approves in CRM; the approved SMS leaves automatically through the owner-selected D-2 route and reports truthful provider state.
3. WhatsApp Business/ZapClaw Coexistence inbound appears automatically in the same CRM conversation.
4. WhatsApp outbound approved in CRM is sent through ZapClaw and status callbacks reconcile it.
5. C-2 remains open: full message body visible in the conversation thread and attachments open with one tap.

SMS/Amani and WhatsApp/ZapClaw remain separate provider lanes. Do not introduce Twilio. Do not restore the old ordinary-session dispatch callback. No customer communication, no production changes and no real test send without the required owner-approved test recipient/message.

## D-2 owner decision (2026-11-30)

Miguel explicitly confirmed: **use the existing Samsung S26 Ultra → Muse/Amani phone route for automatic SMS outbound; do not substitute Twilio.** This selects the route only. It does not authorize a real send, secret changes, production configuration, schema changes, merge or deployment. The repository audit identifies the phone as paired with SMS permission and background execution, with Amani dispatching from that device, but the callable interface/worker contract lives outside this repository and is not available through the connected tools in this session. The code must integrate with that existing mechanism rather than inventing a parallel one.

## Exact evidence checkpoint

### PR #90 — incoming SMS endpoint
- PR: https://github.com/transittaxmc-create/claris/pull/90
- Current PR head: `885a6afd7a0c0cde825ae092a7fd00022f0094f1`
- State: OPEN / DRAFT / UNMERGED.
- Exact-head GitHub Actions run #46349660163: all three jobs SUCCESS:
  - Synthetic push endpoint tests — SUCCESS.
  - Synthetic incoming SMS validation — SUCCESS.
  - Next.js source build with synthetic/no Production credentials, including scoped TypeScript — SUCCESS.
- Exact-head Vercel checks are BLOCKED by the account's `build-rate-limit` / daily deployment quota. No current Preview is available for HTTP or phone E2E.
- PR #90 implements `POST /api/crm/incoming`, SMS-only validation, constant-time comparison of `x-webhook-secret`, 16 KiB request cap, strict JSON shape and a server-only Supabase insert helper.
- It inserts a pending SMS row into `crm_messages`, omitting owner identity so the reviewed fixed-owner DB trigger supplies Transport ownership.
- It does **not** implement a phone listener, polling/worker, Muse/Amani relay, RCS intake, provider event ID, deduplication, replay protection or rate limiting. The original six payload tests have been supplemented on stacked Draft PR #96 with a dependency-injected HTTP handler and synthetic tests for missing/short/wrong secret, JSON content type, oversized body, malformed JSON, invalid payload, persistence false/throw and successful normalized insert. On exact PR #96 HEAD c76325fabb2b3250488ba209ababd0a596298674, workflow run #46545960943: Synthetic incoming SMS validation SUCCESS (14/14 tests), Synthetic push endpoint tests SUCCESS, scoped TypeScript SUCCESS, and Next.js source build SUCCESS. This is HTTP-boundary test coverage only; it does not exercise the real Supabase insert/owner trigger or phone-to-inbox route.
- The insert helper uses CRM `service_role`, which bypasses RLS. It is server-only and narrow in application code, but a database-enforced least-privilege insert operation is still the preferred hardening path.

### Vercel configuration metadata — values not decrypted
Project `claris` (`prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW`):
- `CRM_SUPABASE_SERVICE_ROLE_KEY`: present for Preview only.
- `CRM_WEBHOOK_SECRET`: present for Production only; Vercel flags it with `readable-secret`. It is not configured for Preview.
- No variable whose name contains ZapClaw, WhatsApp, RCS, SMS, Muse or Amani was found in this project's environment-variable metadata.
- No secret value was retrieved, changed, created or printed.
- The current PR #90 Preview cannot complete its webhook authentication because `CRM_WEBHOOK_SECRET` is absent from Preview. Production lacks the CRM-specific privileged insert credential required by the route, so the route must fail closed there.

### Live CRM channel state — read-only
Supabase project: `mimgwleghecseoymgdug`.
Read only `public.agent_channel_states` (no customer messages or customer rows):
- `sms`: provider `Amani`, `connection_state=not_connected`, `delivery_state=unknown`, no last event or confirmation.
- `whatsapp`: provider `ZapClaw`, `connection_state=not_connected`, `delivery_state=unknown`, no last event or confirmation.
Both rows were last updated 2026-11-27 22:40:18 UTC.
The live `crm_messages` table has RLS enabled and currently has columns for channel, body, approval, send_state, send_error, send_via and dispatched_at. It has no provider message ID / inbound provider event ID field. Its channel check currently permits only `SMS`, `WhatsApp`, and `Other`; RCS is not represented as a distinct channel.
No message row content was queried or changed.

## Four required channel reports — current classification

| Channel | Current state | Evidence / exact blocker |
|---|---|---|
| SMS/RCS inbound | **NOT VERIFIED / BLOCKED** | PR #90 validation CI passes, but no live phone relay or RCS adapter is connected. The webhook is only an HTTP endpoint; it does not read the Samsung phone. `agent_channel_states.sms` is `not_connected/unknown`. Preview lacks `CRM_WEBHOOK_SECRET`; Vercel Preview deployment is quota-blocked. No real test message has been received into CRM. RCS is not accepted by PR #90 and is not a distinct DB channel. |
| SMS outbound | **FAILED AS AN AUTOMATIC FLOW / BLOCKED — D-2 APPROVED** | Miguel approved D-2 on 2026-11-30: Samsung S26 Ultra → existing Muse/Amani phone route; no Twilio. `POST /api/crm/send` only validates and queues. `POST /api/crm/send/dispatch` deliberately returns 501 `phone_dispatch_not_connected`. The repository contains no bridge client/worker or documented callable interface to the paired-phone runtime, so approval still does not trigger a real send. `agent_channel_states.sms` is `not_connected/unknown`. The selected route is decided; implementation and phone-to-CRM E2E remain blocked on access to the existing Muse/Amani runtime contract. |
| WhatsApp inbound | **NOT VERIFIED / BLOCKED** | No ZapClaw webhook route, webhook configuration, or provider credential is present in the repository/Vercel project metadata. `agent_channel_states.whatsapp` is `not_connected/unknown`. No test inbound message appears in CRM. |
| WhatsApp outbound | **NOT VERIFIED / BLOCKED** | No ZapClaw send adapter or delivery-status reconciliation exists in the repository; no API key/number configuration is present in Vercel metadata. No test send or authoritative status callback has been observed. |
| C-2 — full thread + one-tap attachments | **OPEN / NOT VERIFIED** | Retained as a required work item. This checkpoint does not claim a full-body/attachment interaction test. |

## ZapClaw — provider feasibility verified from official docs (not account connectivity)

Official documentation inspected:
- https://zapclaw.app/docs.html (API/webhook documentation; page identifies last update 2026-11-12)
- https://zapclaw.app/openapi.yaml
- https://github.com/zapclaw/whatsapp-api-examples

The existing Coexistence model is technically viable:
- Inbound `message.received` events include `data.from`, `data.message_id`, message content and `account.phone_number_id`.
- Webhook authentication is `X-ZapClaw-Signature`: HMAC-SHA256 over the exact raw request body, prefixed `sha256=`; compare in constant time before parsing/trusting the payload.
- ZapClaw retries webhook delivery up to three times (immediate, 30 seconds, 120 seconds) when no 2xx is returned; after 20 consecutive failed deliveries it pauses calls but retains pending deliveries for recovery/replay.
- Business-app outbound echoes are the opt-in `message.echo` event. Miguel must have **Messages sent from the WhatsApp Business app** enabled under Webhook → Events to receive.
- Outbound status callbacks arrive as `message.status` with `sent`, `delivered`, `read`, `played` or `failed`; failed events may include Meta errors. Unknown future status values must still be acknowledged with 2xx.
- Send endpoint: `POST https://api.zapclaw.app/api/v1/send/text`, authenticated with `X-API-Key`, with `from`, `to`, `text`. Use a stable `Idempotency-Key` per CRM message. HTTP 201 returns ZapClaw message ID, Meta `wamid`, and `sent`; HTTP 202 may mean `indeterminate` and must never be displayed as delivered or blindly retried with a new key.
- ZapClaw provides delivery logs and redelivery APIs; use these for recovery and reconciliation.

Therefore ZapClaw has a documented, supported technical path; it is not necessary to replace it with an alternative provider based on current public documentation. **However, this does not prove Miguel's account webhook is configured or the existing number is actually connected/healthy.** No ZapClaw dashboard session/API credentials were available in the connected tools, and no external settings were changed.

## Implementation plan — to the door

### A. SMS/RCS inbound
1. Keep PR #90 SMS-only and separate from WhatsApp. HTTP route-level tests implemented on stacked Draft PR #96 for missing/short/wrong secret, invalid content type, oversized body, malformed JSON, invalid payload, persistence false/throw and successful normalized insert. Await exact-head source-build completion; UTF-8 streaming edge cases and real Supabase insert/owner-trigger E2E remain open.
2. Recover and verify the actual Samsung S26 Ultra → Muse/Amani listener/forwarder contract. Do not assume the PR #90 HTTP endpoint itself captures phone messages.
3. Add a dedicated authenticated bridge contract with HMAC, timestamp/nonce or event sequence, replay protection, stable source event ID, idempotent insert and rate limits. Do not restore the historical ordinary-session dispatch callback.
4. Add explicit RCS handling only after confirming the phone/bridge can capture RCS. Current schema/validator do not support it.
5. Use an isolated synthetic test path for HTTP/DB ownership tests. Then run an owner-controlled real inbound test from Miguel's own test phone to the business number; capture provider/phone event ID, endpoint request ID, inserted CRM message ID and inbox appearance. Never use Mr. Shah.

### B. SMS outbound — C-1
1. D-2 is approved (2026-11-30): use the existing Samsung S26 Ultra → Muse/Amani route; no Twilio. Recover the real paired-phone listener/dispatch contract from the Muse/Amani runtime before writing an adapter; do not invent a second phone integration.
2. Implement the selected sender as an automatic, authenticated server-side adapter/worker that hands approved jobs to the existing paired-phone runtime, not a manual phone action. Approval in CRM must atomically claim one message, dispatch once, and persist truthful `queued/sending/sent/failed` states plus provider reference and error. Only show `delivered` when a provider/device delivery receipt confirms it.
3. Add stable idempotency, retry/timeout/ambiguous-result handling, authenticated provider callback, replay protection and a reconciliation/recovery process.
4. Add tests for approve→dispatch, duplicate approval, duplicate worker pickup, retry, provider timeout, negative acknowledgement, delivery receipt, cross-owner access and no-send before approval.
5. Perform the first real SMS only to Miguel's own test number after presenting exact destination and exact message for his explicit approval.

### C. WhatsApp/ZapClaw
1. Implement a separate `/api/crm/whatsapp/incoming` webhook. Verify HMAC over raw body before JSON parsing; validate the expected account Phone Number ID; accept only supported event types; preserve original provider IDs; deduplicate inbound `message_id` and delivery IDs while honoring ZapClaw's `X-ZapClaw-Redelivery` semantics.
2. Configure ZapClaw dashboard webhook to the Preview endpoint, subscribe to `message.received`, `message.status`, and opt-in `message.echo`. This external configuration requires access to Miguel's ZapClaw dashboard and approval; none was changed in this checkpoint.
3. Implement a server-side ZapClaw sender using secure server-only API key, exact sender number, stable per-message `Idempotency-Key`, and status reconciliation by `wamid`. No key in client code, logs, GitHub or chat.
4. Add synthetic signed webhook fixtures, invalid signature/replay/duplicate tests, inbound storage/idempotency tests, send request tests, 201/202/error handling, and delivery status transitions.
5. Owner-controlled E2E: send one incoming test from Miguel's own second/test number; approve one exact outbound reply to that same test number; retain redacted delivery IDs, `wamid`, webhook delivery log and CRM thread evidence. No customer send.

### D. C-2
- Verify every inbound/outbound message body is fully readable in the thread without accidental truncation.
- Attachments must open from one tap with the correct file/type and owner-safe access; test image, document and any supported media separately.
- Record the exact UI action, resulting preview/open, API/storage result and error/empty states.

## Owner decisions and external gates
- **D-2 — APPROVED by Miguel (2026-11-30):** existing Samsung S26 Ultra → Muse/Amani route, without Twilio. No further route decision is pending. Engineering still needs the actual runtime/connector contract to implement and verify the adapter.
- **Miguel — test approval:** approve the exact test destination (his own test phone) and exact text before any real SMS or WhatsApp test is sent.
- **Miguel — Vercel secret/config approval:** approve controlled Preview-only creation of `CRM_WEBHOOK_SECRET` and remediation of the Production readable-secret warning; never disclose values in chat.
- **Miguel — ZapClaw dashboard access/config:** configure/authorize the existing number's webhook URL, signing secret and event subscriptions, and provide the ZapClaw API key through Secure Vault/server-only Vercel settings, not chat.
- **Engineering:** all route code, worker/adapter, tests, idempotency, reconciliation, channel-state reporting, documentation and evidence collection. These are not delegated to Miguel.
- **Schema approval gate:** provider event/message ID persistence and durable idempotency likely require an additive schema change because `crm_messages` currently has no provider IDs. Present the exact migration and RLS/least-privilege plan for approval before any DDL. No live schema changes in this checkpoint.

## Non-negotiable safety
- No Twilio substitution; preserve the existing Samsung/Muse/Amani and ZapClaw lanes.
- No Mr. Shah messages, no customer messages, no real customer data in tests.
- No real test send until Miguel approves exact own-test destination and exact message.
- No secret retrieval, disclosure, rotation or mutation without explicit approval.
- No DDL/migration, RLS/grant change, Production write/deploy, or merge until its separate approval gate is met.
- No `sent` or `delivered` state based on a queue acknowledgement or a UI toast.
- Do not report a channel as connected until the live channel-state record and a provider/device E2E test support that status.


## Incremental engineering checkpoint — 2026-11-30

- Repository audit docs/agent-integration-audit-2026-11-27.md confirms the Samsung S26 Ultra is paired with SMS permission and background execution, and that Muse/Amani uses it for incoming and outgoing SMS. It also explicitly states: **no automatic process empties the CRM outbox**. The Amani/Muse runtime, its paired-device connector and persistent workspace are external to this GitHub repository; no callable runtime contract or device connector is exposed in this ChatGPT session. This is the actual remaining D-2 implementation gate, not a missing provider selection.
- Refactored the PR #90 SMS HTTP boundary into lib/crm/incoming-handler.ts, dependency-injected for testability; app/api/crm/incoming/route.ts now delegates to that handler. The handler keeps constant-time secret comparison, fail-closed missing secret, JSON-only content type, bounded body reading, fatal UTF-8 decoding, strict SMS payload validation and a narrow persistence callback.
- Added synthetic HTTP tests in tests/crm-incoming-validation.test.ts covering secret missing/short/wrong, content type, body limit, malformed JSON, invalid channel/payload, successful normalized insert, and persistence false/throw. Workflow path filters now include the handler.
- Stacked Draft PR #96: https://github.com/transittaxmc-create/claris/pull/96 (base = PR #90 branch; no merge). Exact head at checkpoint: c76325fabb2b3250488ba209ababd0a596298674. Workflow run #46545960943: Synthetic incoming SMS validation SUCCESS (14/14 tests); Synthetic push endpoint tests SUCCESS; scoped TypeScript SUCCESS; Next.js source build SUCCESS. Vercel checks remain failed due the known daily build-rate-limit; no Preview or phone E2E.
- No schema, secret, Vercel settings, Production data, customer message or device configuration was changed. PR #96 is Draft and unmerged.
