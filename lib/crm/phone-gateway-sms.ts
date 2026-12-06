import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Ordinary carrier SMS through the OWNER'S OWN PHONE (line ending 1400).
 *
 * Why this exists: Telnyx Hosted SMS does not accept wireless numbers at all
 * (https://developers.telnyx.com/docs/messaging/messages/hosted-sms), so a
 * Telnyx adapter can never serve the existing Verizon mobile line. An Android
 * SMS-gateway app on the owner's phone keeps number, SIM, carrier and voice
 * untouched: it forwards received SMS to a signed webhook and (later, behind
 * the owner single-use authorization gate) sends through the phone's own SIM.
 *
 * Everything here is PURE: no network, no database, no sending. Outbound is
 * only a request *builder* that no route calls while the gate is false.
 *
 * Verified against the app's published docs on 2026-12-06
 * (https://docs.sms-gate.app/features/webhooks/): headers X-Signature (hex)
 * and X-Timestamp (unix seconds); HMAC-SHA256 over rawBody + timestamp; a
 * +-5 minute window; envelope {deviceId,event,id,payload,webhookId}; payload
 * fields messageId, message, sender, recipient (nullable), simNumber
 * (nullable), receivedAt / sentAt / deliveredAt / failedAt / reason.
 * Still NOT verified: runtime behaviour on the owner's phone and carrier.
 */

export const PHONE_GATEWAY_PROVIDER = "phone_gateway"

export function verifyPhoneGatewayWebhook(
  rawBody: string,
  signature: string,
  timestamp: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!rawBody || !signature || !secret || !/^\d{10}$/.test(timestamp)) return false
  if (Math.abs(nowSeconds - Number(timestamp)) > 300) return false
  const expected = createHmac("sha256", secret).update(rawBody + timestamp, "utf8").digest()
  const given = Buffer.from(signature.trim().toLowerCase(), "hex")
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export function normalizeGatewayPhone(value: unknown): string {
  let digits = String(value || "").replace(/\D/g, "")
  if (digits.length === 10) digits = "1" + digits
  return /^\d{8,15}$/.test(digits) && !digits.startsWith("0") ? digits : ""
}

export function phoneGatewayEventKey(id: unknown): string {
  const v = String(id || "").trim()
  return v && v.length <= 200 ? PHONE_GATEWAY_PROVIDER + ":" + v : ""
}

export type PhoneGatewayEvent =
  | { kind: "received"; eventId: string; deviceId: string; messageId: string; from: string; text: string; at: string }
  | { kind: "status"; eventId: string; deviceId: string; messageId: string; status: "sent" | "delivered" | "failed"; at: string; error: string }
  | { kind: "ignored"; event: string }

const STATUS_EVENTS: Record<string, "sent" | "delivered" | "failed"> = {
  "sms:sent": "sent",
  "sms:delivered": "delivered",
  "sms:failed": "failed",
}

/** Returns null when the body is not a usable event (caller answers 400). */
export function parsePhoneGatewayEvent(rawBody: string): PhoneGatewayEvent | null {
  let json: any
  try { json = JSON.parse(rawBody) } catch { return null }
  if (!json || typeof json !== "object") return null
  const event = String(json.event || json.type || "")
  const p = json.payload && typeof json.payload === "object" ? json.payload : {}
  const eventId = phoneGatewayEventKey(json.id || json.webhookId || p.id)
  const deviceId = String(json.deviceId || "").trim().slice(0, 200)
  const messageId = String(p.messageId || p.id || "").trim().slice(0, 200)
  const when = (v: unknown) => (v && Number.isFinite(Date.parse(String(v))) ? new Date(String(v)).toISOString() : new Date().toISOString())
  if (event === "sms:received") {
    const from = normalizeGatewayPhone(p.sender || p.phoneNumber)
    const text = String(p.message || p.text || "").slice(0, 4096)
    if (!eventId || !messageId || !from || !text) return null
    return { kind: "received", eventId, deviceId, messageId, from, text, at: when(p.receivedAt) }
  }
  if (event in STATUS_EVENTS) {
    if (!eventId || !messageId) return null
    const status = STATUS_EVENTS[event]
    // "delivered" is accepted ONLY from the phone's own delivery report event.
    const stamp = status === "delivered" ? p.deliveredAt : status === "failed" ? p.failedAt : p.sentAt
    return { kind: "status", eventId, deviceId, messageId, status, at: when(stamp), error: status === "failed" ? String(p.reason || p.error || "SMS failed on the phone").slice(0, 500) : "" }
  }
  return { kind: "ignored", event }
}

/**
 * Builds (does NOT send) the gateway send request. No route may call this
 * unless OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY is true and a matching
 * single-use authorization has been consumed for this exact body/recipient.
 */
export function buildPhoneGatewaySendRequest(to: unknown, text: string): { to: string; message: string } | null {
  const digits = normalizeGatewayPhone(to)
  const message = String(text || "")
  if (!digits || !message.trim() || message.length > 1600) return null
  return { to: "+" + digits, message }
}
