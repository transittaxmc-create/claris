-- Transactional Square payment webhook reconciliation.
-- The function is callable only by service_role and updates the payment ledger
-- and its reservation in one PostgreSQL transaction. This migration is staged only.

create or replace function public.crm_square_reconcile_payment(
  p_user_id uuid,
  p_payment_ledger_id uuid,
  p_expected_status text,
  p_expected_square_response jsonb,
  p_square_payment_id text,
  p_new_status text,
  p_cash_change_minor bigint,
  p_square_response jsonb
)
returns table (
  outcome text,
  reservation_updated boolean
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payment public.crm_square_payments%rowtype;
  v_reservation public.crm_reservations%rowtype;
  v_reservation_updated boolean := false;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service_role_required';
  end if;

  if p_user_id is null
    or p_payment_ledger_id is null
    or p_square_payment_id is null
    or length(p_square_payment_id) = 0
    or p_new_status not in ('pending','approved','completed','failed','cancelled','unknown')
    or p_cash_change_minor < 0 then
    raise exception 'invalid_reconciliation_arguments';
  end if;

  select *
    into v_payment
    from public.crm_square_payments
   where id = p_payment_ledger_id
     and user_id = p_user_id
   for update;

  if not found then
    return query select 'not_found'::text, false;
    return;
  end if;

  -- Enforce monotonic Square payment states inside the database transaction as
  -- defense in depth; callers cannot downgrade a completed/failed/cancelled row.
  if (case v_payment.status
        when 'unknown' then -1 when 'pending' then 0 when 'approved' then 1
        when 'completed' then 2 when 'failed' then 2 when 'cancelled' then 2
        else -1 end)
     > (case p_new_status
        when 'unknown' then -1 when 'pending' then 0 when 'approved' then 1
        when 'completed' then 2 when 'failed' then 2 when 'cancelled' then 2
        else -1 end)
     or (v_payment.status in ('completed','failed','cancelled') and p_new_status <> v_payment.status) then
    return query select 'stale'::text, false;
    return;
  end if;

  if v_payment.square_payment_id is not null
     and v_payment.square_payment_id <> p_square_payment_id then
    return query select 'payment_id_conflict'::text, false;
    return;
  end if;

  if v_payment.status = p_expected_status
     and v_payment.square_response is not distinct from p_expected_square_response then
    update public.crm_square_payments
       set square_payment_id = p_square_payment_id,
           status = p_new_status,
           cash_change_minor = p_cash_change_minor,
           square_response = p_square_response
     where id = p_payment_ledger_id
       and user_id = p_user_id;
  elsif v_payment.status = p_new_status
     and v_payment.square_payment_id = p_square_payment_id then
    -- Idempotent retry after a previous handler committed the ledger update.
    -- Continue to reservation reconciliation without overwriting a newer snapshot.
    null;
  else
    return query select 'race'::text, false;
    return;
  end if;

  if p_new_status = 'completed' and v_payment.reservation_id is not null then
    select *
      into v_reservation
      from public.crm_reservations
     where id = v_payment.reservation_id
       and user_id = p_user_id
     for update;

    if not found then
      return query select 'reservation_not_found'::text, false;
      return;
    end if;

    if coalesce(v_reservation.paid, false)
       and v_reservation.pay_ref is distinct from p_square_payment_id then
      -- The Square payment itself is real/completed, but this reservation is
      -- already settled by a different reference. Surface a permanent conflict
      -- instead of silently claiming full reconciliation or retrying forever.
      return query select 'reservation_payment_conflict'::text, false;
      return;
    end if;

    update public.crm_reservations
       set paid = true,
           paid_at = pg_catalog.now(),
           status = 'Completed',
           payment_method = case when v_payment.payment_method = 'cash' then 'Efectivo' else 'Square' end,
           pay_ref = p_square_payment_id,
           pay_via = case
             when v_payment.payment_method = 'cash' then 'Square Cash Record (Sandbox)'
             else 'Square Sandbox API'
           end,
           cash_tendered = case
             when v_payment.payment_method = 'cash' then coalesce(v_payment.cash_tendered_minor, v_payment.amount_minor)::numeric / 100
             else null
           end,
           cash_change = case
             when v_payment.payment_method = 'cash' then coalesce(p_cash_change_minor, 0)::numeric / 100
             else null
           end,
           receipt_choice = v_payment.receipt_choice,
           updated_at = pg_catalog.now()
     where id = v_payment.reservation_id
       and user_id = p_user_id;
    v_reservation_updated := true;
  end if;

  return query select 'applied'::text, v_reservation_updated;
end;
$$;

revoke all on function public.crm_square_reconcile_payment(uuid, uuid, text, jsonb, text, text, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.crm_square_reconcile_payment(uuid, uuid, text, jsonb, text, text, bigint, jsonb)
  to service_role;

comment on function public.crm_square_reconcile_payment(uuid, uuid, text, jsonb, text, text, bigint, jsonb) is
  'Service-role-only transactional reconciliation of a verified Square payment ledger row and its owner-matched CRM reservation. Supports compare-and-swap and idempotent retry; never stores raw card data or provider payloads.';
