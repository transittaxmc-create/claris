-- Serialize Square OAuth refresh-token rotation across serverless instances.
-- Additive only; apply to production only after the documented backup/approval gate.
alter table public.crm_square_connections
  add column if not exists refresh_token_expires_at timestamptz,
  add column if not exists token_refreshed_at timestamptz,
  add column if not exists refresh_lock_id uuid,
  add column if not exists refresh_lock_until timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='crm_square_connections_refresh_lock_pair_check'
      and conrelid='public.crm_square_connections'::regclass
  ) then
    alter table public.crm_square_connections
      add constraint crm_square_connections_refresh_lock_pair_check
      check ((refresh_lock_id is null) = (refresh_lock_until is null)) not valid;
  end if;
end $$;

alter table public.crm_square_connections
  validate constraint crm_square_connections_refresh_lock_pair_check;

create index if not exists crm_square_connections_refresh_lease_idx
  on public.crm_square_connections(refresh_lock_until)
  where refresh_lock_id is not null;

comment on column public.crm_square_connections.refresh_token_expires_at is
  'Square refresh-token expiry (null for confidential code-flow tokens); token_refreshed_at tracks the seven-day access-token refresh cadence.';
comment on column public.crm_square_connections.refresh_lock_id is
  'Ephemeral owner-scoped lease ID used to serialize one-time Square refresh-token rotation.';
comment on column public.crm_square_connections.refresh_lock_until is
  'Expiry of the Square refresh-token rotation lease; stale leases can be reclaimed safely.';
