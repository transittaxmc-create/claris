"use client"

/**
 * RECEIPT — pantalla fiel a la foto objetivo de Miguel (Bruno,
 * 2026-12-01, copia de prueba local; dueño único).
 *
 * Vista de pantalla OSCURA como la foto: check verde, "Trip
 * Completed", fecha, píldora PAID, pasajero, vuelo en una línea,
 * ruta con pin verde → línea punteada → pin rojo, líneas Fare /
 * Tolls / Tip y TOTAL que SÍ incluye la propina ($98, no $83).
 * Botones Print Receipt / Email Receipt, Share arriba y Done azul
 * de ancho completo. TODO en inglés (el "Efectivo" del código
 * anterior queda fuera: el método se muestra con payLabel).
 *
 * La hoja blanca térmica de ChatGPT se CONSERVA, pero solo como
 * salida de impresión (@media print, 80 mm) — en pantalla manda
 * el diseño oscuro de la foto, según el veredicto de Gemini.
 *
 * BARCODE (decisión de Miguel, 2026-12-01 ~19:58 EST — "el recibo
 * con el barcode, de la manera que está"): la hoja térmica muestra
 * su código TR-… bajo "TRIP RECEIPT" y lleva al pie el barcode
 * Code 39 de ese código (components/copiloto/crm/receipt-barcode,
 * lib/crm/barcode). El documento del recibo guardado
 * (trip-receipt-print) lleva el mismo barcode con su receiptId.
 */
import { useState } from "react"
import type { CrmCtx } from "./ctx"
import { buildWhiteReceiptPng, shareOrDownloadReceiptPng } from "./receipt-png"
import { money, parseTimeParts } from "./helpers"
import { tx } from "./i18n"
import { chargeTotal, tipOf, waitFeeOf } from "./sheets"
import { receiptLines } from "@/lib/crm/receipt-lines"
import { ReceiptBarcode } from "./receipt-barcode"
import { payLabel, type CRMReservation } from "./types"

function fmt12(t: string): string {
  const p = parseTimeParts(t || "")
  if (!p) return t || "—"
  const ap = p.h >= 12 ? "PM" : "AM"
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12
  return `${h12}:${String(p.m).padStart(2, "0")} ${ap}`
}
function fmtLongDate(key: string): string {
  const m = String(key || "").match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return key || "—"
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

const I = {
  back: (<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M14.5 4.5 8 12l6.5 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  share: (<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 3v11M8 6l4-3 4 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><path d="M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>),
  checkBig: (<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path d="m4.5 12.5 5 5L19.5 7" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  person: (<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="8.2" r="4.2" fill="#E6EDF7" /><path d="M3.5 20.5c1.2-3.9 4.6-5.7 8.5-5.7s7.3 1.8 8.5 5.7" fill="#E6EDF7" /></svg>),
  plane: (<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M21.5 15.5v-2l-8.5-5V3.2a1.2 1.2 0 0 0-2.4 0v5.3l-8.5 5v2l8.5-2.6v5l-2.3 1.7v1.5l3.5-1 3.5 1v-1.5L13 17.9v-5l8.5 2.6z" fill="#E6EDF7" /></svg>),
  pinGreen: (<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 12.5 7.5 12.5s7.5-7.1 7.5-12.5A7.5 7.5 0 0 0 12 2z" fill="#2FBF4B" /><circle cx="12" cy="9.5" r="3" fill="#0F1D33" /></svg>),
  pinRed: (<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 12.5 7.5 12.5s7.5-7.1 7.5-12.5A7.5 7.5 0 0 0 12 2z" fill="#E5484D" /><circle cx="12" cy="9.5" r="3" fill="#0F1D33" /></svg>),
  dot: (<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="#7FA2FF" /></svg>),
  printer: (<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M7 8V3.5h10V8M7 17.5H4.5v-7A1.5 1.5 0 0 1 6 9h12a1.5 1.5 0 0 1 1.5 1.5v7H17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /><rect x="7" y="14.5" width="10" height="6" fill="none" stroke="currentColor" strokeWidth="1.9" /></svg>),
  mail: (<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.9" /><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>),
}

const PRINT_CSS = `
.rc-print{display:none}
@media print{
  body *{visibility:hidden !important}
  .rc-print,.rc-print *{visibility:visible !important}
  .rc-print{display:block !important;position:absolute;left:0;top:0;width:80mm;padding:4mm 3mm;background:#fff;color:#000;font-family:ui-monospace,Menlo,monospace;font-size:12px;line-height:1.5}
  @page{margin:0}
}
`

const THANKS = "Thank you for your business. We appreciate you for riding with us."

export function TripReceiptScreen({ ctx, id }: { ctx: CrmCtx; id: string }) {
  /* §198: hooks ANTES de cualquier return — con el return temprano
     antes de useState, si la reserva aparecía/desaparecía en una
     sync el conteo de hooks cambiaba y React tumbaba la página. */
  const [textPreview, setTextPreview] = useState(false)
  const [receiptImgUrl, setReceiptImgUrl] = useState("")
  const [receiptImgBusy, setReceiptImgBusy] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [driverDraft, setDriverDraft] = useState<string | null>(null)
  const r = ctx.reservations.find((x) => x.id === id)
  if (!r) return (
    <div className="rcscreen"><div className="tdwrap">
      <button type="button" className="td-back" onClick={() => ctx.patchUi({ receiptSel: null })}>{tx("Back")}</button>
      <div className="notebox" style={{ marginTop: 16 }}>{tx("This trip is not on this phone yet. Go back and reopen it — nothing was sent.")}</div>
    </div></div>
  )
  const name = r.passengerName || ctx.clients.find((c) => c.id === r.clientId)?.name || "—"
  const client = ctx.clients.find((c) => c.id === r.clientId)
  const total = chargeTotal(r)
  /* Propina de la FUENTE ÚNICA (tipOf, sheets.tsx): la fila Tip de
     este recibo pintaba solo el campo legado `tip` y salía $0.00
     cuando la propina vivía en `tipAmount` (el campo que escribe el
     formulario y sube a la nube), mientras el TOTAL — chargeTotal —
     sí la sumaba. Ahora la fila y el total leen la misma fuente,
     igual que el Trip Detail. */
  const tip = tipOf(r)
  const vehicle = ctx.vehicle
  const vehicleName = [vehicle.make, vehicle.model].filter(Boolean).join(" ")
  const flightLabel = (() => {
    const raw = (r.flightNumber || "").replace(/\s+/g, "")
    if (/[A-Za-z]/.test(raw)) return raw.toUpperCase()
    return [r.airline, r.flightNumber].filter(Boolean).join(" ")
  })()
  const hasFlight = !!(r.flightNumber || r.airport)
  const dateLine = `${fmtLongDate(r.serviceDate)} • ${fmt12(r.pickupTime)}`
  const paxLine = [
    `${r.passengers} ${r.passengers === 1 ? tx("Passenger") : tx("Passengers")}`,
    (Number(r.luggage) || 0) > 0 ? `${r.luggage} ${tx("Luggage")}` : "",
  ].filter(Boolean).join(" • ")
  const title = r.status === "Completed" ? tx("Trip Completed") : r.status === "Cancelled" ? tx("Trip Cancelled") : tx("Trip In Progress")
  /* Código del recibo de la hoja térmica (foto de ChatGPT: el
     código TR-… va bajo "TRIP RECEIPT" y su barcode al pie). Es la
     MISMA base que el snapshot guardado usa para su receiptId
     (lib/crm/trip-receipt-snapshot: "TR-" + id sin guiones, 12
     caracteres, mayúsculas) — dato real de ESTA reserva, estable;
     el snapshot le añade su sufijo de versión (-V#) al guardarse. */
  const tripCode = "TR-" + (r.id || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toUpperCase()
  const isCash = r.paymentMethod === "Efectivo" && r.paid && Number(r.cashTendered) > 0
  const paidMethodLabel = /stripe/i.test(r.payVia || "") ? "Stripe" : payLabel(r.paymentMethod)
  /* §204: Driver: Miguel solamente, sin Cabrera, en todos los lugares.
     Otro conductor en este viaje = su nombre. */
  const driverName = (() => {
    const raw = String(r.driverName || "").trim()
    if (!raw || /^miguel(\s+cabrera)?$/i.test(raw)) return "Miguel"
    return raw
  })()
  const proofLine = (r.stageProofs || []).length
    ? "TripProof · " + r.stageProofs.map((s) => `${s.stage === "enroute" ? "On my way" : s.stage === "arrived" ? "Arrived" : s.stage === "onboard" ? "On board" : "Drop-off"} ${fmt12(new Date(s.at).toTimeString().slice(0, 5))}`).join(" · ")
    : ""

  /* §206 franja Pickup/Drop-off reformada con TODA la info que la
     app recolectó del viaje (hora, estampas GPS lugar/hora, vuelo,
     aeropuerto, pasajeros, equipaje, terminal/gate). Resto del
     recibo igual, sin cambiar formato ni configuración. */
  const proofs = Array.isArray(r.stageProofs) ? r.stageProofs : []
  const proofAt = (st: string) => proofs.find((pf) => pf.stage === st)
  const fmtProof = (pf?: { at: string; place: string }) => pf
    ? [new Date(pf.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), pf.place].filter(Boolean).join(" · ")
    : ""
  const tripInfoLine = [
    hasFlight ? `${tx("Flight")} ${flightLabel || r.airport || ""}` : "",
    r.airport && flightLabel ? r.airport : "",
    r.scheduledArrival ? `${tx("Arrived:")} ${r.scheduledArrival}` : "",
    `${r.passengers} ${r.passengers === 1 ? tx("Passenger") : tx("Passengers")}`,
    (Number(r.luggage) || 0) > 0 ? `${r.luggage} ${tx("Luggage")}` : "",
    r.terminal ? `${tx("Terminal")} ${r.terminal}` : "",
    r.gate ? `${tx("Gate")} ${r.gate}` : "",
  ].filter(Boolean).join("  ·  ")
  const pickupDetail = [
    r.pickupTime ? `${tx("Pickup time")} ${fmt12(r.pickupTime)}` : "",
    proofAt("arrived") ? `${tx("Driver arrived")} ${fmtProof(proofAt("arrived"))}` : "",
    proofAt("onboard") ? `${tx("Picked up")} ${fmtProof(proofAt("onboard"))}` : "",
    tripInfoLine,
  ].filter(Boolean).join("  ·  ")
  const dropDetail = [
    proofAt("dropoff") ? `${tx("Dropped off")} ${fmtProof(proofAt("dropoff"))}` : "",
  ].filter(Boolean).join("  ·  ")
  /* §290: round trip en regreso — el recibo pinta ida Y regreso con
     sus direcciones, no el regreso disfrazado de pickup de las 6 AM.
     Pasajeros una sola vez (pickupDetail), nunca repetido en drop. */
  const isReturnLeg = r.leg === "return" || /round\s*trip/i.test(r.notes || "")
  const pickupDisplay = isReturnLeg
    ? `${tx("Outbound pickup")}: ${r.outboundPickupAddress || r.dropoffAddress || "—"} → ${r.outboundDropoffAddress || r.pickupAddress || "—"} · ${tx("Return pickup")}: ${r.pickupAddress || "—"}`
    : r.pickupAddress || "—"
  const dropoffDisplay = isReturnLeg ? `${tx("Return drop-off")}: ${r.dropoffAddress || "—"}` : r.dropoffAddress || "—"

  /* §204: Fare/Tolls/cada fee con su nombre/Waiting/Tip. Fee $0 no
     sale; el total (chargeTotal) suma todo lo visible. */
  /* §289: una sola fuente de líneas — lo OFF (ya en el precio) no
     sale; Amount received exacto; Change back solo si se devuelve. */
  const fareLines: Array<[string, number | null]> = receiptLines(r, waitFeeOf(r)).map((l) => [tx(l.label), l.amount] as [string, number | null])

  const shareText = [
    `Island City Transit`,
    `Driver: ${driverName}`,
    `${tx("Trip Receipt")}`,
    `${name} · ${dateLine}`,
    `${tx("Pickup")}: ${pickupDisplay}`,
    `${tx("Drop-off")}: ${dropoffDisplay}`,
    ...fareLines.map(([l, a]) => `${l}: ${a === null ? "Included" : money(a)}`),
    `${tx("Total")} ${money(total)}${r.paid ? ` · ${tx("PAID")} · ${paidMethodLabel}` : ""}`,
  ].join("\n")

  /** §194: SHARE manda la IMAGEN del recibo oscuro de la foto de
   *  Miguel (WhatsApp/texto/email desde la hoja del sistema): el
   *  cliente lo ve como un recibo en su pantalla. Solo si Miguel
   *  toca Share; nada automático. */
  async function doShare() {
    setShareBusy(true)
    try {
      const blob = await makeReceiptImage()
      const how = await shareOrDownloadReceiptPng(blob, "receipt-" + tripCode + ".png")
      ctx.toast(tx(how === "shared" ? "White receipt image shared — only the receipt card, no buttons." : "White receipt image downloaded."))
    } catch { ctx.toast(tx("The receipt image could not be created.")) }
    finally { setShareBusy(false) }
  }

  /** §205 TEXT RECEIPT = IMAGEN, nunca texto plano (Miguel
   *  2026-12-11 21:25 EST). SMS Copiloto no adjunta: imagen por
   *  WhatsApp ZapClaw send/media o Share a Messages MMS/RCS. */
  async function makeReceiptImage(): Promise<Blob> {
    return buildWhiteReceiptPng({
      code: tripCode, clientName: name, dateLine,
      pickup: pickupDisplay, destination: dropoffDisplay,
      stop: r!.stopAddress || "", paxLine, pickupDetail, dropDetail,
      flightLine: hasFlight ? `${tx("Flight")} ${flightLabel || r!.airport || ""}` : "",
      proofs: proofs.map((pf) => `${pf.stage === "enroute" ? "On my way" : pf.stage === "arrived" ? "Arrived" : pf.stage === "onboard" ? "On board" : "Drop-off"}: ${fmtProof(pf)}`),
      lines: fareLines.map(([l, a]) => [l, a === null ? "Included" : money(a)] as [string, string]),
      total: money(total), driverName,
      paidLabel: r!.paid ? `${paidMethodLabel.toUpperCase()} · ${tx("PAID")}` : tx("NOT PAID"),
    })
  }
  async function openTextImage() {
    const recipient = (client?.phone || r!.passengerPhone || "").trim()
    if (recipient.replace(/\D/g, "").length < 10) {
      ctx.toast(tx("This client has no valid phone number on file — the receipt was not queued."))
      return
    }
    setReceiptImgBusy(true)
    try {
      const blob = await makeReceiptImage()
      if (receiptImgUrl) URL.revokeObjectURL(receiptImgUrl)
      setReceiptImgUrl(URL.createObjectURL(blob))
      setTextPreview(true)
    } catch { ctx.toast(tx("The receipt image could not be created.")) }
    finally { setReceiptImgBusy(false) }
  }
  async function sendTextImageWhatsApp() {
    const recipient = (client?.phone || r!.passengerPhone || "").trim()
    setReceiptImgBusy(true)
    try {
      const blob = await makeReceiptImage()
      const form = new FormData()
      form.append("file", blob, "island-city-transit-receipt.png")
      form.append("reservationId", r!.id)
      form.append("clientId", r!.clientId || "")
      form.append("to", recipient)
      form.append("caption", "") /* §207 imagen sola, sin burbuja de texto encima */
      const q = await fetch("/api/crm/receipts/text-image", { method: "POST", body: form })
      const qd = (await q.json().catch(() => ({}))) as { ok?: boolean; messageId?: string; error?: string }
      if (!q.ok || !qd.messageId) throw new Error(qd.error || "queue_failed")
      const res = await fetch("/api/crm/send/provider", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: qd.messageId }),
      })
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !d.ok) {
        ctx.toast(tx("WhatsApp could not send the receipt image yet — it stays queued in Messages. Use SHARE IMAGE to send it now by Messages or WhatsApp."))
        return
      }
      setTextPreview(false)
      ctx.toast(tx("Receipt image sent by WhatsApp."))
    } catch {
      ctx.toast(tx("The receipt image could not be queued. Use SHARE IMAGE to send it by Messages or WhatsApp."))
    } finally { setReceiptImgBusy(false) }
  }

  /* §168: PRINT funciona también en la app instalada (window.print
     sobre la pantalla embebida no hacía nada en el teléfono): abre
     el recibo solo, bonito, en ventana propia y manda a imprimir. */
  function doPrint() {
    const res = r!
    const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    const lines = [
      `<div class="brand">Island City Transit</div>`,
      `<div class="driver">Driver: ${esc(driverName)}</div>`,
      `<div class="sub">Private Transportation</div>`,
      `<div class="rtitle">TRIP RECEIPT</div>`,
      tripCode.length > 3 ? `<div class="code">${esc(tripCode)}</div>` : "",
      `<hr>`,
      `<div class="row"><span>Passenger</span><b>${esc(name)}</b></div>`,
      `<div class="row"><span>Date</span><b>${esc(dateLine)}</b></div>`,
      `<div class="row"><span>Pickup</span><b>${esc(res.pickupAddress || "—")}</b></div>`,
      pickupDetail ? `<div class="row"><span></span><b>${esc(pickupDetail)}</b></div>` : "",
      res.stopAddress ? `<div class="row"><span>Stop</span><b>${esc(res.stopAddress)}</b></div>` : "",
      `<div class="row"><span>Drop-off</span><b>${esc(res.dropoffAddress || "—")}</b></div>`,
      dropDetail ? `<div class="row"><span></span><b>${esc(dropDetail)}</b></div>` : "",
      hasFlight ? `<div class="row"><span>Flight</span><b>${esc(flightLabel || res.airport || "")}</b></div>` : "",
      `<hr>`,
      ...fareLines.map(([label, amount]) => `<div class="row"><span>${esc(label)}</span><b>${esc(amount === null ? "Included" : money(amount))}</b></div>`),
      `<div class="row total"><span>Total</span><b>${esc(money(total))}</b></div>`,
      res.paid ? `<div class="paid">PAID · ${esc(paidMethodLabel)}</div>` : `<div class="paid">NOT PAID</div>`,
      `<hr>`,
      proofLine ? `<div class="thanks">${esc(proofLine)}</div>` : "",
      `<div class="thanks">Thank you for your business. We appreciate you for riding with us.</div>`,
      `<div class="driver">Driver: ${esc(driverName)} · Island City Transit</div>`,
    ].join("")
    const popup = window.open("", "_blank")
    if (!popup) {
      window.print()
      return
    }
    popup.document.open()
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Island City Transit — Trip Receipt</title><style>
      @page{size:80mm;margin:0}*{box-sizing:border-box}
      body{width:80mm;margin:0 auto;padding:5mm 4mm;background:#fff;color:#000;font:13px/1.5 Arial,sans-serif}
      .brand{font-size:19px;font-weight:800;text-align:center}
      .driver{text-align:center;font-weight:700}
      .sub{text-align:center;color:#444}
      .rtitle{text-align:center;font-weight:800;letter-spacing:.12em;margin-top:6px}
      .code{text-align:center;color:#444}
      hr{border:none;border-top:1px dashed #888;margin:8px 0}
      .row{display:flex;justify-content:space-between;gap:10px;margin:3px 0}
      .row b{text-align:right;overflow-wrap:anywhere}
      .total{font-size:17px;font-weight:800}
      .paid{text-align:center;font-weight:800;margin-top:6px}
      .thanks{text-align:center;margin-top:4px}
    </style></head><body>${lines}</body></html>`)
    popup.document.close()
    popup.focus()
    window.setTimeout(() => { try { popup.focus(); popup.print() } catch { /* queda abierto para imprimir a mano */ } }, 300)
  }

  /** §206 EMAIL = imagen SOLO tarjeta blanca adjunta (mailto no
   *  adjunta ni lleva formato): hoja del sistema a Mail/Gmail;
   *  sin compartir archivos, descarga + correo para adjuntarla. */
  async function doEmail() {
    const email = (client?.email || "").trim()
    setShareBusy(true)
    try {
      const blob = await makeReceiptImage()
      const how = await shareOrDownloadReceiptPng(blob, "receipt-" + tripCode + ".png", {
        title: "Trip Receipt — Island City Transit",
      })
      if (how === "shared") ctx.toast(tx(email ? `Choose Mail and send the white receipt image to ${email}.` : "Choose Mail to email the white receipt image."))
      else {
        ctx.toast(tx("White receipt image downloaded — attach it to the email that opens."))
        const subject = encodeURIComponent("Trip Receipt — Island City Transit")
        const body = encodeURIComponent(`Island City Transit — Trip Receipt\nDriver: ${driverName}\nTotal ${money(total)}\n\n${THANKS}\n(The white receipt image was downloaded — please attach it.)`)
        window.location.href = `mailto:${email}?subject=${subject}&body=${body}`
      }
    } catch { ctx.toast(tx("The receipt image could not be created.")) }
    finally { setShareBusy(false) }
  }

  return (
    <div className="rcscreen">
      <style>{PRINT_CSS}</style>
      <div className="tdwrap">
        <div className="td-head">
          <button type="button" className="td-back" onClick={() => ctx.patchUi({ receiptSel: null })}>{I.back} {tx("Back")}</button>
          <div className="td-title">{tx("Receipt")}</div>
          <button type="button" className="td-share" onClick={() => void doShare()}>{I.share} {tx("Share")}</button>
        </div>

        {/* §204: tarjeta blanca fiel a la foto de Miguel. */}
        <div style={{ background: "#fff", color: "#101828", borderRadius: 24, padding: "26px 22px", marginBottom: 14, textAlign: "center" }}>
          <div style={{ fontSize: 27, fontWeight: 900 }}>Island City Transit</div>
          <div style={{ borderTop: "1px solid #CBD5E1", margin: "16px 0" }} />
          <div style={{ fontSize: 13, letterSpacing: ".08em", color: "#475569" }}>TRIP RECEIPT</div>
          <div style={{ fontSize: 17, marginTop: 4 }}>{dateLine}</div>
          <div style={{ fontSize: 17, fontWeight: 800, marginTop: 4 }}>Driver: {driverName}</div>
          <div style={{ borderTop: "1px solid #CBD5E1", margin: "16px 0" }} />
          <div style={{ fontSize: 12, letterSpacing: ".08em", color: "#475569" }}>PICKUP</div>
          <div style={{ fontSize: 21, fontWeight: 800 }}>{r.pickupAddress || "—"}</div>
          {!!pickupDetail && <div style={{ fontSize: 14.5, color: "#475569", marginTop: 4, lineHeight: 1.45 }}>{pickupDetail}</div>}
          {!!r.stopAddress && (<><div style={{ fontSize: 12, letterSpacing: ".08em", color: "#475569", marginTop: 12 }}>STOP</div><div style={{ fontSize: 19, fontWeight: 800 }}>{r.stopAddress}</div></>)}
          <div style={{ fontSize: 12, letterSpacing: ".08em", color: "#475569", marginTop: 12 }}>DROP-OFF</div>
          <div style={{ fontSize: 21, fontWeight: 800 }}>{r.dropoffAddress || "—"}</div>
          {!!dropDetail && <div style={{ fontSize: 14.5, color: "#475569", marginTop: 4, lineHeight: 1.45 }}>{dropDetail}</div>}
          {(hasFlight || r.passengers > 0) && (
            <div style={{ fontSize: 14.5, color: "#475569", marginTop: 8 }}>
              {[hasFlight ? `Flight ${flightLabel || r.airport || ""}` : "", `${r.passengers} ${r.passengers === 1 ? "Passenger" : "Passengers"}`, (Number(r.luggage) || 0) > 0 ? `${r.luggage} Luggage` : ""].filter(Boolean).join(" · ")}
            </div>
          )}
          <div style={{ borderTop: "1px solid #CBD5E1", margin: "16px 0" }} />
          {fareLines.map(([label, amount]) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", fontSize: 17, padding: "5px 0", textAlign: "left" }}>
              <span>{label}</span><span>{amount === null ? "Included" : money(amount)}</span>
            </div>
          ))}
          <div style={{ borderTop: "1px solid #CBD5E1", margin: "12px 0" }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, fontWeight: 900 }}>
            <span>Total</span><span>{money(total)}</span>
          </div>
          <div style={{ fontSize: 12, letterSpacing: ".08em", color: "#475569", marginTop: 14 }}>PAYMENT METHOD</div>
          <div style={{ display: "inline-block", border: "1.5px solid #101828", borderRadius: 8, padding: "5px 14px", fontWeight: 800, marginTop: 6 }}>
            {r.paid ? `${paidMethodLabel.toUpperCase()} · PAID` : "NOT PAID"}
          </div>
          {!!proofLine && <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 14 }}>{proofLine}</div>}
          <div style={{ fontSize: 15.5, fontWeight: 700, marginTop: 16, lineHeight: 1.45 }}>Thank you for your business. We appreciate you for riding with us.</div>
          <div style={{ fontSize: 12, color: "#94A3B8", marginTop: 6 }}>{tripCode} · {name}</div>
        </div>

        <div className="rc-btnrow">
          <button type="button" className="rc-btn" style={{ background: "var(--yellow, #F5C518)", color: "#101828", fontWeight: 900 }} onClick={doPrint}>
            {I.printer} {tx("Print Receipt")}
          </button>
          <button type="button" className="rc-btn" disabled={shareBusy} onClick={() => void doEmail()}>
            {I.mail} {tx("Email Receipt")}
          </button>
        </div>
        <div className="rc-btnrow">
          <button type="button" className="rc-btn" disabled={receiptImgBusy} onClick={() => void openTextImage()}>
            {receiptImgBusy ? tx("PLEASE WAIT…") : tx("Text Receipt")}
          </button>
          <button type="button" className="rc-btn" disabled={shareBusy} onClick={() => void doShare()}>
            {I.share} {shareBusy ? tx("PLEASE WAIT…") : tx("Share Receipt")}
          </button>
        </div>
        {textPreview && (
          <div className="notebox" style={{ marginBottom: 10 }}>
            <b>{tx("This white receipt card will be sent as an image — only the receipt, no buttons, not plain text:")}</b>
            {!!receiptImgUrl && <img src={receiptImgUrl} alt={tx("Trip Receipt")} style={{ width: "100%", borderRadius: 14, marginTop: 10 }} />}
            <div style={{ fontSize: 13, marginTop: 8 }}>{tx("Copiloto SMS cannot attach images. Send it as an image by WhatsApp, or share it to Messages (MMS/RCS) or WhatsApp.")}</div>
            <button type="button" className="btn primary" style={{ width: "100%", minHeight: 52, marginTop: 10 }} disabled={receiptImgBusy} onClick={() => void sendTextImageWhatsApp()}>{tx("SEND IMAGE BY WHATSAPP")}</button>
            <button type="button" className="btn" style={{ width: "100%", minHeight: 48, marginTop: 6 }} disabled={receiptImgBusy || shareBusy} onClick={() => void doShare()}>{tx("SHARE IMAGE — Messages / WhatsApp")}</button>
            <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} onClick={() => setTextPreview(false)}>{tx("Cancel — send nothing")}</button>
          </div>
        )}
        {/* §204 control NO imprimible: otro conductor en este viaje. */}
        <div style={{ textAlign: "center", fontSize: 13.5, opacity: 0.85, margin: "4px 0 10px" }}>
          Driver on this receipt: {driverName} —{" "}
          {driverDraft === null ? (
            <button type="button" className="link" onClick={() => setDriverDraft(driverName === "Miguel" ? "" : driverName)}>Change driver</button>
          ) : (
            <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <input value={driverDraft} onChange={(e) => setDriverDraft(e.target.value)} placeholder="Driver name" aria-label="Driver name" style={{ padding: "7px 10px", borderRadius: 8, fontSize: 15 }} />
              <button type="button" className="stchip" style={{ cursor: "pointer", padding: "7px 12px" }} onClick={() => { ctx.updateReservation(r.id, { driverName: driverDraft.trim() }); setDriverDraft(null); ctx.toast(tx("Driver saved on this receipt.")) }}>Save</button>
            </span>
          )}
          <div style={{ marginTop: 4 }}>Receipt saved to Trips &gt; History</div>
        </div>
        <button type="button" className="rc-done" onClick={() => ctx.patchUi({ receiptSel: null, resSel: null })}>
          {tx("Done")}
        </button>
      </div>

      {/* Hoja térmica 80 mm — SOLO impresión (veredicto de Gemini) */}
      <div className="rc-print" aria-hidden="true">
        <div style={{ textAlign: "center", fontWeight: 700, fontSize: 15 }}>Island City Transit</div>
        <div style={{ textAlign: "center", fontWeight: 700 }}>Driver: {driverName}</div>
        <div style={{ textAlign: "center" }}>Private Transportation</div>
        <div style={{ textAlign: "center", fontWeight: 700, marginTop: 4 }}>TRIP RECEIPT</div>
        {tripCode.length > 3 && <div style={{ textAlign: "center" }}>{tripCode}</div>}
        <div>--------------------------------</div>
        <div>Passenger: {name}</div>
        <div>Date: {dateLine}</div>
        <div>{paxLine}</div>
        <div>Pickup: {r.pickupAddress || "—"}</div>
        {!!pickupDetail && <div>{pickupDetail}</div>}
        {!!r.stopAddress && <div>Stop: {r.stopAddress}</div>}
        <div>Drop-off: {r.dropoffAddress || "—"}</div>
        {!!dropDetail && <div>{dropDetail}</div>}
        {hasFlight && <div>Flight: {flightLabel || r.airport || ""}{r.scheduledArrival ? ` · Arrived: ${r.scheduledArrival}` : ""}</div>}
        <div>--------------------------------</div>
        {fareLines.map(([label, amount]) => (
          <div key={label} style={{ display: "flex", justifyContent: "space-between" }}>
            <span>{label}</span>
            <span>{amount === null ? "Included" : money(amount)}</span>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 14 }}>
          <span>TOTAL</span>
          <span>{money(total)}</span>
        </div>
        <div>Payment: {r.paid ? `PAID · ${paidMethodLabel}` : "NOT PAID"}</div>
        <div>Driver: {driverName}</div>
        {!!vehicleName && <div>Vehicle: {vehicleName} · Plate {vehicle.plate || "—"}</div>}
        <div>--------------------------------</div>
        <div style={{ textAlign: "center" }}>Thank you for your business. We appreciate you for riding with us.</div>
        {tripCode.length > 3 && (
          <div style={{ textAlign: "center", marginTop: 6 }}>
            <ReceiptBarcode value={tripCode} />
          </div>
        )}
      </div>
    </div>
  )
}
