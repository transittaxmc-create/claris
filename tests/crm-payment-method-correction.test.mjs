import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const reservations = readFileSync(new URL("../components/copiloto/crm/reservas.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/crm/reservations/[id]/payment-method/route.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/proposals/20261130_payment_method_correction.sql", import.meta.url), "utf8")
const workflow = readFileSync(new URL("../.github/workflows/crm-push-tests.yml", import.meta.url), "utf8")

test("today completed jobs are a dedicated searchable return path", () => {
  assert.match(reservations, /TODAY'S COMPLETED JOBS/)
  assert.match(reservations, /r\.status === "Completed"/)
  assert.match(reservations, /r\.serviceDate.*today/)
  assert.match(reservations, /r\.paidAt.*today/)
  assert.match(reservations, /todayCompleted\.map\(row\)/)
  assert.match(reservations, /ctx\.openReservation\(r\.id, "reservations"\)/)
})

test("paid completed trips expose a reason-required correction and visible audit history", () => {
  assert.match(reservations, /CORRECT PAYMENT METHOD/)
  assert.match(reservations, /Reason for correction/)
  assert.match(reservations, /paymentCorrectionReason\.trim\(\)\.length < 5/)
  assert.match(reservations, /CORRECTION HISTORY/)
  assert.match(reservations, /entry\.previous_method/)
  assert.match(reservations, /entry\.new_method/)
  assert.match(reservations, /entry\.actor_user_id/)
  assert.match(reservations, /entry\.changed_at/)
  assert.match(reservations, /Existing receipt snapshots remain unchanged/)
})

test("payment correction API authenticates and never trusts owner or actor ids from the browser", () => {
  assert.match(route, /supabase\.auth\.getClaims\(\)/)
  assert.match(route, /supabase\.rpc\("crm_correct_trip_payment_method"/)
  assert.match(route, /p_expected_old_method/)
  assert.match(route, /p_new_method/)
  assert.match(route, /p_reason/)
  assert.doesNotMatch(route, /body\.(userId|user_id|actorId|actor_id)/)
  assert.doesNotMatch(route, /crmSupabaseAdmin|service_role/i)
  assert.match(route, /payment_audit_storage_not_ready/)
  assert.match(route, /status: 409/)
})

test("database correction is atomic, owner-scoped and append-only", () => {
  assert.match(migration, /security definer/i)
  assert.match(migration, /auth\.uid\(\)/)
  assert.match(migration, /user_id = v_actor/)
  assert.match(migration, /status = 'Completed'/)
  assert.match(migration, /paid is true/)
  assert.match(migration, /coalesce\(payment_method, ''\) = coalesce\(p_expected_old_method, ''\)/)
  assert.match(migration, /insert into public\.crm_payment_method_audit/)
  assert.match(migration, /before update or delete/i)
  assert.match(migration, /for select to authenticated/)
  assert.match(migration, /grant execute on function public\.crm_correct_trip_payment_method.*to authenticated/i)
  assert.match(migration, /REVIEW-ONLY PROPOSAL/)
  assert.doesNotMatch(migration, /crm_trip_receipts/)
})

test("workflow runs source assertions and disposable PostgreSQL payment-audit integration", () => {
  assert.match(workflow, /crm-payment-method-correction\.test\.mjs/)
  assert.match(workflow, /payment-method-audit-postgres-integration/)
  assert.match(workflow, /crm-payment-method-correction-postgres\.integration\.sql/)
})
