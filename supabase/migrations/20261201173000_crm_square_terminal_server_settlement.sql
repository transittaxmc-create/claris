-- Provider-verified Square Terminal settlement is server-only.
-- The API verifies the Square Payment object and authenticated AAL2 owner session
-- before calling this RPC with the CRM-only service-role client.
drop function if exists public.crm_square_complete_checkout(uuid,text,text,timestamptz);

create or replace function public.crm_square_complete_checkout(
  p_user_id uuid,
  p_checkout_id uuid,
  p_payment_id text,
  p_receipt_url text,
  p_paid_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  c public.crm_square_checkouts%rowtype;
  affected bigint;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'square_checkout_service_role_required' using errcode='42501';
  end if;
  if p_user_id is null then raise exception 'square_checkout_owner_required'; end if;
  if p_payment_id is null or trim(p_payment_id)='' then raise exception 'square_payment_id_required'; end if;

  select * into c
    from public.crm_square_checkouts
   where id=p_checkout_id and user_id=p_user_id
   for update;
  if not found then raise exception 'square_checkout_not_found'; end if;
  if c.status='COMPLETED' then
    if c.payment_id=p_payment_id then return true; end if;
    raise exception 'square_checkout_payment_conflict';
  end if;
  if c.status not in ('CREATING','PENDING','IN_PROGRESS') then
    raise exception 'square_checkout_not_active';
  end if;
  if cardinality(c.reservation_ids) is null or cardinality(c.reservation_ids)=0 then
    raise exception 'square_checkout_reservations_missing';
  end if;

  update public.crm_square_checkouts
     set status='COMPLETED',payment_id=p_payment_id,receipt_url=p_receipt_url,
         completed_at=coalesce(p_paid_at,now()),updated_at=now()
   where id=c.id and user_id=p_user_id;

  perform set_config('app.crm_payment_actor_id',p_user_id::text,true);
  perform set_config('app.crm_payment_source','square_api',true);
  perform set_config('app.crm_payment_reason','Square Terminal Payment object verified by server',true);
  perform set_config('app.crm_payment_amount_cents',case when cardinality(c.reservation_ids)=1 then (c.amount_cents+coalesce(c.tip_cents,0))::text else '' end,true);

  update public.crm_reservations
     set paid=true,paid_at=coalesce(p_paid_at,now()),payment_method='Square',
         pay_via='Square Terminal',pay_ref=p_payment_id,status='Completed',updated_at=now()
   where id=any(c.reservation_ids) and user_id=p_user_id and (paid is null or paid=false);
  get diagnostics affected=row_count;
  if affected<>cardinality(c.reservation_ids) then
    raise exception 'square_reservation_payment_conflict';
  end if;
  return true;
end;
$$;

revoke all on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_square_complete_checkout(uuid,uuid,text,text,timestamptz) to service_role;
