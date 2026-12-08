import { NextResponse } from "next/server"
import { getCrmMfaSession } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type ZapDelivery = {
  id?: string
  eventType?: string
  responseStatus?: number | null
  attempt?: number
  status?: string
  contentStored?: boolean
  createdAt?: string
  integrationMode?: string
  reason?: string | null
  failureCode?: string | null
}

function authorizeZapClawOwner(userId: string): boolean {
  // Misma cadena de respaldo que la ruta del webhook (zapclaw/route.ts):
  // si CRM_WEBHOOK_OWNER_ID falta en el entorno, el audit no queda ciego
  // con owner_only — cae a las mismas variables que el webhook acepta.
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_PHONE_DISPATCH_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
  return !!ownerId && userId === ownerId
}

function zapclawConfig() {
  const apiKey = process.env.ZAPCLAW_API_KEY || ""
  const base = (process.env.ZAPCLAW_API_BASE_URL || "https://api.zapclaw.app").replace(/\/$/, "")
  return apiKey ? { apiKey, base } : null
}

async function zapclawRequest<T>(url: string, apiKey: string, init?: RequestInit): Promise<{ response: Response; data: T }> {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", "X-API-Key": apiKey, ...(init?.headers || {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })
  const data = await response.json().catch(() => ({})) as T
  return { response, data }
}

/** Owner-only recovery view for ZapClaw's durable native-webhook delivery log. */
export async function GET() {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  if (!authorizeZapClawOwner(auth.session.userId)) return NextResponse.json({ ok: false, error: "owner_only" }, { status: 403 })
  const cfg = zapclawConfig()
  if (!cfg) return NextResponse.json({ ok: false, error: "zapclaw_delivery_audit_not_configured" }, { status: 503 })

  try {
    const states = ["failed", "pending", "retrying"] as const
    const results = await Promise.all(states.map(status =>
      zapclawRequest<{ deliveries?: ZapDelivery[]; total?: number }>(
        cfg.base + "/api/v1/webhook/deliveries?integrationMode=native&status=" + status + "&limit=50&offset=0",
        cfg.apiKey,
      ),
    ))
    if (results.some(item => !item.response.ok)) {
      return NextResponse.json({ ok: false, error: "zapclaw_delivery_audit_unavailable" }, { status: 502 })
    }
    const deliveries = results.flatMap(item => item.data.deliveries || [])
      .filter(item => item.integrationMode === "native")
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .slice(0, 100)
      .map(item => ({
        id: item.id || "",
        eventType: item.eventType || "",
        status: item.status || "unknown",
        responseStatus: item.responseStatus ?? null,
        attempt: item.attempt ?? 0,
        contentStored: item.contentStored === true,
        createdAt: item.createdAt || "",
        reason: item.reason || "",
        failureCode: item.failureCode || "",
        canRedeliver: item.status === "failed" && item.contentStored === true && !!item.id && ["message.received", "message.echo", "message.status"].includes(String(item.eventType || "")),
      }))
    return NextResponse.json({ ok: true, deliveries, count: deliveries.length })
  } catch {
    return NextResponse.json({ ok: false, error: "zapclaw_delivery_audit_unavailable" }, { status: 502 })
  }
}

/** Re-deliver one failed inbound webhook to this CRM endpoint; never sends a customer message. */
export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  if (!authorizeZapClawOwner(auth.session.userId)) return NextResponse.json({ ok: false, error: "owner_only" }, { status: 403 })
  const cfg = zapclawConfig()
  if (!cfg) return NextResponse.json({ ok: false, error: "zapclaw_delivery_audit_not_configured" }, { status: 503 })

  let body: { deliveryId?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 }) }
  const deliveryId = typeof body.deliveryId === "string" ? body.deliveryId : ""
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deliveryId)) {
    return NextResponse.json({ ok: false, error: "invalid_delivery_id" }, { status: 400 })
  }

  try {
    const detail = await zapclawRequest<ZapDelivery>(
      cfg.base + "/api/v1/webhook/deliveries/" + encodeURIComponent(deliveryId),
      cfg.apiKey,
    )
    if (!detail.response.ok) return NextResponse.json({ ok: false, error: "zapclaw_delivery_not_found" }, { status: detail.response.status === 404 ? 404 : 502 })
    if (detail.data.integrationMode !== "native" || detail.data.status !== "failed" || detail.data.contentStored !== true || !["message.received", "message.echo", "message.status"].includes(String(detail.data.eventType || ""))) {
      return NextResponse.json({ ok: false, error: "zapclaw_delivery_not_redeliverable" }, { status: 409 })
    }

    const replay = await zapclawRequest<{ queued?: number; skippedOnHold?: number; skippedNotStored?: number; error?: string }>(
      cfg.base + "/api/v1/webhook/deliveries/redeliver",
      cfg.apiKey,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [deliveryId] }) },
    )
    if (replay.response.status !== 202 || typeof replay.data.queued !== "number") {
      return NextResponse.json({ ok: false, error: "zapclaw_redelivery_not_queued" },
        { status: replay.response.status === 409 ? 409 : replay.response.status === 429 ? 429 : 502 })
    }
    return NextResponse.json({
      ok: true,
      originalDeliveryId: deliveryId,
      queued: replay.data.queued,
      skippedOnHold: replay.data.skippedOnHold || 0,
      skippedNotStored: replay.data.skippedNotStored || 0,
      status: replay.data.queued > 0 ? "queued_for_webhook_redelivery" : "no_new_redelivery_queued",
      customerMessageSent: false,
    }, { status: 202 })
  } catch {
    return NextResponse.json({ ok: false, error: "zapclaw_redelivery_unavailable" }, { status: 502 })
  }
}
