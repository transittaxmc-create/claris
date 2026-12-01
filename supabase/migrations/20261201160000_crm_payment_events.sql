-- Append-only payment audit ledger for CRM reservations.
-- Additive only. Never applied automatically to the live CRM database.
create table if not exists public.crm_payment_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid,
  actor_id uuid references auth.users(id) on delete set null,
  actor_type text not null default 'user' check (actor_type in ('user','system')),
  event_type text not null check (event_type in (
    'payment_recorded',
    'payment_method_set',
    'payment_method_corrected',
    'payment_details_changed'
  )),
  source text not null default 'crm_reservation_write',
  reason text not null default 'Payment fields changed through CRM',
  old_values jsonb not null default '{}'::jsonb,
  new_values jsonb not null default '{}'::jsonb,
  external_provider text,
  external_event_id text,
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
create unique index if not exists crm_payment_events_external_identity_uidx
  on public.crm_payment_events(user_id, external_provider, external_event_id)
  where external_provider is not null and external_event_id is not null;

alter table public.crm_payment_events enable row level security;
revoke all on public.crm_payment_events from anon, authenticated;
grant select on public.crm_payment_events to authenticated;
drop policy if exists crm_payment_events_select_own on public.crm_payment_events;
create policy crm_payment_events_select_own
  on public.crm_payment_events for select to authenticated
  using ((select auth.uid()) = user_id);

-- The trigger runs as the migration owner so clients cannot forge or edit ledger rows.
create or replace function public.crm_payment_events_capture_reservation_change()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_reason text := nullif(btrim(current_setting('app.crm_payment_reason', true)), '');
  v_source text := nullif(btrim(current_setting('app.crm_payment_source', true)), '');
  v_type text;
  v_old jsonb := '{}'::jsonb;
  v_new jsonb;
begin
  if tg_op = 'UPDATE' then
    if row(new.payment_method, new.pay_via, new.paid, new.paid_at, new.pay_ref,
           new.fare, new.fare_all_in, new.tolls, new.tip_amount)
       is not distinct from
       row(old.payment_method, old.pay_via, old.paid, old.paid_at, old.pay_ref,
           old.fare, old.fare_all_in, old.tolls, old.tip_amount) then
      return new;
    end if;
    v_old := jsonb_build_object(
      'payment_method', old.payment_method,
      'pay_via', old.pay_via,
      'paid', old.paid,
      'paid_at', old.paid_at,
      'pay_ref', old.pay_ref,
      'fare', old.fare,
      'fare_all_in', old.fare_all_in,
      'tolls', old.tolls,
      'tip_amount', old.tip_amount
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
    'payment_method', new.payment_method,
    'pay_via', new.pay_via,
    'paid', new.paid,
    'paid_at', new.paid_at,
    'pay_ref', new.pay_ref,
    'fare', new.fare,
    'fare_all_in', new.fare_all_in,
    'tolls', new.tolls,
    'tip_amount', new.tip_amount
  );

  if tg_op = 'INSERT' and coalesce(new.paid, false) then
    v_type := 'payment_recorded';
  elsif tg_op = 'INSERT' then
    v_type := 'payment_method_set';
  elsif old.payment_method is distinct from new.payment_method
     or old.pay_via is distinct from new.pay_via then
    if coalesce(old.paid, false) or coalesce(new.paid, false) then
      v_type := 'payment_method_corrected';
    else
      v_type := 'payment_method_set';
    end if;
  else
    v_type := 'payment_details_changed';
  end if;

  insert into public.crm_payment_events(
    user_id, reservation_id, actor_id, actor_type, event_type,
    source, reason, old_values, new_values
  ) values (
    new.user_id, new.id, v_actor,
    case when v_actor is null then 'system' else 'user' end,
    v_type,
    coalesce(v_source, 'crm_reservation_write'),
    coalesce(v_reason, 'Payment fields changed through CRM'),
    v_old, v_new
  );
  return new;
end;
$$;
revoke all on function public.crm_payment_events_capture_reservation_change() from public, anon, authenticated;

drop trigger if exists crm_payment_events_capture on public.crm_reservations;
create trigger crm_payment_events_capture
  after insert or update of payment_method, pay_via, paid, paid_at, pay_ref, fare, fare_all_in, tolls, tip_amount
  on public.crm_reservations
  for each row execute function public.crm_payment_events_capture_reservation_change();

-- Prevent UPDATE/DELETE even if a future grant or policy is accidentally added.
create or replace function public.crm_payment_events_reject_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'crm_payment_events_append_only';
end;
$$;
revoke all on function public.crm_payment_events_reject_mutation() from public, anon, authenticated;
drop trigger if exists crm_payment_events_append_only on public.crm_payment_events;
create trigger crm_payment_events_append_only
  before update or delete on public.crm_payment_events
  for each row execute function public.crm_payment_events_reject_mutation();

-- One owner-authorized correction operation. It never changes paid_at, paid,
-- amount, or any receipt snapshot. The audit trigger records old/new values and reason.
create or replace function public.crm_correct_payment_method(
  p_reservation_id uuid,
  p_new_payment_method text,
  p_new_pay_via text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_reservation public.crm_reservations%rowtype;
begin
  if v_user is null then
    raise exception 'crm_payment_unauthorized';
  end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'crm_payment_mfa_required';
  end if;
  if p_new_payment_method is null or p_new_payment_method not in ('Efectivo','Zelle','Venmo','Cash App','Square','Cuenta') then
    raise exception 'crm_payment_method_invalid';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 8 or length(p_reason) > 500 then
    raise exception 'crm_payment_reason_required';
  end if;

  select * into v_reservation
    from public.crm_reservations
   where id = p_reservation_id and user_id = v_user
   for update;
  if not found then
    raise exception 'crm_reservation_not_found';
  end if;
  if v_reservation.payment_method is not distinct from p_new_payment_method
     and v_reservation.pay_via is not distinct from coalesce(p_new_pay_via, v_reservation.pay_via) then
    raise exception 'crm_payment_method_unchanged';
  end if;

  perform set_config('app.crm_payment_reason', btrim(p_reason), true);
  perform set_config('app.crm_payment_source', 'owner_payment_method_correction', true);

  update public.crm_reservations
     set payment_method = p_new_payment_method,
         pay_via = coalesce(p_new_pay_via, pay_via),
         updated_at = now()
   where id = p_reservation_id and user_id = v_user
   returning * into v_reservation;

  return to_jsonb(v_reservation);
end;
$$;
revoke all on function public.crm_correct_payment_method(uuid,text,text,text) from public, anon;
grant execute on function public.crm_correct_payment_method(uuid,text,text,text) to authenticated;
