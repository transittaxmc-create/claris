-- Copiloto V7 / Trip Detail
-- PROPOSAL ONLY — NOT EXECUTED.
-- Target: CRM Supabase project mimgwleghecseoymgdug (NOT legacy Claris finance DB).
-- Additive and rerunnable. All new data columns are nullable; no historical values are fabricated.
-- Apply only after explicit owner approval, backup/restore check, and reviewed maintenance window.

begin;

alter table public.crm_reservations
  add column if not exists fare numeric,
  add column if not exists fare_all_in boolean,
  add column if not exists tolls numeric,
  add column if not exists toll_hits text[],
  add column if not exists paid boolean,
  add column if not exists paid_at timestamptz,
  add column if not exists payment_method text,
  add column if not exists pay_ref text,
  add column if not exists pay_via text,
  add column if not exists receipt_choice text,
  add column if not exists cash_tendered numeric,
  add column if not exists cash_change numeric,
  add column if not exists stage text,
  add column if not exists wait_minutes text,
  add column if not exists tip_amount numeric,
  add column if not exists luggage_count integer,
  add column if not exists pickup_latitude numeric,
  add column if not exists pickup_longitude numeric,
  add column if not exists dropoff_latitude numeric,
  add column if not exists dropoff_longitude numeric,
  add column if not exists flight_status text,
  add column if not exists flight_landed_at timestamptz,
  add column if not exists arrived_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.crm_reservations'::regclass and conname = 'crm_reservations_pickup_latitude_range') then
    alter table public.crm_reservations add constraint crm_reservations_pickup_latitude_range check (pickup_latitude is null or pickup_latitude between -90 and 90) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.crm_reservations'::regclass and conname = 'crm_reservations_pickup_longitude_range') then
    alter table public.crm_reservations add constraint crm_reservations_pickup_longitude_range check (pickup_longitude is null or pickup_longitude between -180 and 180) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.crm_reservations'::regclass and conname = 'crm_reservations_dropoff_latitude_range') then
    alter table public.crm_reservations add constraint crm_reservations_dropoff_latitude_range check (dropoff_latitude is null or dropoff_latitude between -90 and 90) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.crm_reservations'::regclass and conname = 'crm_reservations_dropoff_longitude_range') then
    alter table public.crm_reservations add constraint crm_reservations_dropoff_longitude_range check (dropoff_longitude is null or dropoff_longitude between -180 and 180) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.crm_reservations'::regclass and conname = 'crm_reservations_tip_amount_nonnegative') then
    alter table public.crm_reservations add constraint crm_reservations_tip_amount_nonnegative check (tip_amount is null or tip_amount >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.crm_reservations'::regclass and conname = 'crm_reservations_luggage_count_nonnegative') then
    alter table public.crm_reservations add constraint crm_reservations_luggage_count_nonnegative check (luggage_count is null or luggage_count >= 0) not valid;
  end if;
end $$;

commit;

-- REVIEW / VERIFICATION (run separately after approved migration):
-- Confirm exact columns/types, RLS, grants, owner-scoped policies and constraints.
-- Run API POST/GET with synthetic records in an isolated authenticated CRM harness.
-- Do not use live customer rows as test fixtures.
-- ROLLBACK is intentionally not automated: dropping these columns destroys data.
