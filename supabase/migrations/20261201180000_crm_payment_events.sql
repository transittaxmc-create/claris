-- Owner-scoped, append-only payment audit ledger.
-- Draft-only: this migration is exercised in disposable PostgreSQL CI and is not applied to the live CRM.
create table if not exists public.crm_payment_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid not null,
  payment_method text not null,
  provider text not null,
  amount_cents bigint check (amount_cents is null or amount_cents >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  event_type text not null check (event_type in (
    'payment_initiated','payment_verified','method_corrected','payment_detail_corrected',
    'payment_failed','payment_refunded','payment_disputed','receivable_created'
  )),
  verification_status text not null check (verification_status in (
    'initiated','manual_verified','provider_verified','failed','refunded','disputed','not_applicable'
  )),
  verification_source text not null check (verification_source in (
    'operator_attestation','square_api','paypal_api','bank_reconciliation','crm_sync'
  )),
  provider_reference text,
  verified_by uuid,
  verified_at timestamptz,
  idempotency_key text not null,
  old_snapshot jsonb not null default '{}'::jsonb,
  new_snapshot jsonb not null default '{}'::jsonb,
  reason text not null,
  created_at timestamptz not null default now(),
  -- Deliberately no reservation FK: the immutable audit trail must survive
  -- reservation archival/deletion. reservation_id remains a historical identifier.
  constraint crm_payment_events_owner_idempotency_key_key
    unique (user_id,idempotency_key)
);
create index if not exists crm_payment_events_owner_created_idx
  on public.crm_payment_events(user_id,created_at desc);
create index if not exists crm_payment_events_reservation_created_idx
  on public.crm_payment_events(user_id,reservation_id,created_at desc);

alter table public.crm_payment_events enable row level security;
revoke all on public.crm_payment_events from public,anon,authenticated;
grant select on public.crm_payment_events to authenticated;
grant select,insert on public.crm_payment_events to service_role;
drop policy if exists crm_payment_events_select_own on public.crm_payment_events;
create policy crm_payment_events_select_own on public.crm_payment_events
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.crm_payment_events_reject_mutation()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
begin
  -- Account deletion may cascade through the owner FK; direct row deletion
  -- and every UPDATE remain forbidden.
  if tg_op='DELETE' and pg_trigger_depth()>1 then return old; end if;
  raise exception 'crm_payment_events_append_only' using errcode='42501';
end;
$$;
revoke all on function public.crm_payment_events_reject_mutation() from public,anon,authenticated;
drop trigger if exists crm_payment_events_append_only on public.crm_payment_events;
create trigger crm_payment_events_append_only
  before update or delete on public.crm_payment_events
  for each row execute function public.crm_payment_events_reject_mutation();

-- Manual cash / external-transfer attestation. The API authenticates the owner
-- with AAL2; this service-role-only RPC atomically updates trips and appends events.
create or replace function public.crm_record_manual_payment(
  p_user_id uuid,
  p_reservation_ids uuid[],
  p_amounts_cents bigint[],
  p_payment_method text,
  p_pay_via text,
  p_cash_tendered_cents bigint,
  p_cash_change_cents bigint,
  p_reason text,
  p_idempotency_key text
)
returns uuid[]
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_reservation public.crm_reservations%rowtype;
  v_idx integer;
  v_paid_at timestamptz := now();
  v_event_ids uuid[] := '{}';
  v_existing_count integer;
  v_event_id uuid;
  v_provider text;
  v_method text := trim(coalesce(p_payment_method,''));
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'crm_manual_payment_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null then raise exception 'crm_manual_payment_owner_required'; end if;
  if v_method not in ('Efectivo','Cash','Zelle','Venmo','Bank Transfer','Cash App') then
    raise exception 'crm_manual_payment_method_invalid';
  end if;
  if p_reservation_ids is null or cardinality(p_reservation_ids) < 1 or cardinality(p_reservation_ids) > 20
     or p_amounts_cents is null or cardinality(p_amounts_cents) <> cardinality(p_reservation_ids)
     or cardinality(p_reservation_ids) <> (select count(distinct x) from unnest(p_reservation_ids) x)
     or exists(select 1 from unnest(p_amounts_cents) x where x is null or x <= 0) then
    raise exception 'crm_manual_payment_payload_invalid';
  end if;
  if length(coalesce(p_idempotency_key,'')) < 8 or length(p_idempotency_key) > 128 then
    raise exception 'crm_payment_idempotency_key_invalid';
  end if;
  if length(trim(coalesce(p_reason,''))) < 5 or length(p_reason) > 500 then
    raise exception 'crm_payment_reason_required';
  end if;

  select count(*) into v_existing_count
    from public.crm_payment_events
   where user_id=p_user_id
     and idempotency_key = any (
       select p_idempotency_key || ':' || x::text from unnest(p_reservation_ids) x
     );
  if v_existing_count = cardinality(p_reservation_ids) then
    if exists (
      select 1 from public.crm_payment_events e
       where e.user_id=p_user_id
         and e.idempotency_key = any (
           select p_idempotency_key || ':' || x::text from unnest(p_reservation_ids) x
         )
         and (
           e.payment_method is distinct from v_method
           or e.amount_cents is distinct from p_amounts_cents[array_position(p_reservation_ids,e.reservation_id)]
           or e.reason is distinct from trim(p_reason)
           or e.new_snapshot->>'pay_via' is distinct from coalesce(nullif(trim(p_pay_via),''),v_method || ' (manual confirmation)')
         )
    ) then raise exception 'crm_payment_idempotency_conflict'; end if;
    select array_agg(e.id order by array_position(p_reservation_ids,e.reservation_id))
      into v_event_ids
      from public.crm_payment_events e
     where e.user_id=p_user_id
       and e.idempotency_key = any (
         select p_idempotency_key || ':' || x::text from unnest(p_reservation_ids) x
       );
    return v_event_ids;
  elsif v_existing_count > 0 then
    raise exception 'crm_payment_idempotency_conflict';
  end if;

  if (select count(*) from public.crm_reservations
       where user_id=p_user_id and id=any(p_reservation_ids)) <> cardinality(p_reservation_ids) then
    raise exception 'crm_manual_payment_reservation_not_found';
  end if;
  perform 1 from public.crm_reservations
   where user_id=p_user_id and id=any(p_reservation_ids) order by id for update;
  select count(*) into v_existing_count
    from public.crm_payment_events
   where user_id=p_user_id
     and idempotency_key = any (
       select p_idempotency_key || ':' || x::text from unnest(p_reservation_ids) x
     );
  if v_existing_count = cardinality(p_reservation_ids) then
    if exists (
      select 1 from public.crm_payment_events e
       where e.user_id=p_user_id
         and e.idempotency_key = any (
           select p_idempotency_key || ':' || x::text from unnest(p_reservation_ids) x
         )
         and (
           e.payment_method is distinct from v_method
           or e.amount_cents is distinct from p_amounts_cents[array_position(p_reservation_ids,e.reservation_id)]
           or e.reason is distinct from trim(p_reason)
           or e.new_snapshot->>'pay_via' is distinct from coalesce(nullif(trim(p_pay_via),''),v_method || ' (manual confirmation)')
         )
    ) then raise exception 'crm_payment_idempotency_conflict'; end if;
    select array_agg(e.id order by array_position(p_reservation_ids,e.reservation_id))
      into v_event_ids
      from public.crm_payment_events e
     where e.user_id=p_user_id
       and e.idempotency_key = any (
         select p_idempotency_key || ':' || x::text from unnest(p_reservation_ids) x
       );
    return v_event_ids;
  elsif v_existing_count > 0 then
    raise exception 'crm_payment_idempotency_conflict';
  end if;

  v_provider := case
    when lower(v_method) in ('efectivo','cash') then 'cash'
    when v_method='Zelle' then 'zelle_manual'
    when v_method='Venmo' then 'venmo_manual'
    when v_method='Bank Transfer' then 'bank_transfer_manual'
    when v_method='Cash App' then 'cash_app_manual'
    else 'manual'
  end;

  for v_reservation in
    select * from public.crm_reservations
     where user_id=p_user_id and id=any(p_reservation_ids)
     order by id for update
  loop
    if coalesce(v_reservation.paid,false) then
      raise exception 'crm_manual_payment_reservation_already_paid';
    end if;
    if exists (
      select 1 from public.crm_square_checkouts c
       where c.user_id=p_user_id and c.status in ('CREATING','PENDING','IN_PROGRESS')
         and c.reservation_ids @> array[v_reservation.id]::uuid[]
    ) then
      raise exception 'square_checkout_in_progress';
    end if;

    v_idx := array_position(p_reservation_ids,v_reservation.id);
    update public.crm_reservations
       set paid=true,
           paid_at=v_paid_at,
           payment_method=v_method,
           pay_via=coalesce(nullif(trim(p_pay_via),''),v_method || ' (manual confirmation)'),
           pay_ref=null,
           cash_tendered=case when v_idx=1 then coalesce(p_cash_tendered_cents,0)::numeric/100 else 0 end,
           cash_change=case when v_idx=1 then coalesce(p_cash_change_cents,0)::numeric/100 else 0 end,
           status='Completed',
           updated_at=v_paid_at
     where id=v_reservation.id and user_id=p_user_id and coalesce(paid,false)=false;
    if not found then raise exception 'crm_manual_payment_reservation_conflict'; end if;

    insert into public.crm_payment_events(
      user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
      verification_status,verification_source,verified_by,verified_at,idempotency_key,
      old_snapshot,new_snapshot,reason
    ) values (
      p_user_id,v_reservation.id,v_method,v_provider,p_amounts_cents[v_idx],'USD','payment_verified',
      'manual_verified','operator_attestation',p_user_id,v_paid_at,
      p_idempotency_key || ':' || v_reservation.id::text,
      jsonb_build_object(
        'paid',coalesce(v_reservation.paid,false),'paid_at',v_reservation.paid_at,
        'payment_method',v_reservation.payment_method,'pay_via',v_reservation.pay_via,
        'pay_ref',v_reservation.pay_ref,'status',v_reservation.status
      ),
      jsonb_build_object(
        'paid',true,'paid_at',v_paid_at,'payment_method',v_method,
        'pay_via',coalesce(nullif(trim(p_pay_via),''),v_method || ' (manual confirmation)'),
        'pay_ref',null,'status','Completed'
      ),
      trim(p_reason)
    ) returning id into v_event_id;
    v_event_ids := array_append(v_event_ids,v_event_id);
  end loop;

  if cardinality(v_event_ids) <> cardinality(p_reservation_ids) then
    raise exception 'crm_manual_payment_incomplete';
  end if;
  return v_event_ids;
end;
$$;
revoke all on function public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text) from public,anon,authenticated;
grant execute on function public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text) to service_role;

-- Paid-trip payment-method corrections are append-only audit events. The receipt
-- snapshot, provider transaction, payment reference and paid timestamp are untouched.
drop function if exists public.crm_correct_payment_method(uuid,uuid,text,text,text,text);
create or replace function public.crm_correct_payment_method(
  p_user_id uuid,
  p_reservation_id uuid,
  p_expected_payment_method text,
  p_new_payment_method text,
  p_reason text,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  r public.crm_reservations%rowtype;
  v_event_id uuid;
  v_provider text;
  v_method text := trim(coalesce(p_new_payment_method,''));
  v_new_pay_via text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'crm_payment_correction_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null or p_reservation_id is null then raise exception 'crm_payment_correction_owner_required'; end if;
  if lower(v_method) not in ('efectivo','cash','zelle','venmo','bank transfer','cash app') then
    raise exception 'crm_payment_correction_method_invalid';
  end if;
  if length(trim(coalesce(p_reason,''))) < 10 or length(p_reason) > 500 then
    raise exception 'crm_payment_correction_reason_required';
  end if;
  if length(coalesce(p_idempotency_key,'')) < 8 or length(p_idempotency_key) > 128 then
    raise exception 'crm_payment_idempotency_key_invalid';
  end if;

  select id into v_event_id from public.crm_payment_events
   where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if v_event_id is not null then
    if exists(select 1 from public.crm_payment_events
       where id=v_event_id and reservation_id=p_reservation_id
         and payment_method=v_method and reason=trim(p_reason)) then
      return v_event_id;
    end if;
    raise exception 'crm_payment_idempotency_conflict';
  end if;

  select * into r from public.crm_reservations
   where id=p_reservation_id and user_id=p_user_id for update;
  if not found then raise exception 'crm_payment_correction_reservation_not_found'; end if;
  if not coalesce(r.paid,false) then raise exception 'crm_payment_correction_trip_not_paid'; end if;
  if coalesce(r.payment_method,'') is distinct from coalesce(p_expected_payment_method,'') then
    raise exception 'crm_payment_correction_stale_method' using errcode='40001';
  end if;
  if coalesce(r.payment_method,'')=v_method
     or (lower(coalesce(r.payment_method,'')) in ('cash','efectivo')
         and lower(v_method) in ('cash','efectivo')) then
    raise exception 'crm_payment_correction_no_change';
  end if;

  v_provider := case
    when lower(v_method) in ('efectivo','cash') then 'cash'
    when v_method='Zelle' then 'zelle_manual'
    when v_method='Venmo' then 'venmo_manual'
    when v_method='Bank Transfer' then 'bank_transfer_manual'
    when v_method='Cash App' then 'cash_app_manual'
    else 'manual'
  end;
  v_new_pay_via := v_method || ' (manual correction)';
  perform set_config('app.crm_allow_paid_financial_update','yes',true);

  update public.crm_reservations
     set payment_method=v_method,pay_via=v_new_pay_via,updated_at=now()
   where id=p_reservation_id and user_id=p_user_id and paid=true;

  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values (
    p_user_id,p_reservation_id,v_method,v_provider,null,'USD','method_corrected',
    'not_applicable','operator_attestation',r.pay_ref,p_user_id,null,
    p_idempotency_key,
    jsonb_build_object('payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref,'paid',r.paid,'paid_at',r.paid_at),
    jsonb_build_object('payment_method',v_method,'pay_via',v_new_pay_via,'pay_ref',r.pay_ref,'paid',r.paid,'paid_at',r.paid_at),
    trim(p_reason)
  ) returning id into v_event_id;
  return v_event_id;
end;
$$;
revoke all on function public.crm_correct_payment_method(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.crm_correct_payment_method(uuid,uuid,text,text,text,text) to service_role;

-- Replace invoice settlement with an atomic provider-verified audit write.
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
    raise exception 'square_invoice_reservation_already_paid';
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

-- Replace Terminal settlement with atomic per-trip audit events. For group checkouts,
-- amount_cents is NULL per trip because Square's aggregate is not allocated per rider.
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
    if coalesce(r.paid,false) then raise exception 'square_reservation_payment_conflict'; end if;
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
    affected := affected + 1;
  end loop;

  if affected<>cardinality(c.reservation_ids) then raise exception 'square_reservation_payment_conflict'; end if;
  return true;
end;
$$;
revoke all on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) to service_role;
 
-- Record invoice creation/publication and non-success terminal states in the
-- same append-only ledger. Successful payment verification remains owned by
-- crm_square_invoice_settle / crm_square_complete_checkout to avoid duplicates.
create or replace function public.crm_square_invoice_lifecycle_event()
returns trigger
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_role text := coalesce(auth.role(),'');
  v_actor uuid;
  v_event_type text;
  v_status text;
  v_source text;
  v_reason text;
  v_old jsonb := '{}'::jsonb;
  v_new jsonb;
begin
  if tg_op='INSERT' then
    v_event_type := 'receivable_created';
    v_status := 'not_applicable';
    v_source := 'crm_sync';
    v_reason := 'Square invoice receivable created in Copiloto; no payment has been confirmed.';
  else
    if new.status is not distinct from old.status then return new; end if;
    if new.status='PUBLISHED' then
      v_event_type := 'payment_initiated';
      v_status := 'initiated';
    elsif new.status in ('CANCELED','FAILED') then
      v_event_type := 'payment_failed';
      v_status := 'failed';
    elsif new.status in ('REFUNDED','PARTIALLY_REFUNDED') then
      -- A local invoice status is not proof that money was refunded. The
      -- authenticated reconciliation route must retrieve each Square Refund,
      -- verify COMPLETED + payment/location/currency/amount, and append one
      -- immutable event per provider refund ID. Never infer refunds here.
      return new;
    else
      -- PAID is recorded atomically by the settlement RPC; intermediate
      -- CUSTOMER_CREATED / ORDER_CREATED / DRAFT states are not payment events.
      return new;
    end if;
    v_source := case when v_role='service_role' then 'square_api' else 'crm_sync' end;
    v_reason := case
      when new.status='PUBLISHED' then 'Square confirmed the hosted invoice was published; payment remains unverified.'
      else 'Square invoice is no longer payable; no payment is recorded as received.'
    end;
    v_old := jsonb_build_object('status',old.status,'invoice_id',old.invoice_id,'payment_id',old.payment_id);
  end if;
  if v_role='service_role' then
    v_actor := coalesce(nullif(current_setting('app.crm_payment_actor_id',true),'')::uuid,new.user_id);
  elsif v_role='authenticated' then
    v_actor := auth.uid();
  else
    v_actor := null;
  end if;
  v_new := jsonb_build_object(
    'status',new.status,'invoice_id',new.invoice_id,'order_id',new.order_id,
    'payment_id',new.payment_id,'invoice_version',new.invoice_version,
    'environment',new.environment
  );
  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values (
    new.user_id,new.reservation_id,'Square Invoice','square_invoice',
    new.base_amount_cents+coalesce(new.tip_cents,0),
    'USD',v_event_type,v_status,v_source,
    coalesce(new.invoice_id,new.id::text),v_actor,null,
    'square-invoice-lifecycle:'||new.id::text||':'||v_event_type||':'||new.status||':'||txid_current()::text,
    v_old,v_new,left(v_reason,500)
  ) on conflict(user_id,idempotency_key) do nothing;
  return new;
end;
$$;
revoke all on function public.crm_square_invoice_lifecycle_event() from public,anon,authenticated,service_role;
drop trigger if exists crm_square_invoices_payment_lifecycle on public.crm_square_invoices;
create trigger crm_square_invoices_payment_lifecycle
  after insert or update of status on public.crm_square_invoices
  for each row execute function public.crm_square_invoice_lifecycle_event();

create or replace function public.crm_square_checkout_lifecycle_event()
returns trigger
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_role text := coalesce(auth.role(),'');
  v_actor uuid;
  v_event_type text;
  v_status text;
  v_source text;
  v_reason text;
  v_reservation_id uuid;
  v_old jsonb := '{}'::jsonb;
  v_new jsonb;
  v_amount bigint;
begin
  if tg_op='UPDATE' and new.status is not distinct from old.status then return new; end if;
  if new.status in ('COMPLETED') then
    -- The verified settlement RPC writes the payment_verified event.
    return new;
  elsif new.status in ('FAILED','CANCELED','CANCELLED') then
    v_event_type := 'payment_failed';
    v_status := 'failed';
    v_reason := 'Square Terminal checkout did not complete.';
  else
    v_event_type := 'payment_initiated';
    v_status := 'initiated';
    v_reason := 'Square Terminal checkout request created; payment is not yet verified.';
  end if;
  v_source := case when v_role='service_role' then 'square_api' else 'crm_sync' end;
  if v_role='service_role' then
    v_actor := coalesce(nullif(current_setting('app.crm_payment_actor_id',true),'')::uuid,new.user_id);
  elsif v_role='authenticated' then
    v_actor := auth.uid();
  else
    v_actor := null;
  end if;
  v_old := case when tg_op='UPDATE' then jsonb_build_object('status',old.status,'square_checkout_id',old.square_checkout_id,'payment_id',old.payment_id) else '{}'::jsonb end;
  v_new := jsonb_build_object('status',new.status,'square_checkout_id',new.square_checkout_id,
    'payment_id',new.payment_id,'environment',new.environment);
  v_amount := case when cardinality(new.reservation_ids)=1 then new.amount_cents+coalesce(new.tip_cents,0) else null end;
  foreach v_reservation_id in array coalesce(new.reservation_ids,'{}'::uuid[]) loop
    insert into public.crm_payment_events(
      user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
      verification_status,verification_source,provider_reference,verified_by,verified_at,
      idempotency_key,old_snapshot,new_snapshot,reason
    ) values (
      new.user_id,v_reservation_id,'Square Terminal','square_terminal',v_amount,'USD',
      v_event_type,v_status,v_source,coalesce(new.square_checkout_id,new.id::text),v_actor,null,
      'square-terminal-lifecycle:'||new.id::text||':'||v_reservation_id::text||':'||v_event_type||':'||
        case when v_event_type='payment_initiated' then 'init' else new.status end,
      v_old,v_new,left(v_reason,500)
    ) on conflict(user_id,idempotency_key) do nothing;
  end loop;
  return new;
end;
$$;
revoke all on function public.crm_square_checkout_lifecycle_event() from public,anon,authenticated,service_role;
drop trigger if exists crm_square_checkouts_payment_lifecycle on public.crm_square_checkouts;
create trigger crm_square_checkouts_payment_lifecycle
  after insert or update of status on public.crm_square_checkouts
  for each row execute function public.crm_square_checkout_lifecycle_event();


-- PayPal/Venmo Sandbox settlement. The client may create an order, but only
-- this server-only RPC can mark a reservation paid after the capture API
-- response has been independently validated by the server route.
create or replace function public.crm_paypal_venmo_settle(
  p_user_id uuid,
  p_reservation_id uuid,
  p_order_id text,
  p_capture_id text,
  p_amount_cents bigint,
  p_paid_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  r public.crm_reservations%rowtype;
  order_event public.crm_payment_events%rowtype;
  existing_event public.crm_payment_events%rowtype;
  v_paid_at timestamptz := coalesce(p_paid_at,now());
  v_idempotency_key text;
  v_reservation_snapshot jsonb;
  v_snapshot_matches boolean;
  v_elapsed_minutes bigint;
  v_current_amount_cents bigint;
  v_old_snapshot jsonb;
  v_new_snapshot jsonb;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'paypal_venmo_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null or p_reservation_id is null
     or nullif(trim(coalesce(p_order_id,'')),'') is null
     or nullif(trim(coalesce(p_capture_id,'')),'') is null
     or p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'paypal_venmo_settlement_arguments_invalid' using errcode='22023';
  end if;

  v_idempotency_key := 'paypal-venmo-capture:'||p_capture_id||':'||p_reservation_id::text;
  select * into existing_event from public.crm_payment_events
   where user_id=p_user_id and reservation_id=p_reservation_id
     and provider='venmo_paypal' and event_type='payment_verified'
     and idempotency_key=v_idempotency_key;
  if found then
    if existing_event.provider_reference=p_capture_id
       and existing_event.amount_cents=p_amount_cents
       and existing_event.new_snapshot->>'paypal_order_id'=p_order_id
       and existing_event.new_snapshot->>'environment'='sandbox' then
      return true;
    end if;
    raise exception 'paypal_venmo_capture_idempotency_conflict';
  end if;

  select * into order_event from public.crm_payment_events
   where user_id=p_user_id and reservation_id=p_reservation_id
     and provider='venmo_paypal' and event_type='payment_initiated'
     and verification_status='initiated' and verification_source='paypal_api'
     and provider_reference=p_order_id
     and new_snapshot->>'paypal_order_id'=p_order_id
     and new_snapshot->>'environment'='sandbox'
     and new_snapshot->>'payment_source'='venmo'
     and new_snapshot->>'reservation_id'=p_reservation_id::text
   order by created_at desc limit 1;
  if not found
     or order_event.amount_cents is distinct from p_amount_cents
     or order_event.new_snapshot->>'amount_cents' is distinct from p_amount_cents::text then
    raise exception 'paypal_venmo_order_not_found_or_amount_mismatch';
  end if;

  v_reservation_snapshot := order_event.new_snapshot->'reservation_snapshot';
  if v_reservation_snapshot is null or jsonb_typeof(v_reservation_snapshot) <> 'object' then
    raise exception 'paypal_venmo_reservation_snapshot_missing';
  end if;

  select * into r from public.crm_reservations
   where id=p_reservation_id and user_id=p_user_id for update;
  if not found then raise exception 'paypal_venmo_reservation_not_found'; end if;
  if coalesce(r.status,'') in ('Canceled','Cancelled') then
    raise exception 'paypal_venmo_reservation_not_payable';
  end if;

  v_snapshot_matches :=
    coalesce(r.fare,0) is not distinct from coalesce(nullif(v_reservation_snapshot->>'fare','')::numeric,0)
    and coalesce(r.fare_all_in,false) is not distinct from coalesce(nullif(v_reservation_snapshot->>'fare_all_in','')::boolean,false)
    and coalesce(r.tolls,0) is not distinct from coalesce(nullif(v_reservation_snapshot->>'tolls','')::numeric,0)
    and coalesce(r.tip_amount,0) is not distinct from coalesce(nullif(v_reservation_snapshot->>'tip_amount','')::numeric,0)
    and greatest(0,floor(coalesce(nullif(trim(r.wait_minutes::text),''),'0')::numeric))::bigint
      is not distinct from coalesce(nullif(v_reservation_snapshot->>'wait_minutes','')::numeric,0)::bigint
    and (case when r.pickup_kind='airport' then 'airport' else 'standard' end)
      is not distinct from coalesce(v_reservation_snapshot->>'pickup_kind','standard')
    and r.arrived_at is not distinct from nullif(v_reservation_snapshot->>'arrived_at','')::timestamptz
    and (case when r.flight_status='landed' then 'landed' else null end)
      is not distinct from nullif(v_reservation_snapshot->>'flight_status','')
    and (case when r.flight_status='landed' then r.flight_landed_at else null end)
      is not distinct from nullif(v_reservation_snapshot->>'flight_landed_at','')::timestamptz;

  -- The arrival timestamp can stay unchanged while elapsed wait crosses a
  -- billable minute. Recompute the current charge as a final race guard after
  -- PayPal has captured; if it differs, still record the capture but flag review.
  if r.flight_status='landed' and r.flight_landed_at is not null then
    v_elapsed_minutes := greatest(0,floor(extract(epoch from (now()-r.flight_landed_at))/60)::bigint);
  elsif r.arrived_at is not null then
    v_elapsed_minutes := greatest(0,floor(extract(epoch from (now()-r.arrived_at))/60)::bigint);
  else
    v_elapsed_minutes := greatest(0,floor(coalesce(nullif(trim(r.wait_minutes::text),''),'0')::numeric))::bigint;
  end if;
  v_current_amount_cents := round((
    case when coalesce(r.fare_all_in,false) then coalesce(r.fare,0)
      else coalesce(r.fare,0)+coalesce(r.tolls,0)
        +greatest(0,v_elapsed_minutes-case when r.pickup_kind='airport' then 30 else 15 end)
    end + coalesce(r.tip_amount,0)
  )*100)::bigint;
  v_snapshot_matches := v_snapshot_matches and v_current_amount_cents=p_amount_cents;

  v_old_snapshot := jsonb_build_object(
    'paid',coalesce(r.paid,false),'paid_at',r.paid_at,
    'payment_method',r.payment_method,'pay_via',r.pay_via,'pay_ref',r.pay_ref,
    'fare',r.fare,'fare_all_in',r.fare_all_in,'tolls',r.tolls,
    'tip_amount',r.tip_amount,'wait_minutes',r.wait_minutes,
    'pickup_kind',r.pickup_kind,'arrived_at',r.arrived_at,
    'flight_status',r.flight_status,'flight_landed_at',r.flight_landed_at
  );

  if coalesce(r.paid,false) then
    if r.pay_ref=p_capture_id and r.pay_via='PayPal Venmo' then
      v_new_snapshot := jsonb_build_object(
        'paid',true,'paid_at',coalesce(r.paid_at,v_paid_at),
        'payment_method','Venmo','pay_via','PayPal Venmo','pay_ref',p_capture_id,
        'paypal_order_id',p_order_id,'paypal_capture_id',p_capture_id,
        'environment','sandbox','payment_source','venmo',
        'amount_cents',p_amount_cents,
        'reservation_snapshot',v_reservation_snapshot,
        'reservation_snapshot_matches',v_snapshot_matches,
        'reservation_payment_conflict',false
      );
      insert into public.crm_payment_events(
        user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
        verification_status,verification_source,provider_reference,verified_by,verified_at,
        idempotency_key,old_snapshot,new_snapshot,reason
      ) values (
        p_user_id,p_reservation_id,'Venmo','venmo_paypal',p_amount_cents,'USD',
        'payment_verified','provider_verified','paypal_api',p_capture_id,p_user_id,v_paid_at,
        v_idempotency_key,v_old_snapshot,v_new_snapshot,
        case when v_snapshot_matches
          then 'PayPal Venmo capture verified; existing reservation settlement audit backfilled'
          else 'PayPal Venmo capture verified; reservation changed after checkout snapshot and requires review'
        end
      ) on conflict(user_id,idempotency_key) do nothing;
      return true;
    end if;

    -- A provider capture can race with a different payment method completing
    -- the same trip. Do not overwrite the existing tender or discard evidence
    -- of captured funds: append the provider-verified capture as a conflict
    -- requiring operator review/refund, while preserving the reservation.
    v_new_snapshot := jsonb_build_object(
      'reservation_paid',true,
      'reservation_paid_at',r.paid_at,
      'reservation_payment_method',r.payment_method,
      'reservation_pay_via',r.pay_via,
      'reservation_pay_ref',r.pay_ref,
      'reservation_snapshot',v_reservation_snapshot,
      'reservation_snapshot_matches',v_snapshot_matches,
      'paypal_order_id',p_order_id,
      'paypal_capture_id',p_capture_id,
      'environment','sandbox',
      'payment_source','venmo',
      'amount_cents',p_amount_cents,
      'reservation_payment_conflict',true,
      'requires_operator_review',true
    );
    insert into public.crm_payment_events(
      user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
      verification_status,verification_source,provider_reference,verified_by,verified_at,
      idempotency_key,old_snapshot,new_snapshot,reason
    ) values (
      p_user_id,p_reservation_id,'Venmo','venmo_paypal',p_amount_cents,'USD',
      'payment_verified','provider_verified','paypal_api',p_capture_id,p_user_id,v_paid_at,
      v_idempotency_key,v_old_snapshot,v_new_snapshot,
      'PayPal Venmo capture completed after the trip was paid by another tender; reservation was preserved and operator review/refund is required'
    ) on conflict(user_id,idempotency_key) do nothing;
    return true;
  end if;

  update public.crm_reservations
     set paid=true,paid_at=v_paid_at,payment_method='Venmo',
         pay_via='PayPal Venmo',pay_ref=p_capture_id,
         status='Completed',updated_at=now()
   where id=p_reservation_id and user_id=p_user_id and coalesce(paid,false)=false;
  if not found then raise exception 'paypal_venmo_reservation_payment_conflict'; end if;

  v_new_snapshot := jsonb_build_object(
    'paid',true,'paid_at',v_paid_at,
    'payment_method','Venmo','pay_via','PayPal Venmo','pay_ref',p_capture_id,
    'paypal_order_id',p_order_id,'paypal_capture_id',p_capture_id,
    'environment','sandbox','payment_source','venmo',
    'amount_cents',p_amount_cents,
    'reservation_snapshot',v_reservation_snapshot,
    'reservation_snapshot_matches',v_snapshot_matches
  );
  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values (
    p_user_id,p_reservation_id,'Venmo','venmo_paypal',p_amount_cents,'USD',
    'payment_verified','provider_verified','paypal_api',p_capture_id,p_user_id,v_paid_at,
    v_idempotency_key,v_old_snapshot,v_new_snapshot,
    case when v_snapshot_matches
      then 'PayPal Venmo capture verified by the server'
      else 'PayPal Venmo capture verified; reservation changed after checkout snapshot and requires review'
    end
  ) on conflict(user_id,idempotency_key) do nothing;
  return true;
end;
$$;
revoke all on function public.crm_paypal_venmo_settle(uuid,uuid,text,text,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_paypal_venmo_settle(uuid,uuid,text,text,bigint,timestamptz) to service_role;
