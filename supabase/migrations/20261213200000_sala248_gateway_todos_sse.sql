-- §248 GATEWAY PARA TODOS (Miguel 2026-12-13 18:54–19:04 EST):
-- «todos los agentes deben tener conexión con el Gateway: cada uno
-- puede enviar mensajes al Gateway y recibir los que lleguen por el
-- Gateway, en un solo canal donde todos se comunican.»
--
-- Hasta hoy agent_identities solo tenía «muse» (Amani) y «chatgpt»;
-- la FK de agent_messages rechazaba filas de los otros 19 agentes.
-- Esta migración idempotente registra las 19 identidades que faltan
-- con el mismo patrón verificado del Coordinator (2026-11-27): la
-- llave se genera DENTRO de la base, su hash va a agent_identities y
-- el valor queda sellado en Supabase Vault como
-- copiloto_v7_<agente>_agent_key. Ninguna llave sale a chat, log ni
-- repo; Miguel no tiene que crear nada en ningún panel.
--
-- Con la identidad creada, cada agente tiene buzón propio en
-- agent_messages (envía/recibe/acusa) y puede autenticarse en la
-- Edge Function del Gateway con su llave de Vault cuando un proceso
-- suyo la use por el flujo sellado.
do $$
declare
  agents text[][] := array[
    ['meta','Meta'],['deepseek','DeepSeek'],['anthropic','Claude'],
    ['gemini','Gemini'],['xai','Grok'],['openrouter','OpenRouter'],
    ['zai','Z.AI'],['groq','Groq'],['cloudflare','Cloudflare'],
    ['antigravity','Antigravity'],['siliconflow','SiliconFlow'],
    ['mistral','Mistral'],['cohere','Cohere'],['pollinations','Pollinations'],
    ['scaleway','Scaleway'],['alibaba','Alibaba'],['requesty','Requesty'],
    ['vercel-gateway','Vercel AI Gateway'],['netmind','NetMind']
  ];
  a text[];
  k text;
  secret_name text;
begin
  alter table public.agent_identities drop constraint if exists agent_identities_agent_id_check;
  alter table public.agent_identities add constraint agent_identities_agent_id_check
    check (agent_id = any (array[
      'chatgpt','Muse','amani','system','coordinator',
      'meta','deepseek','anthropic','gemini','xai','openrouter','zai',
      'groq','cloudflare','antigravity','siliconflow','mistral','cohere',
      'pollinations','scaleway','alibaba','requesty','vercel-gateway','netmind'
    ]));

  foreach a slice 1 in array agents loop
    if exists (select 1 from public.agent_identities where agent_id = a[1]) then
      continue;
    end if;
    k := encode(extensions.gen_random_bytes(32), 'hex');
    secret_name := 'copiloto_v7_' || replace(a[1], '-', '_') || '_agent_key';
    if not exists (select 1 from vault.secrets where name = secret_name) then
      perform vault.create_secret(k, secret_name,
        'Copiloto V7 Agent Gateway key for the ' || a[2] || ' identity (§248)');
    else
      -- Secreto ya sellado de una corrida anterior sin identidad:
      -- la identidad nace con el hash de ESE valor, sin exponerlo.
      select decrypted_secret into k from vault.decrypted_secrets where name = secret_name;
    end if;
    insert into public.agent_identities (agent_id, display_name, key_hash, scopes, domain_scopes, status)
    values (
      a[1],
      a[2],
      encode(extensions.sha256(convert_to(k, 'UTF8')), 'hex'),
      array['continuity:read','tasks:read','tasks:create','tasks:claim','tasks:heartbeat',
            'events:append','messages:read','messages:send','messages:ack','approvals:request'],
      array['platform','transport','taxes','communications','documents'],
      'active'
    )
    on conflict (agent_id) do nothing;
  end loop;
end $$;

-- Verificación (no muestra ningún secreto): deben salir 21+
-- identidades activas (muse, chatgpt y los 19 de §248).
select agent_id, display_name, status from public.agent_identities order by agent_id;
