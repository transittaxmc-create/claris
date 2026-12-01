\set ON_ERROR_STOP on
create extension if not exists pgcrypto;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $roles$ begin
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $roles$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;

create table public.crm_reservations (
  id uuid primary key,
  user_id uuid not null,
  unique (id, user_id)
);
insert into auth.users(id) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
on conflict do nothing;
insert into public.crm_reservations(id,user_id) values
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
on conflict do nothing;

\ir ../supabase/proposals/20261130_independent_trip_receipts.sql

insert into public.crm_trip_receipts(
 id,user_id,reservation_id,receipt_version,receipt_number,snapshot,snapshot_sha256,issued_at
) values (
 '33333333-3333-4333-8333-333333333333',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 '11111111-1111-4111-8111-111111111111',
 1,'TR-AAAA0001-V1','{"total":120.00,"tip":20.00}'::jsonb,
 encode(digest('{"total":120.00,"tip":20.00}','sha256'),'hex'),now()
);
insert into public.crm_trip_receipt_deliveries(user_id,receipt_id,channel,status,actor_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','browser_print','requested','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- Authenticated owner A can read A's receipt, but never owner B's.
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ begin
  if (select count(*) from public.crm_trip_receipts) <> 1 then raise exception 'owner A should see exactly one receipt'; end if;
  if (select count(*) from public.crm_trip_receipt_deliveries) <> 1 then raise exception 'owner A should see exactly one delivery event'; end if;
end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ begin
  if (select count(*) from public.crm_trip_receipts) <> 0 then raise exception 'owner B must not see owner A receipt'; end if;
  if (select count(*) from public.crm_trip_receipt_deliveries) <> 0 then raise exception 'owner B must not see owner A delivery'; end if;
end $$;
reset role;

-- The service writer still cannot attach owner A's receipt to owner B's reservation.
set role service_role;
DO 'BEGIN
  BEGIN
    INSERT INTO public.crm_trip_receipts(
      user_id,reservation_id,receipt_version,receipt_number,snapshot,snapshot_sha256,issued_at
    ) VALUES (
      ''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'',
      ''22222222-2222-4222-8222-222222222222'',
      1,''CROSS-OWNER'',''{"total":1}''::jsonb,repeat(''a'',64),now()
    );
    RAISE EXCEPTION ''cross-owner reservation reference unexpectedly succeeded'';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END;' LANGUAGE plpgsql;

reset role;

-- Receipts and delivery events are append-only; the table owner exercises the trigger guard.
do $$ begin
  begin
    update public.crm_trip_receipts set snapshot='{"total":999}'::jsonb
      where id='33333333-3333-4333-8333-333333333333';
    raise exception 'receipt mutation unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm <> 'Trip receipt records are append-only' then raise; end if;
  end;
end $$;
do $$ begin
  begin
    delete from public.crm_trip_receipt_deliveries
      where receipt_id='33333333-3333-4333-8333-333333333333';
    raise exception 'delivery mutation unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm <> 'Trip receipt records are append-only' then raise; end if;
  end;
end $$;

-- A duplicate owner/reservation/version cannot create a second snapshot.
do $$ begin
  begin
    insert into public.crm_trip_receipts(
      user_id,reservation_id,receipt_version,receipt_number,snapshot,snapshot_sha256,issued_at
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '11111111-1111-4111-8111-111111111111',
      1,'TR-DUPLICATE','{"total":120}'::jsonb,repeat('b',64),now()
    );
    raise exception 'duplicate receipt version unexpectedly succeeded';
  exception when unique_violation then null;
  end;
end $$;

select 'PASS: receipt RLS, cross-owner FK, append-only triggers, delivery audit and unique version' as result;
