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

## Vercel environment audit (metadata only; 2026-11-29)

Vercel project `claris` / `prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW` environment-variable inventory was inspected with decryption disabled. Secret values were not retrieved or recorded.

- `CRM_WEBHOOK_SECRET` exists for Production. Vercel metadata reports a `readable-secret` security issue. Do not print or fetch its value; review its Vercel secret visibility/type and rotate only through an approved controlled procedure.
- `CRM_SUPABASE_SERVICE_ROLE_KEY` exists only for Preview (type sensitive / secret visibility); no Production target is configured. Its value was not decrypted or verified.
- Repository search found no code reference to `CRM_SUPABASE_SERVICE_ROLE_KEY`; it is currently unused by the CRM source.
- Generic `SUPABASE_SERVICE_ROLE_KEY` is referenced by legacy finance routes/scripts that use the generic Supabase environment variables. Do NOT reuse it for CRM: CRM project `mimgwleghecseoymgdug` and legacy finance Supabase are separate trust boundaries.
- `NEXT_PUBLIC_CRM_SUPABASE_URL` and `NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY` are configured for Production, Preview, and Development. These are public/browser credentials and cannot authorize privileged webhook inserts.

### Environment decision
No privileged CRM credential is verified for Production. The route must not be changed to fall back to generic finance credentials. A Preview-only implementation can be prepared, but must fail closed when the CRM-only server credential is absent. Do not add a Production key or change/rotate secrets without Miguel's explicit approval. No environment variable was created, edited, decrypted, or deleted during this audit.

## Assessment
The current route is expected to fail for ordinary unauthenticated provider requests: the SSR client uses the public key and browser cookies, while the current table grants deny anon INSERT and the authenticated INSERT policy requires the signed-in owner's auth.uid(). This is a source + live ACL assessment, NOT a runtime HTTP test. No live request was sent and no message was inserted in this checkpoint.

The previous four HTTP 200 test messages occurred under the old anonymous INSERT configuration. They are historical evidence only and cannot establish that the route still works after security hardening.

## Remediation design — aligned with Miguel's established architecture (pending implementation)
1. This endpoint is the SMS intake lane for messages that arrive on Miguel's own phone. Twilio is explicitly excluded. ZapClaw is a separate WhatsApp-only lane and must not be routed through this endpoint or merged into its trust boundary.
2. Keep the existing server-side `CRM_WEBHOOK_SECRET` header check as the endpoint's authentication contract. Require a strong randomly generated secret, compare it in constant time, keep it server-only, and rotate it if exposure is suspected. Do not invent a Twilio/Meta signature flow for this lane. Add timestamp/replay protection only if the actual SMS forwarding mechanism supplies a trustworthy event timestamp/nonce; otherwise record replay defense as a separate design limitation rather than pretending it exists.
3. Replace the cookie/session `crmSupabaseServer()` client in this route with a server-only Supabase insert client using a dedicated CRM server credential. The credential must exist only in server runtime environment, never NEXT_PUBLIC, browser bundles, logs, issue comments, or client responses. The operation must be insert-only in this route; do not expose reads, updates, deletes, or arbitrary SQL. Prefer a dedicated restricted Postgres role/function if available; if Supabase service_role is the only supported option, isolate it in a server-only helper used only by this ingestion route and minimize the inserted columns.
4. Do not accept `user_id`, owner, tenant, business, or account identity from the request body. Omit `user_id` from the insert. The existing `crm_messages_fill_owner()` trigger currently assigns the fixed owner by its server-side hard-coded lookup; verify that the intended owner mapping remains correct before relying on it. If that trigger cannot assign the intended owner, fail closed and propose an explicit server-side owner setting for Miguel's approval. Never take owner identity from the sender.
5. Validate content-type, raw body byte limit before parsing, strict JSON shape, SMS-only channel allowlist for this route, normalized sender phone, and bounded sender-name/message lengths. Reject WhatsApp channel values here; ZapClaw remains on its separate lane.
6. Idempotency/deduplication is a separate schema proposal, not part of the initial server-side auth/insert change. Do not add a column, unique index, migration, or deduplication behavior until Miguel explicitly approves that proposal.
7. Add rate limiting, audit events without message-body/secret leakage, generic client errors, and safe operational logs. Be explicit about which of these controls can be implemented without schema changes.
8. Synthetic tests: missing/wrong secret, missing server credential, malformed JSON, wrong content type, oversized body, invalid channel, invalid sender, too-long fields, fixed owner assignment (without client-supplied user_id), database failure, and two-account isolation. No live phone/provider call and no real customer data.
9. Review the SECURITY DEFINER trigger and hard-coded owner lookup. Do not change it casually; verify its intended fixed-owner behavior and keep direct EXECUTE revoked.

## Documentation
`components/copiloto/how-it-works-screen.tsx` was corrected on this branch to mark the inbound webhook as NOT VERIFIED AS OPERATIONAL after anonymous INSERT was revoked, and to distinguish historical HTTP 200 tests from current proof. This is a branch-only documentation update, not deployed.

## Next steps
- Treat SMS-on-Miguel's-phone as the only scope of this endpoint; Twilio is excluded and ZapClaw WhatsApp remains separate.
- Inspect current branch and tests/dependencies before coding.
- Implement secret-authenticated server-only insert with no request-supplied owner; no schema migration for idempotency in this stage.
- Present idempotency/deduplication as a separate proposal for Miguel's explicit approval; do not apply it to the live project.
- Implement on this branch with synthetic tests; create a Draft PR only after source review.
- Run controlled staging/synthetic integration tests. Do not call a real provider.
- Re-run the relevant Supabase Security Advisor and cross-account tests.
- Update Issue #87 and this manual with test evidence. Keep security certification pending until all gates pass and Miguel confirms phone behavior.
