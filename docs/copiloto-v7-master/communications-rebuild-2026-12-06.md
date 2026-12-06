# Copiloto V7 — Communications module rebuild

**Date:** 2026-12-06  
**Owner decision:** Confirmed by Miguel  
**Tracking:** Issue #155; continuity parent Issue #87  
**Branch:** `rebuild/crm-messaging-provider-2026-12-06`  
**Status:** Architecture approved; provider/number compatibility audit in progress  
**Release posture:** Draft only; no production changes

## 1. Approved architecture

Rebuild only the communications module.

| Channel | Approved transport | Rule |
|---|---|---|
| SMS | Independent server-side messaging provider API | Direct CRM ↔ provider. No Amani, Muse, Samsung, Android watcher or phone bridge for inbound or outbound. |
| WhatsApp Business | Existing ZapClaw integration | Preserve; audit and repair its webhook, send API, callbacks and sender-to-business-lane mapping. |
| RCS | Compatibility audit first | Do not claim support until sender/agent registration, device reachability, inbound/outbound and status callbacks pass. Preserve SMS fallback. |

One communications workspace may display all channels, but every message must preserve channel, provider, direction, business lane, sending account, provider event/message ID, timestamps, consent and delivery state. Taxes and Transport remain separate data and authorization lanes.

Out of scope: CRM-wide rebuild; Today, Money, bookings, trips, receipts, Square, Tax workflows and unrelated production settings.

## 2. Source audit — main at 1d9faff76c39b6b558a65025bb5109fd2f856b21

### SMS
- `app/api/crm/send/route.ts` records the owner's approved message in the CRM outbox. It does not send to a carrier.
- `app/api/crm/send/provider/route.ts` explicitly returns `sms_phone_dispatch_required` for SMS.
- `app/api/crm/send/dispatch/route.ts` is the Samsung/Muse phone-dispatch route. It is not compatible with the newly approved final architecture.
- `app/api/crm/incoming/route.ts` is a generic signed webhook adapter, not proof of a direct carrier SMS webhook operating in production.
- `components/copiloto/crm/mensajes.tsx` still uses phone-dispatch wording/statuses.
- Open Draft PR #154 implements signed inbound SMS through Samsung/Muse. It conflicts with the approved independent-provider architecture. Do not merge it as the final solution; selectively reuse only provider-neutral security/test ideas after review.

### WhatsApp
- `app/api/crm/send/provider/route.ts` contains a ZapClaw outbound path using `/api/v1/send/text`, gated by feature flags and provider configuration.
- `app/api/crm/incoming/zapclaw/route.ts` contains a dedicated ZapClaw webhook handler with message parsing, event identity and media handling.
- `app/api/crm/incoming/zapclaw/deliveries/route.ts` provides a delivery-event review/recovery surface.
- These source paths do not prove live configuration or end-to-end operation. The latest handoff note (last checked 2026-12-02) recorded missing production ZapClaw/webhook configuration; this must be rechecked before stating current status.
- Preserve exact WhatsApp Business sender identity and map it explicitly to `taxes` or `transport_reservations`. Unknown/unmapped senders go to review. Never infer business lane from message text.

### Data and UI
- Reuse `crm_messages`; do not create a competing inbox.
- Preserve current owner-scoped RLS and server-derived owner identity. No anonymous INSERT.
- Preserve message history and existing message IDs; use an additive migration only after a consolidated schema review and explicit owner approval.
- Update only communications components, API routes, adapters, tests and documentation.

## 3. Provider selection gate

Initial candidate: **Telnyx**, because it publishes a direct SMS API and RCS Business Messaging path. It is a candidate, not a selected or purchased service. Alternatives to compare include Vonage, Plivo and Bandwidth. Twilio remains excluded under the prior owner decision unless Miguel changes it.

Provider comparison must verify:
1. Existing business number eligibility for porting or hosted SMS, including whether voice service can remain active and what happens to current SIM/device use.
2. US A2P 10DLC or toll-free verification, brand/campaign registration, message class, consent/STOP/HELP/START requirements and approval lead time.
3. Inbound webhook signing, event retries, delivery receipts, outbound API, idempotency, rate limits, fraud protections and support.
4. All-in price: inbound/outbound segments, carrier surcharges, number rental, registration, monthly minimums, RCS fees and any setup charges.
5. RCS US agent/sender registration, number eligibility, Android/iOS/carrier reach, capability detection, inbound events and delivery/read receipts.

Official starting references:
- Telnyx SMS/RCS: https://telnyx.com/pricing/messaging and https://telnyx.com/products/rcs
- Telnyx RCS onboarding: https://support.telnyx.com/en/articles/16624885-rcs-api-onboarding-guide
- Vonage Messages API: https://developer.vonage.com/en/messages/technical-details
- Vonage inbound SMS: https://developer.vonage.com/en/messaging/sms/guides/inbound-sms
- Vonage status callbacks: https://developer.vonage.com/en/messages/concepts/messages-status-callbacks

No provider purchase, number port, campaign registration, account activation, secret update or production configuration is authorized by the architecture decision alone. Present number compatibility and all-in costs to Miguel first.

## 4. Target technical shape

### SMS adapter
- Server-only provider credentials; never expose API keys to the browser.
- Separate `send`, `receive`, `delivery/status`, `capability` and `health` adapter operations.
- Verify provider webhook signatures against the exact raw body; validate timestamps/nonces where supported.
- Persist provider event identity and deduplicate/replay-protect before acknowledging.
- Map inbound messages to the correct CRM owner and Transport lane from server-side connection configuration, never payload-supplied owner IDs.
- Outbound dispatch consumes only an owner-approved outbox row; enforce MFA, channel consent, opt-out, protected-recipient block, test allowlist and explicit send gate.
- Use stable idempotency keys and durable attempt records. Never automatically resend an indeterminate message.
- Distinguish queued, submitted/accepted, sent, delivered, undelivered, failed and unknown. Provider acceptance is not carrier delivery.

### WhatsApp via ZapClaw
- Keep existing provider route and webhook as the adapter; no SMS routed through ZapClaw.
- Reverify webhook signature, configured account identity, `phone_number_id` → business lane mapping, provider event deduplication, outbound idempotency, echoes, delivery/read callbacks, media and opt-out handling.
- Preserve Tax and Transport separation. Unknown sender mapping goes to manual routing review.
- Do not claim WhatsApp operational until synthetic inbound, approved outbound and status reconciliation pass in Preview.

### RCS
- Audit capability and sender eligibility with the chosen SMS provider.
- Use a distinct channel value and provider event identity for RCS; do not mislabel it as SMS.
- Check recipient capability before RCS send. Define a single-send fallback state machine so an RCS timeout cannot produce duplicate RCS + SMS delivery.
- If sender registration or device support is unavailable, keep RCS disabled and continue ordinary SMS.

## 5. Safety and release gates

- Work only on `rebuild/crm-messaging-provider-2026-12-06` and Draft PRs.
- Synthetic testing only to the two QA destinations recorded in Issue #87. Never test Mr. Shah or any other third party.
- No live customer data, customer messages, number port, provider activation, paid account, campaign registration, production secret changes, live migration or production deployment during development.
- Never use the legacy Finance Supabase service-role credential for the CRM.
- No secrets in source, issues, chat, logs or test fixtures.
- Require exact-head CI green; Preview webhook/send/status tests; duplicate/replay/invalid-signature tests; opt-out and recipient-allowlist tests; RLS/owner isolation tests; WhatsApp synthetic end-to-end tests; and Miguel's iPhone confirmation.
- No merge, Production deployment or live messaging switch without Miguel's explicit approval.

## 6. Next actions

1. Confirm the existing business sender number's carrier/account ownership and whether it can be ported or hosted for SMS without disrupting voice.
2. Compare Telnyx, Vonage, Plivo and Bandwidth against the gates above; provide an evidence-based recommendation and full expected cost.
3. Map current `crm_messages` schema and UI/API consumers; draft a backwards-compatible additive change plan.
4. Implement the provider-neutral SMS adapter only after the number/provider choice is approved.
5. Audit and repair ZapClaw in parallel, without changing its account or sender identity.
6. Audit RCS separately and keep it disabled until its own acceptance tests pass.

## 7. Handoff

**ÚLTIMO PASO:** Architecture approval recorded in Issue #155 and this branch document. Source audit confirms the current SMS outbox only queues; provider send explicitly routes SMS to phone dispatch; phone dispatch is disallowed by the new decision. ZapClaw has existing code paths but current production configuration is not verified. Draft PR #154 conflicts with the new architecture and must not be merged as the SMS solution. No production, database, provider, number or credential changes made. Next: verify number portability/hosted-SMS eligibility and compare provider total costs before selecting/activating any service.


## 8. Provider research update — 2026-12-06

### Telnyx: strong SMS candidate, number type is a decisive gate
- Public US SMS rate card currently lists $0.004 per message part plus carrier passthrough fees; 10DLC registration, number rental, and campaign fees are separate. The exact total depends on carrier, message parts and campaign use case.
- Telnyx documents Hosted SMS as moving only the messaging capability while voice remains at the existing carrier. However, its current support guidance says Hosted SMS is not available when voice and messaging both remain with a wireless provider; voice would first need to move to a non-wireless provider. Hosted SMS is limited to US/Canada local numbers and needs an LOA and a recent bill. This may disqualify hosted SMS for an ordinary mobile-carrier business line.
- Telnyx supports porting a number and notes voice and SMS porting are separate operations; SMS activation may lag the voice port. Never initiate a port without an approved cutover and recovery plan.
- Telnyx RCS US agent maintenance is listed at $100/month per agent, plus onboarding/usage/carrier pass-through charges. This cost makes RCS a separate owner decision, not an automatic part of SMS rollout.
- Sources: https://telnyx.com/pricing/messaging ; https://support.telnyx.com/en/articles/5336668-hosted-sms-messaging-process ; https://support.telnyx.com/en/articles/7183887-sms-for-ported-in-phone-numbers ; https://support.telnyx.com/en/articles/16624343-rcs-fees-and-charges

### Vonage: credible RCS comparison
- Vonage Messages API documents inbound/outbound SMS and RCS, inbound webhooks and status callbacks. Its US published SMS rate page currently shows $0.0086 send and $0.00691 receive before carrier fees; account pricing must be confirmed.
- RCS uses an agent onboarding flow and device capability limitations apply. Its docs describe inbound messages and delivery/read/rejected callbacks.
- Sources: https://www.vonage.com/communications-apis/sms/pricing/ ; https://developer.vonage.com/en/messages/concepts/messages-status-callbacks ; https://developer.vonage.com/en/messages/concepts/rcs

### Interim decision
Telnyx remains a leading **SMS-only candidate**, not yet selected. Vonage remains a meaningful alternative if RCS economics and the current number's porting/hosting path are more favorable. Do not select on per-message price alone. First identify the current line type/carrier and determine whether the number can be hosted or ported without breaking voice. No provider account or number change has been made.


## 9. Owner clarification — preserve every existing phone number (2026-12-06)

Miguel explicitly requires **all existing business phone numbers to remain unchanged**. This is a hard acceptance criterion, not a preference.

- Do not purchase, assign, publish or substitute new phone numbers as a workaround.
- Inventory every existing business number and identify its current carrier, line type (wireless mobile, landline, VoIP, toll-free), voice provider, messaging provider and business lane. Do not ask Miguel to paste full phone numbers into chat; collect the inventory securely through an approved provider/account workflow when needed.
- Preferred architecture is hosted messaging / SMS enablement on each eligible existing number, with voice staying on its current provider and the public-facing number unchanged.
- If a number is not eligible for hosted messaging, stop and present the exact limitation and safe alternatives. Do not silently port, forward, replace or reassign it.
- Any porting proposal must explicitly explain whether voice, SMS, SIM/device use, caller ID, voicemail, emergency calling, and inbound routing would change; include a tested cutover and rollback plan.
- No port, hosted-SMS order, carrier release, SIM/eSIM change, number reassignment, forwarding change or provider activation without Miguel's separate explicit approval after reviewing the per-number impact.
- Acceptance test: every existing number remains the same, inbound and outbound voice calls continue normally, and SMS send/receive works through the CRM provider. If any of those cannot be guaranteed for a number, that number is not approved for cutover.

This requirement applies to **all** numbers Miguel currently uses, not only the primary business sender. Provider selection must be based on a per-number eligibility matrix, not on a single assumed line.

### Important provider caveat
Current Telnyx Hosted SMS guidance says a wireless line whose voice and messaging both reside with a wireless provider is not eligible for its hosted-SMS flow unless voice is first moved to a non-wireless provider. That is not acceptable as an automatic step under Miguel's no-number-change / preserve-voice requirement. Therefore, Telnyx cannot be presumed compatible with every existing line. Compare other providers' hosted-messaging eligibility per line before recommending a provider.

### Next required input
Ask which carrier(s) currently serve the existing numbers and whether each line is wireless mobile, landline or VoIP. Do not request the full numbers in chat.

## 10. Runtime implementation checkpoint — 2026-12-06

### Added in the current draft branch
- `lib/crm/telnyx-sms.ts`: Telnyx API v2 Ed25519 webhook signature verification (exact raw body + timestamp, five-minute replay window), phone normalization and provider event identity.
- `app/api/crm/incoming/telnyx/route.ts`: signed inbound SMS / outbound delivery callback adapter. It writes to the existing `crm_messages` table, deduplicates via `crm_message_provider_events`, maps only unique contacts, and records STOP/START consent state.
- `app/api/crm/send/provider/route.ts`: SMS dispatch now has a Telnyx API v2 path behind independent feature gates. The sender must be present in `CRM_SMS_EXISTING_NUMBERS`; no new sender number is accepted.
- `app/api/crm/send/provider/status/route.ts`: reports the durable Telnyx delivery state stored from callbacks.
- ZapClaw echo matching now accepts the canonical database channel value `WhatsApp` (and legacy uppercase values), fixing a case-sensitive mismatch that could stop outbound echoes being reconciled.
- Added unit/static tests and the provider enum migration `20261206140000_crm_telnyx_provider.sql`.

### Required Vercel configuration (not yet installed)
Server-only secrets/settings:
- `TELNYX_API_KEY`
- `TELNYX_PUBLIC_KEY`
- `TELNYX_MESSAGING_PROFILE_ID`
- `TELNYX_SMS_FROM_NUMBER` — must be one of the user's existing numbers, never a purchased replacement.
- `CRM_SMS_EXISTING_NUMBERS` — comma/newline-separated existing business numbers approved for this SMS route.
- `CRM_SMS_PROVIDER_SEND_ENABLED=true` only after per-number eligibility and provider setup are approved.
- Existing owner-scoped CRM webhook owner ID and CRM-only server storage credentials.

Existing WhatsApp configuration to verify:
- `ZAPCLAW_API_KEY`, `ZAPCLAW_WEBHOOK_SIGNING_SECRET`, `ZAPCLAW_PHONE_NUMBER_ID`, `ZAPCLAW_FROM_PHONE`.
- `CRM_PROVIDER_SEND_ENABLED=true` and `CRM_WHATSAPP_PROVIDER_SEND_ENABLED=true` only after the webhook/sender/account identity is verified.

### Explicit external gates
The code does not itself authorize or perform a Hosted SMS order, carrier release, number port, campaign registration, provider activation, credential installation, database migration or Production deployment. Telnyx's official Hosted SMS guidance confirms voice may remain with the existing carrier for eligible lines, but disqualifies numbers whose voice and messaging both remain with a wireless provider; such a line would require voice to move first. This is incompatible with the no-voice-disruption acceptance rule and must be rejected for that line. See https://support.telnyx.com/en/articles/5336668-hosted-sms-messaging-process.

**Current truth:** source implementation is drafted; provider account, sender eligibility, Vercel secrets, Supabase migration and real end-to-end send/receive have not been verified or activated. Do not label SMS operational until those gates pass.

### Telnyx send retry safety correction
Telnyx API v2 SMS uses `POST /v2/messages` with Bearer authentication and `text` payloads. The current API references do not establish server-side idempotency for SMS sends. Therefore the CRM does **not** send or rely on an `Idempotency-Key` header for Telnyx SMS. It uses a single atomic CRM outbox claim; after an ambiguous timeout or server error the row remains `indeterminate` and automatic resend is blocked. A human must reconcile the provider message records before any further attempt. This prevents duplicate SMS at the cost of requiring manual review after an uncertain response.


### ZapClaw webhook retry/redelivery correction
ZapClaw documents `X-ZapClaw-Delivery` as stable across retries of one delivery, while a manual or automatic redelivery receives a new delivery ID and `X-ZapClaw-Redelivery`. The webhook adapter now uses the delivery ID as its provider-event idempotency key, falling back to the message-based key only for synthetic test events without a delivery header. This prevents repeated attempts from duplicating work while allowing a genuine redelivery to re-run a previously failed ingestion; the CRM message's own unique identity index still prevents duplicate inbox rows. Source: https://zapclaw.app/docs.html.


## 11. Per-line SMS eligibility research and live configuration audit — 2026-12-06

### Hosted messaging compatibility is line-type dependent
- Bandwidth Hosted Messaging supports non-wireless local numbers (with ownership/authorization) and toll-free numbers; its current support article explicitly excludes wireless numbers. Source: https://www.bandwidth.com/support/en/articles/12823125-can-i-text-enable-a-non-bandwidth-phone-number
- SignalWire Hosted Messaging is limited to 10DLC/toll-free VoIP numbers and explicitly excludes mobile/wireless numbers. Source: https://signalwire.com/docs/platform/messaging/hosted-messaging
- Sinch Hosted Messaging supports local/toll-free voice numbers from another provider, but explicitly says mobile numbers are not eligible. Source: https://support.sinch.com/hc/en-us/articles/55065337356819-Porting-Hosting-and-Importing-Numbers-with-Sinch
- Telnyx can host messaging separately from voice for eligible numbers, but explicitly says when both voice and messaging currently reside with a wireless provider, voice would need to move to a non-wireless provider first. That fails Miguel's no-voice-move rule. Source: https://support.telnyx.com/en/articles/5336668-hosted-sms-messaging-process
- Twilio Hosted Numbers also excludes mobile numbers and remains excluded by Miguel's prior provider decision. Source: https://www.twilio.com/docs/phone-numbers/hosted-numbers

**Decision:** For existing landline/VoIP/toll-free lines, compare Telnyx and Bandwidth first, with SignalWire/Sinch as alternatives after account and carrier eligibility checks. For ordinary wireless mobile lines, none of the currently researched hosted-messaging options can be presumed compatible without moving voice; do not promise same-number SMS until the actual carrier confirms a carrier-native option or a supported messaging-only route. No number or voice service is to be ported or changed.

### Vercel environment audit (names only; no secret values read or disclosed)
The project environment inventory currently contains none of the required ZapClaw or Telnyx integration variables. In particular, the expected `ZAPCLAW_API_KEY`, `ZAPCLAW_WEBHOOK_SIGNING_SECRET`, `ZAPCLAW_PHONE_NUMBER_ID`, `ZAPCLAW_FROM_PHONE`, `CRM_PROVIDER_SEND_ENABLED`, `CRM_WHATSAPP_PROVIDER_SEND_ENABLED`, `TELNYX_API_KEY`, `TELNYX_PUBLIC_KEY`, `TELNYX_MESSAGING_PROFILE_ID`, `TELNYX_SMS_FROM_NUMBER`, `CRM_SMS_EXISTING_NUMBERS` and `CRM_SMS_PROVIDER_SEND_ENABLED` were not present. There is a production `CRM_OWNER_USER_ID`, but no matching owner identity override on this communications branch's Preview configuration. Do not repurpose the unrelated generic `CRM_WEBHOOK_SIGNING_SECRET` as ZapClaw's signing secret.

No ZapClaw dashboard connector is available in the current connected app tools, so the provider-side webhook URL/events/signing secret and API key cannot be read or changed from this session. The public ZapClaw documentation confirms the webhook is configured in its dashboard, uses `X-ZapClaw-Signature` HMAC-SHA256, and supports delivery retries/redeliveries. Source: https://zapclaw.app/docs.html.

**Operational consequence:** the code can be built and tested in Preview, but neither live WhatsApp nor live SMS can be activated/tested until the actual provider secrets, sender identity, webhook setup and per-number SMS eligibility are provisioned securely in Vercel/provider dashboards. No production environment variables were changed.


## 12. ZapClaw sender/chat lane isolation wired into the webhook

The dedicated ZapClaw receiver now consumes the existing pure routing rules rather than hard-coding every Business sender as Transport:
- `ZAPCLAW_PHONE_NUMBER_LANES` is a server-only JSON array of `{ phoneNumberId, lane }`, where lane is exactly `taxes` or `transport_reservations`. The legacy `ZAPCLAW_PHONE_NUMBER_ID` remains a single-sender Transport fallback only.
- `ZAPCLAW_TRANSPORT_CHAT_SOURCES` is a server-only JSON array of `{ chatId, purpose, enabled }`, where purpose is `customer_inbox` or `job_broadcast`. Unknown, missing, disabled or duplicate chat mappings go to the existing quarantine view; they are never classified by message text.
- Tax messages are stored with `fn='taxes'` in the existing Taxes view, without a Transport `client_id` or reservation link. Tax media is metadata-only until a Tax-private storage path exists; it is not copied into the Transport media bucket.
- Transport customer chats map to `wa_business_transport` / `fn='transport'` and may use the Transport client lookup/reservation parser. Configured dispatch chats map to the Work review view (`wa_personal` / `fn='work_groups'`) and never auto-create reservations. Unknown sender/chat mappings map to Quarantine (`wa_personal` / empty `fn`).
- Added pure mapping tests and extended the messaging regression gate. These are server-only configuration requirements; no live provider settings were added.

Required additional Vercel variables for a multi-sender setup: `ZAPCLAW_PHONE_NUMBER_LANES` and `ZAPCLAW_TRANSPORT_CHAT_SOURCES`. Do not set them until the exact IDs are read from the existing ZapClaw account and each sender/chat purpose is confirmed by Miguel.


## 13. Live CRM database verification — 2026-12-06 (read-only)

Supabase project `mimgwleghecseoymgdug` is `ACTIVE_HEALTHY`. The live migration history includes `20261202010000_crm_message_provider_delivery` and `20261202020000_crm_message_contact_preferences`, but **does not include** `20261206140000_crm_telnyx_provider`.

Live schema inspection confirms:
- `crm_message_provider_events` has RLS enabled, but its provider check currently permits only `zapclaw` and `muse_phone`. The new Telnyx webhook cannot persist events until the additive Telnyx provider constraint migration is applied.
- `crm_message_contact_preferences` has RLS enabled and supports both SMS and WhatsApp opt-out state.
- `crm_messages` permits the current lane values `sms_transport`, `wa_business_transport`, and `wa_personal`. The ZapClaw router therefore stores Tax messages as `lane='wa_personal'`, `fn='taxes'`, with `client_id=NULL`; this keeps Tax separate from Transport while matching the live check constraint. Transport customer chats use `wa_business_transport` / `fn='transport'`; work chats use `wa_personal` / `fn='work_groups'`; unknown sender/chat identities are quarantined with `wa_personal` / empty `fn`.
- The live `crm_messages` table currently reports zero rows; no existing message rows were modified by this work.

The migration remains draft-only. No production SQL, backup, provider configuration, production environment variable, or live deployment was changed. The previously agreed manual backup gate and explicit production-migration approval remain required before applying `20261206140000_crm_telnyx_provider.sql`.


A read-only query of `crm_message_provider_events` also returned zero rows (no ZapClaw, Muse, or Telnyx webhook events recorded in this ledger). This confirms the new provider-event audit trail has not yet received a message; it does not rule out any legacy external path outside this table.


## 14. Owner authorization hard lock — 2026-12-06

Applied to the independent communications branch (PR #156), without merging or deploying:

- Added `lib/crm/communications-security.ts` with `OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false`.
- The server-side provider dispatch endpoint now returns HTTP 423 before any Telnyx SMS or ZapClaw WhatsApp provider request while the gate is false.
- The legacy phone-dispatch `claim` action now returns HTTP 423; it cannot claim queued SMS for an old device sender.
- The SMS retry endpoint now returns HTTP 423 before it can re-queue a message.
- Added regression assertions for all three locked outbound paths.

This is a protective lock, **not** completion of the single-use authorization system. The exact-payload authorization issue/consume RPC, owner session binding, atomic nonce consumption, global kill switch and adversarial tests are still not certified. Do not set the readiness constant to true.

The changes are on PR #156 branch `rebuild/crm-messaging-provider-2026-12-06`, current code HEAD `6a8ce62d0d8d7e05455eb6f73ace0f45fcbc0247`. PR remains Draft. GitHub Actions run `47688753857` was queued/in progress at this documentation checkpoint; no green result is claimed.

### Provider compatibility conclusion

The current provider research does not establish a supported API path that sends from either existing wireless mobile number while leaving its wireless voice service untouched:
- Telnyx Hosted SMS explicitly rejects wireless numbers.
- AT&T's published SMS API is based on an assigned short code, not the customer's existing mobile number as sender.
- Verizon Enterprise Messaging uses a Verizon-assigned long code; ThingSpace SMS is scoped to enrolled IoT devices, not a normal consumer/business mobile line.
- Twilio Hosted Numbers also excludes mobile numbers and remains excluded by the owner's instruction.

Therefore the current Telnyx adapter remains a **candidate code adapter only**, not an approved or usable connection for 8109 or 1400. Do not activate it, configure sender numbers, move messaging, port voice, change SIMs, or substitute a new sender without a separate owner decision. A carrier-native integration that can preserve the exact mobile number as sender remains unverified.

No real SMS/WhatsApp was sent, no live migration or provider activation occurred, no production variables were changed, and no number/voice service was modified.


### Follow-up: retry removal and CI separation — 2026-12-06

- Provider status polling is now read-only. If a ZapClaw send is indeterminate and has no provider message reference, the status endpoint returns `409 zapclaw_indeterminate_requires_fresh_owner_approval`; it no longer calls the send endpoint to replay the message.
- Added regression coverage proving the status endpoint cannot issue a second send.
- Separated the unrelated AI Team security suite into `.github/workflows/ai-team-security.yml`, triggered by AI Team source/test changes only. The CRM synthetic-push workflow no longer runs the AI Team suite. This is separation, not suppression: AI Team changes still trigger their dedicated suite.
- The CRM workflow run `47688927417` on code commit `9d5afe8ecfbdadac7588b7966677b85f9c1db03f` completed **3/3 jobs SUCCESS**, including messaging regression, synthetic push tests and Next.js build. Later commits added the workflow-trigger regression assertion; exact latest-head verification is pending.
- The AI Team workflow was inadvertently triggered once while its own workflow file was still included in its path filter; that trigger was removed, and a regression assertion now ensures the workflow does not self-trigger on unrelated communications PRs. The earlier AI Team failure is not a failure of the messaging changes.


## 15. Owner-confirmed continuity and parallel SMS/WhatsApp completion plan — 2026-12-06

### Owner's latest direction
Miguel confirms the goal is to finish the independent SMS path and the existing WhatsApp path in parallel, with the CRM receiving inbound messages and preparing replies that can only be sent after the owner's explicit authorization. This direction does not waive the existing no-production/no-live-send gates.

### Non-negotiable communications rule
**Nothing is transmitted from either protected business line without Miguel's explicit, individual authorization.** No agent, webhook, provider, workflow, schedule, retry, status poll or integration may authorize itself.

- Inbound provider events may be authenticated and recorded as evidence, but must remain quarantined until owner-approved handling is defined. No auto-reply, automatic customer workflow, reservation creation, dispatch, notification, or cross-lane action may result from an inbound event.
- A reply is a new outbound message and requires its own exact-payload, recipient, sender, channel, provider, executor, expiry and owner-session-bound single-use authorization with MFA/AAL2.
- No automatic resend. An indeterminate result requires reconciliation and a fresh owner approval.
- Tax and Transport remain separate. Unknown sender/account/chat identities remain quarantined.
- The two existing numbers remain unchanged. No SIM, carrier, voice, forwarding, porting or sender substitution changes.

### Current implementation facts at the latest PR head
- PR #156 remains **Draft / open / unmerged** on `rebuild/crm-messaging-provider-2026-12-06`.
- Latest head recorded by GitHub: `94d0eeb71c47a3b0a2b5c278cf0593cafbb99221`.
- Exact-head GitHub Actions run `47689722725`: 3/3 jobs SUCCESS (messaging regression, synthetic push validation, Next.js build).
- Server-side outbound gate remains hard-coded false; the provider endpoint returns HTTP 423 before a provider request. This is intentional.
- The PR contains the draft owner authorization issue/consume RPCs, owner-session binding, exact message hash and provider binding, nonce, expiry, global outbound switch default OFF, legacy handset claim revocation, and retry/status safeguards. These database changes have **not** been applied or certified against a disposable database.
- The current ZapClaw receiver has sender/chat lane mapping, signature verification, delivery deduplication/redelivery handling, status reconciliation and media handling. This is source implementation, not proof of live WhatsApp connectivity.
- The current receiver's inbound behavior must be reviewed against the stricter owner rule: inbound events must be quarantined and must not trigger consent side effects or downstream work before owner approval. Keep all outbound disabled while this audit is open.
- Existing live Vercel environment audit found no required Telnyx or ZapClaw integration variables; no provider dashboard connection was available in the working session. Do not invent credentials or claim either channel is connected.
- No real SMS or WhatsApp was sent in this workstream. No production environment, provider account, number, SIM, carrier or voice service was changed.

### External blockers confirmed
1. **Supabase isolated test environment:** Miguel approved the quoted branch compute price of $0.01344/hour. The Supabase cost confirmation step was completed, but branch creation returned: `Branching is supported only on the Pro plan or above`. No branch was created and no migration was applied. Continue with code/SQL review and static validation; do not apply test migrations to production as a workaround.
2. **SMS sender eligibility:** no verified provider route currently proves that the existing wireless numbers can send/receive SMS through a server API while preserving the same number, SIM, carrier and voice service. Telnyx remains candidate adapter code only, not an approved connection.
3. **Vercel Preview:** latest exact-head Preview could not be produced because the Free deployment quota returned HTTP 402 (>100 deployments in 24 hours). Do not repeatedly retry until the quota resets or the owner authorizes a plan change.
4. **WhatsApp provider configuration:** the required ZapClaw API key, webhook signing secret, phone-number identity and sender configuration were absent from the environment inventory; provider-side webhook setup has not been verified.

### Parallel work plan — no dependency on unsafe activation
**SMS lane**
- Review the adapter and all inbound/outbound routes against the universal owner-authorization rule.
- Confirm carrier-native or hosted-messaging eligibility per existing line without number/voice changes.
- Keep Telnyx disabled unless eligibility is documented.
- Complete schema migration review and test it only in a permitted isolated environment.
- After provider eligibility and configuration are proven, run signed inbound, quarantined inbox, owner-approved reply, delivery callback, duplicate/replay, opt-out and two-way physical QA tests.

**WhatsApp lane**
- Audit ZapClaw account identity, webhook signature, sender ID, inbound quarantine, duplicate/redelivery behavior, message echoes, status/read receipts and media handling.
- Remove or disable any inbound side effect that violates the owner quarantine rule.
- Preserve Taxes/Transport separation and quarantine unknown identities.
- Verify provider configuration securely without exposing secret values.
- Run synthetic Preview tests, then owner-authorized two-way QA only after the authorization gate and provider setup are certified.

**Shared security lane**
- Review every send button, retry endpoint, scheduled/agent path, provider callback and legacy dispatch route.
- Verify that all channels converge on the same single-use owner authorization and global kill switch.
- Keep the readiness constant false until database migration, adversarial tests, exact-head CI, Preview validation and owner acceptance all pass.

### Gateway reference / handoff protocol
This document is the canonical repository reference for this communications rebuild. For the Copiloto Gateway, relay the following as a continuity instruction. Do not claim the Gateway received or stored it until a message ID or equivalent receipt is returned and verified:

```text
PARA EL GATEWAY — COPILOTO V7 / COMUNICACIONES

Referencia canónica:
docs/copiloto-v7-master/communications-rebuild-2026-12-06.md
Repositorio: transittaxmc-create/claris
PR: #156 (Draft; no merge, no Production)
Rama: rebuild/crm-messaging-provider-2026-12-06
HEAD registrado: d34422624068363d93c46fc21fcb1b20ab5d29a6

OBJETIVO:
Completar SMS independiente y WhatsApp ZapClaw en paralelo, sin Amani/Muse/Samsung como ejecutores.

REGLA ABSOLUTA:
Nada sale de los dos números protegidos sin autorización individual del propietario. Todo mensaje entrante queda en cuarentena hasta revisión/decisión del propietario. Ninguna respuesta automática, acción secundaria, retry, agente o workflow puede autoautorizarse.

ESTADO:
CI exacto HEAD 47689722725: 3/3 SUCCESS.
Outbound gate hard-coded false; envíos reales bloqueados.
Migraciones preparadas, no aplicadas.
Supabase branch de pruebas bloqueada: branching requiere plan Pro.
Telnyx no certificado para las líneas móviles existentes sin alterar voz/número.
ZapClaw no tiene credenciales/configuración verificadas en Vercel.
Preview exacto HEAD bloqueado por cuota Vercel HTTP 402.
No se enviaron mensajes reales ni se tocó Production.

INSTRUCCIONES:
1. Leer el documento completo antes de actuar.
2. Continuar únicamente en la rama/PR #156; no reactivar PR #154 ni Samsung/Muse/Amani.
3. Auditar el receptor inbound de SMS y WhatsApp para cuarentena estricta y cero side effects antes de autorización.
4. Auditar todos los caminos outbound para exigir la misma autorización single-use AAL2 ligada a contenido, destinatario, emisor, canal, proveedor, ejecutor, sesión y expiración.
5. No aplicar migraciones a Production, no cambiar números/SIM/carrier/voz, no configurar secretos en texto, no enviar mensajes reales, no mergear ni desplegar.
6. Registrar evidencia verificable y devolver un ÚLTIMO PASO de continuidad al cerrar cada bloque.

RESPONDER CON:
- confirmación de recepción y message ID;
- qué se leyó;
- qué se cambió;
- pruebas y evidencia exacta;
- bloqueos externos;
- siguiente acción.
```

### Acceptance criteria — do not close either channel early
A channel is complete only after all of the following are evidenced: correct existing sender identity; signed inbound delivery into quarantine; no unauthorized side effects; owner-approved exact-content reply; single-use authorization consumed once; provider acceptance plus carrier delivery callback; no duplicate on retry/replay; correct recipient/lane; physical confirmation on Miguel's own devices; and no impact to voice, SIM, number assignment or the other business lane.

**ÚLTIMO PASO — CONTINUIDAD:** Work in parallel on SMS and WhatsApp code/security audits, with outbound still locked. First close the inbound quarantine audit and the isolated-database testing blocker; then establish per-line SMS eligibility and verify ZapClaw account/webhook configuration. No channel is operational until its full acceptance criteria are demonstrated.


## 16. Verified CI and inbound quarantine correction — 2026-12-06

### Latest verified code state
- Latest PR #156 HEAD: `d34422624068363d93c46fc21fcb1b20ab5d29a6`.
- Exact-head workflow run: `47690987534`.
- All 3 jobs completed SUCCESS:
  1. SMS + WhatsApp provider regression tests.
  2. Synthetic push endpoint tests.
  3. Next.js source build, including SMS/WhatsApp and AI Team TypeScript checks.
- PR #156 remains Draft, open and unmerged.

### Inbound quarantine audit result
The receiver audit identified previous inbound side effects that were too broad for the owner's rule. The latest PR head now:
- Stores inbound SMS without automatic CRM client matching, contact-preference/consent mutation, or automatic functional classification.
- Stores inbound WhatsApp in the owner quarantine lane without automatic business/function classification, contact-preference/consent mutation, media download, reservation parsing, or draft reply.
- Marks inbound messages for owner follow-up/review.
- Displays unclassified inbound SMS in Quarantine.
- Hides reply approval and client/reservation creation controls until the owner classifies the message.
- Provides explicit manual review/classification controls for the owner.

These are source-level changes verified by regression tests and build; they are not proof of live provider connectivity or production runtime behavior.

### Remaining boundaries
- Outbound remains disabled by the hard-coded readiness gate.
- No real SMS/WhatsApp was sent.
- No migration applied and no production database writes occurred.
- Supabase branch creation remains blocked because the project is on a plan that does not support branching.
- No verified API sender route for the existing wireless lines; Telnyx remains unapproved/unconfigured.
- ZapClaw provider credentials, sender identity and webhook configuration remain unverified.
- Exact-head Vercel Preview remains blocked by the Free deployment quota (HTTP 402).

**ÚLTIMO PASO — CONTINUIDAD:** Latest code HEAD is green in CI (3/3). Continue auditing every inbound and outbound path, retain strict owner quarantine and outbound lock, and resolve provider/database/Preview gates before any live test or readiness claim.


## 17. Exact-head CI and legacy endpoint retirement — 2026-12-06

### Verified repository state
- PR #156 remains Draft, open and unmerged.
- Branch: `rebuild/crm-messaging-provider-2026-12-06`.
- Verified HEAD: `a014d2975c2aad02adac870f17c204151d6afd11`.
- Exact-head GitHub Actions run: `47691291561`.
- All 3 jobs completed SUCCESS:
  1. `Next.js source build (no production credentials)` — SUCCESS, including AI Team and SMS/WhatsApp TypeScript checks and synthetic build.
  2. `Synthetic push endpoint tests` — SUCCESS.
  3. `SMS + WhatsApp provider regression tests` — SUCCESS.

### Legacy executor shutdown
- `app/api/crm/send/dispatch/route.ts` is permanently inert and returns HTTP 423 with `legacy_dispatch_permanently_disabled`.
- `app/api/crm/messages/retry/route.ts` is permanently inert and returns HTTP 423 with `legacy_retry_permanently_disabled`.
- Regression tests now assert those legacy endpoints remain disabled and do not contain the former handset/Muse/Samsung dispatch implementation.
- These changes remove the old legacy execution path from those endpoints; they do not certify every possible external/provider path or live runtime.

### Current safety posture
- Outbound provider endpoint remains blocked by the hard-coded readiness gate; no real SMS or WhatsApp was sent.
- Inbound SMS and WhatsApp remain in owner quarantine with no automatic reply or downstream business action before owner review.
- No database migrations applied; no production writes or deployments.
- No current-head Vercel Preview; the previously recorded Free-plan deployment quota HTTP 402 remains the blocker.
- Supabase isolated branch remains unavailable on the current plan, so authorization RPCs/triggers are not yet tested against a disposable database.
- Existing wireless sender eligibility and ZapClaw account/webhook configuration remain unverified. Neither channel is certified for live use.

### Next actions
1. Continue auditing all inbound/outbound routes, scheduled/agent paths, provider callbacks and UI actions for any bypass of the owner authorization rule.
2. Keep SMS and WhatsApp outbound disabled.
3. Resolve per-line SMS sender eligibility without changing either existing number, SIM, carrier or voice service.
4. Verify ZapClaw sender/account/webhook configuration without exposing secrets.
5. Test migrations only in an approved isolated database; do not use Production as a substitute.
6. Obtain exact-head Preview and owner-authorized device testing only after external gates are resolved.

**ÚLTIMO PASO — CONTINUIDAD:** PR #156 HEAD `a014d2975c2aad02adac870f17c204151d6afd11` is verified by run `47691291561` with 3/3 CI jobs SUCCESS. Legacy dispatch/retry endpoints are inert and covered by regression tests. Outbound remains locked; no provider is live, no migration is applied, no Preview exists for this head, and no real message was sent. Continue the security bypass audit and resolve provider, isolated-database and Preview gates without changing numbers/voice or activating live sends.

## 18. Unmatched WhatsApp outbound echo quarantine — 2026-12-06

### Source changes
- Latest source HEAD: `427613c5ca8fd6e3543b416e7e63e2b033a49530`.
- An unmatched ZapClaw `message.echo` is now recorded as outbound evidence with `status=pending`, `send_state=indeterminate`, `send_via` blank, and `provider_status=unverified_external_echo`.
- The record is assigned to `wa_personal` / empty function so it appears in owner Quarantine. It is not represented as an owner-authorized CRM send.
- This fallback does not create/link a client, parse a reservation, download media, or infer a business lane.
- The inbox displays `UNVERIFIED EXTERNAL WHATSAPP SEND — OWNER REVIEW REQUIRED` and allows the owner to acknowledge/ignore the alert.
- Later ZapClaw status callbacks do not overwrite the unverified-echo marker or remove the record from Quarantine.
- Regression assertions were added for unmatched echo quarantine and callback preservation.

### Verification status
- Last verified CI run remains `47691291561`, 3/3 SUCCESS, for the earlier source HEAD `a014d2975c2aad02adac870f17c204151d6afd11`.
- GitHub has not returned a workflow run for the newer source HEAD `427613c5ca8fd6e3543b416e7e63e2b033a49530`. The new echo-quarantine changes are therefore **not yet CI-certified**.
- No Preview for the latest source HEAD; no provider credentials/configuration verified; no migration applied; no real messages sent.
- PR #156 remains Draft/open/unmerged. Outbound gate remains hard-coded false.

### Security boundary
An unmatched provider echo is evidence that a WhatsApp message may already have left through an external client or integration. CRM code can quarantine and surface that evidence after receipt; it cannot retroactively prevent a send performed directly from another linked device, WhatsApp Business app, or a separately authorized provider client. To enforce the owner's rule across every path, the WhatsApp account and all linked devices/external clients must also be controlled and audited before any live activation.

**ÚLTIMO PASO — CONTINUIDAD:** Latest source HEAD `427613c5ca8fd6e3543b416e7e63e2b033a49530` adds quarantine handling for unmatched outbound WhatsApp echoes and preserves that quarantine through status callbacks. This source head has not yet received a CI run; previous 3/3 CI applies only to `a014d2975c2aad02adac870f17c204151d6afd11`. Keep outbound locked. Next: obtain exact-head CI, then continue auditing every sender path and external WhatsApp client boundary before provider activation.

## 19. Exact-head CI passed for echo quarantine — 2026-12-06

- Source HEAD: `427613c5ca8fd6e3543b416e7e63e2b033a49530`.
- GitHub Actions run: `47692053084`.
- Exact-source-head result: **3/3 SUCCESS**:
  1. SMS + WhatsApp provider regression tests — SUCCESS.
  2. Synthetic push endpoint tests — SUCCESS.
  3. Next.js source build (no production credentials) — SUCCESS, including AI Team and SMS/WhatsApp TypeScript checks.
- The regression job includes the new unmatched outbound WhatsApp echo quarantine and status-callback preservation assertions.
- The latest PR tip may be a later documentation-only commit; the tested application source is exactly the source HEAD above.
- PR #156 remains Draft/open/unmerged. Outbound remains hard-locked. No provider credentials/configuration verified, no database migration applied, no current-head Preview, no real message sent and no Production changes.

**ÚLTIMO PASO — CONTINUIDAD:** Source HEAD `427613c5ca8fd6e3543b416e7e63e2b033a49530` is CI-verified by run `47692053084` with 3/3 SUCCESS, including the unmatched WhatsApp echo quarantine. Keep outbound disabled. Continue remaining provider identity/number eligibility and external-client security audits; resolve Supabase isolated migration and Vercel Preview gates before any owner-authorized real-device test.

## 20. Exact provider-ID-only WhatsApp echo correlation — 2026-12-06

### Source changes
- Latest source HEAD: `211b617cb179735d03197632f3af255b71ef6e02`.
- Removed heuristic matching of outbound WhatsApp echoes by destination + message text + two-minute time window.
- An echo is linked to an existing CRM outbound message only when the exact provider message/reference ID matches.
- If no exact provider ID match exists, the echo is recorded as `unverified_external_echo` in owner Quarantine. It is not recorded as a successful CRM send.
- Subsequent provider status callbacks cannot clear the unverified-echo quarantine marker.
- Regression tests assert that heuristic text/time matching is absent and exact provider-ID matching remains.

### Exact-head verification
- GitHub Actions run: `47692212434`.
- Source HEAD `211b617cb179735d03197632f3af255b71ef6e02`: **3/3 SUCCESS**.
  1. SMS + WhatsApp provider regression tests — SUCCESS.
  2. Synthetic push endpoint tests — SUCCESS.
  3. Next.js source build (no production credentials) — SUCCESS, including AI Team and SMS/WhatsApp TypeScript checks.
- PR #156 remains Draft/open/unmerged.
- Outbound gate remains hard-coded OFF. No provider activation, no migration, no current-head Preview and no real messages.

**ÚLTIMO PASO — CONTINUIDAD:** Source HEAD `211b617cb179735d03197632f3af255b71ef6e02` is exact-head CI-verified by run `47692212434` with 3/3 SUCCESS. WhatsApp echoes require exact provider-ID correlation; unmatched echoes and their later status callbacks remain in owner Quarantine. Continue auditing external sender clients and per-line SMS eligibility. Keep outbound disabled until provider, isolated database, Preview and owner-authorized device acceptance gates pass.

## 21. Legacy generic inbound path retired — 2026-12-06

### Source changes
- Source HEAD: `95ee0783fb1a260dd24253f3db9b0d9735730b96`.
- `app/api/crm/incoming/route.ts` now returns HTTP 410 with `legacy_generic_inbound_webhook_permanently_disabled`.
- The route no longer imports or calls the old webhook handler, Supabase admin writer, or push notification service.
- `lib/crm/incoming-webhook-handler.ts` is now a fail-closed inert handler returning HTTP 410. The former auto-client-linking, message classification, reservation parsing and push notification side effects are removed from the callable helper.
- `tests/incoming-webhook-handler.test.ts` asserts HTTP 410 and zero database-writer/notification calls.
- `test:messaging-channels` now runs the retired-handler test directly.
- Regression coverage also asserts the legacy generic route/handler contain no active inbound side effects.

### Exact-head verification
- GitHub Actions run: `47692512281`.
- Source HEAD `95ee0783fb1a260dd24253f3db9b0d9735730b96`: **3/3 SUCCESS**.
  1. SMS + WhatsApp provider regression tests — SUCCESS.
  2. Synthetic push endpoint tests — SUCCESS.
  3. Next.js source build (no production credentials) — SUCCESS, including AI Team and SMS/WhatsApp TypeScript checks.
- PR #156 remains Draft/open/unmerged.
- Outbound gate remains hard-coded OFF. No provider activation, database migration, current-head Preview or real message.

### Remaining external/security gates
- Dedicated Telnyx and ZapClaw inbound adapters remain provider-config-dependent and quarantine inbound messages.
- WhatsApp messages sent from another linked device or external client cannot be prevented by CRM server code alone; all linked devices and external sender access must be controlled before live activation.
- Existing AT&T/Verizon wireless sender API eligibility remains unverified without number/voice/SIM/carrier changes.
- Supabase isolated migration testing remains blocked by the current Free plan's lack of branching.
- Vercel current-head Preview remains blocked by the Free deployment quota (HTTP 402).

**ÚLTIMO PASO — CONTINUIDAD:** Source HEAD `95ee0783fb1a260dd24253f3db9b0d9735730b96` is exact-head CI-verified by run `47692512281` with 3/3 SUCCESS. The generic legacy inbound endpoint and helper are inert; inbound provider messages remain quarantined, and unmatched WhatsApp echoes remain flagged. Keep all outbound locked. Next: verify the external WhatsApp device/account boundary, per-line SMS sender eligibility, isolated migration validation and exact-head Preview before any real-device send/receive test.

## 22. ZapClaw Coexistence external-send limitation — 2026-12-06

Official ZapClaw documentation reviewed: `https://zapclaw.app/docs.html` (last updated 2026-11-12).

- ZapClaw Coexistence keeps the WhatsApp Business app on the phone usable while the same number is connected to the Cloud API.
- Messages sent from the WhatsApp Business app on Android/iOS can produce `message.echo` webhooks when the owner enables the echo event.
- Messages sent from WhatsApp for Windows or WearOS do **not** generate webhook events. ZapClaw explicitly documents this as an unavoidable visibility gap.
- Therefore, the CRM can quarantine and report unlinked echoes it receives, but cannot guarantee detection or prevention of every send made outside Copiloto while Coexistence/app/other sender surfaces remain available.
- ZapClaw also documents separate API keys, AI agent keys and Connected apps. Any credential or connected client with send permission is another outbound execution surface.

### Required security decision before WhatsApp activation
1. Verify the actual WhatsApp connection mode and all connected numbers.
2. Inventory every ZapClaw standard key, agent key, OAuth Connected app, dashboard user and linked device through the owner's secure dashboard; do not paste secrets into chat or GitHub.
3. Revoke all unused keys and connected apps; ensure no Amani, Muse, agent, automation, dashboard user or external client has send access.
4. Decide whether the WhatsApp Business phone app and linked devices will be prohibited from sending, or whether the account must be moved to a mode that removes those alternate send surfaces. Do not make that change without reviewing its effect on the existing number and phone workflow.
5. If the phone app or any unobservable Windows/WearOS sender remains able to send, the absolute rule “nothing leaves without owner authorization” cannot be certified for that WhatsApp number. Keep live sending disabled.

No ZapClaw dashboard settings, keys, connected apps, phone links or account mode were changed in this audit.

**ÚLTIMO PASO — CONTINUIDAD:** Source HEAD `95ee0783fb1a260dd24253f3db9b0d9735730b96` has 3/3 CI SUCCESS. Generic legacy inbound is retired; unmatched ZapClaw echoes require exact provider-ID matching and stay quarantined. The remaining WhatsApp blocker is external Coexistence sender access: ZapClaw documents that Windows/WearOS sends do not produce webhooks, so the CRM cannot enforce the owner's absolute send rule while those surfaces remain available. Verify/restrict all API keys, Connected apps, dashboard users and linked devices before activation. No live sends.
