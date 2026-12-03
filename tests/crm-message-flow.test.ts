import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  APPROVABLE_SEND_STATE_FILTER,
  canApproveSendState,
  confirmationSnapshot,
  confirmationStillValid,
  findTripApprovalFailure,
  findTripSendError,
  tripThreadMessages,
  type ApprovalFailureRecord,
} from "../lib/crm/message-flow.ts"

test("approval state filter accepts only unsent, failed and pending messages", () => {
  assert.equal(canApproveSendState(""), true)
  assert.equal(canApproveSendState(null), true)
  assert.equal(canApproveSendState("pending"), true)
  assert.equal(canApproveSendState("failed"), true)
  assert.equal(canApproveSendState("queued"), false)
  assert.equal(canApproveSendState("sent"), false)
  assert.match(APPROVABLE_SEND_STATE_FILTER, /send_state\.eq\.""[,)]/)
  assert.doesNotMatch(APPROVABLE_SEND_STATE_FILTER, /send_state\.eq\.,/)
})

test("approval confirms and queues the exact same recipient and message", () => {
  const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
  const outbox = readFileSync(new URL("../lib/crm/outbox.ts", import.meta.url), "utf8")
  assert.match(screen, /const recipient = resolveSendPhone\(m, clients\)/)
  assert.match(screen, /if \(!confirmedBody \|\| !await confirmMessage\(recipient, confirmedBody, \{ messageId: m\.id \}\)\) return false/)
  assert.match(screen, /reply: confirmedBody,\s*confirmedRecipient: recipient/)
  assert.match(outbox, /confirmedPhone !== phone/)
  assert.match(outbox, /text: args\.reply\.trim\(\)/)
})

test("Trip Detail and CRM Messages also gate customer-message queue actions", () => {
  const trip = readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx", import.meta.url), "utf8")
  assert.match(trip, /ctx\.confirmMessage\(to, body\)/)
  const messages = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  assert.match(messages, /ctx\.confirmMessage\(to, text\)/)
})

test("queue endpoint never retries an approval with an unconditional state update", () => {
  const route = readFileSync(new URL("../app/api/crm/send/route.ts", import.meta.url), "utf8")
  assert.match(route, /\.or\(APPROVABLE_SEND_STATE_FILTER\)/)
  assert.match(route, /conditional transition lost a race/)
  assert.match(route, /Confirm the actual\s+\/\*?\s*cloud state|Confirm the actual/)
  assert.doesNotMatch(route, /canApproveSendState\(currentState\)/)
  assert.doesNotMatch(route, /const retry = await s\.supabase[\s\S]*?\.update\([\s\S]*?send_state: "queued"[\s\S]*?\.eq\("id", messageId\)[\s\S]*?\.select\("id"\)/)
})

test("confirmation rejects stale message/recipient snapshots and cancels on Escape or unmount", () => {
  const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
  assert.match(screen, /const clientsRef = useRef\(clients\)/)
  assert.match(screen, /const messagesRef = useRef\(messages\)/)
  assert.match(screen, /latestMessage\.status !== m\.status/)
  assert.match(screen, /latestRecipient !== recipient/)
  assert.match(screen, /event\.key === "Escape"/)
  assert.match(screen, /resolve\?\.\(false\)/)
})

test("Trip Detail does not announce an asynchronous queue as already confirmed", () => {
  const trip = readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx", import.meta.url), "utf8")
  assert.match(trip, /Message request submitted\. Check Messages for its confirmed outbox status/)
  assert.doesNotMatch(trip, /Message queued in Messages/)
})

test("confirmation binding invalidates on any change to the bound message, recipient or draft", () => {
  const base = {
    status: "pending",
    sendState: "",
    fromPhone: "+19342008109",
    body: "Pickup tomorrow at 7?",
    clientId: "client-1",
    draftReply: "Yes, 7 AM works.",
  }
  const snap = confirmationSnapshot({ messageId: "msg-1", recipient: "+19342008109", text: "Yes, 7 AM works.", message: base })
  // Unchanged record and recipient: the confirmation stands.
  assert.equal(confirmationStillValid(snap, { ...base }, "+19342008109"), true)
  // The approval's own save landing mid-dialog (draft becomes the
  // confirmed text) does not invalidate.
  assert.equal(confirmationStillValid(snap, { ...base, draftReply: "Yes, 7 AM works." }, "+19342008109"), true)
  // Any other draft edit invalidates — the mobile/desktop stale-dialog case.
  assert.equal(confirmationStillValid(snap, { ...base, draftReply: "Changed while open" }, "+19342008109"), false)
  // Recipient, status, send state, body, sender and client changes invalidate.
  assert.equal(confirmationStillValid(snap, { ...base }, "+19342001400"), false)
  assert.equal(confirmationStillValid(snap, { ...base, status: "approved" }, "+19342008109"), false)
  assert.equal(confirmationStillValid(snap, { ...base, sendState: "queued" }, "+19342008109"), false)
  assert.equal(confirmationStillValid(snap, { ...base, body: "Edited body" }, "+19342008109"), false)
  assert.equal(confirmationStillValid(snap, { ...base, fromPhone: "+10000000000" }, "+19342008109"), false)
  assert.equal(confirmationStillValid(snap, { ...base, clientId: "client-2" }, "+19342008109"), false)
  // A message that vanished while the dialog was open invalidates.
  assert.equal(confirmationStillValid(snap, undefined, "+19342008109"), false)
})

test("approval is painted locally only after the server confirms it, and failures persist outside the synced record", () => {
  const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
  const approveAt = screen.indexOf('"/api/crm/messages/approve"')
  const paintAt = screen.indexOf("saveMessage(approved)")
  assert.ok(approveAt > -1 && paintAt > approveAt, "saveMessage(approved) must come after the approve call")
  assert.equal(screen.split("saveMessage(approved)").length - 1, 1, "the approved paint happens exactly once, after confirmation")
  assert.match(screen, /noteApprovalFailure\(m\.id, why, "approval"\)/)
  assert.match(screen, /noteApprovalFailure\(m\.id, why, "queue"\)/)
  assert.match(screen, /claris_crm_approval_failures_v1/)
  assert.match(screen, /confirmationStillValid\(snap, current, currentRecipient\)/)
  const messages = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  assert.match(messages, /APPROVAL NOT SAVED IN THE CLOUD/)
  assert.match(messages, /approvalFailureFor\(m\.id\)/)
})

test("Trip Detail shows a persistent message state and the test-build banner shows the full SHA", () => {
  const trip = readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx", import.meta.url), "utf8")
  assert.match(trip, /MESSAGE STATE/)
  assert.match(trip, /deliveryChip\(latestTripMessage\)/)
  // The failure is looked up across the trip's whole thread, not
  // only on the single reservation-stamped row (QA 2026-12-03).
  assert.match(trip, /tripThreadMessages\(ctx\.messages, r\)/)
  assert.match(trip, /findTripApprovalFailure\(tripThread/)
  assert.doesNotMatch(trip, /approvalFailureFor\(latestTripMessage\.id\)/)
  const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  assert.match(app, /Full build SHA: \{process\.env\.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA\}/)
})

test("Trip Detail finds the approval failure recorded on another row of the trip thread", () => {
  // The verified QA case (2026-12-03 07:12–07:18 EST, build
  // 555496ef): the MESSAGE STATE block painted the reservation-linked
  // incoming row ("PENDING — WAITING FOR APPROVAL") with NO reason,
  // while the failure registry held the reason on the row Miguel had
  // actually confirmed in the inbox — same client, no reservationId.
  const reservation = { id: "res-1", clientId: "client-1" }
  const rows = [
    { id: "linked-inbound", reservationId: "res-1", clientId: "client-1", createdAt: "2026-12-03T12:00:00.000Z", sendState: "", sendError: "" },
    { id: "confirmed-inbound", reservationId: "", clientId: "client-1", createdAt: "2026-12-03T12:05:00.000Z", sendState: "", sendError: "" },
    { id: "other-reservation", reservationId: "res-2", clientId: "client-1", createdAt: "2026-12-03T12:08:00.000Z", sendState: "", sendError: "" },
    { id: "other-client", reservationId: "", clientId: "client-2", createdAt: "2026-12-03T12:09:00.000Z", sendState: "", sendError: "" },
  ]
  const failures: Record<string, ApprovalFailureRecord> = {
    "confirmed-inbound": {
      reason: "The reply could not be saved as an approval. No SMS was queued. (approval_unavailable · 42703)",
      at: "2026-12-03T12:06:00.000Z",
      stage: "approval",
    },
    "other-reservation": { reason: "must never leak into this trip", at: "2026-12-03T12:08:30.000Z", stage: "queue" },
    "other-client": { reason: "must never leak into this trip", at: "2026-12-03T12:09:30.000Z", stage: "approval" },
  }
  const lookup = (id: string) => failures[id] ?? null
  // The thread keeps the reservation's rows plus the same client's
  // unstamped rows — newest first — and nothing else.
  const thread = tripThreadMessages(rows, reservation)
  assert.deepEqual(thread.map((m) => m.id), ["confirmed-inbound", "linked-inbound"])
  // The failure is found on the confirmed row even though the
  // reservation-linked row that paints the block has none.
  const hit = findTripApprovalFailure(thread, lookup)
  assert.equal(hit?.message.id, "confirmed-inbound")
  assert.equal(hit?.failure.stage, "approval")
  assert.match(hit?.failure.reason ?? "", /approval_unavailable · 42703/)
  // A failure on a row stamped with a DIFFERENT reservation of the
  // same client is not this trip's failure.
  const onlyOther = { ...failures }
  delete onlyOther["confirmed-inbound"]
  assert.equal(findTripApprovalFailure(thread, (id) => onlyOther[id] ?? null), null)
  // Once the failed row actually reached the outbox, the reason is
  // no longer shown (same visibility rule as the inbox).
  const queuedRows = rows.map((m) => (m.id === "confirmed-inbound" ? { ...m, sendState: "queued" } : m))
  assert.equal(findTripApprovalFailure(tripThreadMessages(queuedRows, reservation), lookup), null)
  // No recorded failure anywhere in the thread: no hit.
  assert.equal(findTripApprovalFailure(thread, () => null), null)
  // The row-level sendError fallback searches the same thread.
  const errRows = rows.map((m) => (m.id === "confirmed-inbound" ? { ...m, sendError: "The reply could not be saved as an approval." } : m))
  assert.equal(findTripSendError(tripThreadMessages(errRows, reservation))?.id, "confirmed-inbound")
  assert.equal(findTripSendError(thread)?.id, undefined)
})

test("approve and send routes log and return the real database error code", () => {
  const approve = readFileSync(new URL("../app/api/crm/messages/approve/route.ts", import.meta.url), "utf8")
  assert.match(approve, /pgCode: readError\.code/)
  assert.match(approve, /pgCode: updateError\.code/)
  const send = readFileSync(new URL("../app/api/crm/send/route.ts", import.meta.url), "utf8")
  assert.match(send, /pgCode: readError\.code/)
  assert.match(send, /pgCode: updateError\.code/)
})
