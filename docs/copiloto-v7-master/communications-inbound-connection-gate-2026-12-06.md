# Copiloto V7 — Inbound provider connection gate

**Checked:** 2026-12-06  
**Workstream:** Communications rebuild  
**Tracking:** Issue #87 / #155; Draft PR #156  
**Protocol:** `docs/copiloto-v7-master/CONTINUITY-AND-NO-REPEAT-PROTOCOL.md`

## Current objective

Prove that inbound messages sent to the owner's existing numbers are delivered to the provider webhook and appear in the existing Copiloto CRM inbox under Quarantine. This gate is inbound-only. Outbound remains hard-locked.

## Latest ZapClaw account evidence

The connected Gmail mailbox was searched for messages from `noreply@zapclaw.app` dated after 2026-11-30. One matching thread was found; no later ZapClaw connection-success email was present in that search.

- Subject: **No WhatsApp number connected yet**
- Date: 2026-11-30 14:06 UTC
- Thread ID: `1a22cc6f1d43dff6`
- The email states the number connection stopped before completion and that no WhatsApp number was connected.
- It says connection currently works only from a computer, not a phone.
- It identifies common blockers: Facebook account without two-factor authentication; choosing the wrong Meta flow; a number still connected to another platform.
- It instructs the owner to connect from the ZapClaw Numbers page on a computer.
- Connection URL from the email: https://app.zapclaw.app/whatsapp/connect?src=activation_d3

A Google sign-in confirmation is not evidence of a connected WhatsApp Business number. No credentials, verification codes or account settings were changed during this check. No number was connected by this audit.

## Exact next action — owner computer session required

1. On a computer, the owner opens the ZapClaw connection URL above and signs in directly to the owner's account.
2. Inspect the Numbers page and current connection state before changing anything.
3. If the Meta flow offers choices, select **Connect a WhatsApp Business app** (not **Create a WhatsApp Business account**) and verify that Meta shows the existing WhatsApp Business profile.
4. Stop if Meta proposes an unexpected number, a new account, or an SMS/voice verification step that would alter the existing number/account workflow. Do not disconnect another platform, switch coexistence mode, or change the number without a separate impact review and owner approval.
5. Once the account UI confirms the existing number is connected, record the non-secret sender/account identifiers and webhook configuration status. Do not paste API keys, passwords, recovery codes or one-time codes into chat or GitHub.
6. Then configure/verify the signed inbound webhook through secure provider settings. Only after Preview is available, run an inbound-only test from an owner-controlled device and verify that CRM Quarantine stores the message with correct channel, sender, recipient, provider event ID and timestamp, with no automatic matching, classification, consent mutation, reply, reservation parsing or other downstream action.

## SMS inbound gate remains separate

The current code contains a Telnyx inbound adapter, but no provider route is certified for the existing AT&T and Verizon wireless lines. Public research already recorded in the canonical communications document does not establish inbound webhook/API support for these exact existing mobile lines while preserving number, SIM, carrier and voice.

Next SMS action: obtain written, line-specific carrier/provider confirmation for inbound SMS webhook/API delivery under the unchanged-number/voice/SIM/carrier constraint. Do not repeat generic provider research. Do not create or activate a provider account, port a number, or change voice/SIM/carrier.

## Verified state

- ZapClaw number connection: **NOT CONNECTED according to latest retrieved setup email; current dashboard not yet rechecked**.
- ZapClaw inbound webhook delivery to CRM: **NOT VERIFIED**.
- Telnyx existing-number inbound eligibility: **NOT VERIFIED**.
- CRM source quarantine behavior: implemented and source-tested on previously recorded exact source SHA; this does not prove live provider connectivity.
- Vercel current-head Preview: previously blocked by Free deployment quota HTTP 402; recheck only when a provider is ready for safe Preview validation.
- Supabase provider migrations: not applied; no Production database changes.
- Outbound: hard-locked. No live messages sent.

## Handoff

**ÚLTIMO PASO — CONTINUIDAD:** Rechecked ZapClaw Gmail evidence on 2026-12-06. Latest matching email (2026-11-30, thread `1a22cc6f1d43dff6`) still says no WhatsApp number is connected and instructs setup from a computer. No later connection-success email was found. The next required action is an owner-authenticated computer session on the ZapClaw Numbers page; do not claim WhatsApp inbound works until the existing number and signed webhook are verified and an inbound-only owner-controlled test appears in CRM Quarantine. SMS remains blocked pending written per-line inbound API/webhook eligibility for the unchanged existing wireless numbers. Keep outbound locked.
