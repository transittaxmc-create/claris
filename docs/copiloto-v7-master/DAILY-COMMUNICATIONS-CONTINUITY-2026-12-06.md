# Copiloto V7 — Daily communications continuity (2026-12-06)

**Owner:** Miguel Cabrera  
**Project:** Copiloto V7 CRM — `transittaxmc-create/claris`  
**Tracking:** Issue #87 (master continuity), Issue #155 (communications rebuild), Draft PR #156  
**Scope of this handoff:** all communications/SMS work and decisions reviewed for 2026-12-06, through the latest owner conversation.  
**Status:** documentary checkpoint only. This file does not authorize merge, Production deployment, database migration, provider activation, number changes, or live messaging.

## Executive summary

The CRM communications rebuild has substantial source implementation and regression coverage, but SMS is **not operational end-to-end**. Ordinary carrier SMS received by the existing mobile line ending **1400** is a separate channel from WhatsApp Business on that same visible number. The independent SMS adapter in the code is a Telnyx candidate only; it is not activated and no provider has been proven eligible to send and receive API/webhook SMS on the existing wireless line while preserving its number, SIM, carrier and voice service.

The owner explicitly narrowed the immediate remaining work to ordinary SMS and chose to defer WhatsApp setup to other assistance. WhatsApp remains separately documented as incomplete; it must not be conflated with SMS.

No live SMS was sent or received during this work. No production migration, provider activation, number/SIM/carrier/voice change, customer message, or merge was performed. Outbound sending remains fail-closed.

## Owner-confirmed channel map and boundaries

- **1400 ordinary carrier SMS:** the business mobile line's regular SMS channel; the immediate scope requested by Miguel.
- **1400 WhatsApp Business:** a separate channel, explicitly out of the current immediate SMS work.
- **8109:** Miguel's other/test line; earlier channel mapping identified it as personal WhatsApp/test origin. Do not assume it is an SMS test route until the channel is explicitly selected.
- Preserve both existing numbers, SIMs, carriers and voice services. No porting, SIM/eSIM replacement, carrier move, forwarding or voice changes.
- No customer/Mr. Shah tests. Any future tests must use owner-controlled numbers and a specifically approved channel.
- No outbound message without fresh, exact, single-use owner authorization. Authorization to implement is not authorization to send.
- Do not enable automatic replies, autonomous agent sending, scheduled sends or automatic retries.
- Tax and Transport remain separate CRM lanes.

## What was implemented in source

PR #156, titled **[Draft] Rebuild CRM communications: independent SMS + ZapClaw WhatsApp + RCS audit**, remains open, Draft and unmerged.

The branch contains:
- An independent server-side Telnyx SMS adapter candidate, including inbound signed-webhook handling and delivery-event handling.
- US phone normalization to E.164.
- Provider routing for SMS distinct from the legacy Samsung/Muse/phone-bridge path.
- Reply addressing intended to target the original inbound sender.
- Dedicated provider routes and source regression/typecheck coverage.
- Inbound quarantine behavior, with no automatic client matching, classification, reservation parsing, consent mutation, reply or downstream action.
- Signed webhook validation and sender/account allowlisting for the ZapClaw lane.
- Retirement of the generic legacy inbound webhook (HTTP 410).
- Fail-closed outbound controls: the readiness constant remains false; provider dispatch, legacy phone claim and retry paths return HTTP 423 while locked. A single-use AAL2 authorization path is drafted but not enabled or validated against an isolated database branch.

These are source-level implementation facts, not proof of live carrier/provider connectivity.

## Verification evidence and exactness

- PR #156 current recorded head at this review: `aef36548a60faa735ef1b2c8539c99ce95b99655`. This latest commit records documentation/checkpoint changes.
- The PR body still records an earlier implementation checkpoint at `94d0eeb71c47a3b0a2b5c278cf0593cafbb99221`, with GitHub Actions run `47689722725` reporting 3/3 jobs successful (SMS/WhatsApp regressions, synthetic push validation, Next.js build/typechecks).
- A later source-hardening checkpoint records commit `6d41808a0e19093a15297250358943ac4f2fb6bf` and run `47696344945`, 3/3 jobs successful, including exact ZapClaw sender-ID allowlist tests and quarantine/no-side-effect tests.
- A subsequent documentation commit is `aef36548a60faa735ef1b2c8539c99ce95b99655`. A workflow lookup for that SHA returned run `47696468255` (CRM synthetic push validation); this does **not** establish a fresh 3/3 matrix for the latest code HEAD.
- Therefore report the validated source checkpoints accurately; do not claim live end-to-end functionality or claim the latest documentation-only head has a complete new three-job certification unless a fresh exact-head check confirms it.
- An earlier Preview `https://claris-ot8402qr8-island-city.vercel.app` was READY for code SHA `94d0eeb...`, not necessarily for the latest HEAD. A safe unsigned ZapClaw webhook probe returned HTTP 503 `zapclaw_webhook_not_configured`; it did not send or persist a message.
- Preview environment audit at that checkpoint found the ZapClaw signing secret, exact sender mapping and owner ID absent from Preview. This is WhatsApp-specific, not SMS provider activation evidence.
- Earlier exact-head Vercel deployments were blocked at times by the Free plan deployment quota (HTTP 402). Do not assume a current Preview is available without a fresh read.

## SMS: what is done

1. Independent provider architecture was selected in the communications rebuild; SMS is not to rely on Amani/Muse/Samsung phone forwarding.
2. A Telnyx adapter candidate and signed inbound webhook path are present in the Draft PR.
3. SMS channel regression tests and typechecks passed at recorded implementation checkpoints.
4. Outbound remains deliberately locked pending the required authorization and external configuration gates.
5. The team has documented that provider compatibility must preserve the existing mobile line and its voice/SIM/carrier.

## SMS: what is not done / blockers

1. **Existing-line eligibility is unverified.** There is no written, line-specific confirmation that Verizon supports inbound SMS API/webhook delivery and outbound API sending using the existing 1400 wireless number as sender while retaining the same number, SIM, carrier and voice service.
2. **Telnyx is not activated.** It remains a candidate adapter, not a selected/approved live provider for this line. Prior research recorded Telnyx Hosted SMS constraints and no confirmed eligibility for the unchanged wireless line.
3. **No provider account/configuration is active for this lane.** No verified credentials, webhook endpoint, signing configuration or sender assignment for the ordinary SMS line.
4. **Database migrations are unapplied.** The draft provider/authorization migrations have not been applied to Production. Isolated Supabase branch validation was blocked pending explicit approval of the branch cost; the current plan did not provide managed branching/backups.
5. **No current live Preview/provider/device proof.** Source tests do not prove that a real carrier SMS reaches the webhook or appears in CRM.
6. **No inbound test.** No owner-controlled SMS sent to 1400 has been verified as a CRM Quarantine record.
7. **No outbound test.** No owner-controlled SMS sent from 1400 through the CRM has been completed.
8. **Outbound authorization is not ready.** `OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY=false`; do not change it to true. The AAL2/single-use authorization database path remains unvalidated in an isolated database environment.

### SMS completion sequence

1. Obtain written technical confirmation from Verizon (and only then the selected provider, if applicable) for this exact use case: API/webhook inbound and API outbound using the existing 1400 mobile number, without changing number, SIM, carrier or voice.
2. If the carrier confirms the route, select/approve the compatible provider and configure its account and webhook securely. Never put secrets in chat, GitHub or documentation.
3. Create an approved isolated Supabase validation environment or approved backup/restore procedure; validate all additive migrations there before any Production migration.
4. Obtain a current Preview for the exact implementation HEAD; verify signed inbound event acceptance and CRM Quarantine persistence.
5. Conduct a separately authorized owner-controlled inbound test to 1400 and verify the exact message/event appears in CRM.
6. Complete and validate the single-use AAL2 owner authorization path before any outbound route is enabled.
7. Conduct an individually approved owner-controlled outbound test from 1400 and verify carrier delivery plus CRM status.
8. Only then consider SMS operational. Keep automation and customer messaging disabled unless separately authorized.

## WhatsApp (deferred by owner for now; separate from SMS)

- Owner has asked to set WhatsApp aside and seek help elsewhere. Do not block the SMS-only handoff on WhatsApp.
- Latest retrieved ZapClaw setup email (2026-11-30) stated that no WhatsApp number had been connected yet and that connection required a computer session. This was not reverified in the current dashboard.
- A later Preview probe returned HTTP 503 `zapclaw_webhook_not_configured`; no signed webhook configuration was verified.
- WhatsApp number connection, exact `phone_number_id`, signing secret, sender mapping and inbound Quarantine test remain unverified.
- No WhatsApp messages were sent. Outbound remains locked.
- Do not claim WhatsApp is working based solely on Google sign-in or the presence of source code.

## RCS

RCS was scoped as a separate audit and remains disabled until its registration, provider support and end-to-end behavior are proven. No RCS activation is recorded.

## Security, deployment and database guardrails

- Keep PR #156 Draft/open/unmerged pending owner approval.
- No Production deploy or merge without explicit owner approval.
- No live DB migration until backup/restore and isolated validation gates pass.
- No secrets, passwords, signing keys or one-time codes in chat, GitHub issues/PR comments or this document.
- No number, SIM/eSIM, carrier, voice or forwarding changes.
- No real customer messages; no messages to Mr. Shah.
- Never bypass owner single-use authorization. No auto-send, retries or scheduled messages.
- Keep the outbound kill switch/readiness false.

## Current disposition

**SMS status: NOT READY / NOT OPERATIONAL.**

The software foundation is drafted and has recorded successful source-test checkpoints. The decisive blocker is external carrier/provider eligibility for the unchanged Verizon wireless line ending 1400, followed by secure provider setup, database validation, Preview/runtime verification and owner-controlled inbound/outbound tests.

**WhatsApp status: DEFERRED / NOT VERIFIED.**

**RCS status: DISABLED / NOT VERIFIED.**

**PR #156:** Draft, open, unmerged.  
**Latest recorded PR head:** `aef36548a60faa735ef1b2c8539c99ce95b99655`.  
**No Production changes, migrations, provider activation, number changes or live messages performed.**

## ÚLTIMO PASO — CONTINUIDAD

Miguel decidió pausar WhatsApp y continuar el asunto con otra ayuda. El objetivo inmediato que queda documentado es únicamente el SMS celular normal del 1400. No marcar SMS como listo: Telnyx es solo adaptador candidato; Verizon no ha confirmado por escrito API/webhook bidireccional para la línea móvil existente conservando número/SIM/carrier/voz. No hay proveedor activo, migraciones aplicadas, inbound real en CRM ni outbound real completado. Outbound sigue bloqueado por `OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY=false`. PR #156 continúa Draft/open/unmerged. Próximo paso externo: obtener confirmación técnica escrita de Verizon para la línea existente; luego configurar proveedor compatible, validar migraciones en entorno aislado, Preview exacto, prueba inbound a Quarantine y prueba outbound individual con autorización AAL2 de un solo uso. No tocar Production, números, SIM, carrier, voz ni enviar mensajes reales sin autorizaciones separadas.
