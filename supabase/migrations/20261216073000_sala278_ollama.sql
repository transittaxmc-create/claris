-- §278 OLLAMA CLOUD (Miguel, 2026-12-16 07:14 EST): agente 22.
-- Idempotente. Añade 'ollama' a los checks de participantes y de
-- grants FULL, y registra su identidad Gateway con el mismo patrón
-- §248 (llave generada dentro de la base, hash en agent_identities,
-- valor sellado en Vault como copiloto_v7_ollama_agent_key; ninguna
-- llave sale a chat, log ni repo).
-- Mientras esta migración no corra, la Sala ya funciona: ACTIVATE
-- persiste en topic_memory.activeAgentIds (§259) y el agente directo
-- responde con su llave de Settings; FULL/Gateway de Ollama quedan
-- esperando este SQL (la pantalla lo declara, no finge).
alter table public.agent_threads drop constraint if exists agent_threads_participants_allowed;
alter table public.agent_threads add constraint agent_threads_participants_allowed
  check (participant_ids <@ array['muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind','meta','ollama']::text[]);
alter table public.agent_tool_permissions drop constraint if exists agent_tool_permissions_agent_id_check;
alter table public.agent_tool_permissions add constraint agent_tool_permissions_agent_id_check
  check (agent_id in ('muse','deepseek','openai','anthropic','gemini','xai','openrouter','zai','groq','cloudflare','antigravity','siliconflow','mistral','cohere','pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind','meta','ollama'));

do $$
declare
  k text;
  secret_name text := 'copiloto_v7_ollama_agent_key';
begin
  alter table public.agent_identities drop constraint if exists agent_identities_agent_id_check;
  alter table public.agent_identities add constraint agent_identities_agent_id_check
    check (agent_id = any (array[
      'chatgpt','Muse','amani','system','coordinator',
      'meta','deepseek','anthropic','gemini','xai','openrouter','zai',
      'groq','cloudflare','antigravity','siliconflow','mistral','cohere',
      'pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind','ollama'
    ]));
  if not exists (select 1 from public.agent_identities where agent_id = 'ollama') then
    k := encode(extensions.gen_random_bytes(32), 'hex');
    if not exists (select 1 from vault.secrets where name = secret_name) then
      perform vault.create_secret(k, secret_name,
        'Copiloto V7 Agent Gateway key for the Ollama identity (§278)');
    else
      select decrypted_secret into k from vault.decrypted_secrets where name = secret_name;
    end if;
    insert into public.agent_identities (agent_id, display_name, key_hash, scopes, domain_scopes, status)
    values (
      'ollama', 'Ollama',
      encode(extensions.sha256(convert_to(k, 'UTF8')), 'hex'),
      array['continuity:read','tasks:read','tasks:create','tasks:claim','tasks:heartbeat',
            'events:append','messages:read','messages:send','messages:ack','approvals:request'],
      array['platform','transport','taxes','communications','documents'],
      'active'
    )
    on conflict (agent_id) do nothing;
  end if;
end $$;

-- Verificación (sin secretos): 22 identidades activas con ollama.
select agent_id, display_name, status from public.agent_identities order by agent_id;
