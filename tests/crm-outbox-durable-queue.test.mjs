import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const stateRoute = readFileSync(new URL("../app/api/crm/state/route.ts", import.meta.url), "utf8")
const sendRoute = readFileSync(new URL("../app/api/crm/send/route.ts", import.meta.url), "utf8")
const crmScreen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")

test("ordinary CRM state sync excludes dispatcher-owned message lifecycle fields", () => {
  for (const field of [
    "approved_at",
    "approved_reply",
    "sent_at",
    "send_state",
    "send_error",
    "send_via",
    "dispatched_at",
  ]) {
    assert.match(stateRoute, new RegExp(field + ": _"))
  }
  assert.match(stateRoute, /safeRows = regularRows\.map\(\(row\) => withoutDispatchState\(row\)\)/)
  assert.match(stateRoute, /safeScannerRows = scannerRows\.map\(\(row\) => withoutDispatchState\(row\)\)/)
  assert.doesNotMatch(stateRoute, /upsert\(regularRows,/)
  assert.doesNotMatch(stateRoute, /upsert\(scannerRows,/)
})

test("outbox approval writes a durable owner-scoped conditional state transition", () => {
  assert.match(sendRoute, /auth\.getClaims\(\)/)
  assert.match(sendRoute, /\.eq\("user_id", s\.userId\)/)
  assert.match(sendRoute, /\.update\(\{/)
  assert.match(sendRoute, /send_state: "queued"/)
  assert.match(sendRoute, /approved_reply: text/)\n  assert.match(sendRoute, /from_phone: to/)\n  assert.match(sendRoute, /message_already_queued/)\n  assert.match(sendRoute, /sameQueuedRequest/)
  assert.match(sendRoute, /\.or\("send_state\.is\.null,send_state\.eq\.,send_state\.eq\.failed"\)/)
  assert.match(sendRoute, /alreadyQueued: true/)
  assert.match(sendRoute, /message_already_dispatched/)
  assert.equal(sendRoute.includes("messages.create("), false)
})

test("the UI only reports an unsynced approval queued after cloud sync and queue acknowledgement", () => {
  const start = crmScreen.indexOf('if (outcome.kind === "queued_on_sync")')
  const end = crmScreen.indexOf("const why =", start)
  assert.ok(start >= 0 && end > start)
  const branch = crmScreen.slice(start, end)
  assert.match(branch, /fetch\("\/api\/crm\/state"/)
  assert.match(branch, /syncData\.messagesPending/)
  assert.match(branch, /fetch\("\/api\/crm\/send"/)
  assert.match(branch, /queueData\.ok/)
  assert.match(branch, /saveMessage\(\{ \.\.\.stamped, sendState: "queued"/)
  assert.match(crmScreen, /sendState: "", sendError: why/)
})

test("outgoing messages are synced before the durable queue endpoint is called", () => {
  const start = crmScreen.indexOf("const queueOutgoing = useCallback")
  const end = crmScreen.indexOf("/* ── Cuenta", start)
  const branch = crmScreen.slice(start, end)
  assert.match(branch, /fetch\("\/api\/crm\/state"/)
  assert.match(branch, /fetch\("\/api\/crm\/send"/)
  assert.ok(branch.indexOf('fetch("/api/crm/state"') < branch.indexOf('fetch("/api/crm/send"'))
})
