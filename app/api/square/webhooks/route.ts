import "server-only"
import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { canRecoverWebhookEvent, hasSingleMerchantOwner, isWebhookEventLocked, shouldIgnoreStalePaymentEvent, squarePaymentMatchesLedger, verifySquareWebhookSignature } from "@/lib/square/webhook-security.mjs"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type SquareWebhookEvent = {
  event_id?: string
  type?: string
  merchant_id?: string
  created_at?: string
  data?: {
    object?: {
      payment?: {
        id?: string
        reference_id?: string
        status?: string
        source_type?: string
        amount_money?: { amount?: number; currency?: string }
        location_id?: string
        created_at?: string
        updated_at?: string
        receipt_url?: string
        cash_details?: { change_back_money?: { amount?: number } }
      }
    }
  }
}

function paymentStatus(status?: string): "pending" | "approved" | "completed" | "failed" | "cancelled" | "unknown" {
  if (status === "PENDING") return "pending"
  if (status === "APPROVED") return "approved"
  if (status === "COMPLETED") return "completed"
  if (status === "FAILED") return "failed"
  if (status === "CANCELED") return "cancelled"
  return "unknown"
}

function safeTimestamp(value?: string) {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

function response(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request) {
  const signatureKey = process.env.SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY
  const notificationUrl = process.env.SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL
  const locationId = process.env.SQUARE_SANDBOX_LOCATION_ID
  if (!signatureKey || !notificationUrl || !locationId) return response({ error: "webhook_not_configured" }, 503)

  let configuredUrl: URL
  try {
    configuredUrl = new URL(notificationUrl)
    if (configuredUrl.protocol !== "https:" || configuredUrl.search || configuredUrl.hash) {
      return response({ error: "invalid_webhook_configuration" }, 503)
    }
  } catch {
    return response({ error: "invalid_webhook_configuration" }, 503)
  }

  const contentLength = Number(request.headers.get("content-length") || 0)
  if (contentLength > 1_000_000) return response({ error: "payload_too_large" }, 413)

  let rawBody: string
  try {
    rawBody = await request.text()
  } catch {
    return response({ error: "invalid_body" }, 400)
  }
  if (Buffer.byteLength(rawBody, "utf8") > 1_000_000) return response({ error: "payload_too_large" }, 413)

  const signature = request.headers.get("x-square-hmacsha256-signature") || request.headers.get("X-Square-HmacSha256-Signature")
  if (!signature || !verifySquareWebhookSignature(rawBody, signature, notificationUrl, signatureKey)) {
    return response({ error: "invalid_signature" }, 401)
  }

  let event: SquareWebhookEvent
  try {
    event = JSON.parse(rawBody) as SquareWebhookEvent
  } catch {
    return response({ error: "invalid_json" }, 400)
  }

  const eventId = typeof event.event_id === "string" ? event.event_id.trim() : ""
  const eventType = typeof event.type === "string" ? event.type : ""
  const merchantId = typeof event.merchant_id === "string" ? event.merchant_id : ""
  if (!eventId || eventId.length > 200 || !merchantId || merchantId.length > 200 || !eventType) {
    return response({ error: "invalid_event_envelope" }, 400)
  }

  const admin = crmSupabaseAdmin()
  if (!admin) return response({ error: "crm_server_not_configured" }, 503)

  const payment = event.data?.object?.payment
  const paymentId = typeof payment?.id === "string" ? payment.id : null
  const isPaymentEvent = eventType === "payment.created" || eventType === "payment.updated"
  const lockId = randomUUID()
  const now = new Date()
  const lockUntil = new Date(now.getTime() + 60_000).toISOString()

  const { error: insertError } = await admin.from("crm_square_webhook_events").insert({
    event_id: eventId,
    merchant_id: merchantId,
    event_type: eventType,
    square_payment_id: paymentId,
    event_created_at: safeTimestamp(event.created_at),
    processing_status: "processing",
    processing_lock_id: lockId,
    processing_lock_until: lockUntil,
  })

  if (insertError) {
    const { data: prior, error: priorError } = await admin.from("crm_square_webhook_events")
      .select("processing_status,processing_lock_id,processing_lock_until")
      .eq("event_id", eventId)
      .maybeSingle()
    if (priorError || !prior) return response({ error: "event_inbox_unavailable" }, 503)
    if (isWebhookEventLocked(prior.processing_status, prior.processing_lock_until, now.getTime())) {
      if (prior.processing_status === "processed" || prior.processing_status === "ignored") {
        return response({ ok: true, duplicate: true })
      }
      return response({ ok: true, retry: true }, 202)
    }
    if (!canRecoverWebhookEvent(prior.processing_status, prior.processing_lock_until, now.getTime())) {
      return response({ ok: true, retry: true }, 202)
    }

    let claim = admin.from("crm_square_webhook_events")
      .update({ processing_status: "processing", processing_lock_id: lockId, processing_lock_until: lockUntil, error_code: null })
      .eq("event_id", eventId)
      .eq("processing_status", prior.processing_status)
    claim = prior.processing_lock_id
      ? claim.eq("processing_lock_id", prior.processing_lock_id)
      : claim.is("processing_lock_id", null)
    claim = prior.processing_lock_until
      ? claim.eq("processing_lock_until", prior.processing_lock_until)
      : claim.is("processing_lock_until", null)
    const { data: claimed, error: claimError } = await claim.select("event_id").maybeSingle()
    if (claimError || !claimed) return response({ ok: true, retry: true }, 202)
  }

  const finish = async (status: "processed" | "ignored" | "failed", errorCode?: string, userId?: string) => {
    const { error } = await admin.from("crm_square_webhook_events").update({
      processing_status: status,
      ...(userId ? { user_id: userId } : {}),
      processed_at: status === "processed" || status === "ignored" ? new Date().toISOString() : null,
      processing_lock_id: null,
      processing_lock_until: null,
      error_code: errorCode || null,
    }).eq("event_id", eventId).eq("processing_lock_id", lockId)
    return !error
  }

  try {
    if (!isPaymentEvent || !paymentId || !payment) {
      if (!await finish("ignored", "unsupported_event")) throw new Error("event_finish_failed")
      return response({ ok: true, ignored: true })
    }

    const { data: owners, error: ownerError } = await admin.from("crm_square_connections")
      .select("user_id")
      .eq("merchant_id", merchantId)
      .eq("environment", "sandbox")
      .eq("connection_status", "connected")
      .limit(2)

    if (ownerError) throw new Error("merchant_lookup_failed")
    if (!owners || !hasSingleMerchantOwner(owners.length)) {
      if (!await finish("ignored", owners?.length ? "ambiguous_merchant_owner" : "merchant_not_connected")) throw new Error("event_finish_failed")
      return response({ ok: true, ignored: true })
    }
    const userId = owners[0].user_id as string

    if (payment.location_id !== locationId) {
      if (!await finish("ignored", "location_mismatch", userId)) throw new Error("event_finish_failed")
      return response({ ok: true, ignored: true })
    }

    const { data: connectionUpdate, error: connectionError } = await admin.from("crm_square_webhook_events")
      .update({ user_id: userId })
      .eq("event_id", eventId)
      .eq("processing_lock_id", lockId)
      .select("event_id")
      .maybeSingle()
    if (connectionError || !connectionUpdate) throw new Error("event_owner_write_failed")

    let ledgerQuery = admin.from("crm_square_payments")
      .select("id,user_id,client_id,reservation_id,square_payment_id,amount_minor,currency,payment_method,status,cash_tendered_minor,cash_change_minor,receipt_choice,square_response")
      .eq("user_id", userId)
    if (payment.reference_id) {
      ledgerQuery = ledgerQuery.eq("id", payment.reference_id)
    } else {
      ledgerQuery = ledgerQuery.eq("square_payment_id", paymentId)
    }
    const { data: ledger, error: ledgerError } = await ledgerQuery.maybeSingle()
    if (ledgerError) throw new Error("payment_ledger_lookup_failed")
    if (!ledger || (ledger.square_payment_id && ledger.square_payment_id !== paymentId)) {
      if (!await finish("ignored", "payment_ledger_not_found", userId)) throw new Error("event_finish_failed")
      return response({ ok: true, ignored: true })
    }

    if (!squarePaymentMatchesLedger(payment, ledger, locationId)) {
      if (!await finish("ignored", "payment_payload_mismatch", userId)) throw new Error("event_finish_failed")
      return response({ ok: true, ignored: true })
    }

    const incomingUpdatedAt = safeTimestamp(payment.updated_at) || safeTimestamp(event.created_at)
    const priorSnapshot = (ledger.square_response || {}) as Record<string, unknown>
    const priorUpdatedAt = safeTimestamp(typeof priorSnapshot.updated_at === "string" ? priorSnapshot.updated_at : undefined)
    const status = paymentStatus(payment.status)
    const providerChange = payment.cash_details?.change_back_money?.amount
    const cashChangeMinor = ledger.payment_method === "cash" && Number.isSafeInteger(providerChange) && Number(providerChange) >= 0
      ? Number(providerChange)
      : ledger.cash_change_minor
    if (shouldIgnoreStalePaymentEvent(ledger.status, status, priorUpdatedAt, incomingUpdatedAt)) {
      // A previous handler may have committed the completed ledger row and then
      // failed before updating the reservation. Retry the idempotent reservation
      // reconciliation from that already-verified completed ledger state.
      if (status === "completed" && ledger.status === "completed" && ledger.reservation_id) {
        const { data: reservation, error: reservationError } = await admin.from("crm_reservations")
          .select("paid,pay_ref")
          .eq("id", ledger.reservation_id)
          .eq("user_id", userId)
          .maybeSingle()
        if (reservationError) throw new Error("reservation_lookup_failed")
        if (reservation && (!reservation.paid || reservation.pay_ref === paymentId)) {
          const isCash = ledger.payment_method === "cash"
          const { error: reservationUpdateError } = await admin.from("crm_reservations").update({
            paid: true,
            paid_at: new Date().toISOString(),
            status: "Completed",
            payment_method: isCash ? "Efectivo" : "Square",
            pay_ref: paymentId,
            pay_via: isCash ? "Square Cash Record (Sandbox)" : "Square Sandbox API",
            cash_tendered: isCash ? Number(ledger.cash_tendered_minor || 0) / 100 : null,
            cash_change: isCash ? Number(cashChangeMinor || 0) / 100 : null,
            receipt_choice: ledger.receipt_choice,
            updated_at: new Date().toISOString(),
          }).eq("id", ledger.reservation_id).eq("user_id", userId)
          if (reservationUpdateError) throw new Error("reservation_update_failed")
        }
      }
      if (!await finish("processed", "stale_event_ignored", userId)) throw new Error("event_finish_failed")
      return response({ ok: true, stale: true, reservationRechecked: status === "completed" && ledger.status === "completed" })
    }
    const safeResponse = {
      status: payment.status || "UNKNOWN",
      receipt_url: typeof payment.receipt_url === "string" ? payment.receipt_url : null,
      location_id: payment.location_id || null,
      created_at: safeTimestamp(payment.created_at),
      updated_at: incomingUpdatedAt,
      amount_minor: Number(payment.amount_money?.amount),
      currency: payment.amount_money?.currency || null,
      source_type: payment.source_type || null,
      cash_change_minor: cashChangeMinor,
    }

    // Optimistic compare-and-swap: different event IDs for the same payment can
    // race. Only update if the status and snapshot we read are still current.
    let paymentUpdate = admin.from("crm_square_payments").update({
      square_payment_id: paymentId,
      status,
      cash_change_minor: cashChangeMinor,
      square_response: safeResponse,
    }).eq("id", ledger.id).eq("user_id", userId).eq("status", ledger.status)
    paymentUpdate = ledger.square_response === null
      ? paymentUpdate.is("square_response", null)
      : paymentUpdate.eq("square_response", ledger.square_response)
    const { data: paymentUpdated, error: paymentUpdateError } = await paymentUpdate.select("id").maybeSingle()
    if (paymentUpdateError) throw new Error("payment_ledger_update_failed")
    if (!paymentUpdated) {
      // Another event won the ledger race. Do not write reservation state from
      // this stale read; leave this event retryable for a fresh reconciliation.
      await finish("failed", "payment_ledger_race")
      return response({ ok: true, retry: true }, 202)
    }

    let reservationUpdated: boolean | null = null
    if (status === "completed" && ledger.reservation_id) {
      const { data: reservation, error: reservationError } = await admin.from("crm_reservations")
        .select("paid,pay_ref")
        .eq("id", ledger.reservation_id)
        .eq("user_id", userId)
        .maybeSingle()
      if (reservationError) throw new Error("reservation_lookup_failed")
      if (reservation && (!reservation.paid || reservation.pay_ref === paymentId)) {
        const isCash = ledger.payment_method === "cash"
        const { error: reservationUpdateError } = await admin.from("crm_reservations").update({
          paid: true,
          paid_at: new Date().toISOString(),
          status: "Completed",
          payment_method: isCash ? "Efectivo" : "Square",
          pay_ref: paymentId,
          pay_via: isCash ? "Square Cash Record (Sandbox)" : "Square Sandbox API",
          cash_tendered: isCash ? Number(ledger.cash_tendered_minor || 0) / 100 : null,
          cash_change: isCash ? Number(cashChangeMinor || 0) / 100 : null,
          receipt_choice: ledger.receipt_choice,
          updated_at: new Date().toISOString(),
        }).eq("id", ledger.reservation_id).eq("user_id", userId)
        if (reservationUpdateError) throw new Error("reservation_update_failed")
        reservationUpdated = true
      } else if (reservation) {
        reservationUpdated = false
      }
    }

    if (!await finish("processed", undefined, userId)) throw new Error("event_finish_failed")
    return response({ ok: true, status, reservationUpdated })
  } catch (error) {
    const errorCode = error instanceof Error ? error.message.slice(0, 80) : "webhook_processing_failed"
    await finish("failed", errorCode)
    return response({ error: "webhook_processing_failed" }, 500)
  }
}
