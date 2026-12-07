import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * REMOVED (Refresh Zero, Miguel's order 2026-12-02): this endpoint used to
 * replace the owner's whole message inbox with a sample thread — it seeded
 * a sample client + 8 sample messages into the cloud and DELETED every
 * other message the owner had. That resurrection/deletion vector is gone:
 * the route now refuses every call and touches no data.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "sample_reset_removed" },
    { status: 410 },
  )
}
