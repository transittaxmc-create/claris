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

-- Add constraints idempotently. NULL remains valid for legacy trips / unknown data.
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
-- 1) Confirm columns and exact types without selecting customer rows:
-- select column_name, data_type, udt_name, is_nullable
-- from information_schema.columns
-- where table_schema='public' and table_name='crm_reservations'
-- order by ordinal_position;
--
-- 2) Confirm RLS remains enabled:
-- select c.relrowsecurity, c.relforcerowsecurity
-- from pg_class c join pg_namespace n on n.oid=c.relnamespace
-- where n.nspname='public' and c.relname='crm_reservations';
--
-- 3) Confirm existing policies (do not alter them in this migration):
-- select policyname, roles, cmd, qual, with_check
-- from pg_policies where schemaname='public' and tablename='crm_reservations';
--
-- 4) Confirm constraints exist and validate them in a separate reviewed step:
-- select conname, convalidated from pg_constraint
-- where conrelid='public.crm_reservations'::regclass
-- and conname like 'crm_reservations_%';
--
-- 5) Compare count(*) before/after using a count-only query; do not output row contents.
-- 6) Run synthetic-owner isolation tests in a non-production preview environment.
-- 7) Exercise API POST + GET with synthetic records and assert every mapped field round-trips.
-- 8) Verify no fallback silently strips reservation fields; API must return a clear schema/persistence error.

-- ROLLBACK PLAN — NOT PART OF THE APPLY SCRIPT.
-- Before rollback, stop writes and export any values newly written to these columns.
-- Dropping columns destroys their data. Only proceed after owner approval and backup verification.
-- alter table public.crm_reservations
--   drop constraint if exists crm_reservations_pickup_latitude_range,
--   drop constraint if exists crm_reservations_pickup_longitude_range,
--   drop constraint if exists crm_reservations_dropoff_latitude_range,
--   drop constraint if exists crm_reservations_dropoff_longitude_range,
--   drop constraint if exists crm_reservations_tip_amount_nonnegative,
--   drop constraint if exists crm_reservations_luggage_count_nonnegative;
-- alter table public.crm_reservations
--   drop column if exists fare, drop column if exists fare_all_in,
--   drop column if exists tolls, drop column if exists toll_hits,
--   drop column if exists paid, drop column if exists paid_at,
--   drop column if exists payment_method, drop column if exists pay_ref,
--   drop column if exists pay_via, drop column if exists receipt_choice,
--   drop column if exists cash_tendered, drop column if exists cash_change,
--   drop column if exists stage, drop column if exists wait_minutes,
--   drop column if exists tip_amount, drop column if exists luggage_count,
--   drop column if exists pickup_latitude, drop column if exists pickup_longitude,
--   drop column if exists dropoff_latitude, drop column if exists dropoff_longitude,
--   drop column if exists flight_status, drop column if exists flight_landed_at,
--   drop column if exists arrived_at;
