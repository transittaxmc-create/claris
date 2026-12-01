-- Claris Square OAuth connection vault.
-- Staged for review only. Do NOT apply to any live database without approval.
-- Tokens are application-layer encrypted with AES-256-GCM before reaching this table.
-- This table is deliberately inaccessible to anon/authenticated roles.
create table if not exists public.crm_square_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  merchant_id text not null,
  environment text not null default 'sandbox' check (environment = 'sandbox'),
  connection_status text not null default 'connected'
    check (connection_status in ('connected','revoked','reauth_required')),
  encrypted_tokens text not null,
  encryption_iv text not null,
  encryption_tag text not null,
  scopes text[] not null default '{}'::text[],
  access_token_expires_at timestamptz not null,
  refresh_token_expires_at timestamptz not null,
  refresh_lock_id uuid,
  refresh_lock_until timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crm_square_connections_status_expiry_idx
  on public.crm_square_connections (connection_status, access_token_expires_at);

alter table public.crm_square_connections enable row level security;
revoke all on table public.crm_square_connections from anon, authenticated;
grant all on table public.crm_square_connections to service_role;

create or replace function public.crm_square_connections_touch_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.crm_square_connections_touch_updated_at() from public, anon, authenticated;

drop trigger if exists crm_square_connections_touch_updated_at on public.crm_square_connections;
create trigger crm_square_connections_touch_updated_at
before update on public.crm_square_connections
for each row execute function public.crm_square_connections_touch_updated_at();

comment on table public.crm_square_connections is
  'Private per-user Square Sandbox OAuth connection vault. Token JSON is AES-256-GCM encrypted before storage. No anon/authenticated access. Never expose tokens to browser clients.';
comment on column public.crm_square_connections.encrypted_tokens is
  'Base64 AES-256-GCM ciphertext containing only Square access_token and refresh_token. Encryption key is held only in server environment secrets.';
