-- CRM SMS outbox recipient snapshot.
-- Keep the inbound sender (from_phone) immutable; the approved outbound
-- destination belongs in its own column. Apply only to the dedicated CRM
-- Supabase project after Miguel's backup + migration-window approvals.
alter table public.crm_messages
  add column if not exists to_phone text not null default '';
