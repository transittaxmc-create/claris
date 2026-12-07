-- Run only against the disposable PostgreSQL CI database.
do $invoice_drafts$
declare
  v_rls boolean;
  v_policy_count integer;
begin
  select c.relrowsecurity into v_rls
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname = 'crm_square_invoice_drafts';
  if v_rls is distinct from true then
    raise exception 'invoice draft ledger RLS is not enabled';
  end if;

  select count(*) into v_policy_count
    from pg_policies
   where schemaname = 'public'
     and tablename = 'crm_square_invoice_drafts'
     and policyname = 'crm_square_invoice_drafts_select_own'
     and cmd = 'SELECT';
  if v_policy_count <> 1 then
    raise exception 'owner-scoped invoice draft select policy is missing';
  end if;

  if not has_table_privilege('authenticated', 'public.crm_square_invoice_drafts', 'SELECT') then
    raise exception 'authenticated role cannot read its own invoice draft rows';
  end if;
  if has_table_privilege('authenticated', 'public.crm_square_invoice_drafts', 'INSERT')
     or has_table_privilege('authenticated', 'public.crm_square_invoice_drafts', 'UPDATE')
     or has_table_privilege('authenticated', 'public.crm_square_invoice_drafts', 'DELETE') then
    raise exception 'authenticated role has unsafe invoice draft write privileges';
  end if;
  if not has_table_privilege('service_role', 'public.crm_square_invoice_drafts', 'INSERT')
     or not has_table_privilege('service_role', 'public.crm_square_invoice_drafts', 'UPDATE')
     or not has_table_privilege('service_role', 'public.crm_square_invoice_drafts', 'DELETE') then
    raise exception 'service_role is missing invoice draft ledger write privileges';
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.crm_square_invoice_drafts'::regclass
       and conname = 'crm_square_invoice_drafts_reservation_unique'
  ) then
    raise exception 'one-draft-per-owner-reservation uniqueness is missing';
  end if;
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.crm_square_invoice_drafts'::regclass
       and conname = 'crm_square_invoice_drafts_idempotency_unique'
  ) then
    raise exception 'owner-scoped idempotency uniqueness is missing';
  end if;
end
$invoice_drafts$;


set request.jwt.claim.role = 'service_role';
do $billing_claim$
declare
  v_outcome text;
begin
  select public.crm_square_claim_reservation_billing_mode(
    '11111111-1111-4111-8111-111111111111',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'payment',
    'payment-attempt-claim-1'
  ) into v_outcome;
  if v_outcome <> 'claimed' then
    raise exception 'first payment billing claim failed: %', v_outcome;
  end if;

  select public.crm_square_claim_reservation_billing_mode(
    '11111111-1111-4111-8111-111111111111',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'payment',
    'payment-attempt-claim-1'
  ) into v_outcome;
  if v_outcome <> 'claimed' then
    raise exception 'idempotent billing claim retry failed: %', v_outcome;
  end if;

  select public.crm_square_claim_reservation_billing_mode(
    '11111111-1111-4111-8111-111111111111',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'invoice',
    'invoice:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) into v_outcome;
  if v_outcome <> 'conflict' then
    raise exception 'invoice mode was allowed after payment claim: %', v_outcome;
  end if;

  select public.crm_square_claim_reservation_billing_mode(
    '22222222-2222-4222-8222-222222222222',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'payment',
    'cross-tenant-claim'
  ) into v_outcome;
  if v_outcome <> 'not_found' then
    raise exception 'cross-tenant billing claim was not rejected: %', v_outcome;
  end if;

  if has_function_privilege('authenticated', 'public.crm_square_claim_reservation_billing_mode(uuid,uuid,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.crm_square_claim_reservation_billing_mode(uuid,uuid,text,text)', 'EXECUTE') then
    raise exception 'untrusted role can execute billing claim RPC';
  end if;
  if not has_function_privilege('service_role', 'public.crm_square_claim_reservation_billing_mode(uuid,uuid,text,text)', 'EXECUTE') then
    raise exception 'service_role cannot execute billing claim RPC';
  end if;
end
$billing_claim$;
reset request.jwt.claim.role;

-- Invoice-mode reservation lock: retries must be idempotent, and payment mode
-- must not be allowed after an invoice claim (even before Square invoice exists).
insert into public.crm_reservations (id, user_id, paid, status)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        '11111111-1111-4111-8111-111111111111', false, 'Completed');

set request.jwt.claim.role = 'service_role';
do $invoice_claim$
declare
  v_outcome text;
begin
  select public.crm_square_claim_reservation_billing_mode(
    '11111111-1111-4111-8111-111111111111',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'invoice',
    'invoice:cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ) into v_outcome;
  if v_outcome <> 'claimed' then
    raise exception 'initial invoice claim failed: %', v_outcome;
  end if;

  select public.crm_square_claim_reservation_billing_mode(
    '11111111-1111-4111-8111-111111111111',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'invoice',
    'invoice:cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ) into v_outcome;
  if v_outcome <> 'claimed' then
    raise exception 'invoice claim idempotent retry failed: %', v_outcome;
  end if;

  select public.crm_square_claim_reservation_billing_mode(
    '11111111-1111-4111-8111-111111111111',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'payment',
    'payment:cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ) into v_outcome;
  if v_outcome <> 'conflict' then
    raise exception 'payment mode allowed after invoice claim: %', v_outcome;
  end if;

  select public.crm_square_claim_reservation_billing_mode(
    '22222222-2222-4222-8222-222222222222',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'invoice',
    'cross-tenant-invoice-claim'
  ) into v_outcome;
  if v_outcome <> 'not_found' then
    raise exception 'cross-tenant invoice claim was not rejected: %', v_outcome;
  end if;
end
$invoice_claim$;
reset request.jwt.claim.role;
