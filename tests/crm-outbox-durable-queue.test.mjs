import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const stateRoute = readFileSync(new URL("../app/api/crm/state/route.ts", import.meta.url), "utf8")
const sendRoute = readFileSync(new URL("../app/api/crm/send/route.ts", import.meta.url), "utf8")
const crmScreen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
const messageMigration = readFileSync(new URL("../supabase/migrations/20261201090000_crm_message_outbox_recipient.sql", import.meta.url), "utf8")
const statusRoute = readFileSync(new URL("../app/api/crm/messages/status/route.ts", import.meta.url), "utf8")
const dispatchRoute = readFileSync(new URL("../app/api/crm/send/dispatch/route.ts", import.meta.url), "utf8")
const dispatchSecurity = readFileSync(new URL("../lib/crm/phone-dispatch-security.ts", import.meta.url), "utf8")
const leaseMigration = readFileSync(new URL("../supabase/migrations/20261201100000_crm_phone_dispatch_lease.sql", import.meta.url), "utf8")
const requestMigration = readFileSync(new URL("../supabase/migrations/20261201110000_crm_phone_dispatch_request_idempotency.sql", import.meta.url), "utf8")
const messagesScreen = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")

test("ordinary CRM state sync excludes dispatcher-owned message lifecycle fields", () => {
  for (const field of ["status", "approved_at", "approved_reply", "sent_at", "send_state", "send_error", "send_via", "dispatched_at"]) {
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
  assert.match(sendRoute, /approved_reply: text/)
  assert.match(sendRoute, /to_phone: to/)
  assert.match(sendRoute, /message_already_queued/)
  assert.match(sendRoute, /approvedTextMatches/)
  assert.match(sendRoute, /repairedRecipient: true/)
  assert.match(sendRoute, /to_phone\.is\.null,to_phone\.eq\./)
  assert.match(sendRoute, /\.or\("send_state\.is\.null,send_state\.eq\.,send_state\.eq\.failed"\)/)
  assert.match(sendRoute, /alreadyQueued: true/)
  assert.match(sendRoute, /message_already_dispatched/)
  assert.equal(sendRoute.includes("messages.create("), false)
  assert.match(sendRoute, /select\("id, send_state, approved_reply, to_phone"\)/)
  assert.doesNotMatch(sendRoute, /from_phone: to/)
  assert.match(messageMigration, /add column if not exists to_phone text not null default ''/)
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
  assert.match(branch, /sendState: ""/)
  assert.match(branch, /saveMessage\(\{ \.\.\.m, sendState: "queued"/)
  assert.ok(branch.indexOf('fetch("/api/crm/send"') < branch.indexOf('saveMessage({ ...m, sendState: "queued"'))
  assert.match(branch, /sendState: "failed"/)
})


test("message Ignore is a guarded owner-authenticated status action, not a stale whole-row sync", () => {
  assert.match(statusRoute, /auth\.getClaims\(\)/)
  assert.match(statusRoute, /\.eq\("user_id", userId\)/)
  assert.match(statusRoute, /\.eq\("status", "pending"\)/)
  assert.match(statusRoute, /status: "discarded"/)
  assert.match(statusRoute, /alreadyIgnored: true/)
  assert.match(messagesScreen, /fetch\("\/api\/crm\/messages\/status"/)
  assert.match(stateRoute, /status: _status/)
})


test("phone dispatcher requires signed, fresh, idempotent requests and claims with leases", () => {
  assert.match(dispatchRoute, /CRM_PHONE_DISPATCH_SECRET/)
  assert.match(dispatchRoute, /x-crm-dispatch-timestamp/)
  assert.match(dispatchRoute, /x-crm-dispatch-request-id/)
  assert.match(dispatchRoute, /x-crm-dispatch-signature/)
  assert.match(dispatchRoute, /verifyPhoneDispatchSignature/)
  assert.match(dispatchSecurity, /timingSafeEqual/)
  assert.match(dispatchRoute, /request_hash/)
  assert.match(dispatchRoute, /dispatch_request_in_progress/)
  assert.match(dispatchRoute, /dispatch_lease_expires_at/)
  assert.match(dispatchRoute, /dispatch_attempt_id/)
  assert.match(dispatchRoute, /send_state: "sending"/)
  assert.match(dispatchRoute, /send_state: "sent"/)
  assert.match(dispatchRoute, /dispatch_attempt_stale/)
  assert.match(dispatchRoute, /send_via: "phone"/)
  assert.doesNotMatch(dispatchRoute, /delivered/)
  assert.match(leaseMigration, /dispatch_attempt_id uuid/)
  assert.match(leaseMigration, /dispatch_lease_expires_at timestamptz/)
  assert.match(requestMigration, /create table if not exists public\.crm_dispatch_requests/)
  assert.match(requestMigration, /revoke all on public\.crm_dispatch_requests from anon, authenticated/)
})
