-- Per-user conversation history for the Copiloto AI Team workspace.
-- Uses the caller's Supabase session and RLS; no service-role key is required.

create table if not exists public.agent_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- One row is one topic/thread. OpenAI is the fixed coordinator; the
  -- participant list records which additional agents were invited.
  agent_id text not null default 'openai' check (agent_id = 'openai'),
  participants text[] not null default array['openai']::text[]
    check (participants <@ array['openai', 'deepseek', 'anthropic', 'gemini', 'xai']::text[]),
  title text not null default '',
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_conversations_owner_agent_updated_idx
  on public.agent_conversations (user_id, updated_at desc);

alter table public.agent_conversations enable row level security;

drop policy if exists agent_conversations_select_own on public.agent_conversations;
create policy agent_conversations_select_own
  on public.agent_conversations
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists agent_conversations_insert_own on public.agent_conversations;
create policy agent_conversations_insert_own
  on public.agent_conversations
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists agent_conversations_update_own on public.agent_conversations;
create policy agent_conversations_update_own
  on public.agent_conversations
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists agent_conversations_delete_own on public.agent_conversations;
create policy agent_conversations_delete_own
  on public.agent_conversations
  for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.agent_conversations to authenticated;
