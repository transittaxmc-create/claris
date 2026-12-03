import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  APPROVABLE_SEND_STATE_FILTER,
  canApproveSendState,
} from "../lib/crm/message-flow.ts"
import { isMessageRecipientAllowedInMode, isOwnerTestHandset } from "../lib/crm/message-providers.ts"
import { dialablePhone, queueApproval, resolveSendPhone } from "../lib/crm/outbox.ts"

function fakeServer() {
  const calls: Array<{ url: string; body: { messageId: string; to: string; text: string } }> = []
  const fetchFn = async (url: string, init: { method: string; headers: Record<string, string>; body: string }) => {
    const body = JSON.parse(init.body)
    calls.push({ url, body })
    return { ok: true, json: async () => ({ ok: true, queued: true }) }
  }
  return { calls, fetchFn }
}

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

test("phone resolution uses inbound sender, then linked client, then phone in inbound body", () => {
  assert.equal(dialablePhone(""), "")
  assert.equal(dialablePhone("call me"), "")
  assert.equal(dialablePhone("5165550134"), "15165550134")

  const inbound = { id: "m1", fromPhone: "516-555-0134", body: "Hi", clientId: "c1" }
  assert.equal(resolveSendPhone(inbound, [{ id: "c1", phone: "718-555-0199" }]), "15165550134")

  const linked = { id: "m2", fromPhone: "", body: "Hi, Laura here.", clientId: "c2" }
  assert.equal(resolveSendPhone(linked, [{ id: "c2", phone: "(516) 555-0134" }]), "15165550134")

  const fromBody = {
    id: "m3",
    fromPhone: "",
    body: "Hi, this is Kevin. My phone number is 516-555-0134.",
    clientId: "",
  }
  assert.equal(resolveSendPhone(fromBody, []), "15165550134")
})

test("queue boundary rejects a recipient different from the one shown for confirmation", async () => {
  const message = {
    id: "m-mismatch",
    fromPhone: "516-555-0134",
    toPhone: "934-200-8109",
    body: "Hi, this is Kevin.",
    clientId: "c-kevin",
  }
  const clients = [{ id: "c-kevin", phone: "718-555-0199" }]
  const resolved = resolveSendPhone(message, clients)
  assert.equal(resolved, "15165550134")

  const { calls, fetchFn } = fakeServer()
  const mismatch = await queueApproval({
    message, clients, reply: "Confirmed.", confirmedRecipient: "19342008109",
    isSynced: true, fetchFn,
  })
  assert.deepEqual(mismatch.outcome, { kind: "recipient_mismatch" })
  assert.equal(calls.length, 0)

  const accepted = await queueApproval({
    message, clients, reply: "  Confirmed.  ", confirmedRecipient: resolved,
    isSynced: true, fetchFn,
  })
  assert.deepEqual(accepted.outcome, { kind: "queued" })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].body.to, resolved)
  assert.equal(calls[0].body.text, "Confirmed.")

  const empty = await queueApproval({
    message, clients, reply: "  ", confirmedRecipient: resolved,
    isSynced: true, fetchFn,
  })
  assert.deepEqual(empty.outcome, { kind: "empty_text" })
  assert.equal(calls.length, 1)
})

test("no phone means no queue request", async () => {
  const { calls, fetchFn } = fakeServer()
  const result = await queueApproval({
    message: { id: "m-no-phone", fromPhone: "", body: "Hello", clientId: "" },
    clients: [],
    reply: "Hello back",
    confirmedRecipient: "",
    isSynced: true,
    fetchFn,
  })
  assert.deepEqual(result.outcome, { kind: "no_phone" })
  assert.equal(calls.length, 0)
})

test("owner test handset guard remains limited to the owner's handset", () => {
  const env = { CRM_MESSAGE_TEST_MODE: "true", CRM_MESSAGE_TEST_PHONE_ALLOWLIST: "" }
  assert.equal(isOwnerTestHandset("934-200-8109"), true)
  assert.equal(isOwnerTestHandset("(934) 200-8109"), true)
  assert.equal(isMessageRecipientAllowedInMode("9342008109", env), true)
  assert.equal(isMessageRecipientAllowedInMode("2125550199", env), false)
})

test("all customer-message approval routes require the exact confirmation before queueing", () => {
  const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
  const outbox = readFileSync(new URL("../lib/crm/outbox.ts", import.meta.url), "utf8")
  assert.match(screen, /const recipient = resolveSendPhone\(m, clients\)/)
  assert.match(screen, /if \(!confirmedBody \|\| !await confirmMessage\(recipient, confirmedBody\)\) return false/)
  assert.match(screen, /reply: confirmedBody,\s*confirmedRecipient: recipient/)
  assert.match(outbox, /confirmedPhone !== phone/)
  assert.match(outbox, /text: args\.reply\.trim\(\)/)

  const trip = readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx", import.meta.url), "utf8")
  assert.match(trip, /ctx\.confirmMessage\(to, body\)/)
  const messages = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  assert.match(messages, /ctx\.confirmMessage\(to, text\)/)
})
