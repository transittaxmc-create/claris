import "server-only"
import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getSquareSandboxAccessToken } from "@/lib/square/token-service"
import { SQUARE_API_VERSION } from "@/lib/square/oauth"
import { calculateChargeMinor } from "@/lib/square/payment-service"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const SQUARE_API_BASE = "https://connect.squareupsandbox.com/v2"
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type Reservation = {
  id: string
  client_id: string | null
  fare: number | string | null
  tolls: number | string | null
  fare_all_in: boolean | null
  wait_minutes: string | null
  pickup_kind: string | null
  paid: boolean
  status: string
}

async function squarePost(accessToken: string, path: string, body: Record<string, unknown>) {
  return fetch(SQUARE_API_BASE + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Square-Version": SQUARE_API_VERSION,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  })
}

function responseError(code: string, status: number) {
  return NextResponse.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin || origin !== new URL(request.url).origin) return responseError("invalid_origin", 403)

  const supabase = await crmSupabaseServer()
  if (!supabase) return responseError("crm_not_configured", 503)
  const { data: claims, error: claimsError } = await supabase.auth.getClaims()
  const userId = (claims?.claims as { sub?: string } | undefined)?.sub
  if (claimsError || !userId) return responseError("unauthorized", 401)

  let body: { reservationId?: unknown }
  try {
    body = await request.json() as { reservationId?: unknown }
  } catch {
    return responseError("invalid_body", 400)
  }
  if (Object.keys(body || {}).some((key) => key !== "reservationId")) return responseError("unsupported_invoice_fields", 400)
  if (typeof body.reservationId !== "string" || !UUID_RE.test(body.reservationId)) return responseError("invalid_reservation_id", 400)

  // Read the reservation and linked customer through the caller's RLS session.
  // No amount, customer ID, title, or Square identifiers are accepted from the browser.
  const { data: reservation, error: reservationError } = await supabase
    .from("crm_reservations")
    .select("id,client_id,fare,tolls,fare_all_in,wait_minutes,pickup_kind,paid,status")
    .eq("id", body.reservationId)
    .eq("user_id", userId)
    .maybeSingle()
  if (reservationError) return responseError("crm_reservation_read_failed", 502)
  if (!reservation) return responseError("reservation_not_found", 404)
  if (reservation.status !== "Completed") return responseError("reservation_not_completed", 409)
  if (reservation.paid) return responseError("reservation_already_paid", 409)
  if (!reservation.client_id) return responseError("reservation_client_required", 409)

  const { data: client, error: clientError } = await supabase
    .from("crm_clients")
    .select("id,square_customer_id")
    .eq("id", reservation.client_id)
    .eq("user_id", userId)
    .maybeSingle()
  if (clientError) return responseError("crm_client_read_failed", 502)
  if (!client) return responseError("client_not_found", 404)
  if (!client.square_customer_id) return responseError("square_customer_not_linked", 409)

  const amountMinor = calculateChargeMinor(reservation as Reservation)
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return responseError("invalid_amount", 400)

  const admin = crmSupabaseAdmin()
  if (!admin) return responseError("crm_server_not_configured", 503)

  // A reservation already used for a Square payment must not also become an
  // invoice receivable. Unknown provider outcomes are blocked conservatively.
  const { data: existingPayment, error: paymentLookupError } = await admin.from("crm_square_payments")
    .select("id,status")
    .eq("user_id", userId)
    .eq("reservation_id", reservation.id)
    .in("status", ["pending", "approved", "completed", "unknown"])
    .maybeSingle()
  if (paymentLookupError) return responseError("payment_ledger_lookup_failed", 503)
  if (existingPayment) return responseError("reservation_has_square_payment", 409)

  const { data: billingClaim, error: billingClaimError } = await admin.rpc("crm_square_claim_reservation_billing_mode", {
    p_user_id: userId,
    p_reservation_id: reservation.id,
    p_billing_mode: "invoice",
    p_idempotency_key: "invoice:" + reservation.id,
  })
  if (billingClaimError) return responseError("reservation_billing_claim_unavailable", 503)
  if (billingClaim !== "claimed") return responseError("reservation_billing_mode_conflict", 409)

  const { data: connection, error: connectionError } = await admin.from("crm_square_connections")
    .select("environment,connection_status,scopes")
    .eq("user_id", userId)
    .eq("environment", "sandbox")
    .maybeSingle()
  if (connectionError) return responseError("square_connection_unavailable", 503)
  if (!connection || connection.connection_status !== "connected" || connection.environment !== "sandbox") {
    return responseError("square_not_connected", 409)
  }
  const scopes = Array.isArray(connection.scopes) ? connection.scopes : []
  if (!scopes.includes("ORDERS_WRITE") || !scopes.includes("INVOICES_WRITE")) {
    return responseError("square_invoice_write_scopes_required", 409)
  }

  const locationId = process.env.SQUARE_SANDBOX_LOCATION_ID
  if (!locationId) return responseError("square_location_not_configured", 503)
  const token = await getSquareSandboxAccessToken(userId)
  if (!token.ok) return responseError("square_not_connected", 409)

  // Create a stable local idempotency record before making either provider call.
  const { data: inserted, error: insertError } = await admin.from("crm_square_invoice_drafts").insert({
    user_id: userId,
    reservation_id: reservation.id,
    client_id: client.id,
    square_customer_id: client.square_customer_id,
    idempotency_key: randomUUID(),
    order_idempotency_key: randomUUID(),
    invoice_idempotency_key: randomUUID(),
    amount_minor: amountMinor,
    currency: "USD",
    status: "pending",
    source_snapshot: { reservation_id: reservation.id, client_id: client.id, amount_minor: amountMinor, currency: "USD" },
  }).select("id,idempotency_key,order_idempotency_key,invoice_idempotency_key,square_order_id,square_invoice_id,amount_minor,status,square_customer_id,error_code").maybeSingle()

  let draft = inserted
  if (insertError || !draft) {
    const { data: existing, error: existingError } = await admin.from("crm_square_invoice_drafts")
      .select("id,idempotency_key,order_idempotency_key,invoice_idempotency_key,square_order_id,square_invoice_id,amount_minor,status,square_customer_id,error_code")
      .eq("user_id", userId)
      .eq("reservation_id", reservation.id)
      .maybeSingle()
    if (existingError || !existing) return responseError("invoice_draft_ledger_unavailable", 503)
    if (Number(existing.amount_minor) !== amountMinor || existing.square_customer_id !== client.square_customer_id) {
      return responseError("invoice_draft_snapshot_conflict", 409)
    }
    if (existing.square_invoice_id && existing.status === "draft") {
      return NextResponse.json({
        ok: true, status: "DRAFT", invoiceId: existing.square_invoice_id,
        orderId: existing.square_order_id, amountMinor, replayed: true,
      }, { headers: { "Cache-Control": "no-store" } })
    }
    draft = existing
  }
  if (!draft) return responseError("invoice_draft_ledger_unavailable", 503)

  if (draft.error_code === "square_order_amount_mismatch" || draft.error_code === "square_invoice_state_mismatch") {
    return responseError("square_provider_reconciliation_required", 409)
  }

  let orderId = draft.square_order_id as string | null
  if (!orderId) {
    let orderResponse: Response
    try {
      orderResponse = await squarePost(token.accessToken, "/orders", {
        idempotency_key: draft.order_idempotency_key,
        order: {
          location_id: locationId,
          customer_id: client.square_customer_id,
          reference_id: reservation.id,
          line_items: [{
            name: "Transportation service",
            quantity: "1",
            base_price_money: { amount: amountMinor, currency: "USD" },
          }],
        },
      })
    } catch {
      await admin.from("crm_square_invoice_drafts").update({ status: "unknown", error_code: "square_order_request_unknown" }).eq("id", draft.id).eq("user_id", userId)
      return responseError("square_order_request_unknown", 202)
    }
    if (!orderResponse.ok) {
      await admin.from("crm_square_invoice_drafts").update({ status: "failed", error_code: "square_order_create_failed" }).eq("id", draft.id).eq("user_id", userId)
      return responseError("square_order_create_failed", 502)
    }
    let orderPayload: { order?: { id?: string; state?: string; location_id?: string; customer_id?: string; reference_id?: string; total_money?: { amount?: number; currency?: string } } }
    try { orderPayload = await orderResponse.json() } catch {
      await admin.from("crm_square_invoice_drafts").update({ status: "unknown", error_code: "square_order_response_invalid" }).eq("id", draft.id).eq("user_id", userId)
      return responseError("square_order_response_invalid", 202)
    }
    orderId = orderPayload.order?.id || null
    if (!orderId || orderPayload.order?.location_id !== locationId || orderPayload.order?.customer_id !== client.square_customer_id || orderPayload.order?.reference_id !== reservation.id || orderPayload.order?.total_money?.amount !== amountMinor || orderPayload.order?.total_money?.currency !== "USD") {
      await admin.from("crm_square_invoice_drafts").update({
        square_order_id: orderId,
        status: "unknown",
        error_code: "square_order_amount_mismatch",
        square_response: { order_state: orderPayload.order?.state || null, amount_minor: orderPayload.order?.total_money?.amount ?? null, currency: orderPayload.order?.total_money?.currency ?? null },
      }).eq("id", draft.id).eq("user_id", userId)
      return responseError("square_order_amount_mismatch", 202)
    }
    const { error: saveOrderError } = await admin.from("crm_square_invoice_drafts").update({
      square_order_id: orderId,
      status: "order_created",
      error_code: null,
      square_response: { order_state: orderPayload.order?.state || null, amount_minor: amountMinor, currency: "USD" },
    }).eq("id", draft.id).eq("user_id", userId)
    if (saveOrderError) return responseError("invoice_draft_ledger_update_failed", 202)
  }

  let invoiceResponse: Response
  try {
    invoiceResponse = await squarePost(token.accessToken, "/invoices", {
      idempotency_key: draft.invoice_idempotency_key,
      invoice: {
        location_id: locationId,
        order_id: orderId,
        primary_recipient: { customer_id: client.square_customer_id },
        delivery_method: "SHARE_MANUALLY",
        payment_requests: [{ request_type: "BALANCE" }],
        accepted_payment_methods: { card: true },
        title: "Transportation service",
      },
    })
  } catch {
    await admin.from("crm_square_invoice_drafts").update({ status: "unknown", error_code: "square_invoice_request_unknown" }).eq("id", draft.id).eq("user_id", userId)
    return responseError("square_invoice_request_unknown", 202)
  }
  if (!invoiceResponse.ok) {
    await admin.from("crm_square_invoice_drafts").update({ status: "failed", error_code: "square_invoice_create_failed" }).eq("id", draft.id).eq("user_id", userId)
    return responseError("square_invoice_create_failed", 502)
  }

  let invoicePayload: { invoice?: { id?: string; status?: string; order_id?: string; location_id?: string; primary_recipient?: { customer_id?: string }; version?: number } }
  try { invoicePayload = await invoiceResponse.json() } catch {
    await admin.from("crm_square_invoice_drafts").update({ status: "unknown", error_code: "square_invoice_response_invalid" }).eq("id", draft.id).eq("user_id", userId)
    return responseError("square_invoice_response_invalid", 202)
  }
  const invoice = invoicePayload.invoice
  if (!invoice?.id || invoice.status !== "DRAFT" || invoice.order_id !== orderId || invoice.location_id !== locationId || invoice.primary_recipient?.customer_id !== client.square_customer_id) {
    await admin.from("crm_square_invoice_drafts").update({
      square_invoice_id: invoice?.id || null,
      status: "unknown",
      error_code: "square_invoice_state_mismatch",
      square_response: { invoice_status: invoice?.status || null, order_id: invoice?.order_id || null, version: invoice?.version ?? null },
    }).eq("id", draft.id).eq("user_id", userId)
    return responseError("square_invoice_state_mismatch", 202)
  }

  const { error: saveInvoiceError } = await admin.from("crm_square_invoice_drafts").update({
    square_order_id: orderId,
    square_invoice_id: invoice.id,
    status: "draft",
    error_code: null,
    square_response: { invoice_status: "DRAFT", version: invoice.version ?? null, order_id: orderId },
  }).eq("id", draft.id).eq("user_id", userId)
  if (saveInvoiceError) return responseError("invoice_draft_ledger_update_failed", 202)

  return NextResponse.json({
    ok: true,
    status: "DRAFT",
    invoiceId: invoice.id,
    orderId,
    amountMinor,
    replayed: false,
  }, { headers: { "Cache-Control": "no-store" } })
}
