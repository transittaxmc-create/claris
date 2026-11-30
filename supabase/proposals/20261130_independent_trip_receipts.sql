-- PROPOSAL ONLY — DO NOT RUN UNTIL SCHEMA/RLS REVIEW AND EXPLICIT APPROVAL.
-- Independent immutable trip receipts; no Square payment is required to create a Copiloto receipt.
create table if not exists public.crm_trip_receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  reservation_id uuid not null,
  receipt_number text not null,
  schema_version integer not null default 1 check (schema_version > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint crm_trip_receipts_reservation_owner_fk
    foreign key (reservation_id, user_id)
    references public.crm_reservations(id, user_id) on delete restrict,
  constraint crm_trip_receipts_reservation_unique unique (reservation_id),
  constraint crm_trip_receipts_number_owner_unique unique (user_id, receipt_number)
);
create index if not exists crm_trip_receipts_owner_issued_idx
  on public.crm_trip_receipts(user_id, issued_at desc);
alter table public.crm_trip_receipts enable row level security;
alter table public.crm_trip_receipts force row level security;
create policy crm_trip_receipts_select_own on public.crm_trip_receipts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy crm_trip_receipts_insert_own on public.crm_trip_receipts
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.crm_reservations r
      where r.id = reservation_id and r.user_id = (select auth.uid())
        and r.status = 'Completed'
    )
  );

create table if not exists public.crm_receipt_delivery_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  receipt_id uuid not null references public.crm_trip_receipts(id) on delete restrict,
  channel text not null check (channel in ('browser_print','square_terminal','sms','email')),
  status text not null check (status in ('requested','handed_off','pending','completed','failed','unknown')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  provider_reference text,
  result_detail text,
  constraint crm_receipt_delivery_owner_fk
    foreign key (receipt_id, user_id)
    references public.crm_trip_receipts(id, user_id) on delete restrict
);
create index if not exists crm_receipt_delivery_owner_requested_idx
  on public.crm_receipt_delivery_events(user_id, requested_at desc);
alter table public.crm_receipt_delivery_events enable row level security;
alter table public.crm_receipt_delivery_events force row level security;
create policy crm_receipt_delivery_select_own on public.crm_receipt_delivery_events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy crm_receipt_delivery_insert_own on public.crm_receipt_delivery_events
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.crm_trip_receipts r
      where r.id = receipt_id and r.user_id = (select auth.uid())
    )
  );

-- Intentionally no UPDATE/DELETE policies: receipt snapshots and delivery
-- events are append-only for authenticated clients. Add audited service-role
-- correction procedures only after separate review.
