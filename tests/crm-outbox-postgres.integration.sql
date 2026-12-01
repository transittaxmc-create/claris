-- Disposable PostgreSQL integration for the CRM SMS outbox recipient snapshot.
\set ON_ERROR_STOP on

\ir ../supabase/migrations/20261201090000_crm_message_outbox_recipient.sql
\ir ../supabase/migrations/20261201090000_crm_message_outbox_recipient.sql

insert into public.crm_messages (id,user_id,from_phone,approved_reply,send_state)
values ('00000000-0000-4000-8000-000000000201',
        '00000000-0000-4000-8000-000000000202',
        '+15550001111','Synthetic receipt text','');

update public.crm_messages
   set to_phone='+15550002222',
       approved_reply='Synthetic receipt text',
       send_state='queued'
 where id='00000000-0000-4000-8000-000000000201';

do $$
begin
  if (select from_phone from public.crm_messages where id='00000000-0000-4000-8000-000000000201') <> '+15550001111' then
    raise exception 'outbox queue overwrote the inbound sender phone';
  end if;
  if (select to_phone from public.crm_messages where id='00000000-0000-4000-8000-000000000201') <> '+15550002222' then
    raise exception 'outbox recipient was not persisted separately';
  end if;
  if (select send_state from public.crm_messages where id='00000000-0000-4000-8000-000000000201') <> 'queued' then
    raise exception 'outbox queue state was not persisted';
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema='public' and table_name='crm_messages'
       and column_name='to_phone' and is_nullable='NO'
  ) then
    raise exception 'to_phone must be a non-null recipient snapshot';
  end if;
end $$;

delete from public.crm_messages where id='00000000-0000-4000-8000-000000000201';
select 'CRM outbox recipient integration: PASS' as result;
