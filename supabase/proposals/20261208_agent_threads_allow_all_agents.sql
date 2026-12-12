-- PROPUESTA — NO aplicada. Requiere aprobación de Miguel y respaldo previo.
-- Problema (confirmado en los registros de producción, 2026-12-08):
--   POST /api/agent-threads falla con el código 23514 (check_violation).
--   La restricción agent_threads_participants_allowed solo admite 5 agentes
--   (deepseek, openai, anthropic, gemini, xai), pero la app ya admite también
--   muse (Amani), openrouter, zai, groq, cloudflare, antigravity, etc.
--   Con cualquiera de esos en la sala, el guardado en la nube falla y la sala
--   queda en "Local-only / archive pending" (el hilo solo vive en el teléfono).
-- Cambio: ampliar las dos listas permitidas a la misma lista que usan las rutas
--   app/api/agent-threads/route.ts y app/api/agent-tool-permissions/route.ts.
--   Es aditivo: no borra datos ni cambia columnas.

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


-- The FULL-access switch writes github.write. The original check only
-- admitted github.file.write, so the visible switch could fail at the DB.
alter table public.agent_tool_permissions
  drop constraint if exists agent_tool_permissions_tool_key_check;
alter table public.agent_tool_permissions
  add constraint agent_tool_permissions_tool_key_check check (tool_key in (
    'web.search','github.read','github.pr.create','github.file.write','github.write',
    'vercel.deployments.read','vercel.preview.deploy',
    'supabase.schema.read','supabase.migration.apply'
  ));

commit;
