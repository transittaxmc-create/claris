import { createHash } from "node:crypto"
import type { SupabaseClient } from "@supabase/supabase-js"

export const CRM_MESSAGE_MEDIA_BUCKET = "crm-client-photos"
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_AUDIO_VIDEO_BYTES = 16 * 1024 * 1024
const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024

const ALLOWED_MIME = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/heic",
  "video/mp4", "video/3gpp", "video/quicktime",
  "audio/ogg", "audio/mpeg", "audio/mp4", "audio/aac", "audio/amr", "audio/3gpp", "audio/wav",
  "application/pdf", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel", "application/vnd.ms-powerpoint",
  "text/plain", "application/zip",
])

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic",
  "video/mp4": "mp4", "video/3gpp": "3gp", "video/quicktime": "mov",
  "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac", "audio/amr": "amr", "audio/3gpp": "3gp", "audio/wav": "wav",
  "application/pdf": "pdf", "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-excel": "xls", "application/vnd.ms-powerpoint": "ppt",
  "text/plain": "txt", "application/zip": "zip",
}

function maxBytesFor(mime: string): number {
  if (mime.startsWith("image/")) return MAX_IMAGE_BYTES
  if (mime.startsWith("audio/") || mime.startsWith("video/")) return MAX_AUDIO_VIDEO_BYTES
  return MAX_DOCUMENT_BYTES
}

function safeFilename(value: unknown, fallback: string): string {
  const raw = typeof value === "string" ? value : ""
  const leaf = raw.split(/[\\/]/).pop() || fallback
  return leaf.replace(/[\r\n\0"]/g, "_").slice(0, 180) || fallback
}

export async function downloadZapClawMediaToPrivateStorage(
  admin: SupabaseClient,
  userId: string,
  eventKey: string,
  media: Record<string, unknown>,
  /** §124: the API key of the ZapClaw account the media arrived on.
   *  Defaults to the original account's ZAPCLAW_API_KEY. */
  apiKeyOverride?: string,
): Promise<Record<string, unknown>> {
  const mediaId = String(media.id || media.media_id || "")
  const expectedMime = String(media.mime_type || "").split(";")[0].trim().toLowerCase()
  const apiKey = apiKeyOverride || process.env.ZAPCLAW_API_KEY || ""
  const base = (process.env.ZAPCLAW_API_BASE_URL || "https://api.zapclaw.app").replace(/\/$/, "")
  if (!apiKey || !/^[A-Za-z0-9._:-]{1,200}$/.test(mediaId) || !ALLOWED_MIME.has(expectedMime)) {
    throw new Error("zapclaw_media_metadata_invalid_or_api_not_configured")
  }

  const response = await fetch(base + "/api/v1/media/" + encodeURIComponent(mediaId), {
    method: "GET",
    headers: { "X-API-Key": apiKey, Accept: "application/octet-stream" },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new Error("zapclaw_media_download_failed")
  const actualMime = String(response.headers.get("content-type") || expectedMime).split(";")[0].trim().toLowerCase()
  const mime = actualMime === "application/octet-stream" ? expectedMime : actualMime
  if (mime !== expectedMime || !ALLOWED_MIME.has(mime)) throw new Error("zapclaw_media_content_type_mismatch")
  const maxBytes = maxBytesFor(mime)
  const advertisedLength = Number(response.headers.get("content-length") || 0)
  if (advertisedLength > maxBytes) throw new Error("zapclaw_media_file_too_large")
  const bytes = Buffer.from(await response.arrayBuffer())
  if (!bytes.length || bytes.length > maxBytes) throw new Error("zapclaw_media_file_too_large")
  const digest = createHash("sha256").update(bytes).digest()
  const sha256 = digest.toString("hex")
  const expectedSha = String(media.sha256 || "").trim()
  if (expectedSha && expectedSha.toLowerCase() !== sha256 && expectedSha !== digest.toString("base64")) {
    throw new Error("zapclaw_media_hash_mismatch")
  }

  const extension = EXTENSIONS[mime]
  const filename = safeFilename(media.filename || media.file_name, mediaId + "." + extension)
  const path = userId + "/messages/" + eventKey + "/" + mediaId + "." + extension
  const { error: uploadError } = await admin.storage.from(CRM_MESSAGE_MEDIA_BUCKET).upload(path, bytes, {
    contentType: mime, upsert: true, cacheControl: "0",
  })
  if (uploadError) throw new Error("crm_private_message_media_upload_failed")

  return {
    type: String(media.type || "document"),
    id: mediaId,
    filename,
    mime_type: mime,
    size: bytes.length,
    sha256,
    storage_bucket: CRM_MESSAGE_MEDIA_BUCKET,
    storage_path: path,
    storage_status: "stored",
  }
}
