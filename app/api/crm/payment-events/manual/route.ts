import { NextResponse } from "next/server"
import { getCrmMfaSession } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const METHODS = new Set(["Zelle", "Venmo", "Bank Transfer", "Cash App"])

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) {
    return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  }

  let body: { paymentMethod?: unknown }
  try { body = await req.json() } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }
  const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod : ""
  if (!METHODS.has(paymentMethod)) {
    return NextResponse.json({ error: "manual_payment_method_not_supported" }, { status: 400 })
  }

  return NextResponse.json({
    error: "square_external_record_required",
    message: "New Zelle, Venmo, bank transfer and Cash App P2P payments must be recorded through Square EXTERNAL after the owner confirms the funds.",
    nextEndpoint: "/api/crm/square/external",
  }, { status: 409 })
}
