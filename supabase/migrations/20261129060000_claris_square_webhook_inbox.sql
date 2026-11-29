-- Square Sandbox webhook event inbox.
-- No raw webhook bodies or card/payment credentials are stored.
-- This migration is staged for review and must not be applied without approval.

create table if not exists public.crm_square_webhook_events (
  event_id text primary key,
  merchant_id text not null,
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  square_payment_id text,
  processing_status text not null default 'received'
    check (processing_status in ('received','processing','processed','ignored','failed')),
  processing_lock_id uuid,
  processing_lock_until timestamptz,
  event_created_at timestamptz,
  processed_at timestamptz,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crm_square_webhook_events_merchant_created_idx
  on public.crm_square_webhook_events (merchant_id, created_at desc);
create index if not exists crm_square_webhook_events_payment_idx
  on public.crm_square_webhook_events (user_id, square_payment_id)
  where square_payment_id is not null;

alter table public.crm_square_webhook_events enable row level security;
revoke all on table public.crm_square_webhook_events from anon, authenticated;
grant all on table public.crm_square_webhook_events to service_role;

create or replace function public.crm_square_webhook_events_touch_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.crm_square_webhook_events_touch_updated_at() from public, anon, authenticated;

drop trigger if exists crm_square_webhook_events_touch_updated_at on public.crm_square_webhook_events;
create trigger crm_square_webhook_events_touch_updated_at
before update on public.crm_square_webhook_events
for each row execute function public.crm_square_webhook_events_touch_updated_at();

comment on table public.crm_square_webhook_events is
  'Server-only Square Sandbox webhook inbox. Stores event IDs and allowlisted metadata for idempotent reconciliation; never stores raw request bodies, PAN, CVV, card data or OAuth tokens.';
