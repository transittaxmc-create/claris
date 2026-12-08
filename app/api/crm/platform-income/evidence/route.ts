import { randomUUID, createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { CRM_PHOTO_BUCKET } from "@/lib/crm/crm-photos"
import { matchesReservationImageSignature } from "@/lib/crm/reservation-scan-validation"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
// §129: una subida lenta al bucket no debe morir por el corte por
// defecto de la función — el archivo tiene su propio margen.
export const maxDuration = 60

const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_PDF_BYTES = 12 * 1024 * 1024
const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
}

async function ownerSession() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId || !/^[0-9a-f-]{36}$/i.test(userId)) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}

function decodeEvidence(dataUrl: unknown, mimeType: unknown): { bytes: Buffer; mime: string } | null {
  if (typeof dataUrl !== "string" || typeof mimeType !== "string") return null
  const mime = mimeType.toLowerCase()
  if (!(mime in MIME_EXT)) return null
  const match = dataUrl.match(/^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/]+={0,2})$/i)
  if (!match || match[1].toLowerCase() !== mime) return null
  const encoded = match[2]
  const maxBytes = mime === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES
  if (encoded.length > Math.ceil(maxBytes * 4 / 3) + 8 || encoded.length % 4 !== 0) return null
  const bytes = Buffer.from(encoded, "base64")
  if (!bytes.length || bytes.length > maxBytes) return null
  if (mime === "application/pdf") {
    if (bytes.length < 8 || bytes.subarray(0, 5).toString("ascii") !== "%PDF-") return null
  } else if (mime === "image/heic") {
    const brand = bytes.length >= 12 ? bytes.subarray(4, 8).toString("ascii") : ""
    const major = bytes.length >= 12 ? bytes.subarray(8, 12).toString("ascii") : ""
    if (brand !== "ftyp" || !["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(major)) return null
  } else if (!matchesReservationImageSignature(bytes, mime)) {
    return null
  }
  return { bytes, mime }
}

/**
 * Original TODAY platform-income evidence is stored only in the existing
 * private CRM photo bucket. Auth claims + Storage RLS bind the first path
 * segment to the signed-in owner. No service-role key or public URL is used.
 */
export async function POST(req: Request) {
  const session = await ownerSession()
  if ("error" in session) return session.error

  const declaredLength = Number(req.headers.get("content-length") || 0)
  if (declaredLength > 18 * 1024 * 1024) return NextResponse.json({ error: "request_too_large" }, { status: 413 })
  let raw = ""
  try { raw = await req.text() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (raw.length > 18 * 1024 * 1024) return NextResponse.json({ error: "request_too_large" }, { status: 413 })

  let body: Record<string, unknown>
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const entryId = String(body.entryId || "")
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(entryId)) {
    return NextResponse.json({ error: "invalid_entry_id" }, { status: 400 })
  }
  const decoded = decodeEvidence(body.image, body.mimeType)
  if (!decoded) return NextResponse.json({ error: "invalid_evidence_file" }, { status: 400 })

  const evidenceId = randomUUID()
  const extension = MIME_EXT[decoded.mime]
  const path = session.userId + "/platform-income/" + entryId + "/" + evidenceId + "." + extension
  const sha256 = createHash("sha256").update(decoded.bytes).digest("hex")
  const { error } = await session.supabase.storage.from(CRM_PHOTO_BUCKET).upload(path, decoded.bytes, {
    contentType: decoded.mime,
    upsert: false,
    cacheControl: "0",
  })
  // §129: la causa real queda en el log del servidor — el cliente solo
  // recibe el código estable; el próximo fallo se diagnostica aquí, no
  // adivinando desde el banner.
  if (error) {
    console.error("[platform-income-evidence] storage upload failed:", error.message)
    return NextResponse.json({ error: "private_evidence_upload_failed" }, { status: 502 })
  }

  return NextResponse.json({
    ok: true,
    bucket: CRM_PHOTO_BUCKET,
    path,
    sha256,
    mimeType: decoded.mime,
    byteSize: decoded.bytes.byteLength,
    savedAt: new Date().toISOString(),
  })
}

/** Return a short-lived signed URL only to the authenticated owner. */
export async function GET(req: Request) {
  const session = await ownerSession()
  if ("error" in session) return session.error

  const path = new URL(req.url).searchParams.get("path") || ""
  const safePath = new RegExp("^" + session.userId + "/platform-income/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(jpg|png|webp|heic|pdf)$", "i")
  if (!safePath.test(path)) return NextResponse.json({ error: "invalid_evidence_path" }, { status: 400 })

  const { data, error } = await session.supabase.storage.from(CRM_PHOTO_BUCKET).createSignedUrl(path, 5 * 60)
  if (error || !data?.signedUrl) return NextResponse.json({ error: "private_evidence_not_found" }, { status: 404 })
  return NextResponse.json({ ok: true, signedUrl: data.signedUrl, expiresInSeconds: 300 })
}


/** Remove an orphaned upload if the finance entry could not be saved locally. */
export async function DELETE(req: Request) {
  const session = await ownerSession()
  if ("error" in session) return session.error

  let body: Record<string, unknown> = {}
  try {
    const parsed = await req.json()
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>
  } catch {}
  const path = String(body.path || "")
  const safePath = new RegExp("^" + session.userId + "/platform-income/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(jpg|png|webp|heic|pdf)$", "i")
  if (!safePath.test(path)) return NextResponse.json({ error: "invalid_evidence_path" }, { status: 400 })

  const { error } = await session.supabase.storage.from(CRM_PHOTO_BUCKET).remove([path])
  if (error) return NextResponse.json({ error: "private_evidence_delete_failed" }, { status: 502 })
  return NextResponse.json({ ok: true })
}
