-- Shared free-conversation threads. Each thread is an isolated topic-memory boundary.
-- Migration is included for review only; do not apply without owner approval and backup.
create table if not exists public.agent_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New topic',
  topic_key text not null check (char_length(topic_key) between 1 and 80),
  participant_ids text[] not null default array['openai']::text[],
  topic_memory jsonb not null default '{}'::jsonb check (jsonb_typeof(topic_memory) = 'object'),
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agent_threads_participants_allowed check (
    participant_ids <@ array['deepseek','openai','anthropic','gemini','xai']::text[]
    and 'openai' = any(participant_ids)
    and cardinality(participant_ids) between 1 and 5
  )
);
create index if not exists agent_threads_owner_updated_idx
  on public.agent_threads (user_id, updated_at desc);
alter table public.agent_threads enable row level security;
drop policy if exists agent_threads_select_own on public.agent_threads;
create policy agent_threads_select_own on public.agent_threads
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists agent_threads_insert_own on public.agent_threads;
create policy agent_threads_insert_own on public.agent_threads
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists agent_threads_update_own on public.agent_threads;
create policy agent_threads_update_own on public.agent_threads
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists agent_threads_delete_own on public.agent_threads;
create policy agent_threads_delete_own on public.agent_threads
  for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.agent_threads to authenticated;

-- Explicit per-agent, per-thread grants. Disabled by default; every write/execute
-- action always requires a separate owner approval and cannot be downgraded.
create table if not exists public.agent_tool_permissions (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.agent_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_id text not null check (agent_id in ('deepseek','openai','anthropic','gemini','xai')),
  tool_key text not null check (tool_key in (
    'web.search','github.read','github.pr.create','github.file.write',
    'vercel.deployments.read','vercel.preview.deploy','supabase.schema.read','supabase.migration.apply'
  )),
  access_level text not null check (access_level in ('read','write','execute')),
  enabled boolean not null default false,
  approval_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agent_tool_permissions_approval_guard check (approval_required or access_level = 'read'),
  unique (thread_id, agent_id, tool_key)
);
create index if not exists agent_tool_permissions_owner_thread_idx
  on public.agent_tool_permissions (user_id, thread_id, agent_id);
alter table public.agent_tool_permissions enable row level security;
drop policy if exists agent_tool_permissions_select_own on public.agent_tool_permissions;
create policy agent_tool_permissions_select_own on public.agent_tool_permissions
  for select to authenticated using (auth.uid() = user_id and exists (
    select 1 from public.agent_threads t where t.id = thread_id and t.user_id = auth.uid() and agent_id = any(t.participant_ids)
  ));
drop policy if exists agent_tool_permissions_insert_own on public.agent_tool_permissions;
create policy agent_tool_permissions_insert_own on public.agent_tool_permissions
  for insert to authenticated with check (auth.uid() = user_id and exists (
    select 1 from public.agent_threads t where t.id = thread_id and t.user_id = auth.uid() and agent_id = any(t.participant_ids)
  ));
drop policy if exists agent_tool_permissions_update_own on public.agent_tool_permissions;
create policy agent_tool_permissions_update_own on public.agent_tool_permissions
  for update to authenticated using (auth.uid() = user_id and exists (
    select 1 from public.agent_threads t where t.id = thread_id and t.user_id = auth.uid() and agent_id = any(t.participant_ids)
  )) with check (auth.uid() = user_id and (approval_required or access_level = 'read') and exists (
    select 1 from public.agent_threads t where t.id = thread_id and t.user_id = auth.uid() and agent_id = any(t.participant_ids)
  ));
drop policy if exists agent_tool_permissions_delete_own on public.agent_tool_permissions;
create policy agent_tool_permissions_delete_own on public.agent_tool_permissions
  for delete to authenticated using (auth.uid() = user_id and exists (
    select 1 from public.agent_threads t where t.id = thread_id and t.user_id = auth.uid()
  ));
grant select, insert, update, delete on public.agent_tool_permissions to authenticated;
