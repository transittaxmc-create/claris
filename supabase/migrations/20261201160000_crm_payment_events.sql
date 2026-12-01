-- Append-only, owner-scoped payment event ledger for CRM reservations.
-- Additive proposal. Do not apply to the live CRM database without Miguel's
-- backup confirmation and a separately approved migration window.
create table if not exists public.crm_payment_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid,
  actor_id uuid references auth.users(id) on delete set null,
  verified_by uuid references auth.users(id) on delete set null,
  payment_method text,
  provider text,
  amount_cents bigint check (amount_cents is null or amount_cents >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  event_type text not null check (event_type in (
    'initiated','payment_recorded','payment_method_set','payment_method_corrected',
    'payment_details_changed','manual_verified','provider_verified','failed','refunded','disputed'
  )),
  verification_status text not null check (verification_status in (
    'pending','manual_verified','provider_verified','failed','refunded','disputed','not_applicable'
  )),
  verification_source text not null check (verification_source in (
    'operator_attestation','square_api','paypal_api','bank_reconciliation','crm_sync','system'
  )),
  source text not null default 'crm_reservation_write',
  reason text not null default '',
  provider_reference text,
  external_provider text,
  external_event_id text,
  idempotency_key text,
  verified_at timestamptz,
  old_values jsonb not null default '{}'::jsonb,
  new_values jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint crm_payment_events_reservation_owner_fk
    foreign key (reservation_id, user_id)
    references public.crm_reservations(id, user_id)
    on delete set null (reservation_id)
);

create index if not exists crm_payment_events_owner_created_idx
  on public.crm_payment_events(user_id, created_at desc);
create index if not exists crm_payment_events_reservation_created_idx
  on public.crm_payment_events(user_id, reservation_id, created_at desc);
create unique index if not exists crm_payment_events_idempotency_uidx
  on public.crm_payment_events(user_id, idempotency_key)
  where idempotency_key is not null;
create unique index if not exists crm_payment_events_external_identity_uidx
  on public.crm_payment_events(user_id, external_provider, external_event_id)
  where external_provider is not null and external_event_id is not null;

alter table public.crm_payment_events enable row level security;
revoke all on public.crm_payment_events from public, anon, authenticated, service_role;
grant select on public.crm_payment_events to authenticated;
drop policy if exists crm_payment_events_select_own on public.crm_payment_events;
create policy crm_payment_events_select_own
  on public.crm_payment_events for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.crm_payment_events_capture_reservation_change()
returns trigger language plpgsql security definer
set search_path = public, auth, pg_temp
as $fn$
declare
  v_actor uuid := coalesce(auth.uid(), case when coalesce(auth.role(),'')='service_role' then nullif(current_setting('app.crm_payment_actor_id', true), '')::uuid else null end);
  v_reason text := nullif(btrim(current_setting('app.crm_payment_reason', true)), '');
  v_source text := coalesce(nullif(btrim(current_setting('app.crm_payment_source', true)), ''), 'crm_reservation_write');
  v_type text;
  v_status text := 'pending';
  v_verification_source text := 'crm_sync';
  v_provider text;
  v_amount_cents bigint := case when coalesce(auth.role(),'')='service_role' then nullif(current_setting('app.crm_payment_amount_cents', true), '')::bigint else null end;
  v_old jsonb := '{}'::jsonb;
  v_new jsonb;
begin
  -- Custom GUCs are caller-settable. Trust provider-source/amount stamps only
  -- when the database request is actually running with the CRM service role.
  if coalesce(auth.role(),'') <> 'service_role' then
    v_source := 'crm_reservation_write';
    v_reason := null;
  end if;
  if tg_op = 'UPDATE' then
    if row(new.payment_method, new.pay_via, new.paid, new.paid_at, new.pay_ref,
           new.fare, new.fare_all_in, new.tolls, new.toll_hits, new.wait_minutes,
           new.tip_amount, new.cash_tendered, new.cash_change)
       is not distinct from
       row(old.payment_method, old.pay_via, old.paid, old.paid_at, old.pay_ref,
           old.fare, old.fare_all_in, old.tolls, old.toll_hits, old.wait_minutes,
           old.tip_amount, old.cash_tendered, old.cash_change) then
      return new;
    end if;
    v_old := jsonb_build_object(
      'payment_method', old.payment_method, 'pay_via', old.pay_via,
      'paid', old.paid, 'paid_at', old.paid_at, 'pay_ref', old.pay_ref,
      'fare', old.fare, 'fare_all_in', old.fare_all_in,
      'tolls', old.tolls, 'toll_hits', old.toll_hits, 'wait_minutes', old.wait_minutes,
      'tip_amount', old.tip_amount, 'cash_tendered', old.cash_tendered, 'cash_change', old.cash_change
    );
  elsif tg_op = 'INSERT' then
    if not coalesce(new.paid, false)
       and coalesce(new.payment_method, '') = ''
       and coalesce(new.pay_via, '') = ''
       and coalesce(new.pay_ref, '') = '' then
      return new;
    end if;
  end if;

  v_new := jsonb_build_object(
    'payment_method', new.payment_method, 'pay_via', new.pay_via,
    'paid', new.paid, 'paid_at', new.paid_at, 'pay_ref', new.pay_ref,
    'fare', new.fare, 'fare_all_in', new.fare_all_in,
    'tolls', new.tolls, 'toll_hits', new.toll_hits, 'wait_minutes', new.wait_minutes,
    'tip_amount', new.tip_amount, 'cash_tendered', new.cash_tendered, 'cash_change', new.cash_change
  );
  v_provider := case
    when lower(coalesce(new.pay_via,'')) like '%square%' and lower(coalesce(new.pay_via,'')) like '%cash app%' then 'square_cash_app_pay'
    when lower(coalesce(new.pay_via,'')) like '%cash app%' or new.payment_method='Cash App' then 'cash_app'
    when lower(coalesce(new.pay_via,'')) like '%square%' or new.payment_method='Square' then 'square'
    when lower(coalesce(new.pay_via,'')) like '%venmo%' or new.payment_method='Venmo' then 'venmo'
    when lower(coalesce(new.pay_via,'')) like '%zelle%' or new.payment_method='Zelle' then 'zelle'
    when new.payment_method='Efectivo' then 'cash'
    else null
  end;

  if tg_op='INSERT' and coalesce(new.paid,false) then
    v_type := 'payment_recorded';
  elsif tg_op='INSERT' then
    v_type := 'payment_method_set';
  elsif not coalesce(old.paid,false) and coalesce(new.paid,false) then
    v_type := 'payment_recorded';
  elsif old.payment_method is distinct from new.payment_method
     or old.pay_via is distinct from new.pay_via then
    if coalesce(old.paid,false) or coalesce(new.paid,false) then
      v_type := 'payment_method_corrected';
    else
      v_type := 'payment_method_set';
    end if;
  else
    v_type := 'payment_details_changed';
  end if;

  if v_type='payment_method_corrected' then
    v_status := 'not_applicable';
    v_verification_source := 'crm_sync';
  elsif coalesce(new.paid,false) then
    if coalesce(auth.role(),'')='service_role' and v_source in ('square_api','paypal_api','bank_reconciliation') then
      v_status := 'provider_verified';
      v_verification_source := v_source;
    elsif v_actor is not null then
      v_status := 'manual_verified';
      v_verification_source := 'operator_attestation';
    else
      v_status := 'pending';
      v_verification_source := 'system';
    end if;
  end if;
  if v_type='payment_method_corrected' then
    v_reason := coalesce(v_reason,'Payment method corrected in CRM');
  else
    v_reason := coalesce(v_reason,'Payment fields changed through CRM');
  end if;

  insert into public.crm_payment_events(
    user_id,reservation_id,actor_id,verified_by,payment_method,provider,amount_cents,
    currency,event_type,verification_status,verification_source,source,reason,
    provider_reference,verified_at,old_values,new_values,idempotency_key
  ) values (
    new.user_id,new.id,v_actor,
    case when v_status in ('manual_verified','provider_verified') then v_actor else null end,
    new.payment_method,v_provider,v_amount_cents,'USD',v_type,v_status,v_verification_source,v_source,v_reason,
    nullif(new.pay_ref,''),case when v_status in ('manual_verified','provider_verified') then now() else null end,
    v_old,v_new,gen_random_uuid()::text
  );
  return new;
end;
$fn$;
revoke all on function public.crm_payment_events_capture_reservation_change() from public, anon, authenticated;
drop trigger if exists crm_payment_events_capture on public.crm_reservations;
create trigger crm_payment_events_capture
  after insert or update of payment_method,pay_via,paid,paid_at,pay_ref,fare,fare_all_in,tolls,toll_hits,wait_minutes,tip_amount,cash_tendered,cash_change
  on public.crm_reservations
  for each row execute function public.crm_payment_events_capture_reservation_change();

create or replace function public.crm_payment_events_reject_mutation()
returns trigger language plpgsql set search_path=public
as $fn$
begin
  raise exception 'crm_payment_events_append_only';
end;
$fn$;
revoke all on function public.crm_payment_events_reject_mutation() from public,anon,authenticated;
drop trigger if exists crm_payment_events_append_only on public.crm_payment_events;
create trigger crm_payment_events_append_only
  before update or delete on public.crm_payment_events
  for each row execute function public.crm_payment_events_reject_mutation();

drop function if exists public.crm_correct_payment_method(uuid,text,text,text);
create or replace function public.crm_correct_payment_method(
  p_user_id uuid,p_reservation_id uuid,p_new_payment_method text,p_new_pay_via text,p_reason text
)
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp
as $fn$
declare
  v_reservation public.crm_reservations%rowtype;
begin
  -- The API validates an authenticated AAL2 owner session before invoking this
  -- service-role-only RPC. This prevents direct authenticated updates from
  -- bypassing the paid-reservation financial lock.
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'crm_payment_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null then raise exception 'crm_payment_owner_required'; end if;
  if p_new_payment_method is null or p_new_payment_method not in ('Efectivo','Zelle','Venmo','Cash App','Square') then
    raise exception 'crm_payment_method_invalid';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 8 or length(p_reason) > 500 then
    raise exception 'crm_payment_reason_required';
  end if;
  select * into v_reservation from public.crm_reservations
   where id=p_reservation_id and user_id=p_user_id for update;
  if not found then raise exception 'crm_reservation_not_found'; end if;
  if not coalesce(v_reservation.paid,false) then raise exception 'crm_reservation_not_paid'; end if;
  if v_reservation.payment_method is not distinct from p_new_payment_method
     and v_reservation.pay_via is not distinct from coalesce(p_new_pay_via,v_reservation.pay_via) then
    raise exception 'crm_payment_method_unchanged';
  end if;
  perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
  perform set_config('app.crm_payment_reason',btrim(p_reason),true);
  perform set_config('app.crm_payment_source','owner_payment_method_correction',true);
  perform set_config('app.crm_allow_paid_financial_update','yes',true);
  update public.crm_reservations
     set payment_method=p_new_payment_method,pay_via=coalesce(p_new_pay_via,pay_via),updated_at=now()
   where id=p_reservation_id and user_id=p_user_id
   returning * into v_reservation;
  return to_jsonb(v_reservation);
end;
$fn$;
revoke all on function public.crm_correct_payment_method(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.crm_correct_payment_method(uuid,uuid,text,text,text) to service_role;

-- Permit the CRM service-role settlement RPC to advance a checkout after it
-- validates p_user_id. Authenticated browser writes remain strictly owner-bound.
create or replace function public.crm_square_checkouts_owner_guard()
returns trigger language plpgsql set search_path=public
as $guard$
declare matched bigint;
begin
 if coalesce(auth.role(),'') <> 'service_role' and new.user_id is distinct from auth.uid() then
   raise exception 'square_checkout_owner_mismatch';
 end if;
 select count(distinct r.id) into matched from public.crm_reservations r
  where r.id=any(new.reservation_ids) and r.user_id=new.user_id;
 if matched <> cardinality(new.reservation_ids) then raise exception 'square_checkout_reservation_owner_mismatch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
 if new.status in ('CREATING','PENDING','IN_PROGRESS') and exists(
  select 1 from public.crm_square_checkouts c
  where c.user_id=new.user_id and c.id<>new.id
    and c.status in ('CREATING','PENDING','IN_PROGRESS')
    and c.reservation_ids && new.reservation_ids
 ) then raise exception 'square_checkout_in_progress'; end if;
 return new;
end;
$guard$;
revoke all on function public.crm_square_checkouts_owner_guard() from public,anon;
grant execute on function public.crm_square_checkouts_owner_guard() to authenticated,service_role;

-- Square Terminal settlement is provider-verified, not an operator attestation.
drop function if exists public.crm_square_complete_checkout(uuid,text,text,timestamptz);
create or replace function public.crm_square_complete_checkout(
  p_user_id uuid,p_checkout_id uuid,p_payment_id text,p_receipt_url text,p_paid_at timestamptz
)
returns boolean language plpgsql security definer
set search_path=public,auth,pg_temp
as $sq$
declare
  c public.crm_square_checkouts%rowtype;
  affected bigint;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'square_checkout_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null then raise exception 'square_checkout_owner_required'; end if;
  select * into c from public.crm_square_checkouts
   where id=p_checkout_id and user_id=p_user_id for update;
  if not found then raise exception 'square_checkout_not_found'; end if;
  if c.status='COMPLETED' then return true; end if;
  if c.status not in ('CREATING','PENDING','IN_PROGRESS') then raise exception 'square_checkout_not_active'; end if;
  update public.crm_square_checkouts
     set status='COMPLETED',payment_id=p_payment_id,receipt_url=p_receipt_url,
         completed_at=coalesce(p_paid_at,now()),updated_at=now()
   where id=c.id and user_id=p_user_id;
  perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
  perform set_config('app.crm_payment_source','square_api',true);
  perform set_config('app.crm_payment_reason','Square Terminal payment verified through Square Payments API',true);
  perform set_config('app.crm_payment_amount_cents',case when cardinality(c.reservation_ids)=1 then (c.amount_cents+coalesce(c.tip_cents,0))::text else '' end,true);
  update public.crm_reservations
     set paid=true,paid_at=coalesce(p_paid_at,now()),payment_method='Square',
         pay_via='Square Terminal',pay_ref=p_payment_id,status='Completed',updated_at=now()
   where id=any(c.reservation_ids) and user_id=p_user_id and (paid is null or paid=false);
  get diagnostics affected=row_count;
  if affected<>cardinality(c.reservation_ids) then raise exception 'square_reservation_payment_conflict'; end if;
  return true;
end;
$sq$;
revoke all on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) to service_role;
