"use client"

import { useState } from "react"
import type { CrmCtx } from "./ctx"
import type { CRMReservation } from "./types"

type PaymentEvent = {
  id: string
  event_type?: string
  payment_method?: string
  verification_status?: string
  old_snapshot?: { payment_method?: string }
  new_snapshot?: { payment_method?: string }
  reason?: string
  created_at?: string
}

const METHODS = ["Cash", "Zelle", "Venmo", "Cash App"]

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
          idempotencyKey: crypto.randomUUID(),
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
      {expanded && (
        <div style={{ marginTop: 10, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
          <div className="notebox">
            This changes the CRM's recorded payment method only. It does not refund, reverse or move money, change PAID status, payment time, amount, provider reference or an issued receipt.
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
              <b>{String(event.event_type || "").replaceAll("_", " ").toUpperCase()}</b>
              <div>{event.old_snapshot?.payment_method || "—"} → {event.new_snapshot?.payment_method || event.payment_method || "—"}</div>
              <div>{String(event.verification_status || "").replaceAll("_", " ")} · {event.created_at ? new Date(event.created_at).toLocaleString() : "—"}</div>
              {event.reason && <div style={{ color: "var(--muted)" }}>{event.reason}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
