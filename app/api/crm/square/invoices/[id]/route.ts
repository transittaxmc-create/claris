import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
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
type SquareOrder = { order?: { state?: string; tenders?: Array<{ id?: string; type?: string; payment_id?: string; amount_money?: { amount?: number; currency?: string } }> } }
type SquarePayment = {
  payment?: {
    id?: string
    status?: string
    source_type?: string
    location_id?: string
    order_id?: string
    created_at?: string
    amount_money?: { amount?: number; currency?: string }
    wallet_details?: { brand?: string; status?: string }
  }
}

export async function GET(_req: Request, context: Context) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const s = auth.session
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "square_invoice_server_storage_not_configured" }, { status: 503 })
  const { id } = await context.params
  const { data: row, error } = await s.supabase.from("crm_square_invoices")
    .select("*").eq("id", id).eq("user_id", s.userId).maybeSingle()
  if (error) {
    if (String(error.message || "").includes("crm_square_invoices")) return NextResponse.json({ error: "square_invoice_migration_required" }, { status: 409 })
    return NextResponse.json({ error: "square_invoice_read_failed" }, { status: 502 })
  }
  if (!row) return NextResponse.json({ error: "square_invoice_not_found" }, { status: 404 })
  // A locally PAID invoice is still reconciled with Square so refunds or
  // cancellations are not hidden forever behind a cached terminal state.
  const reconcilableStatuses = ["PUBLISHED", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"]
  if (!reconcilableStatuses.includes(row.status) || !row.invoice_id || !row.order_id) {
    return NextResponse.json({ ok: true, status: row.status, publicUrl: row.public_url, pending: true })
  }

  try {
    const connection = await getSquareConnection(s.supabase, s.userId)
    if (!connection || connection.status !== "connected" || connection.environment !== row.environment) {
      return NextResponse.json({ error: "square_connection_not_available" }, { status: 409 })
    }
    const requiredScopes = ["INVOICES_READ", "ORDERS_READ", "PAYMENTS_READ"]
    if (!requiredScopes.every(scope => connection.scopes?.includes(scope))) {
      return NextResponse.json({ error: "square_invoice_reconciliation_scopes_required", requiredScopes }, { status: 409 })
    }
    const token = await getSquareAccessToken(s.supabase, connection)
    const invoiceResponse = await squareRequest<SquareInvoice>(
      connection.environment, token, "/v2/invoices/" + encodeURIComponent(row.invoice_id),
    )
    const invoice = invoiceResponse.invoice
    if (!invoice?.id || invoice.id !== row.invoice_id) return NextResponse.json({ error: "square_invoice_not_verified" }, { status: 502 })
    if (row.status === "REFUNDED" && invoice.status !== "REFUNDED") {
      return NextResponse.json({ error: "square_invoice_refund_state_mismatch" }, { status: 409 })
    }
    if (row.status === "PARTIALLY_REFUNDED" && !["PARTIALLY_REFUNDED", "REFUNDED"].includes(invoice.status || "")) {
      return NextResponse.json({ error: "square_invoice_refund_state_mismatch" }, { status: 409 })
    }
    if (invoice.status !== "PAID") {
      const terminalStatuses = ["CANCELED", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"]
      if (row.status === "PAID" && !terminalStatuses.includes(invoice.status || "")) {
        return NextResponse.json({ error: "square_invoice_paid_state_mismatch" }, { status: 409 })
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (invoice.public_url) patch.public_url = invoice.public_url
      if (terminalStatuses.includes(invoice.status || "")) patch.status = invoice.status
      const { error: updateError } = await admin.from("crm_square_invoices").update(patch).eq("id", row.id).eq("user_id", s.userId)
      if (updateError) return NextResponse.json({ error: "square_invoice_state_persist_failed" }, { status: 502 })
      return NextResponse.json({
        ok: true,
        status: invoice.status || row.status,
        publicUrl: invoice.public_url || row.public_url,
        pending: !terminalStatuses.includes(invoice.status || ""),
        refunded: ["REFUNDED", "PARTIALLY_REFUNDED"].includes(invoice.status || ""),
      })
    }

    const orderResponse = await squareRequest<SquareOrder>(
      connection.environment, token, "/v2/orders/" + encodeURIComponent(row.order_id),
    )
    const order = orderResponse.order
    if (!order || order.state !== "COMPLETED") return NextResponse.json({ ok: true, status: "PAYMENT_RECONCILIATION_PENDING", pending: true }, { status: 202 })
    const tenders = (order.tenders || []).filter(t => !!(t.payment_id || t.id))
    if (tenders.length !== 1) return NextResponse.json({ error: "square_invoice_split_tender_not_supported" }, { status: 409 })
    const tender = tenders[0]
    const paymentId = tender.payment_id || tender.id
    if (!paymentId) return NextResponse.json({ ok: true, status: "PAYMENT_RECONCILIATION_PENDING", pending: true }, { status: 202 })

    const paymentResponse = await squareRequest<SquarePayment>(
      connection.environment, token, "/v2/payments/" + encodeURIComponent(paymentId),
    )
    const payment = paymentResponse.payment
    const expectedCents = Number(row.base_amount_cents) + Number(row.tip_cents || 0)
    if (!payment || payment.id !== paymentId || payment.order_id !== row.order_id || payment.status !== "COMPLETED" ||
        Number(payment.amount_money?.amount) !== expectedCents || payment.amount_money?.currency !== "USD" ||
        Number(tender.amount_money?.amount) !== expectedCents || tender.amount_money?.currency !== "USD" ||
        (connection.location_id && payment.location_id !== connection.location_id)) {
      return NextResponse.json({ error: "square_invoice_payment_not_verified" }, { status: 409 })
    }

    const isCashApp = payment.source_type === "WALLET" &&
      payment.wallet_details?.brand === "CASH_APP" &&
      payment.wallet_details?.status === "CAPTURED" &&
      tender.type === "WALLET"
    const isCard = payment.source_type === "CARD" && tender.type === "CARD"
    if (!isCashApp && !isCard) return NextResponse.json({ error: "square_invoice_payment_method_unrecognized" }, { status: 409 })
    const paymentMethod = isCashApp ? "Cash App" : "Square"
    const payVia = isCashApp ? "Square Cash App Pay" : "Square Invoice Card"
    const { error: settleError } = await admin.rpc("crm_square_invoice_settle", {
      p_user_id: s.userId,
      p_invoice_id: row.id,
      p_payment_id: payment.id,
      p_paid_at: payment.created_at || invoice.updated_at || new Date().toISOString(),
      p_payment_method: paymentMethod,
      p_pay_via: payVia,
      p_total_cents: expectedCents,
    })
    if (settleError) return NextResponse.json({ error: "square_invoice_settlement_failed" }, { status: 502 })
    return NextResponse.json({
      ok: true, status: "PAID", paymentId: payment.id,
      paymentMethod, paidAt: payment.created_at || invoice.updated_at || null,
      publicUrl: invoice.public_url || row.public_url,
    })
  } catch {
    return NextResponse.json({ error: "square_invoice_status_unavailable" }, { status: 502 })
  }
}
