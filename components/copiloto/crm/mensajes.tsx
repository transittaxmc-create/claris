"use client"

/**
 * MENSAJES del CRM nuevo — puerto de la bandeja del prototipo
 * (spec §5): barra de carriles SMS 40% / WhatsApp Business 40% /
 * ⋯ 20% (Impuestos, Grupos de trabajo, Cuarentena — con punto
 * amarillo si un carril escondido tiene pendientes), chip de entrega
 * en su PROPIA línea y siempre honesto (SMS: SENT FROM YOUR PHONE —
 * DELIVERY NOT CONFIRMED; DELIVERED/READ solo con acuse real del
 * canal), borrador editable que al editarse DES-aprueba, y nada sale
 * sin la aprobación de Miguel (la aprobación encola en el outbox;
 * el despacho real lo hace Amani desde su teléfono).
 *
 * La fusión nube↔local NO vive aquí: la raíz es la única dueña y su
 * regla es que ningún mensaje desaparece por un remonte — borrar
 * solo ocurre con el botón Delete de esta vista, explícito.
 *
 * Diseño dictado por Miguel el 2026-11-28 ~20:07–20:17 EST (la
 * lógica pura vive en lib/crm/message-info.ts): banner PERSISTENTE
 * de información faltante derivado del estado guardado (visible en
 * la fila y junto a la marca de Follow de la hoja); IGNORAR saca el
 * mensaje de la bandeja y lo deja en el historial del cliente con
 * la etiqueta IGNORED; alarma anti-duplicado "Reservation was
 * created" al crear la reservación; y el número de origen enlaza
 * solo a la ficha del cliente conocido.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { isConversationMsg, laneShortLabel, msgViewKey, type LaneViewKey } from "@/lib/crm/classify-inbound"
import { buildDraftReply } from "@/lib/crm/draft-reply"
import { formalGreeting } from "@/lib/crm/formal-address"
import { clearEditedDraft, loadEditedDraft, saveEditedDraft, shouldApplySuggestion } from "@/lib/crm/edited-draft"
import { isPickupAlert } from "@/lib/crm/pickup-alert"
import { isRoundTripReservation } from "@/lib/crm/stage"
import { whatsappSuggestedApp, whatsappThreadUrl, type WhatsAppApp } from "@/lib/crm/client-match"
import { effectiveCategory, withCategory } from "@/lib/crm/person-category"
import { CategoryChip, CategorySelector } from "./person-category-ui"
import { REPLY_FROM_OPTIONS, defaultReplyFrom, replyFromOption, type ReplyFromId } from "@/lib/crm/reply-from"
import { formatPhoneDisplay, channelPill, detailState, STATE_PILL, canReply } from "@/lib/crm/message-detail-view"
import { PERSON_CATEGORY_LABEL } from "@/lib/crm/person-category"
import { saveToLocalVault } from "@/lib/crm/local-vault"
import { RequestDocsButton } from "./request-docs"
import { clientForMessage, findDuplicateReservation, infoBanner } from "@/lib/crm/message-info"
import { agendaBlockForBill, billSourceMarker, companyFromText, extractBill } from "@/lib/crm/bill-detect"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { approvedWithoutOutbox, isConcluded, signedName } from "@/lib/crm/message-conclude"
import type { CrmCtx } from "./ctx"
import { fmtClock, fmtDateTime, fmtPickupTime, initials, phoneKey, todayKey } from "./helpers"
import { tx } from "./i18n"
import { crmSupabaseBrowser } from "@/lib/crm/supabase-browser"
import { emptyBlock, emptyMessage, type CRMMessage } from "./types"

/** §191: abrir el hilo en la app CORRECTA. La web no puede saber
 *  qué app guarda la conversación (Miguel abrió la sugerida y el
 *  chat salió vacío): se ofrecen las dos con nombre claro, la
 *  primera es la última que Miguel usó en esta línea (o la
 *  sugerida), y su elección se recuerda en este teléfono. */
const WA_APP_KEY = "claris_wa_app_by_lane_v1"
function rememberedWaApp(lane: string): WhatsAppApp | "" {
  try {
    const raw = JSON.parse(localStorage.getItem(WA_APP_KEY) || "{}") as Record<string, string>
    return raw[lane] === "business" || raw[lane] === "normal" ? (raw[lane] as WhatsAppApp) : ""
  } catch { return "" }
}
export function WhatsAppOpenButtons({ phone, lane }: { phone: string; lane?: string }) {
  const [picked, setPicked] = useState<WhatsAppApp | "">("")
  const primary: WhatsAppApp = picked || rememberedWaApp(lane || "") || whatsappSuggestedApp(lane)
  const other: WhatsAppApp = primary === "business" ? "normal" : "business"
  const label = (a: WhatsAppApp) => (a === "business" ? tx("Open in WhatsApp Business") : tx("Open in WhatsApp"))
  const remember = (a: WhatsAppApp) => {
    setPicked(a)
    try {
      const raw = JSON.parse(localStorage.getItem(WA_APP_KEY) || "{}") as Record<string, string>
      raw[lane || ""] = a
      localStorage.setItem(WA_APP_KEY, JSON.stringify(raw))
    } catch {}
  }
  if (!whatsappThreadUrl(phone, lane, undefined, undefined, primary)) return null
  return (
    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
      <a className="btn" href={whatsappThreadUrl(phone, lane, undefined, undefined, primary)} rel="noreferrer" onClick={() => remember(primary)}>
        💬 {label(primary)}
      </a>
      <a className="btn" href={whatsappThreadUrl(phone, lane, undefined, undefined, other)} rel="noreferrer" onClick={() => remember(other)}>
        {tx("Chat empty? Open in")} {other === "business" ? "WhatsApp Business" : "WhatsApp"}
      </a>
    </span>
  )
}

function MessageMediaPreview({ messageId, media }: { messageId: string; media?: Record<string, unknown>[] }) {
  if (!Array.isArray(media) || media.length === 0) return null
  return (
    <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
      {media.map((item, index) => {
        const mime = String(item.mime_type || "application/octet-stream")
        const filename = String(item.filename || "Attachment")
        const stored = item.storage_status === "stored" && typeof item.storage_path === "string"
        const url = "/api/crm/messages/media?messageId=" + encodeURIComponent(messageId) + "&index=" + index
        return (
          <div key={String(item.id || index)} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 8 }}>
            {stored && mime.startsWith("image/") && <img src={url} alt={filename} loading="lazy" style={{ display: "block", maxWidth: "100%", maxHeight: 220, objectFit: "contain", borderRadius: 6 }} />}
            {stored && mime.startsWith("video/") && <video controls preload="metadata" src={url} style={{ display: "block", width: "100%", maxHeight: 240 }} />}
            {stored && mime.startsWith("audio/") && <audio controls preload="metadata" src={url} style={{ width: "100%" }} />}
            {stored && !mime.startsWith("image/") && !mime.startsWith("video/") && !mime.startsWith("audio/") && <a href={url} target="_blank" rel="noreferrer">{filename}</a>}
            {stored && (
              <div style={{ marginTop: 6 }}>
                <button type="button" className="btn" onClick={async (e) => {
                  const btn = e.currentTarget; btn.disabled = true
                  try {
                    const r = await fetch(url); if (!r.ok) throw new Error("fetch")
                    await saveToLocalVault(await r.blob(), filename, "")
                    btn.textContent = "🔐 Saved secure on this phone"
                  } catch { btn.textContent = "Could not save — try again"; btn.disabled = false }
                }}>🔐 {tx("Save secure on this phone")}</button>
              </div>
            )}
            {!stored && <span style={{ color: "var(--muted)", fontSize: 14.5 }}>{mime.startsWith("audio/") ? "🎧 Audio message — the audio file did not arrive in Copiloto storage, so it cannot be played or transcribed here yet. It stays in the WhatsApp thread on your phone." : filename + " · Attachment not available in private storage yet."}</span>}
          </div>
        )
      })}
    </div>
  )
}

export function deliveryChip(m: CRMMessage): { text: string; cls: string } | null {
  // §152: el chip lleva la HORA del hecho (enviado/entregado/leído/
  // en cola desde) para que Miguel confirme de un vistazo cuándo
  // salió — y «enviado» solo aparece con confirmación real de la
  // ruta (teléfono/proveedor), nunca por aprobar.
  const at = (iso?: string) => {
    const t = fmtClock(iso || "")
    return t ? ` · ${t}` : ""
  }
  // Etiquetas del prototipo (stchip) + estados del proveedor (PR #95):
  // DELIVERED/READ solo se pintan con acuse real (operadora o API);
  // aprobado sin confirmación de la cola NUNCA pinta "IN OUTBOX"
  // (lección del 2026-11-28, mensaje de Laura: pintar eso sería mentir).
  const providerStatus = String(m.providerStatus || "").toLowerCase()
  if (m.sendState === "sending" && m.channel === "SMS" && m.lane === "sms_transport") {
    const claimedAt = Date.parse(String(m.dispatchClaimedAt || ""))
    if (Number.isFinite(claimedAt) && claimedAt > 0 && Date.now() - claimedAt > 5 * 60 * 1000) {
      return { text: "PHONE RESULT MISSING — CHECK DEVICE LEDGER; DO NOT RETRY", cls: "st-pending" }
    }
  }
  if (m.sendState === "indeterminate" || providerStatus === "indeterminate") {
    if (m.channel === "SMS") return { text: "SEND OUTCOME UNKNOWN — DO NOT RETRY UNTIL DEVICE RECONCILES", cls: "st-pending" }
    return { text: "DELIVERY UNKNOWN — CHECK PROVIDER", cls: "st-pending" }
  }
  if (m.channel === "SMS" && m.sendState === "sent" && ["failed", "undelivered"].includes(providerStatus)) {
    return { text: "CARRIER REPORTS NOT DELIVERED — REVIEW BEFORE RETRY", cls: "st-discarded" }
  }
  if (m.sendState === "failed" || providerStatus === "failed" || providerStatus === "undelivered") {
    return { text: "SEND FAILED — REVIEW REQUIRED", cls: "st-discarded" }
  }
  if (m.readAt || providerStatus === "read" || providerStatus === "played") {
    return { text: "READ — PROVIDER CONFIRMED" + at(m.readAt), cls: "st-sent" }
  }
  if (m.deliveredAt || providerStatus === "delivered") {
    return { text: (m.channel === "SMS" ? "DELIVERED — CARRIER CONFIRMED" : "DELIVERED — WHATSAPP CONFIRMED") + at(m.deliveredAt), cls: "st-sent" }
  }
  if (m.status === "sent" || m.sendState === "sent") {
    if (m.sendVia === "zapclaw_whatsapp") return { text: "SENT VIA WHATSAPP" + at(m.sentAt) + " — WAITING FOR DELIVERY", cls: "st-approved" }
    if (m.lane === "wa_business_transport") return { text: "SENT VIA WHATSAPP" + at(m.sentAt) + " — DELIVERY NOT CONFIRMED YET", cls: "st-approved" }
    if (m.lane === "wa_personal") return { text: "SENT VIA WHATSAPP" + at(m.sentAt) + " — DELIVERY NOT CONFIRMED", cls: "st-sent" }
    return { text: "SENT FROM YOUR PHONE" + at(m.sentAt) + " — DELIVERY NOT CONFIRMED", cls: "st-sent" }
  }
  if (m.status === "approved") {
    if (String(m.sendVia || "").startsWith("reply_from:")) {
      const opt = replyFromOption(String(m.sendVia).slice("reply_from:".length) as ReplyFromId)
      return { text: "REPLY QUEUED FROM " + opt.label.toUpperCase() + " " + opt.number, cls: "st-approved" }
    }
    if (m.sendState === "sending") {
      if (m.sendVia === "zapclaw_whatsapp") return { text: "SENDING VIA WHATSAPP…", cls: "st-approved" }
      return { text: "SENDING FROM YOUR PHONE…", cls: "st-approved" }
    }
    if (m.sendState === "queued") return { text: "IN OUTBOX SINCE" + at(m.approvedAt) + " — NOT SENT YET", cls: "st-approved" }
    return { text: "APPROVED — NOT IN OUTBOX YET", cls: "st-pending" }
  }
  return null
}

/**
 * §168 (Miguel 2026-12-11): mensaje ya atendido NO sigue PENDING.
 * Atendido = ya está en AGENDA (bloque con su marca) o ya tiene su
 * reservación enlazada. La marca viaja en la nube (bloques/reserva),
 * así que ambos teléfonos pintan lo mismo sin resucitar.
 */
export function messageAttended(ctx: CrmCtx, m: CRMMessage): "agenda" | "reservation" | null {
  const known = clientForMessage(m, ctx.clients)
  const clientIds = new Set([m.clientId, known?.id].filter(Boolean))
  const today = new Date().toLocaleDateString("en-CA")
  // §174 round trip (Miguel 11:59 EST): al llegar a pagos/terminar la
  // IDA, lo de esa mañana se archiva (sale de bandeja, queda en la
  // historia del cliente) y el REGRESO sigue vivo. Un mensaje nuevo
  // del regreso (creado después de outboundDoneAt) NO se archiva.
  const msgAt = m.createdAt || ""
  const archivedByTrip = (r: (typeof ctx.reservations)[number]) => {
    if (r.status === "Completed" || r.stage === "arrived" || r.stage === "onboard") return true
    if (r.leg === "return" && r.outboundDoneAt) return !!msgAt && msgAt <= r.outboundDoneAt
    return false
  }
  if (m.reservationId) {
    const linked = ctx.reservations.find((r) => r.id === m.reservationId)
    if (!linked) return "reservation"
    if (archivedByTrip(linked)) return "reservation"
    if (linked.leg === "return") return null
    return "reservation"
  }
  // §173 (Miguel 11:55–11:56 EST): viaje ya recogido/hecho = mensaje
  // archivado fuera de pendientes; record queda en hilo/ficha.
  if (ctx.reservations.some((r) => clientIds.has(r.clientId) && r.serviceDate && r.serviceDate <= today && archivedByTrip(r))) return "reservation"
  const bill = extractBill(m.body || "", { fromName: m.fromName || m.chatName, fromPhone: m.fromPhone })
  if (agendaBlockForBill(ctx.blocks, m.id, bill, [m.fromName || "", m.chatName || "", m.fromPhone || ""])) return "agenda"
  return null
}

/**
 * §196: atendido que CONCLUYE. Pendiente: igual que siempre
 * (messageAttended). No pendiente (aprobado/enviado): solo concluye
 * si el viaje ya se hizo (Completed/arrived/onboard, o ida de round
 * trip cerrada) o es bill en agenda — una reserva FUTURA enlazada
 * NO esconde un aprobado sin cola: su banner debe verse para
 * encolarlo una vez o concluirlo sin enviar.
 */
export function concludedAttended(ctx: CrmCtx, m: CRMMessage): "agenda" | "reservation" | null {
  const att = messageAttended(ctx, m)
  if (!att || m.status === "pending" || att === "agenda") return att
  const known = clientForMessage(m, ctx.clients)
  const clientIds = new Set([m.clientId, known?.id].filter(Boolean))
  const today = new Date().toLocaleDateString("en-CA")
  const msgAt = m.createdAt || ""
  const done = (r: (typeof ctx.reservations)[number]) =>
    r.status === "Completed" || r.stage === "arrived" || r.stage === "onboard" ||
    (r.leg === "return" && !!r.outboundDoneAt && !!msgAt && msgAt <= r.outboundDoneAt)
  if (m.reservationId) {
    const linked = ctx.reservations.find((r) => r.id === m.reservationId)
    return linked && done(linked) ? "reservation" : null
  }
  return ctx.reservations.some((r) => clientIds.has(r.clientId) && r.serviceDate && r.serviceDate <= today && done(r)) ? "reservation" : null
}

export function pendingByView(ctx: CrmCtx): Record<LaneViewKey, number> {
  const out: Record<LaneViewKey, number> = { sms: 0, wab: 0, taxes: 0, work: 0, quar: 0, scanner: 0 }
  for (const m of ctx.messages) {
    const isPending = m.sourceType === "reservation_scan"
      ? m.sourceReviewState === "pending" || m.sourceReviewState === "needs_review"
      : m.status === "pending" && !messageAttended(ctx, m)
    if (!isPending || !isConversationMsg(m)) continue
    const k = msgViewKey(m)
    if (k) out[k]++
  }
  return out
}
export const totalPending = (ctx: CrmCtx): number =>
  Object.values(pendingByView(ctx)).reduce((s, n) => s + n, 0)

/**
 * §141 — Mensajes a AGENDA, las dos formas (Miguel, 2026-12-09:
 * «Both»). (1) AUTOMÁTICA: si el mensaje entrante es un bill, se
 * propone el evento con monto y vencimiento leídos del texto y
 * Miguel lo confirma con UN toque — nada se crea sin su toque.
 * (2) MANUAL: botón «Add to calendar» en cada mensaje (SMS y
 * WhatsApp) que abre la hoja con fecha/monto extraídos y
 * editables antes de guardar. El evento es un bloque de AGENDA
 * kind «Bill»; la nota lleva la marca del mensaje de origen, así
 * el mismo mensaje nunca entra dos veces.
 */
const BILL_DISMISSED_KEY = "claris_bill_dismissed_v1"
function readBillDismissed(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(BILL_DISMISSED_KEY) || "[]")
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : []
  } catch {
    return []
  }
}

export function AddToCalendar({ ctx, m }: { ctx: CrmCtx; m: CRMMessage }) {
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(() => readBillDismissed().includes(m.id))
  const [draft, setDraft] = useState({ title: "", date: "", amount: "", start: "09:00", end: "10:00", note: "" })
  useEffect(() => {
    const sync = () => setDismissed(readBillDismissed().includes(m.id))
    window.addEventListener("claris-bill-dismissed", sync)
    return () => window.removeEventListener("claris-bill-dismissed", sync)
  }, [m.id])
  const bill = useMemo(
    () => extractBill(m.body || "", { fromName: m.fromName || m.chatName, fromPhone: m.fromPhone }),
    [m.body, m.fromName, m.chatName, m.fromPhone],
  )
  const existing = agendaBlockForBill(ctx.blocks, m.id, bill, [m.fromName || "", m.chatName || "", m.fromPhone || ""])
  const fmtAmt = (v: number) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const fmtDay = (key: string) =>
    new Date(key + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })

  function save(d: typeof draft) {
    if (!d.date) {
      ctx.toast(tx("Pick a date first."))
      return
    }
    const amt = Number(String(d.amount).replace(/[^0-9.]/g, ""))
    const head = (d.title.trim() || "Bill") + (Number.isFinite(amt) && amt > 0 ? ` — ${fmtAmt(amt)}` : "")
    const block = {
      ...emptyBlock(),
      date: d.date,
      start: d.start || "09:00",
      end: d.end || "10:00",
      kind: "Bill",
      note: [head, d.note.trim(), billSourceMarker(m.id)].filter(Boolean).join("\n"),
    }
    ctx.saveBlocks([...ctx.blocks, block])
    // §191 (Miguel 13:03–13:05): bill guardado en calendario SALE
    // de la bandeja en el mismo acto y no vuelve como nuevo. El
    // seguimiento vive en AGENDA/cuentas por pagar (el bloque con
    // su marca); el mensaje queda archivado como record, sin
    // enlazar a historia de cliente.
    if (bill.isBill) {
      ctx.saveMessage({ ...m, status: "discarded", clientId: "", updatedAt: new Date().toISOString() })
    }
    setOpen(false)
    ctx.toast(tx("Added to AGENDA:") + " " + head + " · " + fmtDay(d.date) + (bill.isBill ? " · " + tx("Out of your inbox — follow-up stays in AGENDA.") : ""))
  }
  const baseDraft = () => ({
    // §161: seguimiento en AGENDA desde el record, datos del
    // cliente ya cargados (nombre, teléfono, documento si lo hay).
    title: bill.isBill && bill.title
      ? bill.title
      : "Follow up: " + (m.direction === "outbound"
          ? (m.chatName || m.toPhone || "client")
          : (m.fromName || m.chatName || m.fromPhone || "client")),
    date: bill.dueDate || todayKey(),
    amount: bill.amount !== null ? String(bill.amount) : "",
    start: "09:00",
    end: "10:00",
    note: [
      m.direction === "outbound" ? "Sent to " + (m.toPhone || "") : "From " + (m.fromPhone || ""),
      ...(Array.isArray(m.media) ? m.media.map((x: any) => "Document: " + String(x?.filename || "attachment")) : []),
      (m.body || "").slice(0, 300),
    ].filter(Boolean).join("\n"),
  })
  const dismiss = () => {
    try {
      const next = [...new Set([...readBillDismissed(), m.id])].slice(-200)
      localStorage.setItem(BILL_DISMISSED_KEY, JSON.stringify(next))
    } catch {}
    setDismissed(true)
    window.dispatchEvent(new Event("claris-bill-dismissed"))
  }

  if (existing) {
    return (
      <div style={{ padding: "0 2px 10px" }}>
        <button
          type="button"
          className="btn"
          onClick={() => {
            ctx.patchUi({ calSel: existing.date, calView: "day", msgSel: null })
            ctx.goTab("agenda")
          }}
        >
          ✓ {tx("In AGENDA")} · {fmtDay(existing.date)}
        </button>
      </div>
    )
  }

  const propose = bill.isBill && m.direction !== "outbound" && !dismissed
  return (
    <div style={{ padding: "0 2px 10px" }}>
      {propose && (
        <div
          role="note"
          style={{
            border: "1px solid var(--line)", borderRadius: 10, padding: "8px 10px",
            marginBottom: 6, background: "var(--surface-2)", fontSize: 13,
          }}
        >
          <b>🧾 {tx("Bill detected")}</b>
          {bill.amount !== null && <> · {fmtAmt(bill.amount)}</>}
          {bill.dueDate && <> · {tx("due")} {fmtDay(bill.dueDate)}</>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <button type="button" className="btn primary" onClick={() => save(baseDraft())}>
              📅 {tx("Add to calendar")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDraft(baseDraft())
                setOpen(true)
              }}
            >
              {tx("Edit first")}
            </button>
            <button type="button" className="btn" onClick={dismiss}>
              {tx("Not a bill")}
            </button>
          </div>
        </div>
      )}
      {!propose && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            setDraft(baseDraft())
            setOpen(true)
          }}
        >
          📅 {tx("Add to calendar")}
        </button>
      )}
      {open && (
        <div className="sheetwrap">
          <div className="sheet">
            <div className="sheet-h">
              <b>{tx("Add to calendar")}</b>
              <button type="button" className="x" aria-label={tx("Close")} onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="fld">
              <label>{tx("Title")}</label>
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </div>
            <div className="grid2">
              <div className="fld">
                <label>{tx("Date")}</label>
                <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
              </div>
              <div className="fld">
                <label>{tx("Amount")}</label>
                <input inputMode="decimal" placeholder="$0.00" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
              </div>
            </div>
            <div className="grid2">
              <div className="fld">
                <label>{tx("Start")}</label>
                <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
              </div>
              <div className="fld">
                <label>{tx("End")}</label>
                <input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
              </div>
            </div>
            <div className="fld">
              <label>{tx("Note")}</label>
              <textarea rows={3} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </div>
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => setOpen(false)}>{tx("Cancel")}</button>
              <button type="button" className="btn primary" onClick={() => save(draft)}>{tx("SAVE TO AGENDA")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function MensajesTab({ ctx }: { ctx: CrmCtx }) {
  const view = ctx.ui.laneView
  type ZapDelivery = {
    id: string; eventType: string; status: string; responseStatus: number | null
    attempt: number; contentStored: boolean; createdAt: string; reason: string
    failureCode: string; canRedeliver: boolean
  }
  const [zapDeliveries, setZapDeliveries] = useState<ZapDelivery[]>([])
  const [zapAuditBusy, setZapAuditBusy] = useState(false)
  const [zapRedeliveringId, setZapRedeliveringId] = useState("")
  const [zapAuditError, setZapAuditError] = useState("")
  const [zapAuditCheckedAt, setZapAuditCheckedAt] = useState("")
  const refreshZapDeliveries = useCallback(async () => {
    setZapAuditBusy(true)
    setZapAuditError("")
    try {
      const response = await fetch("/api/crm/incoming/zapclaw/deliveries", { cache: "no-store" })
      const data = await response.json().catch(() => ({})) as { ok?: boolean; deliveries?: ZapDelivery[]; error?: string }
      if (!response.ok || !data.ok) throw new Error(data.error || "ZapClaw webhook audit is unavailable.")
      setZapDeliveries(Array.isArray(data.deliveries) ? data.deliveries : [])
    } catch (error) {
      // La razón en pantalla, en palabras (lote CRM 2026-12-05): el
      // REFRESH anterior dejaba el código crudo "mfa_required" sin
      // explicación y sin ninguna señal de que el chequeo ocurrió.
      // El arreglo es la respuesta visible — configurar el MFA sigue
      // siendo paso de Miguel, no de este botón.
      const raw = error instanceof Error ? error.message : "ZapClaw webhook audit is unavailable."
      setZapAuditError(raw === "mfa_required"
        ? "This audit needs your account's extra sign-in verification (MFA). Complete that verification, then refresh — the audit cannot be read until then."
        : raw)
    } finally {
      setZapAuditBusy(false)
      setZapAuditCheckedAt(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" }))
    }
  }, [])
  useEffect(() => {
    // §168: el panel técnico de ZapClaw ya no se mete encima de los
    // mensajes; solo se abre desde ⋯ → WhatsApp delivery check.
    if (view === "wab" && ctx.ui.zapCheck) void refreshZapDeliveries()
  }, [view, ctx.ui.zapCheck, refreshZapDeliveries])
  async function redeliverZapDelivery(deliveryId: string) {
    setZapRedeliveringId(deliveryId)
    try {
      const response = await fetch("/api/crm/incoming/zapclaw/deliveries", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deliveryId }),
      })
      const data = await response.json().catch(() => ({})) as { ok?: boolean; error?: string; status?: string; queued?: number }
      if (response.status !== 202 || !data.ok) {
        ctx.toast(data.error || "Webhook redelivery could not be queued.")
        return
      }
      ctx.toast(data.queued ? "Webhook redelivery queued. Refresh to verify CRM intake; no customer message was sent." : "No new webhook redelivery queued. It may already have a resend, be paused, or no longer retain its payload.")
      await refreshZapDeliveries()
    } catch {
      ctx.toast("Could not request webhook redelivery.")
    } finally {
      setZapRedeliveringId("")
    }
  }
  const setView = (v: LaneViewKey) => ctx.patchUi({ laneView: v, zapCheck: false })
  // §195 (Miguel 2026-12-11 19:32 EST): recordatorio posterior de
  // un bill ya en AGENDA se ENLAZA a ese mismo bloque (marca en la
  // nota con fecha del recordatorio, seguimiento actualizado sin
  // mover la fecha de promesa) y el mensaje se archiva fuera de
  // bandeja — nunca pendiente nuevo, nunca badge, nunca historia
  // de cliente. Función general para todo bill, no solo Verizon.
  const billLinkedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!ctx.blocks.length) return
    let blocks = ctx.blocks
    let changed = false
    for (const m of ctx.messages) {
      if (m.status !== "pending" || m.direction === "outbound" || billLinkedRef.current.has(m.id)) continue
      const bill = extractBill(m.body || "", { fromName: m.fromName || m.chatName, fromPhone: m.fromPhone })
      if (!bill.isBill) continue
      const block = agendaBlockForBill(blocks, m.id, bill, [m.fromName || "", m.chatName || "", m.fromPhone || ""])
      if (!block) continue
      billLinkedRef.current.add(m.id)
      const marker = billSourceMarker(m.id)
      if (!String(block.note || "").includes(marker)) {
        const when = (m.createdAt || "").slice(0, 10)
        blocks = blocks.map((b) => b === block
          ? { ...b, note: [String(b.note || ""), `Reminder received ${when} — linked to this bill.`, marker].filter(Boolean).join("\n") }
          : b)
        changed = true
      }
      ctx.saveMessage({ ...m, status: "discarded", clientId: "", updatedAt: new Date().toISOString() })
    }
    if (changed) ctx.saveBlocks(blocks)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.messages, ctx.blocks])
  const counts = useMemo(() => pendingByView(ctx), [ctx])
  const hiddenPending = counts.scanner + counts.work + counts.quar > 0
  const list = ctx.messages
    // Ignorar (diseño de Miguel, 2026-11-28 ~20:13 EST): el mensaje
    // ignorado SALE de la bandeja principal — vive en el historial
    // de su cliente con la etiqueta IGNORED. No es un borrado.
    // §196: concluido (respondido/enviado/viaje hecho) sale de la
    // bandeja y queda en la historia — antes aprobado/enviado/
    // saliente se quedaban para siempre (foto Mrs. Shah 19:33).
    .filter((m) => isConversationMsg(m) && !isConcluded(m, ctx.messages, concludedAttended(ctx, m)) && msgViewKey(m) === view)
    .sort((a, b) => {
      const pa = (a.sourceType === "reservation_scan" ? a.sourceReviewState === "pending" || a.sourceReviewState === "needs_review" : a.status === "pending" && !messageAttended(ctx, a)) ? 0 : 1
      const pb = (b.sourceType === "reservation_scan" ? b.sourceReviewState === "pending" || b.sourceReviewState === "needs_review" : b.status === "pending" && !messageAttended(ctx, b)) ? 0 : 1
      if (pa !== pb) return pa - pb
      // §175 (Miguel 12:06 EST «hay veintiséis mensajes yo no los veo»):
      // pendientes del MÁS NUEVO al más viejo — antes el más viejo
      // primero enterraba lo de hoy (24 pendientes Taxes desde el
      // 8-dic) al fondo y el badge no casaba con lo visible arriba.
      return (b.createdAt || "").localeCompare(a.createdAt || "")
    })
  const clientName = (m: CRMMessage) => {
    // §156: cliente conocido por TELÉFONO también en la lista (la
    // foto pintaba «15168526314» en vez del nombre de la ficha).
    // Un fromName que son solo dígitos es el número, no un nombre.
    const known = clientForMessage(m, ctx.clients)
    const named = (v?: string) => (v && /[a-záéíóúñ]/i.test(v) ? v : "")
    if (m.direction === "outbound") {
      // §161: el saliente se nombra por el CLIENTE que lo recibió,
      // nunca por Miguel (fromName del echo es su propio nombre).
      return named(known?.name) || named(m.chatName) || m.toPhone || "—"
    }
    return (
      named(known?.name) ||
      named(m.fromName) ||
      // §195: código corto («15») no es nombre — si el texto
      // identifica la compañía («your Verizon bill»), esa manda.
      companyFromText(m.body || "") ||
      // §196: firma en el texto («… mrs Shah») pinta el nombre.
      signedName(m.body) ||
      parseMessageForReservation(m.body || "", new Date()).senderName ||
      named(m.chatName) ||
      m.fromPhone ||
      m.fromName ||
      "—"
    )
  }

  const laneBtn = (key: LaneViewKey, label: string) => (
    <button key={key} type="button" className={"laneseg" + (view === key ? " on" : "")} onClick={() => setView(key)}>
      {label}
      {counts[key] > 0 && <span className="lanecount new">{counts[key]}</span>}
    </button>
  )

  return (
    <>
      {/* §168 (Miguel aprobó el previo, 2026-12-11 «Sígalo así»):
          arriba SOLO SMS · WhatsApp · Taxes · ⋯, grandes, una fila.
          AI Scanner, panel técnico, LOG MESSAGE, BROADCAST y la
          etiqueta decorativa salieron de arriba; lo que funciona
          vive en ⋯ con nombre claro, sin duplicación. */}
      <div className="lanepills">
        {laneBtn("sms", "SMS")}
        {laneBtn("wab", "WhatsApp")}
        {laneBtn("taxes", "Taxes")}
        <button type="button" className={"lanemore" + (["scanner", "work", "quar"].includes(view) ? " on" : "")} onClick={() => ctx.patchUi({ laneSheet: true })} aria-label={tx("More")}>
          ⋯{hiddenPending && <span className="lanedot" />}
        </button>
      </div>
      <div className="lanelabel">
        {view === "sms" ? "TEXT MESSAGES · TRANSPORT (1400)"
          : view === "wab" ? "WHATSAPP · TRANSPORT (1400)"
          : view === "taxes" ? "WHATSAPP · TAXES (8109)"
          : view === "scanner" ? "SCANNED RESERVATIONS"
          : view === "work" ? "WORK GROUPS"
          : "UNLABELED GROUPS"}
      </div>
      {view === "wab" && ctx.ui.zapCheck && (
        <section style={{ margin: "10px 0", padding: 10, border: "1px solid var(--line)", borderRadius: 12, background: "var(--surface-2)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
            <b style={{ fontSize: 11, letterSpacing: ".06em" }}>ZAPCLAW INBOUND WEBHOOK DELIVERY AUDIT</b>
            <button type="button" className="btn" disabled={zapAuditBusy} onClick={() => void refreshZapDeliveries()}>
              {zapAuditBusy ? "CHECKING…" : "REFRESH"}
            </button>
          </div>
          {zapAuditCheckedAt && !zapAuditBusy && (
            <p style={{ fontSize: 11, color: "var(--muted)", margin: "0 0 8px" }}>
              Last checked {zapAuditCheckedAt}{zapAuditError ? "" : ` · ${zapDeliveries.length} failed or pending deliveries`}
            </p>
          )}
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 8px" }}>
            Failed, pending and retrying webhook deliveries from ZapClaw. Retrying a webhook replays an inbound event to this CRM; it does not send a WhatsApp message to a customer.
          </p>
          {zapAuditError && <p role="alert" style={{ color: "var(--danger)", fontSize: 12 }}>{zapAuditError}</p>}
          {!zapAuditError && zapDeliveries.length === 0 && !zapAuditBusy && (
            <p style={{ fontSize: 12, color: "var(--muted)" }}>No failed or pending native webhook deliveries reported.</p>
          )}
          {zapDeliveries.map((delivery) => (
            <div key={delivery.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderTop: "1px solid var(--line)" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 12 }}>{delivery.eventType || "Webhook event"} · {delivery.status.toUpperCase()}</b>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {delivery.createdAt ? fmtDateTime(delivery.createdAt, "en-US") : "Time unavailable"} · Attempt {delivery.attempt} · HTTP {delivery.responseStatus ?? "no response"} · {delivery.reason || delivery.failureCode || "No failure detail"}
                </div>
              </div>
              {delivery.canRedeliver ? (
                <button type="button" className="btn primary" disabled={!!zapRedeliveringId} onClick={() => void redeliverZapDelivery(delivery.id)}>
                  {zapRedeliveringId === delivery.id ? "QUEUING…" : "RETRY WEBHOOK"}
                </button>
              ) : <span className="chip">REVIEW</span>}
            </div>
          ))}
        </section>
      )}
      {list.length === 0 && <div className="empty">{view === "wab" ? tx("No WhatsApp messages on the transport line (1400) yet. When a client writes there, it will appear here on its own.") : view === "taxes" ? tx("No WhatsApp messages on the taxes line (8109) yet.") : tx("No messages in this lane.")}</div>}
      {list.map((m) => {
        const chip = m.sourceType === "reservation_scan" ? null : deliveryChip(m)
        const attended = m.status === "pending" ? messageAttended(ctx, m) : null
        const statusLabel = m.sourceType === "reservation_scan" ? (m.sourceReviewState || "pending") : attended === "agenda" ? "✓ in agenda" : attended === "reservation" ? "✓ reservation" : m.status
        const statusClass = m.sourceType === "reservation_scan" ? (m.sourceReviewState === "linked" ? "sent" : m.sourceReviewState === "dismissed" ? "discarded" : "pending") : attended ? "sent" : m.status
        // Banner persistente de información faltante (A): derivado
        // del estado guardado — se ve SIN abrir el mensaje y
        // sobrevive a cerrar la hoja; solo se apaga al completar la
        // información, al enviarse, al ignorar o al borrar.
        const banner = infoBanner(m, ctx.clients)
        // clientForMessage devuelve la vista estrecha (InfoClientLike);
        // la categoría vive en la ficha completa de ctx.clients.
        const knownMsgClient = ctx.clients.find((c) => c.id === clientForMessage(m, ctx.clients)?.id)
        return (
          <div key={m.id}>
            <button type="button" className="row msgrow" onClick={() => ctx.openMessage(m.id)}>
              <span className="rt">
                <b>
                  {m.direction === "outbound" ? "→ " : ""}
                  {clientName(m)}
                  {(() => { const ph = m.direction === "outbound" ? m.toPhone : m.fromPhone; return ph && ph !== clientName(m) ? " · " + ph : "" })()}
                </b>
                {/* §168: mensaje COMPLETO en la tarjeta, sin corte de
                    90 caracteres ni clamp — largo se lee entero sin
                    parar el carro ni mover el teléfono. */}
                <small className="msgbody">{m.body || m.approvedReply || "—"}</small>
              </span>
              <span className="time">
                {fmtDateTime(m.createdAt, ctx.lang === "es" ? "es-ES" : "en-US")}
                {m.refCode ? <small>{m.refCode}</small> : null}
              </span>
              <span className="chipsrow">
                {/* §196: identificado (ficha, reserva o firma en el
                    texto) no pinta TO CLASSIFY ni número crudo solo. */}
                {(knownMsgClient || m.reservationId || signedName(m.body))
                  ? (knownMsgClient ? <CategoryChip category={effectiveCategory(knownMsgClient)} /> : null)
                  : <CategoryChip category={effectiveCategory(undefined)} />}
                <span className={"stchip st-" + statusClass}>{tx(statusLabel.toUpperCase())}</span>
                {m.needsFollowUp && <span className="flagchip">⚑ {tx("FOLLOW-UP")}</span>}
                {chip && <span className={"stchip " + chip.cls + " dlvchip"}>{tx(chip.text)}</span>}
                {m.sendError && <span className="stchip st-discarded dlvchip">{m.sendError}</span>}
                <span className="tapopen">{tx("Tap to open")} ›</span>
              </span>
            </button>
            {banner && (
              <div className="infobanner" role="note">
                <span className="ib-ic" aria-hidden="true">⚠</span>
                <span>
                  {tx("Information needed — request from the customer:")}{" "}
                  {banner.items.map((i) => tx(i.label)).join(", ")}
                </span>
              </div>
            )}
            {approvedWithoutOutbox(m, ctx.messages) && (
              <div className="infobanner" role="note">
                <span className="ib-ic" aria-hidden="true">⚠</span>
                <span>
                  {tx("Approved, but it never entered the outbox and nothing was sent. If you already answered by hand, conclude it — nothing will be sent.")}
                  {" "}
                  <button type="button" className="btn" onClick={() => { ctx.saveMessage({ ...m, status: "discarded", sendState: "", updatedAt: new Date().toISOString() }); ctx.toast(tx("Concluded. Nothing was sent. It stays in the client record.")) }}>
                    {tx("ALREADY ANSWERED — CONCLUDE, SEND NOTHING")}
                  </button>
                  {" "}
                  <button type="button" className="btn" onClick={() => void ctx.approveMessage(m, (m.approvedReply || m.draftReply || "").trim())}>
                    {tx("QUEUE IT ONCE")}
                  </button>
                </span>
              </div>
            )}
            {m.sourceType !== "reservation_scan" && m.direction !== "outbound" && <AddToCalendar ctx={ctx} m={m} />}
            {/whatsapp/i.test(m.channel || "") && whatsappThreadUrl(m.direction === "outbound" ? m.toPhone : m.fromPhone, m.lane) && (
              <div style={{ padding: "0 2px 10px" }}>
                {/* §188: abre la app de LA LÍNEA de este mensaje
                    (8109 WhatsApp normal / 1400 Business), no la
                    que el teléfono elija. Hilo, no mensaje exacto:
                    WhatsApp no permite más desde fuera. */}
                <WhatsAppOpenButtons phone={(m.direction === "outbound" ? m.toPhone : m.fromPhone) || ""} lane={m.lane} />
              </div>
            )}
            {/* §290 (Miguel 2026-12-21 13:26 EST): texto que no necesita
                se BORRA de una — botón DELETE claro en la lista, un
                toque, sin preguntar «¿seguro?», sin archivarlo. La
                tumba §191 (id + ext_id en nube) impide que resucite
                por poll/webhook/otro teléfono; cliente y reservación
                no se tocan. Archive queda aparte para lo que sí
                necesita guardar en el historial. */}
            <div style={{ display: "flex", gap: 6, padding: "0 2px 10px" }}>
              <button type="button" className="btn danger" onClick={() => { ctx.removeMessage(m.id); ctx.toast(tx("Deleted.")) }}>
                🗑 {tx("DELETE")}
              </button>
              {m.status === "pending" && (
                <button type="button" className="btn" onClick={() => { ctx.saveMessage({ ...m, status: "discarded", updatedAt: new Date().toISOString() }); ctx.toast(tx("Archived. It stays in the client record.")) }}>
                  🗄 {tx("Archive")}
                </button>
              )}
            </div>
            {view === "quar" && m.chatId && (
              <div style={{ display: "flex", gap: 6, padding: "0 2px 10px" }}>
                <button type="button" className="btn" onClick={() => labelGroup(ctx, m, "taxes")}>
                  → {tx("TAXES")}
                </button>
                <button type="button" className="btn" onClick={() => labelGroup(ctx, m, "work_groups")}>
                  → {tx("WORK GROUPS")}
                </button>
              </div>
            )}
          </div>
        )
      })}
      {ctx.messagesPending && (
        <div className="err" style={{ marginTop: 8 }}>
          {tx("Messages could not load from the cloud yet — the rest of the CRM is fine.")}
        </div>
      )}
    </>
  )
}

function labelGroup(ctx: CrmCtx, m: CRMMessage, fn: "taxes" | "work_groups") {
  const groups = [...ctx.groups]
  if (m.chatId && !groups.some((g) => g.groupId === m.chatId)) {
    groups.push({ groupId: m.chatId, fn, labelledBy: "miguel", labelledAt: new Date().toISOString(), subjectSnapshot: m.chatName || m.fromName || "" })
    ctx.saveGroups(groups)
  }
  ctx.saveMessage({ ...m, fn, updatedAt: new Date().toISOString() })
  ctx.toast(tx("Group labeled. From now on it lands in its lane on its own."))
}

/** Hoja ⋯ «More» (§168, previo aprobado por Miguel): todo lo que
 *  salió de arriba y tiene función real, con nombre claro y para
 *  qué sirve. Taxes ya no vive aquí (subió arriba); nada duplicado. */
export function LaneSheet({ ctx, go }: { ctx: CrmCtx; go: (v: LaneViewKey) => void }) {
  const counts = pendingByView(ctx)
  const item = (key: LaneViewKey, label: string, desc: string) => (
    <button
      type="button"
      className="row"
      onClick={() => {
        go(key)
        ctx.patchUi({ laneSheet: false, zapCheck: false })
      }}
    >
      <span className="row-main">
        <span className="row-t">{label}</span>
        <span className="row-s">{desc}</span>
      </span>
      {counts[key] > 0 && <span className="lanecount new">{counts[key]}</span>}
    </button>
  )
  const action = (label: string, desc: string, run: () => void) => (
    <button type="button" className="row" onClick={run}>
      <span className="row-main">
        <span className="row-t">{label}</span>
        <span className="row-s">{desc}</span>
      </span>
    </button>
  )
  return (
    <div className="sheetwrap">
      <div className="sheet moresheet">
        <div className="sheet-h">
          <b>{tx("More")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={() => ctx.patchUi({ laneSheet: false })}>✕</button>
        </div>
        {item("scanner", "📷 " + tx("Scanned reservations"), tx("Bookings read from screenshots (AI Scanner)"))}
        {item("work", "👥 " + tx("Work groups"), tx("WhatsApp job-offer groups"))}
        {item("quar", "❔ " + tx("Unlabeled groups"), tx("Groups not sorted yet — label each once"))}
        {action("✍️ " + tx("Log a message by hand"), tx("Write in a call or message yourself"), () => ctx.patchUi({ laneSheet: false, intake: true }))}
        {action("📣 " + tx("Message all tax clients"), tx("One message, queued for your approval"), () => ctx.patchUi({ laneSheet: false, broadcast: true }))}
        {action("🔧 " + tx("WhatsApp delivery check"), tx("Technical check — only if messages stop"), () => { go("wab"); ctx.patchUi({ laneSheet: false, zapCheck: true }) })}
      </div>
    </div>
  )
}


/** §192 (Miguel 2026-12-11 14:00 EST): POP grande en pantalla SOLO
 *  para reservación/recogida/cambio de hora — lo que puede esperar
 *  no pop. Sonido particular (triple tono) + vibración; al tocar
 *  abre directo ese mensaje con sugerencia + responder. Con la app
 *  cerrada manda el web push del servidor (mismo clasificador);
 *  el sonido particular con app cerrada lo pone el teléfono por
 *  sitio/app — la web no puede fijar un sonido propio. */
const POP_SEEN_KEY = "claris_pickup_pop_seen_v1"
export function PickupPop({ ctx }: { ctx: CrmCtx }) {
  const [popId, setPopId] = useState("")
  const [seenTick, setSeenTick] = useState(0)
  const seenRef = useRef<Set<string> | null>(null)
  if (seenRef.current === null) {
    // Dixie §192: seen se carga ANTES del primer render (no en
    // efecto) para no re-pop mensajes viejos ya vistos.
    try { seenRef.current = new Set(JSON.parse(localStorage.getItem(POP_SEEN_KEY) || "[]")) } catch { seenRef.current = new Set() }
  }
  const queue = ctx.messages
    .filter((x) => x.direction !== "outbound" && x.status === "pending" && isConversationMsg(x) &&
      isPickupAlert({ body: x.body, lane: x.lane, fn: x.fn, direction: x.direction }) &&
      Date.now() - new Date(x.createdAt || 0).getTime() < 2 * 60 * 60 * 1000 &&
      !seenRef.current!.has(x.id) && ctx.ui.msgSel !== x.id)
    .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""))
  const candidate = queue[0]
  const beep = () => {
    try { navigator.vibrate?.([200, 80, 200]) } catch { /* ok */ }
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (AC) {
        const ac = new AC()
        ;[0, 0.35].forEach((t) => {
          const o = ac.createOscillator(); const g = ac.createGain()
          o.frequency.value = 880; o.connect(g); g.connect(ac.destination)
          g.gain.setValueAtTime(0.25, ac.currentTime + t)
          g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t + 0.3)
          o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.32)
        })
      }
    } catch { /* sin gesto el navegador puede callar: el pop visual manda, nunca se cierra solo */ }
  }
  useEffect(() => {
    if (!candidate) return
    setPopId(candidate.id); beep()
    const again = setTimeout(beep, 60000) // repite una vez a los 60s si no toca
    return () => clearTimeout(again)
  }, [candidate?.id, seenTick]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!candidate || popId !== candidate.id) return null
  const markSeen = () => {
    seenRef.current!.add(candidate.id)
    try { localStorage.setItem(POP_SEEN_KEY, JSON.stringify([...seenRef.current!].slice(-100))) } catch { /* ok */ }
    setPopId(""); setSeenTick((t) => t + 1)
  }
  const parsed = parseMessageForReservation(candidate.body || "", new Date())
  const parsedT = parsed.pickupTime
  // Dixie pop/round-trip — diseño Gemini aprobado por Miguel (2026-12-11):
  // pop grande navy/borde amarillo dentro de Copiloto al llegar el
  // mensaje de recogida. Reserva enlazada por id, por cliente
  // (teléfono/ficha) o por apellido en el texto (Mrs. Shah desde
  // número nuevo → reserva de hoy de Mr. Shah): de ahí salen
  // Pickup/Destination reales; sin reserva, lo que el mensaje
  // mismo traiga. Nada se inventa.
  const today = todayKey()
  const known = clientForMessage(candidate, ctx.clients)
  const surname = (candidate.body || "").match(/\b(?:mr|mrs|ms)\.?\s+([A-Za-z]+)/i)?.[1]?.toLowerCase() || ""
  const openRes = ctx.reservations.filter((r) => r.status !== "Cancelled" && r.status !== "Completed")
  const linked =
    (candidate.reservationId ? openRes.find((r) => r.id === candidate.reservationId) : undefined) ||
    openRes
      .filter((r) => r.serviceDate >= today && ((known && r.clientId === known.id) || (surname && String(r.passengerName || "").toLowerCase().includes(surname))))
      .sort((a, b) => `${a.serviceDate} ${a.pickupTime}`.localeCompare(`${b.serviceDate} ${b.pickupTime}`))[0]
  // Round trip aún en ida + hora nueva en el mensaje = hora de
  // REGRESO: la recogida que se pinta es donde se dejó al cliente.
  const isReturnMsg = !!linked && isRoundTripReservation(linked) && linked.leg !== "return" && !!parsedT && parsedT !== linked.pickupTime
  const pickupAddr = linked ? (isReturnMsg ? linked.dropoffAddress : linked.pickupAddress) : parsed.pickupAddress || ""
  const destAddr = linked ? (isReturnMsg ? linked.pickupAddress : linked.dropoffAddress) : parsed.dropoffAddress || ""
  const bigTime = parsedT || linked?.returnTime || linked?.pickupTime || ""
  const pill = !linked || linked.serviceDate === today ? tx("PICKUP TODAY") : `${tx("PICKUP")} · ${linked.serviceDate}`
  const who = known?.name || candidate.fromName || candidate.chatName || candidate.fromPhone || ""
  return (
    <div role="alertdialog" aria-label={tx("Pickup message")} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14 }}>
      <div style={{ background: "#142c4c", color: "#fff", borderRadius: 28, padding: "22px 22px 18px", width: "100%", maxWidth: 480, maxHeight: "94vh", overflowY: "auto", boxShadow: "0 18px 60px rgba(0,0,0,.5)", border: "5px solid #facc15", fontFamily: "inherit" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span style={{ background: "#facc15", color: "#0b1526", fontWeight: 900, fontSize: 16, letterSpacing: ".4px", borderRadius: 999, padding: "7px 16px" }}>{pill}{queue.length > 1 ? ` · +${queue.length - 1}` : ""}</span>
          <span style={{ color: "#b9cbe4", fontWeight: 700, fontSize: 17 }}>{fmtClock(candidate.createdAt)}</span>
        </div>
        {bigTime && <div style={{ fontSize: 68, fontWeight: 900, lineHeight: 1.02, marginTop: 14, color: "#facc15", letterSpacing: "-1px" }}>{fmtPickupTime(bigTime)}</div>}
        <div style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1, marginTop: bigTime ? 8 : 16 }}>{who}</div>
        {pickupAddr && <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.3, marginTop: 10 }}>{tx("Pickup:")} {pickupAddr}</div>}
        {destAddr && <div style={{ fontSize: 18, color: "#b9cbe4", lineHeight: 1.35, marginTop: 4 }}>{tx("Destination:")} {destAddr}</div>}
        <div style={{ background: "#0b1a30", border: "1px solid #2b4a73", borderRadius: 18, padding: "16px 18px", fontSize: 19, lineHeight: 1.4, marginTop: 18, display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>“{candidate.body}”</div>
        <button type="button" style={{ width: "100%", minHeight: 72, fontSize: 22, fontWeight: 900, letterSpacing: ".3px", marginTop: 22, borderRadius: 20, border: "none", background: "#facc15", color: "#0b1526" }}
          onClick={() => { markSeen(); ctx.openMessage(candidate.id) }}>
          {tx("REPLY TO CLIENT")}
        </button>
        <button type="button" style={{ width: "100%", minHeight: 60, fontSize: 20, fontWeight: 900, marginTop: 12, borderRadius: 20, border: "2px solid #facc15", background: "transparent", color: "#facc15" }}
          onClick={() => { markSeen(); ctx.openMessage(candidate.id) }}>
          ✎ {tx("EDIT REPLY")}
        </button>
        <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
          <button type="button" disabled={!linked} style={{ flex: "1.35 1 0", minHeight: 68, fontSize: 19, fontWeight: 900, borderRadius: 20, border: "none", background: "#2563eb", color: "#fff", opacity: linked ? 1 : 0.45 }}
            onClick={() => { if (!linked) return; markSeen(); ctx.openReservation(linked.id, "messages") }}>
            {tx("VIEW BOOKING")}
          </button>
          <button type="button" style={{ flex: "1 1 0", minHeight: 68, fontSize: 19, fontWeight: 900, borderRadius: 20, border: "none", background: "#0e223f", color: "#fff" }} onClick={markSeen}>
            {tx("LATER")}
          </button>
        </div>
        <div style={{ textAlign: "center", color: "#b9cbe4", fontSize: 15, marginTop: 14 }}>{tx("Nothing sends without your confirmation")}</div>
      </div>
    </div>
  )
}

/** Detalle de mensaje (hoja fija con acciones pegajosas). */
export function MessageDetailSheet({ ctx }: { ctx: CrmCtx }) {
  const m = ctx.messages.find((x) => x.id === ctx.ui.msgSel)
  const [draft, setDraft] = useState("")
  // Fallo A (punto 36): el borrador visible puede venir de la nube
  // (draftReply), de la generación LOCAL de la app (draft-reply.ts) o
  // de la mano de Miguel. editedRef manda: si él ya tocó el texto,
  // ningún borrador que llegue después lo pisa.
  const [localDraft, setLocalDraft] = useState(false)
  const [transcript, setTranscript] = useState<string | null>(null)
  const [audioNote, setAudioNote] = useState("")
  // Alarma anti-duplicado (C): id de la reservación que YA existe
  // para este mensaje — la hoja pinta "Reservation was created" y
  // el botón lleva a verla en vez de abrir el formulario.
  const [dupResId, setDupResId] = useState("")
  const [consentOpen, setConsentOpen] = useState(false)
  const [classifyOpen, setClassifyOpen] = useState(false)
  // §189: responder desde — origen preseleccionado, Miguel decide.
  const [replyFrom, setReplyFrom] = useState<ReplyFromId>("wa_business_transport")
  useEffect(() => { if (m) setReplyFrom(defaultReplyFrom(m.lane)) }, [m?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [consentEvidence, setConsentEvidence] = useState("")
  const [consentBusy, setConsentBusy] = useState(false)
  const [consentStatus, setConsentStatus] = useState({ sms: "unknown", whatsapp: "unknown" })
  const editedRef = useRef(false)
  /* §288: edición visible — EDIT grande, SAVE EDIT persiste,
   * CANCEL EDIT vuelve al texto anterior sin enviar nada. */
  const [editing288, setEditing288] = useState(false)
  const [queueBusy297, setQueueBusy297] = useState(false)
  const editSnapshotRef = useRef("")
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const beginEdit288 = () => {
    editSnapshotRef.current = draft
    setEditing288(true)
    window.setTimeout(() => replyTextareaRef.current?.focus(), 30)
  }
  useEffect(() => {
    editedRef.current = false
    setEditing288(false)
    /* §288: la edición guardada manda al reabrir; ninguna
     * sugerencia nueva la sobrescribe. */
    if (m) {
      const savedEdit = loadEditedDraft(`msg:${m.id}`)
      if (savedEdit.trim()) {
        editedRef.current = true
        setDraft(savedEdit)
        setLocalDraft(false)
        return
      }
    }
    if (!m || m.sourceType === "reservation_scan") {
      setDraft(m?.draftReply || "")
      setLocalDraft(false)
      return
    }
    // §192 (Miguel 2026-12-11 13:58 EST, en vivo con Mrs. Shah):
    // «no está dando el suggestion en la bandeja para uno responder»
    // y tampoco había campo/botón de respuesta. Causa: él ya había
    // respondido a mano, el último mensaje del hilo era SALIENTE y
    // la hoja escondía sugerencia + compositor + botón para todo
    // saliente. Función general: abrir CUALQUIER mensaje de la
    // conversación (entrante o saliente, cliente/contacto/número
    // nuevo, taxes o transporte) trae sugerencia tailored al
    // último ENTRANTE del hilo, campo editable, REPLY FROM en la
    // línea de origen y envío solo con su confirmación.
    const phoneOf = (x: CRMMessage) => x.direction === "outbound" ? x.toPhone : x.fromPhone
    const lastInbound = m.direction !== "outbound" ? m : ctx.messages
      .filter((x) => x.direction !== "outbound" && x.lane === m.lane && isConversationMsg(x) &&
        ((m.clientId && x.clientId === m.clientId) || (!!phoneOf(m) && !!phoneOf(x) && phoneKey(phoneOf(x)!) === phoneKey(phoneOf(m)!))))
      .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""))
      .slice(-1)[0]
    const base = lastInbound || m
    if (m.direction !== "outbound" && (m.draftReply || "").trim()) {
      setDraft(m.draftReply)
      setLocalDraft(false)
      return
    }
    // Sin borrador de la nube: la app lo compone AQUÍ, del texto del
    // mensaje, en el idioma del cliente — ya no hay "Draft on its
    // way…" eterno esperando a que alguien lo escriba desde fuera.
    // Cliente conocido (D): si el número de origen coincide con una
    // ficha, el borrador nace con su nombre completo y pide
    // confirmar el teléfono de la ficha.
    const known = clientForMessage(base, ctx.clients)
    // §152: la sugerencia EVALÚA este mensaje (confirmar/cancelar/
    // cambiar/precio/…) con sus datos y los de la reserva enlazada
    // o próxima del cliente. Antes una plantilla enlatada ganaba
    // primero: el «Thanks» de un cliente que pedía confirmar su
    // recogida disparaba un «you're welcome» genérico.
    const todayKey = new Date().toLocaleDateString("en-CA")
    const resCtx =
      (base.reservationId ? ctx.reservations.find((r) => r.id === base.reservationId) : undefined) ||
      (known
        ? ctx.reservations
            .filter(
              (r) =>
                r.clientId === known.id &&
                r.serviceDate >= todayKey &&
                r.status !== "Cancelled" &&
                r.status !== "Completed",
            )
            .sort((a, b) => `${a.serviceDate} ${a.pickupTime}`.localeCompare(`${b.serviceDate} ${b.pickupTime}`))[0]
        : undefined)
    // §193: sin cuerpo (no llegó / placeholder sin media) NO se
    // inventa una sugerencia genérica: la hoja lo dice honesto en
    // el bloque del mensaje original y Miguel escribe o abre
    // WhatsApp para leerlo. Con media (audio/foto/doc) sí hay
    // respuesta propia a ese contenido (§175).
    const baseBody = (base.body || "").trim()
    const baseMedia = Array.isArray(base.media) ? base.media : []
    const bodyMissing = base.direction !== "outbound" && !baseMedia.length &&
      (!baseBody || /^\[(audio|image|video|document|sticker|revoke)\]$/i.test(baseBody) || /^\[WhatsApp \w+ message\]$/i.test(baseBody))
    if (bodyMissing) {
      setDraft("")
      setLocalDraft(false)
      setTranscript(null); setAudioNote("")
      return
    }
    setDraft(
      base.direction === "outbound"
        ? `${formalGreeting("en", known?.name || "")}. I am following up on my last message. Please let me know if you need anything else. Thank you. — Miguel`
        : buildDraftReply({
        body: base.body || "",
        fromName: base.fromName || "",
        lane: base.lane,
        fn: base.fn,
        mediaTypes: Array.isArray(base.media) ? base.media.map((x: any) => String(x?.type || x?.mime_type || "")) : [],
        client: known ? { name: known.name, phone: known.phone } : null,
        reservation: resCtx
          ? {
              serviceDate: resCtx.serviceDate,
              pickupTime: resCtx.pickupTime,
              pickupAddress: resCtx.pickupAddress,
              dropoffAddress: resCtx.dropoffAddress,
              flightNumber: resCtx.flightNumber,
              fare: resCtx.fare,
            }
          : null,
        }),
    )
    setLocalDraft(true)
    // §175: sugerencia PROPIA a este mensaje (IA con hilo/cliente/
    // reserva; audio transcrito si hay bytes). Si llega y Miguel no
    // ha editado, reemplaza el borrador local. Nada se envía solo.
    setTranscript(null); setAudioNote("")
    if (base.direction !== "outbound") void fetch("/api/crm/messages/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId: base.id }) })
      .then((r) => r.json()).then((d) => {
        if (d?.transcript) setTranscript(String(d.transcript))
        if (d?.audioNote) setAudioNote(String(d.audioNote))
        if (d?.draft && shouldApplySuggestion({ savedEdit: loadEditedDraft(`msg:${base.id}`), editedInSession: editedRef.current })) { setDraft(String(d.draft)); setLocalDraft(true) }
      }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.ui.msgSel])
  // Si el draft_reply REAL llega de la nube con la hoja abierta, el
  // textarea se re-sincroniza — SOLO si Miguel no ha editado el texto.
  const cloudDraft = m && m.direction !== "outbound" ? m.draftReply || "" : ""
  useEffect(() => {
    if (!cloudDraft.trim() || editedRef.current || loadEditedDraft(`msg:${m?.id || ""}`).trim()) return
    setDraft((d) => (d === cloudDraft ? d : cloudDraft))
    setLocalDraft(false)
  }, [cloudDraft])
  // Layout fijo de la hoja (spec de diseño de Gemini, 2026-11-30): la
  // lista de mensajes es lo único que scrollea dentro de la hoja y al
  // abrir queda anclada al final — la última línea del último mensaje
  // 100% visible sobre la barra de acciones fija.
  const scrollRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)
  const originalRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const raf = requestAnimationFrame(() => {
      // §193 (Miguel 2026-12-11 16:46 EST, foto IR): al abrir, lo
      // PRIMERO a la vista es el mensaje ORIGINAL completo. Antes
      // §192 anclaba el scroll en el compositor (block:"center") y
      // el mensaje del cliente quedaba fuera de pantalla: Miguel
      // veía la sugerencia sin ver lo que le escribieron.
      el.scrollTop = 0
      if (originalRef.current) originalRef.current.scrollIntoView({ block: "start" })
    })
    return () => cancelAnimationFrame(raf)
  }, [ctx.ui.msgSel])
  useEffect(() => {
    if (!consentOpen || !m) return
    const phone = m.fromPhone || ctx.clients.find((x) => x.id === m.clientId)?.phone || ""
    if (!phone) return
    let active = true
    void fetch("/api/crm/messages/consent?phone=" + encodeURIComponent(phone))
      .then((response) => response.json())
      .then((data) => {
        if (!active || !data?.ok) return
        setConsentStatus({
          sms: data.preferences?.sms_consent_status || "unknown",
          whatsapp: data.preferences?.whatsapp_consent_status || "unknown",
        })
      })
      .catch(() => {})
    return () => { active = false }
  }, [consentOpen, m?.id, m?.fromPhone, m?.clientId, ctx.clients])
  if (!m) return null
  if (m.sourceType === "reservation_scan") return <ReservationScanDetail ctx={ctx} message={m} />
  const client = ctx.clients.find((c) => c.id === m.clientId)
  // Cliente conocido por el número de origen aunque la fila aún no
  // traiga clientId (D) — y el banner persistente (A) de esta hoja.
  // La ficha COMPLETA (categoría/notas incluidas), no la vista
  // estrecha InfoClientLike que devuelve clientForMessage.
  const knownClient = client || ctx.clients.find((c) => c.id === clientForMessage(m, ctx.clients)?.id)
  const banner = infoBanner(m, ctx.clients)
  const linkedRes = m.reservationId ? ctx.reservations.find((r) => r.id === m.reservationId) : undefined
  const dupRes = dupResId ? ctx.reservations.find((r) => r.id === dupResId) : undefined
  const createdRes = linkedRes || dupRes
  // Fallo B: si el mensaje no trae fromName, el nombre se lee del
  // propio texto ("Hi, this is Laura Bennett") para el encabezado.
  const bodyName = !m.fromName && !client ? parseMessageForReservation(m.body || "", new Date()).senderName : undefined
  const displayName = (knownClient?.name && /[a-záéíóúñ]/i.test(knownClient.name) ? knownClient.name : "") || (m.fromName && /[a-záéíóúñ]/i.test(m.fromName) ? m.fromName : "") || bodyName || m.chatName || m.fromPhone || ""
  const chip = deliveryChip(m)
  // §197 diseño aprobado: estado de la página de un vistazo.
  const contactPhone = (m.direction === "outbound" ? m.toPhone : m.fromPhone) || knownClient?.phone || ""
  const billInfo = m.direction !== "outbound" ? extractBill(m.body || "", { fromName: m.fromName || m.chatName, fromPhone: m.fromPhone }) : null
  const billBlock = billInfo ? agendaBlockForBill(ctx.blocks, m.id, billInfo, [m.fromName || "", m.chatName || "", m.fromPhone || ""]) : undefined
  const category197 = effectiveCategory(knownClient)
  const state197 = detailState({ direction: m.direction, status: m.status, sendState: m.sendState, category: category197, hasKnownPerson: !!knownClient, isBill: !!billInfo?.isBill })
  const pill197 = STATE_PILL[state197]
  const pillLabel197 = state197 === "contact" ? tx(PERSON_CATEGORY_LABEL[category197]) : tx(pill197.label)
  const chan197 = channelPill(m.lane, m.fn)
  const name197 = state197 === "bill" ? (companyFromText(m.body || "") || displayName) : displayName
  const hasName197 = !!name197 && /[a-záéíóúñ]/i.test(name197) && name197 !== contactPhone
  const title197 = hasName197 ? name197 : formatPhoneDisplay(contactPhone) || tx("Message")
  const today197 = new Date().toLocaleDateString("en-CA")
  const pickupRes197 = createdRes || (knownClient ? ctx.reservations.filter((r) => r.clientId === knownClient.id && r.serviceDate === today197 && r.status !== "Cancelled" && r.status !== "Completed").sort((a,b)=>String(a.pickupTime).localeCompare(String(b.pickupTime)))[0] : undefined)
  const pickupTime197 = pickupRes197 ? fmtPickupTime(pickupRes197.pickupTime) : fmtPickupTime(parseMessageForReservation(m.body || "", new Date()).pickupTime || "")
  const showPickup197 = state197 !== "bill" && state197 !== "own_done" && isPickupAlert(m) && !!pickupTime197
  // P2-16: el hilo une por cliente Y teléfono dentro del mismo carril
  // (antes era O: dos fichas con el mismo número se mezclaban). Una
  // clave presente en ambos lados debe coincidir; si el mensaje aún
  // no tiene ficha, solo agrupa con otros sin ficha del mismo número.
  // §161: el hilo une entrantes Y salientes por el teléfono del
  // CLIENTE (en el saliente es toPhone, no fromPhone — ese es Miguel).
  const contactPhoneOf = (x: CRMMessage) => x.direction === "outbound" ? x.toPhone : x.fromPhone
  const threadAll = ctx.messages
    .filter((x) => {
      if (x.id === m.id || !isConversationMsg(x) || x.lane !== m.lane) return false
      const mp = contactPhoneOf(m), xp = contactPhoneOf(x)
      const samePhone = !!mp && !!xp && phoneKey(xp) === phoneKey(mp)
      if (!m.clientId) return !x.clientId && samePhone
      if (x.clientId !== m.clientId) return false
      return samePhone || !mp || !xp
    })
    .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""))
  const thread = threadAll.slice(-8)
  const threadCut = threadAll.length > thread.length
  const close = () => ctx.patchUi({ msgSel: null })
  const draftDirty = draft !== (m.draftReply || "")
  // P2-23 + fallo A: sin borrador NO se pinta una caja vacía muda. El
  // antiguo "Draft on its way…" (por edad <15 min, sin temporizador)
  // desaparece: al abrir, la app YA generó la sugerencia localmente;
  // este aviso solo queda si Miguel vacía el texto a mano.
  const draftMissing = !(m.draftReply || "").trim() && !draft.trim()
  // P3-13: el caso de la bandeja se lee de un vistazo (sin ficha / con
  // ficha / entrante ya enlazado a una reserva).
  // Ítem 6 (Miguel, 2026-11-30): el encabezado y los botones usan
  // knownClient — la MISMA resolución que usa el handler de crear
  // (clientId → teléfono con guarda de identidad → nombre exacto).
  // Antes solo miraban `client` (el clientId guardado en la fila):
  // si ese enlace se perdía, la hoja abría en "No client file yet"
  // con la ficha ya creada, y solo un segundo toque a Create la
  // "encontraba". Con ficha existente: "Client file on record" y
  // "Open client" DESDE EL INICIO, sin tocar nada.
  // Ítem 3 (2026-11-30): los botones de la fila se REPARTEN el ancho
  // (flex 1 1 0, min-width 0) y su texto puede partirse en dos
  // líneas dentro del botón — antes eran flex 0 0 auto con nowrap
  // en una fila con scroll horizontal y el tercero ("Mark
  // follow-up") quedaba cortado a 360–390px.
  const actionBtnStyle = { flex: "1 1 0", minWidth: 0, padding: "8px 6px", fontSize: 12.5, borderRadius: 10, whiteSpace: "normal", lineHeight: 1.15 } as const

  async function recordConsent(status: "opted_in" | "opted_out") {
    if (!m) return
    const phone = m.fromPhone || knownClient?.phone || ""
    if (!phone || !["SMS", "WhatsApp"].includes(m.channel)) {
      ctx.toast(tx("A valid channel and contact phone are required to manage consent."))
      return
    }
    if (status === "opted_in" && consentEvidence.trim().length < 10) {
      ctx.toast(tx("Record how the client gave consent (at least 10 characters)."))
      return
    }
    setConsentBusy(true)
    try {
      const response = await fetch("/api/crm/messages/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, channel: m.channel, status, source: "operator_attestation", evidence: consentEvidence.trim() }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.ok) {
        ctx.toast(data.error === "mfa_required" ? tx("Complete MFA to change messaging consent.") : data.error || tx("Consent could not be saved."))
        return
      }
      setConsentStatus({
        sms: data.preferences?.sms_consent_status || "unknown",
        whatsapp: data.preferences?.whatsapp_consent_status || "unknown",
      })
      setConsentEvidence("")
      ctx.toast(status === "opted_in" ? tx("Channel opt-in recorded.") : tx("Channel opt-out recorded."))
    } catch {
      ctx.toast(tx("Consent service is unavailable. No change was made."))
    } finally {
      setConsentBusy(false)
    }
  }

  async function sendNow() {
    if (!m || !["wa_business_transport", "sms_transport"].includes(m.lane)) return
    const needsQueue = m.sendState === "failed" || (m.status === "approved" && m.sendState === "")
    if (!["queued", "failed"].includes(m.sendState) && !needsQueue) return
    try {
      let sendable: CRMMessage = m
      if (needsQueue) {
        const to = m.toPhone || m.fromPhone || knownClient?.phone || ""
        const text = (m.approvedReply || (m.direction === "outbound" ? m.body : draft) || "").trim()
        const queueRes = await fetch("/api/crm/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId: m.id, to, text }),
        })
        const queueData = await queueRes.json().catch(() => ({})) as { ok?: boolean; error?: string }
        if (!queueRes.ok || !queueData.ok) {
          ctx.toast(queueData.error === "mfa_required"
            ? tx("Complete MFA before queueing this message. It remains approved but has not been dispatched.")
            : queueData.error || tx("The message could not be queued."))
          return
        }
        sendable = {
          ...m, status: "approved", sendState: "queued", sendError: "",
          providerStatus: "", providerErrorCode: "", providerMessageId: "", providerReferenceId: "",
          deliveredAt: "", readAt: "", updatedAt: new Date().toISOString(),
        }
        ctx.saveMessage(sendable)
      }

      if (m.channel === "SMS") {
        ctx.toast(tx("SMS is queued for the paired Samsung/Muse phone. The phone reports send and carrier delivery separately."))
        return
      }

      const response = await fetch("/api/crm/send/provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: sendable.id }),
      })
      const result = await response.json().catch(() => ({})) as {
        ok?: boolean; provider?: string; status?: string; sendState?: string
        providerMessageId?: string | null; providerReferenceId?: string | null
        providerErrorCode?: string; sendError?: string; error?: string
      }
      if (response.ok && result.ok) {
        ctx.saveMessage({
          ...sendable, status: "sent", sendState: result.sendState || "sent",
          sendVia: "zapclaw_whatsapp",
          providerStatus: result.status || "sent",
          providerMessageId: result.providerMessageId || "",
          providerReferenceId: result.providerReferenceId || "",
          providerErrorCode: result.providerErrorCode || "",
          sendError: result.sendError || "",
          sentAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        })
        ctx.toast(result.status === "delivered" || result.status === "read"
          ? tx("Provider confirmed delivery.")
          : tx("Provider accepted the message. Delivery is not confirmed yet."))
        return
      }
      if (response.status === 202) {
        ctx.saveMessage({ ...sendable, sendState: "indeterminate", providerStatus: "indeterminate", sendError: result.error || "Delivery is indeterminate. Check provider status.", updatedAt: new Date().toISOString() })
        ctx.toast(tx("Delivery is unknown. Do not create a second message; check provider status."))
        return
      }
      if (response.status === 403 && result.error === "mfa_required") {
        ctx.toast(tx("Complete MFA before sending. The message remains safely in the outbox."))
        return
      }
      const reason = result.error || "Provider send was not accepted."
      ctx.saveMessage({ ...sendable, sendState: response.status === 503 ? "queued" : "failed", sendError: reason, updatedAt: new Date().toISOString() })
      ctx.toast(reason)
    } catch {
      ctx.toast(tx("Could not reach the send service. The message remains in the outbox; check its status before retrying."))
    }
  }

  async function checkDelivery() {
    if (!m || m.lane !== "wa_business_transport") return
    try {
      const response = await fetch("/api/crm/send/provider/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: m.id }),
      })
      const result = await response.json().catch(() => ({})) as {
        ok?: boolean; status?: string; sendState?: string; providerMessageId?: string
        providerReferenceId?: string; providerErrorCode?: string; sendError?: string
        deliveredAt?: string; readAt?: string; error?: string
      }
      if (!response.ok || !result.ok) {
        ctx.toast(result.error || tx("Provider status is not available yet."))
        return
      }
      ctx.saveMessage({
        ...m, providerStatus: result.status || m.providerStatus,
        sendState: result.sendState || m.sendState,
        providerMessageId: result.providerMessageId || m.providerMessageId,
        providerReferenceId: result.providerReferenceId || m.providerReferenceId,
        providerErrorCode: result.providerErrorCode || "",
        sendError: result.sendError || "",
        deliveredAt: result.deliveredAt || m.deliveredAt,
        readAt: result.readAt || m.readAt,
        updatedAt: new Date().toISOString(),
      })
      ctx.toast(tx("Provider status refreshed:") + " " + String(result.status || "unknown").toUpperCase())
    } catch {
      ctx.toast(tx("Could not check provider status. Try again when the connection is available."))
    }
  }

  function createReservation() {
    // P26 (decisión de Miguel, 2026-11-28): de un mensaje, cada dato
    // va a SU campo — vuelo al campo de vuelo, hora de recogida a su
    // campo y precio al campo fare (la tarifa preferencial la copia el
    // formulario al guardar). NINGUNO se duplica como texto en las
    // notas: la nota es solo para comentarios libres y para el
    // registro GPS de peajes que la app añade durante el viaje.
    const parsed = parseMessageForReservation(m!.body || "", m!.createdAt ? new Date(m!.createdAt) : new Date())
    // Fallo B (2026-11-28): el formulario se trae TODA la información
    // del texto — la extracción compartida también lee el nombre y el
    // teléfono DENTRO del cuerpo (los mensajes de la nube llegan con
    // fromName vacío; antes solo viajaban la terminal y la hora).
    const { senderName, senderPhone, priceAsked: _priceAsked, ...resFields } = parsed
    void _priceAsked
    const name = m!.fromName || senderName || m!.chatName || knownClient?.name || ""
    const phone = m!.fromPhone || senderPhone || knownClient?.phone || ""
    const c = knownClient || ctx.findOrCreateClient(name, phone)
    // Cliente conocido (D): la dirección de casa de su ficha cubre
    // la recogida cuando el texto no la trae — el formulario nace
    // con lo que ya está en el sistema y Miguel verifica.
    const pickup = resFields.pickupAddress || c?.address || ""
    // Alarma anti-duplicado (C): si este mensaje ya tiene su
    // reservación, o ya existe una con los mismos datos clave, NO
    // se abre el formulario — se enlaza el mensaje a la existente
    // y la hoja pinta la alarma "Reservation was created".
    const existing =
      linkedRes ||
      findDuplicateReservation(ctx.reservations, {
        clientId: c?.id || m!.clientId,
        passengerName: name || c?.name || "",
        passengerPhone: phone || c?.phone || "",
        serviceDate: resFields.serviceDate || "",
        pickupTime: resFields.pickupTime || "",
        flightNumber: resFields.flightNumber || "",
        pickupAddress: pickup,
        dropoffAddress: resFields.dropoffAddress || "",
      })
    if (existing) {
      if (m!.reservationId !== existing.id) {
        ctx.saveMessage({ ...m!, reservationId: existing.id, updatedAt: new Date().toISOString() })
      }
      setDupResId(existing.id)
      return
    }
    ctx.openReservationForm({
      clientId: c?.id || m!.clientId,
      prefill: {
        passengerName: name || c?.name || "",
        passengerPhone: phone || c?.phone || "",
        ...(resFields as Partial<import("./types").CRMReservation>),
        ...(pickup ? { pickupAddress: pickup } : {}),
      },
    })
    ctx.patchUi({ resFromMessage: m!.id })
  }

  return (
    <div className="sheetwrap">
      <div className="sheet msgsheet">
        <div className="msgsheet-head">
        {/* §197: identidad arriba — quién, qué es, por qué línea. */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <span className="avatar" style={{ width: 55, height: 55, fontSize: 19, flex: "0 0 auto" }} aria-hidden="true">
            {initials(title197 || "?")}
          </span>
          <span style={{ minWidth: 0, flex: 1 }}>
            <b style={{ display: "block", fontSize: 26, lineHeight: 1.1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title197}</b>
            {hasName197 && contactPhone ? (
              <span style={{ display: "block", fontSize: 15, color: "var(--muted)", fontWeight: 600 }}>{formatPhoneDisplay(contactPhone)}</span>
            ) : null}
          </span>
          <span style={{ flex: "0 0 auto", fontSize: 13, fontWeight: 800, letterSpacing: ".4px", padding: "6px 12px", borderRadius: 999, background: pill197.bg, color: pill197.fg, border: "1.5px solid " + pill197.border }}>{pillLabel197}</span>
          <button type="button" className="x" aria-label={tx("Close")} onClick={close}>✕</button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 0 8px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 700, padding: "6px 12px", borderRadius: 999, background: chan197.bg, color: chan197.fg }}>
            <span style={{ width: 9, height: 9, borderRadius: 99, background: chan197.dot }} />{tx(chan197.label)}
          </span>
          {m.needsFollowUp && <span className="flagchip">⚑ {tx("FOLLOW-UP")}</span>}
          <span style={{ marginLeft: "auto", fontSize: 14, color: "var(--muted)", fontWeight: 600 }}>{fmtDateTime(m.createdAt, ctx.lang === "es" ? "es-ES" : "en-US")}</span>
        </div>
        {showPickup197 && (
          <div style={{ border: "2px solid #F5C518", background: "rgba(245,197,24,.10)", borderRadius: 14, padding: "10px 14px", marginBottom: 8 }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: "#F5C518", letterSpacing: ".3px" }}>{tx("PICKUP TODAY")} · {pickupTime197}</div>
            {pickupRes197 && (pickupRes197.pickupAddress || pickupRes197.dropoffAddress) && (
              <div style={{ fontSize: 15, color: "#fde68a", marginTop: 2 }}>{pickupRes197.pickupAddress || "—"} → {pickupRes197.dropoffAddress || "—"}</div>
            )}
          </div>
        )}
        </div>
        <div className="msgsheet-scroll" ref={scrollRef}>
        {/* §193: el mensaje ORIGINAL completo, primero y siempre
            visible al abrir — nombre/número, carril, fecha/hora y
            cuerpo entero. Sin cuerpo: aviso honesto, nada escondido. */}
        <div ref={originalRef} style={{ background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 14, padding: "12px 14px", marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 800, letterSpacing: ".4px", marginBottom: 6 }}>
            {tx(m.direction === "outbound" ? "YOUR MESSAGE" : "THEIR MESSAGE")}
          </div>
          {(m.body || "").trim() && !/^\[(audio|image|video|document|sticker|revoke)\]$/i.test((m.body || "").trim()) && !/^\[WhatsApp \w+ message\]$/i.test((m.body || "").trim()) ? (
            <div style={{ fontSize: 18, lineHeight: 1.45, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{m.body}</div>
          ) : (
            <div style={{ fontSize: 15.5, lineHeight: 1.45, fontWeight: 700 }}>
              {tx("The message body did not arrive in Copiloto — open it in WhatsApp to read it. No reply is suggested until the message can be read.")}
            </div>
          )}
          <MessageMediaPreview messageId={m.id} media={m.media} />
          {transcript && <div style={{ marginTop: 8, fontSize: 14.5 }}>🎧 <b>{tx("Audio transcript:")}</b> {transcript}</div>}
          {audioNote && !transcript && <div style={{ marginTop: 8, fontSize: 14.5, color: "var(--muted)" }}>🎧 {tx("This audio could not be transcribed here — the audio file did not arrive in Copiloto storage. Listen to it in the WhatsApp thread on your phone.")}</div>}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {/whatsapp/i.test(m.channel || "") && whatsappThreadUrl(m.direction === "outbound" ? m.toPhone : m.fromPhone, m.lane) && (
            <WhatsAppOpenButtons phone={(m.direction === "outbound" ? m.toPhone : m.fromPhone) || ""} lane={m.lane} />
          )}
          {effectiveCategory(knownClient) === "client" && (
            <RequestDocsButton clientId={knownClient?.id} clientName={displayName} phone={m.direction === "outbound" ? (m.toPhone || "") : (m.fromPhone || "")} />
          )}
        </div>
        {(state197 === "unknown" || classifyOpen) && state197 !== "bill" && state197 !== "own_done" && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 800, letterSpacing: ".4px", marginBottom: 6 }}>{tx("Classify")}</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(["client", "family", "friends", "siblings", "business"] as const).map((cat) => (
                <button key={cat} type="button" className="btn" aria-pressed={category197 === cat}
                  style={{ flex: "1 1 0", minWidth: 0, minHeight: 38, padding: "6px 4px", fontSize: 13.5, borderRadius: 10, fontWeight: category197 === cat ? 900 : 700 }}
                  onClick={() => {
                    const base = knownClient || ctx.findOrCreateClient(displayName, contactPhone)
                    if (!base) { ctx.toast(tx("No phone on this message to file the person.")); return }
                    ctx.saveClient(withCategory(base, cat))
                    if (!m.clientId) ctx.saveMessage({ ...m, clientId: base.id, updatedAt: new Date().toISOString() })
                    setClassifyOpen(false)
                    ctx.toast(tx("Saved in Copiloto."))
                  }}>
                  {tx(cat === "client" ? "Client" : cat === "family" ? "Family" : cat === "friends" ? "Friends" : cat === "siblings" ? "Sibling" : "Business")}
                </button>
              ))}
            </div>
          </div>
        )}
        {state197 === "bill" && billInfo && (
          <div style={{ border: "1.5px solid #F5C518", borderRadius: 14, padding: "12px 14px", marginBottom: 10 }}>
            <div style={{ fontSize: 20, fontWeight: 900 }}>{title197}</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
              {billInfo.amount !== null ? "$" + billInfo.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ""}
              {billBlock ? " · " + tx("in Agenda") + " " + String(billBlock.date || "") : billInfo.dueDate ? " · " + tx("due") + " " + billInfo.dueDate : ""}
            </div>
            <div style={{ fontSize: 14.5, color: "var(--muted)", marginTop: 4 }}>{tx("Lives in Agenda / Accounts Payable. Not in inbox. Never client history.")}</div>
          </div>
        )}
        {state197 === "own_done" && (
          <div style={{ fontSize: 15, color: "var(--muted)", fontWeight: 700, marginBottom: 10 }}>
            {tx("Concluded — archived in history. No suggested reply. Nothing re-sends.")}
          </div>
        )}
        {/* Banner persistente (A), junto a la marca de Follow: dice
            exactamente qué falta y no se apaga cerrando la hoja. */}
        {banner && (
          <div className="infobanner" role="note" style={{ margin: "0 0 10px" }}>
            <span className="ib-ic" aria-hidden="true">⚠</span>
            <span>
              {tx("Information needed — request from the customer:")}{" "}
              {banner.items.map((i) => tx(i.label)).join(", ")}
            </span>
          </div>
        )}
        {m.direction !== "outbound" && <AddToCalendar ctx={ctx} m={m} />}
        {/* Alarma anti-duplicado (C): esta reservación YA fue creada. */}
        {createdRes && (
          <div className="infobanner" role="note" style={{ margin: "0 0 10px" }}>
            <span className="ib-ic" aria-hidden="true">⚠</span>
            <span>
              {tx("Reservation was created")}{" — "}
              {createdRes.serviceDate} · {fmtPickupTime(createdRes.pickupTime)} · {createdRes.pickupAddress || "—"} → {createdRes.dropoffAddress || "—"}
            </span>
          </div>
        )}

        <div>
          {threadCut && (
            <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600, margin: "2px 0 8px" }}>
              {tx("Showing the latest 8 messages of this conversation.")}
            </div>
          )}
          {thread.map((x) => (
            <div key={x.id} className={"am-msg" + (x.direction === "outbound" ? " me" : " am")}>
              <div className="am-bub">{x.body}<MessageMediaPreview messageId={x.id} media={x.media} /></div>
              <div style={{ alignSelf: x.direction === "outbound" ? "flex-end" : "flex-start", fontSize: 12.5, color: "var(--muted)", marginTop: 4, padding: "0 4px" }}>
                {fmtClock(x.createdAt)}
              </div>
            </div>
          ))}
        </div>

        {chip && (
          <div>
            <span className={"stchip " + chip.cls}>{tx(chip.text)}</span>
            {m.sendError && <div className="err">{m.sendError}</div>}
          </div>
        )}

        {(() => {
          // §192: si el mensaje fija hora de recogida y hay una
          // reserva round-trip de hoy con regreso abierto que casa
          // (cliente o apellido en el texto), un toque de Miguel
          // pone esa hora como regreso y enlaza el mensaje. Nada
          // automático, fare no se toca.
          const srcBody = m.direction !== "outbound" ? m.body : (threadAll.filter((x) => x.direction !== "outbound").slice(-1)[0]?.body || "")
          const parsedT = parseMessageForReservation(srcBody || "", new Date()).pickupTime
          if (!parsedT) return null
          const today = new Date().toLocaleDateString("en-CA")
          const surname = (srcBody.match(/\b(?:mr|mrs|ms)\.?\s+([A-Za-z]+)/i)?.[1] || "").toLowerCase()
          const res = ctx.reservations.find((r: any) => isRoundTripReservation(r) && r.status !== "Completed" && r.status !== "Cancelled" &&
            (r.serviceDate === today || r.leg === "return") && r.returnTime !== parsedT &&
            ((m.clientId && r.clientId === m.clientId) || (surname && String(r.passengerName || "").toLowerCase().includes(surname))))
          if (!res) return null
          return (
            <div className="infobanner" role="note" style={{ margin: "0 0 10px" }}>
              <span>🕑 {tx("Return pickup time in this message:")} <b>{fmtPickupTime(parsedT)}</b></span>
              <button type="button" className="btn primary" style={{ marginLeft: 8 }}
                onClick={() => {
                  // Dixie: regreso ya volteado → la hora ES la de
                  // recogida (pickupTime), no solo returnTime;
                  // ida aún abierta → solo se guarda returnTime y
                  // el volteo la aplica al completar la ida.
                  ctx.saveReservation({ ...res, returnTime: parsedT, ...(res.leg === "return" ? { pickupTime: parsedT } : {}), updatedAt: new Date().toISOString() } as any)
                  if (m.reservationId !== res.id) ctx.saveMessage({ ...m, reservationId: res.id, updatedAt: new Date().toISOString() })
                  ctx.toast(tx("Return pickup set on the reservation."))
                }}>
                {tx("SET RETURN")} {fmtPickupTime(parsedT)}
              </button>
            </div>
          )
        })()}
        {canReply(state197) && (
          <>
            <div className="fld" ref={composerRef}>
            <label>{tx("SUGGESTED REPLY")}</label>
            {!editing288 ? (
              <button type="button" className="btn primary" style={{ width: "100%", minHeight: 56, fontSize: 18, fontWeight: 900, borderRadius: 14, marginBottom: 8 }} onClick={beginEdit288}>
                ✎ {tx("EDIT")}
              </button>
            ) : (
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <button type="button" className="btn primary" style={{ flex: "1.4 1 0", minHeight: 56, fontSize: 17, fontWeight: 900, borderRadius: 14 }}
                  onClick={() => {
                    const text = draft.trim()
                    if (!text) { ctx.toast(tx("Write your message…")); return }
                    saveEditedDraft(`msg:${m.id}`, text)
                    editedRef.current = true
                    setDraft(text)
                    ctx.saveMessage({ ...m, draftReply: text, updatedAt: new Date().toISOString() })
                    setEditing288(false)
                    ctx.toast(tx("Edit saved — nothing was sent."))
                  }}>
                  {tx("SAVE EDIT")}
                </button>
                <button type="button" className="btn" style={{ flex: "1 1 0", minHeight: 56, fontSize: 17, fontWeight: 900, borderRadius: 14 }}
                  onClick={() => { setDraft(editSnapshotRef.current); setEditing288(false) }}>
                  {tx("CANCEL EDIT")}
                </button>
              </div>
            )}
            {draftMissing && (
              <div
                style={{
                  background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 10,
                  padding: "8px 10px", fontSize: 13, fontWeight: 600, marginBottom: 6,
                  color: "var(--muted)",
                }}
              >
                {tx("No draft yet — no suggested reply has arrived for this message. Write your reply below.")}
              </div>
            )}
            {localDraft && draft.trim() && (
              <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600, marginBottom: 6 }}>
                {tx("✎ Suggested reply prepared here, from this message — edit it right on the text.")}
              </div>
            )}
            <textarea
              ref={replyTextareaRef}
              rows={5}
              value={draft}
              readOnly={!editing288}
              onFocus={() => { if (!editing288) beginEdit288() }}
              onChange={(e) => {
                editedRef.current = true
                setDraft(e.target.value)
              }}
              placeholder={tx("Write the reply…")}
              style={{ fontSize: 17, lineHeight: 1.45 }}
            />
            <div style={{ fontSize: 13, color: "var(--muted)", fontWeight: 600, marginTop: 5 }}>
              {tx("Tap EDIT to change the exact text. SAVE EDIT keeps it here until you send. Nothing sends without your confirmation.")}
            </div>
            </div>
            <div className="fld">
              <label>{tx("REPLY FROM")}</label>
              <select value={replyFrom} onChange={(e) => setReplyFrom(e.target.value as ReplyFromId)}
                style={{ width: "100%", minHeight: 52, fontSize: 16, fontWeight: 700, borderRadius: 12, padding: "0 12px", background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--line)" }}>
                {REPLY_FROM_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} disabled={opt.mode === "not-connected"}>
                    {(opt.channel === "SMS" ? "SMS" : opt.label) + (opt.number ? " · " + opt.number : "") + (opt.mode === "not-connected" ? " — " + tx("not connected yet") : "")}
                  </option>
                ))}
              </select>
              <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 5 }}>{tx("Same line it came in on.")} {tx(replyFromOption(replyFrom).note)}</div>
            </div>
            {m.status === "approved" && draftDirty && (
              <div className="notebox">
                {tx("You edited the approved text: approving again queues the NEW text.")}
              </div>
            )}
          </>
        )}

        <div style={{ display: "flex", gap: 8, margin: "12px 0 4px" }}>
          <button type="button" className="btn" style={{ flex: "1 1 0", minWidth: 0, minHeight: 38, borderRadius: 10, fontSize: 14.5 }}
            disabled={!createdRes && !pickupRes197}
            onClick={() => { const r = createdRes || pickupRes197; if (r) ctx.openReservation(r.id, "messages") }}>
            {tx("View booking")}
          </button>
          <button type="button" className="btn" style={{ flex: "1 1 0", minWidth: 0, minHeight: 38, borderRadius: 10, fontSize: 14.5 }}
            onClick={() => { ctx.saveMessage({ ...m, status: "discarded", updatedAt: new Date().toISOString() }); ctx.toast(tx("Archived. It stays in the client record.")); close() }}>
            {tx("Archive")}
          </button>
          <button type="button" className="btn" style={{ flex: "1 1 0", minWidth: 0, minHeight: 38, borderRadius: 10, fontSize: 14.5 }}
            onClick={() => setClassifyOpen((v) => !v)}>
            {tx("Classify")}
          </button>
        </div>
        <div className="msgtail">
        {["sms_transport", "wa_business_transport"].includes(m.lane) && (
          <div style={{ margin: "10px 0", padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
            <button type="button" className="btn" onClick={() => setConsentOpen((value) => !value)}>
              {tx(consentOpen ? "HIDE CONSENT" : "MANAGE CHANNEL CONSENT")}
            </button>
            {consentOpen && (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 12, marginBottom: 6 }}>
                  SMS: <b>{consentStatus.sms.toUpperCase()}</b> · WhatsApp: <b>{consentStatus.whatsapp.toUpperCase()}</b>
                </div>
                <textarea rows={2} value={consentEvidence} onChange={(e) => setConsentEvidence(e.target.value)} placeholder={tx("Record consent evidence: date, how it was given, and what the client agreed to.")} />
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                  <button type="button" className="btn primary" disabled={consentBusy || consentEvidence.trim().length < 10} onClick={() => void recordConsent("opted_in")}>{tx("RECORD OPT-IN")}</button>
                  <button type="button" className="btn" disabled={consentBusy} onClick={() => void recordConsent("opted_out")}>{tx("RECORD OPT-OUT")}</button>
                </div>
              </div>
            )}
          </div>
        )}
        <div className="msg-actions" style={{ display: "flex", flexWrap: "wrap", gap: 6, position: "static" }}>
          {m.status === "approved" && ["", "queued"].includes(m.sendState) && m.lane === "wa_business_transport" && (
            <button type="button" className="btn primary" style={actionBtnStyle} onClick={() => void sendNow()}>
              {tx("SEND NOW")}
            </button>
          )}
          {m.status === "approved" && m.sendState === "" && m.lane === "sms_transport" && (
            <button type="button" className="btn primary" style={actionBtnStyle} onClick={() => void sendNow()}>
              {tx("QUEUE SMS")}
            </button>
          )}
          {m.sendState === "failed" && m.lane === "sms_transport" && m.direction === "outbound" && (
            <button type="button" className="btn primary" style={actionBtnStyle} onClick={() => void sendNow()}>
              {tx("RETRY SMS SEND")}
            </button>
          )}
          {m.sendState === "failed" && m.lane === "wa_business_transport" && (
            <button type="button" className="btn primary" style={actionBtnStyle} onClick={() => void sendNow()}>
              {tx("RETRY SEND")}
            </button>
          )}
          {m.channel === "WhatsApp" && m.lane === "wa_business_transport" &&
            (m.providerMessageId || m.providerReferenceId || m.sendState === "indeterminate" || m.status === "sent") && (
              <button type="button" className="btn" style={actionBtnStyle} onClick={() => void checkDelivery()}>
                {tx("CHECK DELIVERY")}
              </button>
            )}
          {!client && (
            <button
              type="button"
              className="btn" style={actionBtnStyle}
              onClick={() => {
                // La ficha se crea con lo que haya: campos de la
                // fila o, si vienen vacíos (fallo B), el nombre y el
                // teléfono leídos del cuerpo. El teléfono del cuerpo
                // queda ESTAMPADO en la fila como su teléfono (D).
                const parsed = parseMessageForReservation(m.body || "", new Date())
                // §161: desde un saliente (carta/PDF enviado por el
                // 8109) la ficha nace con el teléfono del cliente
                // que lo recibió y su nombre guardado si viene; la
                // dirección se completa de lo que diga el documento,
                // en la ficha, con la aprobación de Miguel.
                const c = m.direction === "outbound"
                  ? ctx.findOrCreateClient(m.chatName || "", m.toPhone || "")
                  : ctx.findOrCreateClient(m.fromName || parsed.senderName || "", m.fromPhone || parsed.senderPhone || "")
                if (c) {
                  // §161: cuenta de cliente de TAXES (Impuestos/
                  // Brakha) cuando nace de ese carril; el número de
                  // cuenta se asigna en la ficha como toda cuenta.
                  if (m.fn === "taxes" && c.laneLabel === "transport") {
                    ctx.saveClient({ ...c, laneLabel: "taxes" })
                  }
                  ctx.saveMessage({
                    ...m,
                    clientId: c.id,
                    ...(!m.fromPhone && parsed.senderPhone ? { fromPhone: parsed.senderPhone } : {}),
                    updatedAt: new Date().toISOString(),
                  })
                  ctx.toast(tx("Client file created — with NO account number. You assign it from the file when the client becomes recurring."))
                }
              }}
            >
              {tx("Create client file")}
            </button>
          )}
          {client && (
            <button type="button" className="btn" style={actionBtnStyle} onClick={() => ctx.openClient(client.id, "messages")}>
              {tx("Open client")}
            </button>
          )}
          {m.direction !== "outbound" &&
            (createdRes ? (
              <button type="button" className="btn" style={actionBtnStyle} onClick={() => ctx.openReservation(createdRes.id, "messages")}>
                {tx("Reservation created — view it")}
              </button>
            ) : (
              <button type="button" className="btn" style={actionBtnStyle} onClick={createReservation}>
                {tx("Create reservation")}
              </button>
            ))}
          <button
            type="button"
            className="btn" style={actionBtnStyle}
            onClick={() => ctx.saveMessage({ ...m, needsFollowUp: !m.needsFollowUp, updatedAt: new Date().toISOString() })}
          >
            📌 {m.needsFollowUp ? tx("Unmark follow-up") : tx("Mark follow-up")}
          </button>
          {m.fn === "" && m.chatId && (
            <>
              <button type="button" className="btn" style={actionBtnStyle} onClick={() => labelGroup(ctx, m, "taxes")}>→ {tx("TAXES")}</button>
              <button type="button" className="btn" style={actionBtnStyle} onClick={() => labelGroup(ctx, m, "work_groups")}>→ {tx("WORK")}</button>
            </>
          )}
        </div>

        <div className="sheet-actions">
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              /* §290: de una, sin confirmación. */
              ctx.removeMessage(m.id)
              ctx.toast(tx("Deleted."))
              close()
            }}
          >
            {tx("Delete")}
          </button>
          {m.direction !== "outbound" && m.status === "pending" && (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                // Ignorar (B): el mensaje sale de la bandeja y queda
                // en el historial de SU cliente con la etiqueta
                // IGNORED — si aún no tiene ficha, se enlaza/crea
                // primero con el nombre/teléfono del mensaje o del
                // cuerpo, para que el registro tenga dónde vivir.
                let base = m
                if (!m.clientId) {
                  const parsed = parseMessageForReservation(m.body || "", new Date())
                  const c = ctx.findOrCreateClient(m.fromName || parsed.senderName || m.chatName || "", m.fromPhone || parsed.senderPhone || "")
                  if (c) {
                    base = {
                      ...m,
                      clientId: c.id,
                      ...(!m.fromPhone && parsed.senderPhone ? { fromPhone: parsed.senderPhone } : {}),
                    }
                  }
                }
                try {
                  const response = await fetch("/api/crm/messages/status", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ messageId: m.id, action: "ignore" }),
                  })
                  const result = (await response.json().catch(() => ({}))) as { ok?: boolean }
                  if (!response.ok || !result.ok) throw new Error("status update failed")
                  ctx.saveMessage({ ...base, status: "discarded", updatedAt: new Date().toISOString() })
                  ctx.setMsgIgnored(m.id, true)
                  close()
                } catch {
                  ctx.toast(tx("Could not update this message in the cloud. Please retry."))
                }
              }}
            >
              {tx("Ignore")}
            </button>
          )}
        </div>
        </div>
        </div>
        {canReply(state197) && (
        <div className="msgbar">
          {(
            <div className="msgbar-main">
              {m.direction !== "outbound" && ((m.status === "approved" && !draftDirty) || m.status === "sent") ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", minWidth: 0 }}>
              {/* §297 (Miguel, 2026-12-23 19:07 EST, photo): APPROVED —
                  NOT IN OUTBOX YET showed only EDIT and RETURN TO
                  PENDING, no way to queue. This state now carries its
                  own clear APPROVE & QUEUE: exact saved text, exact
                  number, one queue attempt per tap, no duplicates
                  (the server transition is conditional/idempotent). */}
              {m.status === "approved" && ["", "failed"].includes(m.sendState) && ["sms_transport", "wa_business_transport"].includes(m.lane) && (
                <button
                  type="button"
                  className="btn primary"
                  style={{ minHeight: 60, fontSize: 16.5, fontWeight: 900, borderRadius: 14, width: "100%", minWidth: 0, whiteSpace: "normal" }}
                  disabled={queueBusy297 || !(m.approvedReply || draft).trim()}
                  onClick={async () => {
                    if (queueBusy297) return
                    const text = (m.approvedReply || draft).trim()
                    if (!window.confirm(tx("Send this exact message?") + "\n\n" + text + "\n\n" + tx("To:") + " " + formatPhoneDisplay(contactPhone))) return
                    setQueueBusy297(true)
                    try { await ctx.approveMessage(m, text) } finally { setQueueBusy297(false) }
                  }}
                >
                  {tx(queueBusy297 ? "QUEUEING…" : "APPROVE & QUEUE")}
                </button>
              )}
              <button
                type="button"
                className="btn"
                style={{ width: "100%", minWidth: 0 }}
                onClick={() => {
                  // P2-02: también para `sent` (Reenviar) — vuelve a
                  // pendiente limpiando el rastro de envío, con su
                  // borrador intacto y aprobación nueva. Al volver a
                  // trabajarlo deja de contar como ignorado (B).
                  ctx.setMsgIgnored(m.id, false)
                  ctx.saveMessage({
                    ...m,
                    status: "pending",
                    sendState: "",
                    dispatchedAt: "",
                    sentAt: m.status === "sent" ? "" : m.sentAt,
                    approvedReply: "",
                    updatedAt: new Date().toISOString(),
                  })
                }}
              >
                {tx("RETURN TO PENDING")}
              </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn primary"
                style={{ minHeight: 60, fontSize: 16.5, fontWeight: 900, borderRadius: 14 }}
                disabled={!draft.trim()}
                onClick={() => {
                  if (editing288) { ctx.toast(tx("Tap SAVE EDIT first — then approve the exact text.")); return }
                  const opt = replyFromOption(replyFrom)
                  const text = draft.trim()
                  // Diseño §192: confirmación con texto exacto y
                  // número exacto antes de enviar. Nada de un toque.
                  if (!window.confirm(tx("Send this exact message?") + "\n\n" + text + "\n\n" + tx("From:") + " " + opt.label + " " + opt.number)) return
                  if (m.direction !== "outbound" && opt.lane === m.lane) {
                    // Misma línea de origen: flujo de siempre.
                    clearEditedDraft(`msg:${m.id}`)
                    void ctx.approveMessage(m, text)
                    return
                  }
                  // §192: desde un saliente (o desde otra línea) la
                  // respuesta nace como saliente NUEVO en la línea
                  // elegida; la fila abierta no se re-aprueba ni se
                  // corrompe. Solo sale con este toque de Miguel.
                  // §189: Miguel eligió OTRA línea. La respuesta nace
                  // como saliente en ESA línea (record honesto) y el
                  // entrante queda aprobado con la marca de desde
                  // dónde salió. Nada se manda sin este toque suyo.
                  const recipient = (m.direction === "outbound" ? m.toPhone : m.fromPhone) || knownClient?.phone || ""
                  clearEditedDraft(`msg:${m.id}`)
                  ctx.queueOutgoing({
                    clientId: m.clientId || knownClient?.id || "",
                    channel: opt.channel,
                    lane: opt.lane,
                    fn: opt.fn,
                    fromName: "Miguel Cabrera",
                    fromPhone: recipient,
                    toPhone: recipient,
                    body: text,
                    draftReply: text,
                    approvedReply: text,
                  })
                  if (m.direction !== "outbound") ctx.saveMessage({
                    ...m, status: "approved", approvedReply: text, draftReply: text,
                    approvedAt: new Date().toISOString(), sendVia: "reply_from:" + opt.id,
                    sendError: "", updatedAt: new Date().toISOString(),
                  })
                  if (opt.mode === "manual-whatsapp") {
                    const url = whatsappThreadUrl(recipient, opt.lane, undefined, text)
                    if (url) window.open(url, "_self")
                    ctx.toast(tx("Draft saved. Your WhatsApp (8109) opens with the text ready — tap send there."))
                  } else {
                    ctx.toast(tx("Reply queued from") + " " + opt.label + " " + opt.number + ".")
                  }
                }}
              >
                {tx("APPROVE & SEND TO")} {formatPhoneDisplay(contactPhone)}
              </button>
            )}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  )
}


function ReservationScanDetail({ ctx, message }: { ctx: CrmCtx; message: CRMMessage }) {
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [loadingEvidence, setLoadingEvidence] = useState(false)
  const reviewed = message.extractionReviewed || message.extractionOriginal || {}
  const evidence = message.evidence || []

  useEffect(() => {
    let active = true
    async function load() {
      const sb = crmSupabaseBrowser()
      if (!sb || !ctx.ownerId || evidence.length === 0) return
      setLoadingEvidence(true)
      const next: Record<string, string> = {}
      for (const item of evidence) {
        if (!item.path.startsWith(ctx.ownerId + "/reservation-scans/")) continue
        const { data, error } = await sb.storage.from("crm-client-photos").createSignedUrl(item.path, 300)
        if (!error && data?.signedUrl) next[item.evidenceId] = data.signedUrl
      }
      if (active) { setSignedUrls(next); setLoadingEvidence(false) }
    }
    void load()
    return () => { active = false }
  }, [ctx.ownerId, message.id])

  const fields: [string, string][] = [
    ["Platform", "sourcePlatform"], ["Platform reference", "reference"],
    ["Passenger", "passengerName"], ["Passenger phone", "passengerPhone"],
    ["Booking created", "bookingCreatedAt"], ["Online by", "onlineBy"],
    ["Service date", "serviceDate"], ["Pickup time", "pickupTime"],
    ["Estimated arrival", "estimatedArrival"], ["Passengers", "passengers"],
    ["Pickup", "pickupAddress"], ["Stop", "stopAddress"], ["Drop-off", "dropoffAddress"],
    ["Fare", "fare"], ["Tolls", "tolls"], ["Distance", "distance"], ["Duration", "duration"],
  ]
  const value = (key: string) => {
    const v = reviewed[key]
    return v == null || v === "" ? "—" : String(v)
  }
  function reviewReservation() {
    if (message.reservationId) {
      ctx.openReservation(message.reservationId, "messages")
      return
    }
    const prefill: Partial<import("./types").CRMReservation> = {
      clientId: message.clientId || "",
      passengerName: value("passengerName") === "—" ? "" : value("passengerName"),
      passengerPhone: value("passengerPhone") === "—" ? "" : value("passengerPhone"),
      serviceDate: value("serviceDate") === "—" ? "" : value("serviceDate"),
      pickupTime: value("pickupTime") === "—" ? "" : value("pickupTime"),
      passengers: Number(reviewed.passengers) > 0 ? Number(reviewed.passengers) : 1,
      pickupAddress: value("pickupAddress") === "—" ? "" : value("pickupAddress"),
      stopAddress: value("stopAddress") === "—" ? "" : value("stopAddress"),
      dropoffAddress: value("dropoffAddress") === "—" ? "" : value("dropoffAddress"),
      fare: Number(reviewed.fare) || 0,
      tolls: Number(reviewed.tolls) || 0,
      notes: typeof reviewed.notes === "string" ? reviewed.notes : "",
    }
    ctx.openReservationForm({ clientId: prefill.clientId, prefill })
    ctx.patchUi({ resFromMessage: message.id })
  }
  return (
    <div className="sheetwrap">
      <div className="sheet">
        <div className="sheet-h">
          <b>{tx("AI Scanner source")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={() => ctx.patchUi({ msgSel: null })}>✕</button>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
          <span className="chip">AI Scanner · Transport</span>
          <span className={"stchip " + (message.sourceReviewState === "linked" ? "st-sent" : message.sourceReviewState === "dismissed" ? "st-discarded" : "st-pending")}>{tx((message.sourceReviewState || "pending").toUpperCase())}</span>
          <span style={{ alignSelf: "center", fontSize: 12, color: "var(--muted)" }}>{fmtDateTime(message.createdAt, ctx.lang === "es" ? "es-ES" : "en-US")}</span>
        </div>
        {message.sourceReviewState === "needs_review" && <div className="notebox">{tx("Possible duplicate evidence detected. Review the source before linking a reservation.")}</div>}
        <div className="lab">{tx("SOURCE AND EXTRACTED DATA")}</div>
        <div className="card" style={{ padding: 10, marginBottom: 10 }}>
          {fields.map(([label, key]) => (
            <div key={key} className="kv" style={{ margin: "4px 0" }}>
              <span>{tx(label)}</span><b style={{ textAlign: "right", maxWidth: "62%", overflowWrap: "anywhere" }}>{value(key)}</b>
            </div>
          ))}
          {Array.isArray(reviewed.missingFields) && reviewed.missingFields.length > 0 && <div className="notebox">{tx("Missing fields")}: {(reviewed.missingFields as string[]).join(", ")}</div>}
          {Array.isArray(reviewed.uncertainFields) && reviewed.uncertainFields.length > 0 && <div className="notebox">{tx("Needs verification")}: {(reviewed.uncertainFields as string[]).join(", ")}</div>}
          {Array.isArray(reviewed.imageIndices) && <div className="row-s">{tx("Confirmed screenshot grouping")}: {(reviewed.imageIndices as number[]).join(", ")}</div>}
        </div>
        <details className="card" style={{ padding: 10, marginBottom: 10 }}>
          <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 12 }}>{tx("Original AI extraction")}</summary>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 11, color: "var(--muted)", marginTop: 8 }}>{JSON.stringify(message.extractionOriginal || {}, null, 2)}</pre>
        </details>
        <div className="lab">{tx("PRIVATE SOURCE EVIDENCE")}</div>
        {loadingEvidence && <p className="row-s">{tx("Loading private evidence…")}</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(112px,1fr))", gap: 8 }}>
          {evidence.map((item) => (
            <div key={item.evidenceId} className="card" style={{ padding: 6 }}>
              {signedUrls[item.evidenceId] ? <img src={signedUrls[item.evidenceId]} alt={item.filename} style={{ width: "100%", height: 116, objectFit: "contain", borderRadius: 8 }} /> : <div style={{ height: 116, display: "grid", placeItems: "center", color: "var(--muted)" }}>🔒</div>}
              <div style={{ fontSize: 11, overflowWrap: "anywhere" }}>{item.filename}</div>
              <div className="row-s">Image {item.imageIndex} · {Math.ceil(item.byteSize / 1024)} KB</div>
            </div>
          ))}
        </div>
        {message.reservationId ? (
          <div className="notebox">{tx("This source is already linked to a reservation. It cannot create another reservation.")}</div>
        ) : message.sourceReviewState === "dismissed" ? (
          <div className="notebox">{tx("This scanner source was dismissed and will not create a reservation.")}</div>
        ) : (
          <div className="sheet-actions sticky">
            <button type="button" className="btn" onClick={() => { ctx.saveMessage({ ...message, status: "discarded", sourceReviewState: "dismissed", updatedAt: new Date().toISOString() }); ctx.patchUi({ msgSel: null }) }}>{tx("Dismiss scan")}</button>
            <button type="button" className="btn primary" onClick={reviewReservation}>{tx("Review reservation")}</button>
          </div>
        )}
        <div className="row-s" style={{ marginTop: 10 }}>{tx("Original AI extraction is preserved separately from owner-reviewed values.")}</div>
      </div>
    </div>
  )
}

/** Registro manual de un mensaje (intake): SMS/WhatsApp que Miguel
 *  anota a mano, incluida la llamada perdida con su seguimiento. */
export function IntakeSheet({ ctx }: { ctx: CrmCtx }) {
  const [lane, setLane] = useState("sms_transport")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [body, setBody] = useState("")
  const [missed, setMissed] = useState(false)
  const [groupName, setGroupName] = useState("")
  const [groupFn, setGroupFn] = useState("")
  const close = () => ctx.patchUi({ intake: false })

  function save() {
    const isGroup = lane === "wa_personal" && groupName.trim().length > 0
    const chatId = isGroup ? "manual-" + groupName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") : ""
    let groups = ctx.groups
    if (isGroup && groupFn && !groups.some((g) => g.groupId === chatId)) {
      groups = [...groups, { groupId: chatId, fn: groupFn, labelledBy: "miguel", labelledAt: new Date().toISOString(), subjectSnapshot: groupName.trim() }]
      ctx.saveGroups(groups)
    }
    const c = phone.trim() || name.trim() ? ctx.findOrCreateClient(name, phone) : null
    const fn = lane === "sms_transport" || lane === "wa_business_transport" ? "transport" : isGroup ? groupFn : "taxes"
    const msg: CRMMessage = {
      ...emptyMessage(),
      clientId: c?.id || "",
      channel: lane === "sms_transport" ? "SMS" : "WhatsApp",
      lane,
      fn,
      fromName: name.trim(),
      fromPhone: phone.trim(),
      body: body.trim() || (missed ? tx("Missed call") : ""),
      chatId,
      chatName: isGroup ? groupName.trim() : "",
      needsFollowUp: missed,
      // P2-20f: la firma se adapta al carril — en impuestos firma solo
      // "Miguel", sin el nombre de la compañía de transporte.
      draftReply: missed
        ? "Hello " +
          (name.trim().split(" ")[0] || "") +
          (fn === "taxes"
            ? ", this is Miguel. I received your call and I will call you back shortly. Thank you!"
            : ", this is Miguel from Island City Transit. I received your call and I will call you back shortly. Thank you!")
        : "",
    }
    ctx.saveMessage(msg)
    close()
    ctx.toast(tx("Message logged in its lane."))
  }

  return (
    <div className="sheetwrap">
      <div className="sheet">
        <div className="sheet-h">
          <b>{tx("Log message")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={close}>✕</button>
        </div>
        <div className="fld">
          <label>{tx("Lane")}</label>
          <select value={lane} onChange={(e) => setLane(e.target.value)}>
            <option value="sms_transport">SMS</option>
            <option value="wa_business_transport">WhatsApp Business</option>
            <option value="wa_personal">{tx("Personal WhatsApp (taxes / groups)")}</option>
          </select>
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Name")}</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="fld">
            <label>{tx("Phone")}</label>
            <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        {lane === "wa_personal" && (
          <div className="grid2">
            <div className="fld">
              <label>{tx("Group name (if it is a group)")}</label>
              <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="E.g.: NYC Jobs — drivers" />
            </div>
            <div className="fld">
              <label>{tx("Group function")}</label>
              <select value={groupFn} onChange={(e) => setGroupFn(e.target.value)}>
                <option value="">{tx("Decide later (quarantine)")}</option>
                <option value="taxes">{tx("Taxes")}</option>
                <option value="work_groups">{tx("Work groups")}</option>
              </select>
            </div>
          </div>
        )}
        <div className="fld">
          <label>{tx("Message")}</label>
          <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
          <input type="checkbox" checked={missed} onChange={(e) => setMissed(e.target.checked)} />
          {tx("It was a missed call — draft the call-back follow-up")}
        </label>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={close}>{tx("Cancel")}</button>
          <button type="button" className="btn primary" onClick={save}>{tx("SAVE")}</button>
        </div>
      </div>
    </div>
  )
}

/** Broadcast de impuestos: UNA aprobación de Miguel = una fila
 *  saliente encolada por cliente del grupo (con su campaignRef);
 *  nunca se mezcla con transporte. */
export function BroadcastSheet({ ctx }: { ctx: CrmCtx }) {
  const [audience, setAudience] = useState<"taxes" | "both">("taxes")
  const [text, setText] = useState("")
  const targets = ctx.clients.filter((c) =>
      audience === "taxes"
        ? c.laneLabel === "taxes" || c.laneLabel === "both" // P2-15: la audiencia taxes incluye a los 'both'
        : audience === "both"
          ? c.laneLabel === "both"
          : c.laneLabel === "transport" || c.laneLabel === "both")
  const close = () => ctx.patchUi({ broadcast: false })

  function send() {
    if (!text.trim() || targets.length === 0) return
    if (!window.confirm(tx("Queue this message for") + " " + targets.length + " " + tx("tax clients? Each one enters the outbox as its own approved message."))) return
    const ref = "camp-" + Date.now().toString(36)
    for (const c of targets) {
      ctx.queueOutgoing({
        clientId: c.id,
        channel: "WhatsApp",
        lane: "wa_personal",
        fn: "taxes",
        campaignRef: ref,
        fromName: "Island City Transit",
        fromPhone: c.phone,
        body: text.trim(),
        draftReply: "",
      })
    }
    close()
    ctx.toast(tx("Broadcast queued:") + " " + targets.length)
  }

  return (
    <div className="sheetwrap">
      <div className="sheet">
        <div className="sheet-h">
          <b>📣 {tx("Taxes broadcast")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={close}>✕</button>
        </div>
        <div className="fld">
          <label>{tx("Audience")}</label>
          <select value={audience} onChange={(e) => setAudience(e.target.value as "taxes" | "both")}>
            <option value="taxes">{tx("Taxes only")}</option>
            <option value="both">{tx("Taxes + clients in both groups")}</option>
          </select>
        </div>
        <div className="fld">
          <label>{tx("Message")}</label>
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("E.g.: Tax season is open — book your appointment…")} />
        </div>
        <div className="notebox">
          {targets.length} {tx("clients will receive it, each as their own queued message. Nothing sends without the outbox.")}
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={close}>{tx("Cancel")}</button>
          <button type="button" className="btn primary" disabled={!text.trim() || targets.length === 0} onClick={send}>
            {tx("QUEUE BROADCAST")}
          </button>
        </div>
      </div>
    </div>
  )
}
