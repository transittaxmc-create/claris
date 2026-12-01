-- Remove the event ledger so the CRM integration never needs a Supabase service-role key.
-- Webhook requests are signature-verified and stateless; duplicate deliveries are harmless.
drop table if exists public.crm_square_webhook_events;
