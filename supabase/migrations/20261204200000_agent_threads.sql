-- Shared, topic-scoped multi-agent threads. Each row is one isolated memory boundary.
create table if not exists public.agent_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New topic',
  participant_ids text[] not null default array['deepseek']::text[],
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agent_threads_participants_allowed check (
    participant_ids <@ array['deepseek','openai','anthropic','gemini','xai']::text[]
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
