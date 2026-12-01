-- CRM reservation tip amount — additive, rerunnable, and nullable for history.
-- Apply only to the dedicated Copiloto V7 CRM database after Miguel's
-- restorable-backup confirmation and separate exact migration-window approval.
-- Never apply this migration to the legacy Claris finance database.

begin;

alter table public.crm_reservations
  add column if not exists tip_amount numeric;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.crm_reservations'::regclass
      and conname = 'crm_reservations_tip_amount_nonnegative'
  ) then
    alter table public.crm_reservations
      add constraint crm_reservations_tip_amount_nonnegative
      check (tip_amount is null or tip_amount >= 0) not valid;
  end if;
end $$;

alter table public.crm_reservations
  validate constraint crm_reservations_tip_amount_nonnegative;

comment on column public.crm_reservations.tip_amount is
  'Owner-entered tip in USD; stored separately from fare/tolls/wait and included exactly once in charge totals and receipts.';

commit;
