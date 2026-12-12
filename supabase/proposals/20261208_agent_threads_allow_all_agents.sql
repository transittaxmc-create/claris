-- PROPUESTA — NO aplicada. Requiere respaldo restaurable verificado y revisión del gate de autorización de acciones.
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
-- Seguridad: el switch de escritura solo registra el grant del dueño; NO
--   constituye por sí mismo autorización de una acción. El ejecutor del
--   servidor debe exigir además una autorización de chat de un solo uso,
--   ligada al dueño, agente, hilo y acción. Hasta que ese gate esté activo,
--   las acciones de escritura deben permanecer bloqueadas.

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

-- El switch FULL permite guardar approval_required=false también para la
-- fila github.write. La aprobación de cada acción se verifica por separado
-- en el servidor; esta restricción antigua impedía incluso guardar el switch.
alter table public.agent_tool_permissions
  drop constraint if exists agent_tool_permissions_approval_guard;

-- La política UPDATE original repetía la misma restricción y debe alinearse.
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

commit;
