"use client"

/**
 * §143 — Switch de mensajes automáticos de estatus (orden de Miguel
 * 2026-11-29): la pieza de pantalla compartida por Trip Detail, el
 * hero de TODAY y CAR MODE. La lógica pura vive en
 * lib/crm/status-switch.ts; aquí solo se conecta con el CRM real:
 * el envío sale por queueOutgoing (la ruta real del outbox aprobado,
 * con su estado honesto en Mensajes — nunca marcado enviado sin
 * prueba) y queda guardado en el hilo del cliente.
 *
 * Con el switch OFF, sendStatus no hace nada: los botones de estatus
 * siguen avanzando la etapa y ningún mensaje sale.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import {
  holdMessage,
  loadStatusSwitch,
  markSent,
  releaseHeld,
  saveStatusSwitch,
  setDaySwitch,
  setTripSwitch,
  statusGate,
  statusMessageText,
  statusSwitchOn,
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
  const [state, setState] = useState<StatusSwitchState>(() => loadStatusSwitch())
  const stateRef = useRef(state)
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  const commit = useCallback((next: StatusSwitchState) => {
    stateRef.current = next
    setState(next)
    saveStatusSwitch(next)
  }, [])

  const isOn = useCallback(
    (tripId: string) => statusSwitchOn(stateRef.current, tripId, todayKey()),
    [],
  )
  const dayOn = state.day === todayKey()

  const toggleTrip = useCallback(
    (tripId: string, on: boolean) => {
      commit(setTripSwitch(stateRef.current, tripId, on))
      ctxRef.current.toast(
        on
          ? tx("Automatic status messages ON for this trip — status buttons will text the client.")
          : tx("Automatic status messages OFF for this trip — nothing will be sent."),
      )
    },
    [commit],
  )

  const toggleDay = useCallback(
    (on: boolean) => {
      commit(setDaySwitch(stateRef.current, todayKey(), on))
      ctxRef.current.toast(
        on
          ? tx("Automatic status messages ON for all of today.")
          : tx("Automatic status messages OFF for today."),
      )
    },
    [commit],
  )

  /** ETA en minutos por la ruta TomTom existente; null si no se puede (sin llave/red/GPS). */
  const fetchEtaMinutes = useCallback(async (pickupAddress: string): Promise<number | null> => {
    const c = ctxRef.current
    if (c.gps.lat == null || c.gps.lng == null || !pickupAddress.trim()) return null
    try {
      const res = await fetch("/api/crm/tomtom/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waypoints: [{ lat: c.gps.lat, lng: c.gps.lng }, { address: pickupAddress }],
        }),
      })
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
      name: string
      lang: StatusLang
      pickupAddress: string
      pickupTime: string
    }) => {
      const c = ctxRef.current
      const etaMinutes = p.kind === "onmyway" ? await fetchEtaMinutes(p.pickupAddress) : null
      const body = statusMessageText({
        kind: p.kind,
        lang: p.lang,
        name: p.name,
        etaMinutes,
        pickupTime: p.pickupTime,
        trackLink: trackDriverLink(c.gps, p.pickupAddress),
      })
      c.queueOutgoing({
        clientId: p.clientId,
        reservationId: p.tripId,
        channel: "SMS",
        lane: "sms_transport",
        fn: "transport",
        fromName: "Miguel",
        fromPhone: p.phone,
        body,
        draftReply: "",
      })
      commit(markSent(stateRef.current, p.tripId, p.kind))
    },
    [commit, fetchEtaMinutes],
  )

  /**
   * Un botón de estatus presionado. Solo actúa con el switch ON para
   * ese viaje (o el día). ON THE WAY respeta la puerta de los 30
   * minutos: retenido hasta recogida − 30, y si Miguel apaga el
   * switch antes, nunca sale.
   */
  const sendStatus = useCallback(
    (r: CRMReservation, kind: StatusKind) => {
      const c = ctxRef.current
      if (!statusSwitchOn(stateRef.current, r.id, todayKey())) return
      const client = c.clients.find((x) => x.id === r.clientId)
      const phone = (client?.phone || r.passengerPhone || "").trim()
      if (!phone) {
        c.toast(tx("No phone number for this client — the status message was not sent."))
        return
      }
      const name = r.passengerName || client?.name || ""
      const latestInbound = c.messages
        .filter((m) => m.direction === "inbound" && (m.reservationId === r.id || (!!r.clientId && m.clientId === r.clientId)))
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0]
      const lang = detectMessageLanguage(latestInbound?.body || "")
      const gate = statusGate(stateRef.current, r.id, kind, r.serviceDate, r.pickupTime, new Date())
      if (gate.action === "duplicate") return
      if (gate.action === "hold") {
        const held: HeldStatusMessage = {
          tripId: r.id,
          kind,
          releaseAt: gate.releaseAt,
          clientId: r.clientId,
          phone,
          name,
          lang,
          pickupAddress: r.pickupAddress || "",
          pickupTime: r.pickupTime || "",
          serviceDate: r.serviceDate || "",
        }
        commit(holdMessage(stateRef.current, held))
        const at = new Date(gate.releaseAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
        c.toast(tx("Status message held — it will go out at") + " " + at + " " + tx("(30 minutes before pickup)."))
        return
      }
      void queueStatus({
        tripId: r.id,
        kind,
        clientId: r.clientId,
        phone,
        name,
        lang,
        pickupAddress: r.pickupAddress || "",
        pickupTime: r.pickupTime || "",
      })
      c.toast(tx("Status message queued for the client — see it in Messages."))
    },
    [commit, queueStatus],
  )

  /* La cola retenida se revisa cada 30 s mientras esta pantalla vive:
     al llegar recogida − 30 el mensaje sale solo (si el switch sigue
     ON); si Miguel lo apagó, se descarta y nunca sale. */
  useEffect(() => {
    const tick = () => {
      if (!stateRef.current.held.length) return
      const { state: next, due } = releaseHeld(stateRef.current, todayKey(), new Date())
      if (next.held.length !== stateRef.current.held.length) commit(next)
      for (const h of due) {
        void queueStatus({
          tripId: h.tripId,
          kind: h.kind,
          clientId: h.clientId,
          phone: h.phone,
          name: h.name,
          lang: h.lang,
          pickupAddress: h.pickupAddress,
          pickupTime: h.pickupTime,
        })
      }
    }
    tick()
    const id = window.setInterval(tick, 30_000)
    return () => window.clearInterval(id)
  }, [commit, queueStatus])

  return { state, isOn, dayOn, toggleTrip, toggleDay, sendStatus }
}

/** Fila del switch: para este viaje y para todo el día. */
export function StatusSwitchRow({
  on,
  dayOn,
  onToggleTrip,
  onToggleDay,
}: {
  on: boolean
  dayOn: boolean
  onToggleTrip: (on: boolean) => void
  onToggleDay: (on: boolean) => void
}) {
  const pill = (active: boolean): React.CSSProperties => ({
    flex: 1,
    padding: "10px 8px",
    borderRadius: 10,
    border: "1px solid var(--border, #2a3a52)",
    background: active ? "#F5C518" : "transparent",
    color: active ? "#0B1A30" : "inherit",
    fontWeight: 800,
    fontSize: 12,
    letterSpacing: ".04em",
    cursor: "pointer",
  })
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", opacity: 0.75, marginBottom: 6 }}>
        {tx("AUTOMATIC STATUS MESSAGES")}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" style={pill(on)} onClick={() => onToggleTrip(!on)} aria-pressed={on}>
          {tx("THIS TRIP")} · {on ? "ON" : "OFF"}
        </button>
        <button type="button" style={pill(dayOn)} onClick={() => onToggleDay(!dayOn)} aria-pressed={dayOn}>
          {tx("ALL DAY")} · {dayOn ? "ON" : "OFF"}
        </button>
      </div>
      <div style={{ fontSize: 11, opacity: 0.7, marginTop: 6 }}>
        {tx("ON: ON THE WAY / ARRIVED / WAITING / I'M OUTSIDE text the client automatically (no price, signed Miguel). ON THE WAY never goes out earlier than 30 minutes before pickup.")}
      </div>
    </div>
  )
}
