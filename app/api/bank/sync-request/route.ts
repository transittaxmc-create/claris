// Manual MONEY SYNC request marker.
// The authenticated CRM owner writes one timestamp to the existing CRM
// bank_state row. The worker reads that same row directly with its existing
// server-side CRM credential. No account data is stored in this marker.
import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { requireCrmOwner } from "@/lib/finance/require-owner"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const REQUEST_ROW_ID = "sync_request"

export async function POST() {
  // Only the exact owner subject from verified Supabase Auth claims may act.
  const owner = await requireCrmOwner()
  if (owner.response) return owner.response

  // This helper uses only CRM_SUPABASE_SERVICE_ROLE_KEY and pins the CRM host.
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
