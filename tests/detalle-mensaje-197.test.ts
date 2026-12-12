import { test } from "node:test"
import assert from "node:assert/strict"
import { formatPhoneDisplay, channelPill, detailState, canReply } from "../lib/crm/message-detail-view.ts"
import { defaultReplyFrom } from "../lib/crm/reply-from.ts"

test("número nunca crudo", () => {
  assert.equal(formatPhoneDisplay("15166477422"), "(516) 647-7422")
  assert.equal(formatPhoneDisplay("3477957891"), "(347) 795-7891")
  assert.equal(formatPhoneDisplay("+1 (934) 208-1400"), "(934) 208-1400")
})

test("canal con color propio, dicho una vez", () => {
  assert.equal(channelPill("sms_transport").label, "SMS · Transport 1400")
  assert.equal(channelPill("wa_business_transport").label, "WhatsApp · Transport 1400")
  assert.equal(channelPill("wa_personal", "taxes").label, "WhatsApp · Taxes 8109")
})

test("SMS responde SMS, jamás WhatsApp", () => {
  assert.equal(defaultReplyFrom("sms_transport"), "sms_transport")
  assert.equal(defaultReplyFrom("wa_business_transport"), "wa_business_transport")
  assert.equal(defaultReplyFrom("wa_personal"), "wa_personal")
})

test("estados del diseño aprobado", () => {
  assert.equal(detailState({ direction: "inbound", category: "client", hasKnownPerson: true }), "client")
  assert.equal(detailState({ direction: "inbound", category: "unclassified", hasKnownPerson: false }), "unknown")
  assert.equal(detailState({ direction: "inbound", category: "family", hasKnownPerson: true }), "contact")
  assert.equal(detailState({ direction: "inbound", isBill: true, category: "unclassified" }), "bill")
  // prueba propia §152 ya enviada: concluido, sin sugerencia ni enviar
  assert.equal(detailState({ direction: "outbound", status: "sent", sendState: "sent" }), "own_done")
  assert.equal(canReply("bill"), false)
  assert.equal(canReply("own_done"), false)
  assert.equal(canReply("client"), true)
  assert.equal(canReply("unknown"), true)
})
