import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const base = readFileSync(new URL("../supabase/migrations/20261129010000_claris_square_customer_payments.sql", import.meta.url), "utf8")
const hardening = readFileSync(new URL("../supabase/migrations/20261129020000_claris_square_payment_security.sql", import.meta.url), "utf8")

test("payment ledger is protected by row-level security and owner-scoped reads", () => {
  assert.match(base, /alter table public\.crm_square_payments enable row level security/i)
  assert.match(base, /create policy crm_square_payments_select_own[\s\S]*?for select to authenticated using \(\(select auth\.uid\(\)\) = user_id\)/i)
})

test("authenticated browser role cannot write payment rows or provider state", () => {
  assert.match(hardening, /revoke all on table public\.crm_square_payments from anon, authenticated/i)
  assert.match(hardening, /grant select on table public\.crm_square_payments to authenticated/i)
  assert.doesNotMatch(hardening, /create policy[\s\S]{0,160}for (insert|update|delete)[\s\S]{0,160}crm_square_payments/i)
  assert.match(hardening, /drop policy if exists crm_square_payments_insert_own/i)
  assert.match(hardening, /drop policy if exists crm_square_payments_update_own/i)
  assert.match(hardening, /grant all on table public\.crm_square_payments to service_role/i)
})

test("payment client and reservation references enforce matching tenant ownership", () => {
  assert.match(hardening, /foreign key \(client_id, user_id\)[\s\S]*?references public\.crm_clients \(id, user_id\)/i)
  assert.match(hardening, /foreign key \(reservation_id, user_id\)[\s\S]*?references public\.crm_reservations \(id, user_id\)/i)
})

test("cash change and tender values are consistent and non-negative", () => {
  assert.match(hardening, /cash_tendered_minor >= 0/i)
  assert.match(hardening, /cash_change_minor >= 0/i)
  assert.match(hardening, /cash_change_minor = cash_tendered_minor - amount_minor/i)
})

test("updated_at is maintained by a database trigger", () => {
  assert.match(hardening, /create or replace function public\.crm_square_payments_touch_updated_at/i)
  assert.match(hardening, /create trigger crm_square_payments_touch_updated_at[\s\S]*?before update on public\.crm_square_payments/i)
})

test("payment persistence comments prohibit card credentials and raw provider payloads", () => {
  assert.match(hardening, /Never store PAN, CVV, raw card data, or OAuth tokens/i)
  assert.match(hardening, /Allowlisted, non-sensitive source fields only/i)
  assert.match(hardening, /Allowlisted, non-sensitive Square response fields only/i)
})
