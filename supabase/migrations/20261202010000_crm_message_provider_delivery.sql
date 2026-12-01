-- Provider delivery tracking for CRM SMS and WhatsApp Business.
-- Additive only. Apply to the dedicated CRM Supabase after Miguel's backup
-- and migration-window approval; never apply to the legacy finance project.
begin;

alter table public.crm_messages
  add column if not exists to_phone text not null default '',
  add column if not exists lane text,
  add column if not exists fn text,
  add column if not exists direction text,
  add column if not exists ext_source text,
  add column if not exists ext_id text,
  add column if not exists approved_reply text not null default '',
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz,
  add column if not exists provider_message_id text,
  add column if not exists provider_reference_id text,
  add column if not exists provider_status text not null default '',
  add column if not exists provider_status_at timestamptz,
  add column if not exists provider_error_code text,
  add column if not exists provider_idempotency_key text,
  add column if not exists provider_send_started_at timestamptz,
  add column if not exists media jsonb not null default '[]'::jsonb;

create unique index if not exists crm_messages_ext_identity_uidx
  on public.crm_messages(user_id, ext_source, ext_id)
  where ext_id is not null and ext_id <> '';

create unique index if not exists crm_messages_provider_message_uidx
  on public.crm_messages(user_id, ext_source, provider_message_id)
  where provider_message_id is not null and provider_message_id <> '';

create table if not exists public.crm_message_provider_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('twilio','zapclaw','muse_phone')),
  event_key text not null,
  event_type text not null,
  external_message_id text not null default '',
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  processing_error text not null default '',
  unique(user_id, provider, event_key)
);

alter table public.crm_message_provider_events enable row level security;
revoke all on public.crm_message_provider_events from public, anon, authenticated;
grant select, insert, update on public.crm_message_provider_events to service_role;

create index if not exists crm_message_provider_events_pending_idx
  on public.crm_message_provider_events(user_id, provider, received_at)
  where processed_at is null;

revoke all on public.crm_message_provider_events from anon, authenticated;
commit;
