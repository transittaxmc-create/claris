-- Record Zelle, Venmo P2P, bank transfers and Cash App P2P as Square EXTERNAL bookkeeping payments.
-- Draft-only: disposable PostgreSQL CI exercises this RPC; do not apply to Production here.
create or replace function public.crm_square_external_settle(
  p_user_id uuid,
  p_reservation_id uuid,
  p_payment_id text,
  p_order_id text,
  p_payment_method text,
  p_external_type text,
  p_external_source text,
  p_base_amount_cents bigint,
  p_tip_amount_cents bigint,
  p_paid_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  r public.crm_reservations%rowtype;
  v_event_id uuid;
  v_paid_at timestamptz := coalesce(p_paid_at,now());
  v_total_cents bigint := coalesce(p_base_amount_cents,0)+coalesce(p_tip_amount_cents,0);
  v_key text := 'square-external:'||coalesce(p_payment_id,'')||':'||coalesce(p_reservation_id::text,'');
  v_expected_type text;
  v_expected_source text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'square_external_settle_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null or p_reservation_id is null then raise exception 'square_external_owner_required'; end if;
  if p_payment_id is null or trim(p_payment_id)='' or p_order_id is null or trim(p_order_id)='' then
    raise exception 'square_external_provider_reference_required';
  end if;
  if p_payment_method='Zelle' then v_expected_type:='BANK_TRANSFER'; v_expected_source:='Zelle';
  elsif p_payment_method='Venmo' then v_expected_type:='SOCIAL'; v_expected_source:='Venmo';
  elsif p_payment_method='Bank Transfer' then v_expected_type:='BANK_TRANSFER'; v_expected_source:='Bank Transfer';
  elsif p_payment_method='Cash App' then v_expected_type:='SOCIAL'; v_expected_source:='Cash App';
  else raise exception 'square_external_method_invalid';
  end if;
  if p_external_type is distinct from v_expected_type or p_external_source is distinct from v_expected_source then
    raise exception 'square_external_method_mapping_invalid';
  end if;
  if p_base_amount_cents is null or p_base_amount_cents<=0 or p_tip_amount_cents is null or p_tip_amount_cents<0
     or v_total_cents<=0 or v_total_cents>99999999 then
    raise exception 'square_external_amounts_invalid';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
  select * into r from public.crm_reservations
   where id=p_reservation_id and user_id=p_user_id for update;
  if not found then raise exception 'square_external_reservation_not_found'; end if;

  select id into v_event_id from public.crm_payment_events
   where user_id=p_user_id and idempotency_key=v_key;
  if v_event_id is not null then
    if exists(
      select 1 from public.crm_payment_events
       where id=v_event_id and reservation_id=p_reservation_id
         and provider_reference=p_payment_id and amount_cents=v_total_cents
         and new_snapshot->>'square_order_id'=p_order_id
         and new_snapshot->>'payment_method'=p_payment_method
         and new_snapshot->>'external_type'=p_external_type
         and new_snapshot->>'external_source'=p_external_source
    ) then return v_event_id; end if;
    raise exception 'square_external_idempotency_conflict';
  end if;

  if coalesce(r.paid,false) then
    insert into public.crm_payment_events(
      user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
      verification_status,verification_source,provider_reference,verified_by,verified_at,
      idempotency_key,old_snapshot,new_snapshot,reason
    ) values (
      p_user_id,r.id,p_payment_method,'square_external',v_total_cents,'USD','payment_verified',
      'manual_verified','operator_attestation',p_payment_id,p_user_id,v_paid_at,v_key,
      jsonb_build_object('paid',true,'paid_at',r.paid_at,'payment_method',r.payment_method,
        'pay_via',r.pay_via,'pay_ref',r.pay_ref,'status',r.status),
      jsonb_build_object('square_payment_id',p_payment_id,'square_order_id',p_order_id,
        'source_type','EXTERNAL','external_type',p_external_type,'external_source',p_external_source,
        'payment_method',p_payment_method,'amount_cents',v_total_cents,
        'base_amount_cents',p_base_amount_cents,'tip_amount_cents',p_tip_amount_cents,
        'reservation_paid',true,'reservation_payment_method',r.payment_method,
        'reservation_pay_via',r.pay_via,'reservation_pay_ref',r.pay_ref,
        'reservation_payment_conflict',true,'requires_operator_review',true),
      'Square EXTERNAL record was confirmed by Square after this trip had already been paid; the external funds were operator-attested, so preserve the original trip payment and review the additional external record'
    ) returning id into v_event_id;
    return v_event_id;
  end if;

  if exists(
    select 1 from public.crm_square_checkouts c
     where c.user_id=p_user_id and c.status in ('CREATING','PENDING','IN_PROGRESS')
       and c.reservation_ids @> array[p_reservation_id]::uuid[]
  ) then raise exception 'square_checkout_in_progress'; end if;

  perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
  perform set_config('app.crm_payment_source','square_api',true);
  perform set_config('app.crm_payment_reason','Square Payments API confirmed source_type EXTERNAL',true);
  perform set_config('app.crm_payment_amount_cents',v_total_cents::text,true);

  update public.crm_reservations
     set paid=true,paid_at=v_paid_at,payment_method=p_payment_method,
         pay_via='Square External',pay_ref=p_payment_id,
         cash_tendered=0,cash_change=0,status='Completed',updated_at=now()
   where id=r.id and user_id=p_user_id and coalesce(paid,false)=false;
  if not found then raise exception 'square_external_reservation_payment_conflict'; end if;

  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values (
    p_user_id,r.id,p_payment_method,'square_external',v_total_cents,'USD','payment_verified',
    'manual_verified','operator_attestation',p_payment_id,p_user_id,v_paid_at,v_key,
    jsonb_build_object('paid',coalesce(r.paid,false),'paid_at',r.paid_at,
      'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref,'status',r.status),
    jsonb_build_object('paid',true,'paid_at',v_paid_at,'payment_method',p_payment_method,
      'pay_via','Square External','pay_ref',p_payment_id,'square_payment_id',p_payment_id,
      'square_order_id',p_order_id,'source_type','EXTERNAL','external_type',p_external_type,
      'external_source',p_external_source,'base_amount_cents',p_base_amount_cents,
      'tip_amount_cents',p_tip_amount_cents,'amount_cents',v_total_cents),
    'Operator attested that external funds were received; Square API independently confirmed the completed EXTERNAL bookkeeping record, not the underlying bank or P2P transfer'
  ) returning id into v_event_id;
  return v_event_id;
end;
$$;

revoke all on function public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamptz) to service_role;
