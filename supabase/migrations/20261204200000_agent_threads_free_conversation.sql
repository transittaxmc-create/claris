-- Shared multi-agent threads for Copiloto V7.
-- Per-thread topic memory and deny-by-default, per-agent tool permissions.
-- This migration is intentionally NOT applied by this commit.

create table if not exists public.agent_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  topic_key text not null check (char_length(topic_key) between 1 and 80),
  participants text[] not null default array['deepseek']::text[],
  topic_memory jsonb not null default '{}'::jsonb
    check (jsonb_typeof(topic_memory) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agent_threads_participants_allowed check (
    cardinality(participants) between 1 and 6
    and participants <@ array['deepseek', 'openai', 'anthropic', 'gemini', 'xai']::text[]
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
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
drop policy if exists agent_threads_delete_own on public.agent_threads;
create policy agent_threads_delete_own on public.agent_threads
  for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.agent_threads to authenticated;

create table if not exists public.agent_thread_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.agent_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_type text not null check (sender_type in ('user', 'agent')),
  agent_id text,
  content text not null check (char_length(content) between 1 and 12000),
  created_at timestamptz not null default now(),
  constraint agent_thread_messages_sender check (
    (sender_type = 'user' and agent_id is null)
    or
    (sender_type = 'agent' and agent_id in ('deepseek', 'openai', 'anthropic', 'gemini', 'xai'))
  )
);

create index if not exists agent_thread_messages_thread_created_idx
  on public.agent_thread_messages (thread_id, created_at asc);

alter table public.agent_thread_messages enable row level security;
drop policy if exists agent_thread_messages_select_own on public.agent_thread_messages;
create policy agent_thread_messages_select_own on public.agent_thread_messages
  for select to authenticated using (
    auth.uid() = user_id and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  );
drop policy if exists agent_thread_messages_insert_own on public.agent_thread_messages;
create policy agent_thread_messages_insert_own on public.agent_thread_messages
  for insert to authenticated with check (
    auth.uid() = user_id and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  );
drop policy if exists agent_thread_messages_delete_own on public.agent_thread_messages;
create policy agent_thread_messages_delete_own on public.agent_thread_messages
  for delete to authenticated using (
    auth.uid() = user_id and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  );
grant select, insert, delete on public.agent_thread_messages to authenticated;

create table if not exists public.agent_tool_permissions (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.agent_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_id text not null check (agent_id in ('deepseek', 'openai', 'anthropic', 'gemini', 'xai')),
  tool_key text not null check (tool_key in (
    'web.search',
    'github.read',
    'github.pr.create',
    'github.file.write',
    'vercel.preview.deploy',
    'supabase.schema.read',
    'supabase.migration.apply'
  )),
  access_level text not null check (access_level in ('read', 'write', 'execute')),
  enabled boolean not null default false,
  approval_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agent_tool_permissions_owner_thread check (approval_required or access_level = 'read'),
  unique (thread_id, agent_id, tool_key),
  constraint agent_tool_permissions_agent_in_thread check (agent_id <> '')
);

create index if not exists agent_tool_permissions_owner_thread_idx
  on public.agent_tool_permissions (user_id, thread_id, agent_id);

alter table public.agent_tool_permissions enable row level security;
drop policy if exists agent_tool_permissions_select_own on public.agent_tool_permissions;
create policy agent_tool_permissions_select_own on public.agent_tool_permissions
  for select to authenticated using (
    auth.uid() = user_id and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  );
drop policy if exists agent_tool_permissions_insert_own on public.agent_tool_permissions;
create policy agent_tool_permissions_insert_own on public.agent_tool_permissions
  for insert to authenticated with check (
    auth.uid() = user_id and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  );
drop policy if exists agent_tool_permissions_update_own on public.agent_tool_permissions;
create policy agent_tool_permissions_update_own on public.agent_tool_permissions
  for update to authenticated using (
    auth.uid() = user_id and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  ) with check (
    auth.uid() = user_id
    and (approval_required or access_level = 'read')
    and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  );
drop policy if exists agent_tool_permissions_delete_own on public.agent_tool_permissions;
create policy agent_tool_permissions_delete_own on public.agent_tool_permissions
  for delete to authenticated using (
    auth.uid() = user_id and exists (
      select 1 from public.agent_threads t
      where t.id = thread_id and t.user_id = auth.uid()
    )
  );
grant select, insert, update, delete on public.agent_tool_permissions to authenticated;
