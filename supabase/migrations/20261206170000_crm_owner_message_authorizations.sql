-- Per-message owner authorization ledger.
-- The outbound gate remains disabled until every physical/provider executor
-- consumes this ledger at its final send boundary and adversarial tests pass.
begin;

create table if not exists public.crm_message_send_authorizations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.crm_messages(id) on delete cascade,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  recipient_phone text not null,
  sender_phone text not null,
  channel text not null check (channel in ('sms','whatsapp')),
  provider text not null check (provider in ('telnyx_sms','zapclaw_whatsapp','samsung_phone_sms')),
  executor_id text not null,
  approved_by uuid not null references auth.users(id),
  assurance_level text not null check (assurance_level = 'aal2'),
  nonce uuid not null default gen_random_uuid() unique,
  state text not null default 'approved' check (state in ('approved','consumed','revoked','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by text,
  consume_request_id uuid unique,
  constraint crm_message_send_authorizations_expiry check (expires_at > created_at)
);

create index if not exists crm_message_send_authorizations_message_idx
  on public.crm_message_send_authorizations(user_id,message_id,state,expires_at desc);

create unique index if not exists crm_message_send_authorizations_one_pending_idx
  on public.crm_message_send_authorizations(message_id) where state='approved';

alter table public.crm_messaging_control
  add column if not exists owner_user_id uuid references auth.users(id),
  add column if not exists updated_by uuid references auth.users(id);

-- Bind the singleton control to the sole CRM settings owner, but never guess
-- when the live schema has multiple CRM owners.
update public.crm_messaging_control
   set owner_user_id = (
     select min(user_id::text)::uuid from public.crm_settings
     having count(distinct user_id)=1
   )
 where control_key='global' and owner_user_id is null;

create table if not exists public.crm_messaging_control_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id),
  previous_enabled boolean not null,
  new_enabled boolean not null,
  changed_at timestamptz not null default now()
);
alter table public.crm_messaging_control_events enable row level security;
revoke all on table public.crm_messaging_control_events from public, anon, authenticated, service_role;

create or replace function public.crm_get_messaging_control()
returns table(outbound_enabled boolean, updated_at timestamptz)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_user_id uuid := auth.uid();
  v_aal text := coalesce(auth.jwt()->>'aal','');
  v_owner uuid;
begin
  if coalesce(auth.role(),'') <> 'authenticated' or v_user_id is null or v_aal<>'aal2' then
    raise exception 'owner_aal2_authentication_required' using errcode='42501';
  end if;
  select owner_user_id into v_owner from public.crm_messaging_control where control_key='global';
  if not found or v_owner is null or v_owner<>v_user_id then
    raise exception 'messaging_control_owner_not_configured_or_mismatch' using errcode='42501';
  end if;
  return query select c.outbound_enabled,c.updated_at
    from public.crm_messaging_control c where c.control_key='global';
end;
$function$;

create or replace function public.crm_set_messaging_outbound_enabled(
  p_enabled boolean
) returns table(outbound_enabled boolean, updated_at timestamptz)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_user_id uuid := auth.uid();
  v_aal text := coalesce(auth.jwt()->>'aal','');
  v_owner uuid;
  v_previous boolean;
begin
  if coalesce(auth.role(),'') <> 'authenticated' or v_user_id is null then
    raise exception 'owner_authentication_required' using errcode='42501';
  end if;
  if v_aal <> 'aal2' then
    raise exception 'owner_aal2_required' using errcode='42501';
  end if;

  select owner_user_id,outbound_enabled into v_owner,v_previous
    from public.crm_messaging_control
   where control_key='global'
   for update;
  if not found or v_owner is null or v_owner<>v_user_id then
    raise exception 'messaging_control_owner_not_configured_or_mismatch' using errcode='42501';
  end if;

  update public.crm_messaging_control
     set outbound_enabled=coalesce(p_enabled,false),
         updated_at=now(),
         updated_by=v_user_id
   where control_key='global';

  insert into public.crm_messaging_control_events(actor_user_id,previous_enabled,new_enabled)
  values(v_user_id,coalesce(v_previous,false),coalesce(p_enabled,false));

  return query
    select c.outbound_enabled,c.updated_at
      from public.crm_messaging_control c
     where c.control_key='global';
end;
$function$;

revoke all on function public.crm_set_messaging_outbound_enabled(boolean) from public, anon, service_role;
grant execute on function public.crm_set_messaging_outbound_enabled(boolean) to authenticated;
revoke all on function public.crm_get_messaging_control() from public, anon, service_role;
grant execute on function public.crm_get_messaging_control() to authenticated;

alter table public.crm_message_send_authorizations enable row level security;
revoke all on table public.crm_message_send_authorizations from public, anon, authenticated, service_role;

create or replace function public.crm_issue_message_send_authorization(
  p_message_id uuid,
  p_recipient_phone text,
  p_sender_phone text,
  p_channel text,
  p_provider text,
  p_content_sha256 text,
  p_executor_id text
) returns table(authorization_id uuid, expires_at timestamptz, nonce uuid)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_user_id uuid := auth.uid();
  v_aal text := coalesce(auth.jwt()->>'aal','');
  v_message public.crm_messages%rowtype;
  v_text text;
  v_recipient text;
  v_expiry timestamptz := now() + interval '90 seconds';
  v_id uuid;
  v_nonce uuid;
begin
  if coalesce(auth.role(),'') <> 'authenticated' or v_user_id is null then
    raise exception 'owner_authentication_required' using errcode='42501';
  end if;
  if v_aal <> 'aal2' then
    raise exception 'owner_aal2_required' using errcode='42501';
  end if;
  if p_channel not in ('sms','whatsapp')
     or (p_channel='sms' and p_provider not in ('telnyx_sms','samsung_phone_sms'))
     or (p_channel='whatsapp' and p_provider<>'zapclaw_whatsapp')
     or coalesce(p_recipient_phone,'') !~ '^[0-9]{10,15}$'
     or coalesce(p_sender_phone,'') !~ '^\+[1-9][0-9]{7,14}$'
     or coalesce(p_content_sha256,'') !~ '^[0-9a-f]{64}
    raise exception 'message_authorization_binding_invalid' using errcode='22023';
  end if;

  select * into v_message
    from public.crm_messages
   where id=p_message_id and user_id=v_user_id
   for update;
  if not found or v_message.status<>'approved' or v_message.send_state not in ('queued','sending') then
    raise exception 'message_not_in_owner_approved_send_state' using errcode='42501';
  end if;

  v_text := btrim(coalesce(nullif(v_message.approved_reply,''),v_message.body,''));
  v_recipient := regexp_replace(
    case when coalesce(v_message.direction,'')='inbound'
      then coalesce(v_message.from_phone,'')
      else coalesce(nullif(v_message.to_phone,''),v_message.from_phone,'')
    end,
    '[^0-9]','','g'
  );
  if v_text='' or length(v_text)>4096
     or encode(sha256(convert_to(v_text,'UTF8')),'hex')<>p_content_sha256
     or v_recipient<>p_recipient_phone
     or (p_channel='sms' and (v_message.channel<>'SMS' or v_message.lane<>'sms_transport'))
     or (p_channel='whatsapp' and (v_message.channel<>'WhatsApp' or v_message.lane<>'wa_business_transport')) then
    raise exception 'message_authorization_payload_mismatch' using errcode='42501';
  end if;

  insert into public.crm_message_send_authorizations(
    user_id,message_id,content_sha256,recipient_phone,sender_phone,channel,provider,executor_id,
    approved_by,assurance_level,expires_at
  ) values (
    v_user_id,p_message_id,p_content_sha256,p_recipient_phone,p_sender_phone,p_channel,p_provider,p_executor_id,
    v_user_id,'aal2',v_expiry
  ) returning id,nonce into v_id,v_nonce;

  return query select v_id,v_expiry,v_nonce;
end;
$function$;

create or replace function public.crm_consume_message_send_authorization(
  p_authorization_id uuid,
  p_message_id uuid,
  p_user_id uuid,
  p_actor_id uuid,
  p_recipient_phone text,
  p_sender_phone text,
  p_channel text,
  p_provider text,
  p_content_sha256 text,
  p_executor_id text,
  p_consume_request_id uuid
) returns table(consumed boolean, authorization_id uuid)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_auth public.crm_message_send_authorizations%rowtype;
  v_message public.crm_messages%rowtype;
  v_enabled boolean := false;
  v_text text;
  v_recipient text;
  v_consent text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'authorization_consume_service_role_required' using errcode='42501';
  end if;

  select outbound_enabled into v_enabled
    from public.crm_messaging_control
   where control_key='global'
   for share;
  if not found or not coalesce(v_enabled,false) then
    raise exception 'crm_messaging_global_kill_switch_engaged' using errcode='42501';
  end if;

  select * into v_auth
    from public.crm_message_send_authorizations
   where (p_authorization_id is null or id=p_authorization_id)
     and user_id=p_user_id
     and message_id=p_message_id
     and provider=p_provider
     and state='approved'
   order by created_at desc
   limit 1
   for update;
  if not found or v_auth.state<>'approved' or v_auth.expires_at<=now()
     or v_auth.user_id<>p_user_id or v_auth.approved_by<>p_actor_id
     or v_auth.message_id<>p_message_id
     or v_auth.recipient_phone<>p_recipient_phone
     or v_auth.sender_phone<>p_sender_phone
     or v_auth.channel<>p_channel or v_auth.provider<>p_provider
     or v_auth.executor_id<>p_executor_id
     or v_auth.content_sha256<>p_content_sha256
     or v_auth.assurance_level<>'aal2' then
    raise exception 'message_authorization_invalid_expired_or_replayed' using errcode='42501';
  end if;

  select * into v_message
    from public.crm_messages
   where id=p_message_id and user_id=p_user_id
   for update;
  if not found or v_message.status<>'approved' or v_message.send_state<>'sending' then
    raise exception 'message_state_changed_before_send' using errcode='42501';
  end if;

  v_text := btrim(coalesce(nullif(v_message.approved_reply,''),v_message.body,''));
  v_recipient := regexp_replace(
    case when coalesce(v_message.direction,'')='inbound'
      then coalesce(v_message.from_phone,'')
      else coalesce(nullif(v_message.to_phone,''),v_message.from_phone,'')
    end,
    '[^0-9]','','g'
  );
  if v_text='' or length(v_text)>4096
     or encode(sha256(convert_to(v_text,'UTF8')),'hex')<>p_content_sha256
     or v_recipient<>p_recipient_phone
     or (p_channel='sms' and (v_message.channel<>'SMS' or v_message.lane<>'sms_transport' or p_provider not in ('telnyx_sms','samsung_phone_sms')))
     or (p_channel='whatsapp' and (v_message.channel<>'WhatsApp' or v_message.lane<>'wa_business_transport' or p_provider<>'zapclaw_whatsapp')) then
    raise exception 'message_authorization_payload_changed' using errcode='42501';
  end if;

  select case when p_channel='sms' then sms_consent_status else whatsapp_consent_status end
    into v_consent
    from public.crm_message_contact_preferences
   where user_id=p_user_id and phone=p_recipient_phone;
  if v_consent='opted_out' or (coalesce(v_message.direction,'')<>'inbound' and coalesce(v_consent,'unknown')<>'opted_in') then
    raise exception 'message_recipient_consent_blocked' using errcode='42501';
  end if;

  update public.crm_message_send_authorizations
     set state='consumed',consumed_at=now(),consumed_by=p_executor_id,
         consume_request_id=p_consume_request_id
   where id=p_authorization_id and state='approved' and expires_at>now();
  if not found then
    raise exception 'message_authorization_already_consumed' using errcode='42501';
  end if;

  return query select true,p_authorization_id;
end;
$function$;

revoke all on function public.crm_issue_message_send_authorization(uuid,text,text,text,text,text,text) from public, anon, service_role;
grant execute on function public.crm_issue_message_send_authorization(uuid,text,text,text,text,text,text) to authenticated;
revoke all on function public.crm_consume_message_send_authorization(uuid,uuid,uuid,uuid,text,text,text,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.crm_consume_message_send_authorization(uuid,uuid,uuid,uuid,text,text,text,text,text,text,uuid) to service_role;
revoke all on function public.crm_set_messaging_outbound_enabled(boolean) from public, anon, service_role;
grant execute on function public.crm_set_messaging_outbound_enabled(boolean) to authenticated;

commit;

     or coalesce(p_executor_id,'') !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}
    raise exception 'message_authorization_binding_invalid' using errcode='22023';
  end if;

  select * into v_message
    from public.crm_messages
   where id=p_message_id and user_id=v_user_id
   for update;
  if not found or v_message.status<>'approved' or v_message.send_state not in ('queued','sending') then
    raise exception 'message_not_in_owner_approved_send_state' using errcode='42501';
  end if;

  v_text := btrim(coalesce(nullif(v_message.approved_reply,''),v_message.body,''));
  v_recipient := regexp_replace(
    case when coalesce(v_message.direction,'')='inbound'
      then coalesce(v_message.from_phone,'')
      else coalesce(nullif(v_message.to_phone,''),v_message.from_phone,'')
    end,
    '[^0-9]','','g'
  );
  if v_text='' or length(v_text)>4096
     or encode(sha256(convert_to(v_text,'UTF8')),'hex')<>p_content_sha256
     or v_recipient<>p_recipient_phone
     or (p_channel='sms' and (v_message.channel<>'SMS' or v_message.lane<>'sms_transport'))
     or (p_channel='whatsapp' and (v_message.channel<>'WhatsApp' or v_message.lane<>'wa_business_transport')) then
    raise exception 'message_authorization_payload_mismatch' using errcode='42501';
  end if;

  insert into public.crm_message_send_authorizations(
    user_id,message_id,content_sha256,recipient_phone,sender_phone,channel,provider,
    approved_by,assurance_level,expires_at
  ) values (
    v_user_id,p_message_id,p_content_sha256,p_recipient_phone,p_sender_phone,p_channel,p_provider,
    v_user_id,'aal2',v_expiry
  ) returning id,nonce into v_id,v_nonce;

  return query select v_id,v_expiry,v_nonce;
end;
$function$;

create or replace function public.crm_consume_message_send_authorization(
  p_authorization_id uuid,
  p_message_id uuid,
  p_user_id uuid,
  p_actor_id uuid,
  p_recipient_phone text,
  p_sender_phone text,
  p_channel text,
  p_provider text,
  p_content_sha256 text,
  p_executor_id text,
  p_consume_request_id uuid
) returns table(consumed boolean, authorization_id uuid)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_auth public.crm_message_send_authorizations%rowtype;
  v_message public.crm_messages%rowtype;
  v_enabled boolean := false;
  v_text text;
  v_recipient text;
  v_consent text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'authorization_consume_service_role_required' using errcode='42501';
  end if;

  select outbound_enabled into v_enabled
    from public.crm_messaging_control
   where control_key='global'
   for share;
  if not found or not coalesce(v_enabled,false) then
    raise exception 'crm_messaging_global_kill_switch_engaged' using errcode='42501';
  end if;

  select * into v_auth
    from public.crm_message_send_authorizations
   where (p_authorization_id is null or id=p_authorization_id)
     and user_id=p_user_id
     and message_id=p_message_id
     and provider=p_provider
     and state='approved'
   order by created_at desc
   limit 1
   for update;
  if not found or v_auth.state<>'approved' or v_auth.expires_at<=now()
     or v_auth.user_id<>p_user_id or v_auth.approved_by<>p_actor_id
     or v_auth.message_id<>p_message_id
     or v_auth.recipient_phone<>p_recipient_phone
     or v_auth.sender_phone<>p_sender_phone
     or v_auth.channel<>p_channel or v_auth.provider<>p_provider
     or v_auth.content_sha256<>p_content_sha256
     or v_auth.assurance_level<>'aal2' then
    raise exception 'message_authorization_invalid_expired_or_replayed' using errcode='42501';
  end if;

  select * into v_message
    from public.crm_messages
   where id=p_message_id and user_id=p_user_id
   for update;
  if not found or v_message.status<>'approved' or v_message.send_state<>'sending' then
    raise exception 'message_state_changed_before_send' using errcode='42501';
  end if;

  v_text := btrim(coalesce(nullif(v_message.approved_reply,''),v_message.body,''));
  v_recipient := regexp_replace(
    case when coalesce(v_message.direction,'')='inbound'
      then coalesce(v_message.from_phone,'')
      else coalesce(nullif(v_message.to_phone,''),v_message.from_phone,'')
    end,
    '[^0-9]','','g'
  );
  if v_text='' or length(v_text)>4096
     or encode(sha256(convert_to(v_text,'UTF8')),'hex')<>p_content_sha256
     or v_recipient<>p_recipient_phone
     or (p_channel='sms' and (v_message.channel<>'SMS' or v_message.lane<>'sms_transport' or p_provider not in ('telnyx_sms','samsung_phone_sms')))
     or (p_channel='whatsapp' and (v_message.channel<>'WhatsApp' or v_message.lane<>'wa_business_transport' or p_provider<>'zapclaw_whatsapp')) then
    raise exception 'message_authorization_payload_changed' using errcode='42501';
  end if;

  select case when p_channel='sms' then sms_consent_status else whatsapp_consent_status end
    into v_consent
    from public.crm_message_contact_preferences
   where user_id=p_user_id and phone=p_recipient_phone;
  if v_consent='opted_out' or (coalesce(v_message.direction,'')<>'inbound' and coalesce(v_consent,'unknown')<>'opted_in') then
    raise exception 'message_recipient_consent_blocked' using errcode='42501';
  end if;

  update public.crm_message_send_authorizations
     set state='consumed',consumed_at=now(),consumed_by=p_executor_id,
         consume_request_id=p_consume_request_id
   where id=p_authorization_id and state='approved' and expires_at>now();
  if not found then
    raise exception 'message_authorization_already_consumed' using errcode='42501';
  end if;

  return query select true,p_authorization_id;
end;
$function$;

revoke all on function public.crm_issue_message_send_authorization(uuid,text,text,text,text,text) from public, anon, service_role;
grant execute on function public.crm_issue_message_send_authorization(uuid,text,text,text,text,text) to authenticated;
revoke all on function public.crm_consume_message_send_authorization(uuid,uuid,uuid,uuid,text,text,text,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.crm_consume_message_send_authorization(uuid,uuid,uuid,uuid,text,text,text,text,text,text,uuid) to service_role;
revoke all on function public.crm_set_messaging_outbound_enabled(boolean) from public, anon, service_role;
grant execute on function public.crm_set_messaging_outbound_enabled(boolean) to authenticated;

commit;
 then
    raise exception 'message_authorization_binding_invalid' using errcode='22023';
  end if;

  select * into v_message
    from public.crm_messages
   where id=p_message_id and user_id=v_user_id
   for update;
  if not found or v_message.status<>'approved' or v_message.send_state not in ('queued','sending') then
    raise exception 'message_not_in_owner_approved_send_state' using errcode='42501';
  end if;

  v_text := btrim(coalesce(nullif(v_message.approved_reply,''),v_message.body,''));
  v_recipient := regexp_replace(
    case when coalesce(v_message.direction,'')='inbound'
      then coalesce(v_message.from_phone,'')
      else coalesce(nullif(v_message.to_phone,''),v_message.from_phone,'')
    end,
    '[^0-9]','','g'
  );
  if v_text='' or length(v_text)>4096
     or encode(sha256(convert_to(v_text,'UTF8')),'hex')<>p_content_sha256
     or v_recipient<>p_recipient_phone
     or (p_channel='sms' and (v_message.channel<>'SMS' or v_message.lane<>'sms_transport'))
     or (p_channel='whatsapp' and (v_message.channel<>'WhatsApp' or v_message.lane<>'wa_business_transport')) then
    raise exception 'message_authorization_payload_mismatch' using errcode='42501';
  end if;

  insert into public.crm_message_send_authorizations(
    user_id,message_id,content_sha256,recipient_phone,sender_phone,channel,provider,
    approved_by,assurance_level,expires_at
  ) values (
    v_user_id,p_message_id,p_content_sha256,p_recipient_phone,p_sender_phone,p_channel,p_provider,
    v_user_id,'aal2',v_expiry
  ) returning id,nonce into v_id,v_nonce;

  return query select v_id,v_expiry,v_nonce;
end;
$function$;

create or replace function public.crm_consume_message_send_authorization(
  p_authorization_id uuid,
  p_message_id uuid,
  p_user_id uuid,
  p_actor_id uuid,
  p_recipient_phone text,
  p_sender_phone text,
  p_channel text,
  p_provider text,
  p_content_sha256 text,
  p_executor_id text,
  p_consume_request_id uuid
) returns table(consumed boolean, authorization_id uuid)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_auth public.crm_message_send_authorizations%rowtype;
  v_message public.crm_messages%rowtype;
  v_enabled boolean := false;
  v_text text;
  v_recipient text;
  v_consent text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'authorization_consume_service_role_required' using errcode='42501';
  end if;

  select outbound_enabled into v_enabled
    from public.crm_messaging_control
   where control_key='global'
   for share;
  if not found or not coalesce(v_enabled,false) then
    raise exception 'crm_messaging_global_kill_switch_engaged' using errcode='42501';
  end if;

  select * into v_auth
    from public.crm_message_send_authorizations
   where (p_authorization_id is null or id=p_authorization_id)
     and user_id=p_user_id
     and message_id=p_message_id
     and provider=p_provider
     and state='approved'
   order by created_at desc
   limit 1
   for update;
  if not found or v_auth.state<>'approved' or v_auth.expires_at<=now()
     or v_auth.user_id<>p_user_id or v_auth.approved_by<>p_actor_id
     or v_auth.message_id<>p_message_id
     or v_auth.recipient_phone<>p_recipient_phone
     or v_auth.sender_phone<>p_sender_phone
     or v_auth.channel<>p_channel or v_auth.provider<>p_provider
     or v_auth.content_sha256<>p_content_sha256
     or v_auth.assurance_level<>'aal2' then
    raise exception 'message_authorization_invalid_expired_or_replayed' using errcode='42501';
  end if;

  select * into v_message
    from public.crm_messages
   where id=p_message_id and user_id=p_user_id
   for update;
  if not found or v_message.status<>'approved' or v_message.send_state<>'sending' then
    raise exception 'message_state_changed_before_send' using errcode='42501';
  end if;

  v_text := btrim(coalesce(nullif(v_message.approved_reply,''),v_message.body,''));
  v_recipient := regexp_replace(
    case when coalesce(v_message.direction,'')='inbound'
      then coalesce(v_message.from_phone,'')
      else coalesce(nullif(v_message.to_phone,''),v_message.from_phone,'')
    end,
    '[^0-9]','','g'
  );
  if v_text='' or length(v_text)>4096
     or encode(sha256(convert_to(v_text,'UTF8')),'hex')<>p_content_sha256
     or v_recipient<>p_recipient_phone
     or (p_channel='sms' and (v_message.channel<>'SMS' or v_message.lane<>'sms_transport' or p_provider not in ('telnyx_sms','samsung_phone_sms')))
     or (p_channel='whatsapp' and (v_message.channel<>'WhatsApp' or v_message.lane<>'wa_business_transport' or p_provider<>'zapclaw_whatsapp')) then
    raise exception 'message_authorization_payload_changed' using errcode='42501';
  end if;

  select case when p_channel='sms' then sms_consent_status else whatsapp_consent_status end
    into v_consent
    from public.crm_message_contact_preferences
   where user_id=p_user_id and phone=p_recipient_phone;
  if v_consent='opted_out' or (coalesce(v_message.direction,'')<>'inbound' and coalesce(v_consent,'unknown')<>'opted_in') then
    raise exception 'message_recipient_consent_blocked' using errcode='42501';
  end if;

  update public.crm_message_send_authorizations
     set state='consumed',consumed_at=now(),consumed_by=p_executor_id,
         consume_request_id=p_consume_request_id
   where id=p_authorization_id and state='approved' and expires_at>now();
  if not found then
    raise exception 'message_authorization_already_consumed' using errcode='42501';
  end if;

  return query select true,p_authorization_id;
end;
$function$;

revoke all on function public.crm_issue_message_send_authorization(uuid,text,text,text,text,text) from public, anon, service_role;
grant execute on function public.crm_issue_message_send_authorization(uuid,text,text,text,text,text) to authenticated;
revoke all on function public.crm_consume_message_send_authorization(uuid,uuid,uuid,uuid,text,text,text,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.crm_consume_message_send_authorization(uuid,uuid,uuid,uuid,text,text,text,text,text,text,uuid) to service_role;
revoke all on function public.crm_set_messaging_outbound_enabled(boolean) from public, anon, service_role;
grant execute on function public.crm_set_messaging_outbound_enabled(boolean) to authenticated;

commit;
