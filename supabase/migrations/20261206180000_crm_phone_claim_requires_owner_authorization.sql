-- Require a live, exact-payload owner approval before claiming any
-- Samsung/Muse physical SMS job. The global kill switch check remains first.
begin;

create or replace function public.crm_claim_outbox_messages(
  p_user_id uuid,
  p_device_id text,
  p_limit integer default 5,
  p_request_id uuid default null
)
returns table(
  id uuid,
  to_phone text,
  approved_reply text,
  dispatch_claim_token uuid,
  dispatch_claimed_at timestamptz,
  dispatch_attempts integer,
  created_at timestamptz,
  send_state text,
  dispatch_result_at timestamptz
)
language plpgsql
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  inserted_request_id uuid;
  existing_request public.crm_phone_dispatch_requests%rowtype;
  claimed_ids uuid[];
  claimed_snapshot jsonb;
  global_outbound_enabled boolean := false;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'dispatch_service_role_required' using errcode = '42501';
  end if;

  -- Check BEFORE idempotent replay and BEFORE claiming any row.
  -- Missing row/table or any unexpected DB error fails closed.
  select outbound_enabled into global_outbound_enabled
    from public.crm_messaging_control
   where control_key = 'global'
   for share;
  if not found or not coalesce(global_outbound_enabled, false) then
    raise exception 'crm_messaging_global_kill_switch_engaged' using errcode = '42501';
  end if;

  if p_user_id is null or nullif(trim(coalesce(p_device_id, '')), '') is null or p_request_id is null then
    raise exception 'dispatch_owner_device_or_request_missing' using errcode = '22023';
  end if;

  insert into public.crm_phone_dispatch_requests(request_id,user_id,device_id)
  values(p_request_id,p_user_id,p_device_id)
  on conflict(request_id) do nothing
  returning request_id into inserted_request_id;

  if inserted_request_id is null then
    select * into existing_request
      from public.crm_phone_dispatch_requests
     where request_id=p_request_id
     for update;
    if not found or existing_request.user_id<>p_user_id or existing_request.device_id<>p_device_id then
      raise exception 'dispatch_request_id_conflict' using errcode='42501';
    end if;
    return query
      select (entry.value->>'id')::uuid,
             coalesce(entry.value->>'to_phone',''),
             coalesce(entry.value->>'approved_reply',''),
             (entry.value->>'dispatch_claim_token')::uuid,
             (entry.value->>'dispatch_claimed_at')::timestamptz,
             coalesce((entry.value->>'dispatch_attempts')::integer,0),
             (entry.value->>'created_at')::timestamptz,
             coalesce(entry.value->>'send_state',''),
             nullif(entry.value->>'dispatch_result_at','')::timestamptz
        from jsonb_array_elements(coalesce(existing_request.claimed_messages,'[]'::jsonb))
             with ordinality as entry(value,ordinality)
       order by entry.ordinality;
    return;
  end if;

  with candidates as (
    select m.id
      from public.crm_messages m
     where m.user_id=p_user_id
       and m.status='approved'
       and lower(coalesce(m.channel,''))='sms'
       and m.send_state='queued'
       and m.lane='sms_transport'
       and exists (
         select 1
           from public.crm_message_send_authorizations authz
          where authz.user_id=m.user_id
            and authz.message_id=m.id
            and authz.state='approved'
            and authz.expires_at>now()
            and authz.channel='sms'
            and authz.provider='samsung_phone_sms'
            and authz.executor_id='watcher:' || p_device_id
            and authz.recipient_phone=regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
            and authz.content_sha256=encode(sha256(convert_to(btrim(coalesce(nullif(m.approved_reply,''),m.body,'')),'UTF8')),'hex')
       )
       and nullif(trim(coalesce(m.to_phone,'')),'') is not null
       and nullif(trim(coalesce(m.approved_reply,'')),'') is not null
       and not exists (
         select 1
           from public.crm_message_contact_preferences pref
          where pref.user_id=m.user_id
            and pref.phone=regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
            and pref.sms_consent_status='opted_out'
       )
       and (
         coalesce(m.direction,'inbound')='inbound'
         or exists (
           select 1
             from public.crm_message_contact_preferences pref
            where pref.user_id=m.user_id
              and pref.phone=regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
              and pref.sms_consent_status='opted_in'
         )
       )
     order by m.created_at asc,m.id asc
     limit greatest(1,least(coalesce(p_limit,5),20))
     for update skip locked
  ),
  claimed as (
    update public.crm_messages m
       set send_state='sending',
           send_via='muse_phone',
           dispatch_claim_token=gen_random_uuid(),
           dispatch_claimed_at=now(),
           dispatch_result_at=null,
           dispatch_device_id=p_device_id,
           dispatch_attempts=coalesce(m.dispatch_attempts,0)+1,
           provider_message_id=null,
           send_error=''
      from candidates c
     where m.id=c.id and m.user_id=p_user_id and m.send_state='queued'
     returning m.id,m.created_at
  )
  select coalesce(array_agg(claimed.id order by claimed.created_at,claimed.id),'{}'::uuid[])
    into claimed_ids
    from claimed;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id,'to_phone',m.to_phone,'approved_reply',m.approved_reply,
      'dispatch_claim_token',m.dispatch_claim_token,'dispatch_claimed_at',m.dispatch_claimed_at,
      'dispatch_attempts',m.dispatch_attempts,'created_at',m.created_at,
      'send_state',m.send_state,'dispatch_result_at',m.dispatch_result_at
    ) order by m.created_at,m.id),'[]'::jsonb)
    into claimed_snapshot
    from public.crm_messages m
   where m.user_id=p_user_id and m.id=any(claimed_ids);

  update public.crm_phone_dispatch_requests
     set claimed_message_ids=claimed_ids,claimed_messages=claimed_snapshot
   where request_id=p_request_id and user_id=p_user_id and device_id=p_device_id;

  return query
    select (entry.value->>'id')::uuid,
           coalesce(entry.value->>'to_phone',''),
           coalesce(entry.value->>'approved_reply',''),
           (entry.value->>'dispatch_claim_token')::uuid,
           (entry.value->>'dispatch_claimed_at')::timestamptz,
           coalesce((entry.value->>'dispatch_attempts')::integer,0),
           (entry.value->>'created_at')::timestamptz,
           coalesce(entry.value->>'send_state',''),
           nullif(entry.value->>'dispatch_result_at','')::timestamptz
      from jsonb_array_elements(claimed_snapshot) with ordinality as entry(value,ordinality)
     order by entry.ordinality;
end;
$function$;

revoke all on function public.crm_claim_outbox_messages(uuid,text,integer,uuid) from public, anon, authenticated;
grant execute on function public.crm_claim_outbox_messages(uuid,text,integer,uuid) to service_role;

commit;
