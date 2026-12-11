-- §177 bóveda de documentos (Miguel 2026-12-11): bucket privado
-- crm-client-photos (public=false, políticas owner-only ya en
-- 20261126120000) + auditoría de acceso. Solo metadatos: quién,
-- qué mensaje/documento, cuándo. Nunca contenido delicado.
create table if not exists public.crm_vault_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  message_id uuid,
  storage_path text not null default '',
  action text not null default 'download',
  created_at timestamptz not null default now()
);
alter table public.crm_vault_audit enable row level security;
drop policy if exists "crm_vault_audit_own" on public.crm_vault_audit;
create policy "crm_vault_audit_own" on public.crm_vault_audit
  for select to authenticated using (user_id = (select auth.uid()));
-- Escritura solo service role (la ruta del servidor); sin policy de
-- insert para authenticated/anon.
update storage.buckets set public = false where id = 'crm-client-photos';
