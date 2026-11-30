# Secure CRM incoming webhook — remediation design checkpoint

Date: 2026-11-29  
Branch: `feat/copiloto-v7-reservation-scanner-audit`  
Status: **code and synthetic unit tests added; database remains unchanged**

## Verified security problem

The read-only audit of CRM project `mimgwleghecseoymgdug` found:
- RLS is enabled on `public.crm_messages`.
- Authenticated owner-scoped policies exist.
- `anon` has INSERT privilege and the `crm_messages_anon_insert` policy uses `WITH CHECK (true)`.
- The owner-fill SECURITY DEFINER trigger leaves a caller-supplied `user_id` unchanged and fills an omitted owner from a hard-coded identity.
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

## Separate SQL proposal — not a migration and not executed

`docs/copiloto-v7-master/crm-webhook-anon-insert-remediation-proposal-2026-11-29.sql` proposes:
1. Add `provider_account_id` and `external_message_id` to `crm_messages`.
2. Create an owner-scoped unique index for durable provider-event idempotency, after a duplicate preflight.
3. Drop `crm_messages_anon_insert` and revoke the anon INSERT grant.

The SQL file is deliberately outside `supabase/migrations`. The owner-fill trigger is not changed because its exact live function body must be re-inspected before a safe replacement can be authored. The proposed change requires a fresh read-only audit and separate explicit execution approval.

## Important limitations / next verification

- The route is schema-gated and cannot write until the new fields and canonical lane schema are independently applied.
- The five-minute HMAC timestamp window limits stale replay; durable duplicate suppression depends on the owner-scoped unique index.
- Unit tests cover the security helpers. Route-level tests with mocked Supabase admin client, schema-not-ready behavior, duplicate race handling and cross-lane owner isolation are still required.
- Exact-head `1ff5c3d1f661eaf61098d8fbc133a9ffd2c43fca` passed CRM synthetic workflow `46327721920` (**51/51**), Next.js source build and changed-scope TypeScript. Square security `46327721916` and disposable PostgreSQL reconciliation `46327721951` also succeeded. Vercel remains rate-limited; no preview/deployment is claimed.
- No SQL, migration, real data access, secret configuration, provider setup, deployment, PR merge, payment or customer communication occurred.

## Authorization boundary

The owner approval authorizes code, UI, validation and synthetic tests on this non-production branch and documentation updates. It does **not** authorize SQL execution, migrations, real customer data processing, deployment, PR merge or payments. Those actions remain blocked.
