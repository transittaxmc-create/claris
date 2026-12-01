"use client"

import { useRef, useState } from "react"
import type { CrmCtx } from "./ctx"
import type { CRMReservation } from "./types"

type PaymentEvent = {
  id: string
  event_type?: string
  payment_method?: string
  provider?: string
  amount_cents?: number | null
  currency?: string
  verification_status?: string
  verification_source?: string
  provider_reference?: string | null
  verified_by?: string | null
  verified_at?: string | null
  old_snapshot?: { payment_method?: string }
  new_snapshot?: {
    payment_method?: string
    crm_invoice_record_id?: string
    status?: string
    reservation_payment_conflict?: boolean
    reservation_payment_method?: string
    requires_operator_review?: boolean
    reservation_snapshot_matches?: boolean
    refund_id?: string
    refund_status?: string
  }
  reason?: string
  created_at?: string
}

const METHODS = ["Cash", "Zelle", "Venmo", "Bank Transfer", "Cash App"]

export function PaymentAuditPanel({ ctx, reservation }: { ctx: CrmCtx; reservation: CRMReservation }) {
  const [expanded, setExpanded] = useState(false)
  const currentMethod = reservation.paymentMethod === "Efectivo" ? "Cash" : reservation.paymentMethod || "Cash"
  const options = METHODS.includes(currentMethod) ? METHODS : [currentMethod, ...METHODS]
  const [method, setMethod] = useState(currentMethod)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [events, setEvents] = useState<PaymentEvent[]>([])
  const [error, setError] = useState("")
  const [refreshingEventId, setRefreshingEventId] = useState<string | null>(null)
  const [receiptBusy, setReceiptBusy] = useState(false)
  const [receiptMessage, setReceiptMessage] = useState("")
  const correctionKeys = useRef(new Map<string, string>())

  async function loadHistory() {
    setLoading(true)
    setError("")
    try {
      const query = new URLSearchParams({ reservationId: reservation.id })
      const response = await fetch("/api/crm/payment-events?" + query.toString(), { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "payment_audit_read_failed")
      setEvents(Array.isArray(result.events) ? result.events : [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "payment_audit_read_failed")
    } finally {
      setLoading(false)
    }
  }

  async function refreshSquareInvoice(event: PaymentEvent) {
    const invoiceRecordId = event.new_snapshot?.crm_invoice_record_id
    if (!invoiceRecordId) return
    setRefreshingEventId(event.id)
    setError("")
    try {
      const response = await fetch("/api/crm/square/invoices/" + encodeURIComponent(invoiceRecordId), { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "square_invoice_reconciliation_failed")
      if (result.pending && ["PARTIALLY_REFUNDED", "REFUNDED"].includes(String(result.status || ""))) {
        ctx.toast("Square confirms the refund status, but individual refund records are still reconciling. Check again shortly.")
      } else if (result.status === "PARTIALLY_REFUNDED") {
        ctx.toast("Square reports a partial refund. Individual refund records are saved in the payment audit; the trip's completion record remains intact.")
      } else if (result.status === "REFUNDED") {
        ctx.toast("Square reports a full refund. Individual refund records are saved in the payment audit; the trip's completion record remains intact.")
      } else if (result.status === "PAID") {
        ctx.toast("Square still confirms this invoice as paid.")
      } else {
        ctx.toast("Square invoice status: " + String(result.status || "unknown") + ". No new payment was recorded.")
      }
      await loadHistory()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "square_invoice_reconciliation_failed"
      setError(message)
      ctx.toast(message)
    } finally {
      setRefreshingEventId(null)
    }
  }

  async function reprintSquareTerminalReceipt() {
    setReceiptBusy(true)
    setReceiptMessage("")
    try {
      const response = await fetch("/api/crm/square/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: reservation.id, duplicate: true }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || result.error || "square_receipt_request_failed")
      if (!result.receiptActionId) throw new Error("square_receipt_action_id_missing")
      let status = String(result.status || "CREATING")
      for (let attempt = 0; attempt < 20 && ["CREATING", "PENDING", "IN_PROGRESS"].includes(status); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 1500))
        const poll = await fetch("/api/crm/square/receipt/" + encodeURIComponent(result.receiptActionId), { cache: "no-store" })
        const current = await poll.json()
        if (!poll.ok) throw new Error(current.error || "square_receipt_status_failed")
        status = String(current.status || status)
      }
      if (status === "COMPLETED") {
        setReceiptMessage("Square confirmed the receipt print on the paired Terminal.")
        ctx.toast("Square receipt printed on the paired Terminal.")
      } else if (["FAILED", "CANCELED", "CANCELLED"].includes(status)) {
        throw new Error("Square Terminal could not print the receipt. Check the terminal and try again.")
      } else {
        setReceiptMessage("The Square Terminal print request is still pending. Check the terminal before retrying.")
        ctx.toast("Square receipt request is pending on the Terminal.")
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "square_receipt_request_failed"
      setReceiptMessage(message)
      ctx.toast(message)
    } finally {
      setReceiptBusy(false)
    }
  }

  async function saveCorrection() {
    if (!reservation.paid) return
    if (reason.trim().length < 10) {
      ctx.toast("Enter a reason of at least 10 characters.")
      return
    }
    const expectedPaymentMethod = reservation.paymentMethod || ""
    if (method === expectedPaymentMethod || (method === "Cash" && expectedPaymentMethod === "Efectivo")) {
      ctx.toast("Choose a different payment method.")
      return
    }
    const fingerprint = JSON.stringify({ reservationId: reservation.id, expectedPaymentMethod, method, reason: reason.trim() })
    const idempotencyKey = correctionKeys.current.get(fingerprint) || crypto.randomUUID()
    correctionKeys.current.set(fingerprint, idempotencyKey)
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/crm/payment-events/correct-method", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: reservation.id,
          expectedPaymentMethod,
          newPaymentMethod: method,
          reason: reason.trim(),
          idempotencyKey,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.code === "payment_conflict" ? "The payment method changed after this trip was opened. Reload the trip and review the current method." : result.error || "payment_method_correction_failed")
      if (!result.eventId) throw new Error("payment_audit_confirmation_missing")
      const payVia = method + " (manual correction)"
      ctx.updateReservation(reservation.id, {
        paymentMethod: method,
        payVia,
        updatedAt: new Date().toISOString(),
      })
      correctionKeys.current.delete(fingerprint)
      setReason("")
      ctx.toast("Payment method corrected. The paid status, payment time, amount, provider reference and saved receipt were not changed.")
      await loadHistory()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "payment_method_correction_failed"
      setError(message)
      ctx.toast(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="trip-receipt-actions" style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button type="button" className="btn" style={{ minHeight: 42 }} onClick={() => setExpanded(value => !value)}>
          {expanded ? "CLOSE PAYMENT AUDIT" : "PAYMENT AUDIT & CORRECTION"}
        </button>
        <button type="button" className="btn" style={{ minHeight: 42 }} disabled={loading} onClick={() => void loadHistory()}>
          {loading ? "LOADING…" : "VIEW PAYMENT HISTORY"}
        </button>
      </div>
      {reservation.paid && reservation.payRef && (["Square", "Efectivo"].includes(reservation.paymentMethod) || (reservation.paymentMethod === "Cash App" && reservation.payVia === "Square Cash App Pay") || (["Zelle", "Venmo", "Bank Transfer", "Cash App"].includes(reservation.paymentMethod) && reservation.payVia === "Square External")) && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="btn" style={{ width: "100%", minHeight: 42 }} disabled={receiptBusy} onClick={() => void reprintSquareTerminalReceipt()}>
            {receiptBusy ? "REQUESTING TERMINAL PRINT…" : "REPRINT SQUARE RECEIPT ON CAR TERMINAL"}
          </button>
          {receiptMessage && <p role="status" style={{ fontSize: 12, color: "var(--muted)" }}>{receiptMessage}</p>}
        </div>
      )}
      {expanded && (
        <div style={{ marginTop: 10, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
          <div className="notebox">
            This changes the CRM's recorded payment method only. It does not refund, reverse or move money, change PAID status, payment time, amount, provider reference or an issued receipt. Only manual tenders can be selected as a correction. Square payment methods must be reconciled with Square, not operator-attested here.
          </div>
          <label className="lab" style={{ display: "block", marginTop: 8 }}>Correct payment method</label>
          <select value={method} onChange={event => setMethod(event.target.value)} style={{ width: "100%", minHeight: 42 }}>
            {options.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
          <label className="lab" style={{ display: "block", marginTop: 8 }}>Reason for correction</label>
          <textarea value={reason} onChange={event => setReason(event.target.value)} rows={3} maxLength={500} style={{ width: "100%", resize: "vertical" }} placeholder="Example: selected Cash by mistake; customer paid by Zelle." />
          <button type="button" className="btn primary" style={{ width: "100%", minHeight: 44, marginTop: 8 }} disabled={busy || reason.trim().length < 10} onClick={() => void saveCorrection()}>
            {busy ? "SAVING AUDIT…" : "SAVE PAYMENT CORRECTION"}
          </button>
        </div>
      )}
      {error && <p role="alert" style={{ color: "#b91c1c", fontSize: 12 }}>{error}</p>}
      {events.length > 0 && (
        <div style={{ marginTop: 10, display: "grid", gap: 7 }}>
          <div className="lab">PAYMENT AUDIT HISTORY</div>
          {events.map(event => (
            <div key={event.id} style={{ padding: 9, border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }}>
              <b>{event.new_snapshot?.reservation_payment_conflict === true ? "PAYMENT CAPTURE CONFLICT" : String(event.event_type || "").replaceAll("_", " ").toUpperCase()}</b>
              <div>{event.new_snapshot?.reservation_payment_conflict === true
                ? `Trip tender preserved: ${event.new_snapshot?.reservation_payment_method || event.old_snapshot?.payment_method || "—"}`
                : `${event.old_snapshot?.payment_method || "—"} → ${event.new_snapshot?.payment_method || event.payment_method || "—"}`}</div>
              <div>{String(event.verification_status || "").replaceAll("_", " ")} · Event: {event.created_at ? new Date(event.created_at).toLocaleString() : "—"}</div>
              {event.event_type === "payment_refunded" && (
                <div>
                  {event.new_snapshot?.refund_id
                    ? `Refund record: ${event.new_snapshot.refund_id} · Status: ${event.new_snapshot.refund_status || "—"}`
                    : `Square invoice status: ${event.new_snapshot?.status || "Refunded"} · Individual refund records are listed separately when available`}
                </div>
              )}
              {event.new_snapshot?.reservation_payment_conflict === true && (
                <div role="alert" style={{ marginTop: 5, padding: 7, borderRadius: 6, background: "#fff1f2", color: "#9f1239", fontWeight: 700 }}>
                  PAYMENT CONFLICT: {event.provider === "venmo_paypal" ? "PayPal Venmo" : event.provider === "square_terminal" ? "Square Terminal" : event.provider === "square_external" ? "Square External" : "Square Invoice"} was captured after this trip was already paid by another method. The original trip payment was preserved; review and refund the extra provider capture.
                </div>
              )}
              {event.new_snapshot?.reservation_snapshot_matches === false && (
                <div role="alert" style={{ marginTop: 5, padding: 7, borderRadius: 6, background: "#fff7ed", color: "#9a3412" }}>
                  Trip details changed after the checkout snapshot. Review the saved amount and trip details before closing this payment event.
                </div>
              )}
              <div>Actor ID: {event.verified_by || "—"} · Verified: {event.verified_at ? new Date(event.verified_at).toLocaleString() : "Not applicable"}</div>
              <div>Provider: {event.provider || "manual"} · Source: {String(event.verification_source || "—").replaceAll("_", " ")}</div>
              {typeof event.amount_cents === "number" && <div>Amount: {event.currency || "USD"} {(event.amount_cents / 100).toFixed(2)}</div>}
              {event.provider_reference && <div>Reference: {event.provider_reference}</div>}
              {event.reason && <div style={{ color: "var(--muted)" }}>{event.reason}</div>}
              {event.new_snapshot?.crm_invoice_record_id && ["square_cash_app_pay", "square_invoice_card"].includes(String(event.provider || "")) && (
                <button type="button" className="btn" style={{ minHeight: 34, marginTop: 6 }} disabled={refreshingEventId === event.id} onClick={() => void refreshSquareInvoice(event)}>
                  {refreshingEventId === event.id ? "CHECKING SQUARE…" : "CHECK SQUARE PAYMENT / REFUND STATUS"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
