# Copiloto V7 — WhatsApp Tax client workflow and channel verification plan

Date: 2026-11-29  
Status: **OWNER-APPROVED DIRECTION; PARTIAL IMPLEMENTATION IN PROGRESS**  
Tracking: Issue #87 · PR #89  
CRM Supabase: mimgwleghecseoymgdug

## 1. Owner decision

Miguel approved classifying each Tax client once inside Copiloto rather than relying on WhatsApp contact labels, because the current ZapClaw webhook contract does not expose the individual WhatsApp Business contact labels as a usable CRM field.

The CRM label is **CLIENTE TAX**. The Tax lane uses the Brakha Group identity and must remain visually and operationally separate from Island City Transit / Transport. Do not put the Brakha Group logo in the Transport CRM header.

A contact's Tax classification is scoped to the exact WhatsApp Business sender account. It must not leak across Tax and Transport numbers, even when the person has the same phone number on both.

## 2. Classification contract

- Prefer Meta's durable provider contact ID / BSUID when present.
- Use normalized E.164 phone only as a unique fallback.
- Require the exact sender phone_number_id / Business sender account to match.
- A unique enabled tax_client label routes the conversation to Tax.
- Unknown, missing, duplicate or conflicting identity stays in manual review.
- Never classify from message text, profile name, guessed identity or a label supplied by an untrusted webhook.
- Never attach Tax messages to Transport crm_clients or crm_reservations.
- A Tax client is enrolled once; subsequent inbound messages use the saved classification.

A pure resolver was added at lib/crm/whatsapp-tax-contact-routing.ts with synthetic tests appended to tests/whatsapp-lane-routing.test.ts. It currently proves the decision logic only; it is **not yet wired to a webhook, database registry or UI**.

## 3. Tax client experience

The intended dedicated Tax inbox must show:
- Brakha Group identity/logo and a clear CLIENTE TAX label.
- Contact identity and conversation history, ordered by provider sequence/time.
- New / waiting reply / follow-up / resolved states.
- Inbound text and media references with private Tax-only document storage.
- A suggested reply drafted in the customer's language, editable by Miguel.
- A visible pending-response counter and a callback/follow-up reminder.
- Explicit owner approval before any WhatsApp response is sent.

Tax data remains outside Transport client and reservation records. A Tax-specific contact-label registry and access policy must be approved as part of the consolidated migration design before any live DDL. No tax return documents or sensitive tax details should be copied into a general Transport message record.

## 4. Calls — provider limitation and safe handling

ZapClaw's current official Coexistence documentation says voice and video calls are unsupported through the API. Therefore:
- Do not claim Copiloto receives WhatsApp call events automatically.
- Do not create fake call records from a missing webhook.
- Provide a manual **Log missed call / Call back** action in the Tax contact workflow, with callback-needed, attempted, completed and no-answer outcomes.
- A real automatic call event requires a separate provider/call integration that explicitly supports call webhooks; evaluate only after the user authorizes a provider and number change.

## 5. ZapClaw settings to configure after the receiver is implemented

Do not configure the webhook until the dedicated signed receiver route exists and passes tests.

Then, in ZapClaw:
1. Keep the existing connected Business numbers and Coexistence links unchanged.
2. Record the exact phone_number_id and display number for each connected Tax and Transport sender.
3. Configure one public HTTPS native webhook destination to the dedicated Copiloto receiver.
4. Enable message.received, message.status, and opt in to message.echo (messages sent from the WhatsApp Business app).
5. Keep account alerts enabled; ZapClaw documents account.* events as always delivered to the native webhook.
6. Store the generated signing secret only in the server environment; verify HMAC-SHA256 over the exact raw body before parsing.
7. Test delivery logs, retries, duplicate redelivery, held messages and account alerts with synthetic events before connecting live traffic.

Important provider limits:
- Coexistence does not expose voice/video calls, groups, view-once or ephemeral messages through the API.
- Messages sent from WhatsApp for Windows or WearOS do not generate the normal phone echo; Android/iOS Business App and WhatsApp Web echoes are supported when opted in.
- phone_number_id is the authoritative sender-number routing key.
- message.echo is opt-in.
- Provider contact IDs/BSUID should be preferred over phone where available; a phone may be absent for a first-touch username contact.
- A successful webhook HTTP response only acknowledges receipt; message delivery/read must come from provider status events.

## 6. Transport WhatsApp separation

Transport Business sender number routes only to Transport. The exact supported conversation ID must then map to:
- customer_inbox — passenger/customer request review.
- job_broadcast — dispatch/job offer review, never an automatic reservation or acceptance.
- needs_review — unknown, unsupported or ambiguous source.

Do not infer a dispatch offer from message text. ZapClaw Coexistence does not expose groups through the API, so group-based dispatch capture is blocked unless the provider demonstrates a supported alternative. A manual forward/share-to-Copiloto intake can be used as a safe fallback.

## 7. SMS / Muse-Amani — separate channel, still not end-to-end verified

Preserve the existing paired Samsung S26 Ultra → Muse/Amani workflow and existing number. Do not replace it with Twilio or another SMS provider.

Current code evidence:
- POST /api/crm/send validates and queues an approved draft; it does not send SMS.
- POST /api/crm/send/dispatch deliberately returns 501 phone_dispatch_not_connected.
- The repository does not contain the current paired-phone Amani worker or its authenticated callback contract.
- The old callback using an ordinary CRM user session must not be restored. A future callback needs a dedicated authenticated agent/device credential, signature, replay protection, idempotency, kill switch and owner/message scoping.
- Do not mark SMS sent or delivered without authenticated device dispatch and (for delivered) a real carrier receipt.

Issue #85 remains the investigation/continuation record for recovering the actual Muse/Amani contract. The contract must be recovered from the real agent/device workflow, not invented in Copiloto.

## 8. End-to-end acceptance sequence

1. Synthetic unit tests: sender isolation, BSUID, phone fallback, unknown/duplicate/disabled contacts, HMAC, redelivery/idempotency, sender-number routing and no body-based classification.
2. Synthetic webhook tests: inbound text, media metadata, outbound echo, delivery/read/failure status, account alerts, invalid signature, malformed/oversized payload and unknown sender.
3. Preview integration with synthetic records only; confirm Tax and Transport isolation and cross-device persistence.
4. Configure ZapClaw only after route verification; then test with an owner-controlled test contact and a separately approved test message.
5. Verify real webhook delivery logs against CRM rows and exact provider status events.
6. Recover Muse/Amani SMS bridge and verify incoming SMS, queued outbox pickup, dispatch acknowledgement, failure/retry and honest sent/delivered states with an owner-controlled test phone.
7. Verify notifications and live refresh while the CRM is open, backgrounded and reopened.
8. Rendered iPhone/desktop review, English/Spanish copy, accessibility, and Tax logo/brand check.

## 9. Current implementation status

| Work item | Status |
|---|---|
| Owner approval of one-time Tax client classification | VERIFIED |
| Pure Tax contact resolver (BSUID + phone fallback) | IMPLEMENTED; synthetic CI pending |
| Tax contact registry in cloud with owner-only RLS | NOT IMPLEMENTED; schema approval required |
| Tax-specific logo asset | NOT FOUND in current repository search; do not invent or substitute the Transport logo |
| Tax inbox UI / response workflow | NOT IMPLEMENTED |
| Manual call-back workflow | NOT IMPLEMENTED |
| Dedicated ZapClaw HMAC webhook route and persistence | NOT IMPLEMENTED |
| ZapClaw dashboard webhook settings | NOT CONFIGURED |
| WhatsApp provider E2E | NOT RUN |
| SMS/Amani authenticated bridge | BLOCKED; contract recovery in Issue #85 |
| SMS provider E2E | NOT RUN |

## 10. Safety and continuity

- No DDL/migration execution, secrets/configuration changes, account/number changes, live messages, customer contact, merge or production deployment in this work.
- Keep all work on the non-production PR branch.
- At each meaningful stage update this plan, docs/copiloto-v7-master/continuity-report-2026-11-29.md, Copilot → How This Works, Issue #87 and the active PR; re-fetch every write to verify.
- Before a chat/session ends, leave a complete handoff with exact branch/head, commits, files, test run IDs/results, implemented vs pending status, blockers and next exact step.
