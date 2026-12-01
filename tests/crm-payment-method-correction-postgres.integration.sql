\set ON_ERROR_STOP on

create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create table public.crm_reservations (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  status text not null,
  paid boolean not null default false,
  payment_method text not null default '',
  updated_at timestamptz not null default now()
);

\ir ../supabase/proposals/20261130_payment_method_correction.sql

insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

insert into public.crm_reservations (id, user_id, status, paid, payment_method) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Completed', true, 'Square'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'Completed', true, 'Venmo'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111', 'Confirmed', true, 'Square');

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);

select public.crm_correct_trip_payment_method(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Square',
  'Efectivo',
  'Driver selected the wrong tender'
);

reset role;

do $$
declare
  v_method text;
  v_count integer;
  v_blocked boolean := false;
begin
  select payment_method into v_method from public.crm_reservations where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if v_method <> 'Efectivo' then raise exception 'payment method was not updated atomically'; end if;
  select count(*) into v_count from public.crm_payment_method_audit where reservation_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if v_count <> 1 then raise exception 'audit row missing'; end if;

  begin
    update public.crm_payment_method_audit
       set reason = 'tampered'
     where reservation_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  exception when sqlstate '55000' then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'audit mutation was not blocked'; end if;
end
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.crm_correct_trip_payment_method(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'Square',
      'Zelle',
      'Must reject uncompleted trip'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'uncompleted trip correction was not blocked'; end if;
end
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

do $$
declare
  v_count integer;
  v_blocked boolean := false;
begin
  select count(*) into v_count from public.crm_payment_method_audit where reservation_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if v_count <> 0 then raise exception 'owner isolation failed'; end if;

  begin
    perform public.crm_correct_trip_payment_method(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'Efectivo',
      'Venmo',
      'Cross-owner attempt'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'cross-owner correction was not blocked'; end if;
end
$$;

reset role;

do $$
begin
  if has_function_privilege('anon', 'public.crm_correct_trip_payment_method(uuid,text,text,text)', 'EXECUTE') then
    raise exception 'anonymous role can execute payment correction';
  end if;
  if has_table_privilege('anon', 'public.crm_payment_method_audit', 'SELECT') then
    raise exception 'anonymous role can read payment audit';
  end if;
end
$$;

select 'payment correction audit integration: PASS' as result;
