-- Disposable PostgreSQL integration for CRM phone outbox schema.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create table public.crm_messages (
  id uuid primary key,
  user_id uuid not null,
  channel text not null default 'SMS',
  from_phone text not null default '',
  approved_reply text,
  created_at timestamptz not null default now(),
  send_state text not null default ''
);

\ir ../supabase/migrations/20261201090000_crm_message_outbox_recipient.sql
\ir ../supabase/migrations/20261201100000_crm_phone_dispatch_lease.sql
\ir ../supabase/migrations/20261201110000_crm_phone_dispatch_request_idempotency.sql
\ir ../supabase/migrations/20261201090000_crm_message_outbox_recipient.sql
\ir ../supabase/migrations/20261201100000_crm_phone_dispatch_lease.sql
\ir ../supabase/migrations/20261201110000_crm_phone_dispatch_request_idempotency.sql

insert into public.crm_messages (id, user_id, from_phone, to_phone, approved_reply, send_state)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '+15550001111', '+15550002222', 'Synthetic test only', 'queued');

do $$
begin
  if (select from_phone from public.crm_messages where id = '00000000-0000-4000-8000-000000000001') <> '+15550001111' then
    raise exception 'inbound sender phone was overwritten';
  end if;
  if (select to_phone from public.crm_messages where id = '00000000-0000-4000-8000-000000000001') <> '+15550002222' then
    raise exception 'outbound recipient was not persisted';
  end if;
  if not exists (select 1 from information_schema.columns where table_name='crm_messages' and column_name='dispatch_attempt_id') then
    raise exception 'dispatch_attempt_id column missing';
  end if;
  if not exists (select 1 from information_schema.columns where table_name='crm_messages' and column_name='dispatch_lease_expires_at') then
    raise exception 'dispatch_lease_expires_at column missing';
  end if;
  if not exists (select 1 from information_schema.tables where table_name='crm_dispatch_requests') then
    raise exception 'dispatch request idempotency ledger missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.crm_dispatch_requests'::regclass) then
    raise exception 'dispatch request ledger RLS is not enabled';
  end if;
  if has_table_privilege('anon', 'public.crm_dispatch_requests', 'SELECT') then
    raise exception 'anon can read dispatch request ledger';
  end if;
  if has_table_privilege('authenticated', 'public.crm_dispatch_requests', 'INSERT') then
    raise exception 'authenticated can insert dispatch request ledger';
  end if;
  if not has_table_privilege('service_role', 'public.crm_dispatch_requests', 'INSERT') then
    raise exception 'service_role cannot insert dispatch request ledger';
  end if;
end $$;

-- Deletion must preserve every message that has entered the dispatch lifecycle.
insert into public.crm_messages (id, user_id, channel, from_phone, to_phone, approved_reply, created_at, send_state)
values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000002', 'SMS', '', '', null, now(), ''),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000002', 'SMS', '', '+15550002222', 'Queued synthetic', now(), 'queued'),
  ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000002', 'SMS', '', '+15550002222', 'Sending synthetic', now(), 'sending'),
  ('00000000-0000-4000-8000-000000000014', '00000000-0000-4000-8000-000000000002', 'SMS', '', '+15550002222', 'Sent synthetic', now(), 'sent'),
  ('00000000-0000-4000-8000-000000000015', '00000000-0000-4000-8000-000000000002', 'SMS', '', '+15550002222', 'Failed synthetic', now(), 'failed');

delete from public.crm_messages
 where id in (
   '00000000-0000-4000-8000-000000000011',
   '00000000-0000-4000-8000-000000000012',
   '00000000-0000-4000-8000-000000000013',
   '00000000-0000-4000-8000-000000000014',
   '00000000-0000-4000-8000-000000000015'
 )
 and (send_state is null or send_state = '');

do $$
begin
  if exists(select 1 from public.crm_messages where id='00000000-0000-4000-8000-000000000011') then
    raise exception 'unsent empty-state message should be deletable';
  end if;
  if (select count(*) from public.crm_messages where id in (
    '00000000-0000-4000-8000-000000000012',
    '00000000-0000-4000-8000-000000000013',
    '00000000-0000-4000-8000-000000000014',
    '00000000-0000-4000-8000-000000000015'
  )) <> 4 then
    raise exception 'queued/sending/sent/failed outbox records must be retained';
  end if;
end $$;

select 'CRM phone dispatcher schema integration: PASS' as result;
