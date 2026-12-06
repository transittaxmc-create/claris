import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** The legacy paired-phone executor is retired. All outbound paths remain locked. */
export async function POST() {
  return NextResponse.json({
    ok: false,
    error: "legacy_dispatch_permanently_disabled",
    message: "The legacy phone dispatcher is retired. Use only the certified owner-authorized provider path when enabled.",
  }, { status: 423 })
}
