-- Copiloto V7 CRM — approved append-only payment audit ledger.
-- Draft proposal only. Do not apply to the live CRM without Miguel's
-- separate manual-backup confirmation and exact production migration approval.

begin;

create table if not exists public.crm_payment_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid not null,
  payment_method text not null,
  provider text not null check (provider in (
    'square','square_terminal','square_cash_app_pay','venmo','cash_app',
    'zelle','cash','account','manual','other'
  )),
  amount_cents bigint check (amount_cents is null or amount_cents >= 0),
  currency text not null default 'USD' check (currency='USD'),
  event_type text not null check (event_type in (
    'payment_initiated','payment_verified','payment_failed','payment_reversed',
    'payment_refunded','payment_disputed','method_corrected','details_corrected'
  )),
  verification_status text not null check (verification_status in (
    'initiated','manual_verified','provider_verified','failed','refunded','disputed','corrected'
  )),
  verification_source text not null check (verification_source in (
    'operator_attestation','square_api','paypal_api','bank_reconciliation','crm_sync'
  )),
  provider_reference text,
  verified_by uuid,
  verified_at timestamptz,
  idempotency_key text not null,
  old_snapshot jsonb,
  new_snapshot jsonb not null default '{}'::jsonb,
  reason text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint crm_payment_events_reservation_owner_fk
    foreign key(reservation_id,user_id)
    references public.crm_reservations(id,user_id) on delete restrict,
  constraint crm_payment_events_owner_idempotency_unique
    unique(user_id,idempotency_key)
);

create index if not exists crm_payment_events_owner_created_idx
  on public.crm_payment_events(user_id,created_at desc,id desc);
create index if not exists crm_payment_events_reservation_created_idx
  on public.crm_payment_events(user_id,reservation_id,created_at desc);
create index if not exists crm_payment_events_provider_reference_idx
  on public.crm_payment_events(provider,provider_reference)
  where provider_reference is not null;

alter table public.crm_payment_events enable row level security;
revoke all on public.crm_payment_events from public,anon,authenticated;
grant select on public.crm_payment_events to authenticated;
grant select,insert on public.crm_payment_events to service_role;
drop policy if exists crm_payment_events_select_own on public.crm_payment_events;
create policy crm_payment_events_select_own on public.crm_payment_events
  for select to authenticated using ((select auth.uid())=user_id);

comment on table public.crm_payment_events is
  'Append-only owner-scoped audit of payment initiation, verification, failure, correction, refund and dispute events. Never stores card numbers, CVV, bank credentials or raw provider payloads.';
comment on column public.crm_payment_events.old_snapshot is
  'Immutable payment-field snapshot before the audited reservation change; excludes passenger contact and card data.';
comment on column public.crm_payment_events.new_snapshot is
  'Immutable payment-field snapshot after the audited reservation change; excludes passenger contact and card data.';

create or replace function public.crm_payment_events_reject_mutation()
returns trigger language plpgsql security definer
set search_path=public,pg_temp
as $$
begin
  -- Cascading account deletion is allowed; direct event mutation is not.
  if pg_trigger_depth()>1 and tg_op='DELETE' then return old; end if;
  raise exception 'crm_payment_events_append_only' using errcode='42501';
end;
$$;
revoke all on function public.crm_payment_events_reject_mutation() from public,anon,authenticated,service_role;
drop trigger if exists crm_payment_events_append_only on public.crm_payment_events;
create trigger crm_payment_events_append_only
  before update or delete on public.crm_payment_events
  for each row execute function public.crm_payment_events_reject_mutation();

create or replace function public.crm_reservations_write_payment_event()
returns trigger language plpgsql security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_role text := coalesce(auth.role(),'');
  v_actor uuid;
  v_source text;
  v_reason text;
  v_provider text;
  v_event_type text;
  v_verification_status text;
  v_amount_text text;
  v_amount bigint;
  v_old jsonb;
  v_new jsonb;
  v_idempotency_key text;
begin
  if tg_op='INSERT' then
    if not coalesce(new.paid,false)
       and nullif(trim(coalesce(new.payment_method,'')),'') is null
       and nullif(trim(coalesce(new.pay_via,'')),'') is null
       and nullif(trim(coalesce(new.pay_ref,'')),'') is null then
      return new;
    end if;
    v_old := null;
    v_event_type := 'payment_initiated';
  else
    if row(new.paid,new.paid_at,new.payment_method,new.pay_via,new.pay_ref,
      new.cash_tendered,new.cash_change,new.fare,new.fare_all_in,new.tolls,
      new.toll_hits,new.wait_minutes,new.tip_amount)
      is not distinct from
      row(old.paid,old.paid_at,old.payment_method,old.pay_via,old.pay_ref,
      old.cash_tendered,old.cash_change,old.fare,old.fare_all_in,old.tolls,
      old.toll_hits,old.wait_minutes,old.tip_amount) then
      return new;
    end if;
    v_old := jsonb_build_object(
      'paid',old.paid,'paid_at',old.paid_at,'payment_method',old.payment_method,
      'pay_via',old.pay_via,'pay_ref',old.pay_ref,'cash_tendered',old.cash_tendered,
      'cash_change',old.cash_change,'fare',old.fare,'fare_all_in',old.fare_all_in,
      'tolls',old.tolls,'toll_hits',old.toll_hits,'wait_minutes',old.wait_minutes,
      'tip_amount',old.tip_amount
    );
    if coalesce(new.paid,false) and not coalesce(old.paid,false) then
      v_event_type := 'payment_verified';
    elsif coalesce(old.paid,false) and not coalesce(new.paid,false) then
      v_event_type := 'payment_reversed';
    elsif old.payment_method is distinct from new.payment_method then
      v_event_type := 'method_corrected';
    else
      v_event_type := 'details_corrected';
    end if;
  end if;

  v_new := jsonb_build_object(
    'paid',new.paid,'paid_at',new.paid_at,'payment_method',new.payment_method,
    'pay_via',new.pay_via,'pay_ref',new.pay_ref,'cash_tendered',new.cash_tendered,
    'cash_change',new.cash_change,'fare',new.fare,'fare_all_in',new.fare_all_in,
    'tolls',new.tolls,'toll_hits',new.toll_hits,'wait_minutes',new.wait_minutes,
    'tip_amount',new.tip_amount
  );

  if v_role='authenticated' then
    v_actor := auth.uid();
    v_source := case when coalesce(new.paid,false) and v_event_type='payment_verified'
      then 'operator_attestation' else 'crm_sync' end;
    v_reason := coalesce(nullif(trim(current_setting('app.crm_payment_reason',true)),''),'Payment state recorded by the CRM owner');
  elsif v_role='service_role' then
    v_actor := nullif(current_setting('app.crm_payment_actor_id',true),'')::uuid;
    v_source := coalesce(nullif(current_setting('app.crm_payment_source',true),''),'crm_sync');
    v_reason := coalesce(nullif(trim(current_setting('app.crm_payment_reason',true)),''),'Payment state updated by a trusted CRM server workflow');
  else
    v_actor := null;
    v_source := 'crm_sync';
    v_reason := 'Payment state recorded by a trusted database workflow';
  end if;
  if v_source not in ('operator_attestation','square_api','paypal_api','bank_reconciliation','crm_sync') then
    v_source := 'crm_sync';
  end if;

  v_provider := case
    when lower(coalesce(new.pay_via,'')) like '%square cash app pay%' then 'square_cash_app_pay'
    when lower(coalesce(new.pay_via,'')) like '%square terminal%' then 'square_terminal'
    when lower(coalesce(new.pay_via,'')) like '%square%' then 'square'
    when lower(coalesce(new.pay_via,'')) like '%venmo%' or lower(coalesce(new.payment_method,'')) like '%venmo%' then 'venmo'
    when lower(coalesce(new.pay_via,'')) like '%cash app%' or lower(coalesce(new.payment_method,'')) like '%cash app%' then 'cash_app'
    when lower(coalesce(new.payment_method,'')) like '%zelle%' then 'zelle'
    when lower(coalesce(new.payment_method,'')) in ('cash','efectivo') then 'cash'
    when lower(coalesce(new.payment_method,'')) in ('account','cuenta','on account') then 'account'
    when nullif(trim(coalesce(new.payment_method,'')),'') is not null then 'manual'
    else 'other'
  end;

  v_verification_status := case
    when v_event_type in ('method_corrected','details_corrected','payment_reversed') then 'corrected'
    when coalesce(new.paid,false) and v_source in ('square_api','paypal_api','bank_reconciliation') then 'provider_verified'
    when coalesce(new.paid,false) then 'manual_verified'
    when v_event_type='payment_failed' then 'failed'
    else 'initiated'
  end;
  v_amount_text := current_setting('app.crm_payment_amount_cents',true);
  if v_amount_text ~ '^[0-9]+$' then v_amount := v_amount_text::bigint; else v_amount := null; end if;
  v_idempotency_key := nullif(current_setting('app.crm_payment_idempotency_key',true),'');
  if v_idempotency_key is null then
    v_idempotency_key := 'reservation:'||new.id::text||':'||txid_current()::text||':'||v_event_type;
  end if;

  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason,metadata
  ) values (
    new.user_id,new.id,coalesce(nullif(new.payment_method,''),'Unknown'),v_provider,v_amount,'USD',
    v_event_type,v_verification_status,v_source,nullif(trim(coalesce(new.pay_ref,'')),''),
    v_actor,case when coalesce(new.paid,false) then coalesce(new.paid_at,now()) else null end,
    v_idempotency_key,v_old,v_new,left(v_reason,500),
    jsonb_build_object('trigger_table','crm_reservations','operation',tg_op)
  ) on conflict(user_id,idempotency_key) do nothing;
  return new;
end;
$$;
revoke all on function public.crm_reservations_write_payment_event() from public,anon,authenticated,service_role;
drop trigger if exists crm_reservations_payment_event_audit on public.crm_reservations;
create trigger crm_reservations_payment_event_audit
  after insert or update of paid,paid_at,payment_method,pay_via,pay_ref,
    cash_tendered,cash_change,fare,fare_all_in,tolls,toll_hits,wait_minutes,tip_amount
  on public.crm_reservations for each row
  execute function public.crm_reservations_write_payment_event();

create or replace function public.crm_record_manual_payment(
  p_user_id uuid,
  p_reservation_ids uuid[],
  p_amounts_cents bigint[],
  p_payment_method text,
  p_pay_via text,
  p_cash_tendered bigint,
  p_cash_change bigint,
  p_reason text,
  p_idempotency_key text
)
returns uuid[]
language plpgsql security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_id uuid;
  v_existing uuid[];
  v_reservation_id uuid;
  v_amount bigint;
  v_i integer;
  v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then
    raise exception 'crm_manual_payment_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null or cardinality(p_reservation_ids) is null
     or cardinality(p_reservation_ids)<1 or cardinality(p_reservation_ids)>20
     or cardinality(p_amounts_cents)<>cardinality(p_reservation_ids) then
    raise exception 'crm_manual_payment_arguments_invalid' using errcode='22023';
  end if;
  if nullif(trim(coalesce(p_payment_method,'')),'') is null
     or nullif(trim(coalesce(p_pay_via,'')),'') is null
     or nullif(trim(coalesce(p_reason,'')),'') is null
     or nullif(trim(coalesce(p_idempotency_key,'')),'') is null then
    raise exception 'crm_manual_payment_required_fields_missing' using errcode='22023';
  end if;
  if exists(select 1 from unnest(p_amounts_cents) a where a is null or a<0) then
    raise exception 'crm_manual_payment_amount_invalid' using errcode='22023';
  end if;
  select array_agg(e.id order by ids.ordinality) into v_existing
    from unnest(p_reservation_ids) with ordinality ids(reservation_id,ordinality)
    join public.crm_payment_events e
      on e.user_id=p_user_id and e.reservation_id=ids.reservation_id
     and e.idempotency_key=p_idempotency_key||':'||ids.reservation_id::text;
  if cardinality(v_existing)=cardinality(p_reservation_ids) then return v_existing; end if;
  if coalesce(cardinality(v_existing),0)>0 then raise exception 'crm_manual_payment_idempotency_conflict'; end if;

  for v_i in 1..cardinality(p_reservation_ids) loop
    v_reservation_id := p_reservation_ids[v_i];
    v_amount := p_amounts_cents[v_i];
    perform 1 from public.crm_reservations
      where id=v_reservation_id and user_id=p_user_id and coalesce(paid,false)=false
      for update;
    get diagnostics v_count = row_count;
    if v_count<>1 then raise exception 'crm_manual_payment_reservation_not_payable'; end if;
    perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
    perform set_config('app.crm_payment_source','operator_attestation',true);
    perform set_config('app.crm_payment_reason',left(p_reason,500),true);
    perform set_config('app.crm_payment_amount_cents',v_amount::text,true);
    perform set_config('app.crm_payment_idempotency_key',p_idempotency_key||':'||v_reservation_id::text,true);
    update public.crm_reservations
      set paid=true,paid_at=now(),payment_method=trim(p_payment_method),pay_via=trim(p_pay_via),
          pay_ref=null,
          cash_tendered=case when p_cash_tendered is null then null else p_cash_tendered::numeric/100 end,
          cash_change=case when p_cash_change is null then null else p_cash_change::numeric/100 end,
          status='Completed',updated_at=now()
      where id=v_reservation_id and user_id=p_user_id and coalesce(paid,false)=false;
    get diagnostics v_count = row_count;
    if v_count<>1 then raise exception 'crm_manual_payment_reservation_conflict'; end if;
    select id into v_id from public.crm_payment_events
      where user_id=p_user_id and idempotency_key=p_idempotency_key||':'||v_reservation_id::text;
    if v_id is null then raise exception 'crm_manual_payment_audit_event_missing'; end if;
    v_existing := array_append(coalesce(v_existing,'{}'::uuid[]),v_id);
  end loop;
  return v_existing;
end;
$$;

create or replace function public.crm_correct_payment_method(
  p_user_id uuid,
  p_reservation_id uuid,
  p_new_method text,
  p_reason text,
  p_idempotency_key text
)
returns uuid
language plpgsql security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_event_id uuid;
  v_row public.crm_reservations%rowtype;
begin
  if coalesce(auth.role(),'')<>'service_role' then
    raise exception 'crm_payment_correction_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null or p_reservation_id is null
     or nullif(trim(coalesce(p_new_method,'')),'') is null
     or nullif(trim(coalesce(p_reason,'')),'') is null
     or nullif(trim(coalesce(p_idempotency_key,'')),'') is null then
    raise exception 'crm_payment_correction_arguments_invalid' using errcode='22023';
  end if;
  select id into v_event_id from public.crm_payment_events
   where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if v_event_id is not null then return v_event_id; end if;

  select * into v_row from public.crm_reservations
   where id=p_reservation_id and user_id=p_user_id for update;
  if not found or not coalesce(v_row.paid,false) then
    raise exception 'crm_payment_correction_requires_paid_reservation';
  end if;
  if v_row.payment_method=trim(p_new_method) then
    raise exception 'crm_payment_correction_no_change';
  end if;

  perform set_config('app.crm_allow_paid_financial_update','yes',true);
  perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
  perform set_config('app.crm_payment_source','operator_attestation',true);
  perform set_config('app.crm_payment_reason',left(p_reason,500),true);
  perform set_config('app.crm_payment_idempotency_key',p_idempotency_key,true);
  update public.crm_reservations
    set payment_method=trim(p_new_method),
        pay_via=trim(p_new_method)||' (manual correction)',
        updated_at=now()
    where id=p_reservation_id and user_id=p_user_id and paid=true;
  select id into v_event_id from public.crm_payment_events
    where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if v_event_id is null then raise exception 'crm_payment_correction_audit_event_missing'; end if;
  return v_event_id;
end;
$$;

revoke all on function public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text) from public,anon,authenticated;
revoke all on function public.crm_correct_payment_method(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text) to service_role;
grant execute on function public.crm_correct_payment_method(uuid,uuid,text,text,text) to service_role;

commit;
