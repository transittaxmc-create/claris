// Manual MONEY SYNC request marker.
// The owner-authenticated browser writes one timestamp to the existing CRM
// bank_state row. The worker reads the same marker through the worker-only
// endpoint below. No Plaid access token, account data, or nonce is stored.
import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { requireCrmOwner } from "@/lib/finance/require-owner"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const REQUEST_ROW_ID = "sync_request"

function workerAuthorized(req: Request): boolean {
  const expected = process.env.BANK_PUBLISH_KEY || ""
  const supplied = req.headers.get("x-bank-key") || ""
  if (!expected || !supplied || expected.length !== supplied.length) return false
  return timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
}

export async function POST() {
  // Browser action: only the authenticated CRM owner may request a run.
  const owner = await requireCrmOwner()
  if (owner.response) return owner.response

  // This is the CRM-only service key, never the legacy Finance key.
  const supabase = crmSupabaseAdmin()
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "crm_sync_store_not_configured" }, { status: 503 })
  }

  const requestedAt = new Date().toISOString()
  const { error } = await supabase
    .from("bank_state")
    .upsert(
      { id: REQUEST_ROW_ID, data: { requested_at: requestedAt }, updated_at: requestedAt },
      { onConflict: "id" },
    )

  if (error) {
    // Do not log database details or credentials.
    return NextResponse.json({ ok: false, error: "sync_request_write_failed" }, { status: 502 })
  }

  return NextResponse.json(
    { ok: true, requested_at: requestedAt },
    { headers: { "Cache-Control": "no-store" } },
  )
}

export async function GET(req: Request) {
  // Worker action: the poller must present its existing server-only publish
  // key. The timestamp is not exposed to unauthenticated callers.
  if (!process.env.BANK_PUBLISH_KEY) {
    return NextResponse.json({ error: "worker_auth_not_configured" }, { status: 503 })
  }
  if (!workerAuthorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const supabase = crmSupabaseAdmin()
  if (!supabase) {
    return NextResponse.json({ error: "crm_sync_store_not_configured" }, { status: 503 })
  }

  const { data, error } = await supabase
    .from("bank_state")
    .select("data")
    .eq("id", REQUEST_ROW_ID)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: "sync_request_read_failed" }, { status: 502 })
  }

  const requestedAt = data?.data?.requested_at
  if (typeof requestedAt !== "string") {
    return NextResponse.json(null, { headers: { "Cache-Control": "no-store" } })
  }

  return NextResponse.json(
    { requested_at: requestedAt },
    { headers: { "Cache-Control": "no-store" } },
  )
}
