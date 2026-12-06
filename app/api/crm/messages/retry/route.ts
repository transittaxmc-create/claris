import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** A retry is a new send and must never reuse legacy phone authorization. */
export async function POST() {
  return NextResponse.json({
    ok: false,
    error: "legacy_retry_permanently_disabled",
    message: "Legacy phone retries are retired. A future provider retry requires a fresh owner single-use authorization.",
  }, { status: 423 })
}
