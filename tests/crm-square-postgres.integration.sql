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
if to_regprocedure('public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz)') is null then raise exception 'server-only Terminal settlement function missing';end if;
if to_regprocedure('public.crm_square_complete_checkout(uuid,text,text,timestamptz)') is not null then raise exception 'legacy authenticated Terminal settlement function still exists';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_connections' and policyname='crm_square_connections_insert_own' and with_check like '%aal2%')then raise exception 'Square connection inserts do not require AAL2';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_checkouts' and policyname='crm_square_checkouts_insert_own' and with_check like '%aal2%')then raise exception 'Square checkout inserts do not require AAL2';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_receipt_actions' and policyname='crm_square_receipt_actions_insert_own' and with_check like '%aal2%')then raise exception 'Square receipt actions do not require AAL2';end if;
if position('service_role' in (select prosrc from pg_proc where proname='crm_square_complete_checkout' limit 1))=0 then raise exception 'settlement RPC does not require service role';end if;
if not has_function_privilege('service_role','public.crm_square_complete_checkout(uuid,uuid,text,text,timestamp with time zone)','execute')then raise exception 'service role settlement execute missing';end if;
if has_function_privilege('authenticated','public.crm_square_complete_checkout(uuid,uuid,text,text,timestamp with time zone)','execute')
   or has_function_privilege('anon','public.crm_square_complete_checkout(uuid,uuid,text,text,timestamp with time zone)','execute')then raise exception 'authenticated/anon can execute provider settlement';end if;
if not exists(select 1 from pg_constraint where conname='crm_square_receipt_actions_reservation_owner_fk')then raise exception 'receipt owner foreign key missing';end if;
if exists(select 1 from pg_policies where schemaname='public' and tablename in ('crm_square_connections','crm_square_checkouts','crm_square_receipt_actions')
 and ((position('auth.jwt()' in coalesce(qual,''))>0 and position('SELECT auth.jwt()' in coalesce(qual,''))=0)
   or (position('auth.jwt()' in coalesce(with_check,''))>0 and position('SELECT auth.jwt()' in coalesce(with_check,''))=0)))
then raise exception 'Square AAL2 policies still evaluate auth.jwt per row';end if;
if not exists(select 1 from pg_indexes where schemaname='public' and indexname='crm_square_receipt_actions_reservation_owner_idx')then raise exception 'receipt owner foreign key index missing';end if;
end $$;


-- Square Terminal settlement can only be invoked by the server service role.
do $terminal$
declare
  v_owner_id uuid := '00000000-0000-4000-8000-000000000131';
  v_reservation_id uuid := '00000000-0000-4000-8000-000000000132';
  v_checkout_id uuid := '00000000-0000-4000-8000-000000000133';
  v_conflict_reservation_id uuid := '00000000-0000-4000-8000-000000000134';
  v_conflict_checkout_id uuid := '00000000-0000-4000-8000-000000000135';
  v_competing_invoice_id uuid := '00000000-0000-4000-8000-000000000136';
  settled boolean;
  reservation_row public.crm_reservations%rowtype;
  checkout_row public.crm_square_checkouts%rowtype;
begin
  insert into auth.users(id) values(v_owner_id);
  perform set_config('request.jwt.claim.sub',v_owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',v_owner_id::text,'aal','aal2')::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_reservations(id,user_id,paid,fare,fare_all_in,tolls,tip_amount)
    values(v_reservation_id,v_owner_id,false,100,false,0,5);
  insert into public.crm_square_checkouts(id,user_id,reservation_ids,amount_cents,tip_cents,currency,idempotency_key,environment,status)
    values(v_checkout_id,v_owner_id,array[v_reservation_id]::uuid[],10000,500,'USD','terminal-server-settlement-test','sandbox','PENDING');

  perform set_config('request.jwt.claim.role','service_role',true);
  settled := public.crm_square_complete_checkout(v_owner_id,v_checkout_id,'synthetic-terminal-payment',null,'2026-12-01T13:00:00Z');
  if not settled then raise exception 'Square Terminal server settlement did not return true'; end if;
  select * into reservation_row from public.crm_reservations where id=v_reservation_id and user_id=v_owner_id;
  select * into checkout_row from public.crm_square_checkouts where id=v_checkout_id and user_id=v_owner_id;
  if not coalesce(reservation_row.paid,false) or reservation_row.payment_method<>'Square'
     or reservation_row.pay_via<>'Square Terminal' or reservation_row.pay_ref<>'synthetic-terminal-payment' then
    raise exception 'Square Terminal payment did not settle the reservation';
  end if;
  if checkout_row.status<>'COMPLETED' or checkout_row.payment_id<>'synthetic-terminal-payment' then
    raise exception 'Square Terminal checkout state was not completed';
  end if;
  settled := public.crm_square_complete_checkout(v_owner_id,v_checkout_id,'synthetic-terminal-payment',null,'2026-12-01T13:00:00Z');
  if not settled then raise exception 'Square Terminal settlement retry was not idempotent'; end if;

  -- A verified Terminal capture after a manual tender must be audited as a
  -- conflict without overwriting the original trip payment or rolling back checkout.
  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_reservations(id,user_id,paid,fare,fare_all_in,tolls,tip_amount,status)
    values(v_conflict_reservation_id,v_owner_id,false,100,false,0,5,'Completed');
  insert into public.crm_square_checkouts(id,user_id,reservation_ids,amount_cents,tip_cents,currency,idempotency_key,environment,status)
    values(v_conflict_checkout_id,v_owner_id,array[v_conflict_reservation_id]::uuid[],10000,500,'USD',
      'terminal-conflict-test','sandbox','PENDING');
  perform set_config('request.jwt.claim.role','service_role',true);
  -- A separately provider-verified Square Invoice wins the reservation
  -- after the Terminal checkout exists; Terminal capture is reconciled second.
  insert into public.crm_square_invoices(
    id,user_id,reservation_id,environment,customer_idempotency_key,order_idempotency_key,
    invoice_idempotency_key,publish_idempotency_key,base_amount_cents,tip_cents,currency,status,
    invoice_id,invoice_version,order_id
  ) values (
    v_competing_invoice_id,v_owner_id,v_conflict_reservation_id,'sandbox',
    'terminal-race-customer-key','terminal-race-order-key',
    'terminal-race-invoice-key','terminal-race-publish-key',
    10500,0,'USD','PUBLISHED','synthetic-terminal-race-invoice',1,'synthetic-terminal-race-order'
  );
  if not public.crm_square_invoice_settle(v_owner_id,v_competing_invoice_id,
      'synthetic-terminal-invoice-winner','2026-12-01T13:02:30Z',
      'Square','Square Invoice Card',10500) then
    raise exception 'Competing Square invoice did not win the synthetic settlement race';
  end if;
  settled := public.crm_square_complete_checkout(v_owner_id,v_conflict_checkout_id,
    'synthetic-terminal-conflict-payment',null,'2026-12-01T13:03:00Z');
  if not settled then raise exception 'Square Terminal conflicting capture was not retained'; end if;
  select * into reservation_row from public.crm_reservations where id=v_conflict_reservation_id and user_id=v_owner_id;
  select * into checkout_row from public.crm_square_checkouts where id=v_conflict_checkout_id and user_id=v_owner_id;
  if not reservation_row.paid or reservation_row.payment_method<>'Square'
     or reservation_row.pay_ref<>'synthetic-terminal-invoice-winner' then
    raise exception 'Square Terminal conflicting capture overwrote original tender';
  end if;
  if checkout_row.status<>'COMPLETED' or checkout_row.payment_id<>'synthetic-terminal-conflict-payment' then
    raise exception 'Square Terminal conflicting checkout was not retained as completed';
  end if;
  if not exists(select 1 from public.crm_payment_events
    where user_id=v_owner_id and reservation_id=v_conflict_reservation_id
      and provider='square_terminal' and provider_reference='synthetic-terminal-conflict-payment'
      and verification_status='provider_verified'
      and new_snapshot->>'reservation_payment_conflict'='true'
      and new_snapshot->>'requires_operator_review'='true') then
    raise exception 'Square Terminal conflicting provider capture was not audited';
  end if;

  settled := public.crm_square_complete_checkout(v_owner_id,v_conflict_checkout_id,
    'synthetic-terminal-conflict-payment',null,'2026-12-01T13:03:00Z');
  if not settled then raise exception 'Square Terminal conflict retry was not idempotent'; end if;
  if (select count(*) from public.crm_payment_events where user_id=v_owner_id
      and reservation_id=v_conflict_reservation_id
      and provider_reference='synthetic-terminal-conflict-payment')<>1 then
    raise exception 'Square Terminal conflict retry duplicated audit evidence';
  end if;

  perform set_config('request.jwt.claim.role','authenticated',true);
  begin
    perform public.crm_square_complete_checkout(v_owner_id,v_checkout_id,'forged-terminal-payment',null,'2026-12-01T13:01:00Z');
    raise exception 'authenticated user invoked server-only Terminal settlement';
  exception when others then
    if sqlerrm not like '%square_checkout_service_role_required%' then raise; end if;
  end;

  delete from public.crm_square_checkouts where id=v_checkout_id and user_id=v_owner_id;
  -- Keep the synthetic owner and reservation: immutable payment audit rows
  -- intentionally prevent deleting a trip that has financial history.
end
$terminal$;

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

-- Cash App Pay invoice metadata is read-only to authenticated clients; only
-- the server service role can write/settle after verifying Square objects.
do $invoice$
declare
  v_owner_id uuid := '00000000-0000-4000-8000-000000000121';
  v_reservation_id uuid := '00000000-0000-4000-8000-000000000122';
  v_invoice_id uuid := '00000000-0000-4000-8000-000000000123';
  settled boolean;
  reservation_row public.crm_reservations%rowtype;
  invoice_row public.crm_square_invoices%rowtype;
begin
  if not (select relrowsecurity from pg_class where oid='public.crm_square_invoices'::regclass) then
    raise exception 'Square invoice RLS is disabled';
  end if;
  if has_table_privilege('authenticated','public.crm_square_invoices','insert')
     or has_table_privilege('authenticated','public.crm_square_invoices','update')
     or has_table_privilege('authenticated','public.crm_square_invoices','delete') then
    raise exception 'authenticated can mutate Square invoice state';
  end if;
  if not has_table_privilege('authenticated','public.crm_square_invoices','select') then
    raise exception 'authenticated cannot read owner-scoped Square invoices';
  end if;
  if not has_table_privilege('service_role','public.crm_square_invoices','insert')
     or not has_table_privilege('service_role','public.crm_square_invoices','update') then
    raise exception 'service role cannot persist Square invoice state';
  end if;
  if has_function_privilege('authenticated','public.crm_square_invoice_settle(uuid,uuid,text,timestamptz,text,text,bigint)','execute')
     or not has_function_privilege('service_role','public.crm_square_invoice_settle(uuid,uuid,text,timestamptz,text,text,bigint)','execute') then
    raise exception 'Square invoice settlement RPC grants are unsafe';
  end if;

  insert into auth.users(id) values(v_owner_id);
  insert into public.crm_reservations(id,user_id,paid,paid_at,payment_method,pay_via,pay_ref,fare,fare_all_in,tolls,tip_amount)
  values(v_reservation_id,v_owner_id,false,null,'','', '',100,false,0,5);
  insert into public.crm_square_invoices(
    id,user_id,reservation_id,environment,customer_idempotency_key,order_idempotency_key,
    invoice_idempotency_key,publish_idempotency_key,base_amount_cents,tip_cents,currency,status
  ) values (
    v_invoice_id,v_owner_id,v_reservation_id,'sandbox',gen_random_uuid()::text,gen_random_uuid()::text,
    gen_random_uuid()::text,gen_random_uuid()::text,10000,500,'USD','PUBLISHED'
  );

  perform set_config('request.jwt.claim.role','service_role',true);
  begin
    perform public.crm_square_invoice_settle(v_owner_id,v_invoice_id,'synthetic-square-payment','2026-12-01T12:00:00Z','Cash App','Square Cash App Pay',null);
    raise exception 'null Square invoice settlement amount was accepted';
  exception when others then
    if sqlerrm not like '%square_invoice_amount_required%' then raise; end if;
  end;
  begin
    perform public.crm_square_invoice_settle(v_owner_id,v_invoice_id,'synthetic-square-payment','2026-12-01T12:00:00Z',null,'Square Cash App Pay',10500);
    raise exception 'null Square invoice payment method was accepted';
  exception when others then
    if sqlerrm not like '%square_invoice_payment_method_invalid%' then raise; end if;
  end;

  settled := public.crm_square_invoice_settle(v_owner_id,v_invoice_id,'synthetic-square-payment','2026-12-01T12:00:00Z','Cash App','Square Cash App Pay',10500);
  if not settled then raise exception 'Square invoice settlement did not return true'; end if;
  select * into invoice_row from public.crm_square_invoices where id=v_invoice_id and user_id=v_owner_id;
  select * into reservation_row from public.crm_reservations where id=v_reservation_id and user_id=v_owner_id;
  if invoice_row.status<>'PAID' or invoice_row.payment_id<>'synthetic-square-payment' then
    raise exception 'Square invoice payment state was not persisted';
  end if;
  if not coalesce(reservation_row.paid,false) or reservation_row.payment_method<>'Cash App'
     or reservation_row.pay_via<>'Square Cash App Pay' or reservation_row.pay_ref<>'synthetic-square-payment' then
    raise exception 'reservation was not settled from verified invoice payment';
  end if;
  settled := public.crm_square_invoice_settle(v_owner_id,v_invoice_id,'synthetic-square-payment','2026-12-01T12:00:00Z','Cash App','Square Cash App Pay',10500);
  if not settled then raise exception 'Square invoice settlement retry was not idempotent'; end if;

  perform set_config('request.jwt.claim.role','authenticated',true);
  -- A client can set arbitrary custom GUCs. That must not authorize a paid-trip edit.
  perform set_config('app.crm_allow_paid_financial_update','yes',true);
  begin
    update public.crm_reservations set payment_method='Zelle', fare=1
      where id=v_reservation_id and user_id=v_owner_id;
    raise exception 'authenticated user bypassed the paid reservation financial lock';
  exception when insufficient_privilege then
    if sqlerrm not like '%crm_paid_reservation_financials_locked%' then raise; end if;
  end;
  begin
    perform public.crm_square_invoice_settle(v_owner_id,v_invoice_id,'forged-payment','2026-12-01T12:00:00Z','Square','Square Invoice Card',10500);
    raise exception 'authenticated user invoked server-only Square invoice settlement';
  exception when others then
    if sqlerrm not like '%square_invoice_service_role_required%' then raise; end if;
  end;

  delete from public.crm_square_invoices where id=v_invoice_id and user_id=v_owner_id;
  -- The immutable payment event intentionally retains the synthetic trip owner/history.
end
$invoice$;

-- Terminal order linkage migration must exist before itemized card checkout is enabled.
do $terminal_order_receipt$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crm_square_checkouts' and column_name='square_order_id'
  ) then
    raise exception 'Square Terminal square_order_id column missing';
  end if;
  if not exists (
    select 1 from pg_indexes
    where schemaname='public' and tablename='crm_square_checkouts'
      and indexname='crm_square_checkouts_square_order_id_uidx'
  ) then
    raise exception 'Square Terminal order ID unique index missing';
  end if;
end
$terminal_order_receipt$;


-- Square EXTERNAL transfer settlement: provider verification, idempotency,
-- actual-method preservation, service-role boundary and tender-race audit.
do $external$
declare
  v_owner_id uuid := '00000000-0000-4000-8000-000000000231';
  v_reservation_id uuid := '00000000-0000-4000-8000-000000000232';
  v_conflict_reservation_id uuid := '00000000-0000-4000-8000-000000000233';
  v_transfer_reservation_id uuid := '00000000-0000-4000-8000-000000000234';
  v_event_id uuid;
  v_retry_id uuid;
  r public.crm_reservations%rowtype;
begin
  insert into auth.users(id) values(v_owner_id);
  perform set_config('request.jwt.claim.sub',v_owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',v_owner_id::text,'aal','aal2')::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_reservations(id,user_id,paid,fare,fare_all_in,tolls,tip_amount,status)
    values(v_reservation_id,v_owner_id,false,55,false,0,5,'Completed');

  perform set_config('request.jwt.claim.role','service_role',true);
  v_event_id := public.crm_square_external_settle(
    v_owner_id,v_reservation_id,'synthetic-square-zelle-payment','synthetic-square-zelle-order',
    'Zelle','BANK_TRANSFER','Zelle',5500,500,'2026-12-01T14:00:00Z'
  );
  select * into r from public.crm_reservations where id=v_reservation_id and user_id=v_owner_id;
  if not r.paid or r.payment_method<>'Zelle' or r.pay_via<>'Square External'
     or r.pay_ref<>'synthetic-square-zelle-payment' then
    raise exception 'Square EXTERNAL Zelle did not settle the trip with its actual method';
  end if;
  if not exists(select 1 from public.crm_payment_events
    where id=v_event_id and user_id=v_owner_id and reservation_id=v_reservation_id
      and provider='square_external' and provider_reference='synthetic-square-zelle-payment'
      and amount_cents=6000 and verification_status='manual_verified'
      and verification_source='operator_attestation'
      and new_snapshot->>'source_type'='EXTERNAL'
      and new_snapshot->>'external_type'='BANK_TRANSFER'
      and new_snapshot->>'external_source'='Zelle'
      and new_snapshot->>'payment_method'='Zelle') then
    raise exception 'Square EXTERNAL Zelle provider evidence was not fully audited';
  end if;
  v_retry_id := public.crm_square_external_settle(
    v_owner_id,v_reservation_id,'synthetic-square-zelle-payment','synthetic-square-zelle-order',
    'Zelle','BANK_TRANSFER','Zelle',5500,500,'2026-12-01T14:00:00Z'
  );
  if v_retry_id<>v_event_id or (select count(*) from public.crm_payment_events
    where user_id=v_owner_id and provider_reference='synthetic-square-zelle-payment')<>1 then
    raise exception 'Square EXTERNAL retry was not idempotent';
  end if;

  insert into public.crm_reservations(id,user_id,paid,fare,fare_all_in,tolls,tip_amount,status)
    values(v_transfer_reservation_id,v_owner_id,false,42,false,0,0,'Completed');
  v_event_id := public.crm_square_external_settle(
    v_owner_id,v_transfer_reservation_id,'synthetic-square-bank-transfer-payment','synthetic-square-bank-transfer-order',
    'Bank Transfer','BANK_TRANSFER','Bank Transfer',4200,0,'2026-12-01T14:02:00Z'
  );
  select * into r from public.crm_reservations where id=v_transfer_reservation_id and user_id=v_owner_id;
  if not r.paid or r.payment_method<>'Bank Transfer' or r.pay_via<>'Square External' then
    raise exception 'Square EXTERNAL bank transfer did not settle with its actual method';
  end if;

  begin
    perform public.crm_square_external_settle(
      v_owner_id,v_reservation_id,'synthetic-square-zelle-payment','synthetic-square-zelle-order',
      'Zelle','SOCIAL','Venmo',5500,500,'2026-12-01T14:00:00Z'
    );
    raise exception 'Square EXTERNAL accepted an incorrect method/source mapping';
  exception when others then
    if sqlerrm not like '%square_external_method_mapping_invalid%' then raise; end if;
  end;

  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_reservations(id,user_id,paid,fare,fare_all_in,tolls,tip_amount,status)
    values(v_conflict_reservation_id,v_owner_id,false,80,false,0,0,'Completed');
  perform set_config('request.jwt.claim.role','service_role',true);
  perform public.crm_record_manual_payment(
    v_owner_id,array[v_conflict_reservation_id]::uuid[],array[8000]::bigint[],
    'Zelle','Zelle (manual confirmation)',null,null,'Synthetic first tender confirmed by operator',
    'square-external-conflict-test'
  );
  v_event_id := public.crm_square_external_settle(
    v_owner_id,v_conflict_reservation_id,'synthetic-square-venmo-after-zelle','synthetic-square-venmo-order',
    'Venmo','SOCIAL','Venmo',8000,0,'2026-12-01T14:05:00Z'
  );
  select * into r from public.crm_reservations where id=v_conflict_reservation_id and user_id=v_owner_id;
  if not r.paid or r.payment_method<>'Zelle' or r.pay_via<>'Zelle (manual confirmation)' then
    raise exception 'Competing Square EXTERNAL capture overwrote the original tender';
  end if;
  if not exists(select 1 from public.crm_payment_events
    where id=v_event_id and provider='square_external'
      and provider_reference='synthetic-square-venmo-after-zelle'
      and new_snapshot->>'reservation_payment_conflict'='true'
      and new_snapshot->>'requires_operator_review'='true') then
    raise exception 'Competing Square EXTERNAL capture was not preserved as an audit conflict';
  end if;

  if not has_function_privilege('service_role','public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamp with time zone)','execute')
     or has_function_privilege('authenticated','public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamp with time zone)','execute')
     or has_function_privilege('anon','public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamp with time zone)','execute') then
    raise exception 'Square EXTERNAL settlement RPC privilege boundary is incorrect';
  end if;
end
$external$;
