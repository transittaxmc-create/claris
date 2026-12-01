import assert from "node:assert/strict"
import test from "node:test"
import { handleIncomingSms } from "../lib/crm/incoming-handler.ts"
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


const WEBHOOK_SECRET = "test-only-secret-that-is-at-least-32-bytes-long"
const validSms = JSON.stringify({
  channel: "sms",
  from: "+1 (212) 555-0199",
  fromName: "Ana",
  body: "Need a ride tomorrow",
})
function ingressRequest(body: string, headers: Record<string, string> = {}) {
  return new Request("https://example.test/api/crm/incoming", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-secret": WEBHOOK_SECRET,
      ...headers,
    },
    body,
  })
}
async function responseError(response: Response) {
  return (await response.json() as { error?: string }).error
}

test("HTTP ingress fails closed when the webhook secret is not configured", async () => {
  let calls = 0
  const response = await handleIncomingSms(
    ingressRequest(validSms),
    undefined,
    async () => { calls++; return true },
  )
  assert.equal(response.status, 503)
  assert.equal(await responseError(response), "ingress_not_configured")
  assert.equal(calls, 0)
})

test("HTTP ingress rejects a missing, short, or incorrect secret before reading or inserting", async () => {
  let calls = 0
  const insert = async () => { calls++; return true }
  const missing = await handleIncomingSms(
    new Request("https://example.test/api/crm/incoming", { method: "POST", body: validSms }),
    WEBHOOK_SECRET,
    insert,
  )
  assert.equal(missing.status, 401)
  const shortSecret = await handleIncomingSms(
    ingressRequest(validSms, { "x-webhook-secret": "short" }),
    WEBHOOK_SECRET,
    insert,
  )
  assert.equal(shortSecret.status, 401)
  const wrong = await handleIncomingSms(
    ingressRequest(validSms, { "x-webhook-secret": "wrong-secret-that-is-at-least-32-bytes-long" }),
    WEBHOOK_SECRET,
    insert,
  )
  assert.equal(wrong.status, 401)
  assert.equal(calls, 0)
})

test("HTTP ingress requires JSON content type", async () => {
  let calls = 0
  const response = await handleIncomingSms(
    ingressRequest(validSms, { "content-type": "text/plain" }),
    WEBHOOK_SECRET,
    async () => { calls++; return true },
  )
  assert.equal(response.status, 415)
  assert.equal(await responseError(response), "unsupported_media_type")
  assert.equal(calls, 0)
})

test("HTTP ingress enforces the body byte limit before parsing", async () => {
  let calls = 0
  const response = await handleIncomingSms(
    ingressRequest("x".repeat(16 * 1024 + 1)),
    WEBHOOK_SECRET,
    async () => { calls++; return true },
  )
  assert.equal(response.status, 413)
  assert.equal(await responseError(response), "invalid_or_oversized_body")
  assert.equal(calls, 0)
})

test("HTTP ingress rejects invalid UTF-8 before JSON parsing", async () => {
  let calls = 0
  const response = await handleIncomingSms(
    new Request("https://example.test/api/crm/incoming", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-webhook-secret": WEBHOOK_SECRET,
      },
      body: new Uint8Array([0xff, 0xfe]),
    }),
    WEBHOOK_SECRET,
    async () => { calls++; return true },
  )
  assert.equal(response.status, 413)
  assert.equal(await responseError(response), "invalid_or_oversized_body")
  assert.equal(calls, 0)
})

test("HTTP ingress rejects malformed JSON and invalid SMS payloads", async () => {
  let calls = 0
  const insert = async () => { calls++; return true }
  const malformed = await handleIncomingSms(ingressRequest("{"), WEBHOOK_SECRET, insert)
  assert.equal(malformed.status, 400)
  assert.equal(await responseError(malformed), "invalid_json")
  const invalid = await handleIncomingSms(
    ingressRequest(JSON.stringify({ channel: "WhatsApp", from: "2125550199", body: "Hi" })),
    WEBHOOK_SECRET,
    insert,
  )
  assert.equal(invalid.status, 400)
  assert.equal(await responseError(invalid), "invalid_payload")
  assert.equal(calls, 0)
})

test("HTTP ingress persists only validated normalized SMS and returns success", async () => {
  const inserted: unknown[] = []
  const response = await handleIncomingSms(
    ingressRequest(validSms),
    WEBHOOK_SECRET,
    async (payload) => { inserted.push(payload); return true },
  )
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
  assert.deepEqual(inserted, [{
    from: "12125550199",
    fromName: "Ana",
    body: "Need a ride tomorrow",
  }])
})

test("HTTP ingress reports persistence failure without claiming success", async () => {
  const falseResult = await handleIncomingSms(
    ingressRequest(validSms),
    WEBHOOK_SECRET,
    async () => false,
  )
  assert.equal(falseResult.status, 503)
  assert.equal(await responseError(falseResult), "crm_ingress_unavailable")
  const thrown = await handleIncomingSms(
    ingressRequest(validSms),
    WEBHOOK_SECRET,
    async () => { throw new Error("synthetic database failure") },
  )
  assert.equal(thrown.status, 503)
  assert.equal(await responseError(thrown), "crm_ingress_unavailable")
})
