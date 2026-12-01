-- ============================================================
-- EL LIBRO — schema `ledger` (Dixie's data design, 2026-11-29)
-- PREPARED, NOT APPLIED. Miguel applies this in the SQL Editor
-- of the CRM Supabase project (mimgwleghecseoymgdug) when he
-- gives the word. Order: schema → functions → seed.
-- ============================================================

create schema if not exists ledger;

create table if not exists ledger.company (
  id          uuid primary key default gen_random_uuid(),
  legal_name  text not null default 'Island City Transit',
  currency    text not null default 'USD', -- USD only in v1 (validation 18)
  created_at  timestamptz not null default now()
);

create table if not exists ledger.account (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references ledger.company(id),
  code            text not null,
  name            text not null,
  parent_id       uuid references ledger.account(id),
  root_type       text not null check (root_type in ('asset','liability','equity','income','expense')),
  account_type    text not null check (account_type in
                    ('bank','cash','accounts_receivable','accounts_payable','credit_card',
                     'tax','equity','owner_draws','payroll','temporary','income','expense')),
  is_group        boolean not null default false,  -- group accounts take NO entries
  is_contra       boolean not null default false,
  dimension_unit  text check (dimension_unit in ('transport','medical','tax','none')),
  schedule_c_line text,
  is_tax_account  boolean not null default false,
  is_1099_payable boolean not null default false,
  is_active       boolean not null default true,
  unique (company_id, code)
);
-- An account WITH movements can never be deleted (guarded in functions).

create table if not exists ledger.journal_entry (
  id                      uuid primary key default gen_random_uuid(),
  company_id              uuid not null references ledger.company(id),
  voucher_no              text not null,
  voucher_type            text not null check (voucher_type in
                            ('journal_entry','sales_invoice','purchase_invoice','payment_entry',
                             'square_payout','square_fee','platform_day','adjustment','depreciation',
                             'closing_entry','reversal','opening_balance','owner_draw')),
  posting_date            date not null,
  external_transaction_id text not null,
  external_source         text not null check (external_source in
                            ('copiloto_transport','copiloto_medical','copiloto_tax',
                             'square_webhook','bank_import','manual_adjustment')),
  status                  text not null default 'draft' check (status in ('draft','submitted','cancelled','amended')),
  total_debit             bigint not null default 0,  -- integer cents
  total_credit            bigint not null default 0,  -- integer cents
  dimension_unit          text check (dimension_unit in ('transport','medical','tax','mixed','none')),
  payload_hash            text,
  amended_from_id         uuid references ledger.journal_entry(id),
  cancelled_by_reversal_id uuid references ledger.journal_entry(id),
  reversal_of_id          uuid references ledger.journal_entry(id),
  reissue_of_id           uuid references ledger.journal_entry(id),
  reissue_reason          text check (reissue_reason in ('enmendada','unidad_corregida','otro')),
  narration               text,
  created_by              uuid,
  created_at              timestamptz not null default now(),
  -- Validation 19 (idempotency at the DATA level): one LIVE entry per external id.
  unique (external_source, external_transaction_id)
);

create table if not exists ledger.journal_entry_line (
  id            uuid primary key default gen_random_uuid(),
  entry_id      uuid not null references ledger.journal_entry(id) on delete cascade,
  account_id    uuid not null references ledger.account(id),
  debit         bigint not null default 0 check (debit >= 0),   -- integer cents
  credit        bigint not null default 0 check (credit >= 0),  -- integer cents
  dimension_unit text check (dimension_unit in ('transport','medical','tax','none')),
  party_id      uuid,
  party_type    text check (party_type in ('client','vendor')),
  category      text,
  scope         text not null default 'business' check (scope in ('business','personal')),
  check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))  -- debit XOR credit
);

-- gl_entry: the ONLY artifact reports read. Written ONLY by fn_post_gl_from_je.
create table if not exists ledger.gl_entry (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid not null references ledger.company(id),
  entry_id              uuid not null references ledger.journal_entry(id),
  line_id               uuid not null references ledger.journal_entry_line(id),
  account_id            uuid not null references ledger.account(id),
  root_type             text not null,
  debit                 bigint not null default 0,
  credit                bigint not null default 0,
  party_id              uuid,
  dimension_unit        text,
  external_transaction_id text not null,
  voucher_no            text not null,
  voucher_type          text not null,
  posting_date          date not null,
  voucher_status        text not null,
  is_reversal           boolean not null default false,
  gl_source             text not null default 'original' check (gl_source in ('original','reversal','closing')),
  created_at            timestamptz not null default now()
);
-- Anti-duplication guard for originals, keyed per LINE (Dixie's
-- uq_gl_external_original). It is deliberately NOT keyed per account:
-- a cross-unit transfer posts 4 lines through the bridge account 1999
-- (Dixie case 9, recommended variant), so the bridge legitimately
-- appears twice under one external_transaction_id inside ONE journal
-- entry. The JE-level UNIQUE (external_source, external_transaction_id)
-- above is the primary guarantee that a transaction posts only once.
create unique index if not exists gl_originals_unique
  on ledger.gl_entry (external_transaction_id, line_id)
  where gl_source = 'original';
create index if not exists gl_by_account_date on ledger.gl_entry (account_id, posting_date);
create index if not exists gl_by_external on ledger.gl_entry (external_transaction_id);

create table if not exists ledger.accounting_period (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references ledger.company(id),
  period_type text not null check (period_type in ('month','quarter','year')),
  starts_on   date not null,
  ends_on     date not null,
  status      text not null default 'open' check (status in ('open','closing','closed')),
  closed_by   uuid,
  closed_at   timestamptz,
  check (ends_on >= starts_on)
);

create table if not exists ledger.accounts_frozen_till (
  company_id  uuid primary key references ledger.company(id),
  frozen_till date not null
);

create table if not exists ledger.frozen_period_override_log (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references ledger.company(id),
  entry_id    uuid references ledger.journal_entry(id),
  actor       uuid,
  justification text not null,  -- mandatory
  created_at  timestamptz not null default now()
);

create table if not exists ledger.period_closing_voucher (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references ledger.company(id),
  fiscal_year int not null,
  entry_id    uuid references ledger.journal_entry(id),
  status      text not null default 'draft' check (status in ('draft','submitted')),
  unique (company_id, fiscal_year)  -- one submitted PCV per fiscal year
);

create table if not exists ledger.dimension_value (
  id    uuid primary key default gen_random_uuid(),
  code  text not null unique,  -- transport | medical | tax
  label text not null
);

create table if not exists ledger.document_version (
  id          uuid primary key default gen_random_uuid(),
  doc_table   text not null,
  doc_id      uuid not null,
  field       text not null,
  old_value   text,
  new_value   text,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);

-- Append-only audit: who, what action, on what ID, when, old → new.
create table if not exists ledger.activity_log (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid references ledger.company(id),
  actor       text not null,  -- 'Miguel' | 'System' (the system NEVER reconciles alone)
  action      text not null,
  doc_id      uuid,
  detail      text,
  old_value   text,
  new_value   text,
  created_at  timestamptz not null default now()
);

create table if not exists ledger.user_role (
  user_id uuid primary key,
  role    text not null check (role in ('owner','accountant_readonly','frozen_period_poster','system_engine'))
);

create table if not exists ledger.role_permission (
  role       text not null,
  permission text not null,
  primary key (role, permission)
);
