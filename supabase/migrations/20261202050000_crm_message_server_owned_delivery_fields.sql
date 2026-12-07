-- CRM message delivery and provider evidence are server-owned.
-- Browser/device state sync may edit message content and owner approval fields,
-- but cannot forge recipient snapshots, phone dispatch state, provider IDs,
-- delivery receipts, private media paths or carrier timestamps.
begin;

revoke insert, update on table public.crm_messages from public, anon, authenticated;

grant select, delete on table public.crm_messages to authenticated;

grant insert (
  id,user_id,client_id,reservation_id,channel,from_name,from_phone,body,
  draft_reply,status,approved_at,created_at,updated_at,needs_follow_up,
  lane,fn,direction,ext_source,ext_id,chat_id,chat_name,ref_code,
  approved_reply,campaign_ref
) on table public.crm_messages to authenticated;

grant update (
  id,user_id,client_id,reservation_id,channel,from_name,from_phone,body,
  draft_reply,status,approved_at,created_at,updated_at,needs_follow_up,
  lane,fn,direction,ext_source,ext_id,chat_id,chat_name,ref_code,
  approved_reply,campaign_ref
) on table public.crm_messages to authenticated;

grant select,insert,update,delete on table public.crm_messages to service_role;

commit;
