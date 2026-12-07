# Secure CRM incoming webhook — remediation design checkpoint

Date: 2026-11-29  
Branch: `feat/copiloto-v7-reservation-scanner-audit`  
Status: **code and synthetic unit tests added; database remains unchanged**

## Verified security problem

The read-only audit of CRM project `mimgwleghecseoymgdug` found:
- RLS is enabled on `public.crm_messages`.
- Authenticated owner-scoped policies exist.
- `anon` has INSERT privilege and the `crm_messages_anon_insert` policy uses `WITH CHECK (true)`.
- The exact trigger and function were re-inspected read-only on 2026-11-30. `crm_messages_fill_owner` is a BEFORE INSERT SECURITY DEFINER trigger with a fixed `search_path`; it returns immediately when `NEW.user_id` is supplied, otherwise it fills the owner from a fixed owner identity. Its function ACL currently includes EXECUTE for PUBLIC, anon and authenticated. The trigger function is not changed by the current proposal; the demonstrated direct write path is the anon table INSERT grant plus the permissive anon INSERT policy. The authenticated INSERT policy separately checks `auth.uid() = user_id`. Do not alter the trigger or its function ACL without a separate compatibility test.
- The existing `app/api/crm/incoming/route.ts` checks a static `x-webhook-secret`, then writes with the publishable/session client. That protects only the application route; it does not remove direct anonymous Data API INSERT capability.

## Implemented on the non-production PR branch

- Added `lib/crm/incoming-webhook-security.ts`:
  - timestamp-bound HMAC-SHA256 over the exact raw body;
  - constant-time signature comparison;
  - five-minute clock-skew/replay window;
  - exact provider-account lookup from server-only configuration;
  - strict UUID owner validation;
  - explicit Tax versus Transport lane mapping to canonical CRM lane values;
  - allow-listed channel normalization.
- Added `tests/incoming-webhook-security.test.ts` for valid signatures, body tampering, missing/weak secrets, malformed signatures, stale/future timestamps, exact provider-account routing, invalid owners/lanes and channel allow-listing.
- Replaced the legacy incoming route's anonymous/publishable-key write path with a server-only `crmSupabaseAdmin()` writer. It requires a valid signed request, a configured provider account, an explicit owner mapping, a provider message ID and the new schema fields. It fails closed with HTTP 409 until the independent schema change is applied.
- Added `npm run test:incoming-webhook-security`.

## Required server-only configuration (not configured by this work)

- `CRM_WEBHOOK_SIGNING_SECRET`: at least 32 characters.
- `CRM_WEBHOOK_ACCOUNT_MAP`: JSON object keyed by the exact provider account ID (WhatsApp `phone_number_id` or the provider's stable account identifier), with `userId` and `lane` (`transport` or `tax`). Never accept an owner ID from the request body.
- `CRM_SUPABASE_SERVICE_ROLE_KEY`: the existing server-only CRM-specific key, scoped to the dedicated CRM project. Never expose it to browser code.
- Request headers: `x-webhook-timestamp` (Unix seconds) and `x-webhook-signature` (`sha256=<hex HMAC-SHA256(timestamp + "." + exact raw body)>`).
- Payload must include the provider account ID, stable provider message ID, sender and message body.

No secrets were configured and no real provider request was sent.

## Separate SQL proposal — review package only, not a migration and not executed

`docs/copiloto-v7-master/crm-webhook-anon-insert-remediation-proposal-2026-11-29.sql` is now a review package with read-only preflight queries, transaction guards, postflight checks and recovery instructions. It proposes:
1. Add `provider_account_id` and `external_message_id` to `crm_messages`.
2. Create an owner-scoped unique index for durable provider-event idempotency, after a duplicate preflight.
3. Drop `crm_messages_anon_insert` and revoke the anon INSERT grant.

**Important dependency:** this SQL does not add `lane`, `fn` or `direction`. Those columns are required by the route and must come from the separate Scanner/CRM schema migration. The proposal now aborts its transaction if those columns are not already present or RLS is disabled. The Scanner schema change and anonymous-write remediation must be reviewed and explicitly authorized as separate change sets.

The SQL file is deliberately outside `supabase/migrations`. The owner-fill trigger has now been inspected exactly. No trigger replacement is proposed: its current behavior is compatible with the intended explicit-owner server write and authenticated owner policy once anonymous table INSERT is removed. Its PUBLIC/anon/authenticated EXECUTE ACL remains a separate least-privilege review item; do not change it without a trigger compatibility test. The proposed change requires a fresh read-only audit and separate explicit execution approval. Preflight checks include project identity, schema/column types, RLS, exact policies and grants, trigger/function definition and ACL, duplicate event identities, existing indexes and PostgREST cache. Postflight verifies anon INSERT is gone, owner policies are unchanged, the unique index is correct, synthetic owner/lane isolation works and PostgREST recognizes the schema.

**Recovery rule:** if a transaction fails before COMMIT, PostgreSQL rolls it back. After COMMIT, do not restore anon INSERT or recreate the permissive policy. Stop provider delivery/keep the route disabled and repair forward; retain additive columns/index rather than risking data loss.

## Important limitations / next verification

- The route is schema-gated and cannot write until the new fields and canonical lane schema are independently applied.
- The five-minute HMAC timestamp window limits stale replay; durable duplicate suppression depends on the owner-scoped unique index.
- Route-level mocked Supabase tests now cover schema-not-ready/no-write, duplicate lookup and unique-race handling, server-writer absence, configured Tax/Transport owner mapping, and rejection before DB access. The exact code checkpoint passed 63/63 CRM synthetic tests.
- Code checkpoint `deb2e7d9c2b72b7b8bc19e53b2967c648cbae05a` passed CRM synthetic workflow `46328581951` (**61/61**), changed-scope TypeScript, Next.js source build, Square security `46328582017` and disposable PostgreSQL reconciliation `46328582062`. Documentation checkpoint `0c2a9e60057642f5849d1d2fc2ce99817af260bc` also passed CRM synthetic, TypeScript/build, Square security `46328702832` and PostgreSQL reconciliation `46328702808`. No preview/deployment is claimed.
- No SQL, migration, real data access, secret configuration, provider setup, deployment, PR merge, payment or customer communication occurred.

## Authorization boundary

The owner approval authorizes code, UI, validation and synthetic tests on this non-production branch and documentation updates. It does **not** authorize SQL execution, migrations, real customer data processing, deployment, PR merge or payments. Those actions remain blocked.
