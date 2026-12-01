-- Persist a separate Android carrier-delivery receipt for SMS.
-- A local send acceptance never marks a message delivered.
begin;

create or replace function public.crm_record_phone_delivery_receipt(
  p_user_id uuid,
  p_message_id uuid,
  p_device_id text,
  p_provider_message_id text,
  p_outcome text,
  p_delivered_at timestamptz default null,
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
  normalized_provider_id text := left(trim(coalesce(p_provider_message_id, '')), 200);
  normalized_error text := left(trim(coalesce(p_error, '')), 500);
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'phone_delivery_service_role_required' using errcode = '42501';
  end if;
  if p_user_id is null or p_message_id is null
     or nullif(trim(coalesce(p_device_id, '')), '') is null
     or normalized_provider_id = ''
     or normalized_outcome not in ('delivered', 'failed')
     or (normalized_outcome = 'failed' and normalized_error = '') then
    raise exception 'phone_delivery_payload_invalid' using errcode = '22023';
  end if;

  select * into current_row
    from public.crm_messages
   where user_id = p_user_id and id = p_message_id
   for update;
  if not found then
    raise exception 'phone_delivery_message_not_found' using errcode = 'P0002';
  end if;
  if lower(coalesce(current_row.channel, '')) <> 'sms'
     or coalesce(current_row.send_via, '') <> 'muse_phone'
     or coalesce(current_row.dispatch_device_id, '') <> p_device_id
     or (current_row.provider_message_id is not null and current_row.provider_message_id <> normalized_provider_id) then
    raise exception 'phone_delivery_identity_mismatch' using errcode = '42501';
  end if;
  if coalesce(current_row.send_state, '') not in ('sent', 'indeterminate') then
    raise exception 'phone_delivery_send_not_accepted' using errcode = '40001';
  end if;

  if current_row.provider_status in ('delivered', 'failed') then
    if current_row.provider_status = normalized_outcome then
      return jsonb_build_object(
        'ok', true, 'alreadyProcessed', true,
        'sendState', current_row.send_state,
        'providerStatus', current_row.provider_status,
        'deliveryConfirmed', current_row.provider_status = 'delivered'
      );
    end if;
    raise exception 'phone_delivery_result_conflict' using errcode = '40001';
  end if;

  update public.crm_messages
     set send_state = 'sent',
         status = 'sent',
         provider_message_id = normalized_provider_id,
         provider_status = normalized_outcome,
         provider_status_at = now(),
         delivered_at = case when normalized_outcome = 'delivered' then coalesce(p_delivered_at, now()) else delivered_at end,
         provider_error_code = case when normalized_outcome = 'failed' then 'SMS_DELIVERY_FAILED' else '' end,
         send_error = case when normalized_outcome = 'failed' then normalized_error else '' end,
         dispatched_at = coalesce(dispatched_at, now()),
         dispatch_result_at = coalesce(dispatch_result_at, now()),
         updated_at = now()
   where user_id = p_user_id and id = p_message_id;

  return jsonb_build_object(
    'ok', true, 'alreadyProcessed', false,
    'sendState', 'sent',
    'providerStatus', normalized_outcome,
    'deliveryConfirmed', normalized_outcome = 'delivered'
  );
end;
$$;

revoke all on function public.crm_record_phone_delivery_receipt(uuid,uuid,text,text,text,timestamptz,text) from public, anon, authenticated;
grant execute on function public.crm_record_phone_delivery_receipt(uuid,uuid,text,text,text,timestamptz,text) to service_role;

commit;
