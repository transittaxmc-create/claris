/**
 * Mapeos entre los tipos de la pantalla CRM y las filas de las tablas
 * public.crm_clients / public.crm_reservations del Supabase exclusivo
 * del CRM (migración 20261126024701). Sin lógica de red: solo formas.
 * El user_id NUNCA viaja en estos objetos: lo pone el servidor desde la
 * sesión autenticada.
 */

/**
 * Foto adjunta a un cliente o a una reserva (la que manda el cliente de su
 * recogida o de su vuelo). Los metadatos viajan con el récord; los bytes
 * viven en el bucket privado `crm-client-photos` del Supabase del CRM
 * (path = "<user_id>/<clients|reservations>/<record_id>/<id>.jpg") y en la
 * caché local del dispositivo. path = "" → la foto aún solo existe local.
 */
import { effectiveCategory, notesWithCategory, type PersonCategory } from "./person-category.ts"
export type { PersonCategory }
export const hasTripReceipt = (choice?: string): boolean => !!choice && choice !== "none"

export type CrmPhoto = {
  id: string
  path: string
  caption: string
  createdAt: string
}

export type CrmClientRow = {
  id: string
  name: string
  company: string
  phone: string
  email: string
  status: string
  source: string
  notes: string
  next_contact: string | null
  account_number?: string
  photos?: CrmPhoto[]
  // P1-02 (migración 20261128190000): extras del cliente que antes
  // vivían solo en el dispositivo.
  address?: string
  special_fare?: string
  fare_reason?: string
  vip?: boolean
  lane_label?: string
  referred_by?: string
  // §191 (migración 20261211140000): clasificación de la persona.
  // Sin la columna, la ruta degrada y la categoría viaja igual en
  // el marcador de notes (columna de nube de siempre).
  person_category?: string
  created_at: string
  updated_at?: string
}

export type CrmReservationRow = {
  id: string
  client_id: string | null
  passenger_name: string
  passenger_phone: string
  service_date: string
  pickup_time: string
  passengers: number
  status: string
  pickup_kind: string
  pickup_address: string
  stop_address?: string
  dropoff_address: string
  airport: string
  airline: string
  flight_number: string
  flight_date: string | null
  scheduled_arrival: string
  terminal: string
  gate: string
  notes: string
  photos?: CrmPhoto[]
  // P1-01 (PC-1 + migración 20261128190000): tarifa/pago/etapa/peajes.
  fare?: number | null
  // P26 (migración 20261128200000, preparada): tarifa preferencial =
  // precio cerrado todo incluido. Sin la columna, la ruta de estado
  // reintenta sin ella y el marcador queda en el dispositivo.
  fare_all_in?: boolean
  tip_amount?: number | null
  tolls?: number | null
  toll_hits?: string[]
  paid?: boolean
  paid_at?: string | null
  payment_method?: string
  pay_ref?: string
  pay_via?: string
  receipt_choice?: string
  cash_tendered?: number | null
  cash_change?: number | null
  stage?: string
  wait_minutes?: string
  luggage_count?: number | null
  pickup_latitude?: number | null
  pickup_longitude?: number | null
  dropoff_latitude?: number | null
  dropoff_longitude?: number | null
  flight_status?: string
  flight_landed_at?: string | null
  arrived_at?: string | null
  created_at: string
  updated_at: string
}

export type CrmClientLike = {
  id: string
  name: string
  company: string
  phone: string
  email: string
  status: string
  source: string
  notes: string
  nextContact: string
  accountNumber: string
  photos: CrmPhoto[]
  createdAt: string
  /** §157: hora de edición de la ficha (updated_at en la nube). */
  updatedAt?: string
  // EXTRA transportados desde el lote P1 (antes solo dispositivo)
  address?: string
  specialFare?: string
  fareReason?: string
  vip?: boolean
  laneLabel?: string
  referredBy?: string
  personCategory?: PersonCategory
}

export type CrmReservationLike = {
  id: string
  clientId: string
  passengerName: string
  passengerPhone: string
  serviceDate: string
  pickupTime: string
  passengers: number
  status: string
  pickupKind: string
  pickupAddress: string
  stopAddress: string
  dropoffAddress: string
  airport: string
  airline: string
  flightNumber: string
  flightDate: string
  scheduledArrival: string
  terminal: string
  gate: string
  notes: string
  photos: CrmPhoto[]
  createdAt: string
  updatedAt: string
  // EXTRA transportados desde el lote P1 (antes solo dispositivo)
  stage?: string
  tolls?: number
  tollHits?: string[]
  fare?: number
  fareAllIn?: boolean
  tipAmount?: number
  waitMinutes?: string
  paymentMethod?: string
  paid?: boolean
  paidAt?: string
  payRef?: string
  payVia?: string
  receiptChoice?: string
  cashTendered?: number
  cashChange?: number
  luggageCount?: number
  pickupLatitude?: number
  pickupLongitude?: number
  dropoffLatitude?: number
  dropoffLongitude?: number
  flightStatus?: string
  flightLandedAt?: string
  arrivedAt?: string
  // §192 round trip: viaja en marcador de notes (sin migración),
  // igual que la categoría de persona §191. Antes leg/returnTime
  // vivían SOLO en el teléfono: la ida se cerró y el regreso no
  // existía en la nube ni en el otro teléfono (Shah 2026-12-11).
  roundTrip?: boolean
  returnTime?: string
  leg?: string
  outboundDoneAt?: string
  fees?: Array<{ label: string; amount: number; includeInReceiptTotal?: boolean }>
  driverName?: string
  tollsIncludeInReceiptTotal?: boolean
  waitIncludeInReceiptTotal?: boolean
  cashOverageChoice?: string
  outboundPickupAddress?: string
  outboundDropoffAddress?: string
}

/**
 * Número de cuenta del cliente: UNA cuenta por cliente y por dueño.
 * Regla de Miguel (2026-11-26): una persona nueva que escribe NO tiene
 * número. El número nace SOLO cuando Miguel acepta su mensaje (se crea
 * su ficha desde la bandeja) o cuando crea la ficha manualmente, en
 * formato ACT-0-### secuencial tras el mayor ACT existente (el primero
 * fue ACT-0-100, Mr. Shah). Un número ya asignado JAMÁS se reescribe:
 * los ICT-#### creados por la versión anterior quedan como están.
 */
export const ACCOUNT_PREFIX = "ACT"
export const ACCOUNT_FIRST = 100

export function formatAccountNumber(n: number): string {
  const value = Math.max(ACCOUNT_FIRST, Math.floor(n) || ACCOUNT_FIRST)
  return `${ACCOUNT_PREFIX}-0-${value}`
}

export function nextAccountNumber(existing: Array<{ accountNumber?: string }>): string {
  let max = ACCOUNT_FIRST - 1
  for (const c of existing) {
    const m = /^ACT-0-(\d+)$/.exec((c.accountNumber || "").trim())
    if (m) max = Math.max(max, parseInt(m[1], 10) || 0)
  }
  return formatAccountNumber(max + 1)
}

/** Antes rellenaba un número a todo cliente que no tuviera al cargar la
 *  lista — eso hacía que una persona nueva "naciera" con cuenta. Por la
 *  regla de Miguel (2026-11-26) ya NO rellena nada: devuelve la lista
 *  intacta. Un cliente sin número se queda sin número hasta que Miguel
 *  acepta su mensaje o le escribe uno en su ficha. Se conserva la
 *  función por compatibilidad; ningún número existente se toca. */
export function ensureAccountNumbers<T extends { accountNumber?: string; createdAt: string }>(clients: T[]): T[] {
  return clients
}

function cleanPhotos(value: unknown): CrmPhoto[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((p): p is CrmPhoto => !!p && typeof p === "object" && typeof (p as CrmPhoto).id === "string")
    .map((p) => ({ id: p.id, path: typeof p.path === "string" ? p.path : "", caption: typeof p.caption === "string" ? p.caption : "", createdAt: typeof p.createdAt === "string" ? p.createdAt : "" }))
}

export function clientToRow(c: CrmClientLike): CrmClientRow {
  return {
    id: c.id,
    name: c.name,
    company: c.company || "",
    phone: c.phone || "",
    email: c.email || "",
    status: c.status,
    source: c.source || "Referral",
    // §191: marcador de categoría SIEMPRE en notes (sincroniza hoy,
    // sin esperar migración) + columna cuando exista.
    notes: notesWithCategory(c.notes || "", effectiveCategory(c)),
    person_category: effectiveCategory(c),
    next_contact: c.nextContact ? c.nextContact : null,
    account_number: c.accountNumber || "",
    photos: cleanPhotos(c.photos),
    address: c.address || "",
    special_fare: c.specialFare || "",
    fare_reason: c.fareReason || "",
    vip: !!c.vip,
    lane_label: c.laneLabel || "transport",
    referred_by: c.referredBy || "",
    created_at: c.createdAt || new Date().toISOString(),
  }
}

export function rowToClient(r: CrmClientRow): CrmClientLike {
  return {
    id: r.id,
    name: r.name || "",
    company: r.company || "",
    phone: r.phone || "",
    email: r.email || "",
    status: r.status || "Lead",
    source: r.source || "Referral",
    notes: r.notes || "",
    nextContact: r.next_contact || "",
    // Filas anteriores a la migración 20261126120000 no traen estas claves:
    accountNumber: r.account_number || "",
    photos: cleanPhotos(r.photos),
    address: r.address || "",
    specialFare: r.special_fare || "",
    fareReason: r.fare_reason || "",
    vip: !!r.vip,
    laneLabel: r.lane_label || "transport",
    referredBy: r.referred_by || "",
    personCategory: effectiveCategory(r),
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || undefined,
  }
}


const RT_MARKER = /\s*\[Copiloto roundtrip:([^\]]*)\]/g
const FEE_MARKER = /\s*\[Copiloto receipt:([^\]]*)\]/g
const b64e = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
const b64d = (s: string) => { try { const t = s.replace(/-/g, "+").replace(/_/g, "/"); return decodeURIComponent(escape(atob(t + "=".repeat((4 - t.length % 4) % 4)))) } catch { return "" } }
export function notesWithRoundTrip(r: { notes?: string; roundTrip?: boolean; leg?: string; returnTime?: string; outboundDoneAt?: string; fees?: Array<{ label: string; amount: number; includeInReceiptTotal?: boolean }>; driverName?: string; tollsIncludeInReceiptTotal?: boolean; waitIncludeInReceiptTotal?: boolean; cashOverageChoice?: string; outboundPickupAddress?: string; outboundDropoffAddress?: string }): string {
  let base = String(r.notes || "").replace(RT_MARKER, "").replace(FEE_MARKER, "").trim()
  const fees = (Array.isArray(r.fees) ? r.fees : []).filter((f) => f?.label && Number(f.amount) > 0)
  const driver = String(r.driverName || "").trim()
  const meta: Record<string, unknown> = { fees, driver }
  if (typeof r.tollsIncludeInReceiptTotal === "boolean") meta.tollsInc = r.tollsIncludeInReceiptTotal
  if (typeof r.waitIncludeInReceiptTotal === "boolean") meta.waitInc = r.waitIncludeInReceiptTotal
  if (r.cashOverageChoice === "tip" || r.cashOverageChoice === "change") meta.overage = r.cashOverageChoice
  if (fees.length || driver || Object.keys(meta).length > 2) base = (base ? base + " " : "") + `[Copiloto receipt: ${b64e(JSON.stringify(meta))}]`
  if (r.roundTrip === undefined && r.leg === undefined && r.returnTime === undefined) {
    const old = /\[Copiloto roundtrip:[^\]]*\]/.exec(String(r.notes || ""))
    return old ? (base ? base + " " : "") + old[0] : base
  }
  if (!r.roundTrip && !r.leg && !r.returnTime) return base
  const parts = [`leg=${r.leg || "outbound"}`]
  if (r.returnTime) parts.push(`returnTime=${r.returnTime}`)
  if (r.outboundDoneAt) parts.push(`outboundDoneAt=${r.outboundDoneAt}`)
  // §215: la ida original viaja en el marcador (b64) para que el
  // heal del regreso funcione en cualquier teléfono.
  if (r.outboundPickupAddress) parts.push(`op=${b64e(r.outboundPickupAddress)}`)
  if (r.outboundDropoffAddress) parts.push(`od=${b64e(r.outboundDropoffAddress)}`)
  return (base ? base + " " : "") + `[Copiloto roundtrip: ${parts.join(" ")}]`
}
export function receiptMetaFromNotes(notes?: string | null): { fees?: Array<{ label: string; amount: number; includeInReceiptTotal?: boolean }>; driverName?: string; tollsIncludeInReceiptTotal?: boolean; waitIncludeInReceiptTotal?: boolean; cashOverageChoice?: string } {
  const m = /\[Copiloto receipt:([^\]]*)\]/.exec(String(notes || ""))
  if (!m) return {}
  try {
    const o = JSON.parse(b64d(m[1].trim())) as { fees?: unknown; driver?: unknown; tollsInc?: unknown; waitInc?: unknown; overage?: unknown }
    const fees = Array.isArray(o.fees) ? o.fees.filter((f): f is { label: string; amount: number; includeInReceiptTotal?: boolean } => !!f && typeof f === "object" && typeof (f as {label?:unknown}).label === "string" && Number((f as {amount?:unknown}).amount) > 0) : []
    return {
      fees, driverName: typeof o.driver === "string" ? o.driver : "",
      ...(typeof o.tollsInc === "boolean" ? { tollsIncludeInReceiptTotal: o.tollsInc } : {}),
      ...(typeof o.waitInc === "boolean" ? { waitIncludeInReceiptTotal: o.waitInc } : {}),
      ...(o.overage === "tip" || o.overage === "change" ? { cashOverageChoice: o.overage } : {}),
    }
  } catch { return {} }
}
export function roundTripFromNotes(notes?: string | null): { roundTrip?: boolean; leg?: string; returnTime?: string; outboundDoneAt?: string; outboundPickupAddress?: string; outboundDropoffAddress?: string } {
  const m = /\[Copiloto roundtrip:([^\]]*)\]/.exec(String(notes || ""))
  if (!m) return {}
  const get = (k: string) => new RegExp(k + "=([^\\s\\]]+)").exec(m[1])?.[1] || ""
  return { roundTrip: true, leg: get("leg") || "outbound", returnTime: get("returnTime"), outboundDoneAt: get("outboundDoneAt"), outboundPickupAddress: get("op") ? b64d(get("op")) : "", outboundDropoffAddress: get("od") ? b64d(get("od")) : "" }
}

/** §287: los marcadores internos ([Copiloto roundtrip: leg=... op=<b64>],
 * [Copiloto receipt: ...]) son datos de la maquina, NO una nota para Miguel:
 * en pantalla se veian como un link/codigo dentro de Notes. La nota visible
 * los esconde; al guardar se re-enganchan intactos para no perder el
 * round trip ni el recibo. */
export function visibleReservationNotes(notes?: string | null): string {
  return String(notes || "").replace(RT_MARKER, "").replace(FEE_MARKER, "").replace(/\n{3,}/g, "\n\n").trim()
}
export function notesWithInternalMarkers(visible: string, original?: string | null): string {
  const markers = [...String(original || "").matchAll(/\[Copiloto (?:roundtrip|receipt):[^\]]*\]/g)].map((m) => m[0])
  const base = String(visible || "").replace(RT_MARKER, "").replace(FEE_MARKER, "").trim()
  return [base, ...markers].filter(Boolean).join(" ")
}
export function reservationToRow(r: CrmReservationLike): CrmReservationRow {
  return {
    id: r.id,
    client_id: r.clientId ? r.clientId : null,
    passenger_name: r.passengerName || "",
    passenger_phone: r.passengerPhone || "",
    service_date: r.serviceDate || new Date().toLocaleDateString("en-CA"),
    pickup_time: r.pickupTime || "",
    passengers: r.passengers || 1,
    status: r.status,
    pickup_kind: r.pickupKind,
    pickup_address: r.pickupAddress || "",
    // Parada intermedia opcional (migración 20261126190000, preparada):
    // sin la columna, la ruta de estado reintenta sin ella y la parada
    // queda en el dispositivo, como pasó con needs_follow_up.
    stop_address: r.stopAddress || "",
    dropoff_address: r.dropoffAddress || "",
    airport: r.airport || "",
    airline: r.airline || "",
    flight_number: r.flightNumber || "",
    flight_date: r.flightDate ? r.flightDate : null,
    scheduled_arrival: r.scheduledArrival || "",
    terminal: r.terminal || "",
    gate: r.gate || "",
    notes: notesWithRoundTrip(r),
    photos: cleanPhotos(r.photos),
    fare: typeof r.fare === "number" ? r.fare : null,
    fare_all_in: !!r.fareAllIn,
    tolls: typeof r.tolls === "number" ? r.tolls : null,
    toll_hits: Array.isArray(r.tollHits) ? r.tollHits : [],
    paid: !!r.paid,
    // paidAt en la app es CLAVE DE FECHA (la usa la gráfica de 7 días);
    // la columna es timestamptz: se ancla al mediodía UTC para que la
    // fecha no ruede al leerla de vuelta.
    paid_at: r.paidAt ? (r.paidAt.length <= 10 ? `${r.paidAt}T12:00:00.000Z` : r.paidAt) : null,
    payment_method: r.paymentMethod || "",
    pay_ref: r.payRef || "",
    pay_via: r.payVia || "",
    receipt_choice: r.receiptChoice || "",
    cash_tendered: typeof r.cashTendered === "number" ? r.cashTendered : null,
    cash_change: typeof r.cashChange === "number" ? r.cashChange : null,
    stage: r.stage || "",
    wait_minutes: r.waitMinutes || "",
    tip_amount: typeof r.tipAmount === "number" ? r.tipAmount : null,
    luggage_count: typeof r.luggageCount === "number" ? r.luggageCount : null,
    pickup_latitude: typeof r.pickupLatitude === "number" ? r.pickupLatitude : null,
    pickup_longitude: typeof r.pickupLongitude === "number" ? r.pickupLongitude : null,
    dropoff_latitude: typeof r.dropoffLatitude === "number" ? r.dropoffLatitude : null,
    dropoff_longitude: typeof r.dropoffLongitude === "number" ? r.dropoffLongitude : null,
    flight_status: r.flightStatus || "",
    flight_landed_at: r.flightLandedAt || null,
    arrived_at: r.arrivedAt || null,
    created_at: r.createdAt || new Date().toISOString(),
    updated_at: r.updatedAt || new Date().toISOString(),
  }
}

export function rowToReservation(r: CrmReservationRow): CrmReservationLike {
  return {
    id: r.id,
    clientId: r.client_id || "",
    passengerName: r.passenger_name || "",
    passengerPhone: r.passenger_phone || "",
    serviceDate: r.service_date || "",
    pickupTime: r.pickup_time || "",
    passengers: r.passengers || 1,
    status: r.status || "Requested",
    pickupKind: r.pickup_kind || "standard",
    pickupAddress: r.pickup_address || "",
    // Filas anteriores a la migración 20261126190000 no traen la clave:
    stopAddress: r.stop_address || "",
    dropoffAddress: r.dropoff_address || "",
    airport: r.airport || "",
    airline: r.airline || "",
    flightNumber: r.flight_number || "",
    flightDate: r.flight_date || "",
    scheduledArrival: r.scheduled_arrival || "",
    terminal: r.terminal || "",
    gate: r.gate || "",
    notes: r.notes || "",
    photos: cleanPhotos(r.photos),
    fare: typeof r.fare === "number" ? r.fare : 0,
    fareAllIn: !!r.fare_all_in,
    tipAmount: typeof r.tip_amount === "number" ? r.tip_amount : 0,
    tolls: typeof r.tolls === "number" ? r.tolls : 0,
    tollHits: Array.isArray(r.toll_hits) ? r.toll_hits : [],
    paid: !!r.paid,
    paidAt: r.paid_at ? String(r.paid_at).slice(0, 10) : "",
    paymentMethod: r.payment_method || "",
    payRef: r.pay_ref || "",
    payVia: r.pay_via || "",
    receiptChoice: r.receipt_choice || "",
    cashTendered: typeof r.cash_tendered === "number" ? r.cash_tendered : 0,
    cashChange: typeof r.cash_change === "number" ? r.cash_change : 0,
    stage: r.stage || "",
    waitMinutes: r.wait_minutes || "",
    luggageCount: typeof r.luggage_count === "number" ? r.luggage_count : undefined,
    pickupLatitude: typeof r.pickup_latitude === "number" ? r.pickup_latitude : undefined,
    pickupLongitude: typeof r.pickup_longitude === "number" ? r.pickup_longitude : undefined,
    dropoffLatitude: typeof r.dropoff_latitude === "number" ? r.dropoff_latitude : undefined,
    dropoffLongitude: typeof r.dropoff_longitude === "number" ? r.dropoff_longitude : undefined,
    flightStatus: r.flight_status || "",
    flightLandedAt: r.flight_landed_at || "",
    arrivedAt: r.arrived_at || "",
    ...roundTripFromNotes(r.notes),
    ...receiptMetaFromNotes(r.notes),
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || new Date().toISOString(),
  }
}

/**
 * Bandeja de mensajes "Approve & Send" (tabla public.crm_messages).
 * Guarda el texto entrante, el borrador editable y el estado de
 * aprobación de Miguel. "approved" = Miguel aprobó el texto y el
 * mensaje entró a la COLA DE SALIDA SMS; "sent" = el despacho desde su
 * teléfono quedó confirmado por la ruta /api/crm/send/dispatch —
 * nunca se marca "sent" sin esa confirmación (corrección de canal de
 * Miguel, 2026-11-26: esta bandeja es SMS/texto, NO WhatsApp).
 * Los campos send_* (migración 20261126180000, preparada) guardan el
 * estado real del despacho: send_state ("" | queued | sending | sent |
 * failed), el motivo si falló, la vía ("phone") y cuándo se despachó.
 * El SMS por esta vía NO confirma entrega al teléfono del cliente:
 * no existe campo "delivered" porque sería inventarlo.
 * Sin la migración, la ruta de estado degrada sin esas columnas y el
 * estado del despacho queda en el dispositivo, como pasó con
 * needs_follow_up.
 */
export type CrmMessageRow = {
  id: string
  client_id: string | null
  reservation_id: string | null
  channel: string
  from_name: string
  from_phone: string
  to_phone?: string | null
  body: string
  draft_reply: string
  status: string
  approved_at: string | null
  sent_at?: string | null
  needs_follow_up: boolean
  send_state?: string
  send_error?: string
  send_via?: string
  dispatched_at?: string | null
  dispatch_claimed_at?: string | null
  // P1-03 (PC-1 + migración 20261128190000): carril e identidad externa
  // y extras de conversación que antes vivían solo en el dispositivo.
  lane?: string
  fn?: string
  direction?: string
  ext_id?: string
  ext_source?: string
  chat_id?: string
  chat_name?: string
  ref_code?: string
  approved_reply?: string
  delivered_at?: string | null
  read_at?: string | null
  provider_message_id?: string | null
  provider_reference_id?: string | null
  provider_status?: string
  provider_error_code?: string
  media?: Record<string, unknown>[]
  campaign_ref?: string
  source_type?: string
  source_platform?: string
  source_reference?: string
  source_metadata?: Record<string, unknown>
  extraction_original?: Record<string, unknown>
  extraction_reviewed?: Record<string, unknown>
  evidence?: { evidenceId: string; path: string; filename: string; mimeType: string; byteSize: number; sha256: string; imageIndex: number }[]
  evidence_hashes?: string[]
  dedupe_key?: string | null
  source_review_state?: string
  scan_attempt_key?: string | null
  created_at: string
  updated_at: string
}

export type CrmMessageLike = {
  id: string
  clientId: string
  reservationId: string
  channel: string
  fromName: string
  fromPhone: string
  toPhone?: string
  body: string
  draftReply: string
  status: string
  approvedAt: string
  sentAt: string
  needsFollowUp: boolean
  sendState: string
  sendError: string
  sendVia: string
  dispatchedAt: string
  dispatchClaimedAt?: string
  createdAt: string
  updatedAt: string
  // EXTRA transportados desde el lote P1 (antes solo dispositivo)
  lane?: string
  fn?: string
  direction?: string
  extId?: string
  extSource?: string
  chatId?: string
  chatName?: string
  refCode?: string
  approvedReply?: string
  deliveredAt?: string
  readAt?: string
  providerStatus?: string
  providerErrorCode?: string
  providerMessageId?: string
  providerReferenceId?: string
  media?: Record<string, unknown>[]
  campaignRef?: string
  sourceType?: string
  sourcePlatform?: string
  sourceReference?: string
  sourceMetadata?: Record<string, unknown>
  extractionOriginal?: Record<string, unknown>
  extractionReviewed?: Record<string, unknown>
  evidence?: { evidenceId: string; path: string; filename: string; mimeType: string; byteSize: number; sha256: string; imageIndex: number }[]
  evidenceHashes?: string[]
  dedupeKey?: string | null
  sourceReviewState?: string
  scanAttemptKey?: string | null
}

export function messageToRow(m: CrmMessageLike): CrmMessageRow {
  return {
    id: m.id,
    client_id: m.clientId ? m.clientId : null,
    reservation_id: m.reservationId ? m.reservationId : null,
    channel: m.channel || "SMS",
    from_name: m.fromName || "",
    from_phone: m.fromPhone || "",
    body: m.body || "",
    draft_reply: m.draftReply || "",
    status: m.status || "pending",
    approved_at: m.approvedAt ? m.approvedAt : null,
    // Delivery timestamps are server-owned and never written by device state sync.
    needs_follow_up: !!m.needsFollowUp,
    // Dispatch state is server-owned. Device sync must never overwrite it.
    lane: m.lane || "",
    fn: m.fn || "",
    direction: m.direction || "inbound",
    ...(m.sourceType === "reservation_scan" || m.sourceType === "job_offer" ? {} : {
      ext_id: m.extId || "",
      ext_source: m.extSource || "",
      chat_id: m.chatId || "",
      chat_name: m.chatName || "",
      ref_code: m.refCode || "",
      approved_reply: m.approvedReply || "",
      campaign_ref: m.campaignRef || "",
    }),
    ...(m.sourceType === "reservation_scan" || m.sourceType === "job_offer" ? {
      source_type: m.sourceType,
      source_platform: m.sourcePlatform || "",
      source_reference: m.sourceReference || "",
      source_metadata: m.sourceMetadata || {},
      extraction_original: m.extractionOriginal || {},
      extraction_reviewed: m.extractionReviewed || {},
      evidence: m.evidence || [],
      evidence_hashes: m.evidenceHashes || [],
      dedupe_key: m.dedupeKey || null,
      source_review_state: m.sourceReviewState || "pending",
      scan_attempt_key: m.scanAttemptKey || null,
    } : {}),
    created_at: m.createdAt || new Date().toISOString(),
    updated_at: m.updatedAt || new Date().toISOString(),
  }
}

export function rowToMessage(r: CrmMessageRow): CrmMessageLike {
  return {
    id: r.id,
    clientId: r.client_id || "",
    reservationId: r.reservation_id || "",
    channel: r.channel || "SMS",
    fromName: r.from_name || "",
    fromPhone: r.from_phone || "",
    toPhone: r.to_phone || "",
    body: r.body || "",
    draftReply: r.draft_reply || "",
    status: r.status || "pending",
    approvedAt: r.approved_at || "",
    sentAt: r.sent_at || "",
    needsFollowUp: !!r.needs_follow_up,
    // Filas anteriores a la migración 20261126180000 no traen estas claves:
    sendState: r.send_state || "",
    sendError: r.send_error || "",
    sendVia: r.send_via || "",
    dispatchedAt: r.dispatched_at || "",
    dispatchClaimedAt: r.dispatch_claimed_at || "",
    lane: r.lane || "",
    fn: r.fn || "",
    direction: r.direction || "inbound",
    extId: r.ext_id || "",
    extSource: r.ext_source || "",
    chatId: r.chat_id || "",
    chatName: r.chat_name || "",
    refCode: r.ref_code || "",
    approvedReply: r.approved_reply || "",
    deliveredAt: r.delivered_at || "",
    readAt: r.read_at || "",
    providerStatus: r.provider_status || "",
    providerErrorCode: r.provider_error_code || "",
    providerMessageId: r.provider_message_id || "",
    providerReferenceId: r.provider_reference_id || "",
    media: Array.isArray(r.media) ? r.media : [],
    campaignRef: r.campaign_ref || "",
    ...(r.source_type === "reservation_scan" || r.source_type === "job_offer" ? {
      sourceType: r.source_type,
      sourcePlatform: r.source_platform || "",
      sourceReference: r.source_reference || "",
      sourceMetadata: r.source_metadata || {},
      extractionOriginal: r.extraction_original || {},
      extractionReviewed: r.extraction_reviewed || {},
      evidence: r.evidence || [],
      evidenceHashes: r.evidence_hashes || [],
      dedupeKey: r.dedupe_key || null,
      sourceReviewState: r.source_review_state || "pending",
      scanAttemptKey: r.scan_attempt_key || null,
    } : {}),
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || new Date().toISOString(),
  }
}
