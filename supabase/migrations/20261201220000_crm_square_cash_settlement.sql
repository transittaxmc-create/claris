-- Driver-received cash is recorded as a real Square CASH Payment before Copiloto marks the trip paid.
-- Draft-only migration. CI uses disposable PostgreSQL; Production DDL remains separately gated.
create or replace function public.crm_square_cash_settle(
 p_user_id uuid,p_reservation_id uuid,p_payment_id text,p_order_id text,p_base_amount_cents bigint,p_tip_amount_cents bigint,
 p_cash_tendered_cents bigint,p_cash_change_cents bigint,p_paid_at timestamptz
)
returns uuid language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare r public.crm_reservations%rowtype;v_event_id uuid;v_paid_at timestamptz:=coalesce(p_paid_at,now());
 v_total_cents bigint:=coalesce(p_base_amount_cents,0)+coalesce(p_tip_amount_cents,0);
 v_key text:='square-cash:'||coalesce(p_payment_id,'')||':'||coalesce(p_reservation_id::text,'');
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'square_cash_settle_service_role_required' using errcode='42501';end if;
 if p_user_id is null or p_reservation_id is null then raise exception 'square_cash_owner_required';end if;
 if p_payment_id is null or trim(p_payment_id)='' or p_order_id is null or trim(p_order_id)='' then raise exception 'square_cash_provider_reference_required';end if;
 if p_base_amount_cents is null or p_base_amount_cents<=0 or p_tip_amount_cents is null or p_tip_amount_cents<0 or p_cash_tendered_cents is null or p_cash_tendered_cents<v_total_cents or p_cash_change_cents is null or p_cash_change_cents<>(p_cash_tendered_cents-v_total_cents) then raise exception 'square_cash_amounts_invalid';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 select * into r from public.crm_reservations where id=p_reservation_id and user_id=p_user_id for update;
 if not found then raise exception 'square_cash_reservation_not_found';end if;
 select id into v_event_id from public.crm_payment_events where user_id=p_user_id and idempotency_key=v_key;
 if v_event_id is not null then
  if exists(select 1 from public.crm_payment_events where id=v_event_id and reservation_id=p_reservation_id and provider_reference=p_payment_id and amount_cents=v_total_cents and new_snapshot->>'square_order_id'=p_order_id) then return v_event_id;end if;
  raise exception 'square_cash_idempotency_conflict';
 end if;
 if coalesce(r.paid,false) then
  if r.pay_ref=p_payment_id and lower(coalesce(r.payment_method,'')) in ('efectivo','cash') then raise exception 'square_cash_audit_missing_for_existing_payment';end if;
  insert into public.crm_payment_events(user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,verification_status,verification_source,provider_reference,verified_by,verified_at,idempotency_key,old_snapshot,new_snapshot,reason)
  values(p_user_id,r.id,'Efectivo','square_cash',v_total_cents,'USD','payment_verified','provider_verified','square_api',p_payment_id,p_user_id,v_paid_at,v_key,
   jsonb_build_object('paid',true,'paid_at',r.paid_at,'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref),
   jsonb_build_object('square_payment_id',p_payment_id,'square_order_id',p_order_id,'source_type','CASH','amount_cents',v_total_cents,'base_amount_cents',p_base_amount_cents,'tip_amount_cents',p_tip_amount_cents,'cash_tendered_cents',p_cash_tendered_cents,'cash_change_cents',p_cash_change_cents,'reservation_paid',true,'reservation_payment_method',r.payment_method,'reservation_pay_via',r.pay_via,'reservation_pay_ref',r.pay_ref,'reservation_payment_conflict',true,'requires_operator_review',true),
   'Square CASH Payment was provider-verified after this trip had already been paid by another tender; preserve the original trip payment and review the additional cash record') returning id into v_event_id;
  return v_event_id;
 end if;
 if exists(select 1 from public.crm_square_checkouts c where c.user_id=p_user_id and c.status in ('CREATING','PENDING','IN_PROGRESS') and c.reservation_ids @> array[p_reservation_id]::uuid[]) then raise exception 'square_checkout_in_progress';end if;
 perform set_config('app.crm_payment_actor_id',p_user_id::text,true);perform set_config('app.crm_payment_source','square_api',true);
 perform set_config('app.crm_payment_reason','Square Payments API confirmed source_type CASH',true);perform set_config('app.crm_payment_amount_cents',v_total_cents::text,true);
 update public.crm_reservations set paid=true,paid_at=v_paid_at,payment_method='Efectivo',pay_via='Square Cash',pay_ref=p_payment_id,cash_tendered=p_cash_tendered_cents::numeric/100,cash_change=p_cash_change_cents::numeric/100,status='Completed',updated_at=now() where id=r.id and user_id=p_user_id and coalesce(paid,false)=false;
 if not found then raise exception 'square_cash_reservation_payment_conflict';end if;
 insert into public.crm_payment_events(user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,verification_status,verification_source,provider_reference,verified_by,verified_at,idempotency_key,old_snapshot,new_snapshot,reason)
 values(p_user_id,r.id,'Efectivo','square_cash',v_total_cents,'USD','payment_verified','provider_verified','square_api',p_payment_id,p_user_id,v_paid_at,v_key,
  jsonb_build_object('paid',coalesce(r.paid,false),'paid_at',r.paid_at,'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref),
  jsonb_build_object('paid',true,'paid_at',v_paid_at,'payment_method','Efectivo','pay_via','Square Cash','pay_ref',p_payment_id,'square_payment_id',p_payment_id,'square_order_id',p_order_id,'source_type','CASH','base_amount_cents',p_base_amount_cents,'tip_amount_cents',p_tip_amount_cents,'amount_cents',v_total_cents,'cash_tendered_cents',p_cash_tendered_cents,'cash_change_cents',p_cash_change_cents),
  'Driver confirmed cash received; Square Payments API recorded a completed CASH tender and Copiloto settled the trip') returning id into v_event_id;
 return v_event_id;
end;$$;
revoke all on function public.crm_square_cash_settle(uuid,uuid,text,text,bigint,bigint,bigint,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_square_cash_settle(uuid,uuid,text,text,bigint,bigint,bigint,bigint,timestamptz) to service_role;
