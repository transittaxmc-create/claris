-- Serialize manual payment changes against active Square checkout creation.
-- The shared per-owner advisory lock closes the read/insert race in both directions.
create or replace function public.crm_square_checkouts_owner_guard()
returns trigger language plpgsql set search_path=public as $$
declare matched bigint;
begin
 if new.user_id is distinct from auth.uid() then raise exception 'square_checkout_owner_mismatch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
 select count(distinct r.id) into matched from public.crm_reservations r
  where r.id=any(new.reservation_ids) and r.user_id=new.user_id and (r.paid is null or r.paid=false);
 if matched <> cardinality(new.reservation_ids) then raise exception 'square_checkout_reservation_paid_or_not_owned'; end if;
 if new.status in ('CREATING','PENDING','IN_PROGRESS') and exists(
  select 1 from public.crm_square_checkouts c
  where c.user_id=new.user_id and c.id<>new.id
    and c.status in ('CREATING','PENDING','IN_PROGRESS') and c.reservation_ids && new.reservation_ids
 ) then raise exception 'square_checkout_in_progress'; end if;
 return new;
end;
$$;

create or replace function public.crm_square_reservations_payment_guard()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.paid is true and coalesce(old.paid,false)=false then
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
  if exists(
   select 1 from public.crm_square_checkouts c
   where c.user_id=new.user_id and c.status in ('CREATING','PENDING','IN_PROGRESS')
     and c.reservation_ids @> array[new.id]::uuid[]
  ) then raise exception 'square_checkout_in_progress'; end if;
 end if;
 return new;
end;
$$;
