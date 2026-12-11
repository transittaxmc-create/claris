/**
 * Estado derivado de los mensajes del CRM — el diseño que Miguel
 * dictó en vivo el 2026-11-28 ~20:07–20:17 EST, tras probar el
 * arreglo de la cola (lib/crm/outbox.ts):
 *
 * A) BANNER PERSISTENTE DE INFORMACIÓN FALTANTE. Cuando un mensaje
 *    no puede salir porque falta información, el aviso temporal no
 *    basta: queda un banner ENCENDIDO que dice EXACTAMENTE qué
 *    falta — "Information needed — request from the customer: phone
 *    number" — visible en la bandeja sin abrir el mensaje y junto
 *    a la marca de Follow de la hoja. El banner se DERIVA del
 *    estado guardado de la fila (teléfono resoluble por la misma
 *    regla del outbox, ficha enlazada, campos del viaje leídos del
 *    cuerpo con la extracción compartida): cerrar la hoja no lo
 *    apaga, reabrir lo vuelve a pintar, y solo desaparece cuando
 *    ya no falta nada, cuando el mensaje quedó enviado, cuando
 *    Miguel lo ignora (sale de la bandeja) o cuando lo borra.
 *
 * B) IGNORAR. Ignorar = Miguel decidió NO responder: el mensaje
 *    sale de la bandeja (status "discarded", como ya hacía el botón
 *    Ignore) y queda en el historial del cliente con su etiqueta
 *    IGNORED. Aquí solo vive la parte derivable: un descartado no
 *    pinta banner ni cuenta como abierto en ningún sitio.
 *
 * C) ALARMA ANTI-DUPLICADO DE RESERVACIÓN. Una reservación ya
 *    creada desde un mensaje — o una con los mismos datos clave
 *    (cliente, fecha, hora, vuelo si lo hay, recogida y destino) —
 *    bloquea crear otra: la pantalla pinta "Reservation was
 *    created" y lleva a ver la existente.
 *
 * D) TELÉFONO DE ORIGEN Y CLIENTE CONOCIDO. Un mensaje real trae
 *    su número de origen (from_phone): si ese número — o el que el
 *    cuerpo trae — coincide con el teléfono de una ficha existente,
 *    el mensaje se enlaza a ese cliente y su archivo (nombre
 *    completo, dirección de casa) alimenta el borrador, el banner
 *    y el formulario. La dirección de casa en ficha CUBRE el dato
 *    "pickup address" a efectos del banner: ya está en el sistema.
 *    GUARDA DE IDENTIDAD (2026-11-30): si el nombre del remitente
 *    es claramente OTRA persona que el dueño de esa ficha, el
 *    match por teléfono NO procede — nadie hereda una ficha ajena
 *    por compartir número (namesClearlyDifferent).
 *
 * Todo son funciones puras sobre la forma guardada del mensaje —
 * probadas por scripts/_test-crm-message-info.mjs.
 */
import { detectDraftIntent, missingReservationFields } from "./draft-reply"
import { extractBill } from "./bill-detect"
import { dialablePhone, resolveSendPhone } from "./outbox"
import { parseMessageForReservation } from "./parse-message"

export type InfoMessageLike = {
  id: string
  clientId?: string
  reservationId?: string
  direction?: string
  status?: string
  fromName?: string
  fromPhone?: string
  body?: string
  sendState?: string
  sendError?: string
}

export type InfoClientLike = {
  id: string
  name?: string
  phone?: string
  address?: string
}

/** Clave de comparación de teléfono (la misma regla de
 *  components/copiloto/crm/helpers.ts phoneKey, duplicada aquí
 *  porque lib no importa de components): 11 dígitos con 1 inicial
 *  de EE. UU. se comparan sin el 1. */
export function phoneKeyOf(s: unknown): string {
  const d = String(s ?? "").replace(/\D/g, "")
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d
}

/** Tokens de un nombre para comparar PERSONAS: minúsculas, sin
 *  acentos ni puntuación, sin títulos de cortesía (Mr/Mrs/…).
 *  APÓSTROFO (ronda Dixie, 2026-11-30): el apóstrofo INTERNO se
 *  ELIMINA antes de tokenizar — "O'Connor" y "Oconnor" son el
 *  MISMO apellido escrito de dos maneras, y una ficha guardada sin
 *  apóstrofo ("Daniel Oconnor") tiene que emparejar con el nombre
 *  del mensaje ("Daniel O'Connor") y al revés. Antes el token
 *  conservaba el apóstrofo (o'connor ≠ oconnor) y el match fallaba
 *  en silencio: falso negativo. Decisión documentada: quitar el
 *  apóstrofo solo puede fusionar grafías del MISMO nombre — dos
 *  personas distintas tendrían que llamarse igual salvo por el
 *  apóstrofo, es decir, el mismo nombre; y las guardas que usan
 *  estos tokens (namesClearlyDifferent, clientByExactName) siguen
 *  exigiendo coincidencia de nombre completo, así que nadie hereda
 *  la ficha de otra persona por esta normalización. El apóstrofo
 *  tipográfico (’) se trata igual que el recto ('). */
export function nameTokensOf(s: unknown): string[] {
  const HON = new Set(["mr", "mrs", "ms", "miss", "dr", "sr", "sra"])
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-zñ\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ""))
    .filter((t) => t.length > 0 && !HON.has(t))
}

/** ¿Dos nombres son CLARAMENTE dos personas distintas? Guarda de
 *  identidad de Miguel (2026-11-30, en vivo): un match por teléfono
 *  JAMÁS impone la ficha de otra persona. Caso real: la ficha de
 *  Mr. Shah lleva el número de prueba 934-200-8109 y TODOS los
 *  mensajes de prueba asientan con ese número — el mensaje de
 *  Margaret Sullivan (persona nueva) se pegaba a la ficha de Shah
 *  y su reserva iba a nacer archivada bajo Shah. Regla: si el
 *  nombre del remitente no comparte NINGÚN token con el nombre de
 *  la ficha y entre ambos nombres hay señal suficiente (≥3 tokens
 *  en total: nombre completo contra nombre completo, o un apellido
 *  suelto contra un nombre completo), son personas distintas y el
 *  match por teléfono no procede. Con menos señal (un nombre corto
 *  contra otro nombre corto) no se decide nada: manda la regla de
 *  siempre. */
export function namesClearlyDifferent(a: unknown, b: unknown): boolean {
  const ta = nameTokensOf(a)
  const tb = nameTokensOf(b)
  if (ta.length === 0 || tb.length === 0) return false
  if (ta.length + tb.length < 3) return false
  const setB = new Set(tb)
  return !ta.some((t) => setB.has(t))
}

/** La ficha cuyo nombre completo es EXACTAMENTE este nombre (mismos
 *  tokens, mismo orden tras normalizar) — y solo si hay UNA SOLA:
 *  con dos fichas del mismo nombre no se decide nada. Exige nombre
 *  completo (≥2 tokens): un nombre suelto no identifica a nadie.
 *  Es la red de seguridad del caso Tomás Herrera (2026-11-30): su
 *  ficha y su mensaje quedaron AMBOS sin teléfono (el enlace por
 *  clientId se perdió en una sincronización); sin esta vía, la hoja
 *  no encontraba la ficha que sí existía y un segundo toque a
 *  "Create client file" creaba una ficha DUPLICADA. La usan la hoja
 *  (clientForMessage) y el handler de crear (findOrCreateClient):
 *  UNA sola resolución compartida, como manda la orden de Miguel. */
export function clientByExactName(
  name: unknown,
  clients: InfoClientLike[],
): InfoClientLike | undefined {
  const tokens = nameTokensOf(name)
  if (tokens.length < 2) return undefined
  const target = tokens.join(" ")
  const hits = clients.filter((c) => nameTokensOf(c.name).join(" ") === target)
  return hits.length === 1 ? hits[0] : undefined
}

/** La ficha de un mensaje: la enlazada por clientId o, si aún no
 *  está enlazada, la cuyo teléfono coincide con el número de
 *  origen o con el teléfono que el propio cuerpo trae (D) — con la
 *  guarda de identidad (2026-11-30): si el nombre del remitente
 *  (fromName o el leído del cuerpo) es CLARAMENTE otra persona que
 *  el dueño de la ficha con ese teléfono, el match por teléfono NO
 *  procede y el mensaje se trata como de una persona nueva. El
 *  enlace explícito por clientId manda siempre: lo escribió una
 *  acción concreta, no una coincidencia de número. */
export function clientForMessage(
  m: InfoMessageLike,
  clients: InfoClientLike[],
): InfoClientLike | undefined {
  if (m.clientId) {
    const byId = clients.find((c) => c.id === m.clientId)
    if (byId) return byId
  }
  const parsed = parseMessageForReservation(m.body || "")
  // §161: en un saliente el cliente es el destinatario (toPhone /
  // chatName); fromPhone/fromName son Miguel y nunca resuelven ficha.
  const outbound = (m as { direction?: string }).direction === "outbound"
  const senderName = outbound
    ? String((m as { chatName?: string }).chatName || "").trim()
    : (m.fromName || "").trim() || parsed.senderName || ""
  const keys = outbound
    ? [phoneKeyOf((m as { toPhone?: string }).toPhone), ""]
    : [phoneKeyOf(m.fromPhone), phoneKeyOf(parsed.senderPhone)]
  for (const k of keys) {
    if (!k) continue
    const hit = clients.find((c) => phoneKeyOf(c.phone) === k && !namesClearlyDifferent(senderName, c.name))
    if (hit) return hit
  }
  // Sin NINGÚN teléfono resoluble (ni en la fila ni en el cuerpo):
  // última vía, el nombre completo exacto — la ficha de Tomás
  // Herrera existe sin teléfono y su mensaje también; sin esto la
  // hoja abría en "No client file yet" con la ficha ya creada.
  if (!keys[0] && !keys[1]) return clientByExactName(senderName, clients)
  return undefined
}

/** Nombre completo conocido del remitente: ficha → fromName →
 *  nombre leído del cuerpo. "" si no se conoce ninguno. */
export function senderFullName(m: InfoMessageLike, clients: InfoClientLike[]): string {
  const client = clientForMessage(m, clients)
  return (
    (client?.name || "").trim() ||
    (m.fromName || "").trim() ||
    parseMessageForReservation(m.body || "").senderName ||
    ""
  )
}


/** §156 — ¿Es DE VERDAD una solicitud de reserva NUEVA? El banner
 *  de datos faltantes solo existe para eso. Antes infoBanner
 *  trataba TODO entrante como reserva nueva incompleta: el bill de
 *  Verizon, la confirmación de Mr. Shah, el «Okay» del propio
 *  número de Miguel y la prueba interna pintaban el banner
 *  amarillo pidiendo datos de reserva (foto 2026-12-10 14:12).
 *  Nunca es reserva nueva: bill/recordatorio de pago (ruta §141),
 *  confirmar/cancelar/cambiar/precio/dónde/etc. de un viaje
 *  existente (la intención de §152), el propio número de Miguel,
 *  remitente de sistema/código corto, prueba interna, ni un
 *  mensaje sin NINGUNA señal de pedir viaje («Okay»). Reserva
 *  nueva exige señal positiva: pedir ride/trip/pickup/reserva o
 *  traer datos del viaje (dirección, fecha, hora, vuelo). */
const OWN_NUMBERS = new Set(["9342008109", "9342081400"])
export function isNewBookingRequest(m: InfoMessageLike): boolean {
  if ((m.direction || "inbound") === "outbound") return false
  if (m.reservationId) return false
  const body = String(m.body || "")
  const phone = phoneKeyOf(m.fromPhone)
  if (OWN_NUMBERS.has(phone)) return false
  // Remitente de sistema / código corto: «15», códigos de 4-6 dígitos.
  const rawFrom = String(m.fromPhone || m.fromName || "").trim()
  if (rawFrom && !/[a-z]/i.test(rawFrom) && rawFrom.replace(/\D/g, "").length < 7) return false
  if (/\b(prueba interna|internal test|test message|mensaje de prueba)\b/i.test(body)) return false
  if (extractBill(body, { fromName: m.fromName, fromPhone: m.fromPhone }).isBill) return false
  const parsed = parseMessageForReservation(body)
  if (detectDraftIntent(body, parsed) !== "booking") return false
  const asksRide = /\b(ride|trip|pick ?up|drop ?off|airport|flight|car service|book|booking|reserve|reservation|need a car|recogida|viaje|aeropuerto|vuelo|reserva|reservar|necesito un carro|quiero un viaje)\b/i.test(body)
  const hasTripData = !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate || parsed.pickupTime || parsed.flightNumber || parsed.airport)
  return asksRide || hasTripData
}

export type MissingInfoItem = { key: string; label: string }

/**
 * Lo que falta pedirle al cliente, en el orden en que Miguel lo
 * dicta: primero lo que bloquea el envío (el teléfono), luego el
 * nombre completo, luego los datos del viaje que el cuerpo no
 * trae. Un mensaje ya enlazado a una reservación no debe datos
 * del viaje; la dirección de casa de la ficha cubre la recogida.
 */
export function missingInfo(m: InfoMessageLike, clients: InfoClientLike[]): MissingInfoItem[] {
  if ((m.direction || "inbound") === "outbound") return []
  const out: MissingInfoItem[] = []
  if (!resolveSendPhone(m, clients)) out.push({ key: "phone", label: "phone number" })
  const full = senderFullName(m, clients)
  const words = full ? full.split(/\s+/).filter(Boolean).length : 0
  if (words === 0) out.push({ key: "fullName", label: "full name" })
  else if (words === 1) out.push({ key: "fullName", label: "last name" })
  if (!m.reservationId) {
    const client = clientForMessage(m, clients)
    const parsed = parseMessageForReservation(m.body || "")
    for (const f of missingReservationFields(parsed)) {
      if (f === "pickup" && (client?.address || "").trim()) continue
      if (f === "pickup") out.push({ key: "pickup", label: "pickup address" })
      else if (f === "dropoff") out.push({ key: "dropoff", label: "drop-off address" })
      else if (f === "date") out.push({ key: "date", label: "trip date" })
      else if (f === "time") out.push({ key: "time", label: "pickup time" })
      else if (f === "passengers") out.push({ key: "passengers", label: "number of passengers" })
    }
  }
  return out
}

export type InfoBanner = { items: MissingInfoItem[]; text: string }

/**
 * El banner persistente (A): encendido mientras el mensaje sigue
 * abierto (no enviado, no ignorado/descartado) y falta
 * información. Se deriva del estado guardado en cada render —
 * ningún estado en memoria lo sostiene ni lo apaga.
 */
export function infoBanner(m: InfoMessageLike, clients: InfoClientLike[]): InfoBanner | null {
  if ((m.direction || "inbound") === "outbound") return null
  // Apagado al ENVIAR: el status "sent" o el send_state "sent" que
  // la confirmación de despacho escribe en la fila (la orden de
  // Miguel: el banner se apaga cuando el mensaje fue enviado y el
  // send_state lo confirma). Apagado también al IGNORAR
  // ("discarded"): el mensaje sale de la bandeja y no avisa más.
  if (m.status === "sent" || m.status === "discarded" || m.sendState === "sent") return null
  // §156: solo reserva nueva real incompleta pinta el banner.
  if (!isNewBookingRequest(m)) return null
  const items = missingInfo(m, clients)
  if (items.length === 0) return null
  return {
    items,
    text: "Information needed — request from the customer: " + items.map((i) => i.label).join(", "),
  }
}

/* ── C) Duplicado de reservación ─────────────────────────────── */

export type ReservationKeyLike = {
  id?: string
  clientId?: string
  passengerName?: string
  passengerPhone?: string
  serviceDate?: string
  pickupTime?: string
  flightNumber?: string
  pickupAddress?: string
  dropoffAddress?: string
  status?: string
}

const normText = (s: unknown): string =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[.,#]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

const normFlight = (s: unknown): string => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "")

/** Hora a "HH:MM" 24 h para comparar igual "2:30 PM" y "14:30". */
export function normTimeOf(s: unknown): string {
  const m = String(s ?? "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
  if (!m) return ""
  let h = parseInt(m[1], 10)
  const ap = (m[3] || "").toUpperCase()
  if (ap === "PM" && h < 12) h += 12
  if (ap === "AM" && h === 12) h = 0
  return String(h).padStart(2, "0") + ":" + m[2]
}

/** ¿Dos reservaciones son EL MISMO viaje? Datos clave de Miguel:
 *  mismo cliente (por ficha, por teléfono o por nombre), misma
 *  fecha y hora, mismo vuelo si lo hay, mismas direcciones. Sin
 *  fecha/hora/direcciones completas no hay duplicado probado. */
export function sameTrip(a: ReservationKeyLike, b: ReservationKeyLike): boolean {
  if (!a.serviceDate || a.serviceDate !== b.serviceDate) return false
  const ta = normTimeOf(a.pickupTime)
  if (!ta || ta !== normTimeOf(b.pickupTime)) return false
  const pa = normText(a.pickupAddress)
  if (!pa || pa !== normText(b.pickupAddress)) return false
  const da = normText(a.dropoffAddress)
  if (!da || da !== normText(b.dropoffAddress)) return false
  if (normFlight(a.flightNumber) !== normFlight(b.flightNumber)) return false
  const sameClient = !!a.clientId && !!b.clientId && a.clientId === b.clientId
  const ka = phoneKeyOf(a.passengerPhone)
  const samePhone = !!ka && ka === phoneKeyOf(b.passengerPhone)
  const na = normText(a.passengerName)
  const sameName = !!na && na === normText(b.passengerName)
  return sameClient || samePhone || sameName
}

/** La reservación existente que un candidato duplicaría (las
 *  canceladas no bloquean: un viaje cancelado se puede re-crear). */
export function findDuplicateReservation<T extends ReservationKeyLike>(
  list: readonly T[],
  candidate: ReservationKeyLike,
  excludeId?: string,
): T | undefined {
  return list.find(
    (r) => r.id !== excludeId && r.status !== "Cancelled" && sameTrip(r, candidate),
  )
}

/** El teléfono de origen utilizable de un mensaje (D): el de la
 *  fila o el que el cuerpo trae, ya normalizado para marcar. */
export function originPhone(m: InfoMessageLike): string {
  return dialablePhone(m.fromPhone || "") || dialablePhone(parseMessageForReservation(m.body || "").senderPhone || "")
}
