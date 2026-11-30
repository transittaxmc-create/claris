"use client"

import { useState } from "react"
import type { CRMReservation, Vehicle } from "./types"
import { buildTripReceiptSnapshot, type TripReceiptSnapshot } from "./trip-receipt"
import { money } from "./helpers"

export function TripReceiptPrint({
  reservation,
  vehicle,
  passengerName,
}: {
  reservation: CRMReservation
  vehicle: Vehicle
  passengerName: string
}) {
  const [snapshot, setSnapshot] = useState<TripReceiptSnapshot | null>(null)
  if (reservation.status !== "Completed") return null

  const createPreview = () => setSnapshot(buildTripReceiptSnapshot(reservation, vehicle, passengerName))
  const close = () => setSnapshot(null)

  return (
    <>
      <button type="button" className="btn primary" style={{ marginTop: 8, width: "100%" }} onClick={createPreview}>
        ▤ {snapshot ? "OPEN TRIP RECEIPT" : "VIEW / PRINT TRIP RECEIPT"}
      </button>
      {snapshot && (
        <div className="sheetwrap trip-receipt-overlay" role="dialog" aria-modal="true" aria-label="Trip receipt preview">
          <div className="sheet trip-receipt-sheet" style={{ maxWidth: 520, width: "100%", maxHeight: "92vh", overflowY: "auto" }}>
            <div className="trip-receipt-toolbar">
              <b>Trip receipt preview</b>
              <button type="button" className="x" onClick={close} aria-label="Close">✕</button>
            </div>
            <div className="trip-receipt-preview-note" role="note">
              PREVIEW ONLY — NOT SAVED TO RECEIPT HISTORY. This does not record a payment or confirm that a printer produced paper.
            </div>
            <article className="trip-receipt-paper" aria-label="Printable trip receipt">
              <header className="tr-center">
                <div className="tr-brand">{snapshot.companyName}</div>
                <div className="tr-subtitle">PRIVATE TRANSPORTATION</div>
                <div className="tr-rule" />
                <div className="tr-heading">TRIP RECEIPT</div>
                <div className="tr-id">{snapshot.receiptId}</div>
                {snapshot.testOnly && <div className="tr-test">TEST RECORD — NOT A PAYMENT RECEIPT</div>}
                <div className={snapshot.paid ? "tr-status tr-paid" : "tr-status tr-unpaid"}>
                  {snapshot.paid ? "PAID" : "UNPAID — BALANCE DUE"}
                </div>
              </header>
              <section className="tr-section">
                <div className="tr-row"><span>Passenger</span><b>{snapshot.passengerName}</b></div>
                {snapshot.passengerPhone && <div className="tr-row"><span>Contact</span><b>{snapshot.passengerPhone}</b></div>}
                <div className="tr-row"><span>Trip date</span><b>{snapshot.serviceDate || "—"}</b></div>
                <div className="tr-row"><span>Pickup time</span><b>{snapshot.pickupTime || "—"}</b></div>
                <div className="tr-row"><span>Passengers</span><b>{snapshot.passengerCount}</b></div>
                {snapshot.luggageCount !== null && <div className="tr-row"><span>Luggage</span><b>{snapshot.luggageCount}</b></div>}
              </section>
              <section className="tr-section">
                <div className="tr-label">TRIP DETAILS</div>
                <div className="tr-address"><b>PICKUP</b><span>{snapshot.pickup || "—"}</span></div>
                {snapshot.stop && <div className="tr-address"><b>STOP</b><span>{snapshot.stop}</span></div>}
                <div className="tr-address"><b>DESTINATION</b><span>{snapshot.dropoff || "—"}</span></div>
                {snapshot.airport && <div className="tr-row"><span>Airport</span><b>{snapshot.airport}</b></div>}
                {snapshot.flight && <div className="tr-row"><span>Flight</span><b>{snapshot.flight}</b></div>}
                {snapshot.terminal && <div className="tr-row"><span>Terminal</span><b>{snapshot.terminal}</b></div>}
                {snapshot.gate && <div className="tr-row"><span>Gate</span><b>{snapshot.gate}</b></div>}
              </section>
              <section className="tr-section">
                <div className="tr-label">FARE SUMMARY · USD</div>
                <div className="tr-row"><span>Transportation fare</span><b>{money(snapshot.fare)}</b></div>
                {snapshot.tolls > 0 && <div className="tr-row"><span>{snapshot.fareAllIn ? "Tolls (recorded, included)" : "Tolls"}</span><b>{money(snapshot.tolls)}</b></div>}
                {snapshot.waiting > 0 && <div className="tr-row"><span>Waiting</span><b>{money(snapshot.waiting)}</b></div>}
                <div className="tr-total"><span>TOTAL</span><b>{money(snapshot.total)}</b></div>
                <div className="tr-row"><span>Payment method</span><b>{snapshot.paymentMethod || "Not recorded"}</b></div>
                {snapshot.paid && snapshot.paidAt && <div className="tr-row"><span>Paid on</span><b>{snapshot.paidAt}</b></div>}
                {snapshot.paid && snapshot.paymentReference && <div className="tr-row"><span>Payment reference</span><b>{snapshot.paymentReference}</b></div>}
                {snapshot.paid && snapshot.paymentMethod === "Efectivo" && snapshot.cashTendered > 0 && (
                  <div className="tr-row"><span>Cash / change</span><b>{money(snapshot.cashTendered)} / {money(snapshot.cashChange)}</b></div>
                )}
                {!snapshot.paid && <div className="tr-balance"><span>BALANCE DUE</span><b>{money(snapshot.total)}</b></div>}
              </section>
              <section className="tr-section">
                {snapshot.driverName && <div className="tr-row"><span>Driver</span><b>{snapshot.driverName}</b></div>}
                {snapshot.vehicleDescription && <div className="tr-row"><span>Vehicle</span><b>{snapshot.vehicleDescription}</b></div>}
                {snapshot.vehiclePlate && <div className="tr-row"><span>Vehicle plate</span><b>{snapshot.vehiclePlate}</b></div>}
              </section>
              <footer className="tr-center tr-footer">
                <div>Thank you for riding with {snapshot.companyName}.</div>
                <div>Keep this receipt for your records.</div>
                <div className="tr-small">Issued {new Date(snapshot.issuedAt).toLocaleString("en-US")}</div>
                <div className="tr-small">Trip ID: {snapshot.reservationId}</div>
              </footer>
            </article>
            <div className="trip-receipt-actions">
              <button type="button" className="btn" onClick={close}>CLOSE</button>
              <button type="button" className="btn primary" onClick={() => window.print()}>PRINT RECEIPT</button>
            </div>
          </div>
          <style jsx global>{`
            .trip-receipt-paper { box-sizing:border-box; width:100%; max-width:360px; margin:12px auto; padding:18px 16px; background:#fff; color:#111827; font:12px/1.45 Arial,sans-serif; border-radius:3px; }
            .tr-center { text-align:center; }
            .tr-brand { font-size:20px; line-height:1.2; font-weight:800; letter-spacing:.2px; }
            .tr-subtitle,.tr-id,.tr-small { font-size:10px; color:#4b5563; }
            .tr-rule { border-top:2px solid #111827; margin:10px 0; }
            .tr-heading { font-size:17px; font-weight:800; letter-spacing:1px; }
            .tr-test { margin-top:7px; padding:5px; border:1px solid #b45309; color:#92400e; font-weight:800; font-size:10px; }
            .tr-status { margin:8px auto 0; padding:5px; max-width:230px; text-align:center; font-weight:800; border:1px solid; }
            .tr-paid { color:#166534; border-color:#166534; }
            .tr-unpaid { color:#991b1b; border-color:#991b1b; }
            .tr-section { border-top:1px dashed #6b7280; padding:9px 0; }
            .tr-label { font-size:10px; font-weight:800; letter-spacing:.8px; margin-bottom:5px; }
            .tr-row { display:flex; justify-content:space-between; gap:12px; padding:2px 0; }
            .tr-row span { color:#4b5563; }
            .tr-row b { text-align:right; overflow-wrap:anywhere; }
            .tr-address { display:grid; gap:2px; padding:4px 0; }
            .tr-address b { font-size:9px; letter-spacing:.6px; color:#4b5563; }
            .tr-address span { font-weight:600; overflow-wrap:anywhere; }
            .tr-total,.tr-balance { display:flex; justify-content:space-between; border-top:1px solid #111827; margin-top:6px; padding-top:7px; font-size:15px; font-weight:800; }
            .tr-balance { color:#991b1b; font-size:13px; }
            .tr-footer { border-top:1px dashed #6b7280; padding-top:10px; }
            .trip-receipt-toolbar,.trip-receipt-actions { display:flex; align-items:center; justify-content:space-between; gap:8px; }
            .trip-receipt-preview-note { margin:8px auto; max-width:360px; padding:7px 9px; border:1px solid #b45309; border-radius:5px; color:#92400e; background:#fffbeb; font-size:10px; font-weight:700; line-height:1.35; }
            @page { size:80mm auto; margin:4mm; }
            @media print {
              body * { visibility:hidden !important; }
              .trip-receipt-overlay { position:static !important; display:block !important; padding:0 !important; background:#fff !important; }
              .trip-receipt-sheet { display:block !important; position:static !important; max-width:none !important; width:100% !important; max-height:none !important; overflow:visible !important; padding:0 !important; background:#fff !important; box-shadow:none !important; border:0 !important; }
              .trip-receipt-paper,.trip-receipt-paper * { visibility:visible !important; }
              .trip-receipt-paper { position:absolute !important; left:0 !important; top:0 !important; width:72mm !important; max-width:72mm !important; margin:0 !important; padding:0 !important; border-radius:0 !important; }
              .trip-receipt-toolbar,.trip-receipt-actions,.trip-receipt-preview-note { display:none !important; }
            }
          `}</style>
        </div>
      )}
    </>
  )
}
