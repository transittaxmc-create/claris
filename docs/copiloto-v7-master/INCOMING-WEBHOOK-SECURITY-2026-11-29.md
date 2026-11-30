# Copiloto V7 — Incoming Webhook Security Checkpoint
Date: 2026-11-29
Branch: `audit/copiloto-v7-incoming-webhook-security`
Base production reference: `7af8fadd49440b693d18531478068e816e27b90a`
CRM Supabase project: `mimgwleghecseoymgdug`
Tracking: GitHub Issue #87

## Scope and safety
This is an evidence checkpoint and documentation correction only. No production code, database schema, grants, secrets, customer data, customer messages, provider calls, or deployment were changed. Do not restore anonymous INSERT on `crm_messages`. Do not modify `app/api/crm/send/dispatch/route.ts`; do not merge PR #89. Transport and Tax remain separate.

## Verified production source
At the production reference SHA:
- `app/api/crm/incoming/route.ts` checks `x-webhook-secret`, parses a flexible JSON body, then calls `crmSupabaseServer()` and inserts a pending message.
- `lib/crm/supabase-server.ts` creates a cookie/session Supabase SSR client using the CRM public publishable key. An external provider request normally has no browser Supabase session.
- The route does not currently enforce a bounded raw request body, strict content type/schema, provider-native signature, replay protection, idempotency, explicit server-configured owner, or generic database error responses.
- The route maps sms/wa1/wa2 to SMS/WhatsApp and parses message text for reservation fields.

## Live database evidence (read-only)
Project `mimgwleghecseoymgdug`:
- `crm_messages.user_id`: UUID NOT NULL, no default.
- Current four RLS policies are owner-scoped. SELECT and DELETE require `auth.uid() = user_id`; INSERT requires it in WITH CHECK; UPDATE requires it in USING and WITH CHECK.
- Table INSERT privilege: anon=false, authenticated=true, service_role=true.
- No provider event ID or idempotency unique index exists. Existing indexes are primary key id, partial client_id, and (user_id,status,created_at DESC).
- `crm_messages_fill_owner()` remains attached as trigger function, is SECURITY DEFINER with search_path public,auth, and when NEW.user_id is NULL looks up a hard-coded owner email `transittax.mc@gmail.com`. If NEW.user_id is already non-null, it returns it unchanged. Direct EXECUTE was revoked in prior remediation and must stay revoked.
- Trigger logic does not grant table INSERT privileges and does not independently authenticate an external provider.

## Assessment
The current route is expected to fail for ordinary unauthenticated provider requests: the SSR client uses the public key and browser cookies, while the current table grants deny anon INSERT and the authenticated INSERT policy requires the signed-in owner's auth.uid(). This is a source + live ACL assessment, NOT a runtime HTTP test. No live request was sent and no message was inserted in this checkpoint.

The previous four HTTP 200 test messages occurred under the old anonymous INSERT configuration. They are historical evidence only and cannot establish that the route still works after security hardening.

## Remediation design — pending implementation
1. Confirm the actual inbound provider(s) and their signature verification contract before writing provider-specific authentication. Prefer provider-native signed requests verified against the exact raw request body and canonical URL/headers. If a generic secret is unavoidable, use a high-entropy rotated secret, timing-safe comparison, strict timestamp/replay window, and constant-time-safe parsing.
2. Bind one explicitly approved Transport owner from server-side configuration. Never accept owner/user_id/tenant from webhook JSON or sender-controlled fields. Fail closed if owner configuration is absent or ambiguous.
3. Do not use the browser cookie SSR client. Prefer a dedicated Postgres ingestion role with INSERT-only access constrained to the required columns and owner assignment, or a narrowly scoped database function in a non-exposed schema with fixed owner and validated inputs. Avoid broad service_role unless no narrower safe option exists; if used, keep it server-only and isolate it to one insert operation.
4. Validate content-type, raw body byte limit before parsing, strict schema, channel allowlist, sender normalization, and field lengths. Reject unknown channels rather than silently mapping them to SMS.
5. Add provider + provider-event identity and a unique constraint for idempotency. Define replay retention and duplicate response semantics.
6. Add rate limiting, audit events without message-body/secret leakage, generic client errors, and safe operational logs.
7. Synthetic tests: missing/invalid signature, stale timestamp/replay, malformed JSON, wrong content type, oversized body, invalid channel, invalid sender, duplicate event, missing owner configuration, fixed owner assignment, database failure, and two-account isolation. No real provider/customer data.
8. Review the SECURITY DEFINER trigger and hard-coded owner lookup. Do not change it casually; assess whether to remove/replace it once a fixed-owner ingestion path is designed, while preserving authenticated owner-scoped behavior.

## Documentation
`components/copiloto/how-it-works-screen.tsx` was corrected on this branch to mark the inbound webhook as NOT VERIFIED AS OPERATIONAL after anonymous INSERT was revoked, and to distinguish historical HTTP 200 tests from current proof. This is a branch-only documentation update, not deployed.

## Next steps
- Confirm provider(s) and obtain the provider's official current signature docs.
- Inspect the current default branch and tests/dependencies before coding.
- Design the least-privilege ingestion role/function and idempotency migration; do not apply schema changes to the live project yet.
- Implement on this branch with synthetic tests; create a Draft PR only after source review.
- Run controlled staging/synthetic integration tests. Do not call a real provider.
- Re-run the relevant Supabase Security Advisor and cross-account tests.
- Update Issue #87 and this manual with test evidence. Keep security certification pending until all gates pass and Miguel confirms phone behavior.
