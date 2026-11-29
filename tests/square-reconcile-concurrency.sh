#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
insert into public.crm_reservations (id, user_id, paid, status)
values ('ffffffff-ffff-4fff-8fff-ffffffffffff',
        '11111111-1111-4111-8111-111111111111', false, 'Reserved');

insert into public.crm_square_payments (
  id, user_id, reservation_id, status, amount_minor, currency,
  payment_method, cash_tendered_minor, cash_change_minor, receipt_choice
) values (
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  '11111111-1111-4111-8111-111111111111',
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  'pending', 1800, 'USD', 'cash', 2000, 200, 'none'
);

create or replace function public.square_test_pause_concurrent_payment()
returns trigger
language plpgsql
as $pause$
begin
  if old.id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
     and new.status = 'completed' then
    perform pg_catalog.pg_sleep(3);
  end if;
  return new;
end
$pause$;

create trigger square_test_pause_concurrent_payment
before update on public.crm_square_payments
for each row execute function public.square_test_pause_concurrent_payment();
SQL

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"; psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "drop trigger if exists square_test_pause_concurrent_payment on public.crm_square_payments; drop function if exists public.square_test_pause_concurrent_payment();" >/dev/null' EXIT

snapshot='{"status":"COMPLETED","updated_at":"2026-11-29T12:05:00Z","amount_minor":1800,"currency":"USD","source_type":"CASH","cash_change_minor":200}'

# Session A acquires the ledger row lock and pauses inside its update trigger.
psql "$DATABASE_URL" -X -A -t -q -v ON_ERROR_STOP=1 -c "
  set request.jwt.claim.role = 'service_role';
  select outcome from public.crm_square_reconcile_payment(
    '11111111-1111-4111-8111-111111111111',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'pending', null, 'sq-concurrent-payment',
    'completed', 200, '$snapshot'::jsonb
  );" >"$tmpdir/session-a.out" &
pid_a=$!

# Session B starts while A holds FOR UPDATE. It presents the same old snapshot
# but attempts a lower state; after waiting it must observe A's committed state.
sleep 0.6
psql "$DATABASE_URL" -X -A -t -q -v ON_ERROR_STOP=1 -c "
  set request.jwt.claim.role = 'service_role';
  select outcome from public.crm_square_reconcile_payment(
    '11111111-1111-4111-8111-111111111111',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'pending', null, 'sq-concurrent-payment',
    'approved', 200, jsonb_build_object('status', 'APPROVED')
  );" >"$tmpdir/session-b.out"

wait "$pid_a"
a="$(tr -d '[:space:]' <"$tmpdir/session-a.out")"
b="$(tr -d '[:space:]' <"$tmpdir/session-b.out")"
[[ "$a" == "applied" ]] || { echo "Session A expected applied, got: $a"; exit 1; }
[[ "$b" == "stale" ]] || { echo "Session B expected stale after lock wait, got: $b"; exit 1; }

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
do $verify$
declare
  v_payment public.crm_square_payments%rowtype;
  v_reservation public.crm_reservations%rowtype;
begin
  select * into v_payment from public.crm_square_payments
   where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  select * into v_reservation from public.crm_reservations
   where id = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  if v_payment.status <> 'completed'
     or v_payment.square_payment_id <> 'sq-concurrent-payment' then
    raise exception 'concurrent handlers left an unexpected payment state: %', v_payment.status;
  end if;
  if not v_reservation.paid
     or v_reservation.pay_ref <> 'sq-concurrent-payment' then
    raise exception 'concurrent handlers left reservation and ledger inconsistent';
  end if;
end
$verify$;
SQL

echo "Concurrent reconciliation passed: A=applied, B=stale; ledger and reservation consistent."
