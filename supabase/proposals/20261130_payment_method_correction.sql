-- Copiloto V7 — paid-trip payment method correction audit
-- REVIEW-ONLY PROPOSAL. Do not apply to the live CRM until Miguel confirms
-- a verified restorable backup and approves the exact migration window.
-- This corrects the CRM's recorded tender label only; it never changes Square
-- or another payment provider's transaction.

create table if not exists public.crm_payment_method_audit (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.crm_reservations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  previous_method text not null default '',
  new_method text not null check (new_method in ('Efectivo', 'Zelle', 'Venmo', 'Cash App', 'Square', 'Cuenta')),
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  changed_at timestamptz not null default clock_timestamp()
);

create index if not exists crm_payment_method_audit_owner_trip_time_idx
  on public.crm_payment_method_audit (user_id, reservation_id, changed_at desc);

alter table public.crm_payment_method_audit enable row level security;

drop policy if exists crm_payment_method_audit_owner_read on public.crm_payment_method_audit;
create policy crm_payment_method_audit_owner_read
  on public.crm_payment_method_audit
  for select to authenticated
  using (user_id = auth.uid());

revoke all on table public.crm_payment_method_audit from public, anon, authenticated;
grant select on table public.crm_payment_method_audit to authenticated;

create or replace function public.crm_reject_payment_method_audit_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  raise exception using errcode = '55000', message = 'payment_method_audit_is_append_only';
end;
$$;

drop trigger if exists crm_payment_method_audit_append_only on public.crm_payment_method_audit;
create trigger crm_payment_method_audit_append_only
  before update or delete on public.crm_payment_method_audit
  for each row execute function public.crm_reject_payment_method_audit_mutation();

revoke all on function public.crm_reject_payment_method_audit_mutation() from public, anon, authenticated;

create or replace function public.crm_correct_trip_payment_method(
  p_reservation_id uuid,
  p_expected_old_method text,
  p_new_method text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := auth.uid();
  v_changed_at timestamptz := clock_timestamp();
  v_audit_id uuid;
  v_previous_method text;
  v_rows integer;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'authenticated_owner_required';
  end if;
  if p_new_method not in ('Efectivo', 'Zelle', 'Venmo', 'Cash App', 'Square', 'Cuenta')
     or p_new_method is not distinct from p_expected_old_method then
    raise exception using errcode = '22023', message = 'payment_method_invalid';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 5 and 500 then
    raise exception using errcode = '22023', message = 'payment_correction_reason_invalid';
  end if;

  update public.crm_reservations
     set payment_method = p_new_method,
         updated_at = v_changed_at
   where id = p_reservation_id
     and user_id = v_actor
     and status = 'Completed'
     and paid is true
     and coalesce(payment_method, '') = coalesce(p_expected_old_method, '');

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception using errcode = 'P0001', message = 'payment_method_conflict_or_trip_not_eligible';
  end if;

  v_previous_method := coalesce(p_expected_old_method, '');
  insert into public.crm_payment_method_audit (
    reservation_id, user_id, previous_method, new_method, reason, actor_user_id, changed_at
  ) values (
    p_reservation_id, v_actor, v_previous_method, p_new_method, btrim(p_reason), v_actor, v_changed_at
  ) returning id into v_audit_id;

  return jsonb_build_object(
    'id', v_audit_id,
    'reservation_id', p_reservation_id,
    'previous_method', v_previous_method,
    'new_method', p_new_method,
    'reason', btrim(p_reason),
    'actor_user_id', v_actor,
    'changed_at', v_changed_at
  );
end;
$$;

revoke all on function public.crm_correct_trip_payment_method(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.crm_correct_trip_payment_method(uuid, text, text, text) to authenticated;
