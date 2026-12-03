import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8")
const owner = read("../lib/finance/require-owner.ts")
const snapshot = read("../app/api/bank/snapshot/route.ts")
const syncRequest = read("../app/api/bank/sync-request/route.ts")
const bankPublish = read("../app/api/bank/publish/route.ts")
const dataPublish = read("../app/api/data/publish/route.ts")
const dataSnapshot = read("../app/api/data/snapshot/route.ts")
const plaidLinkToken = read("../app/api/plaid/create-link-token/route.ts")
const plaidExchange = read("../app/api/plaid/exchange/route.ts")
const plaidSync = read("../app/api/plaid/sync/route.ts")
const editTx = read("../app/api/bank/edit-tx/route.ts")
const financeState = read("../app/api/finance/state/route.ts")
const financeCloud = read("../components/copiloto/finance-cloud.ts")
const entryScreen = read("../components/copiloto/entry-screen.tsx")
const app = read("../components/copiloto/copiloto-app.tsx")
const register = read("../components/copiloto/cash-flow-register.tsx")

test("owner gate uses verified CRM claims and fails closed without configuration", () => {
  assert.match(owner, /crmSupabaseServer\(\)/)
  assert.match(owner, /auth\.getClaims\(\)/)
  assert.match(owner, /claims.*sub/)
  assert.match(owner, /status: 401/)
  assert.match(owner, /status: 503/)
  assert.doesNotMatch(owner, /SUPABASE_SERVICE_ROLE_KEY/)
})

test("bank snapshot and manual bank edits require the authenticated owner", () => {
  assert.match(snapshot, /requireCrmOwner\(\)/)
  assert.match(snapshot, /Cache-Control/)
  assert.match(editTx, /requireCrmOwner\(\)/)
})

test("bank snapshot reads never trigger a Plaid sync as a fallback", () => {
  assert.ok(snapshot.includes("requireCrmOwner()"))
  assert.ok(!snapshot.includes("fromPlaid"))
  assert.ok(!snapshot.includes("/api/plaid/sync"))
  assert.ok(snapshot.includes("const blobRes = await fromBlob(since)"))
  assert.ok(snapshot.includes("const sbRes = await fromSupabase()"))
})

test("Plaid Link token creation and token exchange require the authenticated owner", () => {
  assert.match(plaidLinkToken, /requireCrmOwner\(\)/)
  assert.match(plaidExchange, /requireCrmOwner\(\)/)
})

test("bank snapshot publishing uses constant-time server-key validation", () => {
  assert.match(bankPublish, /timingSafeEqual/)
  assert.match(bankPublish, /expected.length === supplied.length/)
  assert.doesNotMatch(bankPublish, /key !== process\.env\.BANK_PUBLISH_KEY/)
})

test("cross-device data publishing requires an owner session and constant-time server key", () => {
  assert.match(dataPublish, /timingSafeEqual/)
  assert.match(dataPublish, /expected.length === supplied.length/)
  assert.match(dataPublish, /supabase\.auth\.getUser\(\)/)
  assert.doesNotMatch(dataPublish, /key !== expected/)
})

test("manual MONEY SYNC writes only the existing CRM bank_state marker after owner auth", () => {
  assert.ok(syncRequest.includes("requireCrmOwner()"))
  assert.ok(syncRequest.includes("crmSupabaseAdmin()"))
  assert.ok(syncRequest.includes('.from("bank_state")'))
  assert.ok(syncRequest.includes('REQUEST_ROW_ID = "sync_request"'))
  assert.ok(syncRequest.includes(".upsert("))
  assert.ok(syncRequest.includes("requested_at: requestedAt"))
  assert.ok(!syncRequest.includes("@vercel/blob"))
  assert.ok(!syncRequest.includes("BLOB_READ_WRITE_TOKEN"))
  assert.ok(!syncRequest.toLowerCase().includes("nonce"))
})

test("manual MONEY SYNC worker polling is authenticated and fails closed", () => {
  assert.ok(syncRequest.includes("export async function GET(req: Request)"))
  assert.ok(syncRequest.includes("BANK_PUBLISH_KEY"))
  assert.ok(syncRequest.includes("timingSafeEqual"))
  assert.ok(syncRequest.includes("status: 401"))
  assert.ok(syncRequest.includes("status: 503"))
  assert.ok(syncRequest.includes(".maybeSingle()"))
})

test("legacy finance cloud read/write API requires the authenticated owner", () => {
  assert.equal((financeState.match(/requireCrmOwner\(\)/g) || []).length, 2)
  assert.match(financeState, /export async function GET/)
  assert.match(financeState, /export async function POST/)
})

test("finance projections remain local-only; cloud sync is not silently re-enabled", () => {
  assert.match(financeCloud, /const FINANCE_CLOUD_ENABLED = false/)
  assert.match(financeCloud, /if \(!FINANCE_CLOUD_ENABLED\) return/)
})

test("TODAY trip persistence includes localStorage and IndexedDB recovery", () => {
  assert.match(entryScreen, /onSave\(\{ \.\.\.draft \}\)/)
  assert.match(entryScreen, /storageSaved/)
  assert.match(app, /saveTripsToIndexedDB/)
  assert.match(app, /loadTripsFromIndexedDB/)
})

test("MONEY SYNC requests a fresh worker run and reads the bank snapshot separately", () => {
  assert.match(register, /\/api\/bank\/sync-request/)
  assert.match(register, /fetchBankSnapshot\(15000\)/)
  assert.match(register, /setTimeout\(\(\) => void fetchBank\(\), 25000\)/)
  assert.match(register, /setTimeout\(\(\) => void fetchBank\(\), 60000\)/)
})

test("opening or foregrounding MONEY never schedules an automatic Plaid sync", () => {
  const syncIndex = register.indexOf("const syncNow")
  const effectStart = register.indexOf("  useEffect(() => {", syncIndex)
  const effectEnd = register.indexOf("  }, [fetchBank])", effectStart)
  assert.ok(syncIndex >= 0 && effectStart > syncIndex && effectEnd > effectStart)
  const autoRefreshEffect = register.slice(effectStart, effectEnd)
  assert.doesNotMatch(autoRefreshEffect, /requestPlaidSync/)
  assert.match(register, /onClick={syncNow}/)
})

test("Plaid cursors never advance unless the register is readable and persisted", () => {
  assert.match(plaidSync, /if \(existing === null\)/)
  assert.match(plaidSync, /register_unavailable/)
  assert.match(plaidSync, /register_persist_failed/)
  assert.match(plaidSync, /if \(!persisted\)/)
  assert.match(plaidSync, /updatePlaidCursor\(d\.itemId, d\.nextCursor\)/)
  assert.match(read("../lib/plaid.ts"), /if \(!res\.ok\) throw new Error\(\`plaid_cursor_update_failed:/)
})

test("read-only snapshot retains the unchanged-version short circuit for stored sources", () => {
  assert.ok(snapshot.includes("async function fromBlob(since: string | null)"))
  assert.ok(snapshot.includes("async function supabaseUnchanged(since: string)"))
  assert.ok(snapshot.includes("since && version && since === version"))
  assert.ok(snapshot.includes('unchangedResponse(version, typeof j.as_of === "string" ? j.as_of : null, "blob")'))
})
