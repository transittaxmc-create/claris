-- Global owner-controlled communications kill switch.
-- Outbound is OFF by default. Legacy phone dispatch is permanently revoked.
begin;

create table if not exists public.crm_messaging_control (
  control_key text primary key check (control_key = 'global'),
  outbound_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.crm_messaging_control(control_key, outbound_enabled)
values ('global', false)
on conflict (control_key) do nothing;

alter table public.crm_messaging_control enable row level security;
revoke all on table public.crm_messaging_control from public, anon, authenticated, service_role;

-- The new architecture must never claim outbound SMS through a handset.
-- Revoke every API role, including service_role, from the legacy claim RPC.
revoke all on function public.crm_claim_outbox_messages(uuid, text, integer, uuid)
  from public, anon, authenticated, service_role;

commit;
