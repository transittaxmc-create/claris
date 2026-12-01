import assert from "node:assert/strict"
import test from "node:test"
import {
  MAX_INCOMING_MESSAGE_CHARS,
  parseIncomingSmsPayload,
} from "../lib/crm/incoming-validation.ts"

test("accepts a valid SMS payload and normalizes sender digits", () => {
  assert.deepEqual(parseIncomingSmsPayload({
    channel: "sms",
    from: "+1 (212) 555-0199",
    fromName: "  Ana  ",
    body: "  Need a ride tomorrow  ",
  }), {
    from: "12125550199",
    fromName: "Ana",
    body: "Need a ride tomorrow",
  })
})

test("defaults the channel to SMS and sender name to normalized phone", () => {
  assert.deepEqual(parseIncomingSmsPayload({
    from: "2125550199",
    body: "Pickup at 8",
  }), {
    from: "2125550199",
    fromName: "2125550199",
    body: "Pickup at 8",
  })
})

test("rejects WhatsApp and every non-SMS channel", () => {
  for (const channel of ["wa1", "wa2", "WhatsApp", "Other", "email"]) {
    assert.equal(parseIncomingSmsPayload({ channel, from: "2125550199", body: "Hi" }), null)
  }
})

test("rejects request-supplied ownership and unknown fields", () => {
  assert.equal(parseIncomingSmsPayload({
    from: "2125550199", body: "Hi", user_id: "attacker-controlled",
  }), null)
  assert.equal(parseIncomingSmsPayload({
    from: "2125550199", body: "Hi", owner: "someone-else",
  }), null)
})

test("rejects invalid phone numbers, empty messages, and oversized fields", () => {
  assert.equal(parseIncomingSmsPayload({ from: "123", body: "Hi" }), null)
  assert.equal(parseIncomingSmsPayload({ from: "2125550199", body: "   " }), null)
  assert.equal(parseIncomingSmsPayload({
    from: "2125550199", body: "x".repeat(MAX_INCOMING_MESSAGE_CHARS + 1),
  }), null)
  assert.equal(parseIncomingSmsPayload({
    from: "2125550199", fromName: "x".repeat(121), body: "Hi",
  }), null)
})

test("rejects malformed shapes and invalid property types", () => {
  assert.equal(parseIncomingSmsPayload(null), null)
  assert.equal(parseIncomingSmsPayload([]), null)
  assert.equal(parseIncomingSmsPayload({ from: 2125550199, body: "Hi" }), null)
  assert.equal(parseIncomingSmsPayload({ from: "2125550199", body: "Hi", channel: 7 }), null)
})
