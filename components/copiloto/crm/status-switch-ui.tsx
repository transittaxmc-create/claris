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
 */
import { useCallback, useEffect, useRef, useState } from "react"
import {
  alreadySent,
  loadStatusSwitch,
  markSent,
  resetTripStatus,
  saveStatusSwitch,
  statusMessageText,
  statusSentKey,
  trackDriverLink,
  type HeldStatusMessage,
  type StatusKind,
  type StatusLang,
  type StatusSwitchState,
} from "@/lib/crm/status-switch"
import { detectMessageLanguage } from "@/lib/crm/draft-reply"
import type { CrmCtx } from "./ctx"
import { todayKey } from "./helpers"
import { tx } from "./i18n"
import type { CRMReservation } from "./types"

export function useStatusSwitch(ctx: CrmCtx) {
  const [state, setState] = useState<StatusSwitchState>(() => {
    const loaded = loadStatusSwitch()
    // §168: retenidos del switch automático §143 nunca salen.
    return loaded.held.length ? { ...loaded, held: [], day: "", trips: {} } : loaded
  })
  const stateRef = useRef(state)
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  const commit = useCallback((next: StatusSwitchState) => {
    stateRef.current = next
    setState(next)
    saveStatusSwitch(next)
  }, [])

  /** ETA en minutos por la ruta TomTom existente; null si no se puede (sin llave/red/GPS). */
  const fetchEtaMinutes = useCallback(async (pickupAddress: string): Promise<number | null> => {
    const c = ctxRef.current
    if (c.gps.lat == null || c.gps.lng == null || !pickupAddress.trim()) return null
    try {
      /* §171: el popup de confirmación no puede quedarse esperando
         la red — si el ETA tarda >3.5 s, el mensaje sale con la hora
         de recogida y el popup aparece igual. */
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
      tripId: string
      kind: StatusKind
      clientId: string
      phone: string
      body: string
    }) => {
      const c = ctxRef.current
      const body = p.body
      /* §172 (Miguel 10:21 EST: ARRIVED / I'M OUTSIDE «no lo pude
         enviar»): antes se marcaba «enviado» al confirmar, sin prueba
         del outbox — si la cola fallaba, quedaba bloqueado sin
         reintento y el chip mentía. Ahora se espera la confirmación
         del servidor: queued = en outbox (chip honesto, no repetible);
         failed = NO se marca y Miguel puede reintentar. */
      const partial = {
        clientId: p.clientId,
        reservationId: p.tripId,
        channel: "SMS",
        lane: "sms_transport",
        fn: "transport",
        fromName: "Miguel",
        fromPhone: p.phone,
        body,
        draftReply: "",
      }
      const msg = c.queueOutgoingConfirmed
        ? await c.queueOutgoingConfirmed(partial)
        : c.queueOutgoing(partial)
      if (msg.sendState === "failed") {
        c.toast(tx("The message did not enter the outbox — nothing was sent. Tap again to retry."))
        return false
      }
      commit(markSent(stateRef.current, p.tripId, p.kind, new Date(), msg.id))
      return true
    },
    [commit, fetchEtaMinutes],
  )

  /**
   * §168: prepara el mensaje exacto para que Miguel lo VEA. No envía
   * nada. Devuelve null (con aviso) si ya se envió ese status en esta
   * reserva o si no hay teléfono.
   */
  const prepareStatus = useCallback(
    async (r: CRMReservation, kind: StatusKind): Promise<{ kind: StatusKind; body: string; phone: string } | null> => {
      const c = ctxRef.current
      if (alreadySent(stateRef.current, r.id, kind)) {
        const prevId = stateRef.current.msgIds?.[`${r.id}:${kind}`]
        const prev = prevId ? c.messages.find((m) => m.id === prevId) : undefined
        if (!prev || prev.sendState !== "failed") {
          c.toast(tx("That status message was already sent for this reservation — use RESET to send it again."))
          return null
        }
        /* §172: el intento anterior falló en el outbox — reintento
           permitido, nada salió al cliente. */
        commit({ ...stateRef.current, sent: stateRef.current.sent.filter((k) => k !== `${r.id}:${kind}`) })
      }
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
      const etaMinutes = kind === "onmyway" ? await fetchEtaMinutes(r.pickupAddress || "") : null
      /* §172 tracking tipo Uber: el ON MY WAY lleva el link del
         mapita en vivo (posición de Miguel + minutos). Se crea al
         preparar el popup para que Miguel vea el link exacto antes
         de confirmar; si no se puede crear, cae al link de Google.
         Nada se manda sin su confirmación. */
      let trackLink = trackDriverLink(c.gps, r.pickupAddress || "")
      if (kind === "onmyway") {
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
            trackLink = data.url
            try { localStorage.setItem(`claris_track_${r.id}`, data.token) } catch {}
          }
        } catch {}
      }
      const body = statusMessageText({
        kind,
        lang,
        name,
        etaMinutes,
        pickupTime: r.pickupTime || "",
        trackLink: kind === "onmyway" ? trackLink : "",
      })
      return { kind, body, phone }
    },
    [fetchEtaMinutes],
  )

  /** Miguel confirmó viendo el texto exacto: recién ahí se encola. */
  const confirmStatus = useCallback(
    async (r: CRMReservation, prepared: { kind: StatusKind; body: string; phone: string }) => {
      if (alreadySent(stateRef.current, r.id, prepared.kind)) return
      const ok = await queueStatus({ tripId: r.id, kind: prepared.kind, clientId: r.clientId, phone: prepared.phone, body: prepared.body })
      if (ok) ctxRef.current.toast(tx("In the outbox — not sent yet. Messages shows SENT with the time when it leaves your phone."))
    },
    [queueStatus],
  )

  const sentAtFor = useCallback(
    (tripId: string, kind: StatusKind): string => stateRef.current.sentAt?.[statusSentKey(tripId, kind)] || "",
    [],
  )
  const wasSent = useCallback(
    (tripId: string, kind: StatusKind): boolean => alreadySent(stateRef.current, tripId, kind),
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

  return { state, prepareStatus, confirmStatus, sentAtFor, wasSent, resetTrip }
}

const STATUS_BUTTONS: Array<{ kind: StatusKind; label: string }> = [
  { kind: "onmyway", label: "ON THE WAY" },
  { kind: "arrived", label: "ARRIVED" },
  { kind: "waiting", label: "WAITING" },
  { kind: "outside", label: "I'M OUTSIDE" },
]

/**
 * §168 — Panel de mensaje de status en la reservación (diseño de
 * Miguel): botón claro por status; al tocarlo la app enseña el
 * mensaje exacto; Miguel confirma y se va. Sin confirmación no sale
 * nada. El status ya enviado muestra su hora y no se repite.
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
  status: ReturnType<typeof useStatusSwitch>
  /* §171: el botón de etapa del Trip Detail (I'm On My Way /
     Arrived at Pickup) pide abrir ESTE popup con el mensaje exacto.
     Antes solo avanzaba la etapa y el popup nunca salía — el
     defecto que Miguel reportó en vivo. Cerrar/Cancelar no envía. */
  request?: { kind: StatusKind; nonce: number } | null
  onRequestHandled?: () => void
}) {
  const [prepared, setPrepared] = useState<{ kind: StatusKind; body: string; phone: string } | null>(null)
  const [busy, setBusy] = useState<StatusKind | null>(null)
  // re-render cuando cambia el estado de enviados
  void status.state
  const tap = async (kind: StatusKind) => {
    if (status.wasSent(reservation.id, kind) || busy) return
    setBusy(kind)
    try {
      const p = await status.prepareStatus(reservation, kind)
      if (p) setPrepared(p)
    } finally {
      setBusy(null)
    }
  }
  const handledNonce = useRef(0)
  useEffect(() => {
    if (!request || request.nonce === handledNonce.current) return
    handledNonce.current = request.nonce
    onRequestHandled?.()
    void tap(request.kind)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])
  return (
    <div className="tdcard">
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", opacity: 0.75, marginBottom: 6 }}>
        {tx("SEND STATUS MESSAGE TO CLIENT")}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {STATUS_BUTTONS.map(({ kind, label }) => {
          const sent = status.wasSent(reservation.id, kind)
          const msgId = status.state.msgIds?.[`${reservation.id}:${kind}`]
          const msg = msgId ? ctx.messages.find((m) => m.id === msgId) : undefined
          const failed = msg?.sendState === "failed"
          const dispatched = !!msg && (msg.status === "sent" || !!msg.sentAt)
          const at = dispatched ? msg!.sentAt : status.sentAtFor(reservation.id, kind)
          const time = at ? new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : ""
          const chip = failed
            ? tx("Failed — tap to retry")
            : dispatched
              ? `✓ ${tx("Sent from your phone")}${time ? " " + time : ""}`
              : sent
                ? `✓ ${tx("In outbox — not sent yet")}${time ? " " + time : ""}`
                : busy === kind ? tx("Preparing…") : tx("Tap to preview")
          return (
            <button
              key={kind}
              type="button"
              className="td-act"
              disabled={(sent && !failed) || busy !== null}
              style={{ opacity: sent && !failed ? 0.55 : 1, minHeight: 52 }}
              onClick={() => void tap(kind)}
            >
              <span>
                <span className="t1">{tx(label)}</span>
                <span className="t2" style={{ display: "block" }}>{chip}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div style={{ fontSize: 11.5, opacity: 0.7, marginTop: 8 }}>
        {tx("Nothing is sent automatically. You see the exact message first and confirm it.")}
      </div>
      {prepared && (
        <div className="td-confirm" role="dialog" aria-modal="true" aria-label={tx("Send this message?")}>
          <div className="td-confirm-card msg">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div className="td-confirm-title">{tx("Send this message?")}</div>
              <button
                type="button"
                aria-label={tx("Close — do not send")}
                onClick={() => setPrepared(null)}
                style={{ background: "none", border: "none", color: "inherit", fontSize: 20, lineHeight: 1, cursor: "pointer", padding: 6 }}
              >
                ✕
              </button>
            </div>
            <div className="td-msg-in" style={{ whiteSpace: "pre-wrap" }}>{prepared.body}</div>
            <div className="td-msg-note">{tx("To")}: {prepared.phone}</div>
            <div className="td-confirm-row">
              <button type="button" className="td-confirm-cancel" onClick={() => setPrepared(null)}>
                {tx("Cancel")}
              </button>
              <button
                type="button"
                className="td-msg-send"
                onClick={() => {
                  void status.confirmStatus(reservation, prepared)
                  setPrepared(null)
                }}
              >
                {tx("Confirm & send")}
              </button>
            </div>
          </div>
        </div>
      )}
      <span hidden>{ctx.lang}</span>
    </div>
  )
}
