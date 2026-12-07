-- Enforce MFA (AAL2) at the database boundary for Square mutations.
drop policy if exists crm_square_connections_insert_own on public.crm_square_connections;
create policy crm_square_connections_insert_own on public.crm_square_connections for insert to authenticated
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
drop policy if exists crm_square_connections_update_own on public.crm_square_connections;
create policy crm_square_connections_update_own on public.crm_square_connections for update to authenticated
 using((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2')
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
drop policy if exists crm_square_connections_delete_own on public.crm_square_connections;
create policy crm_square_connections_delete_own on public.crm_square_connections for delete to authenticated
 using((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
drop policy if exists crm_square_checkouts_insert_own on public.crm_square_checkouts;
create policy crm_square_checkouts_insert_own on public.crm_square_checkouts for insert to authenticated
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
drop policy if exists crm_square_checkouts_update_own on public.crm_square_checkouts;
create policy crm_square_checkouts_update_own on public.crm_square_checkouts for update to authenticated
 using((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2')
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
drop policy if exists crm_square_receipt_actions_insert_own on public.crm_square_receipt_actions;
create policy crm_square_receipt_actions_insert_own on public.crm_square_receipt_actions for insert to authenticated
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
drop policy if exists crm_square_receipt_actions_update_own on public.crm_square_receipt_actions;
create policy crm_square_receipt_actions_update_own on public.crm_square_receipt_actions for update to authenticated
 using((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2')
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
create or replace function public.crm_square_checkouts_owner_guard()
returns trigger language plpgsql set search_path=public as $$
declare matched bigint;
begin
 if new.user_id is distinct from auth.uid() then raise exception 'square_checkout_owner_mismatch'; end if;
 if coalesce((select auth.jwt())->>'aal','aal1') <> 'aal2' then raise exception 'square_mfa_required'; end if;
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
create or replace function public.crm_square_complete_checkout(p_checkout_id uuid,p_payment_id text,p_receipt_url text,p_paid_at timestamptz)
returns boolean language plpgsql set search_path=public as $$
declare c public.crm_square_checkouts%rowtype; affected bigint;
begin
 if coalesce((select auth.jwt())->>'aal','aal1') <> 'aal2' then raise exception 'square_mfa_required'; end if;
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
