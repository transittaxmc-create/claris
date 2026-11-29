-- Protect Square-originated reservation payment state from browser forgery.
-- Legacy manual methods (cash/Zelle/Venmo/Cash App/on-account) remain under
-- their existing workflow. Any row identified as Square-originated can only
-- have its payment state written by trusted server_role code.
create or replace function public.crm_reservations_protect_square_payment()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if current_user <> 'service_role' then
    if tg_op = 'INSERT' then
      if new.payment_method = 'Square'
        or coalesce(new.pay_via, '') like 'Square%' then
        raise exception 'square_payment_fields_are_server_managed'
          using errcode = '42501';
      end if;
    elsif tg_op = 'UPDATE' then
      if (
        new.payment_method is distinct from old.payment_method
        and new.payment_method = 'Square'
      ) or (
        new.pay_via is distinct from old.pay_via
        and coalesce(new.pay_via, '') like 'Square%'
      ) or (
        coalesce(old.pay_via, '') like 'Square%'
        and (
          new.paid is distinct from old.paid
          or new.paid_at is distinct from old.paid_at
          or new.payment_method is distinct from old.payment_method
          or new.pay_ref is distinct from old.pay_ref
          or new.pay_via is distinct from old.pay_via
          or new.cash_tendered is distinct from old.cash_tendered
          or new.cash_change is distinct from old.cash_change
          or new.receipt_choice is distinct from old.receipt_choice
        )
      ) then
        raise exception 'square_payment_fields_are_server_managed'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.crm_reservations_protect_square_payment() from public, anon, authenticated;

drop trigger if exists crm_reservations_protect_square_payment on public.crm_reservations;
create trigger crm_reservations_protect_square_payment
before insert or update of paid, paid_at, payment_method, pay_ref, pay_via, cash_tendered, cash_change, receipt_choice
on public.crm_reservations
for each row execute function public.crm_reservations_protect_square_payment();

comment on function public.crm_reservations_protect_square_payment() is
  'Prevents authenticated browser clients from forging or changing Square-originated payment state on CRM reservations. Trusted service_role backend code updates Square payments only after provider confirmation.';
