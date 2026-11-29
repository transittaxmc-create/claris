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
