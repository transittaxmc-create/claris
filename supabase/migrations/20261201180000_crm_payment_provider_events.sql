-- Capture the full Square invoice and Terminal lifecycle in the approved
-- append-only CRM payment ledger. No provider webhook payloads or credentials
-- are stored. Draft proposal only; never apply to live CRM without approval.

begin;

alter table public.crm_payment_events
  drop constraint if exists crm_payment_events_event_type_check;
alter table public.crm_payment_events
  add constraint crm_payment_events_event_type_check
  check (event_type in (
    'payment_initiated','payment_verified','payment_failed','payment_reversed',
    'payment_refunded','payment_disputed','method_corrected','details_corrected',
    'square_invoice_created','square_invoice_published','square_invoice_paid',
    'square_invoice_status_changed','square_terminal_checkout_created',
    'square_terminal_payment_verified','square_terminal_checkout_status_changed'
  ));

create or replace function public.crm_square_invoice_write_payment_event()
returns trigger language plpgsql security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_role text := coalesce(auth.role(),'');
  v_actor uuid;
  v_event_type text;
  v_verification_status text;
  v_reason text;
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op='UPDATE'
     and row(new.status,new.invoice_id,new.payment_id,new.invoice_version)
       is not distinct from row(old.status,old.invoice_id,old.payment_id,old.invoice_version) then
    return new;
  end if;
  if tg_op='INSERT' then
    v_event_type := 'square_invoice_created';
    v_old := null;
  else
    v_old := jsonb_build_object('status',old.status,'invoice_id',old.invoice_id,
      'payment_id',old.payment_id,'invoice_version',old.invoice_version);
    v_event_type := case
      when new.status='PUBLISHED' and old.status is distinct from new.status then 'square_invoice_published'
      when new.status='PAID' and old.status is distinct from new.status then 'square_invoice_paid'
      when new.status in ('REFUNDED','PARTIALLY_REFUNDED') and old.status is distinct from new.status then 'payment_refunded'
      else 'square_invoice_status_changed'
    end;
  end if;
  v_verification_status := case
    when new.status='PAID' then 'provider_verified'
    when new.status in ('REFUNDED','PARTIALLY_REFUNDED') then 'refunded'
    when new.status in ('CANCELED','FAILED') then 'failed'
    else 'initiated'
  end;
  if v_role='service_role' then
    v_actor := nullif(current_setting('app.crm_payment_actor_id',true),'')::uuid;
    v_reason := coalesce(nullif(trim(current_setting('app.crm_payment_reason',true)),''),'Square invoice lifecycle state recorded after a server-side provider response');
  elsif v_role='authenticated' then
    v_actor := auth.uid();
    v_reason := 'Square invoice lifecycle state recorded by the authenticated CRM owner';
  else
    v_actor := null;
    v_reason := 'Square invoice lifecycle state recorded by a trusted database workflow';
  end if;
  v_new := jsonb_build_object('status',new.status,'invoice_id',new.invoice_id,
    'order_id',new.order_id,'payment_id',new.payment_id,
    'invoice_version',new.invoice_version,'environment',new.environment);

  insert into public.crm_payment_events(
    user_id,reservation_id,payment_method,provider,amount_cents,currency,
    event_type,verification_status,verification_source,provider_reference,
    verified_by,verified_at,idempotency_key,old_snapshot,new_snapshot,reason,metadata
  ) values (
    new.user_id,new.reservation_id,'Square Invoice','square',
    new.base_amount_cents+coalesce(new.tip_cents,0),'USD',
    v_event_type,v_verification_status,'square_api',coalesce(new.invoice_id,new.id::text),
    v_actor,case when new.status='PAID' then coalesce(new.paid_at,now()) else null end,
    'square-invoice:'||new.id::text||':'||new.status||':'||txid_current()::text,
    v_old,v_new,left(v_reason,500),
    jsonb_build_object('environment',new.environment,'order_id',new.order_id)
  ) on conflict(user_id,idempotency_key) do nothing;
  return new;
end;
$$;
revoke all on function public.crm_square_invoice_write_payment_event() from public,anon,authenticated,service_role;
drop trigger if exists crm_square_invoices_payment_event_audit on public.crm_square_invoices;
create trigger crm_square_invoices_payment_event_audit
  after insert or update of status,invoice_id,payment_id,invoice_version
  on public.crm_square_invoices for each row
  execute function public.crm_square_invoice_write_payment_event();

create or replace function public.crm_square_checkout_write_payment_events()
returns trigger language plpgsql security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_role text := coalesce(auth.role(),'');
  v_actor uuid;
  v_event_type text;
  v_verification_status text;
  v_reason text;
  v_reservation_id uuid;
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op='UPDATE'
     and row(new.status,new.square_checkout_id,new.payment_id)
       is not distinct from row(old.status,old.square_checkout_id,old.payment_id) then
    return new;
  end if;
  if tg_op='INSERT' then
    v_event_type := 'square_terminal_checkout_created';
    v_old := null;
  else
    v_old := jsonb_build_object('status',old.status,'square_checkout_id',old.square_checkout_id,
      'payment_id',old.payment_id);
    v_event_type := case
      when new.status='COMPLETED' and old.status is distinct from new.status then 'square_terminal_payment_verified'
      else 'square_terminal_checkout_status_changed'
    end;
  end if;
  v_verification_status := case
    when new.status='COMPLETED' then 'provider_verified'
    when new.status='FAILED' then 'failed'
    else 'initiated'
  end;
  if v_role='service_role' then
    v_actor := nullif(current_setting('app.crm_payment_actor_id',true),'')::uuid;
    v_reason := coalesce(nullif(trim(current_setting('app.crm_payment_reason',true)),''),'Square Terminal lifecycle state recorded after a server-side provider response');
  elsif v_role='authenticated' then
    v_actor := auth.uid();
    v_reason := 'Square Terminal checkout request recorded by the authenticated CRM owner';
  else
    v_actor := null;
    v_reason := 'Square Terminal lifecycle state recorded by a trusted database workflow';
  end if;
  v_new := jsonb_build_object('status',new.status,'square_checkout_id',new.square_checkout_id,
    'payment_id',new.payment_id,'environment',new.environment);

  foreach v_reservation_id in array coalesce(new.reservation_ids,'{}'::uuid[]) loop
    insert into public.crm_payment_events(
      user_id,reservation_id,payment_method,provider,amount_cents,currency,
      event_type,verification_status,verification_source,provider_reference,
      verified_by,verified_at,idempotency_key,old_snapshot,new_snapshot,reason,metadata
    ) values (
      new.user_id,v_reservation_id,'Square Terminal','square_terminal',
      new.amount_cents+coalesce(new.tip_cents,0),'USD',
      v_event_type,v_verification_status,
      case when v_role='service_role' then 'square_api' else 'crm_sync' end,
      coalesce(new.payment_id,new.square_checkout_id,new.id::text),
      v_actor,case when new.status='COMPLETED' then coalesce(new.completed_at,now()) else null end,
      'square-checkout:'||new.id::text||':'||v_reservation_id::text||':'||new.status||':'||txid_current()::text,
      v_old,v_new,left(v_reason,500),
      jsonb_build_object('environment',new.environment,'checkout_id',new.id)
    ) on conflict(user_id,idempotency_key) do nothing;
  end loop;
  return new;
end;
$$;
revoke all on function public.crm_square_checkout_write_payment_events() from public,anon,authenticated,service_role;
drop trigger if exists crm_square_checkouts_payment_event_audit on public.crm_square_checkouts;
create trigger crm_square_checkouts_payment_event_audit
  after insert or update of status,square_checkout_id,payment_id
  on public.crm_square_checkouts for each row
  execute function public.crm_square_checkout_write_payment_events();

commit;
