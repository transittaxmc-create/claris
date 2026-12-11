-- §179 portal seguro cliente: link único 24h, cuarentena, auditoría.
create table if not exists public.crm_portal_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  client_id uuid,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.crm_portal_uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  client_id uuid,
  link_id uuid references public.crm_portal_links(id),
  filename text not null default '',
  mime text not null default '',
  size bigint not null default 0,
  verdict text not null default 'quarantine',
  reason text not null default '',
  created_at timestamptz not null default now()
);
alter table public.crm_portal_links enable row level security;
alter table public.crm_portal_uploads enable row level security;
drop policy if exists "crm_portal_links_own" on public.crm_portal_links;
create policy "crm_portal_links_own" on public.crm_portal_links for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "crm_portal_uploads_own" on public.crm_portal_uploads;
create policy "crm_portal_uploads_own" on public.crm_portal_uploads for select to authenticated using (user_id = (select auth.uid()));
