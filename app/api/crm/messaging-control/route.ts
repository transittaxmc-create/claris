import { NextResponse } from "next/server"
import { getCrmMfaSession } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status })
}

export async function GET() {
  const auth = await getCrmMfaSession()
  if (!auth.session) return fail(auth.error || "unauthorized", auth.error === "mfa_required" ? 403 : 401)

  const { data, error } = await auth.session.supabase.rpc("crm_get_messaging_control")
  if (error) return fail("messaging_control_unavailable_or_owner_not_configured", 503)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return fail("messaging_control_not_configured", 503)

  return NextResponse.json({
    ok: true,
    outboundEnabled: row.outbound_enabled === true,
    updatedAt: row.updated_at || null,
    sendGateReady: row.send_gate_ready === true,
    note: "The owner switch is not a substitute for the independent single-use send gate.",
  })
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return fail(auth.error || "unauthorized", auth.error === "mfa_required" ? 403 : 401)

  let body: { outboundEnabled?: unknown }
  try { body = await req.json() } catch { return fail("invalid_body", 400) }
  if (typeof body.outboundEnabled !== "boolean") return fail("outbound_enabled_boolean_required", 400)
  const { data, error } = await auth.session.supabase.rpc("crm_set_messaging_outbound_enabled", {
    p_enabled: body.outboundEnabled,
  })
  if (error) return fail(error.message?.includes("messaging_authorization_gate_not_ready") ? "messaging_authorization_gate_not_ready" : "messaging_control_update_denied_or_unavailable", error.message?.includes("messaging_authorization_gate_not_ready") ? 423 : 403)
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
