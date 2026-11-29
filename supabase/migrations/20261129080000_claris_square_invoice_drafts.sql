-- Square invoice draft idempotency ledger. Staged for review only; do not apply without approval.
-- This table tracks receivables separately from payment records.
create table if not exists public.crm_square_invoice_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid not null references public.crm_reservations(id) on delete cascade,
  client_id uuid references public.crm_clients(id) on delete set null,
  square_customer_id text not null,
  square_order_id text,
  square_invoice_id text,
  idempotency_key text not null,
  order_idempotency_key text not null,
  invoice_idempotency_key text not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'USD' check (currency = 'USD'),
  status text not null default 'pending'
    check (status in ('pending','order_created','draft','failed','unknown')),
  error_code text,
  source_snapshot jsonb not null default '{}'::jsonb,
  square_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_square_invoice_drafts_reservation_unique unique (user_id, reservation_id),
  constraint crm_square_invoice_drafts_idempotency_unique unique (user_id, idempotency_key)
);

create unique index if not exists crm_square_invoice_drafts_order_uidx
  on public.crm_square_invoice_drafts (user_id, square_order_id)
  where square_order_id is not null and square_order_id <> '';
create unique index if not exists crm_square_invoice_drafts_invoice_uidx
  on public.crm_square_invoice_drafts (user_id, square_invoice_id)
  where square_invoice_id is not null and square_invoice_id <> '';

alter table public.crm_square_invoice_drafts enable row level security;
revoke all on table public.crm_square_invoice_drafts from anon, authenticated;
grant select on table public.crm_square_invoice_drafts to authenticated;
grant all on table public.crm_square_invoice_drafts to service_role;

drop policy if exists crm_square_invoice_drafts_select_own on public.crm_square_invoice_drafts;
create policy crm_square_invoice_drafts_select_own on public.crm_square_invoice_drafts
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.crm_square_invoice_drafts_touch_updated_at()
returns trigger language plpgsql set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
revoke all on function public.crm_square_invoice_drafts_touch_updated_at() from public, anon, authenticated;
drop trigger if exists crm_square_invoice_drafts_touch_updated_at on public.crm_square_invoice_drafts;
create trigger crm_square_invoice_drafts_touch_updated_at
before update on public.crm_square_invoice_drafts
for each row execute function public.crm_square_invoice_drafts_touch_updated_at();

comment on table public.crm_square_invoice_drafts is
  'Owner-scoped idempotency ledger for unpublished Square Sandbox invoice drafts. Separate from payments; no customer delivery or invoice publishing occurs.';
