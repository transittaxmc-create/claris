-- Authenticated Samsung/Muse phone-dispatch claims.
-- This migration is additive and must not be applied to the live CRM until
-- Miguel confirms a restorable backup and approves the exact migration window.

begin;

alter table public.crm_messages
  add column if not exists dispatch_claim_token uuid,
  add column if not exists dispatch_claimed_at timestamptz,
  add column if not exists dispatch_result_at timestamptz,
  add column if not exists dispatch_device_id text,
  add column if not exists dispatch_attempts integer not null default 0,
  add column if not exists provider_message_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.crm_messages'::regclass
      and conname = 'crm_messages_dispatch_attempts_nonnegative'
  ) then
    alter table public.crm_messages
      add constraint crm_messages_dispatch_attempts_nonnegative
      check (dispatch_attempts >= 0) not valid;
  end if;
end $$;

alter table public.crm_messages
  validate constraint crm_messages_dispatch_attempts_nonnegative;

create unique index if not exists crm_messages_dispatch_claim_token_unique
  on public.crm_messages(dispatch_claim_token)
  where dispatch_claim_token is not null;

create unique index if not exists crm_messages_provider_message_id_unique
  on public.crm_messages(user_id, provider_message_id)
  where provider_message_id is not null and provider_message_id <> '';

create index if not exists crm_messages_phone_dispatch_queue_idx
  on public.crm_messages(user_id, created_at)
  where status = 'approved'
    and lower(channel) = 'sms'
    and send_state = 'queued';

comment on column public.crm_messages.dispatch_claim_token is
  'One-time server claim token for the authenticated Samsung/Muse phone dispatcher; device sync cannot write it.';
comment on column public.crm_messages.dispatch_claimed_at is
  'Time the phone dispatcher atomically claimed this queued message.';
comment on column public.crm_messages.dispatch_result_at is
  'Time the phone dispatcher reported local send success or failure; not carrier delivery.';
comment on column public.crm_messages.dispatch_device_id is
  'Authenticated dispatch device identifier, e.g. samsung-s26-ultra.';
comment on column public.crm_messages.dispatch_attempts is
  'Number of server-issued phone dispatch claims; retries are explicit and idempotent by CRM message ID.';
comment on column public.crm_messages.provider_message_id is
  'Optional message identifier returned by Muse/Android; does not prove carrier delivery.';

create or replace function public.crm_claim_outbox_messages(
  p_user_id uuid,
  p_device_id text,
  p_limit integer default 5
)
returns table (
  id uuid,
  to_phone text,
  approved_reply text,
  dispatch_claim_token uuid,
  dispatch_claimed_at timestamptz,
  dispatch_attempts integer,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'dispatch_service_role_required' using errcode = '42501';
  end if;
  if p_user_id is null or nullif(trim(coalesce(p_device_id, '')), '') is null then
    raise exception 'dispatch_owner_or_device_missing' using errcode = '22023';
  end if;

  return query
  with candidates as (
    select m.id
    from public.crm_messages m
    where m.user_id = p_user_id
      and m.status = 'approved'
      and lower(coalesce(m.channel, '')) = 'sms'
      and m.send_state = 'queued'
      and nullif(trim(coalesce(m.to_phone, '')), '') is not null
      and nullif(trim(coalesce(m.approved_reply, '')), '') is not null
    order by m.created_at asc, m.id asc
    limit greatest(1, least(coalesce(p_limit, 5), 20))
    for update skip locked
  ),
  claimed as (
    update public.crm_messages m
    set send_state = 'sending',
        send_via = 'muse_phone',
        dispatch_claim_token = gen_random_uuid(),
        dispatch_claimed_at = now(),
        dispatch_result_at = null,
        dispatch_device_id = p_device_id,
        dispatch_attempts = coalesce(m.dispatch_attempts, 0) + 1,
        provider_message_id = null,
        send_error = ''
    from candidates c
    where m.id = c.id
      and m.user_id = p_user_id
      and m.send_state = 'queued'
    returning m.id, m.to_phone, m.approved_reply, m.dispatch_claim_token,
              m.dispatch_claimed_at, m.dispatch_attempts, m.created_at
  )
  select claimed.id, claimed.to_phone, claimed.approved_reply,
         claimed.dispatch_claim_token, claimed.dispatch_claimed_at,
         claimed.dispatch_attempts, claimed.created_at
  from claimed;
end;
$$;

create or replace function public.crm_record_outbox_dispatch_result(
  p_user_id uuid,
  p_message_id uuid,
  p_claim_token uuid,
  p_device_id text,
  p_outcome text,
  p_provider_message_id text default null,
  p_error text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  current_row public.crm_messages%rowtype;
  normalized_outcome text := lower(trim(coalesce(p_outcome, '')));
  normalized_error text := left(trim(coalesce(p_error, '')), 500);
  normalized_provider_id text := nullif(trim(coalesce(p_provider_message_id, '')), '');
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'dispatch_service_role_required' using errcode = '42501';
  end if;
  if normalized_outcome not in ('sent', 'failed', 'indeterminate') then
    raise exception 'dispatch_outcome_invalid' using errcode = '22023';
  end if;
  if p_user_id is null or p_message_id is null or p_claim_token is null then
    raise exception 'dispatch_result_fields_missing' using errcode = '22023';
  end if;
  if normalized_outcome in ('failed', 'indeterminate') and normalized_error = '' then
    raise exception 'dispatch_failure_reason_missing' using errcode = '22023';
  end if;
  if normalized_outcome = 'sent' and normalized_provider_id is null then
    raise exception 'dispatch_provider_message_id_missing' using errcode = '22023';
  end if;

  select * into current_row
  from public.crm_messages
  where user_id = p_user_id and id = p_message_id
  for update;

  if not found then
    raise exception 'dispatch_message_not_found' using errcode = 'P0002';
  end if;
  if current_row.dispatch_claim_token is distinct from p_claim_token then
    raise exception 'dispatch_claim_mismatch' using errcode = '40001';
  end if;
  if current_row.dispatch_device_id is distinct from p_device_id then
    raise exception 'dispatch_device_mismatch' using errcode = '42501';
  end if;

  if current_row.send_state in ('sent', 'failed') and current_row.dispatch_result_at is not null then
    if normalized_outcome = current_row.send_state
       and current_row.send_state = 'sent'
       and coalesce(current_row.provider_message_id, '') = coalesce(normalized_provider_id, '') then
      return jsonb_build_object('ok', true, 'alreadyProcessed', true, 'sendState', 'sent');
    end if;
    if normalized_outcome = 'failed'
       and current_row.send_state = 'failed'
       and coalesce(current_row.send_error, '') = normalized_error then
      return jsonb_build_object('ok', true, 'alreadyProcessed', true, 'sendState', 'failed');
    end if;
    raise exception 'dispatch_result_conflict' using errcode = '40001';
  end if;

  if current_row.send_state = 'indeterminate' and current_row.dispatch_result_at is not null then
    if normalized_outcome = 'indeterminate'
       and coalesce(current_row.send_error, '') = normalized_error
       and coalesce(current_row.provider_message_id, '') = coalesce(normalized_provider_id, '') then
      return jsonb_build_object('ok', true, 'alreadyProcessed', true, 'sendState', 'indeterminate');
    end if;
    if normalized_outcome not in ('sent', 'failed') then
      raise exception 'dispatch_result_conflict' using errcode = '40001';
    end if;
  elsif current_row.send_state <> 'sending' then
    raise exception 'dispatch_message_not_claimed' using errcode = '40001';
  end if;

  update public.crm_messages
  set send_state = normalized_outcome,
      status = case when normalized_outcome = 'sent' then 'sent' else status end,
      send_via = 'muse_phone',
      send_error = case when normalized_outcome in ('failed', 'indeterminate') then normalized_error else '' end,
      provider_status = normalized_outcome,
      provider_status_at = now(),
      provider_error_code = case
        when normalized_outcome = 'failed' then 'PHONE_SEND_FAILED'
        when normalized_outcome = 'indeterminate' then 'PHONE_SEND_INDETERMINATE'
        else '' end,
      delivered_at = null,
      read_at = null,
      dispatched_at = case when normalized_outcome = 'sent' then coalesce(current_row.dispatched_at, now()) else null end,
      dispatch_result_at = now(),
      provider_message_id = case
        when normalized_outcome = 'sent' then normalized_provider_id
        when normalized_outcome = 'indeterminate' then coalesce(normalized_provider_id, current_row.provider_message_id)
        else null end
  where user_id = p_user_id and id = p_message_id;

  return jsonb_build_object('ok', true, 'alreadyProcessed', false, 'sendState', normalized_outcome);
end;
$$;

revoke all on function public.crm_claim_outbox_messages(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.crm_record_outbox_dispatch_result(uuid, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.crm_claim_outbox_messages(uuid, text, integer) to service_role;
grant execute on function public.crm_record_outbox_dispatch_result(uuid, uuid, uuid, text, text, text, text) to service_role;

commit;
