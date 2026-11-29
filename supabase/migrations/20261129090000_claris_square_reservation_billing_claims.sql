-- Serialize payment-vs-invoice ownership per reservation.
-- Staged for review only. The RPC is callable only by service_role.
create table if not exists public.crm_square_reservation_billing_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid not null references public.crm_reservations(id) on delete cascade,
  billing_mode text not null check (billing_mode in ('payment','invoice')),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, reservation_id),
  constraint crm_square_reservation_billing_claims_idempotency_unique unique (user_id, idempotency_key)
);

alter table public.crm_square_reservation_billing_claims enable row level security;
revoke all on table public.crm_square_reservation_billing_claims from anon, authenticated;
grant all on table public.crm_square_reservation_billing_claims to service_role;

create or replace function public.crm_square_claim_reservation_billing_mode(
  p_user_id uuid,
  p_reservation_id uuid,
  p_billing_mode text,
  p_idempotency_key text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_claim public.crm_square_reservation_billing_claims%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service_role_required';
  end if;
  if p_user_id is null or p_reservation_id is null
     or p_billing_mode not in ('payment','invoice')
     or p_idempotency_key is null or length(p_idempotency_key) < 1
     or length(p_idempotency_key) > 128 then
    raise exception 'invalid_billing_claim_arguments';
  end if;

  -- Serialize claims using the owner-matched reservation row as the lock.
  perform 1 from public.crm_reservations
   where id = p_reservation_id and user_id = p_user_id
   for update;
  if not found then
    return 'not_found';
  end if;

  insert into public.crm_square_reservation_billing_claims (
    user_id, reservation_id, billing_mode, idempotency_key
  ) values (
    p_user_id, p_reservation_id, p_billing_mode, p_idempotency_key
  ) on conflict (user_id, reservation_id) do nothing;

  select * into v_claim
    from public.crm_square_reservation_billing_claims
   where user_id = p_user_id and reservation_id = p_reservation_id
   for update;

  if v_claim.billing_mode = p_billing_mode
     and v_claim.idempotency_key = p_idempotency_key then
    return 'claimed';
  end if;
  return 'conflict';
end;
$$;

revoke all on function public.crm_square_claim_reservation_billing_mode(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.crm_square_claim_reservation_billing_mode(uuid, uuid, text, text)
  to service_role;

comment on function public.crm_square_claim_reservation_billing_mode(uuid, uuid, text, text) is
  'Service-only atomic claim that prevents a Claris reservation from being billed through both Square CreatePayment and a Square invoice order.';
