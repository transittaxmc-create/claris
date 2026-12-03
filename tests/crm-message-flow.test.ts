import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  APPROVABLE_SEND_STATE_FILTER,
  canApproveSendState,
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
  assert.match(screen, /if \(!confirmedBody \|\| !await confirmMessage\(recipient, confirmedBody\)\) return false/)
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
