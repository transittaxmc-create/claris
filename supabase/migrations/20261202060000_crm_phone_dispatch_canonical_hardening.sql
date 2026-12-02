-- Canonical CRM phone dispatch hardening.
-- The active dispatcher is the owner-scoped SQL RPC claim-token/device model.
-- The legacy HTTP attempt/lease fields and crm_dispatch_requests ledger remain
-- unused for compatibility; the HTTP route must never claim rows directly.
-- Apply only to the dedicated CRM project after a restorable backup and
-- Miguel's explicit approval of the exact migration window.

begin;

alter table public.crm_messages
  add column if not exists is_test boolean not null default false,
  add column if not exists qa_label text not null default '',
  add column if not exists qa_correlation_id uuid;

comment on column public.crm_messages.is_test is
  'Server-owned isolation flag. Test rows are never eligible for live phone dispatch.';
comment on column public.crm_messages.qa_label is
  'Visible QA label, e.g. [QA-TEST], for synthetic messages only.';
comment on column public.crm_messages.qa_correlation_id is
  'Correlation ID joining simulated inbound/outbound QA message pairs.';

create index if not exists crm_messages_live_phone_outbox_idx
  on public.crm_messages(user_id, created_at, id)
  where is_test = false
    and status = 'approved'
    and lower(channel) = 'sms'
    and send_state = 'queued';

-- Client roles must never be able to label real messages as QA or promote
-- synthetic rows into the live queue. The check is enforced at the DB edge,
-- independent of UI or REST column grants.
create or replace function public.crm_guard_message_test_fields()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      if coalesce(new.is_test,false)
         or coalesce(new.qa_label,'') <> ''
         or new.qa_correlation_id is not null then
        raise exception 'crm_test_fields_server_owned' using errcode = '42501';
      end if;
    elsif new.is_test is distinct from old.is_test
       or new.qa_label is distinct from old.qa_label
       or new.qa_correlation_id is distinct from old.qa_correlation_id then
      raise exception 'crm_test_fields_server_owned' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$;

revoke all on function public.crm_guard_message_test_fields() from public, anon, authenticated;
drop trigger if exists crm_messages_guard_test_fields on public.crm_messages;
create trigger crm_messages_guard_test_fields
before insert or update on public.crm_messages
for each row execute function public.crm_guard_message_test_fields();

alter table public.crm_phone_dispatch_requests
  add column if not exists request_hash text not null default '';

drop function if exists public.crm_claim_outbox_messages(uuid,text,integer,uuid);

create or replace function public.crm_claim_outbox_messages(
  p_user_id uuid,
  p_device_id text,
  p_limit integer default 5,
  p_request_id uuid default null,
  p_request_hash text default null,
  p_test_mode boolean default false,
  p_allowed_phones text[] default '{}'::text[]
)
returns table (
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
set search_path = public, auth, pg_temp
as $$
declare
  inserted_request_id uuid;
  existing_request public.crm_phone_dispatch_requests%rowtype;
  claimed_ids uuid[];
  claimed_snapshot jsonb;
  normalized_hash text := lower(trim(coalesce(p_request_hash, '')));
  normalized_allowed_phones text[];
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'dispatch_service_role_required' using errcode = '42501';
  end if;
  if p_user_id is null or nullif(trim(coalesce(p_device_id, '')), '') is null or p_request_id is null then
    raise exception 'dispatch_owner_device_or_request_missing' using errcode = '22023';
  end if;
  if normalized_hash !~ '^[a-f0-9]{64}(request_id,user_id,device_id,request_hash)
  values(p_request_id,p_user_id,p_device_id,normalized_hash)
  on conflict(request_id) do nothing
  returning request_id into inserted_request_id;

  if inserted_request_id is null then
    select * into existing_request
      from public.crm_phone_dispatch_requests
     where request_id=p_request_id
     for update;
    if not found
       or existing_request.user_id<>p_user_id
       or existing_request.device_id<>p_device_id
       or existing_request.request_hash<>normalized_hash then
      raise exception 'dispatch_request_id_conflict' using errcode='42501';
    end if;
    return query
      select m.id,m.to_phone,m.approved_reply,m.dispatch_claim_token,
             m.dispatch_claimed_at,m.dispatch_attempts,m.created_at,
             m.send_state,m.dispatch_result_at
        from jsonb_array_elements(coalesce(existing_request.claimed_messages,'[]'::jsonb))
             with ordinality as entry(value,ordinality)
        join public.crm_messages m
          on m.id=(entry.value->>'id')::uuid
         and m.user_id=p_user_id
       where m.is_test=false
         and m.status='approved'
         and m.send_state='sending'
         and m.send_via='muse_phone'
         and m.dispatch_claim_token=(entry.value->>'dispatch_claim_token')::uuid
         and m.dispatch_device_id=p_device_id
         and lower(coalesce(m.channel,''))='sms'
         and m.lane='sms_transport'
         and m.direction in ('inbound','outbound')
         and (
           not coalesce(p_test_mode,false)
           or case
                when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                  then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
              end = any(normalized_allowed_phones)
         )
         and (
           (
             m.direction='inbound'
             and not exists (
               select 1 from public.crm_message_contact_preferences pref
                where pref.user_id=m.user_id
                  and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                    regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                    case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                         then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                         else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                  )
                  and pref.sms_consent_status='opted_out'
             )
           )
           or
           (
             m.direction='outbound'
             and exists (
               select 1 from public.crm_message_contact_preferences pref
                where pref.user_id=m.user_id
                  and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                    regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                    case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                         then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                         else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                  )
                  and pref.sms_consent_status='opted_in'
             )
           )
         )
         and not exists (
           select 1 from public.crm_clients c
            where c.user_id=m.user_id
              and (
                (m.client_id is not null and c.id=m.client_id)
                or regexp_replace(coalesce(c.phone,''),'[^0-9]','','g') in (
                  regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                  case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                       then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                )
              )
              and 'shah'=any(regexp_split_to_array(lower(coalesce(c.name,'')),'[^a-z0-9]+'))
         )
       order by entry.ordinality;
    return;
  end if;

  with candidates as (
    select m.id
      from public.crm_messages m
     where m.user_id=p_user_id
       and m.is_test=false
       and m.status='approved'
       and lower(coalesce(m.channel,''))='sms'
       and m.lane='sms_transport'
       and m.direction in ('inbound','outbound')
       and m.send_state='queued'
       and (
         not coalesce(p_test_mode,false)
         or case
              when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
              else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
            end = any(normalized_allowed_phones)
       )
       and not exists (
         select 1
           from public.crm_clients c
          where c.user_id=m.user_id
            and (
              (m.client_id is not null and c.id=m.client_id)
              or (
                nullif(regexp_replace(coalesce(c.phone,''),'[^0-9]','','g'),'') is not null
                and (
                  regexp_replace(coalesce(c.phone,''),'[^0-9]','','g') = regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                  or regexp_replace(coalesce(c.phone,''),'[^0-9]','','g') =
                     case
                       when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                         then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                     end
                  or case
                       when length(regexp_replace(coalesce(c.phone,''),'[^0-9]','','g'))=10
                         then '1'||regexp_replace(coalesce(c.phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(c.phone,''),'[^0-9]','','g')
                     end = regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                )
              )
            )
            and 'shah' = any(regexp_split_to_array(lower(coalesce(c.name,'')),'[^a-z0-9]+'))
       )
       and nullif(trim(coalesce(m.to_phone,'')),'') is not null
       and nullif(trim(coalesce(m.approved_reply,'')),'') is not null
       and (
         (
           m.direction='inbound'
           and not exists (
             select 1
               from public.crm_message_contact_preferences pref
              where pref.user_id=m.user_id
                and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                  regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                  case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                       then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                )
                and pref.sms_consent_status='opted_out'
           )
         )
         or
         (
           m.direction='outbound'
           and exists (
             select 1
               from public.crm_message_contact_preferences pref
              where pref.user_id=m.user_id
                and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                  regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                  case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                       then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                )
                and pref.sms_consent_status='opted_in'
           )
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
     where m.id=c.id and m.user_id=p_user_id and m.send_state='queued' and m.is_test=false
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
   where m.user_id=p_user_id and m.id=any(claimed_ids) and m.is_test=false;

  update public.crm_phone_dispatch_requests
     set claimed_message_ids=claimed_ids,claimed_messages=claimed_snapshot
   where request_id=p_request_id and user_id=p_user_id and device_id=p_device_id
     and request_hash=normalized_hash;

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
$$;

revoke all on function public.crm_claim_outbox_messages(uuid,text,integer,uuid,text,boolean,text[]) from public,anon,authenticated;
grant execute on function public.crm_claim_outbox_messages(uuid,text,integer,uuid,text,boolean,text[]) to service_role;

commit;
 then
    raise exception 'dispatch_request_hash_invalid' using errcode = '22023';
  end if;
  if coalesce(p_test_mode,false) then
    if coalesce(cardinality(p_allowed_phones),0)=0
       or exists(select 1 from unnest(p_allowed_phones) p where p !~ '^[0-9]{8,15}(request_id,user_id,device_id,request_hash)
  values(p_request_id,p_user_id,p_device_id,normalized_hash)
  on conflict(request_id) do nothing
  returning request_id into inserted_request_id;

  if inserted_request_id is null then
    select * into existing_request
      from public.crm_phone_dispatch_requests
     where request_id=p_request_id
     for update;
    if not found
       or existing_request.user_id<>p_user_id
       or existing_request.device_id<>p_device_id
       or existing_request.request_hash<>normalized_hash then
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
       and m.is_test=false
       and m.status='approved'
       and lower(coalesce(m.channel,''))='sms'
       and m.lane='sms_transport'
       and m.direction in ('inbound','outbound')
       and m.send_state='queued'
       and nullif(trim(coalesce(m.to_phone,'')),'') is not null
       and nullif(trim(coalesce(m.approved_reply,'')),'') is not null
       and (
         (
           m.direction='inbound'
           and not exists (
             select 1
               from public.crm_message_contact_preferences pref
              where pref.user_id=m.user_id
                and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                  regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                  case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                       then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                )
                and pref.sms_consent_status='opted_out'
           )
         )
         or
         (
           m.direction='outbound'
           and exists (
             select 1
               from public.crm_message_contact_preferences pref
              where pref.user_id=m.user_id
                and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                  regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                  case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                       then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                )
                and pref.sms_consent_status='opted_in'
           )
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
     where m.id=c.id and m.user_id=p_user_id and m.send_state='queued' and m.is_test=false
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
   where m.user_id=p_user_id and m.id=any(claimed_ids) and m.is_test=false;

  update public.crm_phone_dispatch_requests
     set claimed_message_ids=claimed_ids,claimed_messages=claimed_snapshot
   where request_id=p_request_id and user_id=p_user_id and device_id=p_device_id
     and request_hash=normalized_hash;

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
$$;

revoke all on function public.crm_claim_outbox_messages(uuid,text,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.crm_claim_outbox_messages(uuid,text,integer,uuid,text) to service_role;

commit;
) then
      raise exception 'dispatch_test_allowlist_required' using errcode = '22023';
    end if;
    select coalesce(array_agg(distinct case when length(p)=10 then '1'||p else p end),'{}'::text[])
      into normalized_allowed_phones
      from unnest(p_allowed_phones) p;
  else
    normalized_allowed_phones := '{}'::text[];
  end if;

  insert into public.crm_phone_dispatch_requests(request_id,user_id,device_id,request_hash)
  values(p_request_id,p_user_id,p_device_id,normalized_hash)
  on conflict(request_id) do nothing
  returning request_id into inserted_request_id;

  if inserted_request_id is null then
    select * into existing_request
      from public.crm_phone_dispatch_requests
     where request_id=p_request_id
     for update;
    if not found
       or existing_request.user_id<>p_user_id
       or existing_request.device_id<>p_device_id
       or existing_request.request_hash<>normalized_hash then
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
       and m.is_test=false
       and m.status='approved'
       and lower(coalesce(m.channel,''))='sms'
       and m.lane='sms_transport'
       and m.direction in ('inbound','outbound')
       and m.send_state='queued'
       and nullif(trim(coalesce(m.to_phone,'')),'') is not null
       and nullif(trim(coalesce(m.approved_reply,'')),'') is not null
       and (
         (
           m.direction='inbound'
           and not exists (
             select 1
               from public.crm_message_contact_preferences pref
              where pref.user_id=m.user_id
                and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                  regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                  case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                       then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                )
                and pref.sms_consent_status='opted_out'
           )
         )
         or
         (
           m.direction='outbound'
           and exists (
             select 1
               from public.crm_message_contact_preferences pref
              where pref.user_id=m.user_id
                and regexp_replace(coalesce(pref.phone,''),'[^0-9]','','g') in (
                  regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'),
                  case when length(regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g'))=10
                       then '1'||regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g')
                       else regexp_replace(coalesce(m.to_phone,''),'[^0-9]','','g') end
                )
                and pref.sms_consent_status='opted_in'
           )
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
     where m.id=c.id and m.user_id=p_user_id and m.send_state='queued' and m.is_test=false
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
   where m.user_id=p_user_id and m.id=any(claimed_ids) and m.is_test=false;

  update public.crm_phone_dispatch_requests
     set claimed_message_ids=claimed_ids,claimed_messages=claimed_snapshot
   where request_id=p_request_id and user_id=p_user_id and device_id=p_device_id
     and request_hash=normalized_hash;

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
$$;

revoke all on function public.crm_claim_outbox_messages(uuid,text,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.crm_claim_outbox_messages(uuid,text,integer,uuid,text) to service_role;

commit;
