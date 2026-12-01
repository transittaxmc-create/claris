-- Prevent stale or direct client sync from rewriting financial fields after a trip is paid.
-- Only a trusted service-role correction RPC may set app.crm_allow_paid_financial_update.
-- The custom GUC alone is NOT an authorization check: authenticated callers can set custom GUCs.
create or replace function public.crm_reservations_lock_paid_financials()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if coalesce(old.paid, false)
     and not (
       coalesce(auth.role(), '') = 'service_role'
       and coalesce(current_setting('app.crm_allow_paid_financial_update', true), '') = 'yes'
     )
     and row(
       new.paid, new.paid_at, new.payment_method, new.pay_via, new.pay_ref,
       new.cash_tendered, new.cash_change, new.fare, new.fare_all_in,
       new.tolls, new.toll_hits, new.wait_minutes, new.tip_amount
     ) is distinct from row(
       old.paid, old.paid_at, old.payment_method, old.pay_via, old.pay_ref,
       old.cash_tendered, old.cash_change, old.fare, old.fare_all_in,
       old.tolls, old.toll_hits, old.wait_minutes, old.tip_amount
     ) then
    raise exception 'crm_paid_reservation_financials_locked' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.crm_reservations_lock_paid_financials() from public, anon, authenticated;
drop trigger if exists crm_reservations_lock_paid_financials on public.crm_reservations;
create trigger crm_reservations_lock_paid_financials
  before update of paid, paid_at, payment_method, pay_via, pay_ref,
    cash_tendered, cash_change, fare, fare_all_in, tolls, toll_hits,
    wait_minutes, tip_amount
  on public.crm_reservations
  for each row execute function public.crm_reservations_lock_paid_financials();
