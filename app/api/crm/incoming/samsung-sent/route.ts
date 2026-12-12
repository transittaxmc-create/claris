import { createHmac } from "node:crypto"
import { NextResponse } from "next/server"
import { handleCrmIncomingWebhook } from "@/lib/crm/incoming-webhook-handler"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"
import { samsungSentPayloads, type SamsungMessageLike } from "@/lib/crm/samsung-sent-archive"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * §200 — Archivar en Copiloto los SMS que Miguel envió A MANO desde su
 * Samsung (InfiniReach no entrega los salientes manuales). El cron
 * despachador de 2 min lee los enviados del teléfono y los manda aquí
 * firmados con el secreto de despacho; el servidor los convierte con
 * samsungSentPayloads (solo salientes 1-a-1 de la línea de negocio,
 * hora ORIGINAL, dedupe por id del teléfono) y los archiva por el
 * MISMO handler del webhook CRM, firmado del lado servidor. Ningún
 * secreto sale del servidor y nada se envía a clientes: solo archivo.
 */

const BUSINESS_LINE = "19342081400"
const MAX_MESSAGES = 200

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
  let parsed: { messages?: unknown }
  try {
    parsed = JSON.parse(raw || "{}")
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }
  const messages = (Array.isArray(parsed.messages) ? parsed.messages : []).slice(0, MAX_MESSAGES) as SamsungMessageLike[]
  const payloads = samsungSentPayloads(messages, BUSINESS_LINE)
  const webhookSecret = process.env.CRM_WEBHOOK_SIGNING_SECRET || ""
  const tally = { seen: messages.length, archived: 0, duplicates: 0, errors: 0, errorReasons: {} as Record<string, number> }
  for (const payload of payloads) {
    const body = JSON.stringify(payload)
    const ts = String(Math.floor(Date.now() / 1000))
    const sig = "sha256=" + createHmac("sha256", webhookSecret).update(ts + ".").update(body).digest("hex")
    const result = await handleCrmIncomingWebhook(
      new Request("https://internal/api/crm/incoming", {
        method: "POST",
        headers: { "content-type": "application/json", "x-webhook-timestamp": ts, "x-webhook-signature": sig },
        body,
      }),
      {
        secret: webhookSecret,
        accountMap: process.env.CRM_WEBHOOK_ACCOUNT_MAP,
        createAdminClient: crmSupabaseAdmin,
      },
    )
    if (result.status >= 200 && result.status < 300 && result.body.ok && result.body.duplicate) tally.duplicates++
    else if (result.status >= 200 && result.status < 300 && result.body.ok) tally.archived++
    else {
      tally.errors++
      const reason = result.status + ":" + String(result.body.error || "archive_failed")
      tally.errorReasons[reason] = (tally.errorReasons[reason] || 0) + 1
    }
  }
  return NextResponse.json({ ok: true, ...tally })
}
