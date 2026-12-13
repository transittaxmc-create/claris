-- Applied to production on 2026-12-12 after explicit owner approval.
-- Expands Sala roster and installs one-time, owner-scoped authorization for
-- protected GitHub review-branch writes. No agent write grants are enabled.

begin;

alter table public.agent_threads
  drop constraint if exists agent_threads_participants_allowed;
alter table public.agent_threads
  add constraint agent_threads_participants_allowed check (
    participant_ids <@ array[
      'muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq',
      'cloudflare','antigravity','siliconflow','mistral','cohere','pollinations',
      'scaleway','alibaba','requesty','vercel-gateway','netmind'
    ]::text[]
    and cardinality(participant_ids) between 1 and 20
  );

alter table public.agent_tool_permissions
  drop constraint if exists agent_tool_permissions_agent_id_check;
alter table public.agent_tool_permissions
  add constraint agent_tool_permissions_agent_id_check check (agent_id in (
    'muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq',
    'cloudflare','antigravity','siliconflow','mistral','cohere','pollinations',
    'scaleway','alibaba','requesty','vercel-gateway','netmind'
  ));

alter table public.agent_tool_permissions
  drop constraint if exists agent_tool_permissions_tool_key_check;
alter table public.agent_tool_permissions
  add constraint agent_tool_permissions_tool_key_check check (tool_key in (
    'web.search','github.read','github.pr.create','github.file.write','github.write',
    'vercel.deployments.read','vercel.preview.deploy',
    'supabase.schema.read','supabase.migration.apply'
  ));

alter table public.agent_tool_permissions
  drop constraint if exists agent_tool_permissions_approval_guard;

drop policy if exists agent_tool_permissions_update_own on public.agent_tool_permissions;
create policy agent_tool_permissions_update_own on public.agent_tool_permissions
  for update to authenticated
  using (auth.uid() = user_id and exists (
    select 1 from public.agent_threads t
    where t.id = thread_id and t.user_id = auth.uid() and agent_id = any(t.participant_ids)
  ))
  with check (auth.uid() = user_id and exists (
    select 1 from public.agent_threads t
    where t.id = thread_id and t.user_id = auth.uid() and agent_id = any(t.participant_ids)
  ));

create table if not exists public.agent_action_authorizations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid not null references public.agent_threads(id) on delete cascade,
  agent_id text not null,
  action_key text not null check (action_key in ('github.write_file')),
  target text not null,
  turn_nonce uuid not null,
  status text not null default 'approved'
    check (status in ('approved','consumed','revoked','expired')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  constraint agent_action_authorizations_expiry check (expires_at > issued_at),
  unique (turn_nonce, agent_id, action_key, target)
);
create index if not exists agent_action_authorizations_lookup_idx
  on public.agent_action_authorizations (user_id, thread_id, agent_id, turn_nonce, status);

alter table public.agent_action_authorizations enable row level security;
revoke all on public.agent_action_authorizations from public, anon, authenticated;
grant all on public.agent_action_authorizations to service_role;

create or replace function public.consume_agent_action_authorization(
  p_user_id uuid,
  p_thread_id uuid,
  p_agent_id text,
  p_action_key text,
  p_target text,
  p_turn_nonce uuid
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  affected integer := 0;
begin
  update public.agent_action_authorizations a
     set status = 'consumed',
         consumed_at = now()
   where a.user_id = p_user_id
     and a.thread_id = p_thread_id
     and a.agent_id = p_agent_id
     and a.action_key = p_action_key
     and a.target = p_target
     and a.turn_nonce = p_turn_nonce
     and a.status = 'approved'
     and a.expires_at > now()
     and exists (
       select 1 from public.agent_threads t
        where t.id = a.thread_id and t.user_id = a.user_id
          and a.agent_id = any(t.participant_ids)
     )
     and exists (
       select 1 from public.agent_tool_permissions p
        where p.user_id = a.user_id and p.thread_id = a.thread_id
          and p.agent_id = a.agent_id and p.tool_key = 'github.write'
          and p.access_level = 'write' and p.enabled = true
          and p.approval_required = false
     )
     and exists (
       select 1 from public.crm_settings s
        where s.user_id = a.user_id
          and s.vehicle->'serviceAccess'->>'enabled' = 'true'
     );
  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

revoke all on function public.consume_agent_action_authorization(uuid, uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.consume_agent_action_authorization(uuid, uuid, text, text, text, uuid) to service_role;

create or replace function public.revoke_agent_action_authorizations_for_agent_switch()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' or (old.enabled = true and new.enabled = false) then
    update public.agent_action_authorizations
       set status = 'revoked'
     where user_id = old.user_id
       and thread_id = old.thread_id
       and agent_id = old.agent_id
       and status = 'approved';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists agent_action_authorizations_revoke_agent_switch
  on public.agent_tool_permissions;
create trigger agent_action_authorizations_revoke_agent_switch
after update of enabled or delete on public.agent_tool_permissions
for each row execute function public.revoke_agent_action_authorizations_for_agent_switch();

create or replace function public.revoke_agent_action_authorizations_for_master_switch()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.vehicle->'serviceAccess'->>'enabled' = 'true'
     and new.vehicle->'serviceAccess'->>'enabled' is distinct from 'true' then
    update public.agent_action_authorizations
       set status = 'revoked'
     where user_id = new.user_id
       and status = 'approved';
  end if;
  return new;
end;
$$;

drop trigger if exists agent_action_authorizations_revoke_master_switch
  on public.crm_settings;
create trigger agent_action_authorizations_revoke_master_switch
after update of vehicle on public.crm_settings
for each row execute function public.revoke_agent_action_authorizations_for_master_switch();

commit;