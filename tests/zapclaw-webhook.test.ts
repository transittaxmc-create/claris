import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { parseZapClawWebhook, verifyZapClawSignature } from "../lib/crm/zapclaw-webhook.ts"

const secret = "synthetic-zapclaw-webhook-secret"
const sign = (body: string) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex")

test("verifies exact raw-body HMAC and rejects tampering", () => {
  const body = JSON.stringify({ event: "message.received", data: { message_id: "wamid.test" } })
  assert.equal(verifyZapClawSignature(body, sign(body), secret), true)
  assert.equal(verifyZapClawSignature(body + " ", sign(body), secret), false)
  assert.equal(verifyZapClawSignature(body, "sha256=bad", secret), false)
})

test("rejects absent, malformed and too-short signature configuration", () => {
  assert.equal(verifyZapClawSignature("{}", null, secret), false)
  assert.equal(verifyZapClawSignature("{}", "sha256=abc", ""), false)
  assert.equal(verifyZapClawSignature("{}", "sha256=abc", "short"), false)
  assert.equal(verifyZapClawSignature("{}", "abc", secret), false)
})

test("parses inbound text with BSUID, phone and account identity", () => {
  const event = parseZapClawWebhook(JSON.stringify({
    event: "message.received",
    sequence: 1042,
    timestamp: "2026-11-29T12:00:00.000Z",
    data: {
      from: "+15551234567",
      user_id: "US.synthetic-contact-123",
      contact_name: "Synthetic Customer",
      message_id: "wamid.inbound-1",
      type: "text",
      timestamp: "1795953600",
      text: { body: "Hello Copiloto" },
    },
    account: { phone_number_id: "synthetic-phone-id", display_phone_number: "+15550001111" },
  }))
  assert.equal(event?.kind, "message")
  if (event?.kind !== "message") return
  assert.equal(event.value.direction, "inbound")
  assert.equal(event.value.contactId, "US.synthetic-contact-123")
  assert.equal(event.value.contactPhone, "+15551234567")
  assert.equal(event.value.text, "Hello Copiloto")
  assert.equal(event.value.sequence, 1042)
  assert.equal(event.value.phoneNumberId, "synthetic-phone-id")
})

test("supports username-only inbound contacts without inventing a phone", () => {
  const event = parseZapClawWebhook(JSON.stringify({
    event: "message.received",
    data: { from: null, user_id: "US.synthetic-bsuid", message_id: "wamid.username", type: "text", text: { body: "Hi" } },
    account: {},
  }))
  assert.equal(event?.kind, "message")
  if (event?.kind !== "message") return
  assert.equal(event.value.contactPhone, null)
  assert.equal(event.value.contactId, "US.synthetic-bsuid")
})

test("parses phone-app echoes as outbound messages and keeps media metadata", () => {
  const event = parseZapClawWebhook(JSON.stringify({
    event: "message.echo",
    data: {
      to: "+15551234567",
      user_id: "US.synthetic-contact",
      message_id: "wamid.echo-1",
      type: "image",
      timestamp: "1795953600",
      image: { caption: "Photo from the business", media_url: "https://media.example.test/synthetic.jpg" },
    },
    account: { phone_number_id: "synthetic-phone-id" },
  }))
  assert.equal(event?.kind, "message")
  if (event?.kind !== "message") return
  assert.equal(event.value.direction, "outbound")
  assert.equal(event.value.contactPhone, "+15551234567")
  assert.equal(event.value.text, "Photo from the business")
  assert.equal(event.value.mediaUrl, "https://media.example.test/synthetic.jpg")
})

test("parses delivery status events and preserves provider errors", () => {
  const event = parseZapClawWebhook(JSON.stringify({
    event: "message.status",
    data: { message_id: "wamid.outbound-1", status: "delivered", recipient_id: "+15551234567", timestamp: "1795953605", errors: [] },
    account: { phone_number_id: "synthetic-phone-id" },
  }))
  assert.equal(event?.kind, "status")
  if (event?.kind !== "status") return
  assert.equal(event.value.messageId, "wamid.outbound-1")
  assert.equal(event.value.status, "delivered")
  assert.deepEqual(event.value.errors, [])
})

test("parses account alerts and safely identifies unsupported event types", () => {
  const account = parseZapClawWebhook(JSON.stringify({
    event: "account.account_update",
    timestamp: "2026-11-29T12:00:00.000Z",
    data: { event: "PARTNER_REMOVED" },
    account: { phone_number_id: "synthetic-phone-id" },
  }))
  assert.equal(account?.kind, "account")
  const unknown = parseZapClawWebhook(JSON.stringify({ event: "future.event", data: {} }))
  assert.deepEqual(unknown, { kind: "unsupported", event: "future.event" })
})


test("captures optional provider chat identity for dispatch/customer source routing", () => {
  const event = parseZapClawWebhook(JSON.stringify({
    event: "message.received",
    data: {
      from: "+15551234567",
      message_id: "wamid.chat-source",
      type: "text",
      text: { body: "Synthetic dispatch notice" },
      chat_id: "synthetic-dispatch-group",
      chat_name: "Synthetic Dispatch",
      chat_type: "group",
    },
    account: { phone_number_id: "synthetic-transport-sender" },
  }))
  assert.equal(event?.kind, "message")
  if (event?.kind !== "message") return
  assert.equal(event.value.chatId, "synthetic-dispatch-group")
  assert.equal(event.value.chatName, "Synthetic Dispatch")
  assert.equal(event.value.chatType, "group")
})

test("rejects malformed JSON, missing message IDs and non-object payloads", () => {
  assert.equal(parseZapClawWebhook("not-json"), null)
  assert.equal(parseZapClawWebhook("[]"), null)
  assert.equal(parseZapClawWebhook(JSON.stringify({ event: "message.received", data: {} })), null)
})
