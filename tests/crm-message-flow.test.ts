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
