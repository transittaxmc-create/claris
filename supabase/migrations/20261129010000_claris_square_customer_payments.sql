-- Claris ↔ Square customer profiles and payment ledger.
-- Additive only: does not alter existing reservation/payment behavior.
-- Square access tokens are NEVER stored in these tables. Keep OAuth secrets
-- in server-only encrypted secret storage; never store PAN/CVV/card data here.

alter table public.crm_clients
  add column if not exists square_customer_id text,
  add column if not exists square_sync_state text not null default 'not_linked',
  add column if not exists square_synced_at timestamptz;

do $$
begin
  alter table public.crm_clients
    add constraint crm_clients_square_sync_state_check
    check (square_sync_state in ('not_linked','pending','synced','failed'));
exception when duplicate_object then null;
end $$;

create unique index if not exists crm_clients_square_customer_uidx
  on public.crm_clients (user_id, square_customer_id)
  where square_customer_id is not null and square_customer_id <> '';

create table if not exists public.crm_square_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.crm_clients(id) on delete set null,
  reservation_id uuid references public.crm_reservations(id) on delete set null,
  square_payment_id text,
  square_order_id text,
  idempotency_key text not null,
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null default 'USD' check (currency = 'USD'),
  payment_method text not null check (payment_method in ('cash','card','other')),
  status text not null default 'pending'
    check (status in ('pending','approved','completed','failed','cancelled','refunded','unknown')),
  cash_tendered_minor bigint,
  cash_change_minor bigint,
  receipt_choice text not null default 'none'
    check (receipt_choice in ('print','text','email','none')),
  receipt_status text not null default 'not_requested'
    check (receipt_status in ('not_requested','pending','sent','printed','failed')),
  source_snapshot jsonb not null default '{}'::jsonb,
  square_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_square_payments_idempotency_unique unique (user_id, idempotency_key)
);

create unique index if not exists crm_square_payments_square_payment_uidx
  on public.crm_square_payments (user_id, square_payment_id)
  where square_payment_id is not null and square_payment_id <> '';

create index if not exists crm_square_payments_client_created_idx
  on public.crm_square_payments (user_id, client_id, created_at desc);
create index if not exists crm_square_payments_reservation_idx
  on public.crm_square_payments (user_id, reservation_id);

alter table public.crm_square_payments enable row level security;
grant select, insert, update on public.crm_square_payments to authenticated;

drop policy if exists crm_square_payments_select_own on public.crm_square_payments;
create policy crm_square_payments_select_own on public.crm_square_payments
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists crm_square_payments_insert_own on public.crm_square_payments;
create policy crm_square_payments_insert_own on public.crm_square_payments
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists crm_square_payments_update_own on public.crm_square_payments;
create policy crm_square_payments_update_own on public.crm_square_payments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

comment on table public.crm_square_payments is
  'Claris payment ledger linked to Square. Stores references and non-sensitive metadata only; never card numbers or security codes.';
comment on column public.crm_clients.square_customer_id is
  'Square Customer ID linked to this Claris client profile; unique per Claris owner.';
