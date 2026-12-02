\set ON_ERROR_STOP on

create extension if not exists pgcrypto;
create schema auth;
create table auth.users(id uuid primary key);
create or replace function auth.role()
returns text language sql stable
as $$ select current_setting('request.jwt.claim.role', true) $$;
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public,auth to anon,authenticated,service_role;
grant execute on function auth.role() to public;
grant execute on function auth.uid() to public;

create table public.crm_clients(
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  name text not null default '',
  phone text
);

create table public.crm_messages(
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  client_id uuid,
  reservation_id uuid,
  channel text not null default 'SMS',
  from_name text not null default '',
  from_phone text not null default '',
  body text not null default '',
  draft_reply text not null default '',
  status text not null default 'draft',
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  needs_follow_up boolean not null default false,
  lane text,
  fn text,
  direction text,
  ext_source text,
  ext_id text,
  chat_id text,
  chat_name text,
  ref_code text,
  campaign_ref text,
  send_state text not null default '',
  send_error text not null default '',
  send_via text,
  dispatched_at timestamptz
);

-- Apply the claim-token/device model only. The competing HTTP attempt/lease
-- migrations are intentionally excluded from this disposable test database.
\ir ../supabase/migrations/20261201171000_crm_message_phone_dispatch_claims.sql
\ir ../supabase/migrations/20261201173500_crm_phone_dispatch_claim_idempotency.sql
\ir ../supabase/migrations/20261202010000_crm_message_provider_delivery.sql
\ir ../supabase/migrations/20261202020000_crm_message_contact_preferences.sql
\ir ../supabase/migrations/20261202030000_crm_phone_dispatch_consent_guard.sql
\ir ../supabase/migrations/20261202040000_crm_phone_delivery_receipts.sql
\ir ../supabase/migrations/20261202050000_crm_message_server_owned_delivery_fields.sql
\ir ../supabase/migrations/20261202060000_crm_phone_dispatch_canonical_hardening.sql

-- The canonical hardening migration must be safe to apply twice.
\ir ../supabase/migrations/20261202060000_crm_phone_dispatch_canonical_hardening.sql

insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');

insert into public.crm_clients(id,user_id,name,phone) values
 ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000001','Regular Client','5550002222'),
 ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000001','Mr. Shah','5550001111');

insert into public.crm_message_contact_preferences(user_id,phone,sms_consent_status)
values
 ('00000000-0000-4000-8000-000000000001','15550002222','opted_in'),
 ('00000000-0000-4000-8000-000000000001','15550003333','opted_in'),
 ('00000000-0000-4000-8000-000000000001','15550004444','unknown'),
 ('00000000-0000-4000-8000-000000000001','15550005555','opted_out'),
 ('00000000-0000-4000-8000-000000000001','15550001111','opted_in'),
 ('00000000-0000-4000-8000-000000000001','15550006666','opted_in'),
 ('00000000-0000-4000-8000-000000000001','15550007777','opted_in'),
 ('00000000-0000-4000-8000-000000000001','15550009999','opted_in'),
 ('00000000-0000-4000-8000-000000000002','15550008888','opted_in');

select set_config('request.jwt.claim.role','service_role',false);

do $$
begin
  if not public.crm_check_sms_dispatch_consent(
    '00000000-0000-4000-8000-000000000001','5550002222','inbound'
  ) then raise exception 'inbound contextual reply should be allowed without opt-out'; end if;
  if public.crm_check_sms_dispatch_consent(
    '00000000-0000-4000-8000-000000000001','5550005555','inbound'
  ) then raise exception 'inbound STOP/opt-out must block'; end if;
  if not public.crm_check_sms_dispatch_consent(
    '00000000-0000-4000-8000-000000000001','5550003333','outbound'
  ) then raise exception 'outbound explicit opt-in should be allowed'; end if;
  if public.crm_check_sms_dispatch_consent(
    '00000000-0000-4000-8000-000000000001','5550004444','outbound'
  ) then raise exception 'outbound unknown consent must block'; end if;
end $$;

insert into public.crm_messages(
 id,user_id,client_id,channel,lane,direction,status,send_state,to_phone,approved_reply,body
) values
 ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','sms_transport','outbound','approved','queued','15550002222','Synthetic opted-in outbound notice','Only outbound is claimable'),
 ('00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','sms_transport','outbound','approved','queued','15550003333','Synthetic opted-in notice','Outbound explicit opt-in'),
 ('00000000-0000-4000-8000-000000000203','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','sms_transport','outbound','approved','queued','15550004444','Synthetic no-consent notice','Outbound unknown consent must block'),
 ('00000000-0000-4000-8000-000000000204','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','sms_transport','inbound','approved','queued','15550005555','Synthetic opted-out reply','Inbound STOP must block'),
 ('00000000-0000-4000-8000-000000000205','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000102','SMS','sms_transport','outbound','approved','queued','15550001111','Synthetic protected contact','Protected contact must block at claim'),
 ('00000000-0000-4000-8000-000000000206','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','wa_business_transport','outbound','approved','queued','15550006666','Wrong lane','WhatsApp lane must not enter SMS claim'),
 ('00000000-0000-4000-8000-000000000207','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','sms_transport',null,'approved','queued','15550007777','Unknown direction','Unknown direction must block'),
 ('00000000-0000-4000-8000-000000000208','00000000-0000-4000-8000-000000000002',null,'SMS','sms_transport','outbound','approved','queued','15550008888','Other owner','Another owner must not be claimed');

insert into public.crm_messages(
 id,user_id,client_id,channel,lane,direction,status,send_state,to_phone,approved_reply,body,is_test,qa_label,qa_correlation_id
) values
 ('00000000-0000-4000-8000-000000000209','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','sms_transport','outbound','approved','queued','15550009999','Synthetic QA only','QA rows must never be claimed live',true,'[QA-TEST]','00000000-0000-4000-8000-000000000301'),
 ('00000000-0000-4000-8000-000000000210','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','SMS','sms_transport','inbound','approved','queued','15550002222','Synthetic inbound must never be claimed','Inbound is ingestion-only',true,'[QA-TEST]','00000000-0000-4000-8000-000000000303');

-- The allowlisted test-mode row is explicitly synthetic and server-marked.
update public.crm_messages
   set is_test=true,qa_label='[QA-TEST]',
       qa_correlation_id='00000000-0000-4000-8000-000000000302'
 where id='00000000-0000-4000-8000-000000000201';

create temporary table first_test_claim as
select * from public.crm_claim_outbox_messages(
 '00000000-0000-4000-8000-000000000001',
 'samsung-test-device',
 20,
 '00000000-0000-4000-8000-000000000401',
 repeat('a',64),
 true,
 array['5550002222']::text[]
);

do $$
begin
  if (select count(*) from first_test_claim) <> 1 then
    raise exception 'test allowlist/consent/protected/lane/owner filters did not isolate exactly one row';
  end if;
  if (select id from first_test_claim limit 1) <> '00000000-0000-4000-8000-000000000201'::uuid then
    raise exception 'claim returned a message outside the test allowlist';
  end if;
  if (select send_state from public.crm_messages where id='00000000-0000-4000-8000-000000000201') <> 'sending' then
    raise exception 'eligible outbound message was not atomically claimed';
  end if;
  if (select send_state from public.crm_messages where id='00000000-0000-4000-8000-000000000210') <> 'queued' then
    raise exception 'inbound row was claimed by the fresh claim path';
  end if;
end $$;

do $$
begin
  begin
    perform * from public.crm_claim_outbox_messages(
      '00000000-0000-4000-8000-000000000001',
      'samsung-test-device',
      20,
      '00000000-0000-4000-8000-000000000401',
      repeat('a',64),
      true,
      array['5550003333']::text[]
    );
    raise exception 'expected replay allowlist conflict';
  exception when sqlstate '42501' then
    if sqlerrm not like '%dispatch_request_id_conflict%' then raise; end if;
  end;
end $$;

update public.crm_messages
   set send_state='sending',send_via='muse_phone',
       dispatch_claim_token='00000000-0000-4000-8000-000000000501',
       dispatch_claimed_at=now(),dispatch_device_id='samsung-test-device',dispatch_attempts=1
 where id='00000000-0000-4000-8000-000000000210';
update public.crm_phone_dispatch_requests
   set claimed_messages = claimed_messages || jsonb_build_array(jsonb_build_object(
     'id','00000000-0000-4000-8000-000000000210',
     'dispatch_claim_token','00000000-0000-4000-8000-000000000501'
   ))
 where request_id='00000000-0000-4000-8000-000000000401';

create temporary table replay_same_claim as
select * from public.crm_claim_outbox_messages(
 '00000000-0000-4000-8000-000000000001',
 'samsung-test-device',
 20,
 '00000000-0000-4000-8000-000000000401',
 repeat('a',64),
 true,
 array['5550002222']::text[]
);

do $$
begin
  if (select count(*) from replay_same_claim) <> 1 then
    raise exception 'same request replay did not return only the still-current outbound claim';
  end if;
  if exists (select 1 from replay_same_claim where id='00000000-0000-4000-8000-000000000210') then
    raise exception 'inbound row was returned by the idempotent replay path';
  end if;
  if (select dispatch_claim_token from replay_same_claim) <>
     (select dispatch_claim_token from first_test_claim) then
    raise exception 'replay issued a different claim token';
  end if;
end $$;

update public.crm_messages
   set send_state='queued',send_via=null,dispatch_claim_token=null,
       dispatch_claimed_at=null,dispatch_device_id=null,dispatch_attempts=0
 where id='00000000-0000-4000-8000-000000000210';

select public.crm_record_outbox_dispatch_result(
 '00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000201',
 (select dispatch_claim_token from first_test_claim),
 'samsung-test-device',
 'sent',
 'synthetic-provider-message-201',
 null
);

select public.crm_record_phone_delivery_receipt(
 '00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000201',
 'samsung-test-device',
 'synthetic-provider-message-201',
 'delivered',
 now(),
 null
);

create temporary table replay_after_send as
select * from public.crm_claim_outbox_messages(
 '00000000-0000-4000-8000-000000000001',
 'samsung-test-device',
 20,
 '00000000-0000-4000-8000-000000000401',
 repeat('a',64),
 true,
 array['5550002222']::text[]
);

do $$
begin
  if (select count(*) from replay_after_send) <> 0 then
    raise exception 'completed message was returned again on request replay';
  end if;
end $$;

create temporary table live_claim as
select * from public.crm_claim_outbox_messages(
 '00000000-0000-4000-8000-000000000001',
 'samsung-live-device',
 20,
 '00000000-0000-4000-8000-000000000402',
 repeat('b',64),
 false,
 '{}'::text[]
);

do $$
begin
  if (select count(*) from live_claim) <> 1 then
    raise exception 'live claim did not isolate exactly the opted-in non-protected SMS';
  end if;
  if (select id from live_claim limit 1) <> '00000000-0000-4000-8000-000000000202'::uuid then
    raise exception 'live claim returned a no-consent, opted-out, protected, wrong-lane, test or foreign-owner message';
  end if;
end $$;

select public.crm_record_outbox_dispatch_result(
 '00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000202',
 (select dispatch_claim_token from live_claim),
 'samsung-live-device',
 'sent',
 'synthetic-provider-message-202',
 null
);

do $$
begin
  if (select send_state from public.crm_messages where id='00000000-0000-4000-8000-000000000201') <> 'sent' then
    raise exception 'phone result callback did not persist sent state';
  end if;
  if (select provider_status from public.crm_messages where id='00000000-0000-4000-8000-000000000201') <> 'delivered' then
    raise exception 'carrier receipt was not stored separately';
  end if;
  if (select delivered_at from public.crm_messages where id='00000000-0000-4000-8000-000000000201') is null then
    raise exception 'carrier delivery timestamp missing';
  end if;
  if (select send_state from public.crm_messages where id='00000000-0000-4000-8000-000000000202') <> 'sent' then
    raise exception 'live phone result callback did not persist';
  end if;
  if (select delivered_at from public.crm_messages where id='00000000-0000-4000-8000-000000000202') is not null then
    raise exception 'local phone send incorrectly marked carrier-delivered';
  end if;
  if (select count(*) from public.crm_messages where id in (
    '00000000-0000-4000-8000-000000000203',
    '00000000-0000-4000-8000-000000000204',
    '00000000-0000-4000-8000-000000000205',
    '00000000-0000-4000-8000-000000000206',
    '00000000-0000-4000-8000-000000000207',
    '00000000-0000-4000-8000-000000000208',
    '00000000-0000-4000-8000-000000000209',
    '00000000-0000-4000-8000-000000000210'
  ) and send_state='queued') <> 8 then
    raise exception 'a blocked row was unexpectedly claimed';
  end if;
end $$;

do $$
begin
  begin
    perform * from public.crm_claim_outbox_messages(
      '00000000-0000-4000-8000-000000000001',
      'samsung-test-device',
      20,
      '00000000-0000-4000-8000-000000000401',
      repeat('c',64),
      true,
      array['5550002222']::text[]
    );
    raise exception 'expected request hash conflict';
  exception when sqlstate '42501' then
    if sqlerrm not like '%dispatch_request_id_conflict%' then raise; end if;
  end;

  begin
    perform * from public.crm_claim_outbox_messages(
      '00000000-0000-4000-8000-000000000001',
      'samsung-test-device',
      20,
      '00000000-0000-4000-8000-000000000403',
      repeat('d',64),
      true,
      '{}'::text[]
    );
    raise exception 'expected missing allowlist rejection';
  exception when sqlstate '22023' then
    if sqlerrm not like '%dispatch_test_allowlist_required%' then raise; end if;
  end;
end $$;

-- Even if a future grant accidentally exposes the QA columns, the trigger
-- must prevent an authenticated client from forging the test marker.
grant insert (is_test,qa_label,qa_correlation_id) on public.crm_messages to authenticated;
grant update (is_test,qa_label,qa_correlation_id) on public.crm_messages to authenticated;
select set_config('request.jwt.claim.role','authenticated',false);

do $$
begin
  begin
    update public.crm_messages
       set is_test=true,qa_label='[QA-TEST]'
     where id='00000000-0000-4000-8000-000000000203';
    raise exception 'expected QA marker update rejection';
  exception when sqlstate '42501' then
    if sqlerrm not like '%crm_test_fields_server_owned%' then raise; end if;
  end;
end $$;

select 'canonical Samsung/Muse SMS claim integration: PASS' as result;
