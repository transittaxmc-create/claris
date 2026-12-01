import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import {
  calculateSquareCheckoutBreakdown,
  getCrmMfaSession,
  getSquareAccessToken,
  getSquareConnection,
  squareRequest,
} from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type SquareCustomer = { customer?: { id?: string } }
type SquareOrder = { order?: { id?: string } }
type SquareInvoice = { invoice?: { id?: string; version?: number; status?: string; public_url?: string } }

async function persistInvoice(
  supabase: SupabaseClient,
  userId: string,
  invoiceId: string,
  patch: Record<string, unknown>,
) {
  const { data, error } = await supabase.from("crm_square_invoices")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", invoiceId).eq("user_id", userId).select("*").maybeSingle()
  if (error || !data) throw new Error("square_invoice_state_persist_failed")
  return data
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const s = auth.session
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "square_invoice_server_storage_not_configured" }, { status: 503 })

  let body: { reservationId?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (typeof body.reservationId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.reservationId)) {
    return NextResponse.json({ error: "reservation_id_required" }, { status: 400 })
  }

  try {
    const connection = await getSquareConnection(s.supabase, s.userId)
    if (!connection || connection.status !== "connected") return NextResponse.json({ error: "square_not_connected" }, { status: 409 })
    if (!connection.location_id) return NextResponse.json({ error: "square_active_location_required" }, { status: 409 })
    const requiredScopes = ["INVOICES_READ", "INVOICES_WRITE", "ORDERS_READ", "ORDERS_WRITE", "CUSTOMERS_WRITE", "MERCHANT_PROFILE_READ", "PAYMENTS_READ"]
    if (!requiredScopes.every(scope => connection.scopes?.includes(scope))) {
      return NextResponse.json({ error: "square_invoice_oauth_scopes_required", requiredScopes }, { status: 409 })
    }
    if (connection.environment === "production" &&
      (process.env.SQUARE_LIVE_PAYMENTS_ENABLED !== "true" || process.env.SQUARE_CASH_APP_INVOICES_ENABLED !== "true")) {
      return NextResponse.json({ error: "square_cash_app_live_invoices_disabled" }, { status: 403 })
    }

    const { data: reservation, error: reservationError } = await s.supabase.from("crm_reservations")
      .select("id,status,paid,fare,fare_all_in,tolls,tip_amount,wait_minutes,pickup_kind,arrived_at,flight_status,flight_landed_at,service_date,pickup_address,dropoff_address,passenger_name,passenger_phone")
      .eq("id", body.reservationId).eq("user_id", s.userId).maybeSingle()
    if (reservationError) {
      if (String(reservationError.message || "").includes("tip_amount")) return NextResponse.json({ error: "reservation_tip_migration_required" }, { status: 409 })
      return NextResponse.json({ error: "reservation_read_failed" }, { status: 502 })
    }
    if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
    if (reservation.paid || ["canceled", "cancelled"].includes(String(reservation.status || "").trim().toLowerCase())) return NextResponse.json({ error: "reservation_not_chargeable" }, { status: 409 })

    const breakdown = calculateSquareCheckoutBreakdown([reservation])
    // Existing invoice metadata is read through the caller's owner-scoped RLS session.
    const { data: existing, error: existingError } = await s.supabase.from("crm_square_invoices")
      .select("*").eq("user_id", s.userId).eq("reservation_id", reservation.id)
      .in("status", ["CREATING", "CUSTOMER_CREATED", "ORDER_CREATED", "DRAFT", "PUBLISHED"])
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
    if (existingError && !String(existingError.message || "").includes("crm_square_invoices")) {
      return NextResponse.json({ error: "square_invoice_read_failed" }, { status: 502 })
    }
    if (existing && (Number(existing.base_amount_cents) !== breakdown.amountCents || Number(existing.tip_cents) !== breakdown.tipCents)) {
      return NextResponse.json({ error: "square_invoice_amount_changed", message: "Cancel the old Square invoice before creating a new one for the updated trip total." }, { status: 409 })
    }
    let invoiceRow = existing
    if (!invoiceRow) {
      const id = randomUUID()
      const { data, error } = await admin.from("crm_square_invoices").insert({
        id, user_id: s.userId, reservation_id: reservation.id, environment: connection.environment,
        customer_idempotency_key: randomUUID(), order_idempotency_key: randomUUID(),
        invoice_idempotency_key: randomUUID(), publish_idempotency_key: randomUUID(),
        base_amount_cents: breakdown.amountCents, tip_cents: breakdown.tipCents,
        currency: "USD", status: "CREATING", created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).select("*").single()
      if (error || !data) {
        if (String(error?.message || "").includes("crm_square_invoices")) return NextResponse.json({ error: "square_invoice_migration_required" }, { status: 409 })
        return NextResponse.json({ error: "square_invoice_record_failed" }, { status: 502 })
      }
      invoiceRow = data
    }
    if (invoiceRow.status === "PUBLISHED") {
      return NextResponse.json({ ok: true, invoiceId: invoiceRow.invoice_id, publicUrl: invoiceRow.public_url, status: invoiceRow.status, reused: true })
    }

    const token = await getSquareAccessToken(s.supabase, connection)
    const locationResponse = await squareRequest<{ location?: { id?: string; status?: string; country?: string } }>(
      connection.environment, token, "/v2/locations/" + encodeURIComponent(connection.location_id),
    )
    if (locationResponse.location?.id !== connection.location_id || locationResponse.location.status !== "ACTIVE" || locationResponse.location.country !== "US") {
      return NextResponse.json({ error: "square_cash_app_us_active_location_required" }, { status: 409 })
    }

    if (!invoiceRow.customer_id) {
      const name = String(reservation.passenger_name || "").trim()
      if (!name) return NextResponse.json({ error: "passenger_name_required" }, { status: 409 })
      const pieces = name.split(/\s+/)
      const givenName = pieces.shift() || ""
      const familyName = pieces.join(" ")
      const phoneDigits = String(reservation.passenger_phone || "").replace(/\D/g, "")
      const phoneNumber = phoneDigits.length === 10 ? "+1" + phoneDigits : phoneDigits.length === 11 && phoneDigits.startsWith("1") ? "+" + phoneDigits : ""
      const customerBody: Record<string, unknown> = {
        idempotency_key: invoiceRow.customer_idempotency_key,
        given_name: givenName,
        reference_id: reservation.id,
      }
      if (familyName) customerBody.family_name = familyName
      if (/^\+[1-9]\d{8,14}$/.test(phoneNumber)) customerBody.phone_number = phoneNumber
      const customer = await squareRequest<SquareCustomer>(connection.environment, token, "/v2/customers", {
        method: "POST", body: JSON.stringify(customerBody),
      })
      if (!customer.customer?.id) throw new Error("square_customer_create_failed")
      invoiceRow = await persistInvoice(admin, s.userId, invoiceRow.id, {
        customer_id: customer.customer.id, status: "CUSTOMER_CREATED", error_code: null,
      })
    }

    if (!invoiceRow.order_id) {
      const lineItems: Array<{ name: string; quantity: string; base_price_money: { amount: number; currency: string } }> = [{
        name: "Trip fare and trip charges",
        quantity: "1",
        base_price_money: { amount: breakdown.amountCents, currency: "USD" },
      }]
      if (breakdown.tipCents > 0) lineItems.push({
        name: "Tip",
        quantity: "1",
        base_price_money: { amount: breakdown.tipCents, currency: "USD" },
      })
      const order = await squareRequest<SquareOrder>(connection.environment, token, "/v2/orders", {
        method: "POST",
        body: JSON.stringify({
          idempotency_key: invoiceRow.order_idempotency_key,
          order: {
            location_id: connection.location_id,
            customer_id: invoiceRow.customer_id,
            reference_id: reservation.id.slice(0, 40),
            line_items: lineItems,
          },
        }),
      })
      if (!order.order?.id) throw new Error("square_order_create_failed")
      invoiceRow = await persistInvoice(admin, s.userId, invoiceRow.id, {
        order_id: order.order.id, status: "ORDER_CREATED", error_code: null,
      })
    }

    if (!invoiceRow.invoice_id) {
      const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
      const invoice = await squareRequest<SquareInvoice>(connection.environment, token, "/v2/invoices", {
        method: "POST",
        body: JSON.stringify({
          idempotency_key: invoiceRow.invoice_idempotency_key,
          invoice: {
            location_id: connection.location_id,
            order_id: invoiceRow.order_id,
            primary_recipient: { customer_id: invoiceRow.customer_id },
            delivery_method: "SHARE_MANUALLY",
            payment_requests: [{ request_type: "BALANCE", due_date: due, tipping_enabled: false, automatic_payment_source: "NONE" }],
            accepted_payment_methods: {
              card: true, square_gift_card: false, bank_account: false,
              buy_now_pay_later: false, cash_app_pay: true,
            },
            title: "Island City Transit — Trip Payment",
            description: "Trip " + reservation.service_date + " · " + reservation.pickup_address + " → " + reservation.dropoff_address,
          },
        }),
      })
      if (!invoice.invoice?.id || typeof invoice.invoice.version !== "number") throw new Error("square_invoice_create_failed")
      invoiceRow = await persistInvoice(admin, s.userId, invoiceRow.id, {
        invoice_id: invoice.invoice.id, invoice_version: invoice.invoice.version,
        status: "DRAFT", error_code: null,
      })
    }

    const published = await squareRequest<SquareInvoice>(
      connection.environment, token, "/v2/invoices/" + encodeURIComponent(invoiceRow.invoice_id) + "/publish",
      {
        method: "POST",
        body: JSON.stringify({ version: invoiceRow.invoice_version, idempotency_key: invoiceRow.publish_idempotency_key }),
      },
    )
    if (!published.invoice?.id || published.invoice.id !== invoiceRow.invoice_id || !published.invoice.public_url) throw new Error("square_invoice_publish_unverified")
    invoiceRow = await persistInvoice(admin, s.userId, invoiceRow.id, {
      invoice_version: published.invoice.version ?? invoiceRow.invoice_version,
      public_url: published.invoice.public_url, status: "PUBLISHED", error_code: null,
    })
    return NextResponse.json({
      ok: true, invoiceId: invoiceRow.invoice_id, publicUrl: invoiceRow.public_url,
      status: invoiceRow.status, amountCents: breakdown.totalCents,
      deliveryMethod: "SHARE_MANUALLY", cashAppPayEnabled: true,
    })
  } catch {
    return NextResponse.json({ error: "square_cash_app_invoice_creation_failed", retryable: true }, { status: 502 })
  }
}
