-- Square payment security hardening for Claris.
-- This migration is staged for review only. Do NOT apply it to a live database
-- until the CRM migration review and Sandbox integration tests are approved.
--
-- Trust boundary:
--   * authenticated clients may read only their own payment ledger rows.
--   * only the trusted server-side integration (service_role) may create or
--     mutate payment records and Square status/response fields.
--   * never persist PAN, CVV, OAuth access/refresh tokens, or raw card data.

-- Composite unique keys let payment references prove tenant ownership at the
-- database boundary, not merely that a referenced UUID exists.
create unique index if not exists crm_reservations_id_user_uidx
  on public.crm_reservations (id, user_id);

alter table public.crm_square_payments
  drop constraint if exists crm_square_payments_client_id_fkey,
  drop constraint if exists crm_square_payments_reservation_id_fkey;

alter table public.crm_square_payments
  add constraint crm_square_payments_client_owner_fk
    foreign key (client_id, user_id)
    references public.crm_clients (id, user_id)
    on delete set null (client_id),
  add constraint crm_square_payments_reservation_owner_fk
    foreign key (reservation_id, user_id)
    references public.crm_reservations (id, user_id)
    on delete set null (reservation_id);

-- Cash metadata must be internally consistent. These fields are optional for
-- non-cash tenders and never contain cardholder data.
alter table public.crm_square_payments
  add constraint crm_square_payments_cash_values_nonnegative
    check (
      (cash_tendered_minor is null or cash_tendered_minor >= 0)
      and (cash_change_minor is null or cash_change_minor >= 0)
    ),
  add constraint crm_square_payments_cash_tender_consistent
    check (
      (cash_tendered_minor is null and cash_change_minor is null)
      or (
        payment_method = 'cash'
        and cash_tendered_minor is not null
        and cash_change_minor is not null
        and cash_tendered_minor >= amount_minor
        and cash_change_minor = cash_tendered_minor - amount_minor
      )
    );

-- The browser must never be able to manufacture a successful payment by
-- inserting/updating status, Square IDs, or provider response fields.
drop policy if exists crm_square_payments_insert_own on public.crm_square_payments;
drop policy if exists crm_square_payments_update_own on public.crm_square_payments;
drop policy if exists crm_square_payments_delete_own on public.crm_square_payments;

revoke all on table public.crm_square_payments from anon, authenticated;
grant select on table public.crm_square_payments to authenticated;
grant all on table public.crm_square_payments to service_role;

-- Keep updated_at reliable for server-side writes.
create or replace function public.crm_square_payments_touch_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.crm_square_payments_touch_updated_at() from public, anon, authenticated;

drop trigger if exists crm_square_payments_touch_updated_at on public.crm_square_payments;
create trigger crm_square_payments_touch_updated_at
before update on public.crm_square_payments
for each row execute function public.crm_square_payments_touch_updated_at();

comment on table public.crm_square_payments is
  'Server-managed Claris payment ledger. Authenticated users can read only their own rows; only trusted server code can write. Store references and allowlisted metadata only. Never store PAN, CVV, raw card data, or OAuth tokens.';
comment on column public.crm_square_payments.source_snapshot is
  'Allowlisted, non-sensitive source fields only. Never store full client records, payment credentials, PAN, CVV, or raw provider payloads.';
comment on column public.crm_square_payments.square_response is
  'Allowlisted, non-sensitive Square response fields only. Never store access tokens, card details, PAN, CVV, or unfiltered provider payloads.';
