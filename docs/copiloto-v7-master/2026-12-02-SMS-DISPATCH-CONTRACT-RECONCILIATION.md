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
