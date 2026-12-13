-- §242 Meta en Sala (Miguel 2026-12-13): participante 21, sin romper los 20.
-- Idempotente: correr una vez en Supabase SQL Editor (proyecto CRM)
-- antes de publicar, para que Meta guarde en nube y reciba FULL.

alter table public.agent_threads drop constraint if exists agent_threads_participants_allowed;
alter table public.agent_threads add constraint agent_threads_participants_allowed
  check (participant_ids <@ array['meta','muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind']::text[]);

alter table public.agent_tool_permissions drop constraint if exists agent_tool_permissions_agent_id_check;
alter table public.agent_tool_permissions add constraint agent_tool_permissions_agent_id_check
  check (agent_id in ('meta','muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind'));
