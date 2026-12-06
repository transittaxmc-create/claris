-- Add Telnyx as an approved provider-event ledger value for the independent SMS lane.
-- Additive only; apply to the dedicated CRM project after backup/migration approval.
begin;
alter table public.crm_message_provider_events
  drop constraint if exists crm_message_provider_events_provider_check;
alter table public.crm_message_provider_events
  add constraint crm_message_provider_events_provider_check
  check (provider in ('zapclaw','muse_phone','telnyx'));
commit;
