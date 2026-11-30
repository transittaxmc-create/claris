"use client"

import { useState } from "react"
import type { CRMReservation, Vehicle } from "./types"
import { buildTripReceiptSnapshot, type TripReceiptSnapshot } from "./trip-receipt"
import { money } from "./helpers"

export type ReceiptBusinessArea = "transport" | "taxes"

const BUSINESS = {
  transport: {
    name: "Island City Transit",
    subtitle: "PRIVATE TRANSPORTATION",
    mark: "ICT",
    footer: ["Thank you for riding with Island City Transit.", "Keep this receipt for your records."],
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
  vehicle,
  passengerName,
  businessArea = "transport",
  recipientEmail = "",
}: {
  reservation: CRMReservation
  vehicle: Vehicle
  passengerName: string
  businessArea?: ReceiptBusinessArea
  recipientEmail?: string
}) {
  const [snapshot, setSnapshot] = useState<TripReceiptSnapshot | null>(null)
  const identity = BUSINESS[businessArea]
  const createPreview = () => setSnapshot(buildTripReceiptSnapshot(reservation, vehicle, passengerName, new Date().toISOString(), businessArea))
  const close = () => setSnapshot(null)

  const emailReceipt = () => {
    if (!snapshot) return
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
      ...(snapshot.tolls > 0 ? ["Tolls: " + money(snapshot.tolls)] : []),
      ...(snapshot.waiting > 0 ? ["Waiting: " + money(snapshot.waiting)] : []),
      ...(snapshot.tip > 0 ? ["Tip: " + money(snapshot.tip)] : []),
      "Total: " + money(snapshot.total),
      "Payment: " + (snapshot.paid ? "PAID" : "UNPAID"),
      ...identity.footer,
    ].join("\n"))
    window.location.href = "mailto:" + encodeURIComponent(recipientEmail.trim()) + "?subject=" + subject + "&body=" + body
  }

  const paymentLabel = snapshot?.paymentMethod === "Efectivo" ? "Cash" : snapshot?.paymentMethod || "Not recorded"

  return (
    <>
      <button type="button" className="btn primary" style={{ marginTop: 8, width: "100%" }} onClick={createPreview}>
        ▤ {snapshot ? "OPEN RECEIPT" : "CREATE / VIEW RECEIPT"}
      </button>
      {snapshot && (
        <div className="sheetwrap trip-receipt-overlay" role="dialog" aria-modal="true" aria-label="Receipt management">
          <div className="sheet trip-receipt-management">
            <div className="trip-receipt-toolbar">
              <div>
                <div className="trip-receipt-screen-eyebrow">RECEIPT MANAGEMENT</div>
                <b>{identity.name}</b>
              </div>
              <button type="button" className="x" onClick={close} aria-label="Close">✕</button>
            </div>
            <div className="trip-receipt-screen-summary">
              <div className="trip-receipt-screen-brand">
                <span className="trip-receipt-screen-mark">{identity.mark}</span>
                <span><b>{identity.name}</b><small>{identity.subtitle}</small></span>
              </div>
              <div className="trip-receipt-screen-id">{snapshot.receiptId}</div>
              <div className="trip-receipt-screen-total">{money(snapshot.total)}</div>
              <div className="trip-receipt-screen-state">{snapshot.testOnly ? "TEST RECORD — NOT A PAYMENT RECEIPT" : snapshot.paid ? "PAID" : "UNPAID — BALANCE DUE"}</div>
            </div>
            <div className="trip-receipt-screen-actions">
              <button type="button" className="btn primary" onClick={() => window.print()}>PRINT RECEIPT</button>
              <button type="button" className="btn" onClick={emailReceipt} disabled={!recipientEmail.trim()} title={!recipientEmail.trim() ? "No customer email is on file" : undefined}>EMAIL RECEIPT</button>
              <button type="button" className="btn" onClick={close}>DONE</button>
            </div>
            <div className="trip-receipt-screen-note">
              Print output is a separate black-text thermal document. Email opens a prepared draft; it does not send automatically. Receipt history is not yet persisted.
            </div>
            <article className="trip-receipt-print-document" aria-label="Black and white thermal receipt">
              <header className="tr-center">
                <div className="tr-logo-text">{identity.mark}</div>
                <div className="tr-brand">{identity.name}</div>
                <div className="tr-subtitle">{identity.subtitle}</div>
                <div className="tr-rule" />
                <div className="tr-heading">RECEIPT</div>
                <div className="tr-id">{snapshot.receiptId}</div>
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
                {snapshot.tolls > 0 && <div className="tr-row"><span>{snapshot.fareAllIn ? "Tolls (included)" : "Tolls"}</span><b>{money(snapshot.tolls)}</b></div>}
                {snapshot.waiting > 0 && <div className="tr-row"><span>Waiting</span><b>{money(snapshot.waiting)}</b></div>}
                {snapshot.tip > 0 && <div className="tr-row"><span>Tip</span><b>{money(snapshot.tip)}</b></div>}
                <div className="tr-total"><span>TOTAL</span><b>{money(snapshot.total)}</b></div>
                <div className="tr-row"><span>Payment</span><b>{paymentLabel}</b></div>
                {snapshot.paid && snapshot.paidAt && <div className="tr-row"><span>Paid on</span><b>{snapshot.paidAt}</b></div>}
                {snapshot.paid && snapshot.paymentReference && <div className="tr-row"><span>Reference</span><b>{snapshot.paymentReference}</b></div>}
                {snapshot.paid && snapshot.paymentMethod === "Efectivo" && snapshot.cashTendered > 0 && <div className="tr-row"><span>Cash / change</span><b>{money(snapshot.cashTendered)} / {money(snapshot.cashChange)}</b></div>}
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
            @page { size:80mm auto; margin:4mm; }
            @media print {
              body * { visibility:hidden !important; }
              .trip-receipt-print-document,.trip-receipt-print-document * { visibility:visible !important; }
              .trip-receipt-print-document { position:absolute !important; left:0 !important; top:0 !important; width:72mm !important; margin:0 !important; padding:0 !important; background:#fff !important; color:#000 !important; }
              .trip-receipt-overlay,.trip-receipt-management { position:static !important; display:block !important; max-width:none !important; max-height:none !important; overflow:visible !important; padding:0 !important; background:#fff !important; color:#000 !important; border:0 !important; box-shadow:none !important; }
              .trip-receipt-toolbar,.trip-receipt-screen-summary,.trip-receipt-screen-actions,.trip-receipt-screen-note { display:none !important; }
              .trip-receipt-print-document,.trip-receipt-print-document * { color:#000 !important; background:#fff !important; box-shadow:none !important; text-shadow:none !important; }
            }
          `}</style>
        </div>
      )}
    </>
  )
}
