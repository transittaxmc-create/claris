# Copiloto V7 — ACTIVE HANDOFF / NEXT SESSION

**Last checked:** 2026-12-02, about 11:25 AM EST. Read this block first. Do not repeat the SMS investigation below unless the live probe result changes.

## Work split — 2026-12-02 13:10 EST

Miguel asked the agents to share one channel. There is no live wire between Grok, ChatGPT, Amani and Gemini. Selecting a name in the Amani panel does not call that model. The eight Agent Gateway tables still cannot be written. This file is the channel. The same split is visible in Copiloto → CRM → Amani → Follow-up → TEAM BOARD.

| Who | Job | Do not |
|---|---|---|
| ChatGPT | Investigate the inbox and the 503 `crm_api_key_rejected`. Report only new evidence. | Edit Trip Detail. Send an SMS. Use the finance key. |
| Amani | Check the Samsung. Muse must be open. The SIM is **9342081400**. | Rewrite screens. Send before the key is accepted and Miguel approves the one test. |
| Grok | Apply the CRM visual correction: one navy/yellow environment on Today, Clients, Bookings, Agenda, Charges, Trip Detail and the receipt. | Touch inbox logic while ChatGPT owns it. Touch the books. |
| Gemini | Accounting assistant only. | This SMS job and the CRM visual job. |

## Shared conclusion — how the message channel works

Do not reopen this unless a live probe disagrees.

1. Replace `CRM_SUPABASE_SERVICE_ROLE_KEY` with the service role of project `mimgwleghecseoymgdug`.
2. Redeploy. A signed ping must stop returning 503.
3. If `crm_dispatch_requests` is still missing, create that one table. A ping then returns `unsupported_action`, not 502.
4. Muse open on the Samsung, same HMAC secret, number **9342081400**.
5. Miguel taps Approve & Queue. One test only, to **9342008109**.
6. The reply comes back through that same phone. It is not sent by Twilio.

## Shared conclusion — CRM screens

The five working tabs already share one system. Trip Detail and the receipt use a second blue palette. Grok unifies them when not blocked by the inbox files. No white theme. No accounting changes.

## Current job — SMS in and out

Miguel wants messages to enter and leave Copiloto using only these numbers:

- Copiloto / business SIM: **9342081400**
- Test customer: **9342008109**

No Twilio. No new number. No SMS has been sent. Do not send one until the database key works and Miguel approves that exact test.

## VERIFIED live, 2026-12-02

- Production app: https://claris-lime.vercel.app
- Production commit: `cf73ca9` (`Try the existing service role when the CRM key is rejected.`). Deployment `dpl_C9pRK6gFkTtpfyganp4TbL6uMMC2` is READY.
- Signed `POST /api/crm/send/dispatch` with action `ping`: **503** `crm_api_key_rejected`.
- Unsigned call to the same route: **401** `invalid_dispatch_signature`. The Samsung HMAC secret is loaded. That is not the failure.
- CRM host is pinned to `mimgwleghecseoymgdug.supabase.co`. The finance database was not used.
- Both stored keys were tried against that host and both were rejected: `CRM_SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Their values cannot be read from Vercel. They sit in an integration secret store (`decrypted: false`).
- The reservation screen build break (two price panels not wrapped) is fixed in `29f3d7a` and is in this production build.

## BLOCKED — one owner action

**OWNER ACTION:** paste the Copiloto project service role, from Supabase → project ending `mimgwleghecseoymgdug` → Settings → API. Not the finance key. Put it only in `CRM_SUPABASE_SERVICE_ROLE_KEY` for production and preview, then redeploy. Do not print the key in git, docs, or chat logs.

Until that key is accepted, nothing else in the SMS path can be proven.

## What is already done — do not redo

1. `CRM_PHONE_DISPATCH_SECRET` exists on production. Unsigned requests return 401.
2. `CRM_SUPABASE_SERVICE_ROLE_KEY` is targeted at production and preview. The value is present and rejected.
3. `lib/crm/supabase-admin.ts` keeps the CRM hostname pin and, only if the CRM key is rejected, tries the existing service role against that same host. It does not switch databases.
4. `app/api/crm/send/dispatch/route.ts` no longer dies only because `crm_dispatch_requests` is missing. A missing ledger continues. An invalid API key returns `crm_api_key_rejected`. Do not claim a real queued message while testing. A signed `ping` is enough.
5. The earlier 502 `dispatch_idempotency_unavailable` was this same invalid key. The detail was `Invalid API key`. That detail was removed from the public response.
6. Approve still must be tapped by Miguel. Nothing auto-sends.

## The eight Agent Gateway tables

These exist in the CRM project and are the "eight agents / prepared messages" inside Copiloto:

`agent_approvals`, `agent_channel_states`, `agent_events`, `agent_identities`, `agent_messages`, `agent_project_state`, `agent_tasks`, `bank_state`.

RLS is on and there are no policies, so the app cannot read or write them. They cannot carry this handoff until a valid CRM service role exists. Use this file, not those tables.

## Next single task

Replace `CRM_SUPABASE_SERVICE_ROLE_KEY` with the real Copiloto service role, redeploy, then signed-ping `/api/crm/send/dispatch`. Expected after a good key: not 503. If the ledger table is still absent, the route continues and returns `unsupported_action` for `ping`. Only then connect Muse on the Samsung and send one test from **9342081400** to **9342008109**.

## Older handoff

The Square / PR #94 notes below are history. They are not the current job.

---



## Target
Finish PR #94 Preview validation and Square Terminal receipt verification without merge, Production deployment, live payments, MFA bypass, or real customer data.

## Verified current state
- PR #94: https://github.com/transittaxmc-create/claris/pull/94 — OPEN, DRAFT, NOT MERGED.
- Branch: `fix/copiloto-v7-ios-receipt-print`; checkpoint HEAD `a2c4f053f70916a02a25c833e8f8b677d80d8f8c`.
- CI: success was observed on earlier docs commit `f01248ff...`; no workflow run was returned for latest checkpoint SHA. Do not claim latest CI passed.
- Existing READY Preview `dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r`: https://copiloto-v7-review-gn2pntam1-island-city.vercel.app, commit `aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1`. Older, NOT verified for blank-demo correction.
- Preview deployment attempted for current branch; Vercel returned HTTP 402 `api-deployments-free-per-day`, over 100/day, retryAfter 86400. No billing change, upgrade, bypass, or Production action.

## Implemented in PR (code exists, not all E2E tested)
Square integration: owner-bound OAuth/CSRF, encrypted server-side tokens, owner RLS, MFA/AAL2 guards, Sandbox checkout and server fare calculations, idempotency/concurrency guards, settlement verification, stateless webhook, device pairing endpoints, print/reprint receipt actions, Settings readiness UI, synthetic tests and additive migrations.

## Not complete
- Deploy and validate blank-demo fix in current Preview.
- E2E owner MFA/AAL2 receipt test.
- Square Sandbox OAuth/app credentials and completed Sandbox payment.
- Hardware pairing and physical print.
- Final security gate, approval/merge, Production.

## Next actions — do not redo earlier investigation
1. Verify live PR HEAD, CI on exact SHA, and Vercel quota/deployments.
2. Deploy exact HEAD to Preview only if quota permits. Confirm deployed commit.
3. Signed-out synthetic `?demo=trip-detail` verification, confirm no cloud side effects.
4. Then owner-side MFA/AAL2, Sandbox/device, single controlled receipt attempt; avoid retries if uncertain.
5. Update this handoff first, then history and How This Works. Label findings VERIFIED / NOT VERIFIED / BLOCKED / OWNER ACTION. Each session must deliver a tangible change/evidence, not repeat summaries.

This handoff is authoritative current status; historical docs are background and may be superseded. Verify before claiming.


## Updated checkpoint — 2026-11-30 (current-session verification)
- PR #94 remains OPEN/DRAFT/not merged; current verified HEAD before this documentation update: e86bb60d762c85365b56d55a76422cfd5402fcd3.
- GitHub Actions run 620, workflow "CRM synthetic push validation", completed SUCCESS on that exact SHA. This is not an E2E UI or physical receipt test.
- Existing review Preview deployment dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r remains READY but its verified source SHA is aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1, older than current branch HEAD. Do NOT use it as proof of current UI changes.
- Recent Vercel bot comments still report HTTP 402 daily deployment quota (api-deployments-free-per-day; retry after 24h) for the review deployment. No upgrade, billing change, merge or Production action authorized.
- Finish sequence only: (1) deploy current SHA to Preview when quota allows, (2) validate signed-out Trip Detail demo, (3) owner session/MFA-AAL2 Square Sandbox OAuth, (4) payment completion verification, (5) Terminal receipt action and physical print. Capture each result. Do not claim test success before observing it.
- Continuity constraint: ChatGPT cannot reliably detect context-window exhaustion or autonomously create/switch to a new chat at that threshold. At each substantial work checkpoint, update this handoff and explicitly provide the exact resume instruction. No re-investigation unless state changed.
