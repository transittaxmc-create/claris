import test from "node:test"
import assert from "node:assert/strict"
import { createTransportJobOfferDraft, resolveTransportWhatsAppChat, type TransportWhatsAppChatMapping } from "../lib/crm/whatsapp-chat-routing.ts"

const mappings: TransportWhatsAppChatMapping[] = [
  { chatId: "synthetic-dispatch-group", purpose: "job_broadcast" },
  { chatId: "synthetic-customer-chat", purpose: "customer_inbox" },
]

test("routes a configured dispatch broadcast chat to job-offer review", () => {
  assert.deepEqual(resolveTransportWhatsAppChat("synthetic-dispatch-group", mappings), {
    status: "mapped", chatId: "synthetic-dispatch-group", purpose: "job_broadcast",
  })
})

test("routes a configured customer conversation to reservation-request intake", () => {
  assert.deepEqual(resolveTransportWhatsAppChat("synthetic-customer-chat", mappings), {
    status: "mapped", chatId: "synthetic-customer-chat", purpose: "customer_inbox",
  })
})

test("does not guess the purpose of an unknown or missing chat", () => {
  assert.deepEqual(resolveTransportWhatsAppChat("unknown-chat", mappings), {
    status: "needs_review", chatId: "unknown-chat", reason: "unconfigured_chat",
  })
  assert.deepEqual(resolveTransportWhatsAppChat(null, mappings), {
    status: "needs_review", chatId: null, reason: "missing_chat_id",
  })
})

test("flags duplicate or disabled chat mappings for manual review", () => {
  assert.equal(resolveTransportWhatsAppChat("synthetic-dispatch-group", [
    ...mappings, { chatId: "synthetic-dispatch-group", purpose: "customer_inbox" },
  ]).status, "needs_review")
  assert.deepEqual(resolveTransportWhatsAppChat("disabled-chat", [
    { chatId: "disabled-chat", purpose: "job_broadcast", enabled: false },
  ]), { status: "needs_review", chatId: "disabled-chat", reason: "disabled_chat" })
})

test("job offer draft creates an evaluation checklist and never accepts the work", () => {
  const draft = createTransportJobOfferDraft({
    chatId: "synthetic-dispatch-group", messageId: "synthetic-message-1",
    text: "Synthetic job: pickup tomorrow 8 AM",
  })
  assert.equal(draft.status, "detected_needs_review")
  assert.equal(draft.sourceChatId, "synthetic-dispatch-group")
  assert.equal(draft.sourceMessageId, "synthetic-message-1")
  assert.ok(draft.checklist.some((item) => item.includes("Owner decision")))
})
