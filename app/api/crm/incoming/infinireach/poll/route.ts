import { createHmac } from "node:crypto"
import { NextResponse } from "next/server"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * §164 — SMS arrival/record without the InfiniReach panel tick.
 *
 * Miguel (2026-12-11): the problem is also with SMS. Evidence: inbound
 * SMS DOES enter alone (Shah's 2026-12-10 texts filed in the cloud,
 * pending); what never files is the SMS Miguel sends by hand, because
 * InfiniReach's webhook is subscribed to message.inbound only and
 * webhook events are dashboard-configured (Automations → Webhooks).
 * InfiniReach's API can read the history instead: GET /api/v1/messages
 * (in + out, channel filter) with an X-API-Key. This route pulls the
 * last 72h of SMS with INFINIREACH_API_KEY from the server env and
 * replays each message through the SAME signed InfiniReach adapter —
 * same §96 filing, dedupe by external id, client match and instant
 * alert. Nothing is sent to any client; secrets never leave the server.
 * Until the key exists in the env this answers 503 naming the missing
 * piece; the webhook path keeps working exactly as before.
 */

type HistoryMessage = {
  _id?: string
  direction?: string
  e164From?: string
  e164To?: string
  body?: string
  status?: string
  channel?: string
  createdAt?: string
}

export async function POST(req: Request) {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  if (secret.length < 32) return NextResponse.json({ ok: false, error: "phone_dispatch_not_configured" }, { status: 503 })
  const raw = await req.text()
  const timestamp = req.headers.get("x-crm-dispatch-timestamp") || ""
  const requestId = req.headers.get("x-crm-dispatch-request-id") || ""
  const signature = req.headers.get("x-crm-dispatch-signature") || ""
  if (!verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret)) {
    return NextResponse.json({ ok: false, error: "invalid_dispatch_signature" }, { status: 401 })
  }
  const apiKey = (process.env.INFINIREACH_API_KEY || "").trim()
  if (!apiKey) return NextResponse.json({ ok: false, error: "infinireach_api_key_not_configured" }, { status: 503 })
  const webhookSecret = process.env.CRM_WEBHOOK_SIGNING_SECRET || ""
  if (webhookSecret.length < 32) return NextResponse.json({ ok: false, error: "webhook_secret_not_configured" }, { status: 503 })

  const base = (process.env.INFINIREACH_API_BASE_URL || "https://api.infinireach.io").replace(/\/$/, "")
  const origin = new URL(req.url).origin
  const since = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString()
  const tally = { seen: 0, imported: 0, duplicates: 0, errors: 0 }

  try {
    const url = new URL(base + "/api/v1/messages")
    url.searchParams.set("channel", "sms")
    url.searchParams.set("since", since)
    url.searchParams.set("limit", "100")
    url.searchParams.set("order", "asc")
    const res = await fetch(url, { headers: { "X-API-Key": apiKey }, cache: "no-store" })
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: "infinireach_history_http_" + res.status, ...tally }, { status: 502 })
    }
    const payload = (await res.json()) as { messages?: HistoryMessage[] }
    const messages = Array.isArray(payload.messages) ? payload.messages : []
    for (const msg of messages) {
      const outbound = String(msg.direction || "").toLowerCase() === "out"
      if (outbound && ["failed", "queued", "pending"].includes(String(msg.status || "").toLowerCase())) continue
      if (!msg._id || !msg.body) continue
      tally.seen++
      const envelope = {
        event: outbound ? "message.sent" : "message.inbound",
        timestamp: msg.createdAt || new Date().toISOString(),
        data: {
          messageId: msg._id,
          direction: outbound ? "out" : "in",
          from: msg.e164From || "",
          to: msg.e164To || "",
          body: msg.body,
          status: msg.status || "",
        },
      }
      const body = JSON.stringify(envelope)
      const sig = createHmac("sha256", webhookSecret).update(body).digest("hex")
      const replay = await fetch(origin + "/api/crm/incoming/infinireach", {
        method: "POST",
        headers: { "content-type": "application/json", "x-webhook-signature": sig },
        body,
        cache: "no-store",
      })
      const answer = (await replay.json().catch(() => ({}))) as { ok?: boolean; duplicate?: boolean }
      if (replay.ok && answer.duplicate) tally.duplicates++
      else if (replay.ok) tally.imported++
      else tally.errors++
    }
  } catch {
    return NextResponse.json({ ok: false, error: "infinireach_history_unreachable", ...tally }, { status: 502 })
  }
  return NextResponse.json({ ok: true, ...tally })
}
