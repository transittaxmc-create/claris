-- Square Terminal checkout stores the trip amount and tip separately.
-- Additive/rerunnable. Apply only to the dedicated Copiloto V7 CRM project
-- after the required backup and exact migration-window approval.

begin;

alter table public.crm_square_checkouts
  add column if not exists tip_cents bigint not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.crm_square_checkouts'::regclass
      and conname = 'crm_square_checkouts_tip_cents_nonnegative'
  ) then
    alter table public.crm_square_checkouts
      add constraint crm_square_checkouts_tip_cents_nonnegative
      check (tip_cents >= 0) not valid;
  end if;
end $$;

alter table public.crm_square_checkouts
  validate constraint crm_square_checkouts_tip_cents_nonnegative;

comment on column public.crm_square_checkouts.amount_cents is
  'For checkouts created after this migration: Square Terminal base trip amount in cents, excluding tip_cents. Legacy rows retain their historical amount_money semantics.';
comment on column public.crm_square_checkouts.tip_cents is
  'Owner-entered tip in cents. Sent to Square as tip_money with Terminal tip collection disabled.';

commit;
