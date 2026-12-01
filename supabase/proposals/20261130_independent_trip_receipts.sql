-- REVIEW ONLY — DO NOT EXECUTE WITHOUT SEPARATE APPROVAL
-- Copiloto V7 independent trip receipts, additive proposal
-- Target project: mimgwleghecseoymgdug
-- Depends on existing public.crm_reservations(id, user_id) and auth.users(id).
-- No Square/payment/provider/communications integration is performed here.

begin;

-- The composite FK below proves that the receipt owner is the reservation owner.
create unique index if not exists crm_reservations_id_user_id_uq
  on public.crm_reservations(id, user_id);

create table if not exists public.crm_trip_receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  reservation_id uuid not null,
  receipt_version integer not null default 1 check (receipt_version > 0),
  receipt_number text not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  snapshot_sha256 text not null check (snapshot_sha256 ~ '^[0-9a-f]{64}$'),
  issued_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint crm_trip_receipts_reservation_owner_fk
    foreign key (reservation_id, user_id)
    references public.crm_reservations(id, user_id) on delete restrict,
  constraint crm_trip_receipts_owner_reservation_version_uq unique (user_id, reservation_id, receipt_version),
  constraint crm_trip_receipts_owner_number_uq unique (user_id, receipt_number),
  constraint crm_trip_receipts_id_owner_uq unique (id, user_id)
);

create table if not exists public.crm_trip_receipt_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  receipt_id uuid not null,
  channel text not null check (channel in ('browser_print')),
  status text not null check (status in ('requested','handed_off','failed','unknown')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  actor_id uuid references auth.users(id) on delete restrict,
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object'),
  constraint crm_trip_receipt_deliveries_receipt_owner_fk
    foreign key (receipt_id, user_id)
    references public.crm_trip_receipts(id, user_id) on delete restrict
);

create index if not exists crm_trip_receipts_owner_issued_idx
  on public.crm_trip_receipts(user_id, issued_at desc);
create index if not exists crm_trip_receipt_deliveries_owner_requested_idx
  on public.crm_trip_receipt_deliveries(user_id, requested_at desc);

alter table public.crm_trip_receipts enable row level security;
alter table public.crm_trip_receipts force row level security;
alter table public.crm_trip_receipt_deliveries enable row level security;
alter table public.crm_trip_receipt_deliveries force row level security;

drop policy if exists crm_trip_receipts_select_own on public.crm_trip_receipts;
create policy crm_trip_receipts_select_own on public.crm_trip_receipts
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists crm_trip_receipt_deliveries_select_own on public.crm_trip_receipt_deliveries;
create policy crm_trip_receipt_deliveries_select_own on public.crm_trip_receipt_deliveries
  for select to authenticated using ((select auth.uid()) = user_id);

-- Writes are server-only through the authenticated owner-checking API.
-- Do not grant authenticated INSERT/UPDATE/DELETE on either table.
revoke all on public.crm_trip_receipts from public, anon, authenticated;
revoke all on public.crm_trip_receipt_deliveries from public, anon, authenticated;
grant select on public.crm_trip_receipts to authenticated;
grant select on public.crm_trip_receipt_deliveries to authenticated;
grant select, insert on public.crm_trip_receipts to service_role;
grant select, insert on public.crm_trip_receipt_deliveries to service_role;
revoke update, delete on public.crm_trip_receipts from service_role;
revoke update, delete on public.crm_trip_receipt_deliveries from service_role;

create or replace function public.crm_trip_receipt_reject_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  raise exception 'Trip receipt records are append-only';
end;
$$;

drop trigger if exists crm_trip_receipts_immutable on public.crm_trip_receipts;
create trigger crm_trip_receipts_immutable
before update or delete on public.crm_trip_receipts
for each row execute function public.crm_trip_receipt_reject_mutation();

drop trigger if exists crm_trip_receipt_deliveries_immutable on public.crm_trip_receipt_deliveries;
create trigger crm_trip_receipt_deliveries_immutable
before update or delete on public.crm_trip_receipt_deliveries
for each row execute function public.crm_trip_receipt_reject_mutation();

commit;

-- Required preflight before any execution:
-- 1. Reconfirm project ref and exact live columns, grants, RLS and policies.
-- 2. Verify auth.users delete behavior and retention/legal requirements.
-- 3. Validate service-role-only API writes, snapshot canonicalization and SHA-256.
-- 4. Run owner-isolation, duplicate-race, immutable-trigger and rollback tests
--    against disposable PostgreSQL before considering the live CRM project.
-- 5. Apply only after a separate explicit approval of this exact SQL and plan.
