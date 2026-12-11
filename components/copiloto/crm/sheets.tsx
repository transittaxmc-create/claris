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
 * Square Terminal API: this sheet creates a server-side Terminal checkout only after the seller OAuth connection,
 * AAL2 session, paired Production device and live-payment gate are valid. Copiloto polls Square and marks the trip paid
 * only after the provider Payment is retrieved and its status, amount, tip, currency and location are verified.
 * Sandbox uses a configured virtual Terminal device; no live charge is made while live payments remain disabled.
 *
 * Estado PAGADO (flujo de Miguel, 2026-11-28 10:15 EST): al pasar el
 * pago, la hoja muestra PAGADO con la referencia y la pregunta del
 * recibo (impreso / texto / email / ninguno), guardada como
 * receiptChoice. Nada se envía sin aprobación: SEND BY TEXT y el
 * recibo por texto crean mensajes en la cola aprobada (outbox).
 */
import { useMemo, useRef, useState } from "react"
import { calcPrice, specialFareMatch, specialFareProp, type FareForm } from "@/lib/crm/fare"
import { evalCalc } from "@/lib/crm/calculator"
import { hasTripReceipt } from "@/lib/crm/crm-cloud"
import { elapsedWaitMinutes } from "@/lib/crm/trip-timing"
import { paymentCompletionPatch } from "@/lib/crm/stage"
import { PaymentAuditPanel } from "./payment-audit-panel"
import { qrSvgPath } from "@/lib/crm/qr"
import type { CrmCtx } from "./ctx"
import { money, payIdOf, payInfoText, payPhoneOf, payQrPayload, payQrPhoto, paySendText, paymentConfigured, roundMoney, todayKey, zelleSendText } from "./helpers"
import { tx } from "./i18n"
import { PayLogo } from "./logos"
import { buildReceiptPng, shareOrDownloadReceiptPng } from "./receipt-png"
import { SquareCardCheckout } from "./square-card-checkout"
import { payLabel, type CRMReservation } from "./types"
import { T } from "@/lib/theme-tokens"

export function QrSvg({ text, size = 180 }: { text: string; size?: number }) {
  const qr = useMemo(() => qrSvgPath(text), [text])
  if (!qr) return <div className="notebox">{tx("The payment link is too long for a QR — use SEND BY TEXT or COPY.")}</div>
  return (
    <svg width={size} height={size} viewBox={`0 0 ${qr.total} ${qr.total}`} role="img" aria-label="QR" style={{ background: "#fff", borderRadius: 8 }}>
      <rect width={qr.total} height={qr.total} fill="#fff" />
      <path d={qr.d} fill={T.navy4} />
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
  const [expr, setExpr] = useState("")
  const calcResult = expr ? evalCalc(expr) : null
  const cur = calcResult !== null ? calcResult : parseFloat(text) || 0
  const key = (k: string) => {
    if (k === "C") { setExpr(""); return }
    if (k === "=") {
      const r = evalCalc(expr)
      if (r !== null) { setText(r.toFixed(2)); setExpr("") }
      return
    }
    setExpr((e) => (e + k).slice(0, 40))
  }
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
        {/* §168 calculadora (diseño de Miguel): 90+90, igual, y el
            resultado pasa solo al precio. Escribir directo sigue igual. */}
        <div style={{ marginTop: 10 }}>
          <div aria-live="polite" style={{ minHeight: 44, fontSize: 26, fontWeight: 800, textAlign: "right", padding: "6px 10px", border: "1.5px solid var(--border, #2a3a52)", borderRadius: 10 }}>
            {expr || "0"}{calcResult !== null && expr ? <span style={{ opacity: 0.65 }}> = {calcResult.toFixed(2)}</span> : null}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginTop: 8 }}>
            {["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "C", "0", ".", "+", "="].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => key(k)}
                style={{
                  gridColumn: k === "=" ? "span 4" : undefined,
                  minHeight: 54,
                  fontSize: 22,
                  fontWeight: 800,
                  borderRadius: 10,
                  border: "1.5px solid var(--border, #2a3a52)",
                  background: k === "=" ? "#F5C518" : "transparent",
                  color: k === "=" ? "#0B1A30" : "inherit",
                  cursor: "pointer",
                }}
              >
                {k}
              </button>
            ))}
          </div>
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
  const wait = elapsedWaitMinutes(r)
  const grace = r.pickupKind === "airport" ? 30 : 15
  return Math.max(0, wait - grace) * 1
}
/** P26 (decisión de Miguel, 2026-11-28): el hogar único del precio es
 *  el campo `fare`. Si la reserva lleva la tarifa preferencial del
 *  cliente (fareAllIn), el precio es CERRADO TODO INCLUIDO para los
 *  tolls y la espera: se registran en la reserva y en sus notas
 *  (registro de Miguel) pero NO se suman encima. La PROPINA sí suma
 *  también en fareAllIn (corrección E2-2, 2026-12-02): la Terminal
 *  de Square (calculateSquareCheckoutBreakdown) y el recibo del
 *  servidor (buildServerTripReceiptSnapshot) ya cobraban y
 *  totalizaban fare + propina en todo-incluido; esta pantalla era
 *  la única que enseñaba SOLO la tarifa, y lo enseñado no cuadraba
 *  con lo cobrado ni con lo impreso. Lo cerrado cierra tolls y
 *  espera — no la propina que el cliente decide dar. Sin el
 *  marcador, el camino estándar: fare + tolls + espera + propina
 *  (tip, línea aparte que SÍ suma — corrección 2026-12-01: el
 *  recibo debe cuadrar en $98, no $83). La propina puede venir en
 *  `tip` (modelo de producción) o en `tipAmount` (pila
 *  Square/Receipts): se toma el mayor de los dos, nunca la suma,
 *  para no contarla dos veces.
 *  TODAS las superficies de cobro pasan por aquí. */
/** Fuente ÚNICA de la propina en las superficies de cobro (arreglo
 *  2026-12-01, previo visual de Vera): el formulario de la reserva
 *  escribe `tipAmount` — ese es el campo que manda: es el que sube a
 *  la nube (reservationToRow → tip_amount) y el que baja. `tip` es el
 *  campo legado local que NO sube. La fila de cobro del Trip Detail
 *  pintaba solo `tip` y mostraba $0.00 mientras el CHARGE sumaba los
 *  $12 de `tipAmount`: la pantalla mostraba una propina y cobraba
 *  otra. Todo lo que pinte o sume la propina pasa por aquí: el mayor
 *  de los dos campos, nunca la suma (no contarla dos veces). */
export const tipOf = (r: CRMReservation): number =>
  Math.max(0, Number(r.tip) || 0, Number(r.tipAmount) || 0)

export const chargeTotal = (r: CRMReservation): number => {
  const tip = tipOf(r)
  return r.fareAllIn
    ? roundMoney((Number(r.fare) || 0) + tip)
    : roundMoney((Number(r.fare) || 0) + (Number(r.tolls) || 0) + waitFeeOf(r) + tip)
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
function openTripReceiptPrint(source: HTMLElement, onBlocked: () => void, reservedPopup?: Window | null): boolean {
  // Reserve the tab synchronously from the original tap when Square auth
  // may fail later; iOS Safari can block window.open after an awaited fetch.
  const popup = reservedPopup === undefined ? window.open("", "_blank") : reservedPopup
  if (!popup) {
    onBlocked()
    return false
  }
  const receipt = source.cloneNode(true) as HTMLElement
  receipt.querySelectorAll(".trip-receipt-actions").forEach((node) => node.remove())
  receipt.querySelectorAll("style").forEach((node) => node.remove())
  popup.document.open()
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trip Receipt</title><style>
    @page { size: auto; margin: 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 18px; color: #111827; background: #fff; font: 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .trip-receipt { width: 100%; max-width: 620px; margin: 0 auto; border: 0 !important; box-shadow: none !important; background: #fff !important; color: #111827 !important; }
    .trip-receipt .kv { display: flex; justify-content: space-between; gap: 14px; padding: 7px 0; border-bottom: 1px solid #e5e7eb; }
    .trip-receipt .lab { font-size: 11px; letter-spacing: .12em; font-weight: 700; }
    @media print { body { padding: 0; } }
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
  const name = reservation.passengerName || client?.name || "—"
  const total = chargeTotal(reservation)
  const cashAmount = Number(reservation.cashTendered)
  const cashValid = Number.isFinite(cashAmount) && cashAmount > 0
  const cash = reservation.paymentMethod === "Efectivo" && reservation.paid && cashValid ? money(cashAmount) : "NOT RECORDED"
  const body = [
    "Island City Transit — Trip Receipt",
    "Name: " + name,
    "Date: " + (reservation.serviceDate || "—"),
    "From: " + (reservation.pickupAddress || "—"),
    "To: " + (reservation.dropoffAddress || "—"),
    "Fare: " + money(reservation.fare),
    ...((!reservation.fareAllIn && waitFeeOf(reservation) > 0) ? ["Waiting: " + money(waitFeeOf(reservation))] : []),
    ...((Number(reservation.tolls) || 0) > 0 ? [reservation.fareAllIn ? "Tolls recorded (included in flat fare): " + money(reservation.tolls) : "Tolls: " + money(reservation.tolls)] : []),
    ...(tipOf(reservation) > 0 ? ["Tip: " + money(tipOf(reservation))] : []),
    "Total: " + money(total),
    ...(reservation.paymentMethod === "Efectivo" && reservation.paid && cashValid ? ["CASH PAID: " + cash, "Change: " + money(reservation.cashChange)] : []),
    reservation.paid ? "Payment: PAID · " + payLabel(reservation.paymentMethod) : "Payment: PENDING",
  ].join("\n")
  const exists = hasTripReceipt(reservation.receiptChoice)
  const markCreated = () => ctx.updateReservation(reservation.id, {
    receiptChoice: "created",
    updatedAt: new Date().toISOString(),
  })
  const print = async (source: HTMLElement | null) => {
    if (!source) { ctx.toast(tx("Receipt view is not ready. Reopen Trip Detail and try again.")); return }
    const usesSquareTerminal = reservation.paid && reservation.paymentMethod === "Square" && Boolean(reservation.payRef)
    // window.open must run directly inside the tap handler, before any await,
    // otherwise Safari/iOS may block the local-print fallback on auth failure.
    const reservedPrintWindow = usesSquareTerminal ? window.open("", "_blank") : undefined
    if (usesSquareTerminal) {
      try {
        const started = await fetch("/api/crm/square/receipt", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reservationId: reservation.id, duplicate: reservation.receiptChoice === "print" || reservation.receiptChoice === "reprint" }) })
        const created = await started.json()
        if (!started.ok) {
          // Printing the receipt already displayed in Trip Detail is a local
          // browser action. It must remain available even when the optional
          // Square Terminal session/MFA is unavailable. Terminal printing
          // itself stays protected by the authenticated server endpoint.
          if ([401, 403].includes(started.status) || created.error === "unauthorized" || created.error === "mfa_required") {
            const opened = openTripReceiptPrint(source, () => ctx.toast(tx("Printing was blocked. Open this page in Safari and try Print again.")), reservedPrintWindow)
            if (opened) ctx.toast(tx("Opened the Trip Detail receipt for local printing. Square Terminal printing requires an authenticated, verified session."))
            return
          }
          throw new Error(created.message || created.error || "square_receipt_request_failed")
        }
        if (!created.receiptActionId) throw new Error("Square did not return a receipt action ID.")
        for (let i = 0; i < 60; i++) {
          await new Promise((resolve) => setTimeout(resolve, 2000))
          const check = await fetch("/api/crm/square/receipt/" + encodeURIComponent(created.receiptActionId), { credentials: "same-origin", cache: "no-store" })
          const state = await check.json()
          if (check.status === 401 || check.status === 403 || state.error === "unauthorized" || state.error === "mfa_required") {
            const opened = openTripReceiptPrint(source, () => ctx.toast(tx("Printing was blocked. Open this page in Safari and try Print again.")), reservedPrintWindow)
            if (opened) ctx.toast(tx("Opened the Trip Detail receipt for local printing. Square Terminal printing requires an authenticated, verified session."))
            return
          }
          if (!check.ok) throw new Error(state.message || state.error || "Square receipt status could not be checked.")
          if (state.status === "COMPLETED") { reservedPrintWindow?.close(); ctx.updateReservation(reservation.id, { receiptChoice: created.duplicate ? "reprint" : "print", updatedAt: new Date().toISOString() }); ctx.toast(tx("Square Terminal receipt printed.")); return }
          if (["FAILED", "CANCELED", "CANCELLED"].includes(state.status)) throw new Error("Square Terminal could not complete the receipt.")
        }
        reservedPrintWindow?.close()
        ctx.toast(tx("Square Terminal receipt is still pending. Check the terminal before retrying."))
      } catch (error) { reservedPrintWindow?.close(); ctx.toast(error instanceof Error ? error.message : tx("Square Terminal receipt failed.")) }
      return
    }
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
      const phone = (client?.phone || reservation.passengerPhone || "").replace(/\D/g, "")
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
            {tipOf(reservation) > 0 && <div className="kv"><span>{tx("Tip")}</span><b>{money(tipOf(reservation))}</b></div>}
            <div className="kv"><span>{tx("Total")}</span><b>{money(total)}</b></div>
            {reservation.paymentMethod === "Efectivo" && reservation.paid
              ? <><div className="kv"><span>{tx("CASH PAID")}</span><b>{cash}</b></div><div className="kv"><span>{tx("Change")}</span><b>{money(reservation.cashChange)}</b></div></>
              : <div className="kv"><span>{tx("Cash")}</span><b>{cash}</b></div>}
            <div style={{ marginTop: 8, fontWeight: 800, color: reservation.paid ? "#15803d" : "var(--muted)" }}>
              {reservation.paid ? "PAID · " + payLabel(reservation.paymentMethod) : tx("PAYMENT PENDING")}
            </div>
          </div>
          <div className="trip-receipt-actions" style={{ fontSize: 11, color: "var(--muted)", marginTop: 7 }}>
            {tx("Share actions open a prepared draft. Nothing is sent automatically.")}
          </div>
        </>
      )}
      {reservation.paid && <PaymentAuditPanel key={reservation.id} ctx={ctx} reservation={reservation} />}
    </section>
  )
}

const RECEIPT_LABEL: Record<string, string> = {
  print: "Print dialog requested — printing not confirmed",
  text: "Queued for text — delivery not confirmed",
  email: "Email draft requested — not sent automatically",
  none: "No receipt",
}

/** Baldosas de método de la hoja de cobro — REFERENCIA ÚNICA: la foto
 *  de Miguel del 2026-12-05 (Trip Detail con la hoja de cobro). SOLO
 *  estos 8, en este orden, con los logos tal como se ven en la foto:
 *  Stripe = glifo "S" oficial con degradado + "Stripe" en itálica
 *  debajo (stripe-s.svg, derivado del wordmark oficial); Zelle = la
 *  "Z" oficial dentro del círculo morado de la marca (zelle-z.svg,
 *  derivado del lockup oficial); Cash App = icono oficial verde;
 *  Venmo = la "V" oficial en azul (venmo-v.svg, derivada del icono
 *  oficial); PayPal = monograma oficial (paypal-p.svg, recorte del
 *  lockup oficial); Apple Pay / Google Pay = la marca oficial sobre
 *  pastilla blanca, como en la foto; Cash = billete verde.
 *  `internal` es el valor que ya usa TODA la lógica existente de cobro
 *  (charge(), popups, markManualPaid, recibos): la baldosa "Stripe"
 *  (tarjeta) entra por el flujo de tarjeta existente ("Square") SIN
 *  tocar ningún handler; "Cash" es el "Efectivo" de siempre. */
const PAY_TILES: { key: string; label: string; internal: string; img: string; light?: boolean; script?: boolean }[] = [
  { key: "stripe", label: "Stripe", internal: "Square", img: "/pay/stripe-s.svg", script: true },
  { key: "zelle", label: "Zelle", internal: "Zelle", img: "/pay/zelle-z.svg" },
  { key: "cashapp", label: "Cash App", internal: "Cash App", img: "/pay/cashapp.svg" },
  { key: "venmo", label: "Venmo", internal: "Venmo", img: "/pay/venmo-v.svg" },
  { key: "paypal", label: "PayPal", internal: "PayPal", img: "/pay/paypal-p.svg" },
  { key: "applepay", label: "Apple Pay", internal: "Apple Pay", img: "/pay/apple.svg", light: true },
  { key: "googlepay", label: "Google Pay", internal: "Google Pay", img: "/pay/googlepay.svg", light: true },
  { key: "cash", label: "Cash", internal: "Efectivo", img: "/pay/cash.svg" },
]

export function PaySheet({ ctx }: { ctx: CrmCtx }) {
  // P2-03: paySel puede traer UN id (cobro simple) o "group:id1,id2,…"
  // (CHARGE ALL de CHARGES): la hoja cobra el GRUPO COMPLETO del
  // cliente en una sola acción — total agregado y cada reserva del
  // grupo queda PAID dentro de la misma acción.
  const sel = ctx.ui.paySel || ""
  const groupIds = sel.startsWith("group:") ? sel.slice("group:".length).split(",").filter(Boolean) : null
  const group = groupIds ? ctx.reservations.filter((x) => groupIds.includes(x.id)) : null
  const r = group ? group[0] : ctx.reservations.find((x) => x.id === sel)
  // §108 (2026-12-05): la hoja ABRE con Stripe seleccionado — borde
  // dorado e insignia ✓ — exactamente como en la foto de referencia
  // de Miguel. PAY_TILES[0] es Stripe (su valor interno es el flujo
  // de tarjeta de siempre, "Square"); antes el estado nacía vacío y
  // ninguna baldosa salía elegida al abrir.
  const [method, setMethod] = useState(PAY_TILES[0].internal)
  const [popup, setPopup] = useState<null | "square" | "cash" | "app">(null)
  const [done, setDone] = useState(false)
  const [squarePaymentRef, setSquarePaymentRef] = useState("")
  const [squareReservationUpdated, setSquareReservationUpdated] = useState<boolean | null>(null)
  const [squareAttempt, setSquareAttempt] = useState<{ reservationId: string; key: string; uncertain: boolean } | null>(null)
  const [priceEdit, setPriceEdit] = useState(false)
  const [tenderedN, setTenderedN] = useState(0)
  const [cashPaymentBusy, setCashPaymentBusy] = useState(false)
  const [cashPaymentKey, setCashPaymentKey] = useState<{ reservationId: string; key: string } | null>(null)
  const [textPreview, setTextPreview] = useState("")
  const [squareBusy, setSquareBusy] = useState(false)
  const [squareCheckoutId, setSquareCheckoutId] = useState<string | null>(null)
  const [squareMessage, setSquareMessage] = useState("")
  const [externalReceivedN, setExternalReceivedN] = useState(0)
  const [manualPaymentBusy, setManualPaymentBusy] = useState(false)
  const [squareCashBusy, setSquareCashBusy] = useState(false)
  const [cashAppInvoiceBusy, setCashAppInvoiceBusy] = useState(false)
  const [cashAppInvoiceId, setCashAppInvoiceId] = useState<string | null>(null)
  const [cashAppInvoiceUrl, setCashAppInvoiceUrl] = useState("")
  const [cashAppInvoiceMessage, setCashAppInvoiceMessage] = useState("")
  const [cashAppInvoiceTextPreview, setCashAppInvoiceTextPreview] = useState("")
  const [receiptPngBusy, setReceiptPngBusy] = useState(false)
  if (!r) return null
  const targets: CRMReservation[] = group ?? [r]
  const client = ctx.clients.find((c) => c.id === r!.clientId)
  const total = group ? roundMoney(targets.reduce((s, x) => s + chargeTotal(x), 0)) : chargeTotal(r)
  const fareSum = roundMoney(targets.reduce((s, x) => s + (Number(x.fare) || 0), 0))
  // P26: en una reserva todo-incluido los peajes y la espera NO entran
  // al desglose del cobro (quedan en el registro de la reserva).
  const tollsSum = roundMoney(targets.reduce((s, x) => s + (x.fareAllIn ? 0 : Number(x.tolls) || 0), 0))
  const tollsIncludedSum = roundMoney(targets.reduce((s, x) => s + (x.fareAllIn ? Number(x.tolls) || 0 : 0), 0))
  const waitSum = roundMoney(targets.reduce((s, x) => s + (x.fareAllIn ? 0 : waitFeeOf(x)), 0))
  // E2-2 (2026-12-02): la propina entra al desglose también en las
  // reservas todo-incluido — chargeTotal ya la suma en fareAllIn, y
  // esta fila Tip es la que la enseña; si se quedara en 0 para las
  // todo-incluido, el desglose no cuadraría con el CHARGE.
  const tipSum = roundMoney(targets.reduce((s, x) => s + tipOf(x), 0))
  const anyAllIn = targets.some((x) => x.fareAllIn)
  const firstName = (r!.passengerName || client?.name || "there").split(" ")[0]
  const close = () => ctx.patchUi({ paySel: null })
  const receiptChoice = r.receiptChoice && r.receiptChoice !== "created" ? r.receiptChoice : ""

  async function requestSquareTerminalReceipt(reservationId: string) {
    try {
      const response = await fetch("/api/crm/square/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId, duplicate: false }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (result.error === "paired_production_terminal_required") {
          ctx.toast(tx("Payment is recorded. Pair the Production Square Terminal to print its receipt."))
          return
        }
        throw new Error(result.error || "square_receipt_request_failed")
      }
      if (!result.receiptActionId) throw new Error("square_receipt_action_id_missing")
      let status = String(result.status || "CREATING")
      for (let attempt = 0; attempt < 20 && ["CREATING", "PENDING", "IN_PROGRESS"].includes(status); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 1500))
        const poll = await fetch("/api/crm/square/receipt/" + encodeURIComponent(result.receiptActionId), { cache: "no-store" })
        const current = await poll.json()
        if (!poll.ok) throw new Error(current.error || "square_receipt_status_failed")
        status = String(current.status || status)
      }
      if (status === "COMPLETED") ctx.toast(tx("Square confirmed the receipt print on the paired Terminal."))
      else if (["FAILED", "CANCELED", "CANCELLED"].includes(status)) ctx.toast(tx("Payment is recorded, but the Square Terminal could not print the receipt. Review Payment Audit."))
      else ctx.toast(tx("Payment is recorded. Square Terminal receipt printing is still pending; check the terminal before retrying."))
    } catch (error) {
      ctx.toast(error instanceof Error ? error.message : tx("Payment is recorded, but Square receipt printing could not be confirmed."))
    }
  }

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
        ...paymentCompletionPatch(t, new Date().toISOString()),
        updatedAt: new Date().toISOString(),
      })
    })
    setPopup(null)
    setDone(true)
    const payVia = String(patch.payVia || "")
    if (["Square Terminal", "Square Invoice Card", "Square Cash App Pay"].includes(payVia) && typeof patch.payRef === "string" && patch.payRef) {
      void requestSquareTerminalReceipt(targets[0].id)
    }
  }

  async function markManualPaid(patch: Partial<CRMReservation>) {
    if (!r) return
    const paymentMethod = String(patch.paymentMethod || method)
    if (!["Zelle", "Venmo", "Bank Transfer", "Cash App", "PayPal", "Apple Pay", "Google Pay"].includes(paymentMethod)) {
      ctx.toast(tx("Choose a supported external payment method."))
      return
    }
    if (group || targets.length !== 1) {
      ctx.toast(tx("Record external payments one trip at a time so Square and the receipt reconcile exactly."))
      return
    }
    const amountReceivedCents = Math.round(externalReceivedN * 100)
    const expectedCents = Math.round(chargeTotal(r) * 100)
    if (!Number.isSafeInteger(amountReceivedCents) || amountReceivedCents <= 0) {
      ctx.toast(tx("Enter the exact amount received before confirming this payment."))
      return
    }
    if (amountReceivedCents !== expectedCents) {
      ctx.toast(tx("The amount received must match the trip total. Do not mark a partial or overpayment as PAID."))
      return
    }
    setManualPaymentBusy(true)
    try {
      const synced = await fetch("/api/crm/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upsertReservations: targets }),
      })
      const syncData = await synced.json().catch(() => ({})) as { ok?: boolean; written?: { reservations?: string[] } }
      if (!synced.ok || !syncData.ok || !targets.every(t => syncData.written?.reservations?.includes(t.id))) {
        throw new Error(tx("Trip and tip details could not be saved. The Square external record was not created."))
      }
      const response = await fetch("/api/crm/square/external", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: r.id, paymentMethod, amountReceivedCents }),
      })
      const result = await response.json()
      if (!response.ok && ["square_not_connected", "square_application_credentials_not_configured", "live_payments_disabled"].includes(result.error)) {
        const paidAt = new Date().toISOString()
        ctx.updateReservation(r.id, {
          paymentMethod,
          payVia: payLabel(paymentMethod) + " (manual confirmation)",
          payRef: "",
          paid: true,
          paidAt,
          cashTendered: 0,
          cashChange: 0,
          ...paymentCompletionPatch(r, paidAt),
          updatedAt: paidAt,
        })
        setPopup(null)
        setDone(true)
        ctx.toast(tx("Payment recorded and the receipt is ready. Square is not connected, so this transfer was not sent to Square. Confirm the funds in your own account."))
        return
      }
      if (!response.ok) throw new Error(result.error || "square_external_payment_failed")
      if (!result.paymentId || result.sourceType !== "EXTERNAL" || !result.eventId) {
        throw new Error("square_external_provider_and_audit_confirmation_missing")
      }
      const paidAt = typeof result.paidAt === "string" ? result.paidAt : new Date().toISOString()
      ctx.updateReservation(r.id, {
        paymentMethod,
        payVia: "Square External",
        payRef: result.paymentId,
        paid: true,
        paidAt,
        cashTendered: 0,
        cashChange: 0,
        ...paymentCompletionPatch(r, paidAt),
        updatedAt: paidAt,
      })
      setPopup(null)
      setDone(true)
      ctx.toast(tx("Your confirmation of received funds was saved. Square confirmed the EXTERNAL bookkeeping record; it does not verify the bank or P2P transfer itself."))
      void requestSquareTerminalReceipt(r.id)
    } catch (error) {
      ctx.toast(error instanceof Error ? error.message : tx("Square external payment could not be recorded."))
    } finally {
      setManualPaymentBusy(false)
    }
  }

  async function recordSquareCashPayment() {
    if (group || targets.length !== 1) { ctx.toast(tx("Record cash one trip at a time so Square and the trip receipt reconcile exactly.")); return }
    const cashTendered = tenderedN
    if (!Number.isFinite(cashTendered) || cashTendered <= 0) {
      ctx.toast(tx("Enter the exact cash amount received before confirming payment."))
      return
    }
    const cashTenderedCents = Math.round(cashTendered * 100)
    if (!Number.isSafeInteger(cashTenderedCents) || cashTenderedCents <= 0) {
      ctx.toast(tx("Enter a valid cash amount in dollars and cents."))
      return
    }
    setSquareCashBusy(true)
    try {
      const synced = await fetch("/api/crm/state", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ upsertReservations: targets }) })
      const syncData = await synced.json().catch(() => ({})) as { ok?: boolean; written?: { reservations?: string[] } }
      if (!synced.ok || !syncData.ok || !targets.every(t => syncData.written?.reservations?.includes(t.id))) throw new Error(tx("Trip and tip details could not be saved. The Square cash record was not created."))
      const response = await fetch("/api/crm/square/cash", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reservationId: r!.id, cashTenderedCents }) })
      const result = await response.json()
      if (!response.ok && ["square_not_connected", "square_application_credentials_not_configured", "live_payments_disabled"].includes(result.error)) {
        const paidAt = new Date().toISOString()
        const change = Math.max(0, Math.round((cashTendered - total) * 100) / 100)
        ctx.updateReservation(r!.id, { paymentMethod: "Efectivo", payVia: "Cash (manual confirmation)", payRef: "", cashTendered, cashChange: change, paid: true, paidAt, ...paymentCompletionPatch(r!, paidAt), updatedAt: paidAt })
        setPopup(null); setDone(true)
        ctx.toast(tx("Cash is recorded and the receipt is ready. Square is not connected, so this payment was not sent to Square."))
        return
      }
      if (!response.ok) throw new Error(result.error || "square_cash_payment_failed")
      if (!result.paymentId || result.sourceType !== "CASH" || !result.eventId) throw new Error("square_cash_provider_and_audit_confirmation_missing")
      const paidAt = typeof result.paidAt === "string" ? result.paidAt : new Date().toISOString()
      ctx.updateReservation(r!.id, { paymentMethod: "Efectivo", payVia: "Square Cash", payRef: result.paymentId, cashTendered: cashTenderedCents / 100, cashChange: Number(result.cashChangeCents || 0) / 100, paid: true, paidAt, ...paymentCompletionPatch(r!, paidAt), updatedAt: paidAt })
      setPopup(null); setDone(true); ctx.toast(tx("Cash recorded in Square as CASH and verified in the payment audit."))
      void requestSquareTerminalReceipt(r!.id)
    } catch (error) { ctx.toast(error instanceof Error ? error.message : tx("Square cash payment could not be recorded.")) }
    finally { setSquareCashBusy(false) }
  }

  function charge() {
    if (!method) {
      ctx.toast(tx("Choose a payment method first."))
      return
    }
    if (["Zelle", "Venmo", "Cash App", "PayPal"].includes(method) && !paymentConfigured(ctx.vehicle, method)) {
      ctx.toast(tx("Set this payment method once in Settings. The demo details are not sent."))
      ctx.patchUi({ settings: true })
      return
    }
    if (method === "Square") {
      // §160 (Miguel, 2026-12-11): Square desconectado por completo.
      // La baldosa de tarjeta es Stripe; el cobro con tarjeta se
      // activa cuando su cuenta Stripe esté lista. Nada llama a
      // Square desde aquí.
      ctx.toast(tx("Stripe is the card merchant. Card charging activates when your Stripe account is ready. Square is disconnected."))
      return
    }
    else if (method === "Efectivo") setPopup("cash")
    else if (method === "Cuenta") {
      for (const t of targets) {
        ctx.updateReservation(t.id, { paymentMethod: "Cuenta", ...paymentCompletionPatch(t, new Date().toISOString()), updatedAt: new Date().toISOString() })
      }
      ctx.toast(tx("Left on account — it stays in CHARGES as owed."))
      close()
    } else { setExternalReceivedN(total); setPopup("app") }
  }

  /** Propina rápida (spec 2026-12-05, punto 4): el % se aplica sobre
   *  el subtotal del viaje (fare + tolls + waiting, sin la propina) y
   *  SOLO llena el campo Tip ($) — el mismo tipAmount de siempre. En
   *  grupo, cada viaje recibe el % de SU subtotal. */
  function applyQuickTip(pct: number) {
    for (const t of targets) {
      const sub = (Number(t.fare) || 0) + (t.fareAllIn ? 0 : (Number(t.tolls) || 0) + waitFeeOf(t))
      ctx.updateReservation(t.id, { tipAmount: Math.max(0, roundMoney((sub * pct) / 100)), updatedAt: new Date().toISOString() })
    }
  }

  /** Recibo como IMAGEN PNG (spec 2026-12-05, punto 7): misma
   *  información que la tarjeta blanca de PAGADO; se comparte por la
   *  hoja del sistema (WhatsApp/SMS) o se descarga. */
  async function shareReceiptPng() {
    if (!r) return
    setReceiptPngBusy(true)
    try {
      const pm = r.paymentMethod || method
      const blob = await buildReceiptPng({
        clientName: r.passengerName || client?.name || "—",
        dateLine: (r.serviceDate || "—") + (r.pickupTime ? " · " + r.pickupTime : ""),
        routeLine: (r.pickupAddress || "—") + " → " + (r.dropoffAddress || "—"),
        fare: money(fareSum),
        tolls: money(tollsSum),
        waiting: money(waitSum),
        tip: money(tipSum),
        total: money(total),
        paymentLabel: payLabel(pm),
        card: pm === "Square",
      })
      const how = await shareOrDownloadReceiptPng(blob, "recibo-" + r.id + ".png")
      ctx.toast(tx(how === "shared" ? "Receipt image shared." : "Receipt image downloaded."))
    } catch {
      ctx.toast(tx("The receipt image could not be created."))
    } finally {
      setReceiptPngBusy(false)
    }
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
      if (["REFUNDED", "PARTIALLY_REFUNDED"].includes(result.status)) {
        const message = tx("Square reports a refund or partial refund. The trip remains marked PAID in Copiloto until an operator reviews the payment audit; no automatic reversal was applied.")
        setCashAppInvoiceMessage(message)
        ctx.toast(message)
        return
      }
      if (["CANCELED", "FAILED"].includes(result.status)) {
        const message = tx("Square reports that this invoice was canceled or failed. Copiloto did not change the trip's payment status; review Payment Audit before taking further action.")
        setCashAppInvoiceMessage(message)
        ctx.toast(message)
        return
      }
      setCashAppInvoiceMessage(tx("Square has not confirmed a new payment state. No automatic change was made to the trip's payment status."))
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
    if (choice === "email" && !client?.email) { ctx.toast(tx("This client has no email on file — the receipt was not sent and the choice was not saved. Add the email in the client file first.")); return }
    if (choice === "print" && r && (r.paymentMethod === "Square" || method === "Square") && r.payRef) {
      try {
        const started = await fetch("/api/crm/square/receipt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reservationId: r.id, duplicate: false }) })
        const created = await started.json()
        if (!started.ok) throw new Error(created.error || "square_receipt_request_failed")
        for (let i = 0; i < 60; i++) {
          await new Promise((resolve) => setTimeout(resolve, 2000))
          const check = await fetch("/api/crm/square/receipt/" + encodeURIComponent(created.receiptActionId), { cache: "no-store" })
          const state = await check.json()
          if (state.status === "COMPLETED") { for (const t of targets) ctx.updateReservation(t.id, { receiptChoice: "print" }); ctx.toast(tx("Square Terminal receipt printed.")); return }
          if (["FAILED", "CANCELED", "CANCELLED"].includes(state.status)) throw new Error("Square Terminal could not complete the receipt.")
        }
        ctx.toast(tx("Square Terminal receipt is still pending. Check the terminal before retrying."))
      } catch (error) { ctx.toast(error instanceof Error ? error.message : tx("Square Terminal receipt failed.")) }
      return
    }
    const cashTendered = r!.paymentMethod === "Efectivo" ? Number(r!.cashTendered) : 0
    if (r!.paymentMethod === "Efectivo" && (!Number.isFinite(cashTendered) || cashTendered <= 0)) {
      ctx.toast(tx("Cash amount is missing. Correct the payment record before issuing this receipt."))
      return
    }
    const cashChangeAmount = r!.paymentMethod === "Efectivo" ? Math.max(0, Number(r!.cashChange) || 0) : 0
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
      ...(r!.paymentMethod === "Efectivo" ? ["CASH PAID: " + money(cashTendered), "Change: " + money(cashChangeAmount)] : []),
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

  async function recordCashInSquare() {
    if (!ctx.signedIn || group) {
      ctx.toast(tx("Square Sandbox cash recording requires a signed-in CRM session and one reservation."))
      return
    }
    const key = cashPaymentKey?.reservationId === r!.id ? cashPaymentKey.key : crypto.randomUUID()
    setCashPaymentKey({ reservationId: r!.id, key })
    setCashPaymentBusy(true)
    try {
      const response = await fetch("/api/square/payments/cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: r!.clientId || null,
          reservationId: r!.id,
          amountMinor: Math.round(total * 100),
          cashTenderedMinor: Math.round((cashT || total) * 100),
          idempotencyKey: key,
        }),
      })
      const result = await response.json().catch(() => ({})) as {
        ok?: boolean
        error?: string
        squarePaymentId?: string
        status?: string
        changeMinor?: number
        duplicate?: boolean
        reservationUpdated?: boolean | null
      }
      if (response.ok && result.ok && result.status === "completed" && result.squarePaymentId) {
        setSquarePaymentRef(result.squarePaymentId)
        setSquareReservationUpdated(result.reservationUpdated ?? null)
        setCashPaymentKey(null)
        ctx.refreshCloud()
        setPopup(null)
        setDone(true)
        ctx.toast(tx("Cash payment recorded in Square Sandbox."))
      } else if (response.status === 202 || result.error === "provider_unknown" || result.status === "approved" || result.status === "pending" || result.status === "unknown") {
        ctx.toast(tx("Square payment status is uncertain. Retry this same action; do not start another payment."))
      } else if (result.error === "not_connected") {
        ctx.toast(tx("Connect Square Sandbox in Settings before recording this payment."))
      } else if (result.error === "idempotency_conflict" || result.error === "duplicate_in_progress") {
        ctx.toast(tx("This payment is already being processed. Refresh its status before trying again."))
      } else {
        if (result.error === "square_payment_failed") setCashPaymentKey({ reservationId: r!.id, key: crypto.randomUUID() })
        ctx.toast(tx("Square Sandbox cash payment failed. The reservation was not marked paid."))
      }
    } catch {
      ctx.toast(tx("Square payment status is uncertain. Retry this same action; do not start another payment."))
    } finally {
      setCashPaymentBusy(false)
    }
  }

  return (
    <div className="sheetwrap paywrap">
      <div className="sheet pay">
        {!done ? (
          <>
            {/* Encabezado EXACTO de la foto de referencia (2026-12-05):
                "‹ Back" dorado a la izquierda (= cerrar la hoja) y
                "Trip Detail" centrado. Sin botón ✕ ni título CHARGE. */}
            <div className="pay2-top">
              <button type="button" className="pay2-back" onClick={close}>‹ {tx("Back")}</button>
              <span className="pay2-title">{tx("Trip Detail")}</span>
              <span aria-hidden="true" />
            </div>
            <div className="pay2-head">
              <div
                className="pay2-total"
                style={{ cursor: group ? "default" : "pointer" }}
                title={group ? undefined : tx("Tap to adjust the price")}
                onClick={() => { if (!group) setPriceEdit(true) }}
              >
                <span className="pay2-amount">{money(total)}</span>
                {!group && <span className="pay2-pencil">✎</span>}
              </div>
              {group ? (
                <>
                  <p className="pay2-client"><b>Cliente {client?.name || r!.passengerName || "—"}</b> <span className="pay2-dim">· {targets.length} {tx("trips")}</span></p>
                  {targets.map((t) => (
                    <p key={t.id} className="pay2-route">
                      {t.serviceDate} · {t.pickupAddress || "—"} → {t.dropoffAddress || "—"} — {money(chargeTotal(t))}
                    </p>
                  ))}
                </>
              ) : (
                <>
                  <p className="pay2-client"><b>Cliente {r!.passengerName || client?.name || "—"}</b> <span className="pay2-dim">· {r!.serviceDate}</span></p>
                  <p className="pay2-route">{r!.pickupAddress || "—"} → {r!.dropoffAddress || "—"}</p>
                </>
              )}
            </div>
            <div className="pay2-box">
              <div className="pay2-rows">
                <div className="pay2-row">
                  <span>{tx("Fare")}</span>
                  <b>{money(fareSum)}</b>
                </div>
                <div className="pay2-row">
                  <span>{tx("Tolls")}</span>
                  <b>{money(tollsSum)}</b>
                </div>
                <div className="pay2-row">
                  <span>{tx("Waiting")}</span>
                  <b>{money(waitSum)}</b>
                </div>
                <div className="pay2-row">
                  <span>{tx("Tip")}</span>
                  <b>{money(tipSum)}</b>
                </div>
                {group ? (
                  targets.map((t) => (
                    <div key={t.id} className="pay2-row">
                      <span>{tx("Tip ($)")} · {t.serviceDate}</span>
                      <span className="pay2-tipinput">
                        <MoneyField
                          value={Number(t.tipAmount) || 0}
                          disabled={squareBusy}
                          onChange={(n) => ctx.updateReservation(t.id, { tipAmount: Math.max(0, n), updatedAt: new Date().toISOString() })}
                        />
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="pay2-row">
                    <span>{tx("Tip ($)")}</span>
                    <span className="pay2-tipinput">
                      <MoneyField
                        value={Number(r.tipAmount) || 0}
                        disabled={squareBusy}
                        onChange={(n) => ctx.updateReservation(r.id, { tipAmount: Math.max(0, n), updatedAt: new Date().toISOString() })}
                      />
                    </span>
                  </div>
                )}
              </div>
            </div>
            {anyAllIn && (
              <p className="notebox" style={{ margin: "10px 0 0" }}>
                {tx("Preferential rate — all-inclusive: tolls and waiting are not added on top; the tip is added, as on the receipt.")}
              </p>
            )}
            <p className="pay2-seclab">Propina rápida</p>
            <div className="pay2-tipbtns">
              {[10, 15, 20].map((pct) => (
                <button key={pct} type="button" className="pay2-tipbtn" onClick={() => applyQuickTip(pct)}>
                  {pct}%
                </button>
              ))}
            </div>
            <p className="pay2-seclab">{tx("METHOD")}</p>
            <div className="pay2-grid">
              {PAY_TILES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={"pay2-tile" + (method === t.internal ? " on" : "")}
                  onClick={() => setMethod(t.internal)}
                  aria-label={t.label}
                  aria-pressed={method === t.internal}
                >
                  {method === t.internal && <span className="pay2-badge">✓</span>}
                  {t.script ? (
                    <span className="pay2-stripe">
                      <img src={t.img} alt={t.label} />
                      <span className="pay2-script">Stripe</span>
                    </span>
                  ) : (
                    <span className={"pay2-zone" + (t.light ? " light" : "")}>
                      <img src={t.img} alt={t.label} />
                    </span>
                  )}
                  <span className="pay2-name">{t.label}</span>
                </button>
              ))}
            </div>
            <button type="button" className="pay2-charge" onClick={charge}>
              ✓ {tx("CHARGE")} {money(total)}
            </button>
            <button type="button" className="pay2-later" onClick={close}>
              {tx("CHARGE LATER")}
            </button>
          </>
        ) : (
          <div style={{ textAlign: "center", padding: "10px 4px 4px" }}>
            <p className="lab" style={{ fontSize: 13 }}>{tx("TRIP FINISHED")}</p>
            <p style={{ font: "700 26px var(--display)", margin: "10px 0 0" }}>{r!.passengerName || client?.name || "—"}</p>
            <p style={{ color: "var(--muted)", fontWeight: 600, margin: "4px 0 0" }}>
              {group ? `${targets.length} ${tx("trips")} · ${client?.name || ""}` : `${r!.pickupAddress || ""} → ${r!.dropoffAddress || ""}`}
            </p>
            <p className="digits" style={{ marginTop: 12 }}>
              {tx("PAID")} {money(total)}
            </p>
            <p className="kv" style={{ justifyContent: "center", gap: 8 }}>
              <span>{payLabel(r!.paymentMethod || method)}</span>
              {(squarePaymentRef || r!.payRef) ? <b>{squarePaymentRef || r!.payRef}</b> : null}
            </p>
            {/* Recibo blanco (spec 2026-12-05, punto 7): exactamente la
                misma información que la imagen PNG que se comparte. */}
            <div className="pay2-receipt">
              <p className="pay2-r-title">RECIBO</p>
              <div className="pay2-r-meta">
                <span>Cliente</span>
                <b>{r!.passengerName || client?.name || "—"}</b>
              </div>
              <div className="pay2-r-meta">
                <span>Fecha</span>
                <b>{r!.serviceDate}{r!.pickupTime ? " · " + r!.pickupTime : ""}</b>
              </div>
              <div className="pay2-r-meta">
                <span>Ruta</span>
                <b>{r!.pickupAddress || "—"} → {r!.dropoffAddress || "—"}</b>
              </div>
              <div className="pay2-r-rows">
                <div><span>Fare</span><b>{money(fareSum)}</b></div>
                <div><span>Tolls</span><b>{money(tollsSum)}</b></div>
                <div><span>Waiting</span><b>{money(waitSum)}</b></div>
                <div><span>Tip</span><b>{money(tipSum)}</b></div>
              </div>
              <div className="pay2-r-total">
                <span>Total</span>
                <b>{money(total)}</b>
              </div>
              <div className="pay2-r-meta">
                <span>Pago</span>
                <b>{payLabel(r!.paymentMethod || method)}</b>
              </div>
              {(r!.paymentMethod || method) === "Square" && (
                <>
                  <div className="pay2-r-stripe"><img src="/pay/stripe.svg" alt="Stripe" /></div>
                  <p className="pay2-r-secure">✓ Pago seguro con Stripe</p>
                </>
              )}
              <p className="pay2-r-thanks">Gracias por viajar</p>
            </div>
            <button type="button" className="btn" style={{ marginTop: 10, width: "100%", minHeight: 48 }} disabled={receiptPngBusy} onClick={() => void shareReceiptPng()}>
              {receiptPngBusy ? tx("PLEASE WAIT…") : tx("Receipt image (PNG)")}
            </button>
            {squareReservationUpdated === false && (
              <div className="notebox">{tx("Square completed the payment, but Claris could not update the reservation. Refresh the CRM before attempting another charge.")}</div>
            )}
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
          value={Number(r!.fare) || 0}
          onClose={() => setPriceEdit(false)}
          onApply={(n) => {
            // P26: el marcador todo-incluido sigue al precio — si el
            // precio tecleado ES la tarifa preferencial del cliente
            // para esta ruta, el cobro queda cerrado; cualquier otro
            // número es decisión manual de Miguel y manda el camino
            // estándar (fare + tolls + espera).
            let fareAllIn = false
            if (client && r!.pickupAddress.trim() && r!.dropoffAddress.trim()) {
              const ff: FareForm = {
                pickupKind: r!.pickupKind, airport: r!.airport, pickupAddress: r!.pickupAddress,
                dropoffAddress: r!.dropoffAddress, stopAddress: r!.stopAddress,
                serviceDate: r!.serviceDate, pickupTime: r!.pickupTime, waitMinutes: r!.waitMinutes,
              }
              const c = calcPrice(ff)
              const sf = specialFareMatch(client, c.za, c.zb) || specialFareProp(client, ff, c)
              const sfPrice = sf ? ("price" in sf ? sf.price : sf.prop) : 0
              fareAllIn = sfPrice > 0 && n === sfPrice
            }
            ctx.updateReservation(r!.id, { fare: n, fareAllIn, updatedAt: new Date().toISOString() })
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
            <div className="notebox" style={{ marginTop: 12 }}>
              <b>{tx("SQUARE PAYMENT LINK — CARD OR CASH APP PAY")}</b>
              <p>{tx("Creates a Square-hosted invoice. The customer pays online; Copiloto verifies the completed Square Payment before marking the trip paid. The link is not sent automatically.")}</p>
              <button type="button" className="btn" style={{ marginTop: 8, width: "100%", minHeight: 44 }} disabled={cashAppInvoiceBusy} onClick={() => void createCashAppInvoice()}>{cashAppInvoiceBusy ? tx("PLEASE WAIT…") : tx("CREATE SQUARE PAYMENT LINK")}</button>
              {cashAppInvoiceUrl && <><p style={{ overflowWrap: "anywhere", marginTop: 8 }}>{cashAppInvoiceUrl}</p>
                <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} onClick={() => { void navigator.clipboard?.writeText(cashAppInvoiceUrl).catch(() => {}); ctx.toast(tx("Square payment link copied.")) }}>{tx("COPY SQUARE PAYMENT LINK")}</button>
                {cashAppInvoiceTextPreview ? <><p className="lab" style={{ marginTop: 8 }}>{tx("Review this exact message before queueing:")}</p><div className="notebox">{cashAppInvoiceTextPreview}</div><button type="button" className="btn primary" style={{ width: "100%", marginTop: 6 }} onClick={queueCashAppInvoiceLink}>{tx("QUEUE THIS PAYMENT LINK")}</button><button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} onClick={() => setCashAppInvoiceTextPreview("")}>{tx("Cancel")}</button></> : <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} onClick={queueCashAppInvoiceLink}>{tx("PREVIEW PAYMENT LINK TEXT")}</button>}
                <button type="button" className="btn" style={{ width: "100%", marginTop: 6 }} disabled={cashAppInvoiceBusy} onClick={() => void checkCashAppInvoice()}>{cashAppInvoiceBusy ? tx("CHECKING…") : tx("CHECK SQUARE PAYMENT STATUS")}</button></>}
              {cashAppInvoiceMessage && <p className="row-s" role="status">{cashAppInvoiceMessage}</p>}
            </div>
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
              <label>{tx("Exact cash amount received ($)")}</label>
              <MoneyField value={tenderedN} onChange={setTenderedN} placeholder="0.00" />
            </div>
            <p style={{ color: "var(--muted)", fontWeight: 600 }}>
              {cashT > 0
                ? cashChange >= 0
                  ? tx("Change:") + " " + money(cashChange)
                  : tx("Still missing:") + " " + money(-cashChange)
                : tx("Enter the amount actually received. The receipt will show this exact CASH amount.")}
            </p>
            {!group && ctx.signedIn && (
              <button
                type="button"
                className="btn green"
                style={{ height: 48, borderRadius: 8, width: "100%" }}
                disabled={cashPaymentBusy || total <= 0 || (cashT > 0 && cashChange < 0)}
                onClick={() => void recordCashInSquare()}
              >
                {cashPaymentBusy ? tx("Recording in Square…") : tx("RECORD CASH IN SQUARE SANDBOX")}
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              style={{ height: 48, borderRadius: 8, width: "100%" }}
              disabled={squareCashBusy || tenderedN <= 0 || cashChange < 0}
              onClick={() => void recordSquareCashPayment()}
            >
              {squareCashBusy ? tx("RECORDING CASH IN SQUARE…") : tx("CONFIRM CASH")}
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
            {method !== "Bank Transfer" && !["Apple Pay", "Google Pay"].includes(method) && (
              <div className="qrbox" style={{ marginTop: 8 }}>
                <p className="lab" style={{ textAlign: "center" }}>{tx("Show this QR")}</p>
                {payQrPhoto(ctx.vehicle, method) ? (
                  <img src={payQrPhoto(ctx.vehicle, method)} alt={payLabel(method) + " QR"} width={220} height={220} style={{ width: 220, height: 220, objectFit: "contain", background: "#fff" }} />
                ) : paymentConfigured(ctx.vehicle, method) ? (
                  <QrSvg text={payQrPayload(ctx.vehicle, method, total, "Island City Transit")} size={220} />
                ) : (
                  /* E2-4 (2026-12-02): el QR generado sale del identificador
                     guardado; sin método configurado no se genera ningún
                     QR — ningún dato falso o de demo puede salir por aquí. */
                  <p className="notebox">{tx("This payment method is not set up yet. Set it once in Settings — no QR is shown until then.")}</p>
                )}
                <p className="notebox">{method === "Zelle"
                  ? tx("Zelle cannot put the amount in a link. The client scans this QR or uses the email in the text.")
                  : tx("The text message includes the payment link for this same QR.")}</p>
              </div>
            )}
            {["Zelle", "Venmo", "Bank Transfer", "Cash App", "PayPal", "Apple Pay", "Google Pay"].includes(method) && (
              <div className="fld">
                <label>{tx("Exact amount received ($)")}</label>
                <MoneyField value={externalReceivedN} onChange={setExternalReceivedN} placeholder="0.00" />
                <p className="notebox">{tx("Confirm the funds are in your account. Copiloto records this as Square EXTERNAL (not CASH) and saves the real method for the receipt.")}</p>
              </div>
            )}
            <div className="notebox">{tx("Manual external transfer. Copiloto cannot verify that funds reached your account. Check your bank or provider account before selecting MARK AS PAID.")}</div>
            {method === "Zelle" && (
              <div className="notebox">{tx("Zelle does not allow pre-filling the amount — the client enters it in their bank app.")}</div>
            )}
            {method === "Bank Transfer" && (
              <div className="notebox">{tx("Ask Island City Transit for verified business bank details. Do not send funds to an unverified account or use personal account details.")}</div>
            )}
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
                  style={{ marginTop: 8, height: 48, borderRadius: 8, background: "var(--bg)", border: "1px solid color-mix(in srgb, var(--n1-navy-4) 20%, transparent)", color: "var(--ink)", font: "700 14px var(--display)", letterSpacing: ".06em", width: "100%" }}
                  onClick={() => {
                    /* E2-4 (2026-12-02): COPY copia el identificador guardado
                       tal cual; con el método sin configurar copiaría datos
                       falsos o de demo. Misma compuerta que charge(). */
                    if (!paymentConfigured(ctx.vehicle, method)) {
                      ctx.toast(tx("Set this payment method once in Settings. The demo details are not sent."))
                      ctx.patchUi({ settings: true })
                      return
                    }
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
                  disabled={manualPaymentBusy}
                  onClick={() => void markManualPaid({ paymentMethod: method, payVia: payLabel(method) + " (manual confirmation)" })}
                >
                  {tx("CONFIRM FUNDS RECEIVED & RECORD IN SQUARE")}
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
