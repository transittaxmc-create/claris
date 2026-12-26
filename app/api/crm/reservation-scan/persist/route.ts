import { NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { matchesReservationImageSignature, sanitizeReservationScanBooking } from "@/lib/crm/reservation-scan-validation"
import { reservationScanAttemptKey, reservationScanDedupeKey, reservationScanImageHash, reservationScanMessageBody } from "@/lib/crm/reservation-scan-provenance"
import { verifyReservationScanToken } from "@/lib/crm/reservation-scan-token"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_IMAGES = 8
const MAX_IMAGE_BYTES = 6 * 1024 * 1024
const MIME_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }

type InputImage = { imageIndex: number; mimeType: string; name: string; data: string }
type RequestBody = { booking?: unknown; scanToken?: string; bookingIndex?: number; images?: InputImage[]; scanBatchId?: string }

function decodeImage(image: InputImage): Uint8Array | null {
  if (!image || !MIME_EXT[image.mimeType] || typeof image.data !== "string") return null
  const clean = image.data.replace(/^data:[^;]+;base64,/, "")
  if (!clean || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) return null
  if (clean.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3)) return null
  try {
    const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0))
    return bytes.length <= MAX_IMAGE_BYTES && matchesReservationImageSignature(bytes, image.mimeType) ? bytes : null
  } catch { return null }
}

export async function POST(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  const { data: claims, error: authError } = await supabase.auth.getClaims()
  const userId = (claims?.claims as { sub?: string } | undefined)?.sub
  if (authError || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  let rawBody = ""
  try { rawBody = await req.text() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (rawBody.length > 32 * 1024 * 1024) return NextResponse.json({ error: "request_too_large" }, { status: 413 })
  let body: RequestBody
  try { body = JSON.parse(rawBody) as RequestBody } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (!Array.isArray(body.images) || body.images.length < 1 || body.images.length > MAX_IMAGES) {
    return NextResponse.json({ error: "select_1_to_8_evidence_images" }, { status: 400 })
  }
  const token = String(body.scanToken || "")
  const tokenIndex = Number(body.bookingIndex)
  const verifiedOriginal =
    (process.env.GEMINI_API_KEY?.trim() ? verifyReservationScanToken(token, userId, process.env.GEMINI_API_KEY.trim(), tokenIndex) : null) ||
    (process.env.DEEPSEEK_API_KEY?.trim() ? verifyReservationScanToken(token, userId, process.env.DEEPSEEK_API_KEY.trim(), tokenIndex) : null)
  const booking = sanitizeReservationScanBooking(body.booking, 8)
  const originalBooking = sanitizeReservationScanBooking(verifiedOriginal, 8)
  if (!booking || !originalBooking) return NextResponse.json({ error: "invalid_or_expired_scan_token" }, { status: 400 })
  const selectedIndices = booking.imageIndices as number[]
  const decoded = body.images.map((image) => ({ image, bytes: decodeImage(image) }))
  if (decoded.some((item) => !item.bytes)) return NextResponse.json({ error: "invalid_evidence_image" }, { status: 400 })
  const indices = decoded.map((item) => item.image.imageIndex)
  if (new Set(indices).size !== indices.length || indices.some((n) => !Number.isInteger(n) || n < 1 || n > 8)) {
    return NextResponse.json({ error: "invalid_evidence_indices" }, { status: 400 })
  }
  if (!selectedIndices.length || selectedIndices.some((n) => !indices.includes(n))) {
    return NextResponse.json({ error: "confirm_booking_image_grouping" }, { status: 400 })
  }
  const selected = decoded.filter((item) => selectedIndices.includes(item.image.imageIndex))
  const hashes = selected.map((item) => reservationScanImageHash(item.bytes!))
  const dedupeKey = reservationScanDedupeKey(userId, booking)
  const scanBatchId = typeof body.scanBatchId === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(body.scanBatchId) ? body.scanBatchId : randomUUID()
  const attemptKey = reservationScanAttemptKey(userId, scanBatchId, booking, hashes)

  // Fail closed until the approved schema migration has been applied.
  const schema = await supabase.from("crm_messages")
    .select("id,lane,fn,direction,source_type,source_platform,source_reference,source_metadata,extraction_original,extraction_reviewed,evidence,evidence_hashes,dedupe_key,scan_attempt_key,source_review_state")
    .eq("user_id", userId).limit(1)
  if (schema.error) {
    return NextResponse.json({ error: "scanner_schema_not_ready", detail: "Apply and verify the separately approved CRM migration before saving scanner messages." }, { status: 409 })
  }

  const retry = await supabase.from("crm_messages").select("*")
    .eq("user_id", userId).eq("source_type", "reservation_scan").eq("scan_attempt_key", attemptKey).maybeSingle()
  if (retry.error) return NextResponse.json({ error: "scanner_retry_check_failed" }, { status: 502 })
  if (retry.data) return NextResponse.json({ ok: true, duplicate: true, message: retry.data })

  if (dedupeKey) {
    const duplicate = await supabase.from("crm_messages").select("*")
      .eq("user_id", userId).eq("source_type", "reservation_scan").eq("dedupe_key", dedupeKey).maybeSingle()
    if (duplicate.error) return NextResponse.json({ error: "scanner_dedupe_check_failed" }, { status: 502 })
    if (duplicate.data) return NextResponse.json({ ok: true, duplicate: true, message: duplicate.data })
  }

  const overlap = await supabase.from("crm_messages").select("id")
    .eq("user_id", userId).eq("source_type", "reservation_scan").neq("source_metadata->>scanBatchId", scanBatchId).overlaps("evidence_hashes", hashes).limit(1)
  if (overlap.error) return NextResponse.json({ error: "scanner_evidence_check_failed" }, { status: 502 })

  const messageId = randomUUID()
  const evidence: Record<string, unknown>[] = []
  const uploadedPaths: string[] = []
  for (const item of selected) {
    const evidenceId = randomUUID()
    const ext = MIME_EXT[item.image.mimeType]
    const path = userId + "/reservation-scans/" + messageId + "/" + evidenceId + "." + ext
    const { error } = await supabase.storage.from("crm-client-photos").upload(path, item.bytes!, {
      contentType: item.image.mimeType, upsert: false,
    })
    if (error) {
      if (uploadedPaths.length) await supabase.storage.from("crm-client-photos").remove(uploadedPaths)
      return NextResponse.json({ error: "evidence_upload_failed_retry_required" }, { status: 502 })
    }
    uploadedPaths.push(path)
    evidence.push({
      evidenceId, path, filename: String(item.image.name || "screenshot").slice(0, 180),
      mimeType: item.image.mimeType, byteSize: item.bytes!.byteLength,
      sha256: reservationScanImageHash(item.bytes!), imageIndex: item.image.imageIndex,
    })
  }

  const now = new Date().toISOString()
  const sourcePlatform = typeof booking.sourcePlatform === "string" ? booking.sourcePlatform : ""
  const sourceReference = typeof booking.reference === "string" ? booking.reference : ""
  const sourceMetadata = {
    scanBatchId, scanner: process.env.GEMINI_API_KEY?.trim() ? "gemini-2.5-flash-or-deepseek-flash" : "deepseek-flash", promptVersion: "reservation-scan-v4",
    receivedAt: now, ingestedAt: now, captureTime: null, selectedImageIndices: selectedIndices,
    evidenceCount: evidence.length, scanItemKey: attemptKey,
  }
  const sourceReviewState = overlap.data?.length ? "needs_review" : "pending"
  const row = {
    id: messageId, user_id: userId, client_id: null, reservation_id: null,
    channel: "Other", from_name: typeof booking.passengerName === "string" ? booking.passengerName : "",
    from_phone: typeof booking.passengerPhone === "string" ? booking.passengerPhone : "",
    body: reservationScanMessageBody(booking), draft_reply: "", status: "pending",
    approved_at: null, sent_at: null, needs_follow_up: false,
    send_state: "", send_error: "", send_via: "", dispatched_at: null,
    lane: "transport_reservations", fn: "transport", direction: "inbound",
    source_type: "reservation_scan", source_platform: sourcePlatform, source_reference: sourceReference,
    source_metadata: sourceMetadata, extraction_original: originalBooking, extraction_reviewed: booking,
    evidence, evidence_hashes: hashes, dedupe_key: dedupeKey, scan_attempt_key: attemptKey, source_review_state: sourceReviewState,
    created_at: now, updated_at: now,
  }
  const inserted = await supabase.from("crm_messages").insert(row).select("*").single()
  if (inserted.error) {
    if (uploadedPaths.length) await supabase.storage.from("crm-client-photos").remove(uploadedPaths)
    if (inserted.error.code === "23514" || inserted.error.code === "42703" || inserted.error.code === "42P01") {
      return NextResponse.json({ error: "scanner_schema_not_ready", detail: "The approved scanner columns and lane constraint are not yet available. No source was saved." }, { status: 409 })
    }
    if (inserted.error.code === "23505") {
      const retryDuplicate = await supabase.from("crm_messages").select("*")
        .eq("user_id", userId).eq("source_type", "reservation_scan").eq("scan_attempt_key", attemptKey).maybeSingle()
      if (retryDuplicate.data) return NextResponse.json({ ok: true, duplicate: true, message: retryDuplicate.data })
      if (dedupeKey) {
        const bookingDuplicate = await supabase.from("crm_messages").select("*")
          .eq("user_id", userId).eq("source_type", "reservation_scan").eq("dedupe_key", dedupeKey).maybeSingle()
        if (bookingDuplicate.data) return NextResponse.json({ ok: true, duplicate: true, message: bookingDuplicate.data })
      }
    }
    return NextResponse.json({ error: "scanner_message_save_failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, duplicate: false, message: inserted.data })
}
