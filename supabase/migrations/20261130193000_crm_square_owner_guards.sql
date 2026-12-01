-- Enforce reservation ownership at the database boundary and prevent two active
-- Square checkouts from collecting for the same reservation concurrently.
do $$ begin
 if not exists(select 1 from pg_constraint where conname='crm_reservations_id_user_unique') then
  alter table public.crm_reservations add constraint crm_reservations_id_user_unique unique(id,user_id);
 end if;
end $$;
alter table public.crm_square_receipt_actions drop constraint if exists crm_square_receipt_actions_reservation_id_fkey;
alter table public.crm_square_receipt_actions drop constraint if exists crm_square_receipt_actions_reservation_owner_fk;
alter table public.crm_square_receipt_actions add constraint crm_square_receipt_actions_reservation_owner_fk
 foreign key(reservation_id,user_id) references public.crm_reservations(id,user_id) on delete cascade;

create or replace function public.crm_square_checkouts_owner_guard()
returns trigger language plpgsql set search_path=public as $$
declare matched bigint;
begin
 if new.user_id is distinct from auth.uid() then raise exception 'square_checkout_owner_mismatch'; end if;
 select count(distinct r.id) into matched from public.crm_reservations r
  where r.id=any(new.reservation_ids) and r.user_id=new.user_id;
 if matched <> cardinality(new.reservation_ids) then raise exception 'square_checkout_reservation_owner_mismatch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
 if new.status in ('CREATING','PENDING','IN_PROGRESS') and exists(
  select 1 from public.crm_square_checkouts c
  where c.user_id=new.user_id and c.id<>new.id
    and c.status in ('CREATING','PENDING','IN_PROGRESS')
    and c.reservation_ids && new.reservation_ids
 ) then raise exception 'square_checkout_in_progress'; end if;
 return new;
end;
$$;
revoke all on function public.crm_square_checkouts_owner_guard() from public,anon;
grant execute on function public.crm_square_checkouts_owner_guard() to authenticated;
drop trigger if exists crm_square_checkouts_owner_guard on public.crm_square_checkouts;
create trigger crm_square_checkouts_owner_guard
 before insert or update of user_id,reservation_ids,status on public.crm_square_checkouts
 for each row execute function public.crm_square_checkouts_owner_guard();
