-- CRM phone dispatcher lease + idempotent attempt identity.
-- This is a proposal for the dedicated CRM Supabase project only.
-- Apply only after Miguel confirms a recent restorable backup and approves
-- the exact migration window. No production migration is run by this change.
alter table public.crm_messages
  add column if not exists dispatch_attempt_id uuid,
  add column if not exists dispatch_lease_expires_at timestamptz,
  add column if not exists dispatch_attempts integer not null default 0;

create index if not exists crm_messages_phone_outbox_claim_idx
  on public.crm_messages (send_state, created_at)
  where send_state in ('queued', 'sending');
