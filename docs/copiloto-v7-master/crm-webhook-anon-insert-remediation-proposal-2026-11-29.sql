-- Copiloto V7 secure CRM webhook remediation proposal
-- STATUS: CODE/DESIGN ONLY. NOT AUTHORIZED FOR EXECUTION.
-- Target: dedicated CRM Supabase project mimgwleghecseoymgdug ONLY.
-- This file is intentionally outside supabase/migrations.
--
-- Prerequisites:
-- 1. Review current live crm_messages schema, grants, policies, trigger/function
--    definitions and PostgREST exposed-schema configuration again immediately
--    before execution.
-- 2. Deploy/test the signed server-only webhook writer on a non-production
--    environment with synthetic accounts.
-- 3. Confirm CRM_SUPABASE_SERVICE_ROLE_KEY is server-only and points only to
--    the dedicated CRM project.
-- 4. Obtain a separate explicit authorization from Miguel to execute this SQL.
--
-- Design:
-- - Remove the broad anon INSERT policy and table privilege.
-- - The application webhook validates timestamp-bound HMAC and resolves the
--   exact provider account ID to a configured owner + business lane.
-- - The server-only CRM admin client inserts an explicit user_id. It never
--   trusts user_id supplied in the webhook payload.
-- - Provider account + provider message ID form a durable owner-scoped
--   idempotency key. Duplicate deliveries are acknowledged without a second row.
-- - The scanner's existing authenticated owner/RLS write path is unchanged.
--
-- The trigger crm_messages_fill_owner is deliberately NOT modified by this
-- proposal. Its exact live function body must be inspected and a separate
-- trigger hardening patch prepared if required; do not guess its function name
-- or replace its behavior based only on the trigger name.

begin;

alter table public.crm_messages
  add column if not exists provider_account_id text,
  add column if not exists external_message_id text;

-- Stop if existing rows already collide with the proposed durable key.
do $$
begin
  if exists (
    select 1
    from public.crm_messages
    where provider_account_id is not null
      and provider_account_id <> ''
      and external_message_id is not null
      and external_message_id <> ''
    group by user_id, provider_account_id, external_message_id
    having count(*) > 1
  ) then
    raise exception 'Duplicate provider webhook identities exist; reconcile them before creating the unique index';
  end if;
end $$;

create unique index if not exists crm_messages_provider_event_uidx
  on public.crm_messages (user_id, provider_account_id, external_message_id)
  where provider_account_id is not null
    and provider_account_id <> ''
    and external_message_id is not null
    and external_message_id <> '';

drop policy if exists crm_messages_anon_insert on public.crm_messages;
revoke insert on table public.crm_messages from anon;

commit;

-- Post-execution verification (run only under the separately approved change):
-- - anon has no INSERT privilege on public.crm_messages.
-- - no anon INSERT policy remains on public.crm_messages.
-- - authenticated owner A can insert only user_id=auth.uid(); owner B cannot
--   read or write owner A rows.
-- - service-role webhook inserts are possible only through the signed route,
--   with configured account mapping and explicit owner UUID.
-- - repeated (owner, provider_account_id, external_message_id) delivery
--   produces one row; cross-owner and cross-lane attempts are rejected.
-- - scanner authenticated persistence remains owner-scoped and schema-gated
--   until its own separately approved migration is applied.
