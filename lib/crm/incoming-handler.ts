import { timingSafeEqual } from "node:crypto"
import {
  MAX_INCOMING_BODY_BYTES,
  parseIncomingSmsPayload,
} from "./incoming-validation"
import type { IncomingSmsPayload } from "./incoming-validation"

type InsertIncomingSms = (payload: IncomingSmsPayload) => Promise<boolean>

function authorizedSecret(received: string | null, expected: string | undefined): boolean {
  if (!received || !expected || expected.length < 32) return false
  const a = Buffer.from(received, "utf8")
  const b = Buffer.from(expected, "utf8")
  return a.length === b.length && timingSafeEqual(a, b)
}

async function readBoundedBody(request: Request): Promise<string | null> {
  const contentLength = request.headers.get("content-length")
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_INCOMING_BODY_BYTES)) {
    return null
  }
  if (!request.body) return null

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_INCOMING_BODY_BYTES) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/**
 * Testable HTTP boundary for the SMS ingress route.
 * Authentication, content type, bounded UTF-8 parsing and strict payload
 * validation happen before the narrow persistence callback is invoked.
 */
export async function handleIncomingSms(
  request: Request,
  expectedSecret: string | undefined,
  insert: InsertIncomingSms,
): Promise<Response> {
  if (!expectedSecret) {
    return Response.json({ error: "ingress_not_configured" }, { status: 503 })
  }
  if (!authorizedSecret(request.headers.get("x-webhook-secret"), expectedSecret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }

  const contentType = (request.headers.get("content-type") || "").toLowerCase().replaceAll(" ", "").replaceAll("\\t", "").replaceAll("\\r", "").replaceAll("\\n", "")
  if (contentType !== "application/json" && contentType !== "application/json;charset=utf-8") {
    return Response.json({ error: "unsupported_media_type" }, { status: 415 })
  }

  const raw = await readBoundedBody(request)
  if (raw === null) {
    return Response.json({ error: "invalid_or_oversized_body" }, { status: 413 })
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 })
  }

  const payload = parseIncomingSmsPayload(parsed)
  if (!payload) {
    return Response.json({ error: "invalid_payload" }, { status: 400 })
  }

  try {
    const inserted = await insert(payload)
    if (!inserted) return Response.json({ error: "crm_ingress_unavailable" }, { status: 503 })
  } catch {
    return Response.json({ error: "crm_ingress_unavailable" }, { status: 503 })
  }

  return Response.json({ ok: true })
}
