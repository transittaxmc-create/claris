# CRM anon INSERT policy security finding — 2026-11-29

## Status
<badge>High — remediation required before production</badge>

Read-only inspection only. No policy, trigger, function, grant, secret or data was changed.

## Verified live facts
- Target is the dedicated Copiloto V7 CRM Supabase project `mimgwleghecseoymgdug`.
- `public.crm_messages` has RLS enabled.
- Authenticated owner-scoped SELECT / INSERT / UPDATE / DELETE policies exist.
- A separate policy `crm_messages_anon_insert` exists for role `anon` with `WITH CHECK (true)`.
- The `anon` database role has INSERT privilege on `public.crm_messages`; it does not have SELECT, UPDATE or DELETE privilege.
- A `BEFORE INSERT` trigger `crm_messages_fill_owner` invokes a SECURITY DEFINER function. If `NEW.user_id` is already populated, the function returns the row unchanged. If it is NULL, it resolves the CRM owner by a hard-coded owner email and assigns that UUID.
- `app/api/crm/incoming/route.ts` checks `x-webhook-secret` before using the publishable-key session client. That protects this application route, but does not constrain direct table INSERTs made through the Data API with the anon role if the table is exposed there.
- The anonymous role cannot read existing CRM messages through the inspected table privileges/policies.

## Risk
The table-level `anon` INSERT grant plus unrestricted `crm_messages_anon_insert` policy permits anonymous inserts that do not pass through the route's `CRM_WEBHOOK_SECRET` check. If an anonymous caller omits `user_id`, the SECURITY DEFINER trigger assigns the row to the CRM owner. If the caller supplies a valid existing `user_id`, the trigger currently returns it without verifying that it matches `auth.uid()`. This creates an unauthenticated message-injection / CRM-spam and potential cross-owner integrity risk.

The public schema's actual PostgREST exposure setting was not confirmed by this SQL audit, so the precise HTTP reachability still needs verification. The database-level privilege and policy combination itself is confirmed.

## Required resolution before production
1. Design and approve a secure webhook write path that does not grant general anonymous INSERT to `crm_messages`.
2. Remove or narrowly replace `crm_messages_anon_insert` and revoke the anon INSERT grant only after the replacement webhook path is tested.
3. Harden the owner-fill trigger so a supplied `user_id` cannot bypass owner binding; remove hard-coded owner identity lookup when a secure authenticated/server-side identity path is available.
4. Test webhook signature/secret validation, owner binding, replay protection, and negative direct-Data-API inserts with synthetic users.
5. Re-run RLS tests for anon, owner A and owner B; verify no cross-tenant writes or reads.

Potential implementation paths (not selected or approved): a server-only authenticated webhook writer, or a narrowly scoped server-side/Edge Function that validates the provider secret and derives the owner identity. Do not expose a service-role key to browser code. The exact approach requires a separate design decision.

## Relationship to AI Reservation Scanner
The new scanner persistence endpoint does **not** use the anon role. It requires a verified signed-in owner session, derives `user_id` from verified claims, and relies on the existing authenticated owner RLS policy. The scanner migration proposal intentionally does not modify the legacy webhook policy or trigger. The scanner endpoint also remains schema-gated until its migration is separately authorized and applied.

## Evidence scope
Only schema metadata, grants, policies, function definition and route source were inspected. No CRM message/client/reservation row content was read. No SQL DDL/DML was executed.
