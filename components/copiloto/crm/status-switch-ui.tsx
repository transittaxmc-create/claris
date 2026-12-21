"use client"

/**
 * §168 — Mensajes de status SOLO con confirmación de Miguel
 * (2026-12-11: «nada automático. A ningún cliente.»). Esto REEMPLAZA
 * el switch automático §143: ningún texto de status sale solo,
 * nunca. El botón en la reservación enseña el mensaje exacto,
 * Miguel confirma en ese momento y recién ahí se encola por
 * queueOutgoing (outbox real, estado honesto en Mensajes).
 * Ningún status se repite en la misma reserva sin RESET de Miguel.
 * Los retenidos viejos del §143 se descartan sin enviar.
 *
 * Dixie 2026-12-11 (fallo Shah 14:14/14:23 EST: tocó ON MY WAY /
 * Arrived y no salió popup ni mensaje) — causas raíz corregidas:
 *  1. La clave «ya enviado» era solo el id de la reserva: en un
 *     round trip (mismo id ida/regreso) los status de la ida
 *     bloqueaban los del regreso. Ahora la identidad es
 *     reserva+tramo+tipo (statusScopeId).
 *  2. tap() regresaba EN SILENCIO si ya estaba enviado: ni popup ni
 *     aviso. Ahora todo toque responde: popup con el texto exacto,
 *     o aviso claro de ya enviado / sin teléfono.
 *  3. El popup esperaba la red en serie (ETA ≤3.5 s + tracking
 *     ≤3.5 s = hasta 7 s sin nada en pantalla). Ahora el popup abre
 *     AL INSTANTE con el texto exacto; ETA/link llegan en paralelo
 *     y actualizan el texto solo si el popup sigue abierto. Lo que
 *     Miguel ve al confirmar es exactamente lo que se encola.
 *  4. Los botones de etapa de TODAY (hero) y CAR MODE avanzaban la
 *     etapa sin abrir popup. Ahora abren ESTE mismo popup
 *     (useStatusConfirm), sin añadir nada visible a esas pantallas.
 *  5. Confirmar dos veces seguidas podía encolar dos veces mientras
 *     el outbox respondía: guarda en-vuelo + popup abierto hasta
 *     que el outbox confirma; si falla, queda abierto para reintentar.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import {
  alreadySent,
  loadStatusSwitch,
  pickupInstant,
  markSent,
  resetTripStatus,
  saveStatusSwitch,
  statusMessageText,
  statusScopeId,
  statusSentKey,
  trackDriverLink,
  type StatusKind,
  type StatusSwitchState,
} from "@/lib/crm/status-switch"
import { detectMessageLanguage } from "@/lib/crm/draft-reply"
import { clearEditedDraft, loadEditedDraft, saveEditedDraft } from "@/lib/crm/edited-draft"
import type { CrmCtx } from "./ctx"
import { tx } from "./i18n"
import type { CRMReservation } from "./types"

export type PreparedStatus = { kind: StatusKind; body: string; phone: string; editKey: string }

export function useStatusSwitch(ctx: CrmCtx) {
  const [state, setState] = useState<StatusSwitchState>(() => {
    const loaded = loadStatusSwitch()
    // §168: retenidos del switch automático §143 nunca salen.
    return loaded.held.length ? { ...loaded, held: [], day: "", trips: {} } : loaded
  })
  const stateRef = useRef(state)
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx
  /* Confirmaciones en vuelo (scope:kind): un doble toque en Confirm
     no encola dos veces mientras el outbox responde. */
  const inFlightRef = useRef<Set<string>>(new Set())
  /* Popups cancelados antes de que la red responda: su tracking de
     vista previa se apaga y nada se encola. */
  const cancelledRef = useRef<Set<string>>(new Set())

  const commit = useCallback((next: StatusSwitchState) => {
    stateRef.current = next
    setState(next)
    saveStatusSwitch(next)
  }, [])

  /**
   * Varias pantallas tienen su propio hook (Trip Detail, TODAY, CAR
   * MODE): antes de preparar/confirmar se relee localStorage y se
   * une con lo de memoria, para que un status confirmado en una
   * pantalla bloquee el duplicado en cualquier otra.
   */
  const refreshState = useCallback((): StatusSwitchState => {
    const loaded = loadStatusSwitch()
    const cur = stateRef.current
    const merged: StatusSwitchState = {
      ...cur,
      sent: Array.from(new Set([...loaded.sent, ...cur.sent])).slice(-200),
      sentAt: { ...(loaded.sentAt || {}), ...(cur.sentAt || {}) },
      msgIds: { ...(loaded.msgIds || {}), ...(cur.msgIds || {}) },
    }
    stateRef.current = merged
    setState(merged)
    return merged
  }, [])

  /** ETA en minutos por la ruta TomTom existente; null si no se puede (sin llave/red/GPS). */
  const fetchEtaMinutes = useCallback(async (pickupAddress: string): Promise<number | null> => {
    const c = ctxRef.current
    if (c.gps.lat == null || c.gps.lng == null || !pickupAddress.trim()) return null
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null
      const killer = ctrl ? window.setTimeout(() => ctrl.abort(), 3500) : 0
      const res = await fetch("/api/crm/tomtom/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waypoints: [{ lat: c.gps.lat, lng: c.gps.lng }, { address: pickupAddress }],
        }),
        signal: ctrl?.signal,
      }).finally(() => { if (killer) window.clearTimeout(killer) })
      const data = (await res.json().catch(() => null)) as { durationTrafficS?: number } | null
      const secs = Number(data?.durationTrafficS) || 0
      return secs > 0 ? Math.max(1, Math.round(secs / 60)) : null
    } catch {
      return null
    }
  }, [])

  const queueStatus = useCallback(
    async (p: {
      scopeId: string
      reservationId: string
      kind: StatusKind
      clientId: string
      phone: string
      body: string
    }): Promise<boolean> => {
      const c = ctxRef.current
      /* §172: se espera la confirmación del servidor: queued = en
         outbox (chip honesto, no repetible); failed = NO se marca y
         Miguel puede reintentar. */
      const partial = {
        clientId: p.clientId,
        reservationId: p.reservationId,
        channel: "SMS",
        lane: "sms_transport",
        fn: "transport",
        fromName: "Miguel",
        fromPhone: p.phone,
        body: p.body,
        draftReply: "",
      }
      const msg = c.queueOutgoingConfirmed
        ? await c.queueOutgoingConfirmed(partial)
        : c.queueOutgoing(partial)
      if (msg.sendState === "failed") {
        c.toast(tx("The message did not enter the outbox — nothing was sent. Tap again to retry."))
        return false
      }
      commit(markSent(stateRef.current, p.scopeId, p.kind, new Date(), msg.id))
      return true
    },
    [commit],
  )

  /**
   * Prepara el mensaje exacto para que Miguel lo VEA. No envía nada.
   * Devuelve null (con aviso visible, nunca en silencio) si ya se
   * envió ese status en ese tramo o si no hay teléfono.
   *
   * Dixie: resuelve AL INSTANTE con el texto base exacto (hora de
   * recogida incluida) para que el popup salga con el toque; el ETA
   * y el link de tracking se buscan en paralelo y, si llegan con el
   * popup aún abierto, onEnriched actualiza el texto en pantalla.
   * Confirmar encola exactamente el texto visible en ese momento.
   */
  const prepareStatus = useCallback(
    async (
      r: CRMReservation,
      kind: StatusKind,
      onEnriched?: (body: string) => void,
    ): Promise<PreparedStatus | null> => {
      const c = ctxRef.current
      const scopeId = statusScopeId(r)
      const key = statusSentKey(scopeId, kind)
      cancelledRef.current.delete(key)
      const st = refreshState()
      if (alreadySent(st, scopeId, kind)) {
        const prevId = st.msgIds?.[key]
        const prev = prevId ? c.messages.find((m) => m.id === prevId) : undefined
        if (!prev || prev.sendState !== "failed") {
          c.toast(tx("That status message was already sent for this reservation — use RESET to send it again."))
          return null
        }
        /* §172: el intento anterior falló en el outbox — reintento
           permitido, nada salió al cliente. */
        commit({ ...stateRef.current, sent: stateRef.current.sent.filter((k) => k !== key) })
      }
      /* §213 (Miguel 2026-12-11 22:22 EST): On My Way SOLO dentro de
         30 min antes del pickup, nunca más de media hora antes
         (recogida 6 AM: nada de texto a las 2-3 AM). Antes de la
         ventana: aviso claro, nada se envía; si quiere avisar antes
         lo manda de su teléfono y Copiloto lo archiva igual. */
      const pickupAt = pickupInstant(r.serviceDate || "", r.pickupTime || "")
      const minsToPickup = pickupAt ? Math.round((pickupAt.getTime() - Date.now()) / 60000) : null
      if (kind === "onmyway" && minsToPickup != null && minsToPickup > 30) {
        const opens = new Date((pickupAt as Date).getTime() - 30 * 60000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
        c.toast(tx(`On My Way message opens 30 minutes before pickup (${opens}). Nothing was sent. Call the client, or text from your phone and Copiloto archives it.`))
        return null
      }
      /* Mapa/posición en vivo solo a 5-10 min del pickup. */
      const withMap = minsToPickup == null || minsToPickup <= 10
      const client = c.clients.find((x) => x.id === r.clientId)
      const phone = (client?.phone || r.passengerPhone || "").trim()
      if (!phone) {
        c.toast(tx("No phone number for this client — add it to the client file first."))
        return null
      }
      const name = r.passengerName || client?.name || ""
      const latestInbound = c.messages
        .filter((m) => m.direction === "inbound" && (m.reservationId === r.id || (!!r.clientId && m.clientId === r.clientId)))
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0]
      const lang = detectMessageLanguage(latestInbound?.body || "")
      const baseBody = statusMessageText({
        kind,
        lang,
        name,
        etaMinutes: null,
        pickupTime: r.pickupTime || "",
        trackLink: kind === "onmyway" && withMap ? trackDriverLink(c.gps, r.pickupAddress || "") : "",
      })
      if (kind === "onmyway" && onEnriched) {
        /* Enriquecimiento en paralelo, sin bloquear el popup. */
        void (async () => {
          const etaPromise = fetchEtaMinutes(r.pickupAddress || "")
          const trackPromise = (async (): Promise<string> => {
            try {
              const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null
              const killer = ctrl ? window.setTimeout(() => ctrl.abort(), 3500) : 0
              const res = await fetch("/api/crm/tracking", {
                method: "POST", headers: { "Content-Type": "application/json" },
                signal: ctrl?.signal,
                body: JSON.stringify({ action: "start", reservationId: r.id, pickupAddress: r.pickupAddress || "", pickupTime: r.pickupTime || "", driverName: "Miguel", lat: c.gps.lat, lng: c.gps.lng, pickupLat: r.pickupLatitude ?? null, pickupLng: r.pickupLongitude ?? null }),
              })
              if (killer) window.clearTimeout(killer)
              const data = (await res.json().catch(() => null)) as { url?: string; token?: string } | null
              if (res.ok && data?.url && data?.token) {
                if (!cancelledRef.current.has(key)) {
                  try { localStorage.setItem(`claris_track_${r.id}`, data.token) } catch {}
                }
                return data.url
              }
            } catch {}
            return ""
          })()
          const [etaMinutes, liveLink] = await Promise.all([etaPromise, trackPromise])
          if (cancelledRef.current.has(key)) return
          const enriched = statusMessageText({
            kind,
            lang,
            name,
            etaMinutes,
            pickupTime: r.pickupTime || "",
            trackLink: withMap ? liveLink || trackDriverLink(ctxRef.current.gps, r.pickupAddress || "") : "",
          })
          /* §288: la edición guardada de Miguel no se sobrescribe. */
          if (enriched !== baseBody && !loadEditedDraft(`status:${scopeId}:${kind}`).trim()) onEnriched(enriched)
        })()
      }
      const editKey = `status:${scopeId}:${kind}`
      const savedEdit = loadEditedDraft(editKey)
      return { kind, body: savedEdit.trim() ? savedEdit : baseBody, phone, editKey }
    },
    [commit, fetchEtaMinutes, refreshState],
  )

  /** Miguel confirmó viendo el texto exacto: recién ahí se encola, una vez. */
  const confirmStatus = useCallback(
    async (r: CRMReservation, prepared: PreparedStatus): Promise<boolean> => {
      const scopeId = statusScopeId(r)
      const key = statusSentKey(scopeId, prepared.kind)
      if (inFlightRef.current.has(key)) return false
      refreshState()
      if (alreadySent(stateRef.current, scopeId, prepared.kind)) {
        ctxRef.current.toast(tx("That status message was already sent for this reservation — use RESET to send it again."))
        return false
      }
      inFlightRef.current.add(key)
      try {
        const ok = await queueStatus({
          scopeId,
          reservationId: r.id,
          kind: prepared.kind,
          clientId: r.clientId,
          phone: prepared.phone,
          body: prepared.body,
        })
        if (ok) clearEditedDraft(prepared.editKey)
        if (ok) ctxRef.current.toast(tx("In the outbox — not sent yet. Messages shows SENT with the time when it leaves your phone."))
        return ok
      } finally {
        inFlightRef.current.delete(key)
      }
    },
    [queueStatus, refreshState],
  )

  /**
   * Cerrar/Cancelar el popup: no se encola nada y el tracking creado
   * solo para la vista previa se apaga (si ese ON MY WAY ya se había
   * confirmado antes, el popup ni siquiera abre, así que apagar aquí
   * nunca mata un tracking ya enviado al cliente).
   */
  const cancelPrepared = useCallback((r: CRMReservation, kind: StatusKind) => {
    const scopeId = statusScopeId(r)
    cancelledRef.current.add(statusSentKey(scopeId, kind))
    if (kind !== "onmyway") return
    if (alreadySent(stateRef.current, scopeId, kind)) return
    try { localStorage.removeItem(`claris_track_${r.id}`) } catch {}
    void fetch("/api/crm/tracking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop", reservationId: r.id }) }).catch(() => {})
  }, [])

  const sentAtFor = useCallback(
    (scopeId: string, kind: StatusKind): string => stateRef.current.sentAt?.[statusSentKey(scopeId, kind)] || "",
    [],
  )
  const wasSent = useCallback(
    (scopeId: string, kind: StatusKind): boolean => alreadySent(stateRef.current, scopeId, kind),
    [],
  )
  /** RESET de Miguel: la reserva vuelve a como si no hubiera empezado. */
  const resetTrip = useCallback(
    (tripId: string) => {
      commit(resetTripStatus(stateRef.current, tripId))
      /* §172: RESET apaga el link de tracking de ese viaje. */
      try { localStorage.removeItem(`claris_track_${tripId}`) } catch {}
      void fetch("/api/crm/tracking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop", reservationId: tripId }) }).catch(() => {})
    },
    [commit],
  )

  return { state, prepareStatus, confirmStatus, cancelPrepared, sentAtFor, wasSent, resetTrip }
}

export type StatusSwitch = ReturnType<typeof useStatusSwitch>

/**
 * El popup de confirmación, UNO solo para Trip Detail, TODAY y CAR
 * MODE: texto exacto + teléfono; Confirm encola una vez y el popup
 * se queda abierto (con «Sending…») hasta que el outbox confirma;
 * si el outbox falla, queda abierto para reintentar. ✕/Cancel solo
 * cierran: nada se envía.
 */
export function StatusConfirmPopup({
  prepared,
  sending,
  onCancel,
  onConfirm,
  onKind,
}: {
  prepared: PreparedStatus
  sending: boolean
  onCancel: () => void
  onConfirm: (body: string) => void
  /* §213: WAITING / I'M OUTSIDE viven como opciones pequeñas dentro
     del popup de Arrived, una sola vez, sin cuadro grande. */
  onKind?: (kind: StatusKind) => void
}) {
  /* §288: EDIT visible en el mismo popup donde confirma. SAVE EDIT
   * persiste al cerrar/reabrir; CANCEL EDIT vuelve al texto
   * anterior; Cancel del popup no envía nada. */
  const [body, setBody] = useState(prepared.body)
  const [editing288, setEditing288] = useState(false)
  const snapshotRef = useRef("")
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const dirtyRef = useRef(false)
  useEffect(() => {
    if (editing288 || dirtyRef.current) return
    setBody(prepared.body)
  }, [prepared.body, editing288])
  const beginEdit288 = () => {
    snapshotRef.current = body
    setEditing288(true)
    window.setTimeout(() => textareaRef.current?.focus(), 30)
  }
  return (
    <div className="td-confirm" role="dialog" aria-modal="true" aria-label={tx("Send this message?")}>
      <div className="td-confirm-card msg">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div className="td-confirm-title">{tx("Send this message?")}</div>
          <button
            type="button"
            aria-label={tx("Close — do not send")}
            disabled={sending}
            onClick={onCancel}
            style={{ background: "none", border: "none", color: "inherit", fontSize: 20, lineHeight: 1, cursor: "pointer", padding: 6 }}
          >
            ✕
          </button>
        </div>
        {!editing288 ? (
          <button type="button" className="btn primary" style={{ width: "100%", minHeight: 58, fontSize: 19, fontWeight: 900, borderRadius: 16, marginTop: 12 }} onClick={beginEdit288}>
            ✎ {tx("EDIT")}
          </button>
        ) : (
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button type="button" className="btn primary" style={{ flex: "1.4 1 0", minHeight: 58, fontSize: 17, fontWeight: 900, borderRadius: 16 }}
              onClick={() => {
                const text = body.trim()
                if (!text) return
                saveEditedDraft(prepared.editKey, text)
                dirtyRef.current = true
                setBody(text)
                setEditing288(false)
              }}>
              {tx("SAVE EDIT")}
            </button>
            <button type="button" className="btn" style={{ flex: "1 1 0", minHeight: 58, fontSize: 17, fontWeight: 900, borderRadius: 16 }}
              onClick={() => { setBody(snapshotRef.current); setEditing288(false) }}>
              {tx("CANCEL EDIT")}
            </button>
          </div>
        )}
        <textarea
          ref={textareaRef}
          rows={5}
          value={body}
          readOnly={!editing288}
          onFocus={() => { if (!editing288) beginEdit288() }}
          onChange={(e) => { dirtyRef.current = true; setBody(e.target.value) }}
          style={{ width: "100%", boxSizing: "border-box", marginTop: 12, fontSize: 18, lineHeight: 1.5, borderRadius: 14, padding: "14px 16px" }}
        />
        <div style={{ fontSize: 13, fontWeight: 600, marginTop: 6, opacity: 0.75 }}>
          {tx("Tap EDIT to change the exact text. SAVE EDIT keeps it here until you send. Nothing sends without your confirmation.")}
        </div>
        <div className="td-msg-note">{tx("To")}: {prepared.phone}</div>
        {prepared.kind === "arrived" && onKind && (
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button type="button" className="stchip" style={{ cursor: "pointer", padding: "7px 12px" }} disabled={sending} onClick={() => onKind("waiting")}>{tx("Waiting instead")}</button>
            <button type="button" className="stchip" style={{ cursor: "pointer", padding: "7px 12px" }} disabled={sending} onClick={() => onKind("outside")}>{tx("I'm outside instead")}</button>
          </div>
        )}
        <div className="td-confirm-row">
          <button type="button" className="td-confirm-cancel" disabled={sending} onClick={onCancel}>
            {tx("Cancel")}
          </button>
          <button type="button" className="td-msg-send" disabled={sending || editing288 || !body.trim()} onClick={() => onConfirm(body.trim())}>
            {sending ? tx("Sending…") : tx("Confirm & send")}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Flujo toque → popup → confirmar/cancelar, compartido por el panel
 * de Trip Detail y los botones de etapa de TODAY/CAR MODE. Todo
 * toque responde: popup al instante o aviso claro; nunca silencio,
 * nunca envío automático, nunca repetido.
 */
export function useStatusConfirm(status: StatusSwitch) {
  const [prepared, setPrepared] = useState<{ reservation: CRMReservation; prepared: PreparedStatus } | null>(null)
  const [busy, setBusy] = useState<StatusKind | null>(null)
  const [sending, setSending] = useState(false)
  const preparedRef = useRef(prepared)
  preparedRef.current = prepared

  const tap = useCallback(
    async (reservation: CRMReservation, kind: StatusKind) => {
      if (busy || sending) return
      setBusy(kind)
      try {
        const p = await status.prepareStatus(reservation, kind, (body) => {
          if (loadEditedDraft(`status:${statusScopeId(reservation)}:${kind}`).trim()) return
          /* ETA/link llegaron con el popup abierto: se actualiza el
             texto en pantalla; si ya se cerró o confirmó, se descarta. */
          setPrepared((cur) =>
            cur && cur.reservation.id === reservation.id && cur.prepared.kind === kind
              ? { ...cur, prepared: { ...cur.prepared, body } }
              : cur,
          )
        })
        if (p) setPrepared({ reservation, prepared: p })
      } finally {
        setBusy(null)
      }
    },
    [busy, sending, status],
  )

  const cancel = useCallback(() => {
    const cur = preparedRef.current
    if (cur) status.cancelPrepared(cur.reservation, cur.prepared.kind)
    setPrepared(null)
  }, [status])

  const confirm = useCallback(async (body: string) => {
    const cur = preparedRef.current
    if (!cur || sending) return
    setSending(true)
    try {
      const ok = await status.confirmStatus(cur.reservation, { ...cur.prepared, body })
      /* Éxito: cierra. Fallo del outbox: queda abierto para reintentar
         (el aviso ya salió); nada quedó marcado como enviado. */
      if (ok) setPrepared(null)
    } finally {
      setSending(false)
    }
  }, [sending, status])

  const popup: ReactNode = prepared ? (
    <StatusConfirmPopup
      prepared={prepared.prepared}
      sending={sending}
      onCancel={cancel}
      onConfirm={(body) => void confirm(body)}
      onKind={(kind) => void tap(prepared.reservation, kind)}
    />
  ) : null

  return { tap, busy, sending, popup }
}

/**
 * §168 — Panel de mensaje de status en la reservación (diseño de
 * Miguel): botón claro por status; al tocarlo la app enseña el
 * mensaje exacto; Miguel confirma y se va. Sin confirmación no sale
 * nada. El status ya enviado muestra su hora y no se repite; tocarlo
 * explica por qué en vez de quedarse en silencio (Dixie 2026-12-11).
 */
export function StatusMessagePanel({
  ctx,
  reservation,
  status,
  request,
  onRequestHandled,
}: {
  ctx: CrmCtx
  reservation: CRMReservation
  status: StatusSwitch
  /* §171: el botón de etapa del Trip Detail (I'm On My Way /
     Arrived at Pickup) pide abrir ESTE popup con el mensaje exacto.
     Cerrar/Cancelar no envía. */
  request?: { kind: StatusKind; nonce: number } | null
  onRequestHandled?: () => void
}) {
  const confirmFlow = useStatusConfirm(status)
  // re-render cuando cambia el estado de enviados
  void status.state
  const scopeId = statusScopeId(reservation)
  const handledNonce = useRef(0)
  useEffect(() => {
    if (!request || request.nonce === handledNonce.current) return
    handledNonce.current = request.nonce
    onRequestHandled?.()
    void confirmFlow.tap(reservation, request.kind)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])
  /* §213 (Miguel 22:23 EST): fuera el cuadro grande SEND STATUS.
     Queda UN solo botón de status junto a Pickup (I'm On My Way ->
     Arrived); este componente solo monta el popup de confirmación
     que ese botón pide. WAITING/I'M OUTSIDE: opciones pequeñas
     dentro del popup de Arrived. Nada automático. */
  void ctx
  void scopeId
  return <>{confirmFlow.popup}</>
}
