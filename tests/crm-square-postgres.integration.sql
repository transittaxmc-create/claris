-- Validate that Square writes and settlement require owner-scoped AAL2.
do $$ begin
if not exists(select 1 from pg_class where relname='crm_square_connections')then raise exception 'connections missing';end if;
if not exists(select 1 from pg_class where relname='crm_square_checkouts')then raise exception 'checkouts missing';end if;
if not exists(select 1 from pg_class where relname='crm_square_receipt_actions')then raise exception 'receipt actions missing';end if;
if exists(select 1 from pg_class where relname='crm_square_webhook_events')then raise exception 'webhook ledger must not exist';end if;
if not(select relrowsecurity from pg_class where oid='public.crm_square_connections'::regclass)then raise exception 'connections RLS disabled';end if;
if not(select relrowsecurity from pg_class where oid='public.crm_square_checkouts'::regclass)then raise exception 'checkouts RLS disabled';end if;
if not(select relrowsecurity from pg_class where oid='public.crm_square_receipt_actions'::regclass)then raise exception 'receipt RLS disabled';end if;
if has_table_privilege('anon','public.crm_square_connections','select')then raise exception 'anon can read encrypted credentials';end if;
if not exists(select 1 from pg_trigger where tgname='crm_square_checkouts_owner_guard')then raise exception 'checkout owner guard missing';end if;
if not exists(select 1 from pg_trigger where tgname='crm_square_reservations_payment_guard')then raise exception 'reservation payment lock missing';end if;
if not exists(select 1 from pg_proc where proname='crm_square_complete_checkout')then raise exception 'atomic settlement function missing';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_connections' and policyname='crm_square_connections_insert_own' and with_check like '%aal2%')then raise exception 'Square connection inserts do not require AAL2';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_checkouts' and policyname='crm_square_checkouts_insert_own' and with_check like '%aal2%')then raise exception 'Square checkout inserts do not require AAL2';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_receipt_actions' and policyname='crm_square_receipt_actions_insert_own' and with_check like '%aal2%')then raise exception 'Square receipt actions do not require AAL2';end if;
if position('aal2' in (select prosrc from pg_proc where proname='crm_square_complete_checkout' limit 1))=0 then raise exception 'settlement RPC does not enforce AAL2';end if;
if not has_function_privilege('authenticated','public.crm_square_complete_checkout(uuid,text,text,timestamp with time zone)','execute')then raise exception 'authenticated settlement execute missing';end if;
if has_function_privilege('anon','public.crm_square_complete_checkout(uuid,text,text,timestamp with time zone)','execute')then raise exception 'anon can execute settlement';end if;
if not exists(select 1 from pg_constraint where conname='crm_square_receipt_actions_reservation_owner_fk')then raise exception 'receipt owner foreign key missing';end if;
if exists(select 1 from pg_policies where schemaname='public' and tablename in ('crm_square_connections','crm_square_checkouts','crm_square_receipt_actions')
 and ((position('auth.jwt()' in coalesce(qual,''))>0 and position('SELECT auth.jwt()' in coalesce(qual,''))=0)
   or (position('auth.jwt()' in coalesce(with_check,''))>0 and position('SELECT auth.jwt()' in coalesce(with_check,''))=0)))
then raise exception 'Square AAL2 policies still evaluate auth.jwt per row';end if;
if not exists(select 1 from pg_indexes where schemaname='public' and indexname='crm_square_receipt_actions_reservation_owner_idx')then raise exception 'receipt owner foreign key index missing';end if;
end $$;

-- Refresh-token lease columns and single-writer behavior.
do $$
declare
  test_user uuid := '00000000-0000-4000-8000-000000000091';
  first_lock uuid := '00000000-0000-4000-8000-000000000092';
  second_lock uuid := '00000000-0000-4000-8000-000000000093';
  affected bigint;
begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='crm_square_connections' and column_name='refresh_lock_id') then
    raise exception 'refresh lock id column missing';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='crm_square_connections' and column_name='refresh_lock_until') then
    raise exception 'refresh lock expiry column missing';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='crm_square_connections' and column_name='refresh_token_expires_at') then
    raise exception 'refresh token expiry column missing';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='crm_square_connections' and column_name='token_refreshed_at') then
    raise exception 'access token refresh timestamp column missing';
  end if;

  insert into auth.users(id) values(test_user) on conflict(id) do nothing;
  insert into public.crm_square_connections(user_id,environment,merchant_id,access_token_ciphertext,refresh_token_ciphertext,status)
  values(test_user,'sandbox','square-refresh-lease-test','test-access-ciphertext','test-refresh-ciphertext','connected')
  on conflict(user_id) do update set status='connected',refresh_lock_id=null,refresh_lock_until=null;

  update public.crm_square_connections
     set refresh_lock_id=first_lock,refresh_lock_until=now()+interval '60 seconds'
   where user_id=test_user and status='connected'
     and (refresh_lock_id is null or refresh_lock_until is null or refresh_lock_until<now());
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'first refresh worker did not acquire lease'; end if;

  update public.crm_square_connections
     set refresh_lock_id=second_lock,refresh_lock_until=now()+interval '60 seconds'
   where user_id=test_user and status='connected'
     and (refresh_lock_id is null or refresh_lock_until is null or refresh_lock_until<now());
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'concurrent refresh worker acquired an active lease'; end if;

  update public.crm_square_connections set refresh_lock_until=now()-interval '1 second' where user_id=test_user and refresh_lock_id=first_lock;
  update public.crm_square_connections
     set refresh_lock_id=second_lock,refresh_lock_until=now()+interval '60 seconds'
   where user_id=test_user and status='connected'
     and (refresh_lock_id is null or refresh_lock_until is null or refresh_lock_until<now());
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'expired refresh lease could not be reclaimed'; end if;

  delete from public.crm_square_connections where user_id=test_user;
  delete from auth.users where id=test_user;
end $$;
-- Persisted tip amount is nonnegative and survives readback for Square totals.
do $$
declare
  reservation_id uuid := '00000000-0000-4000-8000-000000000094';
  owner_id uuid := '00000000-0000-4000-8000-000000000095';
  saved_tip numeric;
begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='crm_reservations' and column_name='tip_amount') then
    raise exception 'reservation tip_amount column missing';
  end if;
  if not exists(select 1 from pg_constraint where conname='crm_reservations_tip_amount_nonnegative') then
    raise exception 'tip nonnegative constraint missing';
  end if;
  insert into public.crm_reservations(id,user_id,paid,tip_amount)
  values(reservation_id,owner_id,false,12.34);
  select tip_amount into saved_tip from public.crm_reservations where id=reservation_id;
  if saved_tip <> 12.34 then raise exception 'reservation tip did not persist'; end if;
  begin
    update public.crm_reservations set tip_amount=-0.01 where id=reservation_id;
    raise exception 'negative tip was accepted';
  exception when check_violation then
    null;
  end;
  delete from public.crm_reservations where id=reservation_id;
end $$;
-- Square stores the trip amount separately from the owner-entered tip.
do $$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000096';
  checkout_id uuid := '00000000-0000-4000-8000-000000000097';
  saved_base bigint;
  saved_tip bigint;
begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='crm_square_checkouts' and column_name='tip_cents') then
    raise exception 'Square checkout tip_cents column missing';
  end if;
  if not exists(select 1 from pg_constraint where conname='crm_square_checkouts_tip_cents_nonnegative') then
    raise exception 'Square checkout tip nonnegative constraint missing';
  end if;
  insert into auth.users(id) values(owner_id);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  insert into public.crm_square_checkouts(id,user_id,reservation_ids,amount_cents,tip_cents,currency,idempotency_key,environment,status)
  values(checkout_id,owner_id,'{}'::uuid[],10000,500,'USD','tip-breakdown-integration-test','sandbox','CREATING');
  select amount_cents,tip_cents into saved_base,saved_tip from public.crm_square_checkouts where id=checkout_id;
  if saved_base<>10000 or saved_tip<>500 or saved_base+saved_tip<>10500 then
    raise exception 'Square base/tip breakdown did not persist';
  end if;
  begin
    update public.crm_square_checkouts set tip_cents=-1 where id=checkout_id;
    raise exception 'negative Square tip was accepted';
  exception when check_violation then
    null;
  end;
  delete from public.crm_square_checkouts where id=checkout_id;
  delete from auth.users where id=owner_id;
end $$;
