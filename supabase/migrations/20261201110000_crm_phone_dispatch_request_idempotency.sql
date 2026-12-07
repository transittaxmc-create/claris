-- CRM phone dispatcher request replay/idempotency ledger.
-- Apply only after the dedicated CRM backup and exact migration-window approval.
create table if not exists public.crm_dispatch_requests (
  request_id uuid primary key,
  request_hash text not null,
  response jsonb,
  created_at timestamptz not null default now()
);
alter table public.crm_dispatch_requests enable row level security;
revoke all on public.crm_dispatch_requests from anon, authenticated;
grant select, insert, update on public.crm_dispatch_requests to service_role;
create index if not exists crm_dispatch_requests_created_idx
  on public.crm_dispatch_requests (created_at);
