-- §233 Sala switches + autorización exacta (Miguel 2026-12-13).
-- Idempotente: correr una vez en Supabase SQL Editor (proyecto CRM).
-- FULL = acceso limitado: solo la instrucción exacta autorizada por
-- Miguel en ese turno, con master switch + grant FULL de ese agente.

alter table public.agent_threads drop constraint if exists agent_threads_participants_allowed;
alter table public.agent_threads add constraint agent_threads_participants_allowed
  check (participant_ids <@ array['muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind']::text[]);

alter table public.agent_tool_permissions drop constraint if exists agent_tool_permissions_agent_id_check;
alter table public.agent_tool_permissions add constraint agent_tool_permissions_agent_id_check
  check (agent_id in ('muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind'));

create table if not exists public.agent_action_authorizations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  thread_id uuid not null,
  agent_id text not null,
  action_key text not null,
  target text not null,
  turn_nonce uuid not null,
  status text not null default 'approved' check (status in ('approved','consumed','revoked')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);
create index if not exists agent_action_authorizations_lookup
  on public.agent_action_authorizations (user_id, thread_id, agent_id, action_key, target, turn_nonce, status);
alter table public.agent_action_authorizations enable row level security;
-- Sin políticas para anon/authenticated: solo service-role (servidor).

create or replace function public.consume_agent_action_authorization(
  p_user_id uuid, p_thread_id uuid, p_agent_id text,
  p_action_key text, p_target text, p_turn_nonce uuid
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_parent text;
  v_grant_thread uuid;
  v_master boolean;
  v_id uuid;
begin
  select topic_memory->>'parentThreadId' into v_parent
    from public.agent_threads where id = p_thread_id and user_id = p_user_id;
  if v_parent is not null and v_parent ~ '^[0-9a-f-]{36}$' then
    v_grant_thread := v_parent::uuid;
  else
    v_grant_thread := p_thread_id;
  end if;

  -- Master service switch del dueño.
  select coalesce((vehicle->'serviceAccess'->>'enabled')::boolean, false) into v_master
    from public.crm_settings where user_id = p_user_id;
  if v_master is distinct from true then return false; end if;

  -- Grant FULL de ESE agente en el tema (padre si es chat directo).
  if not exists (
    select 1 from public.agent_tool_permissions
    where thread_id = v_grant_thread and user_id = p_user_id
      and agent_id = p_agent_id and tool_key = 'github.write'
      and enabled = true and access_level = 'write' and approval_required = false
  ) then return false; end if;

  -- El agente debe estar ACTIVATE en el tema, ser el canal directo,
  -- o participante guardado del hilo.
  if not exists (
    select 1 from public.agent_threads t
    where t.user_id = p_user_id and t.id in (p_thread_id, v_grant_thread)
      and (t.participant_ids @> array[p_agent_id]
           or t.topic_memory->>'channelAgentId' = p_agent_id
           or coalesce(t.topic_memory->'activeAgentIds','[]'::jsonb) @> to_jsonb(p_agent_id))
  ) then return false; end if;

  update public.agent_action_authorizations
     set status = 'consumed', consumed_at = now()
   where id = (
     select id from public.agent_action_authorizations
      where user_id = p_user_id and thread_id = p_thread_id
        and agent_id = p_agent_id and action_key = p_action_key
        and target = p_target and turn_nonce = p_turn_nonce
        and status = 'approved' and expires_at > now()
      order by issued_at desc limit 1 for update skip locked)
  returning id into v_id;
  return v_id is not null;
end $$;
revoke all on function public.consume_agent_action_authorization(uuid,uuid,text,text,text,uuid) from public, anon, authenticated;
