/**
 * §95 — LA RESERVACIÓN DEL PANEL SE CREA, NO SE PROPONE (orden de
 * Miguel, 2026-12-05 ~07:34–07:38 EST, con foto): le dio al agente
 * del panel (More → Copiloto AI) la información completa de un viaje
 * y una sola orden — «haz una reservación» — y el agente devolvió una
 * PROPUESTA pidiendo permiso, con la tarifa «pendiente de definir»
 * aunque la ficha del cliente trae tarifa acordada. Eso queda
 * abolido: información completa + orden directa = la reservación se
 * crea en el CRM en ese mismo turno y se reporta hecha, con su
 * referencia. Sin ronda de confirmación, sin propuesta.
 *
 * Este módulo es la pieza ÚNICA de esa doctrina en código:
 *  - `buildCrmPanelContextText` arma el bloque que la ruta
 *    /api/ai-chat pega al prompt del asistente: el directorio de
 *    clientes (con SU tarifa acordada, su cuenta y su dirección) y
 *    las reservaciones existentes — el agente lee la ficha ANTES de
 *    actuar y contrasta el duplicado contra lo que ya existe.
 *  - `PANEL_RESERVATION_MODE_INSTRUCTION` es el contrato JSON del
 *    modo reservación: el modelo devuelve la reservación como ACCIÓN
 *    estructurada, no como texto de propuesta.
 *  - `resolvePanelReservation` es el ejecutor del lado de la app:
 *    identifica al cliente en su ficha, impone la tarifa acordada de
 *    la ficha sobre cualquier cifra que traiga el borrador, bloquea
 *    el duplicado con la MISMA regla del CRM
 *    (findDuplicateReservation) y construye la reservación completa
 *    con su referencia Ref-XXXX (la convención de genRef del CRM).
 *
 * La tarifa acordada se resuelve aquí con el mismo criterio de
 * segmentos que lib/crm/fare.ts (specialFareMatch): la ficha guarda
 * «Manhattan $90 / JFK $55» y el segmento que nombra la zona de la
 * ruta manda. fare.ts queda como la implementación del formulario de
 * reservaciones; esta es su espejo mínimo para el panel, sin
 * arrastrar la cadena de imports de componentes a la ruta ni a los
 * tests de nodo.
 */
import { findDuplicateReservation } from "./message-info"

export type PanelClientLike = {
  id: string
  name?: string
  phone?: string
  accountNumber?: string
  specialFare?: string
  fareReason?: string
  notes?: string
  address?: string
  status?: string
}

export type PanelReservationDraft = {
  clientId?: string
  passengerName?: string
  passengerPhone?: string
  serviceDate?: string
  pickupTime?: string
  pickupAddress?: string
  dropoffAddress?: string
  fare?: number
  paymentMethod?: string
  notes?: string
}

export type PanelReservationOutcome =
  | { kind: "created"; ref: string; label: string; reservation: Record<string, unknown> }
  | { kind: "duplicate"; ref: ""; label: string; existingId: string }
  | { kind: "invalid"; ref: ""; label: ""; reason: string }

const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

/** La referencia corta del CRM (misma convención que genRef en
 *  crm-screen.tsx): «Ref-» + 4 caracteres sin ambigüedad. */
export function panelRefCode(): string {
  return "Ref-" + Array.from({ length: 4 }, () => REF_ALPHABET[Math.floor(Math.random() * REF_ALPHABET.length)]).join("")
}

const digitsOf = (s: unknown): string => String(s ?? "").replace(/\D/g, "")
const phoneKeyOf = (s: unknown): string => {
  const d = digitsOf(s)
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d
}
const normName = (s: unknown): string =>
  String(s ?? "").toLowerCase().replace(/[.,#]/g, " ").replace(/\s+/g, " ").trim()

/** Zona que nombra un segmento de tarifa acordada — las únicas zonas
 *  que una tarifa preferencial puede nombrar (espejo de sfSegZone en
 *  lib/crm/fare.ts). */
function fareSegmentZone(seg: string): string | null {
  const k = String(seg || "").toLowerCase()
  if (k.includes("jfk")) return "jfk"
  if (k.includes("lga") || k.includes("laguardia") || k.includes("la guardia")) return "lga"
  if (k.includes("ewr") || k.includes("newark")) return "ewr"
  if (k.includes("manhattan") || k.includes("midtown")) return "manhattan"
  return null
}

const ZONE_TEXT: Record<string, RegExp> = {
  jfk: /\bjfk\b|kennedy/i,
  lga: /\blga\b|laguardia|la guardia/i,
  ewr: /\bewr\b|newark/i,
  manhattan: /manhattan|midtown/i,
}

/**
 * La tarifa ACORDADA de la ficha para esta ruta, o null si la ficha
 * no cubre la ruta. La ficha manda: «Manhattan $90 / JFK $55» sobre
 * Massapequa → 1283 York Ave, Manhattan devuelve 90 — jamás «tarifa
 * pendiente de definir» para un cliente con tarifa en su ficha.
 */
export function agreedFareForRoute(
  client: PanelClientLike | null | undefined,
  pickupText: string,
  dropoffText: string,
): { price: number; seg: string } | null {
  if (!client || !client.specialFare) return null
  const route = `${pickupText || ""} ${dropoffText || ""}`
  const segs = String(client.specialFare).split(/[/·,;]/)
  for (const seg of segs) {
    const m = seg.match(/\$\s*(\d+(?:\.\d+)?)/)
    if (!m) continue
    const z = fareSegmentZone(seg)
    if (z && ZONE_TEXT[z].test(route)) return { price: parseFloat(m[1]), seg: seg.trim() }
  }
  return null
}

/** ¿El mensaje de Miguel es una orden de reservación del panel?
 *  Explícito («haz una reservación», «book», «recogida»…) o dirigido
 *  a un cliente del directorio por nombre o teléfono. */
export function isPanelReservationIntent(text: string, clients: PanelClientLike[]): boolean {
  const t = String(text || "")
  if (/\b(reserv|booking|book|recogida|pickup|pick\s*up|agéndame|agendame|créame|creame|crea(?:r)?\s+(?:una\s+)?reserv)/i.test(t)) return true
  const phone = phoneKeyOf(t)
  for (const c of clients || []) {
    if (c.name && normName(c.name).length >= 4 && normName(t).includes(normName(c.name))) return true
    const cp = phoneKeyOf(c.phone)
    if (cp && cp.length >= 7 && phone.includes(cp)) return true
  }
  return false
}

/**
 * El bloque de contexto CRM que viaja en el prompt del asistente del
 * panel: directorio de clientes con SUS datos registrados y las
 * reservaciones existentes. Vacío si el dispositivo no mandó CRM —
 * el prompt queda entonces exactamente como antes.
 */
export function buildCrmPanelContextText(
  clients: PanelClientLike[],
  reservations: Array<Record<string, unknown>>,
): string {
  if (!Array.isArray(clients) || clients.length === 0) return ""
  const clientLine = (c: PanelClientLike): string => {
    const bits = [
      `id=${c.id}`,
      `name=${c.name || "—"}`,
      c.phone ? `phone=${c.phone}` : "",
      c.accountNumber ? `account=${c.accountNumber}` : "",
      c.specialFare ? `AGREED FARE: ${c.specialFare}` : "",
      c.address ? `address=${c.address}` : "",
      c.notes ? `notes=${String(c.notes).slice(0, 160)}` : "",
    ].filter(Boolean)
    return "- " + bits.join(" · ")
  }
  const resLine = (r: Record<string, unknown>): string => {
    const bits = [
      `id=${String(r.id || "")}`,
      `clientId=${String(r.clientId || "")}`,
      `${String(r.serviceDate || "")} ${String(r.pickupTime || "")}`,
      `${String(r.pickupAddress || "")} → ${String(r.dropoffAddress || "")}`,
      Number(r.fare) > 0 ? `$${Number(r.fare)}` : "",
      r.paymentMethod ? String(r.paymentMethod) : "",
      `status=${String(r.status || "")}`,
    ].filter(Boolean)
    return "- " + bits.join(" · ")
  }
  const res = Array.isArray(reservations) ? reservations : []
  return [
    "CRM CLIENT DIRECTORY (live from Miguel's CRM on this device — READ THE CLIENT'S RECORD BEFORE you answer or act on any client):",
    ...clients.map(clientLine),
    "",
    "EXISTING CRM RESERVATIONS (check this list BEFORE creating — a trip that is already here is NEVER created twice):",
    ...(res.length ? res.map(resLine) : ["- (none upcoming)"]),
    "",
    "CLIENT RULES (mandatory):",
    "- Identify the client by name or phone in the directory and use THEIR record: their agreed fare, their account, their address.",
    "- If the client's record carries an agreed fare for the route, THAT is the fare. Never write \"fare to be defined\" / \"pendiente de definir\" for a client whose record has one.",
    "- A client message asking for a pickup, or Miguel's order to make a reservation, is executed in this same reply through the reservations action — never answered with a proposal.",
  ].join("\n")
}

/**
 * El contrato del modo reservación (§95): con la información
 * completa y la orden de Miguel, el asistente devuelve la
 * reservación como acción estructurada y la app la crea en ese
 * mismo turno. La respuesta de texto es UNA línea con el resultado.
 */
export const PANEL_RESERVATION_MODE_INSTRUCTION =
  `[RESERVATION ACTION — §95] Miguel is ordering a CRM reservation, or asking about one. Respond with ONLY one valid JSON object using these exact keys:\n` +
  `{ "reply": "one short line with the RESULT, in Miguel's language — what was created (client, date, time, route, fare) or that the trip is already registered", "reservations": [ { "clientId": "the exact id from the CRM CLIENT DIRECTORY", "passengerName": "...", "passengerPhone": "...", "serviceDate": "YYYY-MM-DD", "pickupTime": "HH:MM", "pickupAddress": "...", "dropoffAddress": "...", "fare": 0, "paymentMethod": "...", "notes": "..." } ], "alreadyBooked": false }\n` +
  `RULES:\n` +
  `- EXECUTE, DO NOT PROPOSE: if Miguel gave the trip information and ordered the reservation, return it in "reservations" in THIS reply. Never ask whether he wants it applied; his order IS the approval. No confirmation round.\n` +
  `- FIRST check EXISTING CRM RESERVATIONS: if the same trip (same client, date, time, pickup and dropoff) is already there, return "alreadyBooked": true with "reservations": [] and say in the reply that it is already registered, with its fare — never create it twice.\n` +
  `- The fare comes from the client's record: use the AGREED FARE in the CRM CLIENT DIRECTORY that covers the route (e.g. a Manhattan trip for a client whose record says "Manhattan $90" is $90). Never invent a fare and never write "to be defined" when the record carries one.\n` +
  `- paymentMethod comes from the client's record too (a CASH ACCOUNT client pays "Cash").\n` +
  `- A round trip ("take us there and bring us back") is ONE reservation: dropoffAddress is the destination and the return goes in "notes".\n` +
  `- If Miguel only ASKED about reservations (no order to create), answer in the reply and return "reservations": [].\n` +
  `- No asterisks, no markdown, no change report, no proposal wording in the reply. Result first, one line.`

function findPanelClient(clients: PanelClientLike[], draft: PanelReservationDraft): PanelClientLike | null {
  if (draft.clientId) {
    const byId = clients.find((c) => c.id === draft.clientId)
    if (byId) return byId
  }
  const phone = phoneKeyOf(draft.passengerPhone)
  if (phone) {
    const byPhone = clients.find((c) => phoneKeyOf(c.phone) === phone)
    if (byPhone) return byPhone
  }
  const name = normName(draft.passengerName)
  if (name) {
    const byName = clients.find((c) => normName(c.name) === name || normName(c.name).includes(name) || name.includes(normName(c.name)))
    if (byName) return byName
  }
  return null
}

const newPanelId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2)

function outcomeLabel(name: string, draft: PanelReservationDraft, fare: number): string {
  const bits = [
    name,
    draft.serviceDate || "",
    draft.pickupTime || "",
    `${draft.pickupAddress || ""} → ${draft.dropoffAddress || ""}`,
    fare > 0 ? `$${fare}` : "",
  ].filter(Boolean)
  return bits.join(" · ")
}

/**
 * El ejecutor del panel (§95): convierte el borrador del asistente
 * en una reservación real del CRM — o detecta que ya existe, o dice
 * el bloqueo concreto. La tarifa acordada de la ficha se impone
 * sobre la del borrador; el duplicado lo bloquea la regla del CRM.
 * La reservación devuelta trae la forma completa de CRMReservation
 * (crm-screen la normaliza al hidratar, como cualquier otra).
 */
export function resolvePanelReservation(
  clients: PanelClientLike[],
  reservations: Array<Record<string, unknown>>,
  draft: PanelReservationDraft,
): PanelReservationOutcome {
  const client = findPanelClient(clients || [], draft || {})
  if (!client) {
    return { kind: "invalid", ref: "", label: "", reason: "No client in the CRM directory matches this reservation — nothing was created." }
  }
  if (!draft.serviceDate || !/^\d{4}-\d{2}-\d{2}$/.test(draft.serviceDate) || !draft.pickupTime || !draft.pickupAddress || !draft.dropoffAddress) {
    return { kind: "invalid", ref: "", label: "", reason: `The reservation for ${client.name || "the client"} is missing date, time or addresses — nothing was created.` }
  }
  const passengerName = draft.passengerName || client.name || ""
  const passengerPhone = draft.passengerPhone || client.phone || ""
  const candidate = {
    clientId: client.id,
    passengerName,
    passengerPhone,
    serviceDate: draft.serviceDate,
    pickupTime: draft.pickupTime,
    pickupAddress: draft.pickupAddress,
    dropoffAddress: draft.dropoffAddress,
    flightNumber: "",
    status: "Requested",
  }
  const dup = findDuplicateReservation((reservations || []) as never[], candidate as never)
  const agreed = agreedFareForRoute(client, draft.pickupAddress, draft.dropoffAddress)
  if (dup) {
    const existing = dup as unknown as Record<string, unknown>
    const fare = Number(existing.fare) || agreed?.price || Number(draft.fare) || 0
    return {
      kind: "duplicate",
      ref: "",
      existingId: String(existing.id || ""),
      label: outcomeLabel(passengerName, draft, fare),
    }
  }
  const fare = agreed ? agreed.price : Number.isFinite(Number(draft.fare)) && Number(draft.fare) > 0 ? Number(draft.fare) : 0
  const cashAccount = /cash/i.test(`${client.notes || ""} ${draft.paymentMethod || ""}`)
  const paymentMethod = cashAccount ? "Cash" : draft.paymentMethod || ""
  const ref = panelRefCode()
  const now = new Date().toISOString()
  const notes = [draft.notes || "", `Created from the panel chat · ${ref}`].filter(Boolean).join("\n")
  const reservation: Record<string, unknown> = {
    id: newPanelId(),
    clientId: client.id,
    passengerName,
    passengerPhone,
    serviceDate: draft.serviceDate,
    pickupTime: draft.pickupTime,
    passengers: 1,
    status: "Requested",
    pickupKind: "standard",
    pickupAddress: draft.pickupAddress,
    stopAddress: "",
    dropoffAddress: draft.dropoffAddress,
    airport: "",
    airline: "",
    flightNumber: "",
    flightDate: "",
    scheduledArrival: "",
    terminal: "",
    gate: "",
    notes,
    photos: [],
    createdAt: now,
    updatedAt: now,
    stage: "",
    tolls: 0,
    tollHits: [],
    fare,
    tip: 0,
    tipAmount: 0,
    luggage: 0,
    fareAllIn: !!agreed,
    waitMinutes: "",
    paymentMethod,
    paid: false,
    paidAt: "",
    payRef: "",
    payVia: "",
    receiptChoice: "",
    cashTendered: 0,
    cashChange: 0,
    stageProofs: [],
    marketUber: 0,
    marketLyft: 0,
    marketEmpower: 0,
    marketThroo: 0,
    marketCheckedAt: "",
  }
  return { kind: "created", ref, label: outcomeLabel(passengerName, draft, fare), reservation }
}
