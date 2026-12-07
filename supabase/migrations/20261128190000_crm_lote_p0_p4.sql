-- CRM lote P0–P4 (2026-11-28) — ADDITIVE ONLY. Preparada en local;
-- NO aplicada: la pega Miguel en el SQL Editor del proyecto CRM
-- (mimgwleghecseoymgdug) cuando él lo ordene. La app funciona SIN
-- ella: la ruta /api/crm/state degrada en cascada sin estas columnas
-- y los campos quedan solo en el dispositivo, como hasta hoy.
-- Requiere que PC-1 (20261128143000_crm_lanes_and_payments.sql) ya
-- esté aplicada para las tablas crm_groups / crm_blocks /
-- crm_settings y las columnas de pago de crm_reservations; las
-- sentencias de esas tablas fallarían sin PC-1 — pegar PC-1 primero.

-- ── crm_clients: extras que PC-1 NO crea (P1-02) ─────────────────
alter table public.crm_clients add column if not exists address text;
alter table public.crm_clients add column if not exists special_fare text;
alter table public.crm_clients add column if not exists fare_reason text;
alter table public.crm_clients add column if not exists vip boolean not null default false;
alter table public.crm_clients add column if not exists lane_label text;
alter table public.crm_clients add column if not exists referred_by text;

-- ── crm_reservations: peajes detectados (P1-01) ──────────────────
-- (fare/tolls/paid/paid_at/payment_method/pay_ref/pay_via/
--  receipt_choice/cash_tendered/cash_change/stage/wait_minutes ya
--  los crea PC-1.)
alter table public.crm_reservations add column if not exists toll_hits jsonb not null default '[]'::jsonb;

-- ── crm_messages: extras que PC-1 NO crea (P1-03) ────────────────
-- (lane/fn/ext_source/ext_id ya los crea PC-1.)
alter table public.crm_messages add column if not exists direction text;
alter table public.crm_messages add column if not exists chat_id text;
alter table public.crm_messages add column if not exists chat_name text;
alter table public.crm_messages add column if not exists ref_code text;
alter table public.crm_messages add column if not exists approved_reply text;
alter table public.crm_messages add column if not exists delivered_at timestamptz;
alter table public.crm_messages add column if not exists read_at timestamptz;
alter table public.crm_messages add column if not exists campaign_ref text;

-- ── crm_groups: forma de la app (P1-04) ──────────────────────────
-- La app identifica un grupo por su clave externa (group_key: el id
-- del grupo en su canal); PC-1 usa id uuid interno. Se añaden la
-- clave y los datos de etiquetado de la app sin tocar el id.
alter table public.crm_groups add column if not exists group_key text;
alter table public.crm_groups add column if not exists labelled_by text;
alter table public.crm_groups add column if not exists labelled_at timestamptz;
alter table public.crm_groups add column if not exists subject_snapshot text;
create unique index if not exists crm_groups_user_key_uidx
  on public.crm_groups (user_id, group_key)
  where group_key is not null and group_key <> '';

-- ── crm_blocks: forma de la app (P1-04) ──────────────────────────
alter table public.crm_blocks add column if not exists block_key text;
alter table public.crm_blocks add column if not exists start_time text;
alter table public.crm_blocks add column if not exists end_time text;
create unique index if not exists crm_blocks_user_key_uidx
  on public.crm_blocks (user_id, block_key)
  where block_key is not null and block_key <> '';

-- ── Suscripciones push fuera de Vercel Blob (P1-05) ──────────────
-- El Blob está suspendido; las suscripciones del CRM pasan a su
-- propio Supabase. La fila guarda la suscripción web-push completa
-- (endpoint + llaves del navegador del dueño), una por endpoint.
create table if not exists public.crm_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  subscription jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.crm_push_subscriptions enable row level security;
grant select, insert, update, delete on public.crm_push_subscriptions to authenticated;

drop policy if exists "crm_push_subs_select_own" on public.crm_push_subscriptions;
create policy "crm_push_subs_select_own" on public.crm_push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "crm_push_subs_insert_own" on public.crm_push_subscriptions;
create policy "crm_push_subs_insert_own" on public.crm_push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "crm_push_subs_update_own" on public.crm_push_subscriptions;
create policy "crm_push_subs_update_own" on public.crm_push_subscriptions
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "crm_push_subs_delete_own" on public.crm_push_subscriptions;
create policy "crm_push_subs_delete_own" on public.crm_push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);
