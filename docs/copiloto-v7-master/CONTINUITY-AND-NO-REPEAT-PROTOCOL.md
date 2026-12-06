# Copiloto V7 — Continuity, evidence and no-repeat operating protocol

**Effective date:** 2026-12-06  
**Applies to:** Every Copiloto V7 workstream, implementation session, audit, test and handoff.  
**Canonical communications workstream:** `docs/copiloto-v7-master/communications-rebuild-2026-12-06.md`  
**Tracking:** Issue #87 (master continuity), Issue #155 (communications scope), Draft PR #156.

## 1. Mandatory end-of-block continuity

Before a conversation/context page becomes full, before ending a work block, and whenever the user asks to pause, the assistant must produce a complete copy/paste handoff titled **ÚLTIMO PASO — CONTINUIDAD**.

Every handoff must state:
1. Exact task/workstream and intended outcome.
2. Last completed action and its evidence (file/path, commit SHA, PR, CI run, Preview, migration/test/device result as applicable).
3. Current verified state, distinguishing researched, implemented, source-tested, Preview-tested and production/device-verified.
4. Work completed that must not be repeated while its evidence and underlying conditions remain unchanged.
5. Remaining work, in dependency order, with the single next action stated precisely.
6. External blockers, owner decisions or approvals required.
7. Safety boundaries still in force (no merge/deploy/live message/real customer data/production mutation without explicit approval).
8. Exact documents and repository refs that the next session must reopen first.

Never state a task is complete based only on code presence, a passing unit test, an email, a Preview, or a provider's general capability statement. Name the exact acceptance evidence still missing.

## 2. Mandatory resume / wait / re-check procedure

At the start of every resumed work block:
1. Reopen this protocol and the workstream's canonical continuity document.
2. Reopen the current `START-HERE`, `CURRENT-STATE` and `AGENT-HANDOFF` documents if they exist on the active branch/default branch. If a path is missing or inaccessible, report that fact; do not invent its contents or substitute an assumed version.
3. Re-fetch the active PR/branch head, latest relevant comments, exact-head CI, and any external gate whose state may have changed.
4. Compare current state with the last handoff. Reuse prior evidence only when commit/configuration/provider/account/number/device/database state is unchanged and the evidence still applies.
5. If a required external event has not happened (carrier reply, account setup, quota reset, owner action, database test environment), mark the work as **WAITING** with the exact trigger. On resume, check whether that trigger occurred before doing more work.
6. Continue at the first uncompleted dependency. Do not restart completed audits or repeat successful tests without a reason.

## 3. Evidence ledger and no-repeat rule

For each workstream maintain a chronological ledger containing:
- Date/time and workstream.
- Source branch and exact commit.
- Changed files and commit/PR references.
- Tests run, exact command/workflow/run ID, tested SHA and result.
- Preview URL and deployed SHA, clearly distinguishing Preview from Production.
- Database migration status and environment used.
- Provider/account/number/device configuration status (never store secrets).
- Physical test result and the test devices/numbers involved, without exposing full numbers.
- Blockers, owner decisions, and next action.

Use these state labels consistently:
- **RESEARCHED** — public/provider/account information reviewed.
- **IMPLEMENTED** — code/config draft exists.
- **SOURCE-TESTED** — tests/build pass for an exact SHA.
- **PREVIEW-VERIFIED** — exact SHA deployed and relevant runtime paths tested in Preview.
- **LIVE/DEVICE-VERIFIED** — provider callbacks and physical device tests completed with explicit owner authorization.
- **BLOCKED** — a named external dependency prevents the next gate.
- **WAITING** — a specific event or owner action is pending.

A successful check is not repeated just to recreate activity. Reopen it only if its source SHA, relevant configuration, account/provider state, environment, dependency, or acceptance criteria changed; if evidence is stale/ambiguous; or if a new failure contradicts it. Record why it was reopened.

## 4. Communications workstream — current resume target

The goal is not merely to have API routes in source. The goal is for inbound SMS and WhatsApp messages sent to the owner's existing lines to be received by the provider, authenticated, persisted into the existing CRM inbox, visibly quarantined for owner review, and monitored with provider identity, sender, recipient, channel, timestamps and event/delivery state.

Current repository evidence recorded in PR #156 and its canonical workstream document:
- PR #156 is Draft/open/unmerged; no Production changes.
- Outbound is intentionally hard-locked. Do not enable or send anything.
- The generic legacy inbound route is retired; do not reactivate the Samsung/Muse/Amani path.
- Dedicated Telnyx SMS and ZapClaw WhatsApp inbound adapters are source code, not proof of live connectivity. They require provider account/number/webhook configuration and exact runtime verification.
- The two existing wireless numbers must remain unchanged; do not port, replace, change SIM, carrier or voice service.
- Provider eligibility for the existing AT&T and Verizon wireless lines has not been established. Do not claim the current lines can be API-hosted until written, line-specific confirmation exists.
- Supabase migrations for provider events and authorization have not been applied; no Production database mutation.
- Current-head Preview is blocked by the recorded Vercel Free deployment quota (HTTP 402); older Preview builds do not prove current source runtime.
- ZapClaw account onboarding email evidence (2026-11-28 and 2026-11-30) says no WhatsApp number was connected and the connection flow must be completed from a computer. Google sign-in confirmation is not proof that a WhatsApp number is connected. Recheck account state before relying on this evidence.

### Immediate next action — inbound detection

Continue with **inbound connectivity only**, keeping outbound locked:
1. WhatsApp: verify the ZapClaw Numbers/account page state and complete the computer-based WhatsApp Business connection only through the owner's authenticated session; confirm exact existing sender identity and inbound webhook configuration. Do not paste credentials, one-time codes or secrets into chat/issues. Do not change number/account mode without reviewing the effect and obtaining approval.
2. SMS: obtain written carrier/provider confirmation for each existing wireless line that inbound SMS can be delivered to a server webhook/API while preserving number, SIM, carrier and voice. Do not repeat generic provider research already documented; pursue the exact carrier account support response.
3. Once either provider is genuinely configured, install only required server-side credentials through the secure provider/Vercel settings workflow, deploy the exact reviewed source to Preview when quota permits, and send **no outbound test**. Validate inbound-only signed webhook delivery using an owner-controlled test message, then verify it appears in CRM Quarantine with correct sender, recipient, channel, provider event ID and timestamp, with no client matching, consent mutation, auto-reply, reservation parsing or other side effects.
4. Record each channel separately. Do not declare SMS or WhatsApp operational until inbound physical/device-to-CRM evidence passes. Outbound remains separately locked until its single-use owner authorization gate is validated and explicitly approved.

## 5. Non-negotiable safety rules

- Nothing leaves either protected number without a specific, one-time owner authorization.
- Inbound messages remain quarantined until owner review.
- No agent, workflow, schedule, callback or retry may self-authorize.
- Never send tests to customers or third parties; use only owner-controlled numbers and explicit per-test authorization.
- Never expose secrets, API keys, passwords, recovery codes or one-time codes in chat, source, issues or logs.
- No merge, Production deployment, live messaging, number/SIM/carrier/voice change, paid resource, or Production migration without explicit owner approval.
- Keep Tax and Transport business lanes separate.
- Do not claim Gateway receipt without a verifiable message ID/receipt.

## 6. Required handoff format

Every work block ends with:

**ÚLTIMO PASO — CONTINUIDAD**
- Workstream:
- Current branch / PR / exact HEAD:
- Last completed step + evidence:
- Checks already passed (do not repeat unless trigger changes):
- Current status (RESEARCHED / IMPLEMENTED / SOURCE-TESTED / PREVIEW-VERIFIED / LIVE/DEVICE-VERIFIED / BLOCKED / WAITING):
- Outstanding blockers:
- Exact next action:
- Documents to reopen first:
- Safety gates that remain locked:

This protocol is mandatory across all Copiloto V7 workstreams and must be linked from the master continuity issue and relevant workstream handoffs.
