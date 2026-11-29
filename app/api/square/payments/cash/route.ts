import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { createSquareSandboxCashPayment } from "@/lib/square/payments"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "invalid_origin" }, { status: 403 })
  }

  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })

  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId || !UUID_RE.test(userId)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: {
    clientId?: unknown
    reservationId?: unknown
    amountMinor?: unknown
    cashTenderedMinor?: unknown
    idempotencyKey?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const clientId = body.clientId === null || body.clientId === undefined || body.clientId === ""
    ? null : body.clientId
  const reservationId = body.reservationId === null || body.reservationId === undefined || body.reservationId === ""
    ? null : body.reservationId

  if ((clientId !== null && (typeof clientId !== "string" || !UUID_RE.test(clientId)))
    || (reservationId !== null && (typeof reservationId !== "string" || !UUID_RE.test(reservationId)))
    || (!clientId && !reservationId)) {
    return NextResponse.json({ error: "invalid_reference" }, { status: 400 })
  }

  if (!Number.isSafeInteger(body.amountMinor) || Number(body.amountMinor) <= 0
    || !Number.isSafeInteger(body.cashTenderedMinor) || Number(body.cashTenderedMinor) < Number(body.amountMinor)
    || Number(body.amountMinor) > 99_999_999
    || typeof body.idempotencyKey !== "string" || !UUID_RE.test(body.idempotencyKey)) {
    return NextResponse.json({ error: "invalid_amount_or_key" }, { status: 400 })
  }

  let resolvedClientId = clientId as string | null
  if (reservationId) {
    const { data: reservation, error: reservationError } = await supabase
      .from("crm_reservations")
      .select("id,client_id")
      .eq("id", reservationId)
      .eq("user_id", userId)
      .maybeSingle()

    if (reservationError) return NextResponse.json({ error: "reservation_read_failed" }, { status: 502 })
    if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
    if (resolvedClientId && reservation.client_id && resolvedClientId !== reservation.client_id) {
      return NextResponse.json({ error: "client_reservation_mismatch" }, { status: 400 })
    }
    resolvedClientId = resolvedClientId || reservation.client_id || null
  }

  let squareCustomerId: string | null = null
  if (resolvedClientId) {
    const { data: client, error: clientError } = await supabase
      .from("crm_clients")
      .select("id,square_customer_id")
      .eq("id", resolvedClientId)
      .eq("user_id", userId)
      .maybeSingle()

    if (clientError) return NextResponse.json({ error: "client_read_failed" }, { status: 502 })
    if (!client) return NextResponse.json({ error: "client_not_found" }, { status: 404 })
    squareCustomerId = client.square_customer_id || null
  }

  const result = await createSquareSandboxCashPayment({
    userId,
    clientId: resolvedClientId,
    reservationId: reservationId as string | null,
    squareCustomerId,
    amountMinor: Number(body.amountMinor),
    cashTenderedMinor: Number(body.cashTenderedMinor),
    idempotencyKey: body.idempotencyKey as string,
  })

  if (!result.ok) {
    const status = result.reason === "server_not_configured" ? 503
      : result.reason === "not_connected" ? 409
      : result.reason === "invalid_reference" || result.reason === "invalid_amount" ? 400
      : result.reason === "duplicate_in_progress" ? 409
      : result.reason === "provider_failed" ? 502
      : result.reason === "provider_unknown" ? 202
      : 502
    return NextResponse.json({ error: result.reason }, { status, headers: { "Cache-Control": "no-store" } })
  }

  return NextResponse.json({
    ok: true,
    paymentId: result.paymentId,
    squarePaymentId: result.squarePaymentId,
    status: result.status,
    changeMinor: result.changeMinor,
    duplicate: Boolean(result.duplicate),
    environment: "sandbox",
  }, { headers: { "Cache-Control": "no-store" } })
}
