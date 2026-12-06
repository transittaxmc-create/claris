import { NextResponse } from "next/server"
import { getCrmMfaSession } from "@/lib/crm/square"
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY } from "@/lib/crm/communications-security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status })
}

export async function GET() {
  const auth = await getCrmMfaSession()
  if (!auth.session) return fail(auth.error || "unauthorized", auth.error === "mfa_required" ? 403 : 401)

  const { data, error } = await auth.session.supabase.rpc("crm_get_messaging_control")
  const row = Array.isArray(data) ? data[0] : data
  if (error || !row) {
    return NextResponse.json({
      ok: true, outboundEnabled: false, sendGateReady: false, updatedAt: null,
      note: "Messaging control is not initialized; the server-side fail-closed gate keeps all outbound locked.",
    })
  }

  return NextResponse.json({
    ok: true,
    outboundEnabled: row.outbound_enabled === true && OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY,
    updatedAt: row.updated_at || null,
    sendGateReady: row.send_gate_ready === true && OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY,
    note: "The owner switch is not a substitute for the independent single-use send gate.",
  })
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return fail(auth.error || "unauthorized", auth.error === "mfa_required" ? 403 : 401)

  let body: { outboundEnabled?: unknown }
  try { body = await req.json() } catch { return fail("invalid_body", 400) }
  if (typeof body.outboundEnabled !== "boolean") return fail("outbound_enabled_boolean_required", 400)
  if (body.outboundEnabled && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) return fail("owner_single_use_authorization_gate_not_ready", 423)
  const { data, error } = await auth.session.supabase.rpc("crm_set_messaging_outbound_enabled", {
    p_enabled: body.outboundEnabled,
  })
  if (error) {
    const gateNotReady = error.message?.includes("messaging_authorization_gate_not_ready")
    return fail(gateNotReady ? "messaging_authorization_gate_not_ready" : "messaging_control_update_denied_or_unavailable", gateNotReady ? 423 : 403)
  }
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return fail("messaging_control_update_unconfirmed", 503)

  return NextResponse.json({
    ok: true,
    outboundEnabled: row.outbound_enabled === true,
    updatedAt: row.updated_at || null,
    sendGateReady: row.send_gate_ready === true,
    note: "Outbound remains blocked until every sender is wired to the single-use authorization gate.",
  })
}
