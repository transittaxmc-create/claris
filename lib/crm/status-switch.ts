/**
 * §143 — SWITCH DE MENSAJES AUTOMÁTICOS DE ESTATUS (orden de Miguel,
 * 2026-11-29 ~21:37 EST, confirmada con «Exacto»; paquete 2026-12-10).
 *
 * Miguel activa el switch para UN viaje específico o para TODO el día.
 * Con el switch ON, presionar los botones de estatus del viaje
 * (ON THE WAY, ARRIVED, WAITING/standby, I'M OUTSIDE) le manda al
 * cliente su mensaje de estatus automáticamente: en el idioma del
 * cliente, firmado solo «Miguel», SIN precio, guardado en su hilo del
 * CRM por la ruta real de envío (outbox aprobado — queueOutgoing).
 * El switch ON ES su autorización para esos mensajes mientras esté
 * encendido; con OFF los botones no envían nada y ningún otro mensaje
 * sale sin su aprobación, como siempre.
 *
 * LÍMITE DE MEDIA HORA (su regla exacta): el mensaje ON THE WAY (y el
 * track) NO puede llegarle al cliente más temprano que 30 minutos
 * antes de la recogida — si Miguel está a una hora, el mensaje espera
 * retenido y sale a la media hora. Si el plan cambia hablando con el
 * cliente, Miguel apaga el switch y lo maneja manual: un mensaje
 * retenido cuyo switch ya no está ON al llegar su hora NO sale.
 *
 * El mensaje puede llevar ETA y el enlace «TRACK YOUR DRIVER», que
 * abre Google Maps con la ruta en vivo desde la posición de Miguel
 * hasta la recogida (todo el mundo tiene Google en el teléfono).
 *
 * Este módulo es puro (sin React) para que el harness lo ejercite:
 * estado del switch, la puerta de los 30 minutos, el texto exacto del
 * mensaje y la cola de retenidos. La persistencia vive en
 * localStorage del aparato (como la etapa misma, EXTRA de
 * dispositivo): claris_status_switch_v1.
 */

import { formalGreeting } from "./formal-address.ts"

export type StatusKind = "onmyway" | "arrived" | "waiting" | "outside"
export type StatusLang = "en" | "es"

export interface StatusSwitchState {
  /** Día (YYYY-MM-DD local) con el switch de TODO el día encendido; "" = apagado. */
  day: string
  /** Switch por viaje: true = encendido para ese viaje, false = apagado expreso. */
  trips: Record<string, boolean>
  /** Mensajes retenidos por la puerta de los 30 minutos. */
  held: HeldStatusMessage[]
  /** Claves ya enviadas/encoladas (viaje:estatus) — nunca dos veces. */
  sent: string[]
  /** §168: hora ISO de cada envío confirmado (viaje:estatus → ISO). */
  sentAt?: Record<string, string>
  /** §171: id del mensaje del outbox por viaje:estatus — el chip
   *  honesto (IN OUTBOX / SENT con hora) se lee de ESE mensaje. */
  msgIds?: Record<string, string>
}

export interface HeldStatusMessage {
  tripId: string
  kind: StatusKind
  /** Instante en que puede salir (recogida − 30 min), ISO. */
  releaseAt: string
  clientId: string
  phone: string
  name: string
  lang: StatusLang
  pickupAddress: string
  pickupTime: string
  serviceDate: string
}

export const STATUS_SWITCH_KEY = "claris_status_switch_v1"
export const STATUS_EARLY_LIMIT_MIN = 30

export const emptyStatusSwitch = (): StatusSwitchState => ({ day: "", trips: {}, held: [], sent: [], sentAt: {}, msgIds: {} })

export function parseStatusSwitch(raw: string | null | undefined): StatusSwitchState {
  try {
    const p = JSON.parse(raw || "null") as Partial<StatusSwitchState> | null
    if (!p || typeof p !== "object") return emptyStatusSwitch()
    return {
      day: typeof p.day === "string" ? p.day : "",
      trips: p.trips && typeof p.trips === "object" ? (p.trips as Record<string, boolean>) : {},
      held: Array.isArray(p.held) ? (p.held as HeldStatusMessage[]) : [],
      sent: Array.isArray(p.sent) ? (p.sent as string[]) : [],
      sentAt: p.sentAt && typeof p.sentAt === "object" ? (p.sentAt as Record<string, string>) : {},
      msgIds: p.msgIds && typeof p.msgIds === "object" ? (p.msgIds as Record<string, string>) : {},
    }
  } catch {
    return emptyStatusSwitch()
  }
}

export function loadStatusSwitch(): StatusSwitchState {
  try {
    if (typeof localStorage === "undefined") return emptyStatusSwitch()
    return parseStatusSwitch(localStorage.getItem(STATUS_SWITCH_KEY))
  } catch {
    return emptyStatusSwitch()
  }
}

export function saveStatusSwitch(state: StatusSwitchState): void {
  try {
    if (typeof localStorage === "undefined") return
    localStorage.setItem(STATUS_SWITCH_KEY, JSON.stringify(state))
  } catch { /* storage lleno/bloqueado: el switch sigue en memoria de la pantalla */ }
}

/**
 * ¿El switch está ON para este viaje hoy? El ajuste expreso del viaje
 * manda sobre el del día: viaje apagado expreso no envía aunque el día
 * esté encendido, y viaje encendido envía aunque el día esté apagado.
 * El switch del día solo vale para ESE día (ayer encendido no enciende hoy).
 */
export function statusSwitchOn(state: StatusSwitchState, tripId: string, todayKey: string): boolean {
  if (Object.prototype.hasOwnProperty.call(state.trips, tripId)) return !!state.trips[tripId]
  return !!todayKey && state.day === todayKey
}

export function setTripSwitch(state: StatusSwitchState, tripId: string, on: boolean): StatusSwitchState {
  return { ...state, trips: { ...state.trips, [tripId]: on } }
}

export function setDaySwitch(state: StatusSwitchState, todayKey: string, on: boolean): StatusSwitchState {
  return { ...state, day: on ? todayKey : "" }
}

export const statusSentKey = (tripId: string, kind: StatusKind): string => `${tripId}:${kind}`

/**
 * Dixie 2026-12-11 (fallo Shah 14:14/14:23 EST): la identidad de un
 * status es reserva + TRAMO + tipo. Un round trip es UNA reserva con
 * el mismo id en ida y regreso: con la clave vieja (solo id), el
 * ON MY WAY / ARRIVED confirmados en la ida bloqueaban en silencio
 * los del regreso — Miguel tocaba Arrived y no salía popup ni
 * mensaje. La ida conserva la clave histórica (id a secas, compatible
 * con lo ya guardado en su teléfono); el regreso usa id#return.
 */
export function statusScopeId(r: { id: string; leg?: string | null }): string {
  return r.leg === "return" ? `${r.id}#return` : r.id
}

export function alreadySent(state: StatusSwitchState, tripId: string, kind: StatusKind): boolean {
  return state.sent.includes(statusSentKey(tripId, kind))
}

export function markSent(state: StatusSwitchState, tripId: string, kind: StatusKind, at = new Date(), msgId = ""): StatusSwitchState {
  const key = statusSentKey(tripId, kind)
  const msgIds = msgId ? { ...(state.msgIds || {}), [key]: msgId } : state.msgIds
  if (state.sent.includes(key)) return msgId && state.msgIds?.[key] !== msgId ? { ...state, msgIds } : state
  return { ...state, sent: [...state.sent, key].slice(-200), sentAt: { ...(state.sentAt || {}), [key]: at.toISOString() }, msgIds }
}

/** §168 (Miguel 2026-12-11: «nada automático. A ningún cliente.»):
 *  RESET de una reserva — limpia los mensajes de status ya enviados
 *  y cualquier retenido de ESE viaje, para poder mandar de nuevo
 *  deliberadamente. Sin reset, ningún status se repite. */
export function resetTripStatus(state: StatusSwitchState, tripId: string): StatusSwitchState {
  /* RESET limpia AMBOS tramos: ida (id:kind) y regreso (id#return:kind). */
  const mine = (k: string) => k.startsWith(`${tripId}:`) || k.startsWith(`${tripId}#`)
  const sentAt: Record<string, string> = {}
  for (const [k, v] of Object.entries(state.sentAt || {})) if (!mine(k)) sentAt[k] = v
  const msgIds: Record<string, string> = {}
  for (const [k, v] of Object.entries(state.msgIds || {})) if (!mine(k)) msgIds[k] = v
  return {
    ...state,
    sent: state.sent.filter((k) => !mine(k)),
    sentAt,
    msgIds,
    held: state.held.filter((h) => h.tripId !== tripId && !h.tripId.startsWith(`${tripId}#`)),
  }
}

/** Instante de recogida (local) desde serviceDate + pickupTime; null si no se puede leer. */
export function pickupInstant(serviceDate: string, pickupTime: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(serviceDate || "").trim())
  if (!d) return null
  const t = String(pickupTime || "").trim()
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(t)
  if (!m) return null
  let hh = Number(m[1])
  const mm = Number(m[2])
  const ap = (m[3] || "").toUpperCase()
  if (ap === "PM" && hh < 12) hh += 12
  if (ap === "AM" && hh === 12) hh = 0
  if (hh > 23 || mm > 59) return null
  return new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), hh, mm, 0, 0)
}

export type StatusGate =
  | { action: "send" }
  | { action: "hold"; releaseAt: string }
  | { action: "duplicate" }

/**
 * La puerta de los 30 minutos: SOLO el ON THE WAY (y su track) espera;
 * ARRIVED / WAITING / OUTSIDE son hechos del momento y salen al
 * presionar. Sin hora de recogida legible no se retiene nada (no se
 * inventa una espera). Un estatus ya enviado para ese viaje no se
 * repite nunca.
 */
export function statusGate(
  state: StatusSwitchState,
  tripId: string,
  kind: StatusKind,
  serviceDate: string,
  pickupTime: string,
  now: Date,
): StatusGate {
  if (alreadySent(state, tripId, kind)) return { action: "duplicate" }
  if (state.held.some((h) => h.tripId === tripId && h.kind === kind)) return { action: "duplicate" }
  if (kind !== "onmyway") return { action: "send" }
  const pickup = pickupInstant(serviceDate, pickupTime)
  if (!pickup) return { action: "send" }
  const release = new Date(pickup.getTime() - STATUS_EARLY_LIMIT_MIN * 60_000)
  if (now.getTime() < release.getTime()) return { action: "hold", releaseAt: release.toISOString() }
  return { action: "send" }
}

/** Enlace TRACK YOUR DRIVER: Google Maps, ruta en vivo Miguel → recogida. */
export function trackDriverLink(
  gps: { lat: number | null; lng: number | null } | null | undefined,
  pickupAddress: string,
): string {
  const dest = String(pickupAddress || "").trim()
  if (!gps || gps.lat == null || gps.lng == null || !dest) return ""
  const origin = `${gps.lat},${gps.lng}`
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=driving`
}

const STATUS_TEXT: Record<StatusKind, Record<StatusLang, string>> = {
  onmyway: {
    en: "{greeting}. I am on my way to pick you up. Please let me know if you need anything. Thank you.",
    es: "{greeting}. Ya voy para allá a recogerle. Por favor avíseme si necesita algo. Gracias.",
  },
  arrived: {
    en: "{greeting}. I have arrived at the pickup. Please come out when you are ready. Thank you.",
    es: "{greeting}. Ya llegué a la recogida. Por favor salga cuando esté listo. Gracias.",
  },
  waiting: {
    en: "{greeting}. I am here waiting for you at the pickup. Please take your time. Thank you.",
    es: "{greeting}. Estoy aquí esperándole en la recogida. Por favor tómese su tiempo. Gracias.",
  },
  outside: {
    en: "{greeting}. I am outside. Please come out when you are ready. Thank you.",
    es: "{greeting}. Estoy afuera. Por favor salga cuando esté listo. Gracias.",
  },
}

/**
 * El texto exacto que recibe el cliente: su idioma, firmado solo
 * «Miguel», SIN precio (nunca entra fare/tarifa aquí), con ETA si se
 * conoce y el enlace TRACK YOUR DRIVER si hay GPS y recogida.
 */
export function statusMessageText(p: {
  kind: StatusKind
  lang: StatusLang
  name: string
  etaMinutes?: number | null
  pickupTime?: string
  trackLink?: string
  now?: Date
}): string {
  /* §288: formal — «Good morning, Mr. Shah» si el título está
   * guardado; sin título, nombre completo; nunca «Hi Shah». */
  const greeting = formalGreeting(p.lang, p.name, p.now || new Date())
  const lines: string[] = [STATUS_TEXT[p.kind][p.lang].replace("{greeting}", greeting)]
  if (p.kind === "onmyway") {
    if (p.etaMinutes != null && Number.isFinite(p.etaMinutes) && p.etaMinutes > 0) {
      lines.push(p.lang === "es" ? `ETA: unos ${Math.round(p.etaMinutes)} minutos.` : `ETA: about ${Math.round(p.etaMinutes)} minutes.`)
    } else if (String(p.pickupTime || "").trim()) {
      lines.push(p.lang === "es" ? `Recogida: ${String(p.pickupTime).trim()}.` : `Pickup time: ${String(p.pickupTime).trim()}.`)
    }
    if (String(p.trackLink || "").trim()) {
      lines.push(`TRACK YOUR DRIVER: ${String(p.trackLink).trim()}`)
    }
  }
  lines.push("— Miguel")
  return lines.join("\n")
}

/**
 * Retenidos que ya pueden salir a esta hora. Un retenido cuyo switch
 * ya no está ON (Miguel lo apagó porque el plan cambió) se descarta
 * en silencio de envío — queda fuera de la cola y nunca sale.
 */
export function releaseHeld(
  state: StatusSwitchState,
  todayKey: string,
  now: Date,
): { state: StatusSwitchState; due: HeldStatusMessage[]; dropped: HeldStatusMessage[] } {
  const due: HeldStatusMessage[] = []
  const dropped: HeldStatusMessage[] = []
  const keep: HeldStatusMessage[] = []
  for (const h of state.held) {
    if (new Date(h.releaseAt).getTime() > now.getTime()) { keep.push(h); continue }
    if (!statusSwitchOn(state, h.tripId, todayKey) || alreadySent(state, h.tripId, h.kind)) {
      dropped.push(h)
      continue
    }
    due.push(h)
  }
  return { state: { ...state, held: keep }, due, dropped }
}

export function holdMessage(state: StatusSwitchState, held: HeldStatusMessage): StatusSwitchState {
  if (state.held.some((h) => h.tripId === held.tripId && h.kind === held.kind)) return state
  return { ...state, held: [...state.held, held] }
}
