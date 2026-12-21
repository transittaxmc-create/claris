"use client"

import { useState } from "react"
import { L } from "@/lib/app-lang"
import type { CRMReservation, Vehicle } from "./types"
import type { ReceiptBusinessArea } from "@/lib/crm/trip-receipt-snapshot"
import { money } from "./helpers"
import { ReceiptBarcode } from "./receipt-barcode"
import type { CrmCtx } from "./ctx"

type SavedReceipt = {
  id: string
  reservation_id: string
  receipt_version: number
  receipt_number: string
  snapshot_sha256: string
  issued_at: string
  snapshot: {
    receiptId: string
    receiptVersion: number
    reservationId: string
    issuedAt: string
    companyName: string
    businessArea: ReceiptBusinessArea
    driverName: string
    vehicleDescription: string
    vehiclePlate: string
    passengerName: string
    passengerPhone: string
    passengerCount: number
    luggageCount: number | null
    serviceDate: string
    pickupTime: string
    terminal: string
    gate: string
    fareAllIn: boolean
    pickup: string
    stop: string
    dropoff: string
    airport: string
    flight: string
    fare: number
    tip: number
    tolls: number
    tollsIncludedInPrice?: boolean
    waiting: number
    total: number
    paid: boolean
    paymentMethod: string
    paidAt: string
    paymentReference: string
    cashTendered: number
    cashChange: number
    testOnly: boolean
    currency: "USD"
  }
}

const BUSINESS = {
  transport: {
    name: "Island City Transit",
    subtitle: "PRIVATE TRANSPORTATION",
    mark: "ICT",
    footer: ["Thank you for your business. We appreciate you for riding with us.", "Keep this receipt for your records."],
  },
  taxes: {
    name: "Brakha Group Tax Services",
    subtitle: "TAX PREPARATION SERVICES",
    mark: "BG",
    footer: ["Thank you for choosing Brakha Group Tax Services.", "Keep this receipt for your records."],
  },
} as const

export function TripReceiptPrint({
  reservation,
  vehicle: _vehicle,
  passengerName: _passengerName,
  businessArea = "transport",
  recipientEmail = "",
  ctx,
}: {
  reservation: CRMReservation
  vehicle: Vehicle
  passengerName: string
  businessArea?: ReceiptBusinessArea
  recipientEmail?: string
  ctx: CrmCtx
}) {
  const [receipt, setReceipt] = useState<SavedReceipt | null>(null)
  const [history, setHistory] = useState<SavedReceipt[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [textResendMessageId, setTextResendMessageId] = useState("")
  const snapshot = receipt?.snapshot || null
  const identity = BUSINESS[businessArea]

  async function refreshHistory() {
    const response = await fetch("/api/crm/receipts?reservationId=" + encodeURIComponent(reservation.id), { cache: "no-store" })
    const result = await response.json().catch(() => ({})) as { ok?: boolean; receipts?: SavedReceipt[]; error?: string }
    if (!response.ok || !result.ok) throw new Error(result.error || "Receipt history could not be loaded.")
    setHistory(result.receipts || [])
  }

  async function createOrOpenReceipt() {
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/crm/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: reservation.id, businessArea }),
      })
      const result = await response.json().catch(() => ({})) as { ok?: boolean; receipt?: SavedReceipt; error?: string }
      if (!response.ok || !result.ok || !result.receipt) throw new Error(result.error || "Receipt could not be saved.")
      setReceipt(result.receipt)
      await refreshHistory()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Receipt could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  async function openSavedReceipt(item: SavedReceipt) {
    setReceipt(item)
    setError("")
  }

  async function printReceipt() {
    if (!receipt) return
    // Open the print window synchronously from the user click so popup
    // blockers do not prevent the isolated receipt document.
    const printWindow = window.open("", "_blank", "popup,width=420,height=800")
    if (!printWindow) {
      setError("The print window was blocked. Allow pop-ups for this app and try again.")
      return
    }
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/crm/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "print_requested", receiptId: receipt.id }),
      })
      const result = await response.json().catch(() => ({})) as { ok?: boolean; error?: string; physicalPrintConfirmed?: boolean }
      if (!response.ok || !result.ok) throw new Error(result.error || "Print request could not be recorded.")

      const receiptElement = document.querySelector(".trip-receipt-print-document")
      if (!(receiptElement instanceof HTMLElement)) throw new Error("The saved receipt document is not available.")
      const printStyles = `
        @page { size: 80mm; margin: 0; }
        * { box-sizing: border-box; }
        html, body { width: 80mm; margin: 0; padding: 0; background: #fff; color: #000; }
        body { font: 11px/1.4 Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .trip-receipt-print-document { display: block; width: 72mm; margin: 0 auto; padding: 4mm 0; background: #fff; color: #000; font: 11px/1.4 Arial, sans-serif; }
        .tr-center { text-align: center; }
        .tr-logo-text { font-size: 15px; font-weight: 900; letter-spacing: 2px; }
        .tr-brand { font-size: 16px; line-height: 1.2; font-weight: 800; }
        .tr-subtitle, .tr-id, .tr-small { font-size: 9px; color: #000; }
        .tr-rule { border-top: 1px solid #000; margin: 8px 0; }
        .tr-heading { font-size: 15px; font-weight: 900; letter-spacing: 1px; }
        .tr-test, .tr-status { margin-top: 6px; font-weight: 800; font-size: 9px; }
        .tr-section { border-top: 1px dashed #000; padding: 7px 0; }
        .tr-label { font-size: 9px; font-weight: 900; letter-spacing: .6px; margin-bottom: 4px; }
        .tr-row { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
        .tr-row span { color: #000; }
        .tr-row b { text-align: right; overflow-wrap: anywhere; }
        .tr-address { display: grid; gap: 2px; padding: 3px 0; }
        .tr-address b { font-size: 8px; letter-spacing: .5px; }
        .tr-address span { font-weight: 600; overflow-wrap: anywhere; }
        .tr-total, .tr-balance { display: flex; justify-content: space-between; border-top: 1px solid #000; margin-top: 5px; padding-top: 6px; font-size: 14px; font-weight: 900; }
        .tr-footer { border-top: 1px dashed #000; padding-top: 8px; }
        .tr-barcode { margin-top: 6px; }
        @media screen { body { padding: 8px; } }
      `
      printWindow.document.open()
      printWindow.document.title = "Trip Receipt " + receipt.receipt_number
      printWindow.document.head.innerHTML = '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trip Receipt</title><style>' + printStyles + '</style>'
      printWindow.document.body.innerHTML = receiptElement.outerHTML
      printWindow.onload = () => {
        printWindow.focus()
        printWindow.print()
      }
      // A print request is recorded, but no browser API confirms physical output.
      printWindow.document.close()
    } catch (cause) {
      printWindow.close()
      setError(cause instanceof Error ? cause.message : "Print request could not be recorded.")
    } finally {
      setBusy(false)
    }
  }

  function resendSavedReceiptByText() {
    if (!snapshot) return
    setError("")
    if (!ctx.signedIn) {
      setError("Sign in to the CRM before queuing a receipt text.")
      return
    }
    if (snapshot.testOnly) {
      setError("Test-only receipts cannot be sent to a customer.")
      return
    }
    const destination = (snapshot.passengerPhone || "").trim()
    const phoneDigits = destination.replace(/\D/g, "")
    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      setError("This saved receipt has no valid passenger phone number.")
      return
    }
    const text = [
      snapshot.companyName + " — TRIP RECEIPT",
      "Receipt: " + snapshot.receiptId + " · Version " + snapshot.receiptVersion,
      "Passenger: " + (snapshot.passengerName || "—"),
      "Date: " + (snapshot.serviceDate || "—") + (snapshot.pickupTime ? " · " + snapshot.pickupTime : ""),
      "From: " + (snapshot.pickup || "—"),
      ...(snapshot.stop ? ["Stop: " + snapshot.stop] : []),
      "To: " + (snapshot.dropoff || "—"),
      "Fare: " + money(snapshot.fare),
      ...(snapshot.tolls > 0 ? ["Tolls: " + money(snapshot.tolls)] : snapshot.tollsIncludedInPrice ? ["Tolls included: Included"] : []),
      ...(snapshot.waiting > 0 ? ["Waiting: " + money(snapshot.waiting)] : []),
      ...(snapshot.tip > 0 ? ["Tip: " + money(snapshot.tip)] : []),
      "TOTAL: " + money(snapshot.total),
      "Payment: " + (snapshot.paid ? "PAID" : "BALANCE DUE") + " · " + (snapshot.paymentMethod || "Not recorded"),
      ...identity.footer,
    ].join("\n")
    if (text.length > 1600) {
      setError("This saved receipt is too long for one text message. It was not queued.")
      return
    }
    const queued = ctx.queueOutgoing({
      clientId: reservation.clientId || "",
      reservationId: reservation.id,
      channel: "SMS",
      lane: "sms_transport",
      fn: "transport",
      fromName: snapshot.companyName,
      fromPhone: destination,
      body: text,
      draftReply: "",
    })
    setTextResendMessageId(queued.id)
  }

  function emailReceipt() {
    if (!snapshot || !recipientEmail.trim()) return
    const subject = encodeURIComponent(identity.name + " — Receipt " + snapshot.receiptId)
    const body = encodeURIComponent([
      identity.name,
      identity.subtitle,
      "RECEIPT " + snapshot.receiptId,
      "Name: " + snapshot.passengerName,
      "Date: " + snapshot.serviceDate,
      "From: " + snapshot.pickup,
      "To: " + snapshot.dropoff,
      "Fare: " + money(snapshot.fare),
      ...(snapshot.tolls > 0 ? ["Tolls: " + money(snapshot.tolls)] : snapshot.tollsIncludedInPrice ? ["Tolls included: Included"] : []),
      ...(snapshot.waiting > 0 ? ["Waiting: " + money(snapshot.waiting)] : []),
      ...(snapshot.tip > 0 ? ["Tip: " + money(snapshot.tip)] : []),
      "Total: " + money(snapshot.total),
      "Payment: " + (snapshot.paid ? "PAID" : "UNPAID"),
      ...identity.footer,
    ].join("\n"))
    window.location.href = "mailto:" + encodeURIComponent(recipientEmail.trim()) + "?subject=" + subject + "&body=" + body
  }

  const paymentLabel = snapshot?.paymentMethod === "Efectivo" ? L("Cash", "Efectivo") : snapshot?.paymentMethod || "Not recorded"
  const textResendMessage = textResendMessageId ? ctx.messages.find((item) => item.id === textResendMessageId) : undefined
  const textResendStatus = !textResendMessage
    ? ""
    : textResendMessage.sendState === "failed"
      ? "SEND FAILED — OPEN MESSAGES TO RETRY"
      : textResendMessage.sendState === "sending"
        ? "SENDING FROM YOUR PHONE…"
        : textResendMessage.status === "sent"
          ? textResendMessage.deliveredAt ? "DELIVERED — CARRIER REPORT" : "SENT FROM YOUR PHONE — DELIVERY NOT CONFIRMED"
          : textResendMessage.status === "approved" && textResendMessage.sendState === "queued"
            ? "IN OUTBOX — NOT SENT YET"
            : !textResendMessage.sendState
              ? "SUBMITTING TO OUTBOX…"
              : "QUEUED — CHECK MESSAGES"

  return (
    <>
      <button type="button" className="btn primary" style={{ marginTop: 8, width: "100%" }} onClick={createOrOpenReceipt} disabled={busy}>
        ▤ {busy ? "SAVING RECEIPT…" : "CREATE / VIEW RECEIPT"}
      </button>
      {history.length > 0 && (
        <section className="trip-receipt-history" aria-label="Saved receipt history">
          <div className="trip-receipt-history-title">SAVED RECEIPTS · {history.length}</div>
          {history.map((item) => (
            <button key={item.id} type="button" className="trip-receipt-history-row" onClick={() => openSavedReceipt(item)}>
              <span><b>{item.receipt_number}</b><small>{new Date(item.issued_at).toLocaleString("en-US")}</small></span>
              <span>{money(item.snapshot.total)} · v{item.receipt_version}</span>
            </button>
          ))}
        </section>
      )}
      {snapshot && (
        <div className="sheetwrap trip-receipt-overlay" role="dialog" aria-modal="true" aria-label="Receipt management">
          <div className="sheet trip-receipt-management">
            <div className="trip-receipt-toolbar">
              <div>
                <div className="trip-receipt-screen-eyebrow">SAVED RECEIPT · IMMUTABLE SNAPSHOT</div>
                <b>{snapshot.companyName}</b>
              </div>
              <button type="button" className="x" onClick={() => setReceipt(null)} aria-label="Close">✕</button>
            </div>
            <div className="trip-receipt-screen-summary">
              <div className="trip-receipt-screen-brand">
                <span className="trip-receipt-screen-mark">{identity.mark}</span>
                <span><b>{snapshot.companyName}</b><small>{identity.subtitle}</small></span>
              </div>
              <div className="trip-receipt-screen-id">{snapshot.receiptId} · VERSION {snapshot.receiptVersion}</div>
              <div className="trip-receipt-screen-total">{money(snapshot.total)}</div>
              <div className="trip-receipt-screen-state">{snapshot.testOnly ? "TEST RECORD — NOT A PAYMENT RECEIPT" : snapshot.paid ? "PAID" : "UNPAID — BALANCE DUE"}</div>
            </div>
            <div className="trip-receipt-screen-actions">
              <button type="button" className="btn primary" onClick={printReceipt} disabled={busy}>PRINT SAVED RECEIPT</button>
              <button type="button" className="btn" onClick={emailReceipt} disabled={!recipientEmail.trim()}>OPEN EMAIL DRAFT</button>
              {businessArea === "transport" && (
                <button type="button" className="btn" onClick={resendSavedReceiptByText} disabled={busy || !snapshot.passengerPhone.trim()}>
                  RESEND SAVED RECEIPT BY TEXT
                </button>
              )}
              <button type="button" className="btn" onClick={() => setReceipt(null)}>DONE</button>
            </div>
            {error && <div role="alert" className="trip-receipt-error">{error}</div>}
            {textResendStatus && (
              <div className={"trip-receipt-text-status" + (textResendMessage?.sendState === "failed" ? " failed" : "")} role="status" aria-live="polite">
                {textResendStatus}
                {textResendMessage?.sendError && <small>{textResendMessage.sendError}</small>}
              </div>
            )}
            <div className="trip-receipt-screen-note">
              Reprint uses this saved snapshot; it does not recalculate from the current trip. Print history records the dialog request only. Physical printing is not confirmed. Email opens a draft and is not sent.
            </div>
            <article className="trip-receipt-print-document" aria-label="Black and white thermal receipt">
              <header className="tr-center">
                <div className="tr-logo-text">{identity.mark}</div>
                <div className="tr-brand">{snapshot.companyName}</div>
                <div className="tr-subtitle">{identity.subtitle}</div>
                <div className="tr-rule" />
                <div className="tr-heading">RECEIPT</div>
                <div className="tr-id">{snapshot.receiptId} · VERSION {snapshot.receiptVersion}</div>
                {snapshot.testOnly && <div className="tr-test">TEST RECORD — NOT A PAYMENT RECEIPT</div>}
                <div className="tr-status">{snapshot.paid ? "PAID" : "UNPAID — BALANCE DUE"}</div>
              </header>
              <section className="tr-section">
                <div className="tr-row"><span>Name</span><b>{snapshot.passengerName}</b></div>
                {snapshot.passengerPhone && <div className="tr-row"><span>Contact</span><b>{snapshot.passengerPhone}</b></div>}
                <div className="tr-row"><span>Date</span><b>{snapshot.serviceDate || "—"}</b></div>
                <div className="tr-row"><span>Time</span><b>{snapshot.pickupTime || "—"}</b></div>
                <div className="tr-row"><span>Passengers</span><b>{snapshot.passengerCount}</b></div>
                {snapshot.luggageCount !== null && <div className="tr-row"><span>Luggage</span><b>{snapshot.luggageCount}</b></div>}
              </section>
              <section className="tr-section">
                <div className="tr-label">TRIP DETAILS</div>
                <div className="tr-address"><b>FROM</b><span>{snapshot.pickup || "—"}</span></div>
                {snapshot.stop && <div className="tr-address"><b>STOP</b><span>{snapshot.stop}</span></div>}
                <div className="tr-address"><b>TO</b><span>{snapshot.dropoff || "—"}</span></div>
                {snapshot.airport && <div className="tr-row"><span>Airport</span><b>{snapshot.airport}</b></div>}
                {snapshot.flight && <div className="tr-row"><span>Flight</span><b>{snapshot.flight}</b></div>}
              </section>
              <section className="tr-section">
                <div className="tr-label">CHARGES · USD</div>
                <div className="tr-row"><span>Transportation fare</span><b>{money(snapshot.fare)}</b></div>
                {snapshot.tolls > 0 ? <div className="tr-row"><span>Tolls</span><b>{money(snapshot.tolls)}</b></div> : snapshot.tollsIncludedInPrice ? <div className="tr-row"><span>Tolls included</span><b>Included</b></div> : null}
                {snapshot.waiting > 0 && <div className="tr-row"><span>Waiting</span><b>{money(snapshot.waiting)}</b></div>}
                {snapshot.tip > 0 && <div className="tr-row"><span>Tip</span><b>{money(snapshot.tip)}</b></div>}
                <div className="tr-total"><span>TOTAL</span><b>{money(snapshot.total)}</b></div>
                <div className="tr-row"><span>Payment</span><b>{paymentLabel}</b></div>
                {snapshot.paid && snapshot.paidAt && <div className="tr-row"><span>Paid on</span><b>{snapshot.paidAt}</b></div>}
                {snapshot.paid && snapshot.paymentReference && <div className="tr-row"><span>Reference</span><b>{snapshot.paymentReference}</b></div>}
                {snapshot.paid && snapshot.paymentMethod === "Efectivo" && snapshot.cashTendered > 0 && <div className="tr-row"><span>{L("Cash / change", "Efectivo / cambio")}</span><b>{money(snapshot.cashTendered)} / {money(snapshot.cashChange)}</b></div>}
                {!snapshot.paid && <div className="tr-balance"><span>BALANCE DUE</span><b>{money(snapshot.total)}</b></div>}
              </section>
              <section className="tr-section">
                {snapshot.driverName && <div className="tr-row"><span>Driver</span><b>{snapshot.driverName}</b></div>}
                {snapshot.vehicleDescription && <div className="tr-row"><span>Vehicle</span><b>{snapshot.vehicleDescription}</b></div>}
                {snapshot.vehiclePlate && <div className="tr-row"><span>Plate</span><b>{snapshot.vehiclePlate}</b></div>}
              </section>
              <footer className="tr-center tr-footer">
                {identity.footer.map((line) => <div key={line}>{line}</div>)}
                <div className="tr-small">Issued {new Date(snapshot.issuedAt).toLocaleString("en-US")}</div>
                <div className="tr-small">Reference: {snapshot.reservationId}</div>
                <div className="tr-small">Snapshot SHA-256: {receipt?.snapshot_sha256}</div>
                {/* Barcode del recibo (diseño de ChatGPT escogido por
                    Miguel, 2026-12-01 ~19:58 EST): Code 39 del número
                    real de ESTE recibo guardado, al pie del documento. */}
                <div className="tr-barcode"><ReceiptBarcode value={snapshot.receiptId} width="48mm" height="11mm" /></div>
              </footer>
            </article>
          </div>
          <style jsx global>{`
            .trip-receipt-management { width:100%; max-width:520px; max-height:94vh; overflow:auto; padding:16px; background:#08182b; color:#f8fafc; border:1px solid #243b55; }
            .trip-receipt-toolbar { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; }
            .trip-receipt-toolbar b { font-size:17px; }
            .trip-receipt-screen-eyebrow { font-size:10px; letter-spacing:1.2px; font-weight:800; color:#91a7c2; margin-bottom:3px; }
            .trip-receipt-screen-summary { border:1px solid #28435f; border-radius:12px; padding:14px; background:#10243b; }
            .trip-receipt-screen-brand { display:flex; align-items:center; gap:10px; }
            .trip-receipt-screen-mark { display:grid; place-items:center; width:42px; height:42px; border-radius:10px; background:#e5edf7; color:#10243b; font-weight:900; }
            .trip-receipt-screen-brand small { display:block; color:#9fb2c8; font-size:10px; letter-spacing:.8px; margin-top:2px; }
            .trip-receipt-screen-id { margin-top:12px; color:#a9bad0; font-size:11px; }
            .trip-receipt-screen-total { margin-top:2px; font-size:32px; font-weight:900; }
            .trip-receipt-screen-state { font-size:10px; font-weight:800; letter-spacing:.8px; color:#b7c7d9; }
            .trip-receipt-screen-actions { display:grid; gap:8px; margin-top:12px; }
            .trip-receipt-screen-actions .btn { width:100%; min-height:44px; }
            .trip-receipt-screen-note { color:#91a7c2; font-size:10px; line-height:1.45; margin:10px 2px 0; }
            .trip-receipt-history { margin-top:8px; padding:10px; border:1px solid var(--line); border-radius:10px; }
            .trip-receipt-history-title { font-size:10px; font-weight:900; letter-spacing:.8px; margin-bottom:6px; }
            .trip-receipt-history-row { display:flex; justify-content:space-between; gap:10px; width:100%; padding:9px 2px; border:0; border-top:1px solid var(--line); background:transparent; color:var(--text); text-align:left; font-size:12px; }
            .trip-receipt-history-row small { display:block; color:var(--muted); margin-top:2px; }
            .trip-receipt-error { margin-top:8px; padding:8px; color:#fecaca; background:#451a1a; border-radius:8px; font-size:12px; }
            .trip-receipt-text-status { margin-top:8px; padding:8px; border:1px solid #36536e; border-radius:8px; color:#dbeafe; font-size:11px; font-weight:800; }
            .trip-receipt-text-status.failed { border-color:#7f1d1d; color:#fecaca; }
            .trip-receipt-text-status small { display:block; margin-top:3px; font-weight:500; }
            .trip-receipt-print-document { box-sizing:border-box; width:72mm; margin:16px auto 0; padding:0; background:#fff; color:#000; font:11px/1.4 Arial,sans-serif; }
            .tr-center { text-align:center; }
            .tr-logo-text { font-size:15px; font-weight:900; letter-spacing:2px; }
            .tr-brand { font-size:16px; line-height:1.2; font-weight:800; }
            .tr-subtitle,.tr-id,.tr-small { font-size:9px; color:#000; }
            .tr-rule { border-top:1px solid #000; margin:8px 0; }
            .tr-heading { font-size:15px; font-weight:900; letter-spacing:1px; }
            .tr-test,.tr-status { margin-top:6px; font-weight:800; font-size:9px; }
            .tr-section { border-top:1px dashed #000; padding:7px 0; }
            .tr-label { font-size:9px; font-weight:900; letter-spacing:.6px; margin-bottom:4px; }
            .tr-row { display:flex; justify-content:space-between; gap:8px; padding:2px 0; }
            .tr-row span { color:#000; }
            .tr-row b { text-align:right; overflow-wrap:anywhere; }
            .tr-address { display:grid; gap:2px; padding:3px 0; }
            .tr-address b { font-size:8px; letter-spacing:.5px; }
            .tr-address span { font-weight:600; overflow-wrap:anywhere; }
            .tr-total,.tr-balance { display:flex; justify-content:space-between; border-top:1px solid #000; margin-top:5px; padding-top:6px; font-size:14px; font-weight:900; }
            .tr-footer { border-top:1px dashed #000; padding-top:8px; }
            .tr-barcode { margin-top:6px; }
            @page { size:80mm; margin:0; }
            @media print {
              body * { visibility:hidden !important; }
              .trip-receipt-print-document,.trip-receipt-print-document * { visibility:visible !important; }
              .trip-receipt-print-document { position:absolute !important; left:0 !important; top:0 !important; width:72mm !important; margin:0 !important; padding:0 !important; background:#fff !important; color:#000 !important; }
              .trip-receipt-overlay,.trip-receipt-management { position:static !important; display:block !important; max-width:none !important; max-height:none !important; overflow:visible !important; padding:0 !important; background:#fff !important; color:#000 !important; border:0 !important; box-shadow:none !important; }
              .trip-receipt-toolbar,.trip-receipt-screen-summary,.trip-receipt-screen-actions,.trip-receipt-screen-note,.trip-receipt-error { display:none !important; }
              .trip-receipt-print-document,.trip-receipt-print-document * { color:#000 !important; background:#fff !important; box-shadow:none !important; text-shadow:none !important; }
            }
          `}</style>
        </div>
      )}
    </>
  )
}
