import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * The generic legacy webhook is retired. Inbound communications must use
 * only the dedicated, provider-authenticated adapters with owner quarantine.
 * This endpoint performs no parsing, database writes, client matching,
 * classification, reservation handling, or push notifications.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "legacy_generic_inbound_webhook_permanently_disabled" },
    { status: 410 },
  )
}
