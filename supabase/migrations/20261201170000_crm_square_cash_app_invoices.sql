-- Square-hosted invoice records for Cash App Pay. SHARE_MANUALLY is used so
-- Square never emails/texts customers; Copiloto controls the approved outbox.
create table if not exists public.crm_square_invoices (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid not null,
  environment text not null check(environment in ('sandbox','production')),
  customer_id text,
  order_id text,
  invoice_id text,
  invoice_version integer,
  public_url text,
  customer_idempotency_key text not null,
  order_idempotency_key text not null,
  invoice_idempotency_key text not null,
  publish_idempotency_key text not null,
  base_amount_cents bigint not null check(base_amount_cents > 0),
  tip_cents bigint not null default 0 check(tip_cents >= 0),
  currency text not null default 'USD' check(currency='USD'),
  status text not null default 'CREATING' check(status in ('CREATING','CUSTOMER_CREATED','ORDER_CREATED','DRAFT','PUBLISHED','PAID','CANCELED','FAILED')),
  payment_id text,
  error_code text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_square_invoices_reservation_owner_fk
    foreign key(reservation_id,user_id)
    references public.crm_reservations(id,user_id)
    on delete restrict,
  unique(user_id,customer_idempotency_key),
  unique(user_id,order_idempotency_key),
  unique(user_id,invoice_idempotency_key),
  unique(user_id,publish_idempotency_key)
);
create unique index if not exists crm_square_invoices_invoice_id_uidx
  on public.crm_square_invoices(environment,invoice_id) where invoice_id is not null;
create unique index if not exists crm_square_invoices_one_active_per_reservation_uidx
  on public.crm_square_invoices(user_id,reservation_id)
  where status in ('CREATING','CUSTOMER_CREATED','ORDER_CREATED','DRAFT','PUBLISHED');
create index if not exists crm_square_invoices_owner_created_idx
  on public.crm_square_invoices(user_id,created_at desc);

alter table public.crm_square_invoices enable row level security;
revoke all on public.crm_square_invoices from anon;
grant select,insert,update on public.crm_square_invoices to authenticated;
drop policy if exists crm_square_invoices_select_own on public.crm_square_invoices;
create policy crm_square_invoices_select_own on public.crm_square_invoices for select to authenticated
 using((select auth.uid())=user_id);
drop policy if exists crm_square_invoices_insert_own on public.crm_square_invoices;
create policy crm_square_invoices_insert_own on public.crm_square_invoices for insert to authenticated
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');
drop policy if exists crm_square_invoices_update_own on public.crm_square_invoices;
create policy crm_square_invoices_update_own on public.crm_square_invoices for update to authenticated
 using((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2')
 with check((select auth.uid())=user_id and (select auth.jwt())->>'aal'='aal2');

-- Called only after Square's published invoice, order tender and Payment object
-- have all been fetched and independently verified by the authenticated server.
create or replace function public.crm_square_invoice_settle(
  p_invoice_id uuid,
  p_payment_id text,
  p_paid_at timestamptz,
  p_payment_method text,
  p_pay_via text,
  p_total_cents bigint
)
returns boolean
language plpgsql
security invoker
set search_path=public
as $sq$
declare
  i public.crm_square_invoices%rowtype;
  r public.crm_reservations%rowtype;
begin
  if coalesce((select auth.jwt())->>'aal','aal1') <> 'aal2' then raise exception 'square_mfa_required'; end if;
  if p_payment_id is null or p_payment_id='' then raise exception 'square_payment_id_required'; end if;
  if p_payment_method not in ('Cash App','Square') then raise exception 'square_invoice_payment_method_invalid'; end if;
  if p_pay_via not in ('Square Cash App Pay','Square Invoice Card') then raise exception 'square_invoice_payment_source_invalid'; end if;
  select * into i from public.crm_square_invoices
   where id=p_invoice_id and user_id=auth.uid() for update;
  if not found then raise exception 'square_invoice_not_found'; end if;
  if i.status='PAID' then
    if i.payment_id=p_payment_id then return true; end if;
    raise exception 'square_invoice_already_settled';
  end if;
  if i.status<>'PUBLISHED' then raise exception 'square_invoice_not_published'; end if;
  if p_total_cents<>(i.base_amount_cents+i.tip_cents) then raise exception 'square_invoice_amount_mismatch'; end if;
  select * into r from public.crm_reservations
   where id=i.reservation_id and user_id=i.user_id for update;
  if not found then raise exception 'square_invoice_reservation_not_found'; end if;
  if coalesce(r.paid,false) then
    if r.pay_ref=p_payment_id then
      update public.crm_square_invoices set status='PAID',payment_id=p_payment_id,paid_at=coalesce(p_paid_at,now()),updated_at=now()
       where id=i.id and user_id=i.user_id;
      return true;
    end if;
    raise exception 'square_invoice_reservation_already_paid';
  end if;
  perform set_config('app.crm_payment_source','square_api',true);
  perform set_config('app.crm_payment_reason','Square invoice payment verified against the Square Payment object',true);
  perform set_config('app.crm_payment_amount_cents',p_total_cents::text,true);
  update public.crm_reservations
     set paid=true,paid_at=coalesce(p_paid_at,now()),payment_method=p_payment_method,
         pay_via=p_pay_via,pay_ref=p_payment_id,updated_at=now()
   where id=r.id and user_id=r.user_id and (paid is null or paid=false);
  if not found then raise exception 'square_invoice_reservation_payment_conflict'; end if;
  update public.crm_square_invoices
     set status='PAID',payment_id=p_payment_id,paid_at=coalesce(p_paid_at,now()),error_code=null,updated_at=now()
   where id=i.id and user_id=i.user_id;
  return true;
end;
$sq$;
revoke all on function public.crm_square_invoice_settle(uuid,text,timestamptz,text,text,bigint) from public,anon;
grant execute on function public.crm_square_invoice_settle(uuid,text,timestamptz,text,text,bigint) to authenticated;
