-- Synthetic PostgreSQL schema for the Square reconciliation RPC integration test.
-- This is disposable CI-only schema, not a Supabase/CRM migration.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  else
    alter role service_role bypassrls;
  end if;
end
$$;

create schema if not exists auth;

create table auth.users (
  id uuid primary key
);

create or replace function auth.role()
returns text
language sql
stable
as $role$
  select current_setting('request.jwt.claim.role', true)
$role$;

create or replace function auth.uid()
returns uuid
language sql
stable
as $uid$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$uid$;

create table public.crm_square_payments (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  client_id uuid,
  reservation_id uuid,
  square_payment_id text,
  status text not null,
  amount_minor bigint not null,
  currency text not null,
  payment_method text not null,
  cash_tendered_minor bigint,
  cash_change_minor bigint,
  receipt_choice text,
  square_response jsonb,
  updated_at timestamptz not null default now()
);

create table public.crm_clients (
  id uuid primary key,
  user_id uuid not null references auth.users(id)
);

create table public.crm_reservations (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  paid boolean not null default false,
  paid_at timestamptz,
  status text,
  payment_method text,
  pay_ref text,
  pay_via text,
  cash_tendered numeric,
  cash_change numeric,
  receipt_choice text,
  updated_at timestamptz not null default now()
);

grant usage on schema auth, public to anon, authenticated, service_role;
grant all on auth.users, public.crm_clients, public.crm_square_payments, public.crm_reservations to service_role;
grant execute on function auth.role() to public, anon, authenticated, service_role;
grant execute on function auth.uid() to public, anon, authenticated, service_role;
