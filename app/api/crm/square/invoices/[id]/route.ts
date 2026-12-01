import { NextResponse } from "next/server"
import {
  getCrmMfaSession,
  getSquareAccessToken,
  getSquareConnection,
  squareRequest,
} from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ id: string }> }
type SquareInvoice = { invoice?: { id?: string; status?: string; public_url?: string; updated_at?: string } }
type SquareOrder = { order?: { state?: string; tenders?: Array<{ type?: string; payment_id?: string; amount_money?: { amount?: number; currency?: string } }> } }
type SquarePayment = { payment?: { id?: string; status?: string; location_id?: string; created_at?: string; amount_money?: { amount?: number; currency?: string } } }

export async function GET(_req: Request, context: Context) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const s = auth.session
  const { id } = await context.params
  const { data: row, error } = await s.supabase.from("crm_square_invoices")
    .select("*").eq("id", id).eq("user_id", s.userId).maybeSingle()
  if (error) {
    if (String(error.message || "").includes("crm_square_invoices")) return NextResponse.json({ error: "square_invoice_migration_required" }, { status: 409 })
    return NextResponse.json({ error: "square_invoice_read_failed" }, { status: 502 })
  }
  if (!row) return NextResponse.json({ error: "square_invoice_not_found" }, { status: 404 })
  if (row.status === "PAID") return NextResponse.json({ ok: true, status: "PAID", paymentId: row.payment_id, paidAt: row.paid_at, publicUrl: row.public_url })
  if (row.status !== "PUBLISHED" || !row.invoice_id || !row.order_id) {
    return NextResponse.json({ ok: true, status: row.status, publicUrl: row.public_url, pending: true })
  }

  try {
    const connection = await getSquareConnection(s.supabase, s.userId)
    if (!connection || connection.status !== "connected" || connection.environment !== row.environment) {
      return NextResponse.json({ error: "square_connection_not_available" }, { status: 409 })
    }
    const token = await getSquareAccessToken(s.supabase, connection)
    const invoiceResponse = await squareRequest<SquareInvoice>(
      connection.environment, token, "/v2/invoices/" + encodeURIComponent(row.invoice_id),
    )
    const invoice = invoiceResponse.invoice
    if (!invoice?.id || invoice.id !== row.invoice_id) return NextResponse.json({ error: "square_invoice_not_verified" }, { status: 502 })
    if (invoice.status !== "PAID") {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (invoice.public_url) patch.public_url = invoice.public_url
      if (invoice.status === "CANCELED") patch.status = "CANCELED"
      await s.supabase.from("crm_square_invoices").update(patch).eq("id", row.id).eq("user_id", s.userId)
      return NextResponse.json({ ok: true, status: invoice.status || row.status, publicUrl: invoice.public_url || row.public_url, pending: true })
    }

    const orderResponse = await squareRequest<SquareOrder>(
      connection.environment, token, "/v2/orders/" + encodeURIComponent(row.order_id),
    )
    const order = orderResponse.order
    if (!order || order.state !== "COMPLETED") return NextResponse.json({ ok: true, status: "PAYMENT_RECONCILIATION_PENDING", pending: true }, { status: 202 })
    const tender = (order.tenders || []).find(t => !!t.payment_id)
    if (!tender?.payment_id) return NextResponse.json({ ok: true, status: "PAYMENT_RECONCILIATION_PENDING", pending: true }, { status: 202 })

    const paymentResponse = await squareRequest<SquarePayment>(
      connection.environment, token, "/v2/payments/" + encodeURIComponent(tender.payment_id),
    )
    const payment = paymentResponse.payment
    const expectedCents = Number(row.base_amount_cents) + Number(row.tip_cents || 0)
    if (!payment || payment.id !== tender.payment_id || payment.status !== "COMPLETED" ||
        Number(payment.amount_money?.amount) !== expectedCents || payment.amount_money?.currency !== "USD" ||
        Number(tender.amount_money?.amount) !== expectedCents || tender.amount_money?.currency !== "USD" ||
        (connection.location_id && payment.location_id !== connection.location_id)) {
      return NextResponse.json({ error: "square_invoice_payment_not_verified" }, { status: 409 })
    }

    const isCashApp = tender.type === "WALLET"
    const { error: settleError } = await s.supabase.rpc("crm_square_invoice_settle", {
      p_invoice_id: row.id,
      p_payment_id: payment.id,
      p_paid_at: payment.created_at || invoice.updated_at || new Date().toISOString(),
      p_payment_method: isCashApp ? "Cash App" : "Square",
      p_pay_via: isCashApp ? "Square Cash App Pay" : "Square Invoice Card",
      p_total_cents: expectedCents,
    })
    if (settleError) {
      const message = String(settleError.message || "")
      if (message.includes("already_paid") || message.includes("payment_conflict")) return NextResponse.json({ error: "reservation_already_paid_elsewhere" }, { status: 409 })
      if (message.includes("square_mfa_required")) return NextResponse.json({ error: "mfa_required" }, { status: 403 })
      return NextResponse.json({ error: "square_invoice_settlement_failed" }, { status: 502 })
    }
    return NextResponse.json({
      ok: true, status: "PAID", paymentId: payment.id,
      paymentMethod: isCashApp ? "Cash App" : "Square",
      paidAt: payment.created_at || invoice.updated_at || null,
      publicUrl: invoice.public_url || row.public_url,
    })
  } catch {
    return NextResponse.json({ error: "square_invoice_status_unavailable" }, { status: 502 })
  }
}
