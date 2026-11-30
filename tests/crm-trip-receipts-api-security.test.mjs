import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/crm/receipts/route.ts", import.meta.url), "utf8")
const snapshot = readFileSync(new URL("../lib/crm/trip-receipt-snapshot.ts", import.meta.url), "utf8")
const admin = readFileSync(new URL("../lib/crm/supabase-admin.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/proposals/20261130_independent_trip_receipts.sql", import.meta.url), "utf8")

test("receipt API authenticates every read and write and derives owner from verified claims", () => {
  assert.match(route, /crmSupabaseServer\(\)/)
  assert.match(route, /auth\.getClaims\(\)/)
  assert.match(route, /claims[^\n]*sub/)
  assert.match(route, /\.eq\("user_id", session\.userId\)/)
  assert.doesNotMatch(route, /body\.userId|body\.user_id|user_id:\s*body\./)
})

test("receipt creation reads an owned reservation and never trusts a client snapshot", () => {
  assert.match(route, /from\("crm_reservations"\)[\s\S]*?\.eq\("id", reservationId\)[\s\S]*?\.eq\("user_id", session\.userId\)/)
  assert.match(route, /buildServerTripReceiptSnapshot\(reservation/)
  assert.match(route, /canonicalReceiptHash\(snapshot/)
  assert.doesNotMatch(route, /body\.snapshot|body\.snapshot_sha256/)
})

test("server writer is isolated to the dedicated CRM project and server-only key", () => {
  assert.match(route, /crmSupabaseAdmin\(\)/)
  assert.match(admin, /import "server-only"/)
  assert.match(admin, /CRM_SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(admin, /mimgwleghecseoymgdug\.supabase\.co/)
  // Reject only the legacy finance variable, not the dedicated CRM variable
  // whose name intentionally contains the same suffix.
  assert.doesNotMatch(admin, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/)
})

test("receipt history and print-request audit are owner-scoped and append-only", () => {
  assert.match(route, /export async function GET/)
  assert.match(route, /export async function POST/)
  assert.match(route, /action === "print_requested"/)
  assert.match(route, /physicalPrintConfirmed: false/)
  assert.match(migration, /crm_trip_receipts_select_own/)
  assert.match(migration, /crm_trip_receipt_deliveries_select_own/)
  assert.match(migration, /crm_trip_receipt_reject_mutation/)
  assert.match(migration, /crm_reservations_id_user_id_uq/)
  assert.match(migration, /unique \(user_id, reservation_id, receipt_version\)/)
})

test("snapshot includes tip once, freezes totals and computes a SHA-256 digest", () => {
  assert.match(snapshot, /const tip = money\(row\.tip_amount\)/)
  assert.match(snapshot, /fare \+ tolls \+ waiting\) \+ tip/)
  assert.match(snapshot, /fareAllIn/)
  assert.match(snapshot, /Object\.freeze\(/)
  assert.match(snapshot, /createHash\("sha256"\)/)
  assert.match(snapshot, /function stableJson/)
  assert.match(snapshot, /\.sort\(\(\[left\], \[right\]\) => left\.localeCompare\(right\)\)/)
  assert.match(snapshot, /canonicalReceiptContentHash/)
  assert.match(snapshot, /key !== "receiptId" && key !== "receiptVersion" && key !== "issuedAt"/)
  assert.match(route, /canonicalReceiptContentHash\(snapshotRecord\)/)
  assert.match(route, /canonicalReceiptContentHash\(racedSnapshot/)
})
