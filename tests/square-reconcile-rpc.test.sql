-- Execute only against the disposable CI PostgreSQL service.
insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

insert into public.crm_reservations (id, user_id, paid, status, pay_ref)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', false, 'Reserved', null),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', false, 'Reserved', null),
  ('99999999-9999-4999-8999-999999999999', '11111111-1111-4111-8111-111111111111', true, 'Completed', 'preexisting-payment-ref');

insert into public.crm_square_payments (
  id, user_id, reservation_id, status, amount_minor, currency,
  payment_method, cash_tendered_minor, cash_change_minor, receipt_choice
) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 3500, 'USD', 'cash', 4000, 500, 'none'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '11111111-1111-4111-8111-111111111111',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'pending', 2200, 'USD', 'cash', 2500, 300, 'none'),
  ('88888888-8888-4888-8888-888888888888', '11111111-1111-4111-8111-111111111111',
   '99999999-9999-4999-8999-999999999999', 'pending', 1200, 'USD', 'cash', 1500, 300, 'none');

set request.jwt.claim.role = 'service_role';

do $$
declare
  v_result record;
  v_snapshot jsonb := '{"status":"COMPLETED","updated_at":"2026-11-29T12:00:00Z","amount_minor":3500,"currency":"USD","source_type":"CASH","cash_change_minor":500}'::jsonb;
begin
  select * into v_result
    from public.crm_square_reconcile_payment(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'pending',
      null,
      'sq-payment-1',
      'completed',
      500,
      v_snapshot
    );
  if v_result.outcome <> 'applied' or v_result.reservation_updated is distinct from true then
    raise exception 'initial reconciliation failed: %, %', v_result.outcome, v_result.reservation_updated;
  end if;
end
$$;

do $$
declare
  v_payment public.crm_square_payments%rowtype;
  v_reservation public.crm_reservations%rowtype;
begin
  select * into v_payment from public.crm_square_payments
   where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  select * into v_reservation from public.crm_reservations
   where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if v_payment.status <> 'completed' or v_payment.square_payment_id <> 'sq-payment-1' then
    raise exception 'payment ledger was not committed';
  end if;
  if not v_reservation.paid or v_reservation.pay_ref <> 'sq-payment-1'
     or v_reservation.payment_method <> 'Efectivo'
     or v_reservation.cash_tendered <> 40
     or v_reservation.cash_change <> 5 then
    raise exception 'reservation was not atomically reconciled';
  end if;
end
$$;

-- A retry after an already-applied completed event must be idempotent and
-- continue to repair the reservation side if needed.
do $$
declare
  v_result record;
  v_snapshot jsonb := '{"status":"COMPLETED","updated_at":"2026-11-29T12:00:00Z","amount_minor":3500,"currency":"USD","source_type":"CASH","cash_change_minor":500}'::jsonb;
begin
  select * into v_result
    from public.crm_square_reconcile_payment(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'completed',
      v_snapshot,
      'sq-payment-1',
      'completed',
      500,
      v_snapshot
    );
  if v_result.outcome <> 'applied' then
    raise exception 'idempotent retry failed: %', v_result.outcome;
  end if;
end
$$;

-- A stale caller with a different desired status must lose the compare-and-swap.
do $$
declare
  v_result record;
begin
  select * into v_result
    from public.crm_square_reconcile_payment(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'pending',
      null,
      'sq-payment-1',
      'approved',
      500,
      '{}'::jsonb
    );
  if v_result.outcome not in ('race','stale') then
    raise exception 'stale compare-and-swap was not rejected: %', v_result.outcome;
  end if;
end
$$;


-- The database RPC independently rejects terminal-state downgrades even if a
-- privileged caller supplies the current snapshot and bypasses route helpers.
do $test$
declare
  v_result record;
begin
  select * into v_result
    from public.crm_square_reconcile_payment(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'completed',
      '{"status":"COMPLETED","updated_at":"2026-11-29T12:00:00Z","amount_minor":3500,"currency":"USD","source_type":"CASH","cash_change_minor":500}'::jsonb,
      'sq-payment-1',
      'approved',
      500,
      '{"status":"APPROVED"}'::jsonb
    );
  if v_result.outcome <> 'stale' then
    raise exception 'terminal payment downgrade was not rejected: %', v_result.outcome;
  end if;
end
$test$;

-- A completed Square payment must surface a permanent conflict when its
-- reservation is already paid using a different payment reference.
do $conflict$
declare
  v_result record;
  v_payment public.crm_square_payments%rowtype;
  v_reservation public.crm_reservations%rowtype;
  v_snapshot jsonb := '{"status":"COMPLETED","updated_at":"2026-11-29T12:02:00Z","amount_minor":1200,"currency":"USD","source_type":"CASH","cash_change_minor":300}'::jsonb;
begin
  select * into v_result
    from public.crm_square_reconcile_payment(
      '11111111-1111-4111-8111-111111111111',
      '88888888-8888-4888-8888-888888888888',
      'pending',
      null,
      'sq-payment-conflict',
      'completed',
      300,
      v_snapshot
    );
  if v_result.outcome <> 'reservation_payment_conflict'
     or v_result.reservation_updated is distinct from false then
    raise exception 'reservation payment conflict was not surfaced: %, %', v_result.outcome, v_result.reservation_updated;
  end if;
  select * into v_payment from public.crm_square_payments
   where id = '88888888-8888-4888-8888-888888888888';
  select * into v_reservation from public.crm_reservations
   where id = '99999999-9999-4999-8999-999999999999';
  if v_payment.status <> 'completed' or v_payment.square_payment_id <> 'sq-payment-conflict' then
    raise exception 'verified Square payment completion was not retained in ledger';
  end if;
  if v_reservation.pay_ref <> 'preexisting-payment-ref' or not v_reservation.paid then
    raise exception 'preexisting reservation payment reference was overwritten';
  end if;
end
$conflict$;

-- A different CRM user cannot address another owner's ledger row.
do $$
declare
  v_result record;
begin
  select * into v_result
    from public.crm_square_reconcile_payment(
      '22222222-2222-4222-8222-222222222222',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'completed',
      null,
      'sq-payment-1',
      'completed',
      500,
      '{}'::jsonb
    );
  if v_result.outcome <> 'not_found' then
    raise exception 'cross-tenant reconciliation was not rejected: %', v_result.outcome;
  end if;
end
$$;

-- Prove the two writes roll back together if the reservation write fails.
create or replace function public.square_test_fail_reservation_update()
returns trigger
language plpgsql
as $$
begin
  if new.id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' then
    raise exception 'synthetic_reservation_failure';
  end if;
  return new;
end
$$;

create trigger square_test_fail_reservation_update
before update on public.crm_reservations
for each row execute function public.square_test_fail_reservation_update();

do $$
declare
  v_snapshot jsonb := '{"status":"COMPLETED","updated_at":"2026-11-29T12:01:00Z","amount_minor":2200,"currency":"USD","source_type":"CASH","cash_change_minor":300}'::jsonb;
begin
  begin
    perform * from public.crm_square_reconcile_payment(
      '11111111-1111-4111-8111-111111111111',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'pending',
      null,
      'sq-payment-2',
      'completed',
      300,
      v_snapshot
    );
    raise exception 'expected synthetic reservation failure did not occur';
  exception when others then
    if sqlerrm = 'expected synthetic reservation failure did not occur' then
      raise;
    end if;
    if sqlerrm <> 'synthetic_reservation_failure' then
      raise;
    end if;
  end;
end
$$;

drop trigger square_test_fail_reservation_update on public.crm_reservations;
drop function public.square_test_fail_reservation_update();

do $$
declare
  v_payment public.crm_square_payments%rowtype;
  v_reservation public.crm_reservations%rowtype;
begin
  select * into v_payment from public.crm_square_payments
   where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  select * into v_reservation from public.crm_reservations
   where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  if v_payment.status <> 'pending' or v_payment.square_payment_id is not null then
    raise exception 'payment ledger did not roll back with failed reservation update';
  end if;
  if v_reservation.paid then
    raise exception 'reservation unexpectedly marked paid after forced failure';
  end if;
end
$$;

-- Authenticated/anon callers cannot execute the service-only RPC.
do $$
begin
  if has_function_privilege('authenticated', 'public.crm_square_reconcile_payment(uuid,uuid,text,jsonb,text,text,bigint,jsonb)', 'EXECUTE') then
    raise exception 'authenticated role unexpectedly has RPC execute';
  end if;
  if has_function_privilege('anon', 'public.crm_square_reconcile_payment(uuid,uuid,text,jsonb,text,text,bigint,jsonb)', 'EXECUTE') then
    raise exception 'anon role unexpectedly has RPC execute';
  end if;
  if not has_function_privilege('service_role', 'public.crm_square_reconcile_payment(uuid,uuid,text,jsonb,text,text,bigint,jsonb)', 'EXECUTE') then
    raise exception 'service_role is missing RPC execute';
  end if;
end
$$;

set request.jwt.claim.role = 'authenticated';
do $$
declare
  v_snapshot jsonb := '{"status":"COMPLETED"}'::jsonb;
begin
  begin
    perform * from public.crm_square_reconcile_payment(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'completed',
      v_snapshot,
      'sq-payment-1',
      'completed',
      500,
      v_snapshot
    );
    raise exception 'expected service_role guard did not occur';
  exception when others then
    if sqlerrm = 'expected service_role guard did not occur' then
      raise;
    end if;
    if sqlerrm <> 'service_role_required' then
      raise;
    end if;
  end;
end
$$;

reset request.jwt.claim.role;
