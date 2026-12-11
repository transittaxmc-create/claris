import { createHmac, timingSafeEqual } from "node:crypto"
import {
  handleCrmIncomingWebhook,
  type IncomingWebhookDeps,
  type IncomingWebhookResult,
} from "./incoming-webhook-handler.ts"

/**
 * InfiniReach → CRM adapter (§122).
 *
 * InfiniReach (the SMS gateway app on the business Samsung) cannot speak the
 * §96 door's dialect: per its own webhook form it signs HMAC-SHA256 over the
 * RAW POST body only — no timestamp — and sends it as X-Webhook-Signature
 * (its API docs name the same header X-Infini-Reach-Signature). The §96
 * verifier demands a timestamp-bound signature, so an InfiniReach POST could
 * never pass it, no matter the secret.
 *
 * This route verifies InfiniReach's own signature with the SAME
 * CRM_WEBHOOK_SIGNING_SECRET (fails closed 401), translates its documented
 * payload — envelope { event: "message.inbound", data: { messageId, from,
 * to, body } } (help.infinireach.io/api) or the flat shape its GoHighLevel
 * guide shows — into the §96 contract, and re-issues the message through
 * handleCrmIncomingWebhook under a synthetic timestamp-bound signature. The
 * §96 handler stays the single filing path: the owner still comes only from
 * CRM_WEBHOOK_ACCOUNT_MAP, idempotency and the instant server alert are the
 * §96 ones, and nothing here writes to the database itself.
 *
 * A validly-signed payload whose fields are not recognized is NOT filed and
 * NOT rejected: its raw body is captured to the server log and the route
 * answers 200, so no real event is lost while the true payload shape is read
 * from the logs and the translation is closed against evidence.
 */

/** The business line this route serves; the account map key when the payload carries no recipient. */
export const INFINIREACH_ACCOUNT_ID = "19342081400"

const MAX_BODY_BYTES = 64 * 1024
const HEX_64 = /^[0-9a-f]{64}$/i

export type InfiniReachDeps = IncomingWebhookDeps & {
  /** Sink for validly-signed payloads whose fields are not recognized. Defaults to the server log. */
  capture?: (rawBody: string) => void
}

/**
 * Verify InfiniReach's signature: HMAC-SHA256 hex over the exact raw body,
 * with the webhook secret. The value may arrive bare or "sha256="-prefixed.
 * InfiniReach's automation docs verify over JSON.stringify(payload) instead
 * of the raw bytes, so that representation is accepted too — both are HMACs
 * with the same secret over deterministic forms of the same payload; an
 * attacker without the secret can produce neither.
 */
export function verifyInfiniReachSignature(
  rawBody: string,
  signature: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || secret.length < 32 || !signature) return false
  const hex = signature.trim().replace(/^sha256=/i, "")
  if (!HEX_64.test(hex)) return false
  const received = Buffer.from(hex.toLowerCase(), "utf8")
  const candidates = [rawBody]
  try {
    const reserialized = JSON.stringify(JSON.parse(rawBody))
    if (reserialized !== rawBody) candidates.push(reserialized)
  } catch { /* not JSON: the raw-body candidate already ran */ }
  for (const candidate of candidates) {
    const expected = Buffer.from(createHmac("sha256", secret).update(candidate).digest("hex"), "utf8")
    if (expected.length === received.length && timingSafeEqual(expected, received)) return true
  }
  return false
}

export type InfiniReachTranslation =
  | {
      kind: "message"
      message: {
        providerAccountId: string
        externalMessageId: string
        body: string
        from: string
        fromName?: string
        to?: string
        direction: "inbound" | "outbound"
      }
    }
  | { kind: "ignored"; event: string }
  | { kind: "unrecognized" }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value
  }
  return undefined
}

/**
 * Translate a parsed InfiniReach payload into the §96 contract. Accepts the
 * documented envelope (fields under `data`) and the documented flat shape
 * (fields at the top level). Inbound events (message.inbound /
 * message.received) and the sent event (message.sent, §161 — Miguel
 * envió desde su teléfono) are translated; any other event is reported
 * as ignored so the route can ack it without filing anything. A
 * message.sent payload without the message text (the shape in
 * InfiniReach's older docs) is unrecognized: captured to the log and
 * acked, never filed as an empty record.
 */
export function translateInfiniReachPayload(parsed: Record<string, unknown>): InfiniReachTranslation {
  const event = typeof parsed.event === "string" ? parsed.event : ""
  const sentEvent = event === "message.sent" || event === "message.outbound"
  if (event && !sentEvent && event !== "message.inbound" && event !== "message.received") {
    return { kind: "ignored", event }
  }
  const src = isPlainObject(parsed.data) ? parsed.data : parsed
  const dirRaw = String(src.direction || "").toLowerCase()
  const direction: "inbound" | "outbound" =
    sentEvent || dirRaw === "out" || dirRaw === "outbound" ? "outbound" : "inbound"
  const body = firstString(src.body, src.message)
  const from = firstString(src.from, src.e164From) || (direction === "outbound" ? "+" + INFINIREACH_ACCOUNT_ID : undefined)
  const externalMessageId = firstString(src.messageId, src.message_id, src.externalMessageId, src._id)
  const to = firstString(src.to, src.e164To)
  if (!body || !from || !externalMessageId || (direction === "outbound" && !to)) {
    return { kind: "unrecognized" }
  }
  const accountDigits = direction === "outbound"
    ? from.replace(/\D/g, "")
    : (to ? to.replace(/\D/g, "") : "")
  return {
    kind: "message",
    message: {
      providerAccountId: accountDigits || INFINIREACH_ACCOUNT_ID,
      externalMessageId,
      body,
      from,
      fromName: firstString(src.fromName),
      to,
      direction,
    },
  }
}

/** Framework-independent adapter; the dependency seam keeps its tests fully offline. */
export async function handleInfiniReachWebhook(request: Request, deps: InfiniReachDeps): Promise<IncomingWebhookResult> {
  const rawBody = await request.text().catch(() => "")
  if (!rawBody || Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return { status: 400, body: { error: "invalid_or_oversized_body" } }
  }
  const signature = request.headers.get("x-webhook-signature") ?? request.headers.get("x-infini-reach-signature")
  if (!verifyInfiniReachSignature(rawBody, signature, deps.secret)) {
    return { status: 401, body: { error: "unauthorized" } }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return { status: 400, body: { error: "invalid_json" } }
  }
  if (!isPlainObject(parsed)) return { status: 400, body: { error: "invalid_json" } }

  const translation = translateInfiniReachPayload(parsed)
  if (translation.kind === "ignored") {
    return { status: 200, body: { ok: true, ignored: true, event: translation.event } }
  }
  if (translation.kind === "unrecognized") {
    const capture = deps.capture ?? ((raw: string) => {
      console.log("[infinireach] unrecognized signed payload captured for inspection:", raw.slice(0, 4096))
    })
    try { capture(rawBody) } catch { /* capture must never break the ack */ }
    return { status: 200, body: { ok: true, captured: true } }
  }

  // Re-issue through the §96 handler under its own timestamp-bound signature.
  // The signature verified above guarantees deps.secret is present and long
  // enough; the handler re-verifies with the same secret and resolves the
  // owner from the account map alone.
  const nowMs = deps.nowMs ?? Date.now()
  const timestamp = String(Math.floor(nowMs / 1000))
  const m = translation.message
  const crmRaw = JSON.stringify({
    providerAccountId: m.providerAccountId,
    externalMessageId: m.externalMessageId,
    body: m.body,
    from: m.from,
    ...(m.fromName ? { fromName: m.fromName } : {}),
    ...(m.to ? { to: m.to } : {}),
    direction: m.direction,
    channel: "SMS",
  })
  const crmSignature = "sha256=" + createHmac("sha256", deps.secret as string).update(timestamp + ".").update(crmRaw).digest("hex")
  const synthetic = new Request("https://infinireach-adapter.invalid/api/crm/incoming", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-timestamp": timestamp,
      "x-webhook-signature": crmSignature,
    },
    body: crmRaw,
  })
  return handleCrmIncomingWebhook(synthetic, deps)
}
