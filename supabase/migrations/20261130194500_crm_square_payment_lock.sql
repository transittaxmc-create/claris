-- Lock reservations while a Square Terminal checkout is active.
-- Settle checkout and reservation state in one owner-scoped transaction.
create or replace function public.crm_square_reservations_payment_guard()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.paid is true and coalesce(old.paid,false)=false and exists(
  select 1 from public.crm_square_checkouts c
  where c.user_id=new.user_id and c.status in ('CREATING','PENDING','IN_PROGRESS')
    and c.reservation_ids @> array[new.id]::uuid[]
 ) then raise exception 'square_checkout_in_progress'; end if;
 return new;
end;
$$;
revoke all on function public.crm_square_reservations_payment_guard() from public,anon;
drop trigger if exists crm_square_reservations_payment_guard on public.crm_reservations;
create trigger crm_square_reservations_payment_guard before update of paid on public.crm_reservations
 for each row execute function public.crm_square_reservations_payment_guard();

create or replace function public.crm_square_complete_checkout(p_checkout_id uuid,p_payment_id text,p_receipt_url text,p_paid_at timestamptz)
returns boolean language plpgsql set search_path=public as $$
declare c public.crm_square_checkouts%rowtype; affected bigint;
begin
 select * into c from public.crm_square_checkouts where id=p_checkout_id and user_id=auth.uid() for update;
 if not found then raise exception 'square_checkout_not_found'; end if;
 if c.status='COMPLETED' then return true; end if;
 if c.status not in ('CREATING','PENDING','IN_PROGRESS') then raise exception 'square_checkout_not_active'; end if;
 update public.crm_square_checkouts set status='COMPLETED',payment_id=p_payment_id,receipt_url=p_receipt_url,
  completed_at=coalesce(p_paid_at,now()),updated_at=now() where id=c.id and user_id=auth.uid();
 update public.crm_reservations set paid=true,paid_at=coalesce(p_paid_at,now()),payment_method='Square',
  pay_via='Square Terminal',pay_ref=p_payment_id,status='Completed',updated_at=now()
  where id=any(c.reservation_ids) and user_id=auth.uid() and (paid is null or paid=false);
 get diagnostics affected=row_count;
 if affected<>cardinality(c.reservation_ids) then raise exception 'square_reservation_payment_conflict'; end if;
 return true;
end;
$$;
revoke all on function public.crm_square_complete_checkout(uuid,text,text,timestamptz) from public,anon;
grant execute on function public.crm_square_complete_checkout(uuid,text,text,timestamptz) to authenticated;
