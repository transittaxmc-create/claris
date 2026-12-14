# Checkpoint 71 — SMS canonical preparation and agent alignment

**Date:** 2026-12-02 18:42 UTC (rebased to main `834ba9d`)  
**Current baseline:** GitHub `main` and verified Production deployment at 19:02 UTC: `3435f62d10766cab6add1789843f2208e3275bb5`. This commit includes the P0 money lot (E2-2/E2-3/E2-4) and How It Works §69.  
**Status:** OPEN — no live messaging, no production DDL, no production deploy.

## Agent reports received through Amani/Muse

- Dixie / DeepSeek verbatim report: agent message `466de191-a597-4931-9643-9382954f3086`.
- Claude Sonnet 4.6 verbatim report: `bfd5873c-ed33-48ff-8633-8ffec4ce20ab`.
- Gemini 3.5 Flash Lite verbatim report: `654388d0-1fa9-48f9-aa9c-f8f603f39895`.
- Consolidated Amani Team 1/2: `74a3eb4c-1370-4662-a05b-9996d9934b2c`.
- Consolidated Amani Team 3/plan: `01875a17-ef4a-44d7-8b58-838980e00380`.

Grok remains unavailable pending Miguel's secure Transittax login; the canceled account must not be used. The reports are agent-reported evidence; source code and live schema are cross-checked separately.

## Baseline and corrected audit claims

- Vera reports Production READY at `6b2c0dc`, replacing `cf73ca9`; main and Production are reported aligned.
- 45 commits separate `e575f31` from `6b2c0dc`.
- On current main, `SquareTerminalSettings` appears once; the legacy `SquareConnectionPanel` is a separate second panel. The prior claim that `SquareTerminalSettings` itself appeared twice was false for current main.
- The duplicated message action blocks previously reported in `mensajes.tsx` are not present in current main.
- Current main already guards SEND BY TEXT/QUEUE when payment info is placeholder; residual money issues reported are the all-in fare/tip mismatch and unsafe demo defaults / COPY PAYMENT INFO / QR paths.
- Amani corrected an earlier mistaken sweep statement: `supabase/migrations/` exists in main. The real database blocker is unapplied schema, not missing migration files.

## Backup: data export is not yet a proven restorable backup

Amani reports an export of 12 existing tables / 161 rows with a second independent row-count check, stored in the agent's private workspace at `goals/copiloto-driver-finance-app/hidden_files/respaldo-crm-2026-12-02/`. The export manifest does not include DDL. This is a useful data snapshot, but it is **not yet a proven full restore point** until schema, constraints, indexes, RLS/policies, functions, grants and data can be restored into a disposable CRM project and independently verified.

Amani also reports 15 relations referenced by current code that do not exist in the live project (PGRST205): `crm_settings`, `crm_payment_events`, `crm_receipts`, `crm_trip_receipts`, `crm_blocks`, `crm_groups`, `crm_dispatch_requests`, `crm_message_contact_preferences`, `crm_message_provider_events`, `crm_payment_method_audit`, `crm_square_invoice_drafts`, `crm_square_invoices`, `crm_square_payments`, `crm_square_webhook_events`, `crm_trip_receipt_deliveries`.

Do not label the export restorable or open the production migration gate until a disposable restore succeeds. Keep sensitive bank-state exports private; never send secrets or personal financial records to agents unnecessarily.

## SMS schema evidence and contract conflict

Live `crm_messages` currently has 19 columns and the live migration ledger ends at `20261130172440`. The live CRM is missing required recipient, claim, provider, consent and delivery fields/tables. The exact schema discrepancy is in the preceding dispatch audit document.

Two incompatible dispatch models coexist in main's migration history and documentation:

1. HTTP attempt/lease + `crm_dispatch_requests` + `send_via='phone'`.
2. SQL claim-token/device + `crm_phone_dispatch_requests` + `send_via='muse_phone'`, consent filtering, result RPC and separate carrier-delivery receipt.

The current main HTTP route still contains direct REST claim logic for model 1. The later Samsung/Muse contract and SQL migrations describe model 2. The phone contract docs themselves differ on where the request ID is carried and the exact HMAC input. Therefore, no external watcher should be connected until Amani/Muse confirms the exact signed request, callback and durable device-ledger contract. Do not apply both migration families.

### Proposed canonical direction — pending Amani confirmation

Use the more complete claim-token/device SQL RPC model, with:
- one owner-scoped atomic claim RPC;
- a durable request replay ledger bound to request ID, device ID and request-body hash;
- strict `lane='sms_transport'` and explicit direction;
- inbound replies allowed unless opted out; outbound notices require explicit opt-in;
- test rows marked server-owned `is_test=true` and excluded in SQL from every live claim;
- separate local-send result and carrier-delivery receipt;
- no automatic retry of indeterminate sends;
- device-side durable idempotency keyed by CRM message ID, persisting the Android send result before callback retries.

This is a proposal, not an approved final contract. Amani/Muse must confirm the external watcher payload/HMAC format and recovery behavior before the route is rewritten.

## ChatGPT preparation branch — not a PR and not validated

Branch: `fix/2026-12-02-sms-rpc-canonical`.

Draft migration:
`supabase/migrations/20261202060000_crm_phone_dispatch_canonical_hardening.sql`

It currently:
- adds server-owned QA fields and a DB trigger to prevent client roles from creating/changing them;
- adds request-body hash to the claim request ledger;
- replaces the 4-argument claim RPC with a 5-argument hash-bound version;
- requires `lane='sms_transport'`, explicit `inbound|outbound` direction and explicit consent/opt-out rules;
- excludes `is_test=true` rows from live claims.

The HTTP route was restored to the exact current-main version while the external request contract is reconciled. The migration is **not** validated against PostgreSQL, not run against a disposable database, not in a PR, and not applied live. Do not merge or apply it until dependencies and the full restore/test chain are verified.

## P0 money ownership and no-overlap rule

Miguel's decision: Square stack consolidation is deferred. Bruno exclusively owns the P0 money fixes E2-2/E2-3/E2-4 on the exact main baseline. ChatGPT paused further money code edits. Preliminary reference PR #100 was closed unmerged; branch `fix/2026-12-02-crm-payment-parity` is retained as reference only and must not be merged/cherry-picked without Bruno/Amani reconciliation.

## Agent coordination message

ChatGPT sent Amani/Muse checkpoint 71:
`e1293c44-e595-4972-b090-515abbfc2ec5` (pending acknowledgement at last check).

Requested:
- Amani: watcher owner/branch/commit, polling, durable local ledger, reboot recovery, Android send and delivery callbacks; verify full schema+data restore into disposable DB.
- Bruno: report exact branch/HEAD and tests for E2-2/E2-3/E2-4; avoid parallel pushers.
- Vera: confirm Production READY commit and exact-head CI/Preview after P0 work.
- Grok: secure Transittax login only; no canceled account.

## Live channel state at last check

- SMS / Amani: `not_connected`, delivery `unknown`.
- WhatsApp / ZapClaw: `not_connected`, delivery `unknown`.
- Registered agent identities in CRM: `chatgpt` and `muse` only.
- No watcher heartbeat, no recent channel confirmation, no live SMS sent.

## Next exact actions

1. Receive Amani's response to checkpoint 71 and reconcile the actual watcher contract; do not infer acknowledgement from a pending message.
2. Prove the export can restore schema + data in a disposable CRM project, including the 15 missing relation definitions or a complete ordered migration chain.
3. Build a single canonical ordered migration set with preflight assertions; run it twice in disposable PostgreSQL/Supabase and assert idempotency, RLS/grants, owner isolation, consent, QA exclusion, replay and callback behavior.
4. Update the HTTP dispatcher to exactly match the confirmed Samsung/Muse contract; add source and disposable-Postgres regression tests.
5. Amani implements the external watcher and durable Android ledger against that exact contract.
6. Bruno finishes the exclusive P0 money branch; reconcile his exact HEAD and tests before any combined PR.
7. Exact-head CI and isolated E2E must be green. No production DDL or deploy until Miguel approves the exact migration set and window after restore proof.

## Safety / approval boundaries

No real SMS, no WhatsApp send, no payment, no production DDL, no production deploy, no secret disclosure, no client test message, and no QA rows in the live CRM were performed by this checkpoint.


## Main moved during this checkpoint — 18:37 UTC

GitHub `main` advanced from `6b2c0dc` to `834ba9d` by six commits. The new commits update the active handoff, the CRM visual CSS and the CRM Supabase admin-key diagnostic/fallback logic. They do not establish that the SMS watcher is connected or that Production has deployed this new HEAD. Vera's last Production READY report remains `6b2c0dc`; verify Vercel again before treating `834ba9d` as deployed.

The audit branch was rebased by copying the documentation onto a fresh branch based on `834ba9d`; no application source or production config was changed.


## Production deployment rechecked — 18:43 UTC

Vercel deployment history now confirms the latest Production deployment is READY:
- Deployment: `dpl_AoiZ88ZnjHrLihp7ifXhF2yVtEsu`
- Commit: `834ba9d436a2e1176909dff521f900830c047915`
- Alias: `claris-lime.vercel.app`
- State: `READY`

This confirms the latest `main` commit is published. It does **not** confirm the SMS bridge, credentials, watcher, inbound/outbound E2E or database migrations are fixed. The last documented signed ping remains blocked by the rejected CRM service key; a fresh authenticated live ping was not run during this checkpoint.


## Migration-ledger gap confirmed against the live ledger — 18:44 UTC

A direct read of `supabase_migrations.schema_migrations` for versions from 2026-11-28 onward returned only these nine applied versions:
`20261130025922`, `20261130025942`, `20261130070549`, `20261130170728`, `20261130170915`, `20261130171405`, `20261130171459`, `20261130171724`, `20261130172440`.

Therefore:
- `20261128143000_crm_lanes_and_payments.sql` (creates `crm_groups`, `crm_blocks`, `crm_settings`, adds lane/payment fields) is **not applied**.
- `20261128190000_crm_lote_p0_p4.sql` (adds further CRM fields and `crm_push_subscriptions`) is **not applied**; it explicitly depends on PC-1 above.
- Messaging migrations `20261201090000` through `20261202050000` are not applied.
- The live ledger is not a contiguous representation of all repo migration files; do not infer that a migration was applied solely because a later version exists.

The 15 missing relation names reported by Amani break down as:
- Core CRM: `crm_settings`, `crm_blocks`, `crm_groups` — defined by PC-1 but absent live.
- Messaging: `crm_dispatch_requests`, `crm_message_contact_preferences`, `crm_message_provider_events` — defined in the Dec 1/2 messaging migration set, absent live.
- Money/Square: `crm_payment_events`, `crm_square_invoice_drafts`, `crm_square_invoices`, `crm_square_payments`, `crm_square_webhook_events` — defined by separate migrations not present in the applied ledger. Square consolidation is deferred; do not apply these as part of the SMS P0.
- Receipts/audit: `crm_trip_receipts` and `crm_trip_receipt_deliveries` exist only in a review-only SQL proposal; `crm_payment_method_audit` exists only in a review-only proposal; no `CREATE TABLE public.crm_receipts` definition was found in the repository migration/proposal search.

This confirms the CRM needs a carefully scoped, dependency-ordered schema recovery plan, not a blind replay of every migration. Separate the messaging P0 chain, the core CRM PC-1/P0-P4 chain, the money audit chain and the deferred Square/receipt proposals. Test each in a disposable CRM project before considering production.


## PR #102 — canonical SMS migration proposal opened (18:43 UTC)

- Draft PR: https://github.com/transittaxmc-create/claris/pull/102
- Branch: `fix/2026-12-02-sms-rpc-canonical-main-834`
- Exact PR HEAD: `735452735e68cda77c2fbd132860a4b27f804833`
- Migration blob: `9b723996359525b0bc940ba3e6048036c99768ee`
- Vercel Preview deployment `dpl_3hbi5GgAvCuBUNPmyi8dACgh73Jd` is READY for that exact PR head. This verifies the Next.js preview build only; it does not execute the SQL migration.
- Nine source-level assertions were manually evaluated against the exact migration blob and passed. They cover service-role restriction, owner scope, request hash replay, atomic claim, QA exclusion, strict transport lane, explicit direction, consent/opt-out and server-owned QA markers.
- GitHub Actions returned no workflow run for this head at the time of the check. The source tests have therefore **not** been verified by GitHub Actions.
- No disposable PostgreSQL/Supabase migration test has run yet. PR #102 remains Draft and unmerged.

The route `app/api/crm/send/dispatch/route.ts` is intentionally unchanged in this PR because the current docs disagree on exact request ID/HMAC/body contract. Amani must confirm the watcher contract before the route can be rewritten.


## P0 money lot — independently rechecked after Bruno's production deployment

Amani/Muse reported commit `3435f62d10766cab6add1789843f2208e3275bb5`, Vercel deployment `dpl_2aEpoGp8JVX5Rz38FbUuiUR7WuEJ` READY, `/api/version` sha `3435f62`, and How It Works §69. I independently confirmed:
- GitHub `main` HEAD = `3435f62d10766cab6add1789843f2208e3275bb5`.
- Vercel Production deployment `dpl_2aEpoGp8JVX5Rz38FbUuiUR7WuEJ` = READY and serves alias `claris-lime.vercel.app`.
- Source on current main: `chargeTotal` adds `tipOf` for `fareAllIn`; visible Tip row and charge sheet `tipSum` use `tipOf`; `square-core.ts` uses `max(tip,tip_amount)`; server receipt snapshot uses the same max; TripReceiptPanel text and visual Tip row use `tipOf(reservation)`; Zelle/Venmo/Cash App/PayPal default IDs/phones are empty; How It Works includes §69 in Spanish and English.
- Amani reports local test evidence: tsc 64=64, tip harness 26/0, 10 CRM harnesses green and 13/13 checks. These agent-run details are recorded as reported, not independently executed in this chat.
- Miguel's on-device visual confirmation remains pending. Deployment READY does not mean the user has visually signed off.

Bruno was the single pusher for this lot. ChatGPT made no changes to Bruno's money files; preliminary PR #100 was closed unmerged as superseded.

## Canonical SMS PR rebased after P0

- Previous PR #102 was closed unmerged after the final source head `1b139a1a13e7569c96dd9b3c4d2a9fe57e66b773` passed the dedicated disposable PostgreSQL 16 workflow (run `46946285242`).
- Rebased Draft PR #103: https://github.com/transittaxmc-create/claris/pull/103
- Branch: `fix/2026-12-02-sms-rpc-canonical-main-3435`, based on production main `3435f62`.
- The branch carries the same canonical claim migration, source tests, PostgreSQL integration and workflow; exact-head checks must pass again after rebase.

## Current agent gap

The latest Amani/Muse messages provide Dixie’s signed model choice and Bruno’s P0 completion, but still do not provide a verifiable Samsung/Muse watcher repository/branch/commit, Android durable-ledger logs, reboot/reconnect proof or a current SMS channel heartbeat. Live channel state was last reported `not_connected`. Do not say automatic SMS is working until Amani supplies that evidence and both inbound and outbound E2E pass.


## Inbound webhook environment mismatch — confirmed by name-only Production env audit

Current main `app/api/crm/incoming/route.ts` blob `023c067c9ad87bcdcf0b953f317282042b056fe3` reads:
- `CRM_WEBHOOK_SIGNING_SECRET`
- `CRM_WEBHOOK_ACCOUNT_MAP`

A Vercel Production environment-variable listing was read with `decrypt=false`; no values were retrieved or exposed. It shows:
- Present: `CRM_WEBHOOK_SECRET` (legacy/different name)
- Missing: `CRM_WEBHOOK_SIGNING_SECRET`, `CRM_WEBHOOK_ACCOUNT_MAP`

Therefore inbound HMAC/account mapping cannot be assumed configured. The provider's webhook destination has also not been verified. Amani was asked to identify the secure source of the correct values and provide redacted proof of the provider target `https://claris-lime.vercel.app/api/crm/incoming`. No environment variable was changed; Miguel's approval is required before any Production configuration mutation.

Outbound Production has `CRM_PHONE_DISPATCH_SECRET` present in the name-only env list, but Dixie confirms `/api/crm/send` only validates/queues and does not contact the carrier. Without the Samsung/Muse watcher, this is not automatic outbound SMS.

Amani follow-up message: `c14fa893-fda0-4967-aaeb-0666537c7fbc`.

## Canonical SMS exact-head integration after rebase

PR #103 exact HEAD `4bd93062f820a02be4df7f25908057d50562cc82` passed GitHub Actions run `46946726861`:
- source-contract tests passed;
- disposable PostgreSQL 16 migration chain and integration passed;
- the canonical hardening migration is now re-applied twice in the disposable integration script to prove idempotency;
- consent is a dedicated service-role-only RPC called by the claim function before token return;
- test mode + normalized allowlist + mode/hash/device replay binding are checked before returning a claim;
- protected Shah contacts, owner/lane/direction, opt-out/opt-in, stale replay, local-send result and carrier receipt are tested.

PR #103 remains Draft. The successful disposable integration is not permission to apply migrations to the live CRM.


## Latest exact-head rerun — test/live QA separation

PR #103 current head after the stricter QA split:
- HEAD: `ccbb36a3727de111013b616f90965e678240e5fa`
- GitHub Actions run: `46947449386` — SUCCESS.
- The PostgreSQL 16 integration now marks the allowlisted test fixture `is_test=true`, proves that test mode claims only that synthetic row, and proves live mode cannot claim any `is_test=true` row.
- The migration is applied twice in the disposable database; second application succeeds with expected idempotency notices.
- Final SQL output: `canonical Samsung/Muse SMS claim integration: PASS`.

This is the first clean DB gate for the canonical claim layer. It does not prove the Android watcher, HMAC request contract, inbound provider routing, or live SMS.

## Continuity document freshness

The repository's `ACTIVE-HANDOFF.md` still states its last check was 13:45 EST and refers to earlier production commits and the old CRM-key rejection. It also explicitly says no SMS was sent and Amani owns Samsung. Treat it as stale until Amani updates it with the current `3435f62` production baseline, the webhook env-name mismatch and the current watcher state. This checkpoint is the newer evidence record; it does not silently rewrite Amani's handoff.


## Full Production messaging env preflight — 19:08 UTC (names only, no decryption)

A second Vercel listing with `decrypt=false` compared the Production environment variable names against current-main code and the documented Samsung/Muse contract.

**Present by name:**
- `CRM_WEBHOOK_SECRET` (legacy name; current incoming route reads a different name)
- `CRM_PHONE_DISPATCH_SECRET`
- `CRM_SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_CRM_SUPABASE_URL`

**Missing from Production by name:**
- Inbound CRM webhook: `CRM_WEBHOOK_SIGNING_SECRET`, `CRM_WEBHOOK_ACCOUNT_MAP`.
- Inbound ZapClaw: `ZAPCLAW_WEBHOOK_SIGNING_SECRET`, `ZAPCLAW_PHONE_NUMBER_ID`, `CRM_WEBHOOK_OWNER_ID`.
- Outbound WhatsApp: `CRM_PROVIDER_SEND_ENABLED`, `CRM_WHATSAPP_PROVIDER_SEND_ENABLED`, `ZAPCLAW_API_KEY`, `ZAPCLAW_FROM_PHONE`, `ZAPCLAW_WEBHOOK_SIGNING_SECRET`.
- Documented Samsung/Muse runtime gate: `CRM_PHONE_DISPATCH_ENABLED`, `CRM_PHONE_DISPATCH_OWNER_ID`, `CRM_PHONE_DISPATCH_DEVICE_ID`, `CRM_PHONE_DISPATCH_PHONE_NUMBER`.

Current-main source references:
- `app/api/crm/incoming/route.ts` reads `CRM_WEBHOOK_SIGNING_SECRET` + `CRM_WEBHOOK_ACCOUNT_MAP`.
- `app/api/crm/incoming/zapclaw/route.ts` reads `ZAPCLAW_WEBHOOK_SIGNING_SECRET`, `CRM_WEBHOOK_OWNER_ID` (fallback `CRM_PHONE_DISPATCH_OWNER_ID`) and `ZAPCLAW_PHONE_NUMBER_ID`.
- `app/api/crm/send/provider/route.ts` requires the WhatsApp send flags, ZapClaw API key/from phone and webhook signing secret.
- `app/api/crm/send/dispatch/route.ts` currently reads `CRM_PHONE_DISPATCH_SECRET`; it still does not contain a carrier sender or a live owner/device gate. The documented Samsung/Muse contract lists additional runtime variables.

No variable values were decrypted, displayed or changed. Amani confirmed the same missing set via its own name-only preflight. This is a concrete Production configuration blocker for inbound SMS, inbound WhatsApp and outbound WhatsApp; it is not a code test failure.

Amani/Muse report: `d22a8068-b4e9-4635-b386-063603e31fda`.

## Agent connection and watcher status — rechecked

Live `agent_channel_states` remains:
- SMS / Amani: `not_connected`, delivery `unknown`, no event/heartbeat.
- WhatsApp / ZapClaw: `not_connected`, delivery `unknown`, no event/heartbeat.

The identity registry still contains only ChatGPT and Muse as registered agents. Amani's, Dixie’s, Claude’s and Gemini’s reports are relayed through Muse; no separate Amani identity or Samsung watcher heartbeat is registered. Do not represent the relay as a live phone connection.
