import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { getCrmMfaSession, getSquareAccessToken, getSquareConnection, reconcileSquareReceiptAction, squareRequest } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Payment = {
  id?: string
  status?: string
  source_type?: string
  location_id?: string
  external_details?: { type?: string; source?: string }
  wallet_details?: { brand?: string }
}

const EXTERNAL_METHODS: Record<string, { type: "BANK_TRANSFER" | "SOCIAL"; source: string }> = {
  Zelle: { type: "BANK_TRANSFER", source: "Zelle" },
  Venmo: { type: "SOCIAL", source: "Venmo" },
  "Bank Transfer": { type: "BANK_TRANSFER", source: "Bank Transfer" },
  "Cash App": { type: "SOCIAL", source: "Cash App" },
  PayPal: { type: "SOCIAL", source: "PayPal" },
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const s = auth.session
  let body: { reservationId?: unknown; duplicate?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (typeof body.reservationId !== "string") return NextResponse.json({ error: "reservation_id_required" }, { status: 400 })

  try {
    const { data: reservation, error: readError } = await s.supabase
      .from("crm_reservations")
      .select("id,paid,payment_method,pay_via,pay_ref,receipt_choice")
      .eq("id", body.reservationId).eq("user_id", s.userId).maybeSingle()
    if (readError) return NextResponse.json({ error: "reservation_read_failed" }, { status: 502 })
    if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })

    const method = String(reservation.payment_method || "")
    const isSquareCash = ["Efectivo", "Cash"].includes(method) && reservation.pay_via === "Square Cash"
    const isSquareCard = method === "Square" && ["Square Terminal", "Square Invoice Card"].includes(String(reservation.pay_via || ""))
    const isSquareCashApp = method === "Cash App" && reservation.pay_via === "Square Cash App Pay"
    const external = EXTERNAL_METHODS[method]
    const isSquareExternal = !!external && reservation.pay_via === "Square External"
    if (!reservation.paid || !reservation.pay_ref || !(isSquareCard || isSquareCash || isSquareExternal || isSquareCashApp)) {
      return NextResponse.json({ error: "confirmed_square_payment_required" }, { status: 409 })
    }

    const connection = await getSquareConnection(s.supabase, s.userId)
    if (!connection || connection.status !== "connected" || connection.environment !== "production" || !connection.device_id) {
      return NextResponse.json({ error: "paired_production_terminal_required", message: "Square Terminal receipt printing requires the paired physical Production terminal." }, { status: 409 })
    }
    const token = await getSquareAccessToken(s.supabase, connection)
    const response = await squareRequest<{ payment?: Payment }>(
      connection.environment, token, "/v2/payments/" + encodeURIComponent(reservation.pay_ref),
    )
    const payment = response.payment
    const paymentMatches = !!payment && payment.id === reservation.pay_ref && payment.status === "COMPLETED" &&
      (!connection.location_id || payment.location_id === connection.location_id) &&
      (isSquareCash ? payment.source_type === "CASH"
        : isSquareCashApp ? payment.source_type === "WALLET" && payment.wallet_details?.brand === "CASH_APP"
          : isSquareCard ? ["CARD", "WALLET"].includes(String(payment.source_type || ""))
          : payment.source_type === "EXTERNAL" &&
            payment.external_details?.type === external?.type &&
            payment.external_details?.source === external?.source)
    if (!paymentMatches) return NextResponse.json({ error: "square_payment_not_verified" }, { status: 409 })

    const { data: latest, error: activeError } = await s.supabase
      .from("crm_square_receipt_actions").select("id,status,is_duplicate")
      .eq("user_id", s.userId).eq("reservation_id", reservation.id).eq("payment_id", payment!.id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
    if (activeError) return NextResponse.json({ error: "square_receipt_state_unavailable" }, { status: 502 })
    if (latest && (["CREATING", "PENDING", "IN_PROGRESS"].includes(latest.status) ||
        (latest.status === "COMPLETED" && body.duplicate !== true))) {
      return NextResponse.json({ ok: true, receiptActionId: latest.id, status: latest.status, duplicate: latest.is_duplicate, reused: true })
    }

    const id = randomUUID()
    const duplicate = body.duplicate === true || reservation.receipt_choice === "print" || reservation.receipt_choice === "reprint"
    const { error: insertError } = await s.supabase.from("crm_square_receipt_actions").insert({
      id, user_id: s.userId, reservation_id: reservation.id, payment_id: payment!.id,
      idempotency_key: randomUUID(), is_duplicate: duplicate, print_only: true,
      status: "CREATING", created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    })
    if (insertError) return NextResponse.json({ error: "square_receipt_record_failed" }, { status: 502 })
    const { data: local, error: localError } = await s.supabase.from("crm_square_receipt_actions")
      .select("*").eq("id", id).eq("user_id", s.userId).single()
    if (localError || !local) return NextResponse.json({ error: "square_receipt_record_unavailable" }, { status: 502 })

    try {
      const current = await reconcileSquareReceiptAction(s.supabase, local)
      return NextResponse.json({ ok: true, receiptActionId: id, status: current.status, duplicate })
    } catch (error) {
      const status = (error as { status?: number }).status
      if (status && status >= 400 && status < 500) return NextResponse.json({ error: "square_receipt_rejected" }, { status: 502 })
      return NextResponse.json({ ok: true, receiptActionId: id, status: "CREATING", duplicate, retryable: true }, { status: 202 })
    }
  } catch {
    return NextResponse.json({ error: "square_receipt_request_failed" }, { status: 502 })
  }
}
