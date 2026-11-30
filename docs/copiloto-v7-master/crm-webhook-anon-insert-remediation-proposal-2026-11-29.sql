-- Copiloto V7 secure CRM incoming webhook remediation proposal
-- STATUS: REVIEW PACKAGE ONLY. NOT AUTHORIZED FOR EXECUTION.
-- Target: dedicated CRM Supabase project mimgwleghecseoymgdug ONLY.
-- Intentionally outside supabase/migrations.
--
-- CHANGE CLASSIFICATION
-- A. This proposal adds provider event identity columns and an idempotency index,
--    then removes the anonymous INSERT path.
-- B. It does NOT add lane/fn/direction. Those columns belong to the separately
--    reviewed Scanner/CRM schema migration. The webhook route requires ALL of
--    lane, fn, direction, provider_account_id and external_message_id.
-- C. The Scanner schema migration and this anonymous-write remediation are
--    separate changes. Do not combine/execute them without an explicit approval
--    that names both exact change sets.
--
-- PRE-EXECUTION GATES (fresh read-only audit immediately before execution):
-- 1. Verify project ref mimgwleghecseoymgdug and environment; never target
--    legacy Claris/Finance project zrcnpmipdhpjdjkfrrgt.
-- 2. Verify crm_messages columns and types; confirm lane, fn and direction
--    already exist from the separately approved schema migration. This file
--    adds only provider_account_id and external_message_id.
-- 3. Verify RLS enabled, exact anon INSERT policy and anon table INSERT grant.
--    Re-check authenticated owner policies and existing service_role privileges.
-- 4. Re-inspect exact trigger/function definition, SECURITY DEFINER/search_path
--    and ACL; do not change trigger/function ACL in this change.
-- 5. Check duplicate provider identities, null owner behavior, existing index
--    names/definitions and PostgREST schema cache behavior.
-- 6. Confirm the signed route has been tested in an isolated environment with
--    synthetic provider accounts, and its service key is server-only and bound
--    to the dedicated CRM project.
-- 7. Obtain separate explicit approval naming this SQL file and project ref.
--
-- READ-ONLY PREFLIGHT (run separately; these statements do not mutate data):
-- select column_name, data_type, is_nullable
-- from information_schema.columns
-- where table_schema='public' and table_name='crm_messages'
-- order by ordinal_position;
--
-- select c.relrowsecurity, c.relforcerowsecurity
-- from pg_class c where c.oid='public.crm_messages'::regclass;
--
-- select policyname, permissive, roles, cmd, qual, with_check
-- from pg_policies
-- where schemaname='public' and tablename='crm_messages'
-- order by policyname;
--
-- select grantee, privilege_type, is_grantable
-- from information_schema.role_table_grants
-- where table_schema='public' and table_name='crm_messages'
-- order by grantee, privilege_type;
--
-- select indexname, indexdef from pg_indexes
-- where schemaname='public' and tablename='crm_messages';
--
-- Confirm the exact trigger/function using pg_trigger + pg_proc and inspect
-- pg_get_triggerdef / pg_get_functiondef; do not infer its name.
--
-- LIVE TRIGGER AUDIT (2026-11-30, read-only):
-- - Trigger: crm_messages_fill_owner BEFORE INSERT on crm_messages.
-- - Function is SECURITY DEFINER with fixed search_path (public, auth).
-- - If NEW.user_id is supplied it is preserved; if NULL, a fixed owner is set.
-- - Function EXECUTE ACL includes PUBLIC/anon/authenticated.
-- - No trigger or function ACL change is included here. Its broad EXECUTE ACL
--   remains a separate least-privilege review requiring compatibility tests.
--
-- IMPLEMENTATION: only after the separate lane/fn/direction schema dependency
-- and all gates above are verified. All statements below are one transaction.
-- A raised exception aborts and rolls back the entire transaction.

begin;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crm_messages'
      and column_name='lane'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crm_messages'
      and column_name='fn'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crm_messages'
      and column_name='direction'
  ) then
    raise exception 'Scanner schema dependency missing: lane, fn and direction must be applied and reviewed separately before webhook remediation';
  end if;

  if not exists (
    select 1 from pg_class
    where oid='public.crm_messages'::regclass and relrowsecurity
  ) then
    raise exception 'RLS must remain enabled on public.crm_messages';
  end if;
end $$;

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

-- POST-EXECUTION VERIFICATION (read-only, after separately approved execution):
-- 1. Confirm anon has no INSERT privilege and no anon INSERT policy remains.
-- 2. Confirm RLS remains enabled and authenticated owner policies are unchanged.
-- 3. Confirm provider columns exist and the unique index definition matches
--    (user_id, provider_account_id, external_message_id) with the intended
--    non-empty provider-ID predicate.
-- 4. Run isolated synthetic checks: owner A cannot read/write owner B; configured
--    Transport and Tax account IDs map to their exact owner/lane; payload user_id
--    is ignored; repeated same-owner provider event yields one row; a duplicate
--    key race returns duplicate acknowledgement; scanner authenticated writes
--    remain owner-scoped.
-- 5. Verify PostgREST schema cache sees the new columns before enabling provider
--    delivery. Keep webhook route closed until all checks pass.
--
-- ROLLBACK / RECOVERY:
-- - Before COMMIT: any failed assertion/error aborts the transaction; PostgreSQL
--   rolls back all DDL/privilege changes in this transaction.
-- - After COMMIT: do NOT restore anon INSERT or recreate the permissive policy.
--   If webhook validation fails, stop provider delivery / keep the server route
--   disabled and repair forward. Additive columns/index can remain safely in
--   place; do not drop columns if any event data has been written.
-- - If an unexpected authenticated-owner regression is detected, keep anon
--   revoked, disable webhook traffic, and prepare a separately reviewed forward
--   fix. Never roll back by reopening the anonymous write vulnerability.
