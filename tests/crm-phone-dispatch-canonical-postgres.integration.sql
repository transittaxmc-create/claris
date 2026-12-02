\set ON_ERROR_STOP on

create role anon;
create role authenticated;
create role service_role;

create schema auth;
create table auth.users (id uuid primary key);
create function auth.role() returns text
language sql stable
as $$ select current_setting('request.jwt.claim.role', true) $$;

create table public.crm_messages (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid,
  reservation_id uuid,
  channel text not null default 'SMS',
  from_name text not null default '',
  from_phone text not null default '',
  body text not null default '',
  draft_reply text not null default '',
  status text not null default 'pending',
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  needs_follow_up boolean not null default false,
  send_state text not null default '',
  send_error text not null default '',
  send_via text not null default '',
  dispatched_at timestamptz,
  lane text,
  fn text,
  direction text,
  ext_source text,
  ext_id text,
  approved_reply text not null default '',
  to_phone text not null default '',
  media jsonb not null default '[]'::jsonb,
  chat_id text,
  chat_name text,
  ref_code text,
  campaign_ref text,
  dispatch_attempts integer not null default 0,
  provider_message_id text,
  provider_status text not null default '',
  provider_status_at timestamptz,
  provider_error_code text not null default '',
  provider_reference_id text,
  provider_idempotency_key text,
  provider_send_started_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  dispatch_claim_token uuid,
  dispatch_claimed_at timestamptz,
  dispatch_result_at timestamptz,
  dispatch_device_id text,
  is_test boolean not null default false,
  qa_label text not null default '',
  qa_correlation_id uuid
);

insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');

\ir ../supabase/migrations/20261201171000_crm_message_phone_dispatch_claims.sql
\ir ../supabase/migrations/20261201173500_crm_phone_dispatch_claim_idempotency.sql
\ir ../supabase/migrations/20261202010000_crm_message_provider_delivery.sql
\ir ../supabase/migrations/20261202020000_crm_message_contact_preferences.sql
\ir ../supabase/migrations/20261202030000_crm_phone_dispatch_consent_guard.sql
\ir ../supabase/migrations/20261202040000_crm_phone_delivery_receipts.sql
\ir ../supabase/migrations/20261202050000_crm_message_server_owned_delivery_fields.sql
\ir ../supabase/migrations/20261202060000_crm_phone_dispatch_canonical_hardening.sql

insert into public.crm_message_contact_preferences(user_id,phone,sms_consent_status)
values
 ('00000000-0000-4000-8000-000000000001','15550108109','opted_in'),
 ('00000000-0000-4000-8000-000000000001','15550108110','opted_out');

insert into public.crm_messages
 (id,user_id,channel,lane,direction,status,send_state,to_phone,approved_reply,is_test,qa_label,created_at)
values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','SMS','sms_transport','outbound','approved','queued','+15550108109','Synthetic live-eligible outbound',true,'[QA-TEST]',now()),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000001','SMS','sms_transport','outbound','approved','queued','+15550108109','Opted-in outbound',false,'',now()),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001','SMS','sms_transport','outbound','approved','queued','+15550108110','Opted-out outbound',false,'',now()),
 ('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000001','SMS','sms_transport','outbound','approved','queued','+15550108111','Unknown-consent outbound',false,'',now()),
 ('00000000-0000-4000-8000-000000000015','00000000-0000-4000-8000-000000000001','SMS','sms_transport','inbound','approved','queued','+15550108112','Contextual inbound reply',false,'',now()),
 ('00000000-0000-4000-8000-000000000016','00000000-0000-4000-8000-000000000002','SMS','sms_transport','outbound','approved','queued','+15550108109','Different owner row',false,'',now());

set request.jwt.claim.role = 'service_role';

create temporary table first_claim as
select * from public.crm_claim_outbox_messages(
 '00000000-0000-4000-8000-000000000001',
 'samsung-s26-ultra',
 5,
 '00000000-0000-4000-8000-000000000099',
 repeat('a',64)
);

do $$
begin
  if (select count(*) from first_claim) <> 2 then
    raise exception 'expected exactly two eligible rows (opted-in outbound + contextual inbound)';
  end if;
  if exists(select 1 from first_claim where id in (
    '00000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000013',
    '00000000-0000-4000-8000-000000000014',
    '00000000-0000-4000-8000-000000000016'
  )) then
    raise exception 'test, opted-out, unknown-consent or other-owner row was claimed';
  end if;
  if (select send_state from public.crm_messages where id='00000000-0000-4000-8000-000000000011') <> 'queued' then
    raise exception 'QA row must remain queued and unclaimed';
  end if;
end $$;

create temporary table replay_claim as
select * from public.crm_claim_outbox_messages(
 '00000000-0000-4000-8000-000000000001',
 'samsung-s26-ultra',
 5,
 '00000000-0000-4000-8000-000000000099',
 repeat('a',64)
);

do $$
begin
  if (select array_agg(id order by id) from replay_claim)
     is distinct from (select array_agg(id order by id) from first_claim) then
    raise exception 'same request ID must replay the identical claim snapshot';
  end if;
end $$;

do $$
begin
  begin
    perform 1 from public.crm_claim_outbox_messages(
      '00000000-0000-4000-8000-000000000001',
      'samsung-s26-ultra',
      5,
      '00000000-0000-4000-8000-000000000099',
      repeat('b',64)
    );
    raise exception 'expected request hash conflict';
  exception when sqlstate '42501' then
    if sqlerrm <> 'dispatch_request_id_conflict' then raise; end if;
  end;
end $$;

do $$
declare
  claimed_id uuid;
  claim_token uuid;
  result_payload jsonb;
  delivery_payload jsonb;
begin
  select id,dispatch_claim_token into claimed_id,claim_token
    from first_claim
   where id='00000000-0000-4000-8000-000000000012';

  result_payload := public.crm_record_outbox_dispatch_result(
    '00000000-0000-4000-8000-000000000001',
    claimed_id,
    claim_token,
    'samsung-s26-ultra',
    'sent',
    'android-sms-000012',
    null
  );

  if not coalesce((result_payload->>'ok')::boolean,false) then
    raise exception 'phone send result was not accepted';
  end if;
  if (select send_state from public.crm_messages where id=claimed_id) <> 'sent' then
    raise exception 'local send result should be sent';
  end if;
  if (select delivered_at from public.crm_messages where id=claimed_id) is not null then
    raise exception 'local send success must not imply carrier delivery';
  end if;
  if (select provider_status from public.crm_messages where id=claimed_id) <> 'sent' then
    raise exception 'provider status should reflect local phone send acceptance';
  end if;

  delivery_payload := public.crm_record_phone_delivery_receipt(
    '00000000-0000-4000-8000-000000000001',
    claimed_id,
    'samsung-s26-ultra',
    'android-sms-000012',
    'delivered',
    now(),
    null
  );
  if not coalesce((delivery_payload->>'deliveryConfirmed')::boolean,false) then
    raise exception 'carrier delivery receipt should confirm delivery';
  end if;
  if (select delivered_at from public.crm_messages where id=claimed_id) is null then
    raise exception 'carrier delivery timestamp missing';
  end if;
  if (select provider_status from public.crm_messages where id=claimed_id) <> 'delivered' then
    raise exception 'carrier status should be delivered';
  end if;

  delivery_payload := public.crm_record_phone_delivery_receipt(
    '00000000-0000-4000-8000-000000000001',
    claimed_id,
    'samsung-s26-ultra',
    'android-sms-000012',
    'delivered',
    now(),
    null
  );
  if not coalesce((delivery_payload->>'alreadyProcessed')::boolean,false) then
    raise exception 'duplicate delivery receipt must be idempotent';
  end if;
end $$;

do $$
begin
  if (select count(*) from public.crm_messages where send_state='queued' and id in (
    '00000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000013',
    '00000000-0000-4000-8000-000000000014',
    '00000000-0000-4000-8000-000000000016'
  )) <> 4 then
    raise exception 'blocked QA/opt-out/unknown/other-owner rows must remain queued';
  end if;
end $$;

select 'Canonical CRM phone dispatch integration: PASS' as result;
