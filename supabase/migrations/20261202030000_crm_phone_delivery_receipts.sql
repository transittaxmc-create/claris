-- Authenticated Samsung/Muse SMS carrier-delivery receipts.
-- A phone-side "sent" result is not delivery. Only a separately signed
-- Android/Muse delivery receipt may advance the CRM to carrier-confirmed.
begin;

create or replace function public.crm_record_outbox_delivery_receipt(
  p_user_id uuid,
  p_message_id uuid,
  p_claim_token uuid,
  p_device_id text,
  p_provider_message_id text,
  p_receipt_id text,
  p_outcome text,
  p_received_at timestamptz,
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
  normalized_receipt_id text := left(trim(coalesce(p_receipt_id, '')), 200);
  normalized_error text := left(trim(coalesce(p_error, '')), 500);
  event_key text;
  event_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'dispatch_service_role_required' using errcode = '42501';
  end if;
  if p_user_id is null or p_message_id is null or p_claim_token is null
     or nullif(trim(coalesce(p_device_id, '')), '') is null
     or normalized_provider_id = '' or normalized_receipt_id = ''
     or p_received_at is null
     or normalized_outcome not in ('delivered', 'undelivered') then
    raise exception 'dispatch_delivery_receipt_invalid' using errcode = '22023';
  end if;
  if normalized_outcome = 'undelivered' and normalized_error = '' then
    raise exception 'dispatch_delivery_error_missing' using errcode = '22023';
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
  if current_row.dispatch_device_id is distinct from p_device_id
     or current_row.send_via <> 'muse_phone'
     or lower(coalesce(current_row.channel, '')) <> 'sms' then
    raise exception 'dispatch_device_mismatch' using errcode = '42501';
  end if;
  if current_row.send_state not in ('sent', 'failed')
     or current_row.provider_message_id is distinct from normalized_provider_id then
    raise exception 'dispatch_delivery_without_matching_send' using errcode = '40001';
  end if;

  event_key := md5(
    'muse_phone|sms.delivery|' || p_message_id::text || '|' ||
    normalized_provider_id || '|' || normalized_receipt_id || '|' || normalized_outcome
  );
  insert into public.crm_message_provider_events(
    user_id, provider, event_key, event_type, external_message_id, payload, processed_at
  ) values (
    p_user_id, 'muse_phone', event_key, 'sms.delivery',
    normalized_provider_id,
    jsonb_build_object(
      'message_id', p_message_id,
      'provider_message_id', normalized_provider_id,
      'receipt_id', normalized_receipt_id,
      'outcome', normalized_outcome,
      'received_at', p_received_at,
      'error', nullif(normalized_error, '')
    ),
    now()
  )
  on conflict (user_id, provider, event_key) do nothing
  returning id into event_id;

  if event_id is null then
    return jsonb_build_object('ok', true, 'alreadyProcessed', true, 'providerStatus', normalized_outcome);
  end if;

  -- Ignore an older receipt rather than allowing callback reordering to
  -- downgrade a newer provider state.
  if current_row.provider_status_at is not null
     and p_received_at < current_row.provider_status_at then
    return jsonb_build_object('ok', true, 'staleReceipt', true, 'providerStatus', current_row.provider_status);
  end if;

  update public.crm_messages
     set provider_status = normalized_outcome,
         provider_status_at = p_received_at,
         delivered_at = case when normalized_outcome = 'delivered' then p_received_at else delivered_at end,
         send_state = case when normalized_outcome = 'undelivered' then 'failed' else 'sent' end,
         provider_error_code = case when normalized_outcome = 'undelivered' then 'CARRIER_UNDELIVERED' else '' end,
         send_error = case when normalized_outcome = 'undelivered' then normalized_error else '' end,
         updated_at = now()
   where user_id = p_user_id and id = p_message_id;

  return jsonb_build_object('ok', true, 'alreadyProcessed', false, 'providerStatus', normalized_outcome);
end;
$$;

revoke all on function public.crm_record_outbox_delivery_receipt(uuid,uuid,uuid,text,text,text,text,timestamptz,text) from public, anon, authenticated;
grant execute on function public.crm_record_outbox_delivery_receipt(uuid,uuid,uuid,text,text,text,text,timestamptz,text) to service_role;

commit;
