-- Payment audit ledger: owner isolation, append-only behavior, manual attestations,
-- paid-method corrections, and provider-verified Square settlement.
do $$
declare
  v_owner uuid := '00000000-0000-4000-8000-000000000201';
  v_other uuid := '00000000-0000-4000-8000-000000000202';
  v_manual_res uuid := '00000000-0000-4000-8000-000000000203';
  v_invoice_res uuid := '00000000-0000-4000-8000-000000000204';
  v_invoice_id uuid := '00000000-0000-4000-8000-000000000205';
  v_terminal_res uuid := '00000000-0000-4000-8000-000000000206';
  v_checkout_id uuid := '00000000-0000-4000-8000-000000000207';
  v_venmo_res uuid := '00000000-0000-4000-8000-000000000208';
  v_venmo_stale_res uuid := '00000000-0000-4000-8000-000000000209';
  v_venmo_conflict_res uuid := '00000000-0000-4000-8000-000000000210';
  v_refund_first_res uuid := '00000000-0000-4000-8000-000000000211';
  v_refund_first_invoice uuid := '00000000-0000-4000-8000-000000000212';
  v_square_conflict_res uuid := '00000000-0000-4000-8000-000000000213';
  v_square_conflict_invoice uuid := '00000000-0000-4000-8000-000000000214';
  v_terminal_conflict_res uuid := '00000000-0000-4000-8000-000000000215';
  v_terminal_conflict_checkout uuid := '00000000-0000-4000-8000-000000000216';
  v_cash_res uuid := '00000000-0000-4000-8000-000000000217';
  v_zelle_external_res uuid := '00000000-0000-4000-8000-000000000218';
  v_venmo_external_res uuid := '00000000-0000-4000-8000-000000000219';
  v_bank_external_res uuid := '00000000-0000-4000-8000-000000000220';
  v_cashapp_external_res uuid := '00000000-0000-4000-8000-000000000221';
  v_event_ids uuid[];
  v_event_id uuid;
  v_count integer;
  v_row public.crm_reservations%rowtype;
begin
  if not exists(select 1 from pg_class where oid='public.crm_payment_events'::regclass and relrowsecurity) then
    raise exception 'payment event RLS is disabled';
  end if;
  if has_table_privilege('anon','public.crm_payment_events','select')
     or has_table_privilege('authenticated','public.crm_payment_events','insert')
     or has_table_privilege('authenticated','public.crm_payment_events','update')
     or has_table_privilege('authenticated','public.crm_payment_events','delete') then
    raise exception 'payment event table grants are too broad';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_payment_events'
     and policyname='crm_payment_events_select_own' and qual like '%auth.uid%') then
    raise exception 'owner select policy missing';
  end if;
  if not has_function_privilege('service_role','public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text)','execute')
     or has_function_privilege('authenticated','public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text)','execute') then
    raise exception 'manual payment RPC grants are unsafe';
  end if;
  if not has_function_privilege('service_role','public.crm_correct_payment_method(uuid,uuid,text,text,text,text)','execute')
     or has_function_privilege('authenticated','public.crm_correct_payment_method(uuid,uuid,text,text,text,text)','execute') then
    raise exception 'payment correction RPC grants are unsafe';
  end if;
  if not has_function_privilege('service_role','public.crm_paypal_venmo_settle(uuid,uuid,text,text,bigint,timestamptz)','execute')
     or has_function_privilege('authenticated','public.crm_paypal_venmo_settle(uuid,uuid,text,text,bigint,timestamptz)','execute') then
    raise exception 'PayPal Venmo settlement RPC grants are unsafe';
  end if;
  if not exists(select 1 from pg_trigger where tgname='crm_payment_events_append_only') then
    raise exception 'append-only trigger missing';
  end if;

  insert into auth.users(id) values(v_owner),(v_other);
  insert into public.crm_reservations(id,user_id,paid,fare,fare_all_in,tolls,tip_amount,status)
    values(v_manual_res,v_owner,false,125,false,0,0,'Completed'),
          (v_invoice_res,v_owner,false,80,false,0,0,'Completed'),
          (v_terminal_res,v_owner,false,60,false,0,0,'Completed'),
          (v_venmo_res,v_owner,false,55,false,0,0,'Completed'),
          (v_venmo_stale_res,v_owner,false,55,false,0,0,'Completed'),
          (v_venmo_conflict_res,v_owner,false,55,false,0,0,'Completed'),
          (v_refund_first_res,v_owner,false,70,false,0,0,'Completed'),
          (v_square_conflict_res,v_owner,false,90,false,0,0,'Completed'),
          (v_terminal_conflict_res,v_owner,false,90,false,0,0,'Completed'),
          (v_cash_res,v_owner,false,55,false,0,0,'Completed'),
          (v_zelle_external_res,v_owner,false,55,false,0,0,'Completed'),
          (v_venmo_external_res,v_owner,false,55,false,0,0,'Completed'),
          (v_bank_external_res,v_owner,false,55,false,0,0,'Completed'),
          (v_cashapp_external_res,v_owner,false,55,false,0,0,'Completed');

  perform set_config('request.jwt.claim.role','service_role',true);
  v_event_ids := public.crm_record_manual_payment(
    v_owner,array[v_manual_res]::uuid[],array[12500]::bigint[],
    'Venmo','Venmo (manual confirmation)',null,null,
    'Owner checked the Venmo business account and confirmed funds received.',
    'payment-events-manual-test-0001'
  );
  if cardinality(v_event_ids)<>1 then raise exception 'manual payment did not return one audit event'; end if;
  select * into v_row from public.crm_reservations where id=v_manual_res and user_id=v_owner;
  if not v_row.paid or v_row.payment_method<>'Venmo' or v_row.pay_via<>'Venmo (manual confirmation)' then
    raise exception 'manual payment did not update the reservation';
  end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_manual_res and event_type='payment_verified'
     and verification_status='manual_verified' and verification_source='operator_attestation';
  if v_count<>1 then raise exception 'manual verification event missing'; end if;

  if public.crm_record_manual_payment(
    v_owner,array[v_manual_res]::uuid[],array[12500]::bigint[],
    'Venmo','Venmo (manual confirmation)',null,null,
    'Owner checked the Venmo business account and confirmed funds received.',
    'payment-events-manual-test-0001'
  ) <> v_event_ids then raise exception 'manual payment retry was not idempotent'; end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and idempotency_key='payment-events-manual-test-0001:'||v_manual_res::text;
  if v_count<>1 then raise exception 'manual payment retry duplicated audit event'; end if;

  -- A stale client must not overwrite a correction made since it loaded the trip.
  begin
    perform public.crm_correct_payment_method(
      v_owner,v_manual_res,'Cash','Zelle',
      'Stale correction must be rejected by expected-old-value guard.',
      'payment-events-stale-correction-test-0001'
    );
    raise exception 'stale payment-method correction was accepted';
  exception when others then
    if sqlerrm not like '%crm_payment_correction_stale_method%' then raise; end if;
  end;

  v_event_id := public.crm_correct_payment_method(
    v_owner,v_manual_res,'Venmo','Cash App',
    'The original payment method was entered incorrectly; account evidence confirms Cash App.',
    'payment-events-correction-test-0001'
  );
  select * into v_row from public.crm_reservations where id=v_manual_res and user_id=v_owner;
  if v_row.payment_method<>'Cash App' or v_row.pay_ref is not null or not v_row.paid then
    raise exception 'payment correction changed more than the recorded tender method';
  end if;
  select count(*) into v_count from public.crm_payment_events
   where id=v_event_id and event_type='method_corrected'
     and old_snapshot->>'payment_method'='Venmo' and new_snapshot->>'payment_method'='Cash App'
     and verification_source='operator_attestation';
  if v_count<>1 then raise exception 'immutable method correction event missing'; end if;

  begin
    update public.crm_payment_events set reason='tampered' where id=v_event_id;
    raise exception 'append-only payment event update unexpectedly succeeded';
  exception when others then
    if sqlerrm not like '%crm_payment_events_append_only%' then raise; end if;
  end;
  begin
    delete from public.crm_payment_events where id=v_event_id;
    raise exception 'append-only payment event delete unexpectedly succeeded';
  exception when others then
    if sqlerrm not like '%crm_payment_events_append_only%' then raise; end if;
  end;

  -- Provider settlement must append a provider-verified event in the same transaction.
  insert into public.crm_square_invoices(
    id,user_id,reservation_id,environment,customer_idempotency_key,order_idempotency_key,
    invoice_idempotency_key,publish_idempotency_key,base_amount_cents,tip_cents,currency,status,
    invoice_id,invoice_version,order_id
  ) values (
    v_invoice_id,v_owner,v_invoice_res,'sandbox',
    'payment-event-customer-key','payment-event-order-key','payment-event-invoice-key','payment-event-publish-key',
    8000,0,'USD','CREATING','synthetic-square-invoice',1,'synthetic-square-order'
  );
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res and event_type='receivable_created'
     and provider='square_invoice' and verification_status='not_applicable';
  if v_count<>1 then raise exception 'Square invoice receivable creation event missing'; end if;
  update public.crm_square_invoices set status='PUBLISHED' where id=v_invoice_id and user_id=v_owner;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res and event_type='payment_initiated'
     and provider='square_invoice' and verification_status='initiated';
  if v_count<>1 then raise exception 'Square invoice publication event missing'; end if;

  if not public.crm_square_invoice_settle(
    v_owner,v_invoice_id,'synthetic-square-payment','2026-12-01T14:00:00Z',
    'Cash App','Square Cash App Pay',8000
  ) then raise exception 'Square invoice settlement returned false'; end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res
     and provider='square_cash_app_pay' and verification_status='provider_verified'
     and verification_source='square_api' and provider_reference='synthetic-square-payment';
  if v_count<>1 then raise exception 'Square Cash App Pay provider event missing'; end if;
  if not exists(
    select 1 from public.crm_payment_events
     where user_id=v_owner and reservation_id=v_invoice_res
       and provider_reference='synthetic-square-payment'
       and new_snapshot->>'crm_invoice_record_id'=v_invoice_id::text
       and new_snapshot->>'square_invoice_id'='synthetic-square-invoice'
  ) then raise exception 'Square invoice reconciliation reference missing from immutable event'; end if;
  if not public.crm_square_invoice_settle(
    v_owner,v_invoice_id,'synthetic-square-payment','2026-12-01T14:00:00Z',
    'Cash App','Square Cash App Pay',8000
  ) then raise exception 'Square invoice settlement retry was not idempotent'; end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res and provider_reference='synthetic-square-payment';
  if v_count<>1 then raise exception 'Square invoice retry duplicated payment event'; end if;
  -- A provider-confirmed Square invoice capture racing with a manual tender
  -- must preserve the original tender and retain the second captured payment.
  insert into public.crm_square_invoices(
    id,user_id,reservation_id,environment,customer_idempotency_key,order_idempotency_key,
    invoice_idempotency_key,publish_idempotency_key,base_amount_cents,tip_cents,currency,status,
    invoice_id,invoice_version,order_id
  ) values (
    v_square_conflict_invoice,v_owner,v_square_conflict_res,'sandbox',
    'square-conflict-customer-key','square-conflict-order-key',
    'square-conflict-invoice-key','square-conflict-publish-key',
    9000,0,'USD','PUBLISHED','synthetic-square-conflict-invoice',1,'synthetic-square-conflict-order'
  );
  perform public.crm_record_manual_payment(
    v_owner,array[v_square_conflict_res]::uuid[],array[9000]::bigint[],
    'Cash','Cash',null,null,
    'Synthetic manual cash tender completed before Square invoice reconciliation.',
    'square-invoice-race-manual-tender-0001'
  );
  if not public.crm_square_invoice_settle(
    v_owner,v_square_conflict_invoice,'synthetic-square-conflict-payment','2026-12-01T14:06:00Z',
    'Square','Square Invoice Card',9000
  ) then raise exception 'Square invoice conflict capture was not retained'; end if;
  select * into v_row from public.crm_reservations where id=v_square_conflict_res and user_id=v_owner;
  if not v_row.paid or v_row.payment_method<>'Cash' or v_row.pay_ref<>'synthetic-original-cash' then
    raise exception 'Square invoice conflict overwrote the original tender';
  end if;
  if not exists(
    select 1 from public.crm_square_invoices where id=v_square_conflict_invoice
      and status='PAID' and payment_id='synthetic-square-conflict-payment'
  ) then raise exception 'Square invoice conflict provider payment was not retained'; end if;
  if not exists(
    select 1 from public.crm_payment_events where user_id=v_owner
      and reservation_id=v_square_conflict_res
      and provider='square_invoice_card' and provider_reference='synthetic-square-conflict-payment'
      and verification_status='provider_verified'
      and new_snapshot->>'reservation_payment_conflict'='true'
      and new_snapshot->>'requires_operator_review'='true'
  ) then raise exception 'Square invoice conflicting provider capture was not audited'; end if;

  if not public.crm_square_invoice_settle(
    v_owner,v_square_conflict_invoice,'synthetic-square-conflict-payment','2026-12-01T14:06:00Z',
    'Square','Square Invoice Card',9000
  ) then raise exception 'Square invoice conflict retry was not idempotent'; end if;
  select count(*) into v_count from public.crm_payment_events
    where user_id=v_owner and reservation_id=v_square_conflict_res
      and provider_reference='synthetic-square-conflict-payment';
  if v_count<>1 then raise exception 'Square invoice conflict retry duplicated audit evidence'; end if;

  -- A local invoice status change alone must never create a refund event.
  update public.crm_square_invoices set status='PARTIALLY_REFUNDED'
   where id=v_invoice_id and user_id=v_owner;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res and event_type='payment_refunded';
  if v_count<>0 then raise exception 'unverified partial invoice status created a refund event'; end if;
  update public.crm_square_invoices set status='REFUNDED'
   where id=v_invoice_id and user_id=v_owner;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res and event_type='payment_refunded';
  if v_count<>0 then raise exception 'unverified full invoice status created a refund event'; end if;

  -- The reconciliation route inserts one immutable event per Square Refund
  -- only after verifying COMPLETED status, payment ID, location, USD and amount.
  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values
  (
    v_owner,v_invoice_res,'Cash App','square_invoice',2500,'USD','payment_refunded',
    'refunded','square_api','synthetic-square-refund-1',v_owner,now(),
    'square-refund:synthetic-square-payment:synthetic-square-refund-1',
    jsonb_build_object('payment_id','synthetic-square-payment','original_amount_cents',8000),
    jsonb_build_object('payment_id','synthetic-square-payment','refund_id','synthetic-square-refund-1','refund_status','COMPLETED','amount_cents',2500,'currency','USD'),
    'Synthetic provider-verified partial refund'
  ),
  (
    v_owner,v_invoice_res,'Cash App','square_invoice',5500,'USD','payment_refunded',
    'refunded','square_api','synthetic-square-refund-2',v_owner,now(),
    'square-refund:synthetic-square-payment:synthetic-square-refund-2',
    jsonb_build_object('payment_id','synthetic-square-payment','original_amount_cents',8000),
    jsonb_build_object('payment_id','synthetic-square-payment','refund_id','synthetic-square-refund-2','refund_status','COMPLETED','amount_cents',5500,'currency','USD'),
    'Synthetic provider-verified final refund'
  );
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res and event_type='payment_refunded'
     and verification_status='refunded' and verification_source='square_api'
     and provider='square_invoice';
  if v_count<>2 then raise exception 'provider-verified Square refund events missing'; end if;
  select coalesce(sum(amount_cents),0) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_invoice_res and event_type='payment_refunded'
     and verification_source='square_api';
  if v_count<>8000 then raise exception 'provider refund event amounts do not reconcile to original payment'; end if;

  -- If Square reports a refund before Copiloto's first payment reconciliation,
  -- settlement must still record the original payment and preserve refund state.
  insert into public.crm_square_invoices(
    id,user_id,reservation_id,environment,customer_idempotency_key,order_idempotency_key,
    invoice_idempotency_key,publish_idempotency_key,base_amount_cents,tip_cents,currency,status,
    invoice_id,invoice_version,order_id
  ) values (
    v_refund_first_invoice,v_owner,v_refund_first_res,'sandbox',
    'refund-first-customer-key','refund-first-order-key','refund-first-invoice-key','refund-first-publish-key',
    7000,0,'USD','PUBLISHED','synthetic-square-refund-first-invoice',1,'synthetic-square-refund-first-order'
  );
  update public.crm_square_invoices set status='PARTIALLY_REFUNDED'
   where id=v_refund_first_invoice and user_id=v_owner;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_refund_first_res and event_type='payment_refunded';
  if v_count<>0 then raise exception 'refund-before-settlement status created unverified refund event'; end if;
  if not public.crm_square_invoice_settle(
    v_owner,v_refund_first_invoice,'synthetic-square-refund-first-payment','2026-12-01T14:30:00Z',
    'Square','Square Invoice Card',7000
  ) then raise exception 'Square first reconciliation after partial refund returned false'; end if;
  select * into v_row from public.crm_reservations where id=v_refund_first_res and user_id=v_owner;
  if not v_row.paid or v_row.pay_ref<>'synthetic-square-refund-first-payment' then
    raise exception 'Square partial-refunded invoice did not preserve the original paid trip';
  end if;
  if not exists(
    select 1 from public.crm_square_invoices
     where id=v_refund_first_invoice and user_id=v_owner
       and status='PARTIALLY_REFUNDED'
       and payment_id='synthetic-square-refund-first-payment'
  ) then raise exception 'Square first settlement overwrote the provider partial-refund state'; end if;

  -- Terminal lifecycle records initiation and failure, but only the server
  -- settlement RPC may create the provider-verified payment event.
  -- The owner guard requires the authenticated owner's JWT subject even in
  -- this disposable service-role fixture.
  perform set_config('request.jwt.claim.sub',v_owner::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_square_checkouts(
    id,user_id,reservation_ids,amount_cents,tip_cents,currency,idempotency_key,environment,status
  ) values(
    v_checkout_id,v_owner,array[v_terminal_res]::uuid[],6000,0,'USD',
    'payment-event-terminal-test-0001','sandbox','CREATING'
  );
  perform set_config('request.jwt.claim.role','service_role',true);
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_terminal_res and provider='square_terminal'
     and event_type='payment_initiated' and verification_status='initiated';
  if v_count<>1 then raise exception 'Square Terminal initiation event missing'; end if;
  update public.crm_square_checkouts set status='FAILED',error_code='synthetic_decline'
   where id=v_checkout_id and user_id=v_owner;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_terminal_res and provider='square_terminal'
     and event_type='payment_failed' and verification_status='failed';
  if v_count<>1 then raise exception 'Square Terminal failure event missing'; end if;

  -- A verified Terminal capture racing with a different tender must retain
  -- provider evidence without replacing the original trip payment.
  perform set_config('request.jwt.claim.role','authenticated',true);
  insert into public.crm_square_checkouts(
    id,user_id,reservation_ids,amount_cents,tip_cents,currency,idempotency_key,environment,status
  ) values(
    v_terminal_conflict_checkout,v_owner,array[v_terminal_conflict_res]::uuid[],9000,0,'USD',
    'payment-event-terminal-conflict-0001','sandbox','CREATING'
  );
  perform set_config('request.jwt.claim.role','service_role',true);
  -- Inject this race state in disposable PostgreSQL only. Production guard
  -- normally prevents another tender while a Terminal checkout is active.
  alter table public.crm_reservations disable trigger crm_square_reservations_payment_guard;
  update public.crm_reservations
     set paid=true,paid_at='2026-12-01T14:40:00Z',payment_method='Cash',
         pay_via='Cash',pay_ref='synthetic-terminal-original-cash',status='Completed'
   where id=v_terminal_conflict_res and user_id=v_owner;
  alter table public.crm_reservations enable trigger crm_square_reservations_payment_guard;
  if not public.crm_square_complete_checkout(
    v_owner,v_terminal_conflict_checkout,'synthetic-terminal-conflict-payment',
    null,'2026-12-01T14:41:00Z'
  ) then raise exception 'Square Terminal conflicting capture was not retained'; end if;
  select * into v_row from public.crm_reservations where id=v_terminal_conflict_res and user_id=v_owner;
  if not v_row.paid or v_row.payment_method<>'Cash' or v_row.pay_ref<>'synthetic-terminal-original-cash' then
    raise exception 'Square Terminal conflicting capture overwrote the original tender';
  end if;
  if not exists(
    select 1 from public.crm_payment_events
     where user_id=v_owner and reservation_id=v_terminal_conflict_res
       and provider='square_terminal' and provider_reference='synthetic-terminal-conflict-payment'
       and verification_status='provider_verified'
       and new_snapshot->>'reservation_payment_conflict'='true'
       and new_snapshot->>'requires_operator_review'='true'
  ) then raise exception 'Square Terminal conflicting capture was not audited for review'; end if;

  -- Synthetic PayPal Venmo Sandbox order/capture settlement. No PayPal
  -- credentials or network calls are used by this database integration test.
  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values(
    v_owner,v_venmo_res,'Venmo','venmo_paypal',5500,'USD','payment_initiated',
    'initiated','paypal_api','synthetic-paypal-order',v_owner,null,
    'venmo-order-test-0001','{}'::jsonb,
    jsonb_build_object(
      'environment','sandbox','paypal_order_id','synthetic-paypal-order',
      'payment_source','venmo','reservation_id',v_venmo_res::text,'amount_cents',5500,
      'reservation_snapshot',jsonb_build_object(
        'fare',55,'fare_all_in',false,'tolls',0,'tip_amount',0,
        'wait_minutes',0,'pickup_kind','standard','arrived_at',null,
        'flight_status',null,'flight_landed_at',null
      )
    ),
    'Synthetic Venmo Sandbox order created for database verification'
  );
if not public.crm_paypal_venmo_settle(
    v_owner,v_venmo_res,'synthetic-paypal-order','synthetic-paypal-capture',
    5500,'2026-12-01T15:15:00Z'
  ) then raise exception 'PayPal Venmo settlement RPC returned false'; end if;
  select * into v_row from public.crm_reservations where id=v_venmo_res and user_id=v_owner;
  if not v_row.paid or v_row.payment_method<>'Venmo' or v_row.pay_via<>'PayPal Venmo'
     or v_row.pay_ref<>'synthetic-paypal-capture' then
    raise exception 'PayPal Venmo settlement did not update the reservation';
  end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_venmo_res and provider='venmo_paypal'
     and event_type='payment_verified' and verification_status='provider_verified'
     and verification_source='paypal_api' and provider_reference='synthetic-paypal-capture';
  if v_count<>1 then raise exception 'PayPal Venmo provider-verified event missing'; end if;
  if not public.crm_paypal_venmo_settle(
    v_owner,v_venmo_res,'synthetic-paypal-order','synthetic-paypal-capture',
    5500,'2026-12-01T15:15:00Z'
  ) then raise exception 'PayPal Venmo settlement retry returned false'; end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_venmo_res and provider='venmo_paypal'
     and event_type='payment_verified' and provider_reference='synthetic-paypal-capture';
  if v_count<>1 then raise exception 'PayPal Venmo settlement retry duplicated payment event'; end if;

  -- An arrival-based wait fee can accrue while the customer is approving
  -- Venmo. The database must flag the captured amount if that elapsed fee
  -- crossed a billable minute after the order's calculated_at timestamp.
  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values(
    v_owner,v_venmo_stale_res,'Venmo','venmo_paypal',5500,'USD','payment_initiated',
    'initiated','paypal_api','synthetic-paypal-order-stale',v_owner,null,
    'venmo-order-test-stale-0001','{}'::jsonb,
    jsonb_build_object(
      'environment','sandbox','paypal_order_id','synthetic-paypal-order-stale',
      'payment_source','venmo','reservation_id',v_venmo_stale_res::text,'amount_cents',5500,
      'calculated_at',(now()-interval '10 minutes'),
      'reservation_snapshot',jsonb_build_object(
        'fare',55,'fare_all_in',false,'tolls',0,'tip_amount',0,
        'wait_minutes',0,'pickup_kind','standard',
        'arrived_at',(select arrived_at::text from public.crm_reservations where id=v_venmo_stale_res),
        'flight_status',null,'flight_landed_at',null
      )
    ),
    'Synthetic stale Venmo order'
  );
  update public.crm_reservations set arrived_at=now()-interval '20 minutes'
   where id=v_venmo_stale_res and user_id=v_owner;
  if not public.crm_paypal_venmo_settle(
    v_owner,v_venmo_stale_res,'synthetic-paypal-order-stale','synthetic-paypal-capture-stale',
    5500,'2026-12-01T15:15:00Z'
  ) then raise exception 'PayPal Venmo raced settlement returned false'; end if;
  select * into v_row from public.crm_reservations where id=v_venmo_stale_res and user_id=v_owner;
  if not v_row.paid then raise exception 'Captured Venmo payment was orphaned after a concurrent reservation edit'; end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_venmo_stale_res
     and provider='venmo_paypal' and event_type='payment_verified'
     and new_snapshot->>'reservation_snapshot_matches'='false'
     and new_snapshot->>'amount_cents'='5500';
  if v_count<>1 then raise exception 'Concurrent reservation edit was not flagged in the Venmo payment audit'; end if;

  -- A different tender may settle the trip while PayPal capture is in flight.
  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,event_type,
    verification_status,verification_source,provider_reference,verified_by,verified_at,
    idempotency_key,old_snapshot,new_snapshot,reason
  ) values(
    v_owner,v_venmo_conflict_res,'Venmo','venmo_paypal',5500,'USD','payment_initiated',
    'initiated','paypal_api','synthetic-paypal-order-conflict',v_owner,null,
    'venmo-order-test-conflict-0001','{}'::jsonb,
    jsonb_build_object(
      'environment','sandbox','paypal_order_id','synthetic-paypal-order-conflict',
      'payment_source','venmo','reservation_id',v_venmo_conflict_res::text,'amount_cents',5500,
      'reservation_snapshot',jsonb_build_object(
        'fare',55,'fare_all_in',false,'tolls',0,'tip_amount',0,
        'wait_minutes',0,'pickup_kind','standard','arrived_at',null,
        'flight_status',null,'flight_landed_at',null
      )
    ),
    'Synthetic Venmo order racing with manual payment'
  );
  update public.crm_reservations
     set paid=true,paid_at=now(),payment_method='Cash',pay_via='Cash',
         pay_ref='synthetic-manual-cash',status='Completed'
   where id=v_venmo_conflict_res and user_id=v_owner;
  if not public.crm_paypal_venmo_settle(
    v_owner,v_venmo_conflict_res,'synthetic-paypal-order-conflict','synthetic-paypal-capture-conflict',
    5500,'2026-12-01T15:15:00Z'
  ) then raise exception 'Venmo concurrent manual-payment capture was not recorded'; end if;
  select * into v_row from public.crm_reservations where id=v_venmo_conflict_res and user_id=v_owner;
  if not v_row.paid or v_row.payment_method<>'Cash' or v_row.pay_ref<>'synthetic-manual-cash' then
    raise exception 'Venmo concurrent capture overwrote the original manual tender';
  end if;
  select count(*) into v_count from public.crm_payment_events
   where user_id=v_owner and reservation_id=v_venmo_conflict_res
     and provider='venmo_paypal' and event_type='payment_verified'
     and new_snapshot->>'reservation_payment_conflict'='true'
     and new_snapshot->>'requires_operator_review'='true';
  if v_count<>1 then raise exception 'Venmo concurrent manual-payment capture was not audited for review'; end if;


     -- Square EXTERNAL P2P mappings use the current Square enum: SOCIAL for
   -- Venmo and Cash App, BANK_TRANSFER for Zelle and bank transfers.
   if not has_function_privilege('service_role',
        'public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamptz)','execute')
      or has_function_privilege('authenticated',
        'public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamptz)','execute')
      or has_function_privilege('anon',
        'public.crm_square_external_settle(uuid,uuid,text,text,text,text,text,bigint,bigint,timestamptz)','execute') then
     raise exception 'Square EXTERNAL settlement RPC grants are unsafe';
   end if;
   begin
     perform public.crm_square_external_settle(v_owner,v_venmo_external_res,
       'synthetic-wrong-type-payment','synthetic-wrong-type-order','Venmo','OTHER','Venmo',
       5500,0,'2026-12-01T15:40:00Z');
     raise exception 'Venmo EXTERNAL accepted obsolete OTHER type';
   exception when others then
     if sqlerrm not like '%square_external_method_mapping_invalid%' then raise; end if;
   end;

   v_event_id := public.crm_square_external_settle(v_owner,v_zelle_external_res,
     'synthetic-zelle-payment','synthetic-zelle-order','Zelle','BANK_TRANSFER','Zelle',
     5500,0,'2026-12-01T15:40:00Z');
   if not exists(select 1 from public.crm_reservations where id=v_zelle_external_res
      and paid and payment_method='Zelle' and pay_via='Square External' and pay_ref='synthetic-zelle-payment')
      or not exists(select 1 from public.crm_payment_events where id=v_event_id
      and provider='square_external' and verification_status='manual_verified'
      and verification_source='operator_attestation' and new_snapshot->>'external_type'='BANK_TRANSFER'
      and new_snapshot->>'external_source'='Zelle') then
     raise exception 'Zelle EXTERNAL settlement did not preserve BANK_TRANSFER mapping and audit';
   end if;

   v_event_id := public.crm_square_external_settle(v_owner,v_venmo_external_res,
     'synthetic-venmo-p2p-payment','synthetic-venmo-p2p-order','Venmo','SOCIAL','Venmo',
     5500,0,'2026-12-01T15:41:00Z');
   if not exists(select 1 from public.crm_reservations where id=v_venmo_external_res
      and paid and payment_method='Venmo' and pay_via='Square External' and pay_ref='synthetic-venmo-p2p-payment')
      or not exists(select 1 from public.crm_payment_events where id=v_event_id
      and provider='square_external' and verification_status='manual_verified'
      and verification_source='operator_attestation' and new_snapshot->>'external_type'='SOCIAL'
      and new_snapshot->>'external_source'='Venmo') then
     raise exception 'Venmo P2P EXTERNAL settlement did not preserve SOCIAL mapping and audit';
   end if;
   if public.crm_square_external_settle(v_owner,v_venmo_external_res,
     'synthetic-venmo-p2p-payment','synthetic-venmo-p2p-order','Venmo','SOCIAL','Venmo',
     5500,0,'2026-12-01T15:41:00Z') <> v_event_id then
     raise exception 'Venmo EXTERNAL retry was not idempotent';
   end if;

   v_event_id := public.crm_square_external_settle(v_owner,v_bank_external_res,
     'synthetic-bank-transfer-payment','synthetic-bank-transfer-order','Bank Transfer','BANK_TRANSFER','Bank Transfer',
     5500,0,'2026-12-01T15:42:00Z');
   if not exists(select 1 from public.crm_payment_events where id=v_event_id
      and new_snapshot->>'external_type'='BANK_TRANSFER' and new_snapshot->>'external_source'='Bank Transfer') then
     raise exception 'Bank Transfer EXTERNAL mapping was not preserved';
   end if;

   v_event_id := public.crm_square_external_settle(v_owner,v_cashapp_external_res,
     'synthetic-cashapp-p2p-payment','synthetic-cashapp-p2p-order','Cash App','SOCIAL','Cash App',
     5500,0,'2026-12-01T15:43:00Z');
   if not exists(select 1 from public.crm_payment_events where id=v_event_id
      and new_snapshot->>'external_type'='SOCIAL' and new_snapshot->>'external_source'='Cash App') then
     raise exception 'Cash App P2P EXTERNAL mapping was not preserved';
   end if;

if not has_function_privilege('service_role','public.crm_square_cash_settle(uuid,uuid,text,text,bigint,bigint,bigint,bigint,timestamptz)','execute')
     or has_function_privilege('authenticated','public.crm_square_cash_settle(uuid,uuid,text,text,bigint,bigint,bigint,bigint,timestamptz)','execute')
     or has_function_privilege('anon','public.crm_square_cash_settle(uuid,uuid,text,text,bigint,bigint,bigint,bigint,timestamptz)','execute') then raise exception 'Square cash settlement RPC grants are unsafe';end if;
  v_event_id:=public.crm_square_cash_settle(v_owner,v_cash_res,'synthetic-square-cash-payment','synthetic-square-cash-order',5500,0,6000,500,'2026-12-01T15:30:00Z');
  select * into v_row from public.crm_reservations where id=v_cash_res and user_id=v_owner;
  if not v_row.paid or v_row.payment_method<>'Efectivo' or v_row.pay_via<>'Square Cash' or v_row.pay_ref<>'synthetic-square-cash-payment' or v_row.cash_tendered<>60 or v_row.cash_change<>5 then raise exception 'Square cash settlement did not persist exact Cash method, amount, and tender';end if;
  if not exists(select 1 from public.crm_payment_events where id=v_event_id and provider='square_cash' and payment_method='Efectivo' and amount_cents=5500 and verification_status='provider_verified' and verification_source='square_api' and provider_reference='synthetic-square-cash-payment' and new_snapshot->>'source_type'='CASH' and new_snapshot->>'square_order_id'='synthetic-square-cash-order' and new_snapshot->>'cash_tendered_cents'='6000' and new_snapshot->>'cash_change_cents'='500') then raise exception 'Square cash provider event did not preserve tender details';end if;
  if public.crm_square_cash_settle(v_owner,v_cash_res,'synthetic-square-cash-payment','synthetic-square-cash-order',5500,0,6000,500,'2026-12-01T15:30:00Z')<>v_event_id then raise exception 'Square cash settlement retry was not idempotent';end if;
  select count(*) into v_count from public.crm_payment_events where user_id=v_owner and reservation_id=v_cash_res and provider='square_cash' and provider_reference='synthetic-square-cash-payment';
  if v_count<>1 then raise exception 'Square cash retry duplicated the audit event';end if;
  if not has_function_privilege('service_role',
       'public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text)','execute') then
    raise exception 'service role manual payment execute privilege missing';
  end if;
  if has_function_privilege('authenticated',
       'public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text)','execute')
     or has_function_privilege('anon',
       'public.crm_record_manual_payment(uuid,uuid[],bigint[],text,text,bigint,bigint,text,text)','execute') then
    raise exception 'authenticated or anon can execute manual payment RPC';
  end if;
end
$$;

-- Exercise owner SELECT RLS under the authenticated role (no writes are granted).
set role authenticated;
select set_config('request.jwt.claim.role','authenticated',false);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',false);
do $$
declare n integer;
begin
  select count(*) into n from public.crm_payment_events
   where reservation_id='00000000-0000-4000-8000-000000000203';
  if n<>2 then raise exception 'owner cannot read own payment events'; end if;
  select count(*) into n from public.crm_payment_events
   where user_id='00000000-0000-4000-8000-000000000202';
  if n<>0 then raise exception 'owner can read another owner payment events'; end if;
end
$$;
reset role;
