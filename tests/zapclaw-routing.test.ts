import test from "node:test"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import {
  isConfiguredZapClawSender,
  parseZapClawSenderMappings,
  parseZapClawTransportChatMappings,
  resolveZapClawMessageRouting,
} from "../lib/crm/zapclaw-routing.ts"

const senderMappings = [
  { phoneNumberId: "synthetic-tax-sender", lane: "taxes" as const },
  { phoneNumberId: "synthetic-transport-sender", lane: "transport_reservations" as const },
]
const webhookRoute = readFileSync(new URL("../app/api/crm/incoming/zapclaw/route.ts", import.meta.url), "utf8")
const chatMappings = [
  { chatId: "synthetic-customer-chat", purpose: "customer_inbox" as const },
  { chatId: "synthetic-dispatch-chat", purpose: "job_broadcast" as const },
]

test("parses only explicit sender and chat mappings from server configuration", () => {
  assert.deepEqual(parseZapClawSenderMappings(JSON.stringify(senderMappings)), senderMappings)
  assert.deepEqual(parseZapClawSenderMappings(undefined, "legacy-transport"), [
    { phoneNumberId: "legacy-transport", lane: "transport_reservations" },
  ])
  assert.deepEqual(parseZapClawSenderMappings("{bad"), [])
  assert.deepEqual(parseZapClawTransportChatMappings(JSON.stringify(chatMappings)), chatMappings.map(x => ({ ...x, enabled: true })))
  assert.deepEqual(parseZapClawTransportChatMappings("[]"), [])
})

test("accepts only exact owner-configured WhatsApp sender IDs", () => {
  assert.equal(isConfiguredZapClawSender("synthetic-tax-sender", senderMappings), true)
  assert.equal(isConfiguredZapClawSender(" synthetic-tax-sender ", senderMappings), true)
  assert.equal(isConfiguredZapClawSender("unknown-sender", senderMappings), false)
  assert.equal(isConfiguredZapClawSender("", senderMappings), false)
  assert.equal(isConfiguredZapClawSender(null, senderMappings), false)
})

test("webhook rejects unconfigured sender IDs before persisting provider events", () => {
  const guard = webhookRoute.indexOf("isConfiguredZapClawSender(phoneNumberId, senderMappings)")
  const persist = webhookRoute.indexOf("persistEvent(admin, ownerId, \"zapclaw\"")
  assert.ok(guard >= 0)
  assert.ok(persist > guard)
})

test("maps Tax sender to the Tax view without linking a Transport client or reservation", () => {
  assert.deepEqual(resolveZapClawMessageRouting("synthetic-tax-sender", "any-chat", senderMappings, chatMappings), {
    status: "mapped", reason: "", business: "taxes", lane: "wa_personal", fn: "taxes",
    transportCustomerInbox: false, storeMediaInTransport: false, parseReservation: false,
  })
})

test("maps configured Transport customer chat to WhatsApp Business reservations", () => {
  const route = resolveZapClawMessageRouting("synthetic-transport-sender", "synthetic-customer-chat", senderMappings, chatMappings)
  assert.equal(route.status, "mapped")
  assert.equal(route.lane, "wa_business_transport")
  assert.equal(route.fn, "transport")
  assert.equal(route.transportCustomerInbox, true)
  assert.equal(route.parseReservation, true)
})

test("maps configured dispatch chat to work review, never to a customer reservation", () => {
  const route = resolveZapClawMessageRouting("synthetic-transport-sender", "synthetic-dispatch-chat", senderMappings, chatMappings)
  assert.equal(route.status, "mapped")
  assert.equal(route.lane, "wa_personal")
  assert.equal(route.fn, "work_groups")
  assert.equal(route.parseReservation, false)
})

test("unknown or ambiguous senders/chats are quarantined without business inference", () => {
  assert.equal(resolveZapClawMessageRouting("unknown-sender", "synthetic-customer-chat", senderMappings, chatMappings).fn, "")
  assert.equal(resolveZapClawMessageRouting("synthetic-transport-sender", "unknown-chat", senderMappings, chatMappings).fn, "")
  assert.equal(resolveZapClawMessageRouting("synthetic-transport-sender", "synthetic-customer-chat", senderMappings, [
    ...chatMappings, { chatId: "synthetic-customer-chat", purpose: "job_broadcast" },
  ]).status, "needs_review")
  assert.equal(resolveZapClawMessageRouting("synthetic-transport-sender", null, senderMappings, chatMappings).reason, "missing_chat_id")
})

test("does not accept invalid lane or chat-purpose configuration", () => {
  assert.deepEqual(parseZapClawSenderMappings(JSON.stringify([{ phoneNumberId: "bad", lane: "personal" }])), [])
  assert.deepEqual(parseZapClawTransportChatMappings(JSON.stringify([{ chatId: "bad", purpose: "unknown" }])), [])
})
