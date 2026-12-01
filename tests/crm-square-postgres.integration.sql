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

  perform set_config('request.jwt.claim.role','authenticated',true);
  begin
    perform public.crm_square_complete_checkout(v_owner_id,v_checkout_id,'forged-terminal-payment',null,'2026-12-01T13:01:00Z');
    raise exception 'authenticated user invoked server-only Terminal settlement';
  exception when others then
    if sqlerrm not like '%square_checkout_service_role_required%' then raise; end if;
  end;

  delete from public.crm_square_checkouts where id=v_checkout_id and user_id=v_owner_id;
  delete from public.crm_reservations where id=v_reservation_id and user_id=v_owner_id;
  delete from auth.users where id=v_owner_id;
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
  delete from public.crm_reservations where id=v_reservation_id and user_id=v_owner_id;
  delete from auth.users where id=v_owner_id;
end
$invoice$;

-- Square Terminal service-role settlement produces a provider-verified ledger event.
do $terminal$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000210';
  reservation_id uuid := '00000000-0000-4000-8000-000000000211';
  checkout_id uuid := '00000000-0000-4000-8000-000000000212';
  saved_event public.crm_payment_events%rowtype;
  settled boolean;
begin
  insert into auth.users(id) values(owner_id);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id::text,'aal','aal2')::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_reservations(id,user_id,paid,fare,fare_all_in,tolls,tip_amount)
  values(reservation_id,owner_id,false,100,false,0,5);
  insert into public.crm_square_checkouts(
    id,user_id,environment,location_id,reservation_ids,amount_cents,tip_cents,currency,idempotency_key,status
  ) values(
    checkout_id,owner_id,'sandbox','location-test',array[reservation_id],10000,500,'USD','terminal-idempotency-test','PENDING'
  );

  perform set_config('request.jwt.claim.role','service_role',true);
  settled := public.crm_square_complete_checkout(owner_id,checkout_id,'payment-terminal-test',null,now());
  if settled is not true then raise exception 'Terminal settlement RPC did not return true'; end if;
  if not exists(select 1 from public.crm_reservations where id=reservation_id and paid=true and payment_method='Square' and pay_ref='payment-terminal-test') then
    raise exception 'Terminal settlement did not mark reservation paid';
  end if;
  select * into saved_event from public.crm_payment_events e
   where e.user_id=owner_id and e.reservation_id=reservation_id and e.source='square_api'
   order by e.created_at desc limit 1;
  if saved_event.id is null or saved_event.verification_status<>'provider_verified'
     or saved_event.verification_source<>'square_api'
     or saved_event.amount_cents<>10500
     or saved_event.provider<>'square' or saved_event.actor_id<>owner_id then
    raise exception 'Terminal settlement audit event missing provider verification/owner attribution';
  end if;
  settled := public.crm_square_complete_checkout(owner_id,checkout_id,'payment-terminal-test',null,now());
  if settled is not true then raise exception 'Terminal settlement retry was not idempotent'; end if;
  delete from public.crm_square_checkouts where id=checkout_id;
  delete from public.crm_reservations where id=reservation_id;
  delete from auth.users where id=owner_id;
end;
$terminal$;

-- Append-only payment audit, method corrections, MFA and tenant isolation.
do $test$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000198';
  other_owner uuid := '00000000-0000-4000-8000-000000000199';
  reservation_id uuid := '00000000-0000-4000-8000-000000000200';
  unpaid_reservation_id uuid := '00000000-0000-4000-8000-000000000201';
  first_event public.crm_payment_events%rowtype;
  last_event public.crm_payment_events%rowtype;
  event_count bigint;
  result jsonb;
begin
  if not (select relrowsecurity from pg_class where oid='public.crm_payment_events'::regclass) then
    raise exception 'payment event RLS disabled';
  end if;
  if has_table_privilege('authenticated','public.crm_payment_events','insert')
     or has_table_privilege('authenticated','public.crm_payment_events','update')
     or has_table_privilege('authenticated','public.crm_payment_events','delete')
     or has_table_privilege('service_role','public.crm_payment_events','insert')
     or has_table_privilege('service_role','public.crm_payment_events','update')
     or has_table_privilege('service_role','public.crm_payment_events','delete') then
    raise exception 'client or service role can mutate payment audit ledger directly';
  end if;
  if not has_table_privilege('authenticated','public.crm_payment_events','select') then
    raise exception 'authenticated cannot read payment audit';
  end if;
  if not exists(select 1 from pg_trigger where tgname='crm_payment_events_capture') then
    raise exception 'payment audit capture trigger missing';
  end if;
  if not exists(select 1 from pg_trigger where tgname='crm_payment_events_append_only') then
    raise exception 'payment audit immutable trigger missing';
  end if;
  if has_function_privilege('authenticated','public.crm_correct_payment_method(uuid,uuid,text,text,text)','execute')
     or has_function_privilege('anon','public.crm_correct_payment_method(uuid,uuid,text,text,text)','execute')
     or not has_function_privilege('service_role','public.crm_correct_payment_method(uuid,uuid,text,text,text)','execute') then
    raise exception 'payment correction RPC grants incorrect';
  end if;

  insert into auth.users(id) values(owner_id),(other_owner);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id::text,'aal','aal2')::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_reservations(id,user_id,paid,paid_at,payment_method,pay_via,pay_ref,fare,fare_all_in,tolls,toll_hits,wait_minutes,tip_amount,cash_tendered,cash_change)
  values(reservation_id,owner_id,true,now(),'Efectivo','Cash','cash-original',98,false,10,'[{"amount":10}]'::jsonb,5,5,110,12);
  insert into public.crm_reservations(id,user_id,paid,payment_method,fare,fare_all_in,tolls,tip_amount)
  values(unpaid_reservation_id,owner_id,false,'',40,false,0,0);

  select * into first_event from public.crm_payment_events e
   where e.user_id=owner_id and e.reservation_id=reservation_id and e.event_type='payment_recorded'
   order by e.created_at asc limit 1;
  if first_event.id is null or first_event.verification_status<>'manual_verified'
     or first_event.verification_source<>'operator_attestation' then
    raise exception 'initial manual payment was not audited as operator attestation';
  end if;

  begin
    update public.crm_reservations set payment_method='Square',pay_via='Square Terminal'
     where id=reservation_id and user_id=owner_id;
    raise exception 'direct authenticated payment-method update bypassed the financial lock';
  exception when others then
    if sqlerrm not like '%crm_paid_reservation_financials_locked%' then raise; end if;
  end;

  perform set_config('request.jwt.claim.role','service_role',true);
  result := public.crm_correct_payment_method(owner_id,reservation_id,'Zelle','Zelle','Correcting mistaken Cash selection');
  if result->>'payment_method'<>'Zelle' then raise exception 'payment correction RPC did not update method'; end if;
  select * into last_event from public.crm_payment_events e
   where e.user_id=owner_id and e.reservation_id=reservation_id and e.source='owner_payment_method_correction'
   order by e.created_at desc limit 1;
  if last_event.id is null or last_event.reason<>'Correcting mistaken Cash selection'
     or last_event.old_values->>'payment_method'<>'Efectivo'
     or last_event.new_values->>'payment_method'<>'Zelle'
     or last_event.actor_id<>owner_id
     or last_event.verification_status<>'not_applicable'
     or last_event.verified_by is not null
     or last_event.old_values->>'cash_tendered'<>'110'
     or last_event.new_values->>'cash_change'<>'12'
     or jsonb_array_length(last_event.new_values->'toll_hits')<>1
     or last_event.new_values->>'wait_minutes'<>'5'
     or last_event.old_values->>'paid_at' is distinct from last_event.new_values->>'paid_at'
     or last_event.old_values->>'fare' is distinct from last_event.new_values->>'fare'
     or last_event.old_values->>'tip_amount' is distinct from last_event.new_values->>'tip_amount'
     or last_event.old_values->>'tolls' is distinct from last_event.new_values->>'tolls' then
    raise exception 'payment correction audit metadata incomplete or financial snapshot changed';
  end if;

  begin
    perform public.crm_correct_payment_method(owner_id,unpaid_reservation_id,'Venmo','Venmo','Unpaid trip must not be corrected');
    raise exception 'unpaid reservation accepted payment correction';
  exception when others then
    if sqlerrm not like '%crm_reservation_not_paid%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.role','authenticated',true);
  update public.crm_reservations set paid=true,paid_at=now(),payment_method='Efectivo'
   where id=unpaid_reservation_id and user_id=owner_id;
  if not exists(select 1 from public.crm_payment_events e
    where e.user_id=owner_id and e.reservation_id=unpaid_reservation_id
      and e.event_type='payment_recorded' and e.verification_status='manual_verified') then
    raise exception 'paid transition was not recorded as a manual payment';
  end if;

  perform set_config('request.jwt.claim.sub',other_owner::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',other_owner::text,'aal','aal2')::text,true);
  perform set_config('request.jwt.claim.role','service_role',true);
  begin
    perform public.crm_correct_payment_method(other_owner,reservation_id,'Venmo','Venmo','Cross-owner test');
    raise exception 'cross-owner payment correction was accepted';
  exception when others then
    if sqlerrm not like '%crm_reservation_not_found%' then raise; end if;
  end;

  begin
    update public.crm_payment_events set reason='tampered' where id=first_event.id;
    raise exception 'payment event UPDATE was accepted';
  exception when others then
    if sqlerrm not like '%crm_payment_events_append_only%' then raise; end if;
  end;
  begin
    delete from public.crm_payment_events where id=first_event.id;
    raise exception 'payment event DELETE was accepted';
  exception when others then
    if sqlerrm not like '%crm_payment_events_append_only%' then raise; end if;
  end;

  select count(*) into event_count from public.crm_payment_events e
   where e.user_id=owner_id and e.reservation_id=reservation_id;
  if event_count<2 then raise exception 'payment audit event count too small'; end if;
  delete from public.crm_reservations where id in(reservation_id,unpaid_reservation_id);
  if exists(select 1 from public.crm_payment_events where id=first_event.id and reservation_id is not null) then
    raise exception 'payment audit should survive reservation deletion with a null link';
  end if;
  delete from auth.users where id in(owner_id,other_owner);
end;
$test$;
