-- ============================================================
-- EL LIBRO — seed: company, dimensions, ILLUSTRATIVE chart of
-- accounts, open periods. PREPARED, NOT APPLIED.
-- Apply AFTER schema + functions.
--
-- OPEN DECISIONS (Miguel / CPA — NOT decided by this file):
--  * The chart below mirrors the local build's illustrative codes
--    (Dixie's examples). The definitive CoA + Schedule C mapping
--    is the CPA's call.
--  * Opening balances are NOT seeded here: the book starts on
--    Jan 1 of the current fiscal year with the accountant's last
--    balance, entered as ONE submitted opening_balance entry with
--    external id 'OPENING-<year>' — never invented zeros.
--  * frozen_period_poster: recommended only the external
--    accountant, or Miguel with double approval.
-- ============================================================

insert into ledger.company (legal_name, currency)
values ('Island City Transit', 'USD')
on conflict do nothing;

insert into ledger.dimension_value (code, label) values
  ('transport', 'Transport · Island City Transit'),
  ('medical',   'Medical · NEMT'),
  ('tax',       'Taxes · Brakha Group Tax Services')
on conflict (code) do nothing;

-- Illustrative chart (codes as in the local build's lib/libro/seed.ts)
insert into ledger.account (company_id, code, name, root_type, account_type, dimension_unit, schedule_c_line, is_1099_payable)
select c.id, v.code, v.name, v.root_type, v.account_type, v.unit, v.sc_line, v.is1099
  from ledger.company c
  cross join (values
    ('1100','Cash','asset','cash','transport',null,false),
    ('1110','Citibank ·2144','asset','bank','transport',null,false),
    ('1111','PayPal','asset','bank','transport',null,false),
    ('1112','Business Checking ·7780','asset','bank','medical',null,false),
    ('1113','Brakha Checking ·3310','asset','bank','tax',null,false),
    ('1999','Bridge account — Internal transfers','asset','temporary','none',null,false),
    ('2100','Visa Business','liability','credit_card','transport',null,false),
    ('2101','Amex ·3005','liability','credit_card','medical',null,false),
    ('2200','Sales tax payable','liability','tax','none',null,false),
    ('3100','Equity · Opening balance & contributions','equity','equity','none',null,false),
    ('3200','Equity · Owner draws','equity','owner_draws','none',null,false),
    ('3300','Retained earnings','equity','equity','none',null,false),
    ('4100','Income · Transport','income','income','transport','Line 1',false),
    ('4110','Income · Medical NEMT','income','income','medical','Line 1',false),
    ('4120','Income · Tax services','income','income','tax','Line 1',false),
    ('5100','Fees & commissions','expense','expense','none','Line 10',false),
    ('5200','Medical service cost','expense','expense','medical',null,false),
    ('5300','Fuel','expense','expense','none','Line 44',false),
    ('5320','Tolls','expense','expense','none','Line 44',false),
    ('5330','GPS','expense','expense','none',null,false),
    ('5340','Equipment','expense','expense','none','Line 22',false),
    ('5350','Repair','expense','expense','none','Line 21',false),
    ('5360','Maintenance','expense','expense','none',null,false),
    ('5370','Oil change','expense','expense','none',null,false),
    ('5380','Software & office','expense','expense','none','Line 18',false),
    ('5390','Vehicle','expense','expense','none','Line 44',false),
    ('5900','Interest & financial charges','expense','expense','none',null,false),
    ('5950','Reconciliation differences','expense','expense','none',null,false),
    ('5990','Other expenses','expense','expense','none',null,false)
  ) as v(code, name, root_type, account_type, unit, sc_line, is1099)
on conflict (company_id, code) do nothing;

update ledger.account set is_contra = true where code = '3200';

-- Open monthly periods for the current fiscal year (close flow seals them).
insert into ledger.accounting_period (company_id, period_type, starts_on, ends_on, status)
select c.id, 'month', d::date, (d + interval '1 month - 1 day')::date, 'open'
  from ledger.company c
  cross join generate_series(date '2026-01-01', date '2026-12-01', interval '1 month') as d
on conflict do nothing;

insert into ledger.accounts_frozen_till (company_id, frozen_till)
select id, date '2025-12-31' from ledger.company
on conflict (company_id) do nothing;
