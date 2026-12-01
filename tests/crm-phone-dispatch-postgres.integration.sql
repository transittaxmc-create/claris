-- Synthetic integration test for the authenticated Samsung/Muse dispatch claim RPCs.
do $$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000091';
  sent_id uuid := '00000000-0000-4000-8000-000000000092';
  failed_id uuid := '00000000-0000-4000-8000-000000000093';
  first_request_id uuid := '00000000-0000-4000-8000-000000000141';
  second_request_id uuid := '00000000-0000-4000-8000-000000000142';
  retry_request_id uuid := '00000000-0000-4000-8000-000000000143';
  first_ids uuid[];
  retry_ids uuid[];
  second_ids uuid[];
  claimed record;
  retried record;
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

  begin
    perform public.crm_record_outbox_dispatch_result(
      owner_id,failed_id,retried.dispatch_claim_token,'samsung-s26-ultra','sent','late-old-token',null
    );
    raise exception 'stale claim token unexpectedly updated a retried message';
  exception when serialization_failure then
    null;
  end;

  delete from public.crm_messages where user_id=owner_id and id in (sent_id,failed_id);
  delete from auth.users where id=owner_id;
end $$;
