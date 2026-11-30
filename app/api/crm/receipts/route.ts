import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import {
  buildServerTripReceiptSnapshot,
  canonicalReceiptHash,
  canonicalReceiptContentHash,
  newReceiptRecordId,
  type ReceiptBusinessArea,
} from "@/lib/crm/trip-receipt-snapshot"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type ReceiptRequest = {
  reservationId?: unknown
  businessArea?: unknown
  action?: unknown
  receiptId?: unknown
}

async function requireSession() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}

export async function GET(req: Request) {
  const session = await requireSession()
  if ("error" in session) return session.error
  const url = new URL(req.url)
  const receiptId = url.searchParams.get("receiptId")
  const reservationId = url.searchParams.get("reservationId")
  let query = session.supabase
    .from("crm_trip_receipts")
    .select("id,user_id,reservation_id,receipt_version,receipt_number,snapshot,snapshot_sha256,issued_at,created_at")
    .eq("user_id", session.userId)
  if (receiptId) query = query.eq("id", receiptId)
  if (reservationId) query = query.eq("reservation_id", reservationId)
  const result = await query.order("receipt_version", { ascending: false }).order("issued_at", { ascending: false }).limit(receiptId ? 1 : 100)
  if (result.error) return NextResponse.json({ error: "receipt_history_unavailable" }, { status: 502 })
  if (receiptId && !result.data?.length) return NextResponse.json({ error: "receipt_not_found" }, { status: 404 })
  return NextResponse.json({ ok: true, receipts: result.data || [], receipt: receiptId ? result.data?.[0] || null : null })
}

export async function POST(req: Request) {
  const session = await requireSession()
  if ("error" in session) return session.error

  let body: ReceiptRequest
  try {
    const parsed: unknown = await req.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 })
    }
    body = parsed as ReceiptRequest
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_receipt_server_storage_not_configured" }, { status: 503 })

  if (body.action === "print_requested") {
    const receiptId = String(body.receiptId || "")
    if (!receiptId) return NextResponse.json({ error: "missing_receipt_id" }, { status: 400 })
    const { data: ownedReceipt, error: receiptError } = await session.supabase
      .from("crm_trip_receipts").select("id").eq("id", receiptId).eq("user_id", session.userId).maybeSingle()
    if (receiptError) return NextResponse.json({ error: "receipt_read_failed" }, { status: 502 })
    if (!ownedReceipt) return NextResponse.json({ error: "receipt_not_found" }, { status: 404 })
    const { data, error } = await admin.from("crm_trip_receipt_deliveries").insert({
      user_id: session.userId,
      receipt_id: receiptId,
      channel: "browser_print",
      status: "requested",
      actor_id: session.userId,
      detail: { meaning: "Browser print dialog requested; physical printing is not confirmed." },
    }).select("id,receipt_id,channel,status,requested_at").single()
    if (error) return NextResponse.json({ error: "print_request_log_failed" }, { status: 502 })
    return NextResponse.json({ ok: true, delivery: data, physicalPrintConfirmed: false }, { status: 201 })
  }

  const reservationId = String(body.reservationId || "")
  const businessArea: ReceiptBusinessArea | null =
    body.businessArea === "taxes" ? "taxes" : body.businessArea === "transport" ? "transport" : null
  if (!reservationId || !businessArea) return NextResponse.json({ error: "reservation_and_business_area_required" }, { status: 400 })

  // Verify ownership through the caller's authenticated session before using
  // the server-only writer. Never accept user_id or receipt contents from body.
  const { data: reservation, error: reservationError } = await session.supabase
    .from("crm_reservations").select("*").eq("id", reservationId).eq("user_id", session.userId).maybeSingle()
  if (reservationError) return NextResponse.json({ error: "reservation_read_failed" }, { status: 502 })
  if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })

  const latest = await admin.from("crm_trip_receipts")
    .select("id,user_id,reservation_id,receipt_version,receipt_number,snapshot,snapshot_sha256,issued_at,created_at")
    .eq("user_id", session.userId).eq("reservation_id", reservationId)
    .order("receipt_version", { ascending: false }).limit(1).maybeSingle()
  if (latest.error) return NextResponse.json({ error: "receipt_history_unavailable" }, { status: 502 })

  const version = Number(latest.data?.receipt_version || 0) + 1
  const settings = await session.supabase.from("crm_settings").select("vehicle").eq("user_id", session.userId).maybeSingle()
  const vehicle = !settings.error && settings.data?.vehicle && typeof settings.data.vehicle === "object"
    ? settings.data.vehicle as Record<string, unknown>
    : {}
  const snapshot = buildServerTripReceiptSnapshot(reservation as Record<string, unknown>, businessArea, version, new Date().toISOString(), vehicle)
  const snapshotRecord = snapshot as unknown as Record<string, unknown>
  const snapshotHash = canonicalReceiptHash(snapshotRecord)
  const contentHash = canonicalReceiptContentHash(snapshotRecord)
  const latestSnapshot = latest.data?.snapshot
  if (latestSnapshot && typeof latestSnapshot === "object" && !Array.isArray(latestSnapshot) &&
      canonicalReceiptContentHash(latestSnapshot as Record<string, unknown>) === contentHash) {
    return NextResponse.json({ ok: true, receipt: latest.data, reused: true }, { status: 200 })
  }

  const id = newReceiptRecordId()
  const receiptNumber = snapshot.receiptId
  const inserted = await admin.from("crm_trip_receipts").insert({
    id,
    user_id: session.userId,
    reservation_id: reservationId,
    receipt_version: version,
    receipt_number: receiptNumber,
    snapshot,
    snapshot_sha256: snapshotHash,
    issued_at: snapshot.issuedAt,
  }).select("id,user_id,reservation_id,receipt_version,receipt_number,snapshot,snapshot_sha256,issued_at,created_at").single()

  if (inserted.error) {
    // A concurrent create can win the unique (owner,reservation,version) race.
    const raced = await admin.from("crm_trip_receipts")
      .select("id,user_id,reservation_id,receipt_version,receipt_number,snapshot,snapshot_sha256,issued_at,created_at")
      .eq("user_id", session.userId).eq("reservation_id", reservationId)
      .order("receipt_version", { ascending: false }).limit(1).maybeSingle()
    const racedSnapshot = raced.data?.snapshot
    if (racedSnapshot && typeof racedSnapshot === "object" && !Array.isArray(racedSnapshot) &&
        canonicalReceiptContentHash(racedSnapshot as Record<string, unknown>) === contentHash) {
      return NextResponse.json({ ok: true, receipt: raced.data, reused: true }, { status: 200 })
    }
    return NextResponse.json({ error: "receipt_create_conflict" }, { status: 409 })
  }
  return NextResponse.json({ ok: true, receipt: inserted.data, reused: false }, { status: 201 })
}
