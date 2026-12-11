import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmSession } from "@/lib/crm/square"
import { CRM_MESSAGE_MEDIA_BUCKET } from "@/lib/crm/message-media"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const ALLOWED_MIME = new Set([
  "image/jpeg","image/png","image/webp","image/gif","image/heic",
  "video/mp4","video/3gpp","video/quicktime",
  "audio/ogg","audio/mpeg","audio/mp4","audio/aac","audio/amr","audio/3gpp","audio/wav",
  "application/pdf","application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel","application/vnd.ms-powerpoint","text/plain","application/zip",
])

function safeFilename(value: unknown): string {
  return (typeof value === "string" ? value : "attachment")
    .split(/[\\/]/).pop()!.replace(/[\r\n\0"]/g, "_").slice(0, 180) || "attachment"
}

export async function GET(req: Request) {
  const session = await getCrmSession()
  if (!session) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "crm_media_storage_not_configured" }, { status: 503 })

  const params = new URL(req.url).searchParams
  const messageId = params.get("messageId") || ""
  const index = Number(params.get("index") || 0)
  if (!UUID.test(messageId) || !Number.isInteger(index) || index < 0 || index > 9) {
    return NextResponse.json({ ok: false, error: "invalid_media_reference" }, { status: 400 })
  }
  const { data: row, error: readError } = await session.supabase.from("crm_messages")
    .select("id,media").eq("id", messageId).eq("user_id", session.userId).maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "crm_message_media_lookup_failed" }, { status: 503 })
  if (!row || !Array.isArray(row.media) || !row.media[index]) {
    return NextResponse.json({ ok: false, error: "crm_message_media_not_found" }, { status: 404 })
  }
  const item = row.media[index] as Record<string, unknown>
  const bucket = String(item.storage_bucket || "")
  const path = String(item.storage_path || "")
  if (bucket !== CRM_MESSAGE_MEDIA_BUCKET || !path.startsWith(session.userId + "/messages/")) {
    return NextResponse.json({ ok: false, error: "crm_message_media_path_not_owned" }, { status: 404 })
  }
  const { data: file, error: downloadError } = await admin.storage.from(CRM_MESSAGE_MEDIA_BUCKET).download(path)
  if (downloadError || !file) return NextResponse.json({ ok: false, error: "crm_message_media_download_failed" }, { status: 404 })

  // §177 auditoría bóveda: metadatos solamente, nunca contenido.
  try { await admin.from("crm_vault_audit").insert({ user_id: session.userId, message_id: messageId, storage_path: path, action: "download" }) } catch {}
  const mime = String(item.mime_type || "application/octet-stream")
  if (!ALLOWED_MIME.has(mime)) return NextResponse.json({ ok: false, error: "crm_message_media_type_not_allowed" }, { status: 404 })
  const filename = safeFilename(item.filename)
  const inline = mime.startsWith("image/") || mime.startsWith("video/") || mime.startsWith("audio/")
  const disposition = inline ? "inline" : "attachment"
  return new Response(file, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(file.size),
      "Content-Disposition": disposition + "; filename*=UTF-8''" + encodeURIComponent(filename),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "ETag": String(item.sha256 || ""),
    },
  })
}
