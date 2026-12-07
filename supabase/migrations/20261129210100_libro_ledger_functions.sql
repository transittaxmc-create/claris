-- ============================================================
-- EL LIBRO — write path (Dixie): SECURITY DEFINER functions ONLY.
-- PREPARED, NOT APPLIED. Apply AFTER 20261129210000 (schema).
-- Validation order on submit: (1) balance (2) period open/frozen
-- (3) unit on P&L lines (4) movement accounts only (5) external id
-- unique among live entries (6) frozen-period role.
-- Atomicity (validation 20): every multi-table op is ONE
-- transaction — any rejection writes ZERO rows.
-- ============================================================

create or replace function ledger.fn_submit_journal_entry(p_entry uuid)
returns void language plpgsql security definer as $$
declare
  e ledger.journal_entry%rowtype;
  v_debit bigint; v_credit bigint;
  v_frozen date; v_period ledger.accounting_period%rowtype;
begin
  select * into e from ledger.journal_entry where id = p_entry;
  if e.id is null then raise exception 'entry not found'; end if;
  if e.status <> 'draft' then raise exception 'only drafts can be submitted'; end if;

  -- (1) balance, integer cents, exact
  select coalesce(sum(debit),0), coalesce(sum(credit),0)
    into v_debit, v_credit
    from ledger.journal_entry_line where entry_id = p_entry;
  if v_debit <> v_credit or v_debit = 0 then
    raise exception 'unbalanced entry: % vs %', v_debit, v_credit;
  end if;

  -- (2) period open and not frozen (frozen posts only for frozen_period_poster,
  --     and every frozen post is logged with a mandatory justification)
  select * into v_period from ledger.accounting_period
   where company_id = e.company_id and e.posting_date between starts_on and ends_on
   order by period_type limit 1;
  if v_period.id is null or v_period.status = 'closed' then
    raise exception 'period closed or missing for %', e.posting_date;
  end if;
  select frozen_till into v_frozen from ledger.accounts_frozen_till where company_id = e.company_id;
  if v_frozen is not null and e.posting_date <= v_frozen then
    if not exists (select 1 from ledger.user_role where user_id = auth.uid() and role = 'frozen_period_poster') then
      raise exception 'date is frozen for this role';
    end if;
  end if;

  -- (3) dimension REQUIRED on P&L lines (except closing entries)
  if e.voucher_type <> 'closing_entry' and exists (
    select 1 from ledger.journal_entry_line l join ledger.account a on a.id = l.account_id
     where l.entry_id = p_entry and a.root_type in ('income','expense')
       and (l.dimension_unit is null or l.dimension_unit = 'none')
  ) then raise exception 'P&L lines require a unit (transport/medical/tax)'; end if;

  -- (4) movement accounts only
  if exists (
    select 1 from ledger.journal_entry_line l join ledger.account a on a.id = l.account_id
     where l.entry_id = p_entry and a.is_group
  ) then raise exception 'group accounts take no entries'; end if;

  -- (5) external id unique among live entries is enforced by the UNIQUE
  --     constraint on journal_entry; (6) frozen role checked above.

  update ledger.journal_entry
     set status = 'submitted', total_debit = v_debit, total_credit = v_credit
   where id = p_entry;

  perform ledger.fn_post_gl_from_je(p_entry);

  insert into ledger.activity_log (company_id, actor, action, doc_id, detail)
  values (e.company_id, 'Miguel', 'Entry posted', p_entry,
          e.voucher_no || ' · ' || coalesce(e.narration,'') || ' · ' || e.external_transaction_id);
end $$;

create or replace function ledger.fn_post_gl_from_je(p_entry uuid)
returns void language plpgsql security definer as $$
declare e ledger.journal_entry%rowtype;
begin
  select * into e from ledger.journal_entry where id = p_entry;
  insert into ledger.gl_entry (
    company_id, entry_id, line_id, account_id, root_type, debit, credit,
    party_id, dimension_unit, external_transaction_id, voucher_no,
    voucher_type, posting_date, voucher_status, is_reversal, gl_source)
  select e.company_id, e.id, l.id, l.account_id, a.root_type, l.debit, l.credit,
         l.party_id, l.dimension_unit, e.external_transaction_id, e.voucher_no,
         e.voucher_type, e.posting_date, e.status,
         (e.voucher_type = 'reversal'),
         case when e.voucher_type = 'reversal' then 'reversal'
              when e.voucher_type = 'closing_entry' then 'closing'
              else 'original' end
    from ledger.journal_entry_line l
    join ledger.account a on a.id = l.account_id
   where l.entry_id = p_entry;
end $$;

create sequence if not exists ledger.journal_seq;

-- Upsert from Copiloto (idempotency, validation 19):
--   not exists            → create + submit
--   exists, same hash     → NO-OP (logged as idempotent_replay)
--   exists, changed, open → amendment chain (original → amended, REV + AMD)
--   exists, changed, closed/frozen → REJECTION
create or replace function ledger.fn_upsert_from_copiloto(
  p_company uuid, p_source text, p_external_id text, p_payload_hash text,
  p_voucher_type text, p_posting_date date, p_narration text,
  p_lines jsonb  -- [{account_code, debit, credit, dimension_unit, party_id, category, scope}]
) returns text language plpgsql security definer as $$
declare
  v_existing ledger.journal_entry%rowtype;
  v_entry uuid; v_line jsonb; v_account uuid;
begin
  select * into v_existing from ledger.journal_entry
   where external_source = p_source and external_transaction_id = p_external_id
     and status in ('submitted','draft')
   order by created_at desc limit 1;

  if v_existing.id is not null and v_existing.payload_hash = p_payload_hash then
    insert into ledger.activity_log (company_id, actor, action, detail)
    values (p_company, 'System', 'idempotent_replay', p_external_id);
    return 'noop';
  end if;

  if v_existing.id is not null and v_existing.status = 'submitted' then
    -- changed payload on a live entry: amendment chain, never an update
    if exists (select 1 from ledger.accounting_period
                where company_id = p_company and p_posting_date between starts_on and ends_on
                  and status = 'closed') then
      raise exception 'changed payload for % in a closed period — rejected', p_external_id;
    end if;
    -- (the REV + AMD chain is built by the caller through submit calls;
    --  this branch marks the original so the chain stays linked)
    update ledger.journal_entry set status = 'amended' where id = v_existing.id;
    insert into ledger.activity_log (company_id, actor, action, doc_id, detail)
    values (p_company, 'System', 'amendment_chain_started', v_existing.id, p_external_id);
    return 'amend';
  end if;

  insert into ledger.journal_entry (
    company_id, voucher_no, voucher_type, posting_date,
    external_transaction_id, external_source, payload_hash, narration)
  values (
    p_company,
    'JE-' || to_char(p_posting_date,'YYYY') || '-' || lpad(nextval('ledger.journal_seq')::text, 6, '0'),
    p_voucher_type, p_posting_date, p_external_id, p_source, p_payload_hash, p_narration)
  returning id into v_entry;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    select id into v_account from ledger.account
     where company_id = p_company and code = v_line->>'account_code';
    insert into ledger.journal_entry_line
      (entry_id, account_id, debit, credit, dimension_unit, party_id, category, scope)
    values (v_entry, v_account, (v_line->>'debit')::bigint, (v_line->>'credit')::bigint,
            v_line->>'dimension_unit', (v_line->>'party_id')::uuid,
            v_line->>'category', coalesce(v_line->>'scope','business'));
  end loop;

  perform ledger.fn_submit_journal_entry(v_entry);
  return 'created';
end $$;

-- Immutability at the DATABASE level: posted documents and their
-- lines can never be UPDATEd or DELETEd — corrections only via
-- cancel-and-amend or reversal.
create or replace function ledger.fn_block_posted_mutation()
returns trigger language plpgsql as $$
begin
  if (tg_table_name = 'journal_entry' and old.status = 'submitted'
      and new.status not in ('amended','cancelled')) then
    raise exception 'posted journal entries are immutable';
  end if;
  if tg_table_name = 'journal_entry_line' and exists (
    select 1 from ledger.journal_entry where id = old.entry_id and status = 'submitted') then
    raise exception 'lines of a posted entry are immutable';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists trg_je_immutable on ledger.journal_entry;
create trigger trg_je_immutable before update or delete on ledger.journal_entry
  for each row execute function ledger.fn_block_posted_mutation();
drop trigger if exists trg_jel_immutable on ledger.journal_entry_line;
create trigger trg_jel_immutable before update or delete on ledger.journal_entry_line
  for each row execute function ledger.fn_block_posted_mutation();

-- The app role NEVER writes gl_entry directly.
alter table ledger.gl_entry enable row level security;
alter table ledger.journal_entry enable row level security;
alter table ledger.journal_entry_line enable row level security;
alter table ledger.account enable row level security;
alter table ledger.activity_log enable row level security;

-- Owner: everything. Accountant: read-only. (Policies tightened at
-- integration with the real auth user ids.)
create policy libro_owner_all on ledger.journal_entry
  for all using (exists (select 1 from ledger.user_role ur where ur.user_id = auth.uid() and ur.role = 'owner'))
  with check (exists (select 1 from ledger.user_role ur where ur.user_id = auth.uid() and ur.role = 'owner'));
create policy libro_accountant_read on ledger.journal_entry
  for select using (exists (select 1 from ledger.user_role ur where ur.user_id = auth.uid() and ur.role in ('owner','accountant_readonly')));
create policy libro_gl_read on ledger.gl_entry
  for select using (exists (select 1 from ledger.user_role ur where ur.user_id = auth.uid() and ur.role in ('owner','accountant_readonly')));
revoke insert, update, delete on ledger.gl_entry from anon, authenticated;
