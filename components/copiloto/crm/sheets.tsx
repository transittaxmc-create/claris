"use client"

/**
 * Hoja de COBRO del CRM nuevo (fondo navy, .sheet.pay) + popups de
 * método + elección de recibo + editor de precio. Markup del
 * prototipo aprobado (renderPaySheet y sus popups): monto en .digits,
 * métodos en .seg.wrap con SOLO el símbolo, popup de apps estilo
 * .zpop/.zcard con la spec de Gemini (2026-11-28) — logo, "Send
 * payment to", QR con borde dorado (Zelle = solo el ID; Venmo/Cash
 * App = enlace con monto), SEND BY TEXT enseña el texto exacto antes
 * de encolarlo y COPY PAYMENT INFO.
 *
 * Square [PC-SQ1/2/3]: el cobro real abre la app de Square con Miguel
 * conectado (él entra una sola vez y teclea el código del Terminal);
 * el token vive solo en el servidor. Hasta ese paso — que se hace con
 * Miguel presente — el popup marca el PUNTO DE CONEXIÓN y simula el
 * regreso aprobado; ningún cargo real sale de aquí todavía.
 *
 * Estado PAGADO (flujo de Miguel, 2026-11-28 10:15 EST): al pasar el
 * pago, la hoja muestra PAGADO con la referencia y la pregunta del
 * recibo (impreso / texto / email / ninguno), guardada como
 * receiptChoice. Nada se envía sin aprobación: SEND BY TEXT y el
 * recibo por texto crean mensajes en la cola aprobada (outbox).
 */
import { useMemo, useState } from "react"
import { calcPrice, specialFareMatch, specialFareProp, type FareForm } from "@/lib/crm/fare"
import { hasTripReceipt } from "@/lib/crm/crm-cloud"
import { qrSvgPath } from "@/lib/crm/qr"
import type { CrmCtx } from "./ctx"
import { money, payIdOf, payInfoText, payPhoneOf, payQrPayload, paySendText, roundMoney, todayKey, zelleSendText } from "./helpers"
import { tx } from "./i18n"
import { PayLogo } from "./logos"
import { PAYMENT_METHODS, payLabel, type CRMReservation } from "./types"

export function QrSvg({ text, size = 180 }: { text: string; size?: number }) {
  const qr = useMemo(() => qrSvgPath(text), [text])
  if (!qr) return <div className="notebox">{tx("The payment link is too long for a QR — use SEND BY TEXT or COPY.")}</div>
  return (
    <svg width={size} height={size} viewBox={`0 0 ${qr.total} ${qr.total}`} role="img" aria-label="QR" style={{ background: "#fff", borderRadius: 8 }}>
      <rect width={qr.total} height={qr.total} fill="#fff" />
      <path d={qr.d} fill="#0D1B2E" />
    </svg>
  )
}

/** Editor de precio: el precio calculado se toca y se ajusta
 *  (−10/−15/−20 % o cifra escrita) — decisión de Miguel tras el
 *  estudio de mercado: él elige el precio final. */
export function PriceEditPopup({
  value,
  onApply,
  onClose,
}: {
  value: number
  onApply: (n: number) => void
  onClose: () => void
}) {
  const [text, setText] = useState(value ? value.toFixed(2) : "")
  const cur = parseFloat(text) || 0
  return (
    <div className="sheetwrap" style={{ zIndex: 90 }}>
      <div className="sheet">
        <div className="sheet-h">
          <b>{tx("Adjust price")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={onClose}>✕</button>
        </div>
        <div className="fld">
          <label>{tx("Price ($)")}</label>
          <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="0.00" />
        </div>
        <div className="fchips">
          {[-10, -15, -20].map((p) => (
            <button key={p} type="button" onClick={() => setText(roundMoney((value || 0) * (1 + p / 100)).toFixed(2))}>
              {p}% {tx("off")}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn primary"
          style={{ marginTop: 6, height: 48, borderRadius: 8, width: "100%" }}
          onClick={() => {
            if (cur > 0) onApply(roundMoney(cur))
            onClose()
          }}
        >
          {tx("APPLY PRICE")}
        </button>
        <button type="button" className="btn" style={{ marginTop: 8, width: "100%" }} onClick={onClose}>
          {tx("Cancel")}
        </button>
      </div>
    </div>
  )
}

export function waitFeeOf(r: CRMReservation): number {
  const wait = Number(r.waitMinutes) || 0
  const grace = r.pickupKind === "airport" ? 30 : 15
  return Math.max(0, wait - grace) * 1
}
/** P26 (decisión de Miguel, 2026-11-28): el hogar único del precio es
 *  el campo `fare`. Si la reserva lleva la tarifa preferencial del
 *  cliente (fareAllIn), el precio es CERRADO TODO INCLUIDO: el total
 *  es SOLO el fare — los tolls se registran en la reserva y en sus
 *  notas (registro de Miguel) pero NO se suman encima, y la espera
 *  tampoco. Sin el marcador, el camino estándar: fare + tolls +
 *  espera. TODAS las superficies de cobro pasan por aquí. */
export const chargeTotal = (r: CRMReservation): number => {
  const base = r.fareAllIn
    ? Number(r.fare) || 0
    : (Number(r.fare) || 0) + (Number(r.tolls) || 0) + waitFeeOf(r)
  // Tip is stored separately and added exactly once, regardless of fare type.
  return roundMoney(base + Math.max(0, Number(r.tipAmount) || 0))
}

/** Campo de dinero del CRM (P3-15, regla de Miguel): los decimales se
 *  ven MIENTRAS se escribe — el texto tecleado se conserva tal cual
 *  ("12.20" no se convierte en "12.2" a mitad de escritura) y fuera de
 *  edición el valor se pinta con dos decimales. Mismo patrón de estado
 *  de texto que components/copiloto/money-input.tsx (que no se reusa
 *  directo porque su traje es el del shell financiero, no el .fld del
 *  CRM). El llamador pone el envoltorio .fld y la etiqueta. */
export function MoneyField({
  value,
  onChange,
  placeholder = "0.00",
  disabled = false,
}: {
  value: number
  onChange: (n: number) => void
  placeholder?: string
  disabled?: boolean
}) {
  const [text, setText] = useState<string | null>(null)
  const display = text ?? (value ? value.toFixed(2) : "")
  return (
    <input
      inputMode="decimal"
      disabled={disabled}
      value={display}
      placeholder={placeholder}
      onFocus={() => setText(value ? value.toFixed(2) : "")}
      onChange={(e) => {
        setText(e.target.value)
        onChange(roundMoney(parseFloat(e.target.value) || 0))
      }}
      onBlur={() => setText(null)}
    />
  )
}

function escapeReceiptHtml(value: string): string {
  const replacements: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }
  return value.replace(/[&<>"']/g, (character) => replacements[character] || character)
}

/** Opens a receipt-only 80mm document. The page contains plain black text,
 *  with a 72mm content column; it never prints the CRM screen or its controls. */
function openThermalReceiptLines(lines: string[], onBlocked: () => void): boolean {
  const popup = window.open("", "_blank")
  if (!popup) { onBlocked(); return false }
  popup.document.open()
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Island City Transit — Trip Receipt</title><style>
    @page { size: 80mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { width: 80mm; margin: 0; padding: 0; background: #fff; color: #000; }
    body { font: 12px/1.35 Arial, sans-serif; }
    .receipt { width: 72mm; margin: 0 auto; padding: 4mm 0; color: #000; background: #fff; }
    .line { display: block; margin: 0 0 2mm; overflow-wrap: anywhere; white-space: pre-wrap; }
    .line:first-child { font-weight: 700; text-align: center; font-size: 13px; margin-bottom: 4mm; }
    @media print { html, body { width: 80mm; margin: 0; padding: 0; } }
  </style></head><body><main class="receipt">${lines.map((line) => `<div class="line">${escapeReceiptHtml(line)}</div>`).join("")}</main></body></html>`)
  popup.document.close()
  popup.focus()
  const runPrint = () => { try { popup.focus(); popup.print() } catch { /* Keep the receipt open for manual printing. */ } }
  if (popup.document.readyState === "complete") window.setTimeout(runPrint, 250)
  else popup.addEventListener("load", () => window.setTimeout(runPrint, 250), { once: true })
  return true
}

/** Abre una página de impresión independiente. En iOS, window.print()
 * sobre la vista embebida puede no hacer nada; una página limpia evita
 * que los estilos/overlays del CRM oculten el recibo. La ventana se abre
 * sincrónicamente desde el toque del usuario para evitar el bloqueador. */
function openTripReceiptPrint(source: HTMLElement, onBlocked: () => void): boolean {
  const popup = window.open("", "_blank")
  if (!popup) {
    onBlocked()
    return false
  }
  const receipt = source.cloneNode(true) as HTMLElement
  receipt.querySelectorAll(".trip-receipt-actions").forEach((node) => node.remove())
  receipt.querySelectorAll("style").forEach((node) => node.remove())
  popup.document.open()
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trip Receipt</title><style>
    @page { size: 80mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { width: 80mm; margin: 0; padding: 0; color: #000; background: #fff; font: 11px/1.35 Arial, sans-serif; }
    .trip-receipt { width: 72mm; max-width: 72mm; margin: 0 auto; padding: 4mm 0; border: 0 !important; box-shadow: none !important; background: #fff !important; color: #000 !important; }
    .trip-receipt .kv { display: flex; justify-content: space-between; gap: 3mm; padding: 2mm 0; border-bottom: 1px solid #000; color: #000 !important; }
    .trip-receipt .lab { font-size: 10px; letter-spacing: .08em; font-weight: 700; color: #000 !important; }
    @media print { html, body { width: 80mm; margin: 0; padding: 0; } }
  </style></head><body></body></html>`)
  popup.document.body.appendChild(receipt)
  popup.document.close()
  popup.focus()
  const runPrint = () => {
    try { popup.focus(); popup.print() } catch { /* La página queda abierta para usar Compartir/Imprimir en iOS. */ }
  }
  if (popup.document.readyState === "complete") window.setTimeout(runPrint, 250)
  else popup.addEventListener("load", () => window.setTimeout(runPrint, 250), { once: true })
  return true
}

export function TripReceiptPanel({ ctx, reservation }: { ctx: CrmCtx; reservation: CRMReservation }) {
  const client = ctx.clients.find((c) => c.id === reservation.clientId)
  const [showPaymentCorrection, setShowPaymentCorrection] = useState(false)
  const [paymentCorrectionMethod, setPaymentCorrectionMethod] = useState(reservation.paymentMethod || "Efectivo")
  const [paymentCorrectionReason, setPaymentCorrectionReason] = useState("")
  const [paymentCorrectionBusy, setPaymentCorrectionBusy] = useState(false)
  const [paymentAuditLoading, setPaymentAuditLoading] = useState(false)
  const [paymentAuditEvents, setPaymentAuditEvents] = useState<Array<Record<string, any>>>([])
  const [paymentAuditError, setPaymentAuditError] = useState("")
  const name = reservation.passengerName || client?.name || "—"
  const total = chargeTotal(reservation)
  const cash = reservation.paymentMethod === "Efectivo" && reservation.paid && (Number(reservation.cashTendered) || 0) > 0
    ? money(reservation.cashTendered)
    : "—"
  const body = [
    "Island City Transit — Trip Receipt",
    "Name: " + name,
    "Date: " + (reservation.serviceDate || "—"),
    "From: " + (reservation.pickupAddress || "—"),
    "To: " + (reservation.dropoffAddress || "—"),
    "Fare: " + money(reservation.fare),
    ...((!reservation.fareAllIn && waitFeeOf(reservation) > 0) ? ["Waiting: " + money(waitFeeOf(reservation))] : []),
    ...((Number(reservation.tolls) || 0) > 0 ? [reservation.fareAllIn ? "Tolls recorded (included in flat fare): " + money(reservation.tolls) : "Tolls: " + money(reservation.tolls)] : []),
    ...((Number(reservation.tipAmount) || 0) > 0 ? ["Tip: " + money(reservation.tipAmount)] : []),
    "Total: " + money(total),
    "Cash: " + cash,
    reservation.paid ? "Payment: PAID · " + payLabel(reservation.paymentMethod) : "Payment: PENDING",
  ].join("\n")
  const exists = hasTripReceipt(reservation.receiptChoice)
  const markCreated = () => ctx.updateReservation(reservation.id, {
    receiptChoice: "created",
    updatedAt: new Date().toISOString(),
  })
  async function loadPaymentAudit() {
    setPaymentAuditLoading(true)
    setPaymentAuditError("")
    try {
      const response = await fetch("/api/crm/reservations/" + encodeURIComponent(reservation.id) + "/payment-method", { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "payment_audit_read_failed")
      setPaymentAuditEvents(Array.isArray(result.events) ? result.events : [])
    } catch (error) {
      setPaymentAuditError(error instanceof Error ? error.message : "payment_audit_read_failed")
    } finally {
      setPaymentAuditLoading(false)
    }
  }

  async function savePaymentCorrection() {
    if (!reservation.paid) return
    if (!paymentCorrectionReason.trim() || paymentCorrectionReason.trim().length < 8) {
      ctx.toast(tx("Enter a reason of at least 8 characters."))
      return
    }
    setPaymentCorrectionBusy(true)
    try {
      const payViaByMethod: Record<string, string> = {
        Efectivo: "Cash (manual correction)",
        Zelle: "Zelle (manual correction)",
        Venmo: "Venmo Business Profile (manual correction)",
        "Cash App": "Cash App (manual correction)",
        Square: "Square (manual correction)",
      }
      const response = await fetch("/api/crm/reservations/" + encodeURIComponent(reservation.id) + "/payment-method", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: paymentCorrectionMethod,
          payVia: payViaByMethod[paymentCorrectionMethod] || paymentCorrectionMethod,
          reason: paymentCorrectionReason.trim(),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "payment_method_correction_failed")
      ctx.updateReservation(reservation.id, {
        paymentMethod: paymentCorrectionMethod,
        payVia: payViaByMethod[paymentCorrectionMethod] || paymentCorrectionMethod,
        updatedAt: new Date().toISOString(),
      })
      setPaymentCorrectionReason("")
      setShowPaymentCorrection(false)
      ctx.toast(tx("Payment method corrected and audit entry saved. The payment status and receipt snapshot were not changed."))
      await loadPaymentAudit()
    } catch (error) {
      ctx.toast(error instanceof Error ? error.message : tx("Payment method correction failed."))
    } finally {
      setPaymentCorrectionBusy(false)
    }
  }

  const print = (source: HTMLElement | null) => {
    if (!source) { ctx.toast(tx("Receipt view is not ready. Reopen Trip Detail and try again.")); return }
    openTripReceiptPrint(source, () => ctx.toast(tx("Printing was blocked. Open this page in Safari and try Print again.")))
  }
  const prepare = (channel: "whatsapp" | "sms" | "email") => {
    if (channel === "email" && !client?.email) {
      ctx.toast(tx("This client has no email on file. Add it to the client record before preparing an email receipt."))
      return
    }
    if (channel === "sms" && !(client?.phone || reservation.passengerPhone)) {
      ctx.toast(tx("This reservation has no passenger phone number."))
      return
    }
    const encoded = encodeURIComponent(body)
    if (channel === "whatsapp") {
      const phone = (client?.phone || reservation.passengerPhone || "").replace(/\\D/g, "")
      if (!phone) {
        ctx.toast(tx("This reservation has no passenger phone number."))
        return
      }
      window.open("https://wa.me/" + phone + "?text=" + encoded, "_blank", "noopener,noreferrer")
    } else if (channel === "sms") {
      const recipient = (client?.phone || reservation.passengerPhone || "").trim()
      const digits = recipient.replace(/\D/g, "")
      if (digits.length < 10 || digits.length > 15) {
        ctx.toast(tx("This reservation has no valid passenger phone number."))
        return
      }
      ctx.queueOutgoing({
        clientId: reservation.clientId,
        reservationId: reservation.id,
        channel: "SMS",
        lane: "sms_transport",
        fn: "transport",
        fromName: "Island City Transit",
        fromPhone: recipient,
        body,
        draftReply: "",
      })
      ctx.toast(tx("Receipt submitted to Messages — awaiting outbox confirmation. Not sent yet."))
    } else {
      window.location.href = "mailto:" + encodeURIComponent(client!.email) +
        "?subject=" + encodeURIComponent("Island City Transit — Trip Receipt") + "&body=" + encoded
    }
  }
  return (
    <section className="card trip-receipt" style={{ padding: 12, marginBottom: 8 }}>
      <style>{`@media print {
        body * { visibility: hidden !important; }
        .trip-receipt, .trip-receipt * { visibility: visible !important; }
        .trip-receipt { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; border: 0 !important; box-shadow: none !important; }
        .trip-receipt-actions { display: none !important; }
      }`}</style>
      <div className="lab" style={{ marginTop: 0 }}>TRIP RECEIPT</div>
      {!exists ? (
        <button type="button" className="btn primary" style={{ width: "100%", minHeight: 48 }} onClick={markCreated}>
          {tx("CREATE RECEIPT")}
        </button>
      ) : (
        <>
          <div className="trip-receipt-actions" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
            <button type="button" className="btn primary" style={{ minHeight: 48, gridColumn: "1 / -1", fontWeight: 800 }} onClick={(event) => { const panel = event.currentTarget.closest(".trip-receipt"); void print(panel instanceof HTMLElement ? panel : null) }}>
              {tx(reservation.receiptChoice === "print" || reservation.receiptChoice === "reprint" ? "REPRINT RECEIPT" : "PRINT RECEIPT")}
            </button>
            <button type="button" className="btn" style={{ minHeight: 44 }} onClick={() => prepare("whatsapp")}>WhatsApp</button>
            <button type="button" className="btn" style={{ minHeight: 44 }} onClick={() => prepare("sms")}>SMS</button>
            <button type="button" className="btn" style={{ minHeight: 44, gridColumn: "1 / -1" }} onClick={() => prepare("email")}>Email</button>
          </div>
          <div style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 12, marginTop: 10 }}>
            <div style={{ fontWeight: 800, fontSize: 17 }}>Island City Transit</div>
            <div className="kv"><span>{tx("Name")}</span><b>{name}</b></div>
            <div className="kv"><span>{tx("Date")}</span><b>{reservation.serviceDate || "—"}</b></div>
            <div className="kv"><span>{tx("From")}</span><b style={{ textAlign: "right", maxWidth: "68%" }}>{reservation.pickupAddress || "—"}</b></div>
            <div className="kv"><span>{tx("To")}</span><b style={{ textAlign: "right", maxWidth: "68%" }}>{reservation.dropoffAddress || "—"}</b></div>
            <div className="kv"><span>{tx("Fare")}</span><b>{money(reservation.fare)}</b></div>
            {!reservation.fareAllIn && waitFeeOf(reservation) > 0 && <div className="kv"><span>{tx("Waiting")}</span><b>{money(waitFeeOf(reservation))}</b></div>}
            {(Number(reservation.tolls) || 0) > 0 && <div className="kv"><span>{tx(reservation.fareAllIn ? "Tolls included" : "Tolls")}</span><b>{money(reservation.tolls)}</b></div>}
            {(Number(reservation.tipAmount) || 0) > 0 && <div className="kv"><span>{tx("Tip")}</span><b>{money(reservation.tipAmount)}</b></div>}
            <div className="kv"><span>{tx("Total")}</span><b>{money(total)}</b></div>
            <div className="kv"><span>{tx("Cash")}</span><b>{cash}</b></div>
            <div style={{ marginTop: 8, fontWeight: 800, color: reservation.paid ? "#15803d" : "var(--muted)" }}>
              {reservation.paid ? "PAID · " + payLabel(reservation.paymentMethod) : tx("PAYMENT PENDING")}
            </div>
          </div>
          <div className="trip-receipt-actions" style={{ fontSize: 11, color: "var(--muted)", marginTop: 7 }}>
            {tx("Share actions open a prepared draft. Nothing is sent automatically.")}
          </div>
          {reservation.paid && (
            <div className="trip-receipt-actions" style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button type="button" className="btn" style={{ minHeight: 42 }} onClick={() => setShowPaymentCorrection(v => !v)}>
                  {tx(showPaymentCorrection ? "CANCEL CORRECTION" : "CORRECT PAYMENT METHOD")}
                </button>
                <button type="button" className="btn" style={{ minHeight: 42 }} disabled={paymentAuditLoading} onClick={() => void loadPaymentAudit()}>
                  {paymentAuditLoading ? tx("LOADING…") : tx("VIEW PAYMENT AUDIT")}
                </button>
              </div>
              {showPaymentCorrection && (
                <div style={{ marginTop: 10, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
                  <div className="notebox">{tx("This corrects the recorded payment method only. It does not change PAID status, payment time, amount, or the saved receipt snapshot. An audit entry records the previous method, new method, reason and time.")}</div>
                  <label className="lab" style={{ display: "block", marginTop: 8 }}>{tx("Correct method")}</label>
                  <select value={paymentCorrectionMethod} onChange={e => setPaymentCorrectionMethod(e.target.value)} style={{ width: "100%", minHeight: 42 }}>
                    {PAYMENT_METHODS.filter(method => method !== "Cuenta").map(method => (
                      <option key={method} value={method}>{payLabel(method)}</option>
                    ))}
                  </select>
                  <label className="lab" style={{ display: "block", marginTop: 8 }}>{tx("Reason for correction")}</label>
                  <textarea value={paymentCorrectionReason} onChange={e => setPaymentCorrectionReason(e.target.value)} rows={3} maxLength={500} style={{ width: "100%", resize: "vertical" }} placeholder={tx("Example: selected Cash by mistake; customer paid by Zelle.")} />
                  <button type="button" className="btn primary" style={{ width: "100%", minHeight: 44, marginTop: 8 }} disabled={paymentCorrectionBusy || paymentCorrectionReason.trim().length < 8} onClick={() => void savePaymentCorrection()}>
                    {paymentCorrectionBusy ? tx("SAVING AUDIT…") : tx("SAVE CORRECTION")}
                  </button>
                </div>
              )}
              {paymentAuditError && <p role="alert" style={{ color: "#b91c1c", fontSize: 12 }}>{paymentAuditError}</p>}
              {paymentAuditEvents.length > 0 && (
                <div style={{ marginTop: 10, display: "grid", gap: 7 }}>
                  <div className="lab">{tx("PAYMENT AUDIT HISTORY")}</div>
                  {paymentAuditEvents.map(event => (
                    <div key={String(event.id)} style={{ padding: 9, border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }}>
                      <b>{String(event.event_type || "").replaceAll("_", " ").toUpperCase()}</b>
                      <div>{String(event.old_values?.payment_method || "—")} → {String(event.new_values?.payment_method || event.payment_method || "—")}</div>
                      <div>{String(event.verification_status || "").replaceAll("_", " ")} · {event.created_at ? new Date(String(event.created_at)).toLocaleString() : "—"}</div>
                      {event.reason && <div style={{ color: "var(--muted)" }}>{String(event.reason)}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

const RECEIPT_LABEL: Record<string, string> = {
  print: "Printed",
  text: "Prepared in SMS — not sent",
  email: "Prepared in email — not sent",
  none: "No receipt",
}

export function PaySheet({ ctx }: { ctx: CrmCtx }) {
  // P2-03: paySel puede traer UN id (cobro simple) o "group:id1,id2,…"
  // (CHARGE ALL de CHARGES): la hoja cobra el GRUPO COMPLETO del
  // cliente en una sola acción — total agregado y cada reserva del
  // grupo queda PAID dentro de la misma acción.
  const sel = ctx.ui.paySel || ""
  const groupIds = sel.startsWith("group:") ? sel.slice("group:".length).split(",").filter(Boolean) : null
  const group = groupIds ? ctx.reservations.filter((x) => groupIds.includes(x.id)) : null
  const r = group ? group[0] : ctx.reservations.find((x) => x.id === sel)
  const [method, setMethod] = useState("")
  const [popup, setPopup] = useState<null | "square" | "cash" | "app">(null)
  const [done, setDone] = useState(false)
  const [priceEdit, setPriceEdit] = useState(false)
  const [tenderedN, setTenderedN] = useState(0)
  const [textPreview, setTextPreview] = useState("")
  const [squareBusy, setSquareBusy] = useState(false)
  const [squareCheckoutId, setSquareCheckoutId] = useState<string | null>(null)
  const [squareMessage, setSquareMessage] = useState("")
  const [cashAppInvoiceBusy, setCashAppInvoiceBusy] = useState(false)
  const [cashAppInvoiceId, setCashAppInvoiceId] = useState<string | null>(null)
  const [cashAppInvoiceUrl, setCashAppInvoiceUrl] = useState("")
  const [cashAppInvoiceMessage, setCashAppInvoiceMessage] = useState("")
  const [cashAppInvoiceTextPreview, setCashAppInvoiceTextPreview] = useState("")
  if (!r) return null
  const targets: CRMReservation[] = group ?? [r]
  const client = ctx.clients.find((c) => c.id === r.clientId)
  const total = group ? roundMoney(targets.reduce((s, x) => s + chargeTotal(x), 0)) : chargeTotal(r)
  const fareSum = roundMoney(targets.reduce((s, x) => s + (Number(x.fare) || 0), 0))
  // P26: en una reserva todo-incluido los peajes y la espera NO entran
  // al desglose del cobro (quedan en el registro de la reserva).
  const tollsSum = roundMoney(targets.reduce((s, x) => s + (x.fareAllIn ? 0 : Number(x.tolls) || 0), 0))
  const tollsIncludedSum = roundMoney(targets.reduce((s, x) => s + (x.fareAllIn ? Number(x.tolls) || 0 : 0), 0))
  const waitSum = roundMoney(targets.reduce((s, x) => s + (x.fareAllIn ? 0 : waitFeeOf(x)), 0))
  const tipSum = roundMoney(targets.reduce((s, x) => s + Math.max(0, Number(x.tipAmount) || 0), 0))
  const anyAllIn = targets.some((x) => x.fareAllIn)
  const firstName = (r.passengerName || client?.name || "there").split(" ")[0]
  const close = () => ctx.patchUi({ paySel: null })
  const receiptChoice = r.receiptChoice && r.receiptChoice !== "created" ? r.receiptChoice : ""

  function markPaid(patch: Partial<CRMReservation>) {
    targets.forEach((t, i) => {
      const p = { ...patch }
      // En cobro de grupo el efectivo recibido/cambio es UNA sola
      // transacción: se guarda en la primera reserva, no en cada una.
      if (group && i > 0) {
        p.cashTendered = 0
        p.cashChange = 0
      }
      ctx.updateReservation(t.id, {
        ...p,
        paid: true,
        paidAt: typeof p.paidAt === "string" && p.paidAt ? p.paidAt : todayKey(),
        status: "Completed",
        updatedAt: new Date().toISOString(),
      })
    })
    setPopup(null)
    setDone(true)
  }

  function charge() {
    if (!method) {
      ctx.toast(tx("Choose a payment method first."))
      return
    }
    if (method === "Square") setPopup("square")
    else if (method === "Efectivo") setPopup("cash")
    else if (method === "Cuenta") {
      for (const t of targets) {
        ctx.updateReservation(t.id, { paymentMethod: "Cuenta", status: "Completed", updatedAt: new Date().toISOString() })
      }
      ctx.toast(tx("Left on account — it stays in CHARGES as owed."))
      close()
    } else setPopup("app")
  }

  async function startSquareCheckout() {
    setSquareBusy(true)
    setSquareMessage(tx("Saving trip and tip details before Square checkout…"))
    try {
      // Square must charge the exact tip currently visible in this sheet.
      // Sync the owner-scoped reservation rows and require server write
      // acknowledgement before creating a Terminal checkout.
      const synced = await fetch("/api/crm/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upsertReservations: targets }),
      })
      const syncData = await synced.json().catch(() => ({})) as { ok?: boolean; written?: { reservations?: string[] } }
      if (!synced.ok || !syncData.ok || !targets.every((t) => syncData.written?.reservations?.includes(t.id))) {
        throw new Error(tx("Trip and tip details could not be saved. Square checkout was not started."))
      }
      setSquareMessage(tx("Sending payment request to Square Terminal…"))
      const started = await fetch("/api/crm/square/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reservationIds: targets.map((t) => t.id) }) })
      const created = await started.json()
      if (!started.ok) throw new Error(created.error || "square_checkout_failed")
      setSquareCheckoutId(created.checkoutId)
      setSquareMessage(tx("Waiting for the customer to complete payment on the Square Terminal…"))
      for (let i = 0; i < 120; i++) {
        await new Promise((resolve) => setTimeout(resolve, 2500))
        const check = await fetch("/api/crm/square/checkout/" + encodeURIComponent(created.checkoutId), { cache: "no-store" })
        const state = await check.json()
        if (state.status === "COMPLETED" && state.payment_id) {
          setSquareCheckoutId(null)
          markPaid({ paymentMethod: "Square", payVia: "Square Terminal", payRef: state.payment_id })
          ctx.toast(tx("Square payment confirmed. Reservation marked paid."))
          return
        }
        if (["FAILED", "CANCELED", "CANCELLED"].includes(state.status)) { setSquareCheckoutId(null); throw new Error("Square payment was not completed.") }
      }
      setSquareMessage(tx("Payment is still pending. Check the Square Terminal before trying again."))
    } catch (error) { const message = error instanceof Error ? error.message : tx("Square checkout failed."); setSquareMessage(message); ctx.toast(message) }
    finally { setSquareBusy(false) }
  }

  async function cancelSquareCheckout() {
    if (!squareCheckoutId) { setPopup(null); return }
    try {
      const response = await fetch("/api/crm/square/checkout/" + encodeURIComponent(squareCheckoutId) + "/cancel", { method: "POST" })
      const state = await response.json()
      if (!response.ok && response.status !== 202) throw new Error(state.error || "square_cancel_failed")
      if (state.status === "COMPLETED" && state.payment_id) {
        setSquareCheckoutId(null)
        markPaid({ paymentMethod: "Square", payVia: "Square Terminal", payRef: state.payment_id })
        ctx.toast(tx("Square payment had already completed and is confirmed."))
        return
      }
      if (["CANCELED", "CANCELLED", "FAILED"].includes(state.status)) {
        setSquareCheckoutId(null); setPopup(null)
        setSquareMessage(tx("Square request cancelled. You can choose another payment method."))
        return
      }
      ctx.toast(tx("Square is still processing the cancellation. Keep the terminal available and check again."))
    } catch (error) { ctx.toast(error instanceof Error ? error.message : tx("Square cancellation could not be confirmed.")) }
  }

  async function createCashAppInvoice() {
    if (group || targets.length !== 1) {
      ctx.toast(tx("Square Cash App invoices are created one trip at a time."))
      return
    }
    setCashAppInvoiceBusy(true)
    setCashAppInvoiceMessage(tx("Saving the trip before creating a Square invoice…"))
    try {
      const synced = await fetch("/api/crm/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upsertReservations: targets }),
      })
      const syncData = await synced.json().catch(() => ({})) as { ok?: boolean; written?: { reservations?: string[] } }
      if (!synced.ok || !syncData.ok || !targets.every((t) => syncData.written?.reservations?.includes(t.id))) {
        throw new Error(tx("Trip details could not be saved. The Square invoice was not created."))
      }
      const response = await fetch("/api/crm/square/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: r!.id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || result.error || "square_cash_app_invoice_failed")
      setCashAppInvoiceId(result.invoiceId || null)
      setCashAppInvoiceUrl(result.publicUrl || "")
      setCashAppInvoiceMessage(tx("Square payment link created. It has not been sent to the passenger."))
    } catch (error) {
      const message = error instanceof Error ? error.message : tx("Square Cash App invoice creation failed.")
      setCashAppInvoiceMessage(message)
      ctx.toast(message)
    } finally {
      setCashAppInvoiceBusy(false)
    }
  }

  async function checkCashAppInvoice() {
    if (!cashAppInvoiceId) return
    setCashAppInvoiceBusy(true)
    setCashAppInvoiceMessage(tx("Checking payment with Square…"))
    try {
      const response = await fetch("/api/crm/square/invoices/" + encodeURIComponent(cashAppInvoiceId), { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "square_invoice_status_failed")
      if (result.status === "PAID" && result.paymentId) {
        markPaid({
          paymentMethod: result.paymentMethod || "Cash App",
          payVia: result.paymentMethod === "Square" ? "Square Invoice Card" : "Square Cash App Pay",
          payRef: result.paymentId,
          paidAt: result.paidAt || todayKey(),
        })
        ctx.toast(tx("Square verified the invoice payment. The trip is marked paid."))
        return
      }
      setCashAppInvoiceMessage(tx("Square has not confirmed payment yet. The trip remains unpaid."))
    } catch (error) {
      const message = error instanceof Error ? error.message : tx("Square invoice status is unavailable.")
      setCashAppInvoiceMessage(message)
      ctx.toast(message)
    } finally {
      setCashAppInvoiceBusy(false)
    }
  }

  function queueCashAppInvoiceLink() {
    if (!cashAppInvoiceUrl) return
    const recipient = (client?.phone || r!.passengerPhone || "").trim()
    const digits = recipient.replace(/\D/g, "")
    if (digits.length < 10 || digits.length > 15) {
      ctx.toast(tx("This client has no valid phone number on file — the link was not queued."))
      return
    }
    if (!cashAppInvoiceTextPreview) {
      setCashAppInvoiceTextPreview("Use this secure Square invoice link to pay your Island City Transit trip with Cash App Pay or card: " + cashAppInvoiceUrl)
      return
    }
    ctx.queueOutgoing({
      clientId: r!.clientId,
      reservationId: r!.id,
      channel: "SMS",
      lane: "sms_transport",
      fn: "transport",
      fromName: "Island City Transit",
      fromPhone: recipient,
      body: cashAppInvoiceTextPreview,
      draftReply: "",
    })
    setCashAppInvoiceTextPreview("")
    ctx.toast(tx("Payment link submitted to Messages — awaiting outbox confirmation. Not sent yet."))
  }

  function sendPayText() {
    const text = method === "Zelle" ? zelleSendText(ctx.vehicle, total, firstName) : paySendText(ctx.vehicle, method, total, firstName)
    if (!textPreview) {
      setTextPreview(text)
      return
    }
    const recipient = (client?.phone || r!.passengerPhone || "").trim()
    const digits = recipient.replace(/\D/g, "")
    if (digits.length < 10 || digits.length > 15) {
      ctx.toast(tx("This client has no valid phone number on file — the message was not queued."))
      return
    }
    ctx.queueOutgoing({
      clientId: r!.clientId,
      reservationId: r!.id,
      channel: "SMS",
      lane: "sms_transport",
      fn: "transport",
      fromName: "Island City Transit",
      fromPhone: recipient,
      body: text,
      draftReply: "",
    })
    setTextPreview("")
    ctx.toast(tx("Payment text submitted to Messages — awaiting outbox confirmation. Not sent yet."))
  }

  async function receipt(choice: string) {
    if (choice === "email" && !client?.email) {
      ctx.toast(tx("This client has no email on file — the receipt was not sent and the choice was not saved. Add the email in the client file first."))
      return
    }
    const cashTendered = method === "Efectivo" ? Math.max(0, tenderedN) : 0
    const cashChangeAmount = cashTendered > 0 ? roundMoney(cashTendered - total) : 0
    const receiptBody = [
      "ISLAND CITY TRANSIT",
      "PAYMENT RECEIPT",
      "Passenger: " + (r!.passengerName || client?.name || "—"),
      "Trip date: " + (r!.serviceDate || "—"),
      "From: " + (r!.pickupAddress || "—"),
      "To: " + (r!.dropoffAddress || "—"),
      "Fare: " + money(fareSum),
      ...(tollsSum > 0 ? ["Tolls: " + money(tollsSum)] : []),
      ...(tollsIncludedSum > 0 ? ["Tolls recorded (included in flat fare): " + money(tollsIncludedSum)] : []),
      ...(waitSum > 0 ? ["Waiting: " + money(waitSum)] : []),
      ...(tipSum > 0 ? ["Tip: " + money(tipSum)] : []),
      "TOTAL: " + money(total),
      "Payment method: " + payLabel(r!.paymentMethod || method),
      ...(cashTendered > 0 ? ["Cash received: " + money(cashTendered), "Change: " + money(Math.max(0, cashChangeAmount))] : []),
      "Thank you for choosing Island City Transit.",
    ]
    if (choice === "print") {
      const opened = openThermalReceiptLines(receiptBody, () => ctx.toast(tx("Printing was blocked. Open this page in Safari and try Print again.")))
      if (!opened) return
    }
    if (choice === "text") {
      const recipient = (client?.phone || r!.passengerPhone || "").trim()
      const digits = recipient.replace(/\D/g, "")
      if (digits.length < 10 || digits.length > 15) {
        ctx.toast(tx("This client has no valid phone number on file — the receipt was not queued."))
        return
      }
      ctx.queueOutgoing({
        clientId: r!.clientId,
        reservationId: r!.id,
        channel: "SMS",
        lane: "sms_transport",
        fn: "transport",
        fromName: "Island City Transit",
        fromPhone: recipient,
        body: receiptBody.join("\n"),
        draftReply: "",
      })
      ctx.toast(tx("Receipt submitted to Messages — awaiting outbox confirmation. Not sent yet."))
    }
    for (const t of targets) ctx.updateReservation(t.id, { receiptChoice: choice })
    if (choice === "email" && client?.email) {
      window.location.href =
        "mailto:" + client.email + "?subject=" + encodeURIComponent("Island City Transit — payment receipt") +
        "&body=" + encodeURIComponent(receiptBody.join("\n"))
    }
  }

  const appId = payIdOf(ctx.vehicle, method)
  const appPhone = payPhoneOf(ctx.vehicle, method)
  const cashT = tenderedN
  const cashChange = roundMoney(cashT - total)

  return (
    <div className="sheetwrap">
      <div className="sheet pay">
        {!done ? (
          <>
            <div className="sheet-h">
              <b>{tx("CHARGE")}</b>
              <button type="button" className="x" aria-label={tx("Close")} onClick={close}>✕</button>
            </div>
            <p
              className="digits"
              style={{ textAlign: "center", cursor: group ? "default" : "pointer" }}
              title={group ? undefined : tx("Tap to adjust the price")}
              onClick={() => { if (!group) setPriceEdit(true) }}
            >
              {money(total)}{group ? "" : " ✎"}
            </p>
            {group ? (
              <>
                <p className="kv" style={{ textAlign: "center" }}>
                  <b>{client?.name || r.passengerName || "—"}</b> · {targets.length} {tx("trips")}
                </p>
                {targets.map((t) => (
                  <p key={t.id} className="kv">
                    <span>{t.serviceDate} · {t.pickupAddress || "—"} → {t.dropoffAddress || "—"}</span>
                    <b>{money(chargeTotal(t))}</b>
                  </p>
                ))}
              </>
            ) : (
              <>
                <p className="kv" style={{ textAlign: "center" }}>
                  <b>{r.passengerName || client?.name || "—"}</b> · {r.serviceDate}
                </p>
                <p className="kv" style={{ textAlign: "center" }}>
                  {r.pickupAddress || "—"} → {r.dropoffAddress || "—"}
                </p>
              </>
            )}
            <p className="kv">
              <span>{tx("Fare")}</span>
              <b>{money(fareSum)}</b>
            </p>
            <p className="kv">
              <span>{tx("Tolls")}</span>
              <b>{money(tollsSum)}</b>
            </p>
            <p className="kv">
              <span>{tx("Waiting")}</span>
              <b>{money(waitSum)}</b>
            </p>
            {group ? (
              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <p className="lab" style={{ margin: 0 }}>{tx("TIP BY TRIP")}</p>
                {targets.map((t) => (
                  <div key={t.id} className="fld">
                    <label>{t.passengerName || ctx.clients.find((c) => c.id === t.clientId)?.name || tx("Trip")} · {t.serviceDate}</label>
                    <MoneyField
                      value={Number(t.tipAmount) || 0}
                      disabled={squareBusy}
                      onChange={(n) => ctx.updateReservation(t.id, { tipAmount: Math.max(0, n), updatedAt: new Date().toISOString() })}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="fld" style={{ marginTop: 10 }}>
                <label>{tx("Tip ($)")}</label>
                <MoneyField
                  value={Number(r.tipAmount) || 0}
                  disabled={squareBusy}
                  onChange={(n) => ctx.updateReservation(r.id, { tipAmount: Math.max(0, n), updatedAt: new Date().toISOString() })}
                />
              </div>
            )}
            <p className="kv">
              <span>{tx("Tip")}</span>
              <b>{money(tipSum)}</b>
            </p>
            {anyAllIn && (
              <p className="notebox" style={{ margin: "6px 0 0" }}>
                {tx("Preferential rate — all-inclusive: the total is the flat fare; tolls are not added on top.")}
              </p>
            )}
            <p className="lab" style={{ marginTop: 12 }}>{tx("METHOD")}</p>
            <div className="seg wrap">
              {PAYMENT_METHODS.map((p) => (
                <button key={p} type="button" className={method === p ? "on" : ""} onClick={() => setMethod(p)} aria-label={payLabel(p)}>
                  <span style={{ width: 30, height: 30, display: "inline-block" }}>
                    <PayLogo method={p} />
                  </span>
                </button>
              ))}
            </div>
            <p className="lab" style={{ textAlign: "center" }}>{method ? payLabel(method) : tx("Choose a method")}</p>
            <button type="button" className="btn primary" style={{ padding: 18, fontSize: 17, marginTop: 14, width: "100%" }} onClick={charge}>
              ✓ {tx("CHARGE")} {money(total)}
            </button>
            <button type="button" className="btn" style={{ padding: 14, fontSize: 15, marginTop: 8, width: "100%" }} onClick={close}>
              {tx("CHARGE LATER")}
            </button>
          </>
        ) : (
          <div style={{ textAlign: "center", padding: "10px 4px 4px" }}>
            <p className="lab" style={{ fontSize: 13 }}>{tx("TRIP FINISHED")}</p>
            <p style={{ font: "700 26px var(--display)", margin: "10px 0 0" }}>{r.passengerName || client?.name || "—"}</p>
            <p style={{ color: "var(--muted)", fontWeight: 600, margin: "4px 0 0" }}>
              {group ? `${targets.length} ${tx("trips")} · ${client?.name || ""}` : `${r.pickupAddress || ""} → ${r.dropoffAddress || ""}`}
            </p>
            <p className="digits" style={{ marginTop: 12 }}>
              {tx("PAID")} {money(total)}
            </p>
            <p className="kv" style={{ justifyContent: "center", gap: 8 }}>
              <span>{payLabel(r.paymentMethod || method)}</span>
              {r.payRef ? <b>{r.payRef}</b> : null}
            </p>
            {!receiptChoice ? (
              <>
                <p className="lab" style={{ marginTop: 14 }}>{tx("RECEIPT?")}</p>
                <button type="button" className="btn" style={{ marginTop: 8, width: "100%", minHeight: 48 }} onClick={() => void receipt("print")}>
                  {tx("Print receipt")}
                </button>
                <button type="button" className="btn" style={{ marginTop: 8, width: "100%", minHeight: 48 }} onClick={() => void receipt("text")}>
                  {tx("Send receipt by text")}
                </button>
                <button type="button" className="btn" style={{ marginTop: 8, width: "100%", minHeight: 48 }} onClick={() => void receipt("email")}>
                  {tx("Send receipt by email")}
                </button>
                <button type="button" className="btn" style={{ marginTop: 8, width: "100%", minHeight: 48 }} onClick={() => void receipt("none")}>
                  {tx("No receipt")}
                </button>
              </>
            ) : (
              <>
                <p style={{ marginTop: 10, color: "var(--muted)" }}>{tx(RECEIPT_LABEL[receiptChoice] || "")}</p>
                <button type="button" className="btn primary" style={{ padding: 18, fontSize: 17, marginTop: 14, width: "100%" }} onClick={close}>
                  {tx("CLOSE")}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {priceEdit && (
        <PriceEditPopup
          value={Number(r.fare) || 0}
          onClose={() => setPriceEdit(false)}
          onApply={(n) => {
            // P26: el marcador todo-incluido sigue al precio — si el
            // precio tecleado ES la tarifa preferencial del cliente
            // para esta ruta, el cobro queda cerrado; cualquier otro
            // número es decisión manual de Miguel y manda el camino
            // estándar (fare + tolls + espera).
            let fareAllIn = false
            if (client && r.pickupAddress.trim() && r.dropoffAddress.trim()) {
              const ff: FareForm = {
                pickupKind: r.pickupKind, airport: r.airport, pickupAddress: r.pickupAddress,
                dropoffAddress: r.dropoffAddress, stopAddress: r.stopAddress,
                serviceDate: r.serviceDate, pickupTime: r.pickupTime, waitMinutes: r.waitMinutes,
              }
              const c = calcPrice(ff)
              const sf = specialFareMatch(client, c.za, c.zb) || specialFareProp(client, ff, c)
              const sfPrice = sf ? ("price" in sf ? sf.price : sf.prop) : 0
              fareAllIn = sfPrice > 0 && n === sfPrice
            }
            ctx.updateReservation(r.id, { fare: n, fareAllIn, updatedAt: new Date().toISOString() })
          }}
        />
      )}

      {popup === "square" && (
        <div className="sheetwrap" style={{ zIndex: 80 }}>
          <div className="sheet pay">
            <div className="sheet-h">
              <b>Square</b>
              <button type="button" className="x" aria-label={tx("Close")} disabled={squareBusy && !squareCheckoutId} onClick={() => void cancelSquareCheckout()}>✕</button>
            </div>
            <div style={{ width: 64, height: 64, margin: "6px auto" }}>
              <PayLogo method="Square" />
            </div>
            <p className="digits" style={{ textAlign: "center" }}>{money(total)}</p>
            <div className="notebox">{tx("Copiloto sends the amount to your connected Square Terminal. The reservation is marked PAID only after Square confirms a completed payment.")}</div>
            {squareMessage && <p className="row-s" role="status">{squareMessage}</p>}
            <button type="button" className="btn primary" style={{ marginTop: 12, width: "100%", minHeight: 48 }} disabled={squareBusy} onClick={() => void startSquareCheckout()}>
              {squareBusy ? tx("WAITING FOR SQUARE…") : tx("SEND TO SQUARE TERMINAL")}
            </button>
            <button type="button" className="btn" style={{ marginTop: 8, width: "100%" }} disabled={squareBusy && !squareCheckoutId} onClick={() => void cancelSquareCheckout()}>
              {squareCheckoutId ? tx("CANCEL TERMINAL REQUEST") : tx("Back")}
            </button>
          </div>
        </div>
      )}

      {popup === "cash" && (
        <div className="sheetwrap" style={{ zIndex: 80 }}>
          <div className="sheet pay">
            <div className="sheet-h">
              <b>{tx("Cash")}</b>
              <button type="button" className="x" aria-label={tx("Close")} onClick={() => setPopup(null)}>✕</button>
            </div>
            <p className="digits" style={{ textAlign: "center" }}>{money(total)}</p>
            <div className="fld">
              <label>{tx("Cash received ($)")}</label>
              <MoneyField value={tenderedN} onChange={setTenderedN} placeholder={total.toFixed(2)} />
            </div>
            <p style={{ color: "var(--muted)", fontWeight: 600 }}>
              {cashT > 0
                ? cashChange >= 0
                  ? tx("Change:") + " " + money(cashChange)
                  : tx("Still missing:") + " " + money(-cashChange)
                : tx("Leave it empty if the client paid the exact amount.")}
            </p>
            <button
              type="button"
              className="btn primary"
              style={{ height: 48, borderRadius: 8, width: "100%" }}
              disabled={cashT > 0 && cashChange < 0}
              onClick={() => markPaid({ paymentMethod: "Efectivo", cashTendered: cashT || total, cashChange: cashT > 0 ? Math.max(0, cashChange) : 0 })}
            >
              {tx("CONFIRM CASH")}
            </button>
            <button type="button" className="btn" style={{ marginTop: 8, width: "100%" }} onClick={() => setPopup(null)}>
              {tx("Cancel")}
            </button>
          </div>
        </div>
      )}

      {popup === "app" && (
        <div className="zpop">
          <div className="zcard">
            <div className="sheet-h">
              <b>{payLabel(method)}</b>
              <button type="button" className="x" aria-label={tx("Close")} onClick={() => setPopup(null)}>✕</button>
            </div>
            <div style={{ width: 64, height: 64, margin: "6px auto" }}>
              <PayLogo method={method} />
            </div>
            <p className="lab" style={{ textAlign: "center" }}>{tx("Send payment to")}</p>
            <p className="zbig">{appId || "—"}</p>
            {appPhone && <p style={{ textAlign: "center", color: "var(--muted)" }}>{tx("Phone linked to the account:")} {appPhone}</p>}
            <p className="digits" style={{ textAlign: "center", fontSize: 26 }}>{money(total)}</p>
            <div className="notebox">{tx("Manual external transfer. Copiloto cannot verify that funds reached your account. Check your bank or provider account before selecting MARK AS PAID.")}</div>
            {method === "Zelle" && (
              <div className="notebox">{tx("Zelle does not allow pre-filling the amount — the client enters it in their bank app.")}</div>
            )}
            <div className="qrbox">
              <QrSvg text={payQrPayload(ctx.vehicle, method, total, "Island City Transit")} />
            </div>
            {method === "Cash App" && !group && (
              <div className="notebox" style={{ marginTop: 10 }}>
                <b>{tx("Cash App Pay through Square")}</b>
                <p>{tx("Creates a Square-hosted invoice with Cash App Pay and card enabled. Square does not send it automatically; Copiloto only shares the link after you approve the exact text.")}</p>
                <button type="button" className="btn primary" style={{ marginTop: 8, width: "100%", minHeight: 46 }} disabled={cashAppInvoiceBusy} onClick={() => void createCashAppInvoice()}>
                  {cashAppInvoiceBusy ? tx("PLEASE WAIT…") : tx("CREATE CASH APP PAY LINK")}
                </button>
                {cashAppInvoiceUrl && (
                  <>
                    <p style={{ overflowWrap: "anywhere", marginTop: 8 }}>{cashAppInvoiceUrl}</p>
                    <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} onClick={() => { void navigator.clipboard?.writeText(cashAppInvoiceUrl).catch(() => {}); ctx.toast(tx("Square payment link copied.")) }}>
                      {tx("COPY SQUARE PAYMENT LINK")}
                    </button>
                    {cashAppInvoiceTextPreview ? (
                      <>
                        <p className="lab" style={{ marginTop: 8 }}>{tx("Review this exact message before queueing:")}</p>
                        <div className="notebox">{cashAppInvoiceTextPreview}</div>
                        <button type="button" className="btn primary" style={{ width: "100%", marginTop: 6 }} onClick={queueCashAppInvoiceLink}>
                          {tx("QUEUE THIS PAYMENT LINK")}
                        </button>
                        <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} onClick={() => setCashAppInvoiceTextPreview("")}>
                          {tx("Cancel")}
                        </button>
                      </>
                    ) : (
                      <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} onClick={queueCashAppInvoiceLink}>
                        {tx("PREVIEW PAYMENT LINK TEXT")}
                      </button>
                    )}
                    <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} disabled={cashAppInvoiceBusy} onClick={() => void checkCashAppInvoice()}>
                      {cashAppInvoiceBusy ? tx("CHECKING…") : tx("CHECK SQUARE PAYMENT STATUS")}
                    </button>
                  </>
                )}
                {cashAppInvoiceMessage && <p className="row-s" role="status">{cashAppInvoiceMessage}</p>}
              </div>
            )}
            {textPreview ? (
              <>
                <p className="lab">{tx("This exact text will be queued:")}</p>
                <div className="notebox">{textPreview}</div>
                <button type="button" className="btn primary" style={{ marginTop: 12, height: 48, borderRadius: 8, width: "100%" }} onClick={sendPayText}>
                  {tx("QUEUE THIS TEXT")}
                </button>
                <button type="button" className="btn" style={{ marginTop: 8, width: "100%" }} onClick={() => setTextPreview("")}>
                  {tx("Back")}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: 12, height: 48, borderRadius: 8, background: "var(--ink)", color: "#fff", font: "700 14px var(--display)", letterSpacing: ".06em", width: "100%" }}
                  onClick={sendPayText}
                >
                  {tx("SEND BY TEXT")}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: 8, height: 48, borderRadius: 8, background: "var(--bg)", border: "1px solid rgba(13,27,46,.2)", color: "var(--ink)", font: "700 14px var(--display)", letterSpacing: ".06em", width: "100%" }}
                  onClick={() => {
                    void navigator.clipboard?.writeText(payInfoText(ctx.vehicle, method, total)).catch(() => {})
                    ctx.toast(tx("Payment info copied."))
                  }}
                >
                  {tx("COPY PAYMENT INFO")}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: 8, width: "100%" }}
                  onClick={() => markPaid({ paymentMethod: method, payVia: payLabel(method) + " (manual confirm)" })}
                >
                  {tx("MARK AS PAID")}
                </button>
                <button type="button" className="btn" style={{ marginTop: 8, width: "100%" }} onClick={() => setPopup(null)}>
                  {tx("Close")}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
