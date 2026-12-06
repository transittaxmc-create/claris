-- Add the owner's own phone (SMS gateway app) as an approved provider-event ledger value.
-- Additive only. NOT APPLIED: needs the backup/isolated-validation gate and owner approval first.
begin;
alter table public.crm_message_provider_events
  drop constraint if exists crm_message_provider_events_provider_check;
alter table public.crm_message_provider_events
  add constraint crm_message_provider_events_provider_check
  check (provider in ('zapclaw','muse_phone','telnyx','phone_gateway'));
commit;
