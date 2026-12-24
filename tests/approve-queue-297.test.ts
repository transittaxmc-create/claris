import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { queueApproval, resolveSendPhone } from "../lib/crm/outbox.ts"

/**
 * §297 — Miguel 2026-12-23 19:07/19:09 EST: approved edited reply
 * (VIBE) saved but never entered the outbox; sheet showed only EDIT
 * and RETURN TO PENDING. Acceptance: sending works by itself every
 * time, no agent rescue per message. Fixtures only.
 */
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const sendRoute = read("app/api/crm/send/route.ts")
const approveRoute = read("app/api/crm/messages/approve/route.ts")
const mensajes = read("components/copiloto/crm/mensajes.tsx")
const crmScreen = read("components/copiloto/crm-screen.tsx")
const dispatchRoute = read("app/api/crm/send/dispatch/route.ts")

const VIBE = { id: "msg-vibe", fromPhone: "+17188694523", body: "registration", clientId: "" }
const REPLY = "Good evening, thank you for following up. Thank you\nMiguel Cabrera"

function fetchReturning(status: number, data: unknown, calls: string[]) {
  return async (url: string, init: { body: string }) => {
    calls.push(url + " " + init.body)
    return { ok: status >= 200 && status < 300, status, json: async () => data }
  }
}

test("§297 queue route uses owner session like approve, no MFA guard", () => {
  assert.match(sendRoute, /getCrmSession\(\)/)
  assert.doesNotMatch(sendRoute, /getCrmMfaSession/)
  assert.match(sendRoute, /\.eq\("user_id", s\.userId\)/)
  assert.match(approveRoute, /getClaims\(\)/)
})

test("§297 edit→approve→queue: exact text and number reach outbox once", async () => {
  const calls: string[] = []
  const { outcome, phone } = await queueApproval({
    message: VIBE, clients: [], reply: REPLY, isSynced: true,
    fetchFn: fetchReturning(200, { ok: true, queued: true }, calls),
  })
  assert.equal(outcome.kind, "queued")
  assert.equal(phone, "17188694523")
  assert.equal(calls.length, 1)
  assert.match(calls[0], /\/api\/crm\/send/)
  assert.match(calls[0], /17188694523/)
  assert.ok(calls[0].includes("Miguel Cabrera"))
})

test("§297 retry from approved-not-in-outbox is idempotent, no duplicates", async () => {
  const calls: string[] = []
  const fetchFn = fetchReturning(200, { ok: true, queued: true, alreadyQueued: true }, calls)
  const a = await queueApproval({ message: VIBE, clients: [], reply: REPLY, isSynced: true, fetchFn })
  const b = await queueApproval({ message: VIBE, clients: [], reply: REPLY, isSynced: true, fetchFn })
  assert.equal(a.outcome.kind, "queued")
  assert.equal(b.outcome.kind, "queued")
  // Server transition is conditional on approvable send_state.
  assert.match(sendRoute, /APPROVABLE_SEND_STATE_FILTER/)
  assert.match(sendRoute, /alreadyQueued: true/)
  assert.match(sendRoute, /message_already_queued/)
  assert.match(sendRoute, /message_already_dispatched/)
})

test("§297 queue failure carries the real reason code", async () => {
  for (const code of ["unauthorized", "message_already_queued", "queue_unavailable", "protected_recipient_requires_specific_approval"]) {
    const { outcome } = await queueApproval({
      message: VIBE, clients: [], reply: REPLY, isSynced: true,
      fetchFn: fetchReturning(403, { ok: false, error: code }, []),
    })
    assert.equal(outcome.kind, "failed")
    if (outcome.kind === "failed") assert.equal(outcome.error, code)
  }
  const net = await queueApproval({
    message: VIBE, clients: [], reply: REPLY, isSynced: true,
    fetchFn: async () => { throw new Error("offline") },
  })
  assert.equal(net.outcome.kind, "failed")
  if (net.outcome.kind === "failed") assert.equal(net.outcome.error, "network_unreachable")
  assert.match(crmScreen, /queueError === "unauthorized"/)
  assert.match(crmScreen, /" \(" \+ queueError \+ "\)"/)
})

test("§297 sheet shows APPROVE & QUEUE in approved-not-in-outbox state", () => {
  assert.match(mensajes, /APPROVE & QUEUE/)
  assert.match(mensajes, /m\.status === "approved" && \["", "failed"\]\.includes\(m\.sendState\)/)
  assert.match(mensajes, /queueBusy297/)
  assert.match(mensajes, /Send this exact message\?/)
  // RETURN TO PENDING remains, but is no longer the only control.
  assert.match(mensajes, /RETURN TO PENDING/)
  // Phone-width layout: full-width stacked buttons, no overflow.
  assert.match(mensajes, /flexDirection: "column", gap: 8, width: "100%", minWidth: 0/)
})

test("§297 neighbours: DELETE, archive, formal edit, dispatcher intact", () => {
  assert.match(mensajes, /DELETE/)
  assert.match(mensajes, /Archive/)
  assert.match(mensajes, /SAVE EDIT/)
  assert.match(dispatchRoute, /claim/)
  assert.equal(resolveSendPhone({ id: "x", fromPhone: "", body: "call 718-869-4523" }, []), "17188694523")
  assert.equal(resolveSendPhone({ id: "x", fromPhone: "" }, []), "")
})
