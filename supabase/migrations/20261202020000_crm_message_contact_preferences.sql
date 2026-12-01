-- Channel-specific CRM messaging consent and opt-out state.
-- A reply to a customer-initiated inbound conversation is distinct from
-- a new outbound reminder/campaign. Unknown consent blocks new outbound sends.
begin;

create table if not exists public.crm_message_contact_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  phone text not null,
  sms_consent_status text not null default 'unknown'
    check (sms_consent_status in ('unknown','opted_in','opted_out')),
  whatsapp_consent_status text not null default 'unknown'
    check (whatsapp_consent_status in ('unknown','opted_in','opted_out')),
  sms_consent_at timestamptz,
  whatsapp_consent_at timestamptz,
  sms_opted_out_at timestamptz,
  whatsapp_opted_out_at timestamptz,
  sms_consent_source text not null default '',
  whatsapp_consent_source text not null default '',
  sms_consent_evidence text not null default '',
  whatsapp_consent_evidence text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(user_id, phone),
  constraint crm_message_contact_phone_digits check (phone ~ '^[0-9]{8,15}$')
);

alter table public.crm_message_contact_preferences enable row level security;
revoke all on public.crm_message_contact_preferences from public, anon;
grant select on public.crm_message_contact_preferences to authenticated;
grant select, insert, update, delete on public.crm_message_contact_preferences to service_role;

drop policy if exists crm_message_contact_preferences_select_own on public.crm_message_contact_preferences;
create policy crm_message_contact_preferences_select_own
  on public.crm_message_contact_preferences for select to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists crm_message_contact_preferences_sms_optout_idx
  on public.crm_message_contact_preferences(user_id, phone)
  where sms_consent_status = 'opted_out';
create index if not exists crm_message_contact_preferences_whatsapp_optout_idx
  on public.crm_message_contact_preferences(user_id, phone)
  where whatsapp_consent_status = 'opted_out';

commit;
