import { NextResponse } from "next/server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"
import { uniqueClientIdForPhone } from "@/lib/crm/message-providers"
import { parseMusePhoneInbound } from "@/lib/crm/phone-incoming"
import { crmPushIsConfigured, sendCrmPushToUser } from "@/lib/crm-push"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MAX_BODY_BYTES = 16 * 1024

async function readLimitedBody(request: Request): Promise<string | null> {
  if (!request.body) return ""
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8")
}

async function existingMessage(admin: NonNullable<Awaited<ReturnType<typeof crmSupabaseAdminReady>>>, ownerId: string, externalId: string) {
  const { data, error } = await admin.from("crm_messages").select("id")
    .eq("user_id", ownerId).eq("ext_source", "muse_phone").eq("ext_id", externalId).maybeSingle()
  if (error) return { data: null, error: true }
  return { data, error: false }
}

/**
 * Inbound SMS from the paired Samsung/Muse phone.
 *
 * The phone signs the exact raw body with CRM_PHONE_DISPATCH_SECRET using
 * x-crm-dispatch-timestamp, x-crm-dispatch-request-id and
 * x-crm-dispatch-signature. The server binds every row to CRM_OWNER_USER_ID;
 * the phone cannot choose an owner, lane, direction or status.
 */
export async function POST(request: Request) {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  const ownerId = process.env.CRM_OWNER_USER_ID || ""
  if (secret.length < 32 || !UUID.test(ownerId)) {
    return NextResponse.json({ ok: false, error: "phone_sms_ingress_not_configured" }, { status: 503 })
  }

  const raw = await request.text()
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  }
  const timestamp = request.headers.get("x-crm-dispatch-timestamp") || ""
  const requestId = request.headers.get("x-crm-dispatch-request-id") || ""
  const signature = request.headers.get("x-crm-dispatch-signature") || ""
  if (!verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret)) {
    return NextResponse.json({ ok: false, error: "invalid_phone_sms_signature" }, { status: 401 })
  }

  let payload: unknown
  try { payload = JSON.parse(raw) } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }
  const inbound = parseMusePhoneInbound(payload)
  if (!inbound) return NextResponse.json({ ok: false, error: "invalid_phone_sms_payload" }, { status: 400 })

  const expectedDevice = process.env.CRM_PHONE_INGRESS_DEVICE_ID || ""
  if (expectedDevice && inbound.deviceId !== expectedDevice) {
    return NextResponse.json({ ok: false, error: "phone_sms_device_mismatch" }, { status: 403 })
  }

  const admin = await crmSupabaseAdminReady()
  if (!admin) return NextResponse.json({ ok: false, error: "crm_admin_unavailable" }, { status: 503 })

  const prior = await existingMessage(admin, ownerId, inbound.messageId)
  if (prior.error) return NextResponse.json({ ok: false, error: "crm_message_lookup_failed" }, { status: 502 })
  if (prior.data) return NextResponse.json({ ok: true, duplicate: true, messageId: prior.data.id })

  // Link only when exactly one owner-scoped client has this phone number.
  // A duplicate or ambiguous phone never causes the message to attach to
  // the wrong customer; the inbound message itself is still retained.
  let clientId: string | null = null
  const clients = await admin.from("crm_clients").select("id,phone").eq("user_id", ownerId).limit(1000)
  if (!clients.error) clientId = uniqueClientIdForPhone(clients.data || [], inbound.fromPhone)

  const now = new Date().toISOString()
  const { data: inserted, error: insertError } = await admin.from("crm_messages").insert({
    user_id: ownerId,
    client_id: clientId,
    channel: "SMS",
    lane: "sms_transport",
    fn: "transport",
    direction: "inbound",
    from_name: inbound.fromName,
    from_phone: inbound.fromPhone,
    chat_id: inbound.fromPhone,
    chat_name: inbound.fromName || inbound.fromPhone,
    body: inbound.body,
    status: "pending",
    ext_source: "muse_phone",
    ext_id: inbound.messageId,
    created_at: inbound.receivedAt || now,
    updated_at: now,
  }).select("id").single()

  if (insertError || !inserted) {
    // The database's owner-scoped unique ext-identity index is the final
    // concurrency guard. A duplicate delivery is acknowledged, not inserted
    // twice and not surfaced as a failed SMS.
    if (insertError?.code === "23505") {
      const raced = await existingMessage(admin, ownerId, inbound.messageId)
      if (!raced.error && raced.data) {
        return NextResponse.json({ ok: true, duplicate: true, messageId: raced.data.id })
      }
    }
    return NextResponse.json({ ok: false, error: "crm_message_insert_failed" }, { status: 502 })
  }

  // Push is best-effort: the CRM row is already durable and visible to the
  // 15-second inbox poll even if notifications are unavailable.
  if (crmPushIsConfigured()) {
    const title = "New SMS message"
    const body = (inbound.fromName || inbound.fromPhone) + ": " + inbound.body
    try {
      await sendCrmPushToUser(ownerId, {
        title,
        body: body.slice(0, 240),
        url: "/",
        tag: "crm-incoming-sms-" + inserted.id,
      })
    } catch {}
  }

  return NextResponse.json({ ok: true, received: true, messageId: inserted.id })
}
