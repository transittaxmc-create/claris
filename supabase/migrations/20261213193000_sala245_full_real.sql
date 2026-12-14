-- §245 FULL REAL (Miguel 2026-12-13): herramientas nuevas del switch
-- FULL (github.search/ci/merge, vercel.logs/deploy, supabase.query/write)
-- viven como filas tool_key en agent_tool_permissions; sin cambio de
-- esquema. Idempotente: asegura checks de agentes incl. meta.
alter table public.agent_threads drop constraint if exists agent_threads_participants_allowed;
alter table public.agent_threads add constraint agent_threads_participants_allowed
  check (participant_ids <@ array['muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind','meta']::text[]);
alter table public.agent_tool_permissions drop constraint if exists agent_tool_permissions_agent_id_check;
alter table public.agent_tool_permissions add constraint agent_tool_permissions_agent_id_check
  check (agent_id in ('muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind','meta'));
