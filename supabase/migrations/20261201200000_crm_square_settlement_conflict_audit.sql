-- Preserve provider-confirmed Square captures when settlement races with another tender.
-- Draft proposal only. Apply only after Miguel authorizes the CRM manual backup and migration window.

-- Permit the server-only settlement RPC to complete a checkout after a
-- competing tender wins, while preserving the unpaid-trip rule for all client
-- checkout creation/updates. The transaction-local owner flag is meaningful
-- only together with auth.role() = service_role.
create or replace function public.crm_square_checkouts_owner_guard()
returns trigger language plpgsql set search_path=public as $
declare
  matched bigint;
  server_settlement boolean :=
    coalesce(auth.role(),'')='service_role'
    and coalesce(current_setting('app.crm_square_settlement_owner',true),'')=new.user_id::text
    and new.status='COMPLETED';
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
  if server_settlement then
    select count(distinct r.id) into matched
      from public.crm_reservations r
     where r.id=any(new.reservation_ids) and r.user_id=new.user_id;
    if matched<>cardinality(new.reservation_ids) then
      raise exception 'square_checkout_reservation_owner_mismatch';
    end if;
    return new;
  end if;
  if new.user_id is distinct from auth.uid() then
    raise exception 'square_checkout_owner_mismatch';
  end if;
  select count(distinct r.id) into matched
    from public.crm_reservations r
   where r.id=any(new.reservation_ids)
     and r.user_id=new.user_id
     and (r.paid is null or r.paid=false);
  if matched<>cardinality(new.reservation_ids) then
    raise exception 'square_checkout_reservation_paid_or_not_owned';
  end if;
  if new.status in ('CREATING','PENDING','IN_PROGRESS') and exists(
    select 1 from public.crm_square_checkouts c
     where c.user_id=new.user_id and c.id<>new.id
       and c.status in ('CREATING','PENDING','IN_PROGRESS')
       and c.reservation_ids && new.reservation_ids
  ) then
    raise exception 'square_checkout_in_progress';
  end if;
  return new;
end;
$;
revoke all on function public.crm_square_checkouts_owner_guard() from public,anon;
grant execute on function public.crm_square_checkouts_owner_guard() to authenticated;

-- Service-role settlement may update an existing checkout after another
-- provider wins the race, but it may not create or retarget checkout rows.
-- Authenticated owners still cannot create a checkout for a paid reservation.
create or replace function public.crm_square_checkouts_owner_guard()
returns trigger language plpgsql set search_path=public,auth,pg_temp as $
declare
  matched bigint;
  v_service_role boolean := coalesce(auth.role(),'')='service_role';
begin
  if v_service_role then
    if tg_op='INSERT' then raise exception 'square_checkout_service_role_insert_not_allowed'; end if;
    if new.user_id is distinct from old.user_id or new.reservation_ids is distinct from old.reservation_ids then
      raise exception 'square_checkout_service_role_retarget_not_allowed';
    end if;
  else
    if new.user_id is distinct from auth.uid() then raise exception 'square_checkout_owner_mismatch'; end if;
  end if;

  if tg_op='INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
    select count(distinct r.id) into matched from public.crm_reservations r
      where r.id=any(new.reservation_ids) and r.user_id=new.user_id and (r.paid is null or r.paid=false);
    if matched <> cardinality(new.reservation_ids) then
      raise exception 'square_checkout_reservation_paid_or_not_owned';
    end if;
  elsif new.user_id is distinct from old.user_id or new.reservation_ids is distinct from old.reservation_ids then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
    select count(distinct r.id) into matched from public.crm_reservations r
      where r.id=any(new.reservation_ids) and r.user_id=new.user_id and (r.paid is null or r.paid=false);
    if matched <> cardinality(new.reservation_ids) then
      raise exception 'square_checkout_reservation_paid_or_not_owned';
    end if;
  end if;

  if new.status in ('CREATING','PENDING','IN_PROGRESS') and exists(
    select 1 from public.crm_square_checkouts c
     where c.user_id=new.user_id and c.id<>new.id
       and c.status in ('CREATING','PENDING','IN_PROGRESS') and c.reservation_ids && new.reservation_ids
  ) then raise exception 'square_checkout_in_progress'; end if;
  return new;
end;
$;

-- Provider-verified service-role settlements may win an in-flight race and
-- must be recorded. Manual owner-confirmed payments remain blocked while a
-- Square checkout is active; the checkout settlement then audits the conflict.
create or replace function public.crm_square_reservations_payment_guard()
returns trigger language plpgsql set search_path=public,auth,pg_temp as $
declare
  v_provider_source text := coalesce(current_setting('app.crm_payment_source',true),'');
begin
  if new.paid is true and coalesce(old.paid,false)=false then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
    if exists(
      select 1 from public.crm_square_checkouts c
       where c.user_id=new.user_id and c.status in ('CREATING','PENDING','IN_PROGRESS')
         and c.reservation_ids @> array[new.id]::uuid[]
    ) and not (
      coalesce(auth.role(),'')='service_role' and v_provider_source in ('square_api','paypal_api')
    ) then
      raise exception 'square_checkout_in_progress';
    end if;
  end if;
  return new;
end;
$;

create or replace function public.crm_square_invoice_settle(
  p_user_id uuid,p_invoice_id uuid,p_payment_id text,p_paid_at timestamptz,
  p_payment_method text,p_pay_via text,p_total_cents bigint
)
returns boolean
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $sq$
declare
  i public.crm_square_invoices%rowtype;
  r public.crm_reservations%rowtype;
  v_paid_at timestamptz := coalesce(p_paid_at,now());
  v_provider text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'square_invoice_service_role_required' using errcode='42501'; end if;
  if p_user_id is null then raise exception 'square_invoice_owner_required'; end if;
  if p_payment_id is null or trim(p_payment_id)='' then raise exception 'square_payment_id_required'; end if;
  if p_total_cents is null or p_total_cents < 0 then raise exception 'square_invoice_amount_required'; end if;
  if p_payment_method is null or p_payment_method not in ('Cash App','Square') then raise exception 'square_invoice_payment_method_invalid'; end if;
  if p_pay_via is null or p_pay_via not in ('Square Cash App Pay','Square Invoice Card') then raise exception 'square_invoice_payment_source_invalid'; end if;

  select * into i from public.crm_square_invoices where id=p_invoice_id and user_id=p_user_id for update;
  if not found then raise exception 'square_invoice_not_found'; end if;
  select * into r from public.crm_reservations where id=i.reservation_id and user_id=i.user_id for update;
  if not found then raise exception 'square_invoice_reservation_not_found'; end if;
  if i.status in ('PAID','PARTIALLY_REFUNDED','REFUNDED')
     and i.payment_id is not null and i.payment_id<>p_payment_id then
    raise exception 'square_invoice_already_settled';
  end if;
  if i.status not in ('PUBLISHED','PAID','PARTIALLY_REFUNDED','REFUNDED') then
    raise exception 'square_invoice_not_published';
  end if;
  if p_total_cents<>(i.base_amount_cents+i.tip_cents) then raise exception 'square_invoice_amount_mismatch'; end if;
  if coalesce(r.paid,false) then
    if r.pay_ref=p_payment_id then
      update public.crm_square_invoices
         set status=case when i.status in ('PARTIALLY_REFUNDED','REFUNDED') then i.status else 'PAID' end,
             payment_id=p_payment_id,paid_at=v_paid_at,updated_at=now()
       where id=i.id and user_id=i.user_id;
      return true;
    end if;

    -- Square has confirmed a second provider payment after another tender
    -- already paid this trip. Preserve the original trip tender but never
    -- discard evidence of the captured Square funds.
    v_provider := case when p_payment_method='Cash App' then 'square_cash_app_pay' else 'square_invoice_card' end;
    insert into public.crm_payment_events(
      user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
      verification_status,verification_source,provider_reference,verified_by,verified_at,
      idempotency_key,old_snapshot,new_snapshot,reason
    ) values (
      p_user_id,r.id,p_payment_method,v_provider,p_total_cents,'USD','payment_verified',
      'provider_verified','square_api',p_payment_id,p_user_id,v_paid_at,
      'square-invoice-conflict:'||p_payment_id||':'||r.id::text,
      jsonb_build_object('paid',true,'paid_at',r.paid_at,'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref),
      jsonb_build_object(
        'reservation_paid',true,'reservation_paid_at',r.paid_at,
        'reservation_payment_method',r.payment_method,'reservation_pay_via',r.pay_via,
        'reservation_pay_ref',r.pay_ref,'crm_invoice_record_id',i.id,
        'square_invoice_id',i.invoice_id,'square_order_id',i.order_id,
        'square_payment_id',p_payment_id,'amount_cents',p_total_cents,
        'reservation_payment_conflict',true,'requires_operator_review',true
      ),
      'Square invoice payment was provider-verified after the trip was paid by another tender; preserve the original trip payment and review/refund the additional provider charge'
    ) on conflict(user_id,idempotency_key) do nothing;

    update public.crm_square_invoices
       set status=case when i.status in ('PARTIALLY_REFUNDED','REFUNDED') then i.status else 'PAID' end,
           payment_id=p_payment_id,paid_at=v_paid_at,updated_at=now()
     where id=i.id and user_id=i.user_id;
    return true;
  end if;

  perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
  perform set_config('app.crm_payment_source','square_api',true);
  perform set_config('app.crm_payment_reason','Square invoice payment verified against the Square Payment API',true);
  perform set_config('app.crm_payment_amount_cents',p_total_cents::text,true);
  update public.crm_reservations
     set paid=true,paid_at=v_paid_at,payment_method=p_payment_method,
         pay_via=p_pay_via,pay_ref=p_payment_id,updated_at=now()
   where id=r.id and user_id=r.user_id and (paid is null or paid=false);
  if not found then raise exception 'square_invoice_reservation_payment_conflict'; end if;

  v_provider := case when p_payment_method='Cash App' then 'square_cash_app_pay' else 'square_invoice_card' end;
  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values (
    p_user_id,r.id,p_payment_method,v_provider,p_total_cents,'USD','payment_verified',
    'provider_verified','square_api',p_payment_id,p_user_id,v_paid_at,
    'square-invoice:'||p_payment_id||':'||r.id::text,
    jsonb_build_object('paid',coalesce(r.paid,false),'paid_at',r.paid_at,'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref),
    jsonb_build_object('paid',true,'paid_at',v_paid_at,'payment_method',p_payment_method,'pay_via',p_pay_via,'pay_ref',p_payment_id,'crm_invoice_record_id',i.id,'square_invoice_id',i.invoice_id,'square_order_id',i.order_id),
    'Square invoice payment verified against the Square Payment API'
  ) on conflict(user_id,idempotency_key) do nothing;

  update public.crm_square_invoices
     set status=case when i.status in ('PARTIALLY_REFUNDED','REFUNDED') then i.status else 'PAID' end,
         payment_id=p_payment_id,paid_at=v_paid_at,error_code=null,updated_at=now()
   where id=i.id and user_id=i.user_id;
  return true;
end;
$sq$;
revoke all on function public.crm_square_invoice_settle(uuid,uuid,text,timestamptz,text,text,bigint) from public,anon,authenticated;
grant execute on function public.crm_square_invoice_settle(uuid,uuid,text,timestamptz,text,text,bigint) to service_role;

create or replace function public.crm_square_complete_checkout(
  p_user_id uuid,p_checkout_id uuid,p_payment_id text,p_receipt_url text,p_paid_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  c public.crm_square_checkouts%rowtype;
  r public.crm_reservations%rowtype;
  affected bigint := 0;
  v_paid_at timestamptz := coalesce(p_paid_at,now());
  v_amount_cents bigint;
  v_new_snapshot jsonb;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'square_checkout_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null then raise exception 'square_checkout_owner_required'; end if;
  if p_payment_id is null or trim(p_payment_id)='' then raise exception 'square_payment_id_required'; end if;

  select * into c from public.crm_square_checkouts where id=p_checkout_id and user_id=p_user_id for update;
  if not found then raise exception 'square_checkout_not_found'; end if;
  if c.status='COMPLETED' then
    if c.payment_id=p_payment_id then return true; end if;
    raise exception 'square_checkout_payment_conflict';
  end if;
  if c.status not in ('CREATING','PENDING','IN_PROGRESS') then raise exception 'square_checkout_not_active'; end if;
  if cardinality(c.reservation_ids) is null or cardinality(c.reservation_ids)=0 then raise exception 'square_checkout_reservations_missing'; end if;
  if (select count(*) from public.crm_reservations where id=any(c.reservation_ids) and user_id=p_user_id) <> cardinality(c.reservation_ids) then
    raise exception 'square_checkout_reservations_missing';
  end if;

  perform set_config('app.crm_square_settlement_owner',p_user_id::text,true);
  update public.crm_square_checkouts
     set status='COMPLETED',payment_id=p_payment_id,receipt_url=p_receipt_url,
         completed_at=v_paid_at,updated_at=now()
   where id=c.id and user_id=p_user_id;

  perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
  perform set_config('app.crm_payment_source','square_api',true);
  perform set_config('app.crm_payment_reason','Square Terminal Payment object verified by server',true);
  v_amount_cents := case when cardinality(c.reservation_ids)=1 then c.amount_cents+coalesce(c.tip_cents,0) else null end;
  perform set_config('app.crm_payment_amount_cents',coalesce(v_amount_cents::text,''),true);

  for r in
    select * from public.crm_reservations
     where id=any(c.reservation_ids) and user_id=p_user_id
     order by id for update
  loop
    if coalesce(r.paid,false) then
      if r.pay_ref is distinct from p_payment_id then
        -- A verified aggregate Terminal payment can race with another tender.
        -- Keep the original reservation untouched, but retain the Square
        -- capture as a separate provider-verified conflict requiring review.
        v_new_snapshot := jsonb_build_object(
          'reservation_paid',true,'reservation_paid_at',r.paid_at,
          'reservation_payment_method',r.payment_method,
          'reservation_pay_via',r.pay_via,'reservation_pay_ref',r.pay_ref,
          'square_payment_id',p_payment_id,'square_checkout_id',c.id,
          'environment',c.environment,
          'amount_cents',case when cardinality(c.reservation_ids)=1 then c.amount_cents+coalesce(c.tip_cents,0) else null end,
          'reservation_payment_conflict',true,'requires_operator_review',true
        );
        insert into public.crm_payment_events(
          user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
          verification_status,verification_source,provider_reference,verified_by,verified_at,
          idempotency_key,old_snapshot,new_snapshot,reason
        ) values (
          p_user_id,r.id,'Square','square_terminal',
          case when cardinality(c.reservation_ids)=1 then c.amount_cents+coalesce(c.tip_cents,0) else null end,
          'USD','payment_verified','provider_verified','square_api',p_payment_id,p_user_id,v_paid_at,
          'square-terminal-conflict:'||p_payment_id||':'||r.id::text,
          jsonb_build_object('paid',true,'paid_at',r.paid_at,'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref),
          v_new_snapshot,
          'Square Terminal payment was provider-verified after the trip was paid by another tender; preserve the original trip payment and review/refund the additional provider charge'
        ) on conflict(user_id,idempotency_key) do nothing;
      end if;
    else
      update public.crm_reservations
         set paid=true,paid_at=v_paid_at,payment_method='Square',
             pay_via='Square Terminal',pay_ref=p_payment_id,status='Completed',updated_at=now()
       where id=r.id and user_id=p_user_id and coalesce(paid,false)=false;
      if not found then raise exception 'square_reservation_payment_conflict'; end if;

      insert into public.crm_payment_events(
        user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
        verification_status,verification_source,provider_reference,verified_by,verified_at,
        idempotency_key,old_snapshot,new_snapshot,reason
      ) values (
        p_user_id,r.id,'Square','square_terminal',
        case when cardinality(c.reservation_ids)=1 then c.amount_cents+coalesce(c.tip_cents,0) else null end,
        'USD','payment_verified','provider_verified','square_api',p_payment_id,p_user_id,v_paid_at,
        'square-terminal:'||p_payment_id||':'||r.id::text,
        jsonb_build_object('paid',coalesce(r.paid,false),'paid_at',r.paid_at,'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref),
        jsonb_build_object('paid',true,'paid_at',v_paid_at,'payment_method','Square','pay_via','Square Terminal','pay_ref',p_payment_id),
        'Square Terminal Payment object verified by server'
      ) on conflict(user_id,idempotency_key) do nothing;
    end if;
    affected := affected + 1;
  end loop;

  if affected<>cardinality(c.reservation_ids) then raise exception 'square_reservation_payment_conflict'; end if;
  return true;
end;
$$;
revoke all on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) to service_role;
