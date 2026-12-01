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
    refunded_money?: { amount?: number; currency?: string }
    refund_ids?: string[]
    wallet_details?: { brand?: string; status?: string }
  }
}
type SquareRefund = {
  refund?: {
    id?: string
    status?: string
    payment_id?: string
    amount_money?: { amount?: number; currency?: string }
    location_id?: string
    created_at?: string
    updated_at?: string
    destination_type?: string
  }
}

const REFUND_STATUSES = ["PARTIALLY_REFUNDED", "REFUNDED"]

async function persistSquareRefundEvents(args: {
  admin: ReturnType<typeof crmSupabaseAdmin> extends infer T ? NonNullable<T> : never
  userId: string
  invoiceRecordId: string
  reservationId: string
  invoiceId: string
  invoiceStatus: string
  paymentId: string
  paymentMethod: string
  originalAmountCents: number
  totalRefundedCents: number
  refunds: NonNullable<SquareRefund["refund"]>[]
}) {
  for (const refund of args.refunds) {
    if (refund.status !== "COMPLETED") continue
    const refundId = refund.id || ""
    const amountCents = Number(refund.amount_money?.amount)
    if (!refundId || !Number.isSafeInteger(amountCents) || amountCents <= 0 ||
        refund.amount_money?.currency !== "USD" || refund.payment_id !== args.paymentId) {
      throw new Error("square_refund_record_not_verified")
    }
    const idempotencyKey = "square-refund:" + args.paymentId + ":" + refundId
    const { data: existing, error: readError } = await args.admin
      .from("crm_payment_events")
      .select("id,provider_reference,amount_cents,new_snapshot")
      .eq("user_id", args.userId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle()
    if (readError) throw new Error("square_refund_audit_read_failed")
    if (existing) {
      if (existing.provider_reference !== refundId || Number(existing.amount_cents) !== amountCents ||
          existing.new_snapshot?.payment_id !== args.paymentId) {
        throw new Error("square_refund_audit_idempotency_conflict")
      }
      continue
    }
    const { error: insertError } = await args.admin.from("crm_payment_events").insert({
      user_id: args.userId,
      reservation_id: args.reservationId,
      payment_method: args.paymentMethod,
      provider: "square_invoice",
      amount_cents: amountCents,
      currency: "USD",
      event_type: "payment_refunded",
      verification_status: "refunded",
      verification_source: "square_api",
      provider_reference: refundId,
      verified_by: args.userId,
      verified_at: refund.updated_at || refund.created_at || new Date().toISOString(),
      idempotency_key: idempotencyKey,
      old_snapshot: {
        invoice_id: args.invoiceId,
        payment_id: args.paymentId,
        original_amount_cents: args.originalAmountCents,
      },
      new_snapshot: {
        invoice_record_id: args.invoiceRecordId,
        invoice_id: args.invoiceId,
        invoice_status: args.invoiceStatus,
        payment_id: args.paymentId,
        refund_id: refundId,
        refund_status: refund.status,
        amount_cents: amountCents,
        currency: refund.amount_money?.currency,
        location_id: refund.location_id || null,
        destination_type: refund.destination_type || null,
        created_at: refund.created_at || null,
        updated_at: refund.updated_at || null,
        original_payment_cents: args.originalAmountCents,
        total_refunded_cents: args.totalRefundedCents,
      },
      reason: "Square API refund record " + refundId + " was retrieved and matched to the verified payment.",
    })
    if (insertError) {
      if (String(insertError.code || "") === "23505") {
        const { data: raced, error: racedReadError } = await args.admin
          .from("crm_payment_events")
          .select("id,provider_reference,amount_cents,new_snapshot")
          .eq("user_id", args.userId)
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle()
        if (!racedReadError && raced?.provider_reference === refundId && Number(raced.amount_cents) === amountCents) continue
      }
      throw new Error("square_refund_audit_write_failed")
    }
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
  const reconcilableStatuses = ["PUBLISHED", "PAID", ...REFUND_STATUSES]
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
    if (row.status === "PARTIALLY_REFUNDED" && !REFUND_STATUSES.includes(invoice.status || "")) {
      return NextResponse.json({ error: "square_invoice_refund_state_mismatch" }, { status: 409 })
    }
    if (row.status === "PAID" && !["PAID", ...REFUND_STATUSES, "CANCELED", "FAILED"].includes(invoice.status || "")) {
      return NextResponse.json({ error: "square_invoice_paid_state_mismatch" }, { status: 409 })
    }
    if (["CANCELED", "FAILED"].includes(invoice.status || "")) {
      const { error: updateError } = await admin.from("crm_square_invoices")
        .update({ status: invoice.status, public_url: invoice.public_url || row.public_url, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("user_id", s.userId)
      if (updateError) return NextResponse.json({ error: "square_invoice_state_persist_failed" }, { status: 502 })
      return NextResponse.json({ ok: true, status: invoice.status, publicUrl: invoice.public_url || row.public_url, pending: false })
    }
    if (!["PAID", ...REFUND_STATUSES].includes(invoice.status || "")) {
      return NextResponse.json({ ok: true, status: invoice.status || row.status, publicUrl: invoice.public_url || row.public_url, pending: true }, { status: 202 })
    }

    const orderResponse = await squareRequest<SquareOrder>(
      connection.environment, token, "/v2/orders/" + encodeURIComponent(row.order_id),
    )
    const order = orderResponse.order
    if (!order || order.state !== "COMPLETED") {
      return NextResponse.json({ ok: true, status: "PAYMENT_RECONCILIATION_PENDING", pending: true }, { status: 202 })
    }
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

    const persistPendingRefundState = async () => {
      const { error: updateError } = await admin.from("crm_square_invoices")
        .update({
          status: invoice.status,
          payment_id: payment.id,
          paid_at: payment.created_at || invoice.updated_at || null,
          public_url: invoice.public_url || row.public_url,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id).eq("user_id", s.userId)
      if (updateError) throw new Error("square_invoice_refund_state_persist_failed")
    }

    if (REFUND_STATUSES.includes(invoice.status || "")) {
      const refundIds = Array.isArray(payment.refund_ids) ? [...new Set(payment.refund_ids)] : []
      const reportedRefundCents = Number(payment.refunded_money?.amount)
      if (refundIds.length === 0 || refundIds.length > 100 ||
          !Number.isSafeInteger(reportedRefundCents) || reportedRefundCents <= 0 ||
          payment.refunded_money?.currency !== "USD") {
        await persistPendingRefundState()
        return NextResponse.json({ ok: true, status: invoice.status, paymentId: payment.id, refundedCents: null, pending: true }, { status: 202 })
      }
      const refundResponses = await Promise.all(refundIds.map(refundId =>
        squareRequest<SquareRefund>(connection.environment, token, "/v2/refunds/" + encodeURIComponent(refundId))
      ))
      const refunds = refundResponses.map(result => result.refund).filter((refund): refund is NonNullable<SquareRefund["refund"]> => !!refund)
      if (refunds.length !== refundIds.length) {
        await persistPendingRefundState()
        return NextResponse.json({ ok: true, status: invoice.status, paymentId: payment.id, refundedCents: null, pending: true }, { status: 202 })
      }
      for (let index = 0; index < refunds.length; index++) {
        const refund = refunds[index]
        if (refund.id !== refundIds[index] || refund.payment_id !== payment.id ||
            (connection.location_id && refund.location_id !== connection.location_id)) {
          return NextResponse.json({ error: "square_refund_payment_mismatch" }, { status: 409 })
        }
      }
      const completedRefunds = refunds.filter(refund => refund.status === "COMPLETED")
      const completedRefundCents = completedRefunds.reduce((sum, refund) => sum + Number(refund.amount_money?.amount || 0), 0)
      if (!Number.isSafeInteger(completedRefundCents) || completedRefundCents !== reportedRefundCents ||
          completedRefundCents > expectedCents ||
          (invoice.status === "REFUNDED" && completedRefundCents !== expectedCents) ||
          (invoice.status === "PARTIALLY_REFUNDED" && (completedRefundCents <= 0 || completedRefundCents >= expectedCents))) {
        await persistPendingRefundState()
        return NextResponse.json({ ok: true, status: invoice.status, paymentId: payment.id, refundedCents: completedRefundCents, pending: true }, { status: 202 })
      }

      await persistSquareRefundEvents({
        admin,
        userId: s.userId,
        invoiceRecordId: row.id,
        reservationId: row.reservation_id,
        invoiceId: row.invoice_id,
        invoiceStatus: invoice.status || "PARTIALLY_REFUNDED",
        paymentId: payment.id,
        paymentMethod,
        originalAmountCents: expectedCents,
        totalRefundedCents: completedRefundCents,
        refunds: completedRefunds,
      })
      const { error: updateError } = await admin.from("crm_square_invoices")
        .update({ status: invoice.status, payment_id: payment.id, paid_at: payment.created_at || invoice.updated_at || null,
          public_url: invoice.public_url || row.public_url, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("user_id", s.userId)
      if (updateError) return NextResponse.json({ error: "square_invoice_refund_state_persist_failed" }, { status: 502 })
      return NextResponse.json({
        ok: true,
        status: invoice.status,
        paymentId: payment.id,
        paymentMethod,
        paidAt: payment.created_at || invoice.updated_at || null,
        refundedCents: completedRefundCents,
        refunds: completedRefunds.map(refund => ({
          id: refund.id,
          amountCents: refund.amount_money?.amount,
          currency: refund.amount_money?.currency,
          status: refund.status,
          createdAt: refund.created_at || null,
        })),
        publicUrl: invoice.public_url || row.public_url,
        pending: false,
      })
    }

    return NextResponse.json({
      ok: true, status: "PAID", paymentId: payment.id,
      paymentMethod, paidAt: payment.created_at || invoice.updated_at || null,
      publicUrl: invoice.public_url || row.public_url,
    })
  } catch {
    return NextResponse.json({ error: "square_invoice_status_unavailable" }, { status: 502 })
  }
}
