import { NextResponse } from "next/server"
import { createHash, randomUUID } from "node:crypto"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"
import { CRM_MESSAGE_MEDIA_BUCKET } from "@/lib/crm/message-media"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** §204 TEXT RECEIPT = imagen. El SMS de Copiloto (Samsung) no
 *  adjunta; la ruta real con adjunto es WhatsApp/ZapClaw
 *  send/media. Aquí la imagen queda en storage privado y el
 *  mensaje aprobado/queued con media stored; el envío lo hace
 *  /api/crm/send/provider con sus puertas (consentimiento etc). */
export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ ok: false, error: auth.error || "unauthorized" }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "crm_storage_not_configured" }, { status: 503 })
  let form: FormData
  try { form = await req.formData() } catch { return NextResponse.json({ ok: false, error: "invalid_form" }, { status: 400 }) }
  const file = form.get("file")
  const reservationId = String(form.get("reservationId") || "")
  const clientId = String(form.get("clientId") || "")
  const toRaw = String(form.get("to") || "").replace(/\D/g, "")
  const to = toRaw.length === 10 ? "1" + toRaw : toRaw
  /* §207: imagen sola, sin caption/texto encima (Miguel foto 21:35). */
  const caption = String(form.get("caption") || "").slice(0, 500)
  if (!(file instanceof File) || file.type !== "image/png" || file.size < 100 || file.size > 5 * 1024 * 1024)
    return NextResponse.json({ ok: false, error: "receipt_image_invalid" }, { status: 400 })
  if (!UUID.test(reservationId) || to.length < 11 || to.length > 15)
    return NextResponse.json({ ok: false, error: "receipt_recipient_invalid" }, { status: 400 })
  const { data: res } = await auth.session.supabase.from("crm_reservations")
    .select("id,client_id").eq("id", reservationId).eq("user_id", auth.session.userId).maybeSingle()
  if (!res) return NextResponse.json({ ok: false, error: "reservation_not_found" }, { status: 404 })
  const messageId = randomUUID()
  const bytes = Buffer.from(await file.arrayBuffer())
  const path = `${auth.session.userId}/messages/receipt-${messageId}/receipt.png`
  const { error: upErr } = await admin.storage.from(CRM_MESSAGE_MEDIA_BUCKET)
    .upload(path, bytes, { contentType: "image/png", upsert: false, cacheControl: "0" })
  if (upErr) return NextResponse.json({ ok: false, error: "receipt_image_store_failed" }, { status: 503 })
  const now = new Date().toISOString()
  const media = [{
    type: "image", filename: "island-city-transit-receipt.png", mime_type: "image/png",
    size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
    storage_bucket: CRM_MESSAGE_MEDIA_BUCKET, storage_path: path, storage_status: "stored",
  }]
  const { error } = await admin.from("crm_messages").insert({
    id: messageId, user_id: auth.session.userId,
    client_id: UUID.test(clientId) ? clientId : (res.client_id || null),
    reservation_id: reservationId, channel: "WhatsApp", lane: "wa_business_transport", fn: "transport",
    direction: "outbound", status: "approved", send_state: "queued",
    from_name: "Island City Transit", from_phone: to, to_phone: to,
    body: caption, approved_reply: caption, approved_at: now, media,
    created_at: now, updated_at: now,
  })
  if (error) return NextResponse.json({ ok: false, error: "receipt_message_queue_failed" }, { status: 503 })
  return NextResponse.json({ ok: true, messageId, channel: "whatsapp_image" })
}
