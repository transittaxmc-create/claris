# Copiloto V7 — Incoming SMS Webhook Security Checkpoint
Date: 2026-11-29 (latest evidence recorded 2026-11-30)
Branch: `audit/copiloto-v7-incoming-webhook-security`
Draft PR: https://github.com/transittaxmc-create/claris/pull/90
Base production reference: `7af8fadd49440b693d18531478068e816e27b90a`
CRM Supabase project: `mimgwleghecseoymgdug`
Tracking: GitHub Issue #87

## Scope and safety
Branch-only implementation and documentation checkpoint. No production deployment, production code change, database schema/grant change, secret mutation, real phone/provider call, customer-data operation, or customer communication occurred. PR #90 remains Draft and unmerged. Do not restore anonymous INSERT on `crm_messages`. Do not modify `app/api/crm/send/dispatch/route.ts`; do not merge PR #89. Transport and Tax remain separate.

## Verified production source before branch changes
At production reference SHA:
- `app/api/crm/incoming/route.ts` checked `x-webhook-secret`, parsed a flexible JSON body, then called `crmSupabaseServer()` and inserted a pending message.
- `lib/crm/supabase-server.ts` creates a cookie/session Supabase SSR client using the CRM public publishable key. An external phone-forwarding request normally has no browser Supabase session.
- Live `crm_messages` RLS denies anonymous INSERT; authenticated INSERT requires `auth.uid() = user_id`.
- `crm_messages.user_id` is UUID NOT NULL with no default.
- The existing `crm_messages_fill_owner()` trigger remains attached; it is SECURITY DEFINER with `search_path public,auth`. When `NEW.user_id` is NULL, it looks up the fixed owner via hard-coded email `transittax.mc@gmail.com`; when user_id is already non-null, it leaves it unchanged. Direct EXECUTE on the trigger function remains revoked from PUBLIC/anon/authenticated.
- Table INSERT grants: anon=false, authenticated=true, service_role=true. Trigger does not grant INSERT privileges or authenticate an external caller.
- No provider event ID/idempotency unique index exists. Historical four HTTP 200 messages predate the anon INSERT revocation and do not prove current operation.

## Vercel environment audit (metadata only; secrets not decrypted)
Project `claris` / `prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW`:
- `CRM_WEBHOOK_SECRET`: Production configured; Vercel metadata reports `readable-secret`. Do not retrieve or print its value. Remediation/rotation requires a controlled approved procedure.
- `CRM_SUPABASE_SERVICE_ROLE_KEY`: Preview only; not configured for Production. Value was not decrypted or validated.
- Generic `SUPABASE_SERVICE_ROLE_KEY` is used by legacy finance routes/scripts. Never reuse it for CRM; CRM project `mimgwleghecseoymgdug` is a separate trust boundary.
- `NEXT_PUBLIC_CRM_SUPABASE_URL` and `NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY` are public credentials and are not privileged insert credentials.
- No environment variable was created, edited, decrypted, or deleted.

## Branch-only implementation
Files added/changed:
- `lib/crm/incoming-validation.ts`: strict allowlist for `channel`, `from`, `fromName`, `body`; accepts SMS only; rejects `wa1`/`wa2` and unknown fields including `user_id`/owner; normalizes US phone digits; bounds message to 4,000 chars and name to 120 chars.
- `lib/crm/incoming-insert.ts`: imports `server-only`; creates Supabase client internally and exports only `insertIncomingSms`; requires `CRM_SUPABASE_SERVICE_ROLE_KEY`; checks configured URL origin equals exactly `https://mimgwleghecseoymgdug.supabase.co`; inserts only one pending `crm_messages` row; intentionally omits `user_id` so the reviewed fixed-owner trigger assigns Transport owner. Does not export the client.
- `app/api/crm/incoming/route.ts`: SMS intake for messages arriving on Miguel's own phone. Twilio excluded; ZapClaw WhatsApp remains a separate lane. Uses constant-time `CRM_WEBHOOK_SECRET` comparison and requires at least 32 characters; requires JSON content type; caps streamed request body at 16 KiB; rejects malformed JSON and invalid payload; returns generic database/configuration errors.
- `tests/crm-incoming-validation.test.ts`: six synthetic unit tests for valid SMS normalization, default SMS channel, WhatsApp rejection, owner/user_id field rejection, invalid phone/body/field lengths, and malformed types/shapes.
- `package.json`: `test:crm-incoming` script.
- `.github/workflows/crm-push-tests.yml`: updated path filters and added an incoming-SMS test job plus a scoped TypeScript check (`pnpm exec tsc --noEmit --project tsconfig.incoming-webhook.json`) before the source build.
- `tsconfig.incoming-webhook.json`: isolates TypeScript validation to the incoming route, insert helper, payload validator, reservation parser, and incoming payload tests; enables `.ts` import extensions for Node's strip-types test files.

### Important security limits
- The helper uses Supabase `service_role`, which bypasses RLS. Application code narrows access to one server-only insert function, but this is not equivalent to a database-enforced least-privilege role. A restricted database role/RPC remains preferable and must be evaluated.
- Production has no verified CRM-specific privileged credential. The route must fail closed in Production until Miguel explicitly approves any Production credential configuration.
- Preview credential value was not decrypted or tested; no Preview deployment exists.
- No idempotency, replay protection, timestamp/nonce validation, rate limiting, audit-event schema, or cross-account runtime test is implemented.
- No schema migration, unique index, or database policy change is included.
- Route unit tests do not test authentication middleware, HTTP body streaming, Supabase insertion, trigger ownership, or database failure paths.

## Validation evidence (latest GitHub Actions run: 2026-11-30)

Run: [GitHub Actions #46346953147](https://github.com/transittaxmc-create/claris/actions/runs/46346953147) on PR head `39d1d7f3cc9dc4a06ab832150401438ac7d8d0f0`.

- **Synthetic incoming SMS validation: PASS.** Node.js 24 job completed successfully.
- **Existing synthetic push validation: PASS.** Node.js 24 job completed successfully; this is a separate regression suite.
- **Scoped TypeScript validation: PASS.** `pnpm exec tsc --noEmit --project tsconfig.incoming-webhook.json` completed successfully for the incoming webhook source dependency set.
- **Next.js source build: PASS.** `pnpm run build` completed successfully with no production credentials.
- The earlier unscoped `pnpm exec tsc --noEmit` check failed with numerous existing errors across unrelated Claris modules (including legacy finance, trip, reconciliation, and AI-chat code) and two test-file extension diagnostics. The scoped config was added to avoid treating unrelated application debt as a webhook failure. The broader project type errors remain unaddressed and outside PR #90.
- Vercel Preview checks remain blocked by `build-rate-limit` (GitHub status said retry in 24 hours). No Preview deployment exists. Therefore no Preview HTTP request or Supabase synthetic insert/trigger verification has been performed.
- No database insert was made. No real phone/provider call, production deployment, schema/grant change, or secret mutation occurred.


## Decisions retained from Miguel
1. This endpoint is exclusively for SMS arriving on Miguel's own phone.
2. Twilio is excluded.
3. ZapClaw is WhatsApp-only and remains on a separate lane; never route it through this endpoint.
4. Authenticate using the existing server-side `CRM_WEBHOOK_SECRET` header contract. No invented Twilio/Meta signature flow.
5. Never accept owner/user_id/tenant/business/account identity from request data. Omit user_id and verify the existing trigger assigns the intended Transport owner.
6. Idempotency/deduplication is a separate schema proposal requiring Miguel's explicit approval. Do not add columns, indexes, migrations, or dedupe behavior without that approval.
7. No merge or production deployment without Miguel's approval.

## Next steps
- After Vercel's stated 24-hour deployment rate-limit window has elapsed, re-check status before attempting a single Preview deployment. Do not repeatedly submit builds while blocked.
- Before any Preview integration attempt, inspect the route and helper behavior and ensure the Preview-only CRM credential is configured safely; never decrypt, print, or copy secrets into logs/chat. Use only synthetic payloads.
- If Preview is available, verify authentication rejection, valid synthetic SMS acceptance, exact CRM project, no sender-supplied owner, and database trigger assignment to the intended Transport owner. Confirm the resulting row without using real customer data.
- Review a database-enforced restricted role/RPC alternative to service_role before considering production readiness.
- Add route-level tests for secret rejection, missing config, content type, body cap, and generic DB failure, using mocks rather than real customer data.
- Assess replay/idempotency and rate limiting as separate design decisions; obtain Miguel's explicit approval before schema work.
- Address the Production `CRM_WEBHOOK_SECRET` readable-secret warning only through an approved controlled process.
- Update Issue #87 and this manual with every verified result. Keep security certification pending until all gates pass and Miguel confirms phone behavior.


## Vercel Preview authorization and deployment — verified 2026-11-30
- Miguel approved the Preview-only deployment and completed Vercel's one-time team authorization for team `islandCity` (`team_rzqxayvi3E994GB9CwaROebu`). The previous 403 authorization blocker is resolved for this connection.
- Project: `claris` / `prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW`.
- Preview deployment: `dpl_8jYm4hR4La2P9GRccdPFBBvTLYFC`.
- State: **READY**; target explicitly verified as **preview** using Vercel's preview deployment view.
- Branch: `audit/copiloto-v7-incoming-webhook-security`.
- Commit: `4ed9dca93cf7bdc8f181a15e7cfc5a0d40ac2d76`.
- Preview URL: https://claris-5qhy14d5k-island-city.vercel.app
- Branch URL: https://claris-git-audit-copiloto-v7-incoming-webhoo-5f7524-island-city.vercel.app
- Inspector: https://vercel.com/island-city/claris/8jYm4hR4La2P9GRccdPFBBvTLYFC
- Production was not deployed, promoted, or modified. Production remains on its prior deployment. PR #90 remains Draft and unmerged.
- This confirms the Preview build/deployment only. It does **not** prove the CRM UI has been visually reviewed on Miguel's iPhone, nor does it prove the incoming SMS route, Preview Supabase credential, trigger ownership, or database insertion works. No HTTP request or database insert was made as part of this deployment verification.
- Next: Miguel opens the Preview on his iPhone for visual review; then conduct synthetic-only HTTP/Supabase integration checks after reviewing Preview configuration safely. Keep security certification pending.
