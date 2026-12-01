-- Synthetic integration test for the authenticated Samsung/Muse dispatch claim RPCs.
do $$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000091';
  sent_id uuid := '00000000-0000-4000-8000-000000000092';
  failed_id uuid := '00000000-0000-4000-8000-000000000093';
  indeterminate_id uuid := '00000000-0000-4000-8000-000000000098';
  indeterminate_request_id uuid := '00000000-0000-4000-8000-000000000145';
  first_request_id uuid := '00000000-0000-4000-8000-000000000141';
  second_request_id uuid := '00000000-0000-4000-8000-000000000142';
  retry_request_id uuid := '00000000-0000-4000-8000-000000000143';
  consent_request_id uuid := '00000000-0000-4000-8000-000000000144';
  consent_optin_id uuid := '00000000-0000-4000-8000-000000000094';
  consent_unknown_id uuid := '00000000-0000-4000-8000-000000000095';
  consent_optout_id uuid := '00000000-0000-4000-8000-000000000096';
  consent_reply_id uuid := '00000000-0000-4000-8000-000000000097';
  consent_ids uuid[];
  first_ids uuid[];
  retry_ids uuid[];
  second_ids uuid[];
  claimed record;
  retried record;
  replayed record;
  result jsonb;
  second_count integer;
  state_text text;
  status_text text;
  result_time timestamptz;
  provider_id text;
  attempts integer;
  rejected boolean := false;
begin
  insert into auth.users(id) values(owner_id);
  insert into public.crm_messages(
    id,user_id,from_phone,approved_reply,created_at,send_state,status,channel,
    send_error,send_via,dispatched_at,to_phone
  ) values
    (sent_id,owner_id,'','Your saved receipt is ready.',now(),'queued','approved','SMS','','',null,'19342008109'),
    (failed_id,owner_id,'','Your trip update is ready.',now() + interval '1 second','queued','approved','SMS','','',null,'19342008109');

  perform set_config('request.jwt.claim.role','service_role',true);

  select array_agg(id order by created_at,id) into first_ids
  from public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',1,first_request_id);
  if first_ids is null or cardinality(first_ids)<>1 or first_ids[1]<>sent_id then
    raise exception 'first queued message was not atomically claimed';
  end if;
  select * into claimed from public.crm_messages where id=sent_id and user_id=owner_id;
  if claimed.dispatch_claim_token is null or claimed.dispatch_attempts<>1 then
    raise exception 'first dispatch claim metadata was not persisted';
  end if;

  select array_agg(id order by created_at,id) into retry_ids
  from public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',1,first_request_id);
  if retry_ids is distinct from first_ids then
    raise exception 'retrying the same claim request ID returned a different batch';
  end if;

  select array_agg(id order by created_at,id) into second_ids
  from public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',1,second_request_id);
  if second_ids is null or cardinality(second_ids)<>1 or second_ids[1]<>failed_id then
    raise exception 'a new claim request did not claim only the remaining queued message';
  end if;

  select * into retried
  from public.crm_messages
  where id = failed_id and user_id = owner_id;
  if retried.send_state <> 'sending' or retried.dispatch_claim_token is null then
    raise exception 'second message was not claimed';
  end if;

  result := public.crm_record_outbox_dispatch_result(
    owner_id,sent_id,claimed.dispatch_claim_token,'samsung-s26-ultra','sent','muse-device-message-001',null
  );
  if result->>'ok' <> 'true' or result->>'sendState' <> 'sent' then
    raise exception 'sent result was not recorded';
  end if;

  result := public.crm_record_outbox_dispatch_result(
    owner_id,sent_id,claimed.dispatch_claim_token,'samsung-s26-ultra','sent','muse-device-message-001',null
  );
  if result->>'alreadyProcessed' <> 'true' then
    raise exception 'duplicate success callback was not idempotent';
  end if;

  select status,send_state,dispatched_at,provider_message_id,dispatch_attempts
    into status_text,state_text,result_time,provider_id,attempts
  from public.crm_messages where id = sent_id and user_id = owner_id;
  if status_text <> 'sent' or state_text <> 'sent' or result_time is null or provider_id <> 'muse-device-message-001' or attempts <> 1 then
    raise exception 'sent state was not persisted correctly';
  end if;

  if (select provider_status from public.crm_messages where id=sent_id and user_id=owner_id) <> 'sent'
     or (select delivered_at from public.crm_messages where id=sent_id and user_id=owner_id) is not null then
    raise exception 'local Android acceptance was incorrectly marked as carrier delivery';
  end if;

  result := public.crm_record_phone_delivery_receipt(
    owner_id,sent_id,'samsung-s26-ultra','muse-device-message-001','delivered',now(),null
  );
  if result->>'providerStatus' <> 'delivered' or result->>'deliveryConfirmed' <> 'true'
     or result->>'sendState' <> 'sent' then
    raise exception 'signed carrier delivery receipt was not recorded separately';
  end if;
  result := public.crm_record_phone_delivery_receipt(
    owner_id,sent_id,'samsung-s26-ultra','muse-device-message-001','delivered',now(),null
  );
  if result->>'alreadyProcessed' <> 'true' then
    raise exception 'duplicate carrier delivery receipt was not idempotent';
  end if;
  begin
    perform public.crm_record_phone_delivery_receipt(
      owner_id,sent_id,'samsung-s26-ultra','muse-device-message-001','failed',null,'Late contradictory carrier failure'
    );
    raise exception 'a late failed receipt downgraded a delivered SMS';
  exception when others then
    if sqlerrm not like '%phone_delivery_result_conflict%' then raise; end if;
  end;
  if (select send_state from public.crm_messages where id=sent_id and user_id=owner_id) <> 'sent'
     or (select provider_status from public.crm_messages where id=sent_id and user_id=owner_id) <> 'delivered'
     or (select delivered_at from public.crm_messages where id=sent_id and user_id=owner_id) is null then
    raise exception 'carrier delivery did not preserve separate send and delivery state';
  end if;

  result := public.crm_record_outbox_dispatch_result(
    owner_id,failed_id,retried.dispatch_claim_token,'samsung-s26-ultra','failed',null,'Synthetic phone send failure'
  );
  if result->>'sendState' <> 'failed' then
    raise exception 'failed result was not recorded';
  end if;

  select status,send_state,send_error into status_text,state_text,provider_id
  from public.crm_messages where id = failed_id and user_id = owner_id;
  if status_text <> 'approved' or state_text <> 'failed' or provider_id <> 'Synthetic phone send failure' then
    raise exception 'failed state and error were not persisted';
  end if;

  insert into public.crm_messages(id,user_id,channel,status,lane,direction,send_state,to_phone,approved_reply,created_at)
  values(indeterminate_id,owner_id,'SMS','approved','sms_transport','inbound','queued','19342008111','Synthetic uncertain send',now());

  select * into claimed
    from public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',1,indeterminate_request_id);
  if claimed.id <> indeterminate_id or claimed.send_state <> 'sending' then
    raise exception 'indeterminate test message was not claimed';
  end if;

  result := public.crm_record_outbox_dispatch_result(
    owner_id,indeterminate_id,claimed.dispatch_claim_token,'samsung-s26-ultra',
    'indeterminate',null,'Synthetic phone lost the SMS_SENT callback'
  );
  if result->>'sendState' <> 'indeterminate'
     or (select send_state from public.crm_messages where id=indeterminate_id) <> 'indeterminate'
     or (select provider_status from public.crm_messages where id=indeterminate_id) <> 'indeterminate' then
    raise exception 'uncertain phone send was not held for manual reconciliation';
  end if;

  result := public.crm_record_phone_delivery_receipt(
    owner_id,indeterminate_id,'samsung-s26-ultra','muse-device-message-003','delivered',now(),null
  );
  if result->>'sendState' <> 'sent' or result->>'deliveryConfirmed' <> 'true'
     or (select provider_message_id from public.crm_messages where id=indeterminate_id) <> 'muse-device-message-003'
     or (select provider_status from public.crm_messages where id=indeterminate_id) <> 'delivered' then
    raise exception 'signed delivery receipt did not resolve indeterminate phone send';
  end if;

  result := public.crm_record_outbox_dispatch_result(
    owner_id,indeterminate_id,claimed.dispatch_claim_token,'samsung-s26-ultra',
    'sent','muse-device-message-003',null
  );
  if result->>'alreadyProcessed' <> 'true' then
    raise exception 'late SMS_SENT callback was not idempotent after delivery proof';
  end if;

  perform set_config('request.jwt.claim.role','authenticated',true);
  begin
    perform public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',5,retry_request_id);
    raise exception 'authenticated role unexpectedly claimed phone messages';
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then
    raise exception 'non-service role was not rejected';
  end if;

  perform set_config('request.jwt.claim.role','service_role',true);
  update public.crm_messages set send_state='queued' where id=failed_id and user_id=owner_id;
  select * into claimed
  from public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',5,retry_request_id);
  if claimed.id <> failed_id or claimed.dispatch_attempts <> 2 or claimed.dispatch_claim_token = retried.dispatch_claim_token then
    raise exception 'explicit retry did not receive a new claim token and attempt';
  end if;

  select * into replayed
    from public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',5,second_request_id);
  if replayed.id <> failed_id or replayed.dispatch_claim_token <> retried.dispatch_claim_token
     or replayed.dispatch_claim_token = claimed.dispatch_claim_token then
    raise exception 'replaying an old claim request returned mutable retry data instead of its original snapshot';
  end if;

  begin
    perform public.crm_record_outbox_dispatch_result(
      owner_id,failed_id,retried.dispatch_claim_token,'samsung-s26-ultra','sent','late-old-token',null
    );
    raise exception 'stale claim token unexpectedly updated a retried message';
  exception when serialization_failure then
    null;
  end;

  insert into public.crm_message_contact_preferences(user_id,phone,sms_consent_status)
    values
      (owner_id,'19342008110','opted_in'),
      (owner_id,'19342008111','opted_out');

  insert into public.crm_messages(
    id,user_id,from_phone,approved_reply,created_at,send_state,status,channel,
    send_error,send_via,dispatched_at,to_phone,direction
  ) values
    (consent_optin_id,owner_id,'','Opted-in outbound receipt.',now()+interval '1 second','queued','approved','SMS','','',null,'19342008110','outbound'),
    (consent_unknown_id,owner_id,'','No consent outbound receipt.',now()+interval '2 seconds','queued','approved','SMS','','',null,'19342008112','outbound'),
    (consent_optout_id,owner_id,'','Reply after STOP.',now()+interval '3 seconds','queued','approved','SMS','','',null,'19342008111','inbound'),
    (consent_reply_id,owner_id,'','Contextual reply to customer.',now()+interval '4 seconds','queued','approved','SMS','','',null,'19342008113','inbound');

  select array_agg(id order by id) into consent_ids
    from public.crm_claim_outbox_messages(owner_id,'samsung-s26-ultra',5,consent_request_id);
  if consent_ids is null or cardinality(consent_ids)<>2
     or not (consent_optin_id=any(consent_ids))
     or not (consent_reply_id=any(consent_ids))
     or consent_unknown_id=any(consent_ids)
     or consent_optout_id=any(consent_ids) then
    raise exception 'SMS phone dispatch did not enforce explicit opt-in and STOP suppression correctly';
  end if;

  select * into claimed from public.crm_messages where id=consent_optin_id and user_id=owner_id;
  result := public.crm_record_outbox_dispatch_result(
    owner_id,consent_optin_id,claimed.dispatch_claim_token,'samsung-s26-ultra','sent','muse-device-message-002',null
  );
  result := public.crm_record_phone_delivery_receipt(
    owner_id,consent_optin_id,'samsung-s26-ultra','muse-device-message-002','failed',null,'Carrier reported undelivered'
  );
  if result->>'providerStatus' <> 'failed' or result->>'deliveryConfirmed' <> 'false'
     or result->>'sendState' <> 'sent' then
    raise exception 'carrier failure incorrectly changed the local send state';
  end if;
  if (select send_state from public.crm_messages where id=consent_optin_id and user_id=owner_id) <> 'sent'
     or (select provider_status from public.crm_messages where id=consent_optin_id and user_id=owner_id) <> 'failed'
     or (select delivered_at from public.crm_messages where id=consent_optin_id and user_id=owner_id) is not null then
    raise exception 'carrier failure state was not persisted separately';
  end if;
  if (select send_state from public.crm_messages where id=consent_unknown_id)<>'queued'
     or (select send_state from public.crm_messages where id=consent_optout_id)<>'queued' then
    raise exception 'blocked SMS messages were modified by the dispatcher';
  end if;

  if has_table_privilege('anon','public.crm_messages','INSERT')
     or exists (
       select 1 from pg_policies
        where schemaname='public' and tablename='crm_messages'
          and cmd='INSERT' and roles @> ARRAY['anon']::name[]
     ) then
    raise exception 'anonymous INSERT on crm_messages is forbidden';
  end if;

  if has_table_privilege('authenticated','public.crm_messages','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','send_state','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','provider_status','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','provider_message_id','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','to_phone','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','sent_at','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','delivered_at','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','media','UPDATE')
     or has_column_privilege('authenticated','public.crm_messages','provider_message_id','INSERT')
     or not has_column_privilege('authenticated','public.crm_messages','status','UPDATE')
     or not has_column_privilege('authenticated','public.crm_messages','approved_reply','UPDATE')
     or not has_column_privilege('authenticated','public.crm_messages','body','INSERT')
     or not has_column_privilege('service_role','public.crm_messages','provider_status','UPDATE') then
    raise exception 'CRM message server-owned column privileges are not enforced';
  end if;

  delete from public.crm_messages where user_id=owner_id and id in (
    sent_id,failed_id,consent_optin_id,consent_unknown_id,consent_optout_id,consent_reply_id
  );
  delete from auth.users where id=owner_id;
end $$;
