"use client"

import type { CRMReservation, Client, Vehicle } from "./types"
import { payLabel } from "./types"
import { waitFeeOf } from "./sheets"

type Props = {
  reservation: CRMReservation
  client?: Client
  vehicle: Vehicle
  total: number
}

/**
 * First controlled receipt-print surface.
 * This is a live preview/browser print handoff only: it does not persist a
 * receipt snapshot, create a payment, contact a provider, or claim printer
 * acknowledgement. Durable snapshots and append-only delivery history are
 * gated on the separately reviewed database migration.
 */
export function IndependentTripReceiptPrint({ reservation: r, client, vehicle, total }: Props) {
  if (r.status !== "Completed") return null

  const receiptRef = `TRIP-${r.id.slice(0, 8).toUpperCase()}`
  const paid = r.paid === true && r.paymentMethod !== "TEST_ONLY"
  const waiting = r.fareAllIn ? 0 : waitFeeOf(r)
  const currency = (n: number) => new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD",
  }).format(Number.isFinite(n) ? n : 0)
  const dateLabel = r.serviceDate
    ? new Date(`${r.serviceDate}T12:00:00`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : "—"
  const vehicleLabel = [vehicle.year, vehicle.make, vehicle.model, vehicle.color].filter(Boolean).join(" ")

  function printReceipt() {
    // Browser/system print dialog only. The app has no printer acknowledgement.
    window.print()
  }

  return (
    <section className="card" style={{ padding: 12, marginBottom: 8 }}>
      <style>{`
        @media print {
          @page { size: 80mm auto; margin: 4mm; }
          body * { visibility: hidden !important; }
          #copiloto-independent-trip-receipt,
          #copiloto-independent-trip-receipt * { visibility: visible !important; }
          #copiloto-independent-trip-receipt {
            display: block !important; position: absolute !important; inset: 0 auto auto 0 !important;
            width: 72mm !important; max-width: 72mm !important; margin: 0 !important;
            padding: 0 !important; border: 0 !important; color: #111 !important;
            background: #fff !important; font: 11px/1.35 Arial, sans-serif !important;
          }
          #copiloto-independent-trip-receipt .receipt-actions,
          #copiloto-independent-trip-receipt .receipt-preview-note { display: none !important; }
          #copiloto-independent-trip-receipt .receipt-rule { border-color: #777 !important; }
        }
      `}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
        <div>
          <div className="lab" style={{ margin: 0 }}>TRIP RECEIPT</div>
          <div style={{ color: "var(--muted)", fontSize: 11 }}>Independent of Square payment receipts</div>
        </div>
        <button type="button" className="btn primary" style={{ width: "auto", padding: "8px 12px" }} onClick={printReceipt}>
          PRINT RECEIPT
        </button>
      </div>
      <div className="receipt-preview-note" style={{ marginTop: 8, padding: 8, borderRadius: 8, background: "var(--panel)", fontSize: 11, color: "var(--muted)" }}>
        Preview / local print test only. Printing opens the device's print dialog; Copiloto cannot confirm that paper came out. This preview is not yet saved to receipt history.
      </div>

      <div id="copiloto-independent-trip-receipt" style={{ display: "none", boxSizing: "border-box", color: "#111", background: "#fff", fontFamily: "Arial, sans-serif", fontSize: 11, lineHeight: 1.4 }}>
        <header style={{ textAlign: "center", paddingBottom: 8 }}>
          <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: ".5px" }}>ISLAND CITY TRANSIT</div>
          <div style={{ fontSize: 10 }}>TRANSPORTATION SERVICE</div>
          <div style={{ fontSize: 14, fontWeight: 800, marginTop: 8 }}>TRIP RECEIPT</div>
          <div style={{ fontSize: 9 }}>Receipt reference: {receiptRef}</div>
          <div style={{ fontSize: 9 }}>Issued: {new Date().toLocaleString("en-US")}</div>
        </header>

        <div className="receipt-rule" style={{ borderTop: "1px dashed #777", margin: "6px 0" }} />
        <div style={{ fontWeight: 700, marginBottom: 3 }}>PASSENGER</div>
        <div>{r.passengerName || client?.name || "—"}</div>
        {r.passengerPhone && <div>{r.passengerPhone}</div>}
        <div className="receipt-rule" style={{ borderTop: "1px dashed #777", margin: "6px 0" }} />

        <div style={{ fontWeight: 700, marginBottom: 3 }}>TRIP DETAILS</div>
        <div>Date: {dateLabel}</div>
        <div>Pickup time: {r.pickupTime || "—"}</div>
        <div>Passengers: {r.passengers}</div>
        <div style={{ marginTop: 4 }}>Pickup: {r.pickupAddress || "—"}</div>
        {r.stopAddress && <div style={{ marginTop: 3 }}>Stop: {r.stopAddress}</div>}
        <div style={{ marginTop: 3 }}>Drop-off: {r.dropoffAddress || "—"}</div>
        {r.pickupKind === "airport" && (r.airport || r.airline || r.flightNumber) && (
          <div style={{ marginTop: 3 }}>
            Flight: {[r.airport, r.airline, r.flightNumber, r.terminal ? `Terminal ${r.terminal}` : "", r.gate ? `Gate ${r.gate}` : ""].filter(Boolean).join(" · ")}
          </div>
        )}
        {vehicleLabel && <div style={{ marginTop: 4 }}>Vehicle: {vehicleLabel}</div>}
        {vehicle.driver && <div>Driver: {vehicle.driver}</div>}

        <div className="receipt-rule" style={{ borderTop: "1px dashed #777", margin: "6px 0" }} />
        <div style={{ fontWeight: 700, marginBottom: 3 }}>FARE SUMMARY</div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>Trip fare</span><span>{currency(Number(r.fare) || 0)}</span></div>
        {(Number(r.tolls) || 0) > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{r.fareAllIn ? "Tolls (recorded, included)" : "Tolls"}</span><span>{currency(Number(r.tolls) || 0)}</span></div>
        )}
        {waiting > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>Additional waiting</span><span>{currency(waiting)}</span></div>
        )}
        <div className="receipt-rule" style={{ borderTop: "1px solid #333", margin: "6px 0" }} />
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 15, fontWeight: 800 }}><span>TOTAL</span><span>{currency(total)}</span></div>
        <div style={{ marginTop: 6, fontWeight: 800, fontSize: 13 }}>{paid ? "PAID" : "UNPAID — BALANCE DUE"}</div>
        <div>Payment method: {r.paymentMethod && r.paymentMethod !== "TEST_ONLY" ? payLabel(r.paymentMethod) : "Not recorded"}</div>
        {paid && r.paidAt && <div>Payment date: {r.paidAt}</div>}
        {paid && r.payRef && <div>Payment reference: {r.payRef}</div>}
        {paid && r.paymentMethod === "Efectivo" && (Number(r.cashTendered) || 0) > 0 && (
          <>
            <div>Cash received: {currency(Number(r.cashTendered) || 0)}</div>
            <div>Change: {currency(Number(r.cashChange) || 0)}</div>
          </>
        )}
        <div className="receipt-rule" style={{ borderTop: "1px dashed #777", margin: "8px 0" }} />
        <footer style={{ textAlign: "center", fontSize: 9 }}>
          Thank you for choosing Island City Transit.
          <div style={{ marginTop: 5 }}>Trip reference: {r.id}</div>
          <div style={{ marginTop: 5, fontWeight: 700 }}>CUSTOMER COPY</div>
        </footer>
      </div>
    </section>
  )
}
