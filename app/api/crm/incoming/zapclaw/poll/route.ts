import { createHmac } from "node:crypto"
import { NextResponse } from "next/server"
import { zapclawAccountsFromEnv } from "@/lib/crm/zapclaw-accounts"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * §163 — WhatsApp arrival without Miguel entering the ZapClaw panel.
 *
 * ZapClaw's own docs: configuring the webhook (events included) stays in
 * the dashboard on purpose; a standard API key cannot subscribe the
 * "echoes" event, and the Admin API that can needs an owner-created
 * zc_admin_ key. What the standard key CAN do is read the message
 * history: GET /api/v1/send/messages lists sent and received messages,
 * phone-typed sends included. So Copiloto pulls instead of waiting:
 * this route reads each account's recent history with the key already
 * in the server env and replays every message through the SAME webhook
 * handler (signed with the account secret), so filing, dedupe, client
 * matching and the instant alert are identical to a live webhook.
 * Nothing is sent to any client; secrets never leave the server.
 * Called by the existing 2-minute dispatcher with its dispatch
 * signature. A media message pulled this way files its record and
 * caption; the attachment bytes still arrive only via the webhook.
 */

type HistoryMessage = {
  id?: string
  direction?: string
  to?: string
  contactUserId?: string | null
  type?: string
  content?: string | null
  wamid?: string | null
  status?: string
  sentAt?: string | null
  createdAt?: string
}

const MEDIA_TYPES = new Set(["image", "video", "audio", "document", "sticker"])

export function historyToEvent(msg: HistoryMessage, phoneNumberId: string, displayNumber: string) {
  const inbound = msg.direction === "inbound"
  // §166: history returns the wamid with base64 padding ("=" at the
  // end); the webhook validates message_id without it and answered
  // 400 invalid_zapclaw_event to all 49 replays of the 8109 account
  // (measured 2026-12-11; the Dec 8 history importer already stripped
  // it). Stripping the padding keeps the same identifier in the
  // canonical form the webhook and its dedupe keys use.
  const messageId = String(msg.wamid || msg.id || "").replace(/=+$/, "")
  const type = String(msg.type || "text").toLowerCase()
  const content = typeof msg.content === "string" ? msg.content : ""
  const timestamp = msg.sentAt || msg.createdAt || new Date().toISOString()
  const data: Record<string, unknown> = {
    message_id: messageId,
    type: MEDIA_TYPES.has(type) ? type : "text",
    timestamp,
  }
  if (inbound) data.from = String(msg.to || "")
  else data.to = String(msg.to || "")
  if (msg.contactUserId) data.user_id = String(msg.contactUserId)
  if (MEDIA_TYPES.has(type)) {
    data[type] = { caption: content }
  } else {
    // A record never dies for empty content (unknown types included):
    // it files with a placeholder instead of erroring every poll.
    data.text = { body: content || "[WhatsApp " + type + " message]" }
  }
  return {
    event: inbound ? "message.received" : "message.echo",
    timestamp,
    account: { phone_number_id: phoneNumberId, display_phone_number: displayNumber },
    data,
  }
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

  const accounts = zapclawAccountsFromEnv(process.env).filter((a) => a.apiKey)
  if (!accounts.length) return NextResponse.json({ ok: false, error: "zapclaw_api_key_not_configured" }, { status: 503 })
  const base = (process.env.ZAPCLAW_API_BASE_URL || "https://api.zapclaw.app").replace(/\/$/, "")
  const origin = new URL(req.url).origin
  const since = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString()
  const displayByKind: Record<string, string> = { transport: "19342081400", personal: "19342008109" }

  const results: Record<string, { seen: number; imported: number; duplicates: number; errors: number; errorReasons?: Record<string, number>; error?: string; latestAt?: string | null; latestInboundAt?: string | null; latestOutboundAt?: string | null }> = {}
  for (const account of accounts) {
    const tally: { seen: number; imported: number; duplicates: number; errors: number; errorReasons: Record<string, number>; latestAt: string | null; latestInboundAt: string | null; latestOutboundAt: string | null } =
      { seen: 0, imported: 0, duplicates: 0, errors: 0, errorReasons: {}, latestAt: null, latestInboundAt: null, latestOutboundAt: null }
    results[account.id] = tally
    try {
      let cursor: string | null = null
      for (let page = 0; page < 5; page++) {
        const url = new URL(base + "/api/v1/send/messages")
        url.searchParams.set("since", since)
        url.searchParams.set("limit", "100")
        if (cursor) url.searchParams.set("cursor", cursor)
        const res = await fetch(url, { headers: { "X-API-Key": account.apiKey }, cache: "no-store" })
        if (!res.ok) {
          tally.errors++
          results[account.id] = { ...tally, error: "zapclaw_history_http_" + res.status }
          break
        }
        const payload = (await res.json()) as { messages?: HistoryMessage[]; nextCursor?: string | null }
        const messages = Array.isArray(payload.messages) ? payload.messages : []
        // Oldest first so the thread files in order.
        for (const msg of [...messages].reverse()) {
          if (msg.direction === "outbound" && ["failed", "indeterminate", "pending", "queued"].includes(String(msg.status || ""))) continue
          if (!msg.wamid && !msg.id) continue
          tally.seen++
          const msgAt = msg.sentAt || msg.createdAt || null
          if (msgAt && (!tally.latestAt || msgAt > tally.latestAt)) tally.latestAt = msgAt
          if (msgAt && msg.direction === "inbound" && (!tally.latestInboundAt || msgAt > tally.latestInboundAt)) tally.latestInboundAt = msgAt
          if (msgAt && msg.direction !== "inbound" && (!tally.latestOutboundAt || msgAt > tally.latestOutboundAt)) tally.latestOutboundAt = msgAt
          const event = historyToEvent(msg, account.phoneNumberId, displayByKind[account.kind] || "")
          const body = JSON.stringify(event)
          const sig = "sha256=" + createHmac("sha256", account.secret).update(body, "utf8").digest("hex")
          const replay = await fetch(origin + "/api/crm/incoming/zapclaw", {
            method: "POST",
            headers: { "content-type": "application/json", "x-zapclaw-signature": sig },
            body,
            cache: "no-store",
          })
          const answer = (await replay.json().catch(() => ({}))) as { ok?: boolean; duplicate?: boolean; error?: string }
          if (replay.ok && answer.ok && answer.duplicate) tally.duplicates++
          else if (replay.ok && answer.ok) tally.imported++
          else {
            tally.errors++
            // §166: name the failure (status + error code only, never
            // message content) so a silent 49/49 cannot hide again.
            const reason = replay.status + ":" + String(answer.error || "replay_failed")
            tally.errorReasons[reason] = (tally.errorReasons[reason] || 0) + 1
          }
        }
        cursor = payload.nextCursor || null
        if (!cursor || !messages.length) break
      }
    } catch {
      tally.errors++
      results[account.id] = { ...tally, error: "zapclaw_history_unreachable" }
    }
  }
  return NextResponse.json({ ok: true, accounts: results })
}
