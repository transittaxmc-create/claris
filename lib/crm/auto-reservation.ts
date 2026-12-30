// §287 (Miguel, 2026-12-20): AUTOMATICO DE RAIZ, sin parche y sin
// depender de que Amani lea el telefono.
//
// Causa raiz probada con el caso Shah: los 4 mensajes entrantes SI
// entraron solos al servidor por el webhook de InfiniReach en
// segundos (crm_messages 2026-12-17T18:33:15Z, 12-18T18:07:12Z,
// 12-19T14:27:11Z y 12-19T15:29:29Z) y los salientes manuales se
// archivaron solos. Lo que NO existia era el paso siguiente en el
// servidor: nadie convertia ese mensaje ya guardado en ficha +
// reservacion visible en BOOKINGS + sugerencia de respuesta
// guardada. reservation_id y draft_reply nacian vacios siempre y
// la reservacion dependia de que Miguel/Amani la creara a mano.
//
// Esta pieza es ese paso, en el servidor, para TODA puerta de
// entrada (InfiniReach SMS/RCS, puerta generica, ZapClaw WhatsApp):
// mensaje de reservacion/recogida/cambio/confirmacion/cancelacion
// -> reservacion Requested visible (o actualiza la abierta del
// mismo cliente) con SOLO los datos que el mensaje trae; si falta
// destino/fecha/hora queda visible pidiendo completar, nunca
// invisible y nunca inventado. Nada se envia al cliente aqui.

import { parseMessageForReservation, type ParsedReservation } from "./parse-message.ts"
import { detectDraftIntent, type DraftIntent } from "./draft-reply.ts"
import { signedName } from "./message-conclude.ts"
import { phoneMatchKey } from "./client-match.ts"

export type AutoReservationRow = {
  id: string
  created_at?: string | null
  client_id?: string | null
  passenger_name?: string | null
  passenger_phone?: string | null
  service_date?: string | null
  pickup_time?: string | null
  status?: string | null
  pickup_address?: string | null
  dropoff_address?: string | null
  fare?: number | null
  notes?: string | null
}

export type AutoReservationPlan =
  | { action: "none"; reason: string }
  | { action: "create"; row: Record<string, unknown> }
  | { action: "update"; id: string; patch: Record<string, unknown> }
  | { action: "link"; id: string }

/** Fecha/hora de pared en America/New_York para un instante dado.
 *  El parser resuelve "Monday"/"tomorrow" contra el dia del
 *  MENSAJE en la zona de Miguel, no contra el UTC del servidor. */
export function newYorkWallDate(instant: Date): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(instant)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0)
  return new Date(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"))
}

export function dateKeyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

const CODE_WORDS = /\b(verification\s+code|security\s+code|one[- ]?time\s+code|c[oó]digo\s+de\s+verificaci[oó]n)\b/i
const TIME_ONLY = /^\d{1,2}([:.]\d{2})?\s*(am|pm)?[.,;]?$/i
const cleanPlace = (v?: string) => {
  const s = String(v || "").trim()
  return s && !TIME_ONLY.test(s) ? s : ""
}

export function isCodeMessage(body: string): boolean {
  return CODE_WORDS.test(body || "")
}

function specialFareAmount(specialFare?: string | null): number | null {
  const m = /\$\s*(\d+(?:\.\d{1,2})?)/.exec(String(specialFare || ""))
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) && n > 0 ? n : null
}

const b64e = (s: string) =>
  Buffer.from(s, "utf8").toString("base64url")

function roundTripNote(body: string, pickup: string, dropoff: string): string {
  if (!/\b(round\s*trip|ida\s+y\s+vuelta|return\s+trip)\b/i.test(body)) return ""
  const parts = ["leg=outbound"]
  if (pickup) parts.push(`op=${b64e(pickup)}`)
  if (dropoff) parts.push(`od=${b64e(dropoff)}`)
  return ` [Copiloto roundtrip: ${parts.join(" ")}]`
}

const EXPLICIT_RIDE =
  /\b(pick\s?(me|us|him|her|them)?\s?up|recogida|rec[oó]geme|recoger(?:me|nos)?|need\s+a\s+(ride|car|trip)|necesito\s+(un\s+)?(viaje|carro|taxi|ride)|book(ing)?|reservation|reserv(a|aci[oó]n)|please come|come at|going to|take me|ll[eé]vame|ride to|car service|debo salir|tengo que salir|salgo a las|leave at|leaving at)\b/i
const FLIGHT_CONTEXT =
  /\b(vuelo|flight|aeropuerto|airport|boarding|abordar|bordar|embarque|jfk|lga|ewr|laguardia|newark|kennedy|macarthur)\b/i
const TAX_CONTENT =
  /\b(w-?2|1099|declaraci[oó]n|tax return|taxes|impuestos|irs|reembolso|refund|itin|social security|seguro social)\b/i

/**
 * §301 (Miguel, 2026-12-30, caso Isabel): la funcion se decide por
 * el CONTENIDO, no solo por la linea. Un pedido de recogida que
 * entra por el 8109 (fn=taxes) produce reservacion igual; un
 * mensaje de impuestos sin datos de viaje no produce nada. Una
 * direccion suelta sin intencion de viaje tampoco: puede ser la
 * direccion de la declaracion.
 */
export function hasTransportContent(body: string, parsed: ParsedReservation): boolean {
  const pickup = cleanPlace(parsed.pickupAddress)
  const dropoff = cleanPlace(parsed.dropoffAddress)
  if (EXPLICIT_RIDE.test(body)) return true
  if (TAX_CONTENT.test(body)) return false
  if (FLIGHT_CONTEXT.test(body) && (pickup || dropoff || parsed.pickupTime || parsed.airport)) return true
  if (pickup && dropoff && (parsed.pickupTime || parsed.serviceDate)) return true
  return false
}

/** §301: lo que el cliente dijo del vuelo queda en la nota tal
 *  cual; el aeropuerto de destino NO se inventa. */
function flightNote(combinedBody: string): string {
  const line = combinedBody
    .split(/\n+/)
    .map((l) => l.trim())
    .find((l) => /\b(vuelo|flight|boarding|abordar|bordar)\b/i.test(l))
  return line ? ` Flight mentioned: «${line.slice(0, 140)}»` : ""
}

/**
 * Decide, sin red, que hacer con la reservacion de este mensaje.
 * - Solo entrante, nunca codigos. La linea no manda: manda el
 *   contenido (§301); taxes sin viaje no crea nada.
 * - Booking con datos -> crea Requested visible.
 * - Mensajes consecutivos del mismo cliente (recentMessages, sin
 *   enlazar, ventana corta) se unen en UN solo caso: la direccion
 *   de un mensaje y la hora/vuelo de los siguientes completan la
 *   misma Requested abierta, nunca duplican.
 * - Cambio/confirmacion/cancelacion -> actualiza la abierta del
 *   MISMO cliente (telefono exacto o ficha), no crea otra.
 * - Confirmacion sin datos nuevos y con reservacion abierta ->
 *   solo enlaza el mensaje a esa reservacion.
 */
export function planAutoReservation(args: {
  body: string
  fn: string
  direction: string
  phone: string
  clientId: string | null
  clientName?: string
  clientAddress?: string
  clientSpecialFare?: string | null
  fromName?: string
  existing: AutoReservationRow[]
  eventAt: Date
  parsed?: ParsedReservation
  intent?: DraftIntent
  /** §301: mensajes entrantes recientes del MISMO cliente aun sin
   *  enlazar a reservacion (ventana corta), en orden cronologico.
   *  Se unen con el actual en un solo caso. */
  recentMessages?: Array<{ body: string }>
}): AutoReservationPlan {
  const { body } = args
  if (args.direction !== "inbound") return { action: "none", reason: "not_inbound" }
  if (!body.trim() || isCodeMessage(body)) return { action: "none", reason: "code_or_empty" }

  const wall = newYorkWallDate(args.eventAt)
  const recent = (args.recentMessages || [])
    .map((m) => String(m?.body || "").trim())
    .filter((b) => b && b !== body.trim() && !isCodeMessage(b))
  const combinedBody = recent.length ? [...recent, body].join("\n") : body
  const currentParsed = args.parsed || parseMessageForReservation(body, wall)
  // El caso unido manda en lo que el mensaje actual no repite; lo
  // que el actual dice (hora nueva, direccion corregida) gana.
  const parsed: ParsedReservation = recent.length
    ? { ...parseMessageForReservation(combinedBody, wall), ...Object.fromEntries(Object.entries(currentParsed).filter(([, v]) => v !== undefined && v !== "")) }
    : currentParsed
  if (args.fn !== "transport" && !hasTransportContent(combinedBody, parsed)) {
    return { action: "none", reason: "not_transport_content" }
  }
  const intent = args.intent || detectDraftIntent(body, currentParsed)
  if (!["booking", "change", "pickup_time_change", "confirm", "cancel"].includes(intent)) {
    return { action: "none", reason: "intent_" + intent }
  }
  // Oferta de trabajo (Classic Ryde «we have a few trips... anyone
  // available?») no es un cliente pidiendo recogida: nunca crea.
  if (/\b(we have|anyone available|drivers? needed|trips available)\b/i.test(body)) {
    return { action: "none", reason: "job_offer" }
  }
  // Booking por defecto sin lenguaje de pedido tampoco crea: un
  // saludo con dia de semana («Happy Sunday!») no es reservacion.
  // §301: el lenguaje se busca en el CASO UNIDO — la direccion
  // sola no pide nada, pero direccion + vuelo + «debo salir» si.
  if (
    intent === "booking" &&
    !EXPLICIT_RIDE.test(combinedBody) &&
    !(args.fn === "transport" && /\bnecesito\b/i.test(combinedBody)) &&
    !(FLIGHT_CONTEXT.test(combinedBody) && (cleanPlace(parsed.pickupAddress) || cleanPlace(parsed.dropoffAddress)))
  ) {
    return { action: "none", reason: "booking_without_request_language" }
  }
  const pickup = cleanPlace(parsed.pickupAddress)
  const dropoff = cleanPlace(parsed.dropoffAddress)
  const hasData = !!(parsed.serviceDate || parsed.pickupTime || pickup || dropoff)
  const todayKey = dateKeyOf(wall)
  const key = phoneMatchKey(args.phone)

  const open = (args.existing || []).filter((r) => {
    if (r.status === "Completed" || r.status === "Cancelled") return false
    const sameClient = !!args.clientId && r.client_id === args.clientId
    const samePhone = !!key && phoneMatchKey(r.passenger_phone || "") === key
    return sameClient || samePhone
  })
  const future = open
    .filter((r) => !r.service_date || r.service_date >= todayKey)
    .sort((a, b) => String(a.service_date || "").localeCompare(String(b.service_date || "")))

  let match: AutoReservationRow | undefined
  if (parsed.serviceDate) match = future.find((r) => r.service_date === parsed.serviceDate)
  if (!match && intent !== "booking" && future.length === 1) match = future[0]
  if (!match && intent !== "booking" && !parsed.serviceDate && future.length > 0) match = future[0]
  // §301 union anti-duplicado: el siguiente mensaje del mismo caso
  // (booking sin fecha, o misma fecha) completa la Requested
  // abierta del mismo cliente en vez de crear otra — siempre que
  // la ruta no contradiga (recogida/destino distintos = otro
  // viaje). Una Confirmed identica solo se enlaza, no se pisa.
  if (!match && intent === "booking") {
    const compatible = (r: AutoReservationRow) =>
      (!parsed.serviceDate || !r.service_date || r.service_date === parsed.serviceDate) &&
      (!pickup || !r.pickup_address || r.pickup_address === pickup) &&
      (!dropoff || !r.dropoff_address || r.dropoff_address === dropoff)
    match = future.find(
      (r) =>
        r.status === "Requested" &&
        compatible(r) &&
        (recent.length > 0 || r.service_date === todayKey || (!!parsed.serviceDate && r.service_date === parsed.serviceDate)),
    )
    if (!match) {
      const confirmed = future.find(
        (r) =>
          r.status === "Confirmed" &&
          compatible(r) &&
          (!parsed.pickupTime || !r.pickup_time || r.pickup_time === parsed.pickupTime),
      )
      if (confirmed) return { action: "link", id: confirmed.id }
    }
  }

  if (match) {
    const patch: Record<string, unknown> = {}
    if (intent === "cancel") {
      patch.status = "Cancelled"
    } else {
      if (parsed.serviceDate && parsed.serviceDate !== match.service_date && intent !== "confirm") {
        patch.service_date = parsed.serviceDate
      }
      if (parsed.pickupTime && parsed.pickupTime !== match.pickup_time) {
        patch.pickup_time = parsed.pickupTime
      }
      if (pickup && pickup !== match.pickup_address) patch.pickup_address = pickup
      if (dropoff && dropoff !== match.dropoff_address) patch.dropoff_address = dropoff
      if (args.clientId && !match.client_id) patch.client_id = args.clientId
      // §301: si la nota es la automatica, el «Needs» se refresca
      // con lo que el caso unido ya completo; una nota de Miguel
      // no se toca.
      if (String(match.notes || "").startsWith("Created automatically")) {
        const effPickup = pickup || match.pickup_address || args.clientAddress || ""
        const effDropoff = dropoff || match.dropoff_address || ""
        const effTime = parsed.pickupTime || match.pickup_time || ""
        const missingNow: string[] = []
        if (!parsed.serviceDate && (!match.service_date || /Needs:[^.]*\bdate\b/.test(String(match.notes || "")))) missingNow.push("date")
        if (!effTime) missingNow.push("pickup time")
        if (!effPickup) missingNow.push("pickup address")
        if (!effDropoff) missingNow.push("drop-off address")
        const priorFlight = / Flight mentioned: «[^»]*»/.exec(String(match.notes || ""))?.[0] || ""
        const refreshed =
          "Created automatically from the client's message." +
          (missingNow.length ? ` Needs: ${missingNow.join(", ")} — not invented.` : "") +
          (flightNote(combinedBody) || priorFlight)
        if (refreshed !== match.notes) patch.notes = refreshed
      }
    }
    if (!Object.keys(patch).length) return { action: "link", id: match.id }
    patch.updated_at = new Date().toISOString()
    return { action: "update", id: match.id, patch }
  }

  if (intent === "cancel") return { action: "none", reason: "cancel_without_open_reservation" }
  if (!hasData) return { action: "none", reason: "no_reservation_data" }

  const name =
    (args.clientName && /[a-záéíóúñ]/i.test(args.clientName) ? args.clientName : "") ||
    signedName(combinedBody) ||
    (args.fromName && /[a-záéíóúñ]/i.test(args.fromName) ? args.fromName : "") ||
    parsed.senderName ||
    args.phone
  const missing: string[] = []
  if (!parsed.serviceDate) missing.push("date")
  if (!parsed.pickupTime) missing.push("pickup time")
  if (!pickup && !args.clientAddress) missing.push("pickup address")
  if (!dropoff) missing.push("drop-off address")
  const fare = specialFareAmount(args.clientSpecialFare)
  const notes =
    "Created automatically from the client's message." +
    (missing.length ? ` Needs: ${missing.join(", ")} — not invented.` : "") +
    (fare && /each way/i.test(String(args.clientSpecialFare || ""))
      ? ` Special fare $${fare} each way.`
      : "") +
    flightNote(combinedBody) +
    roundTripNote(combinedBody, pickup || args.clientAddress || "", dropoff)

  return {
    action: "create",
    row: {
      client_id: args.clientId,
      passenger_name: name,
      passenger_phone: args.phone,
      service_date: parsed.serviceDate || todayKey,
      pickup_time: parsed.pickupTime || "",
      passengers: parsed.passengers || 1,
      status: "Requested",
      pickup_kind: parsed.pickupKind || "standard",
      pickup_address: pickup || args.clientAddress || "",
      stop_address: "",
      dropoff_address: dropoff,
      airport: parsed.airport || "",
      airline: parsed.airline || "",
      flight_number: parsed.flightNumber || "",
      flight_date: parsed.flightDate || null,
      scheduled_arrival: "",
      terminal: parsed.terminal || "",
      gate: "",
      notes,
      photos: [],
      fare,
      fare_all_in: false,
      paid: false,
      payment_method: "",
      stage: "",
      wait_minutes: "",
      luggage_count: null,
    },
  }
}

/**
 * Ejecuta el plan contra Supabase (service role del servidor).
 * Best-effort con resultado visible: un fallo aqui NO tumba el
 * mensaje ya guardado, pero se devuelve para que la ruta lo
 * reporte en su respuesta, nunca se esconde.
 */
export async function ensureAutoReservation(
  supabase: any,
  args: Parameters<typeof planAutoReservation>[0] & { userId: string },
): Promise<{ reservationId: string | null; action: string; error?: string }> {
  try {
    const { data, error } = await supabase
      .from("crm_reservations")
      .select("id,created_at,client_id,passenger_name,passenger_phone,service_date,pickup_time,status,pickup_address,dropoff_address,fare,notes")
      .eq("user_id", args.userId)
      .order("service_date", { ascending: true })
      .limit(500)
    if (error) return { reservationId: null, action: "none", error: "reservation_read_failed" }
    // §301 union de mensajes consecutivos: los entrantes recientes
    // del MISMO cliente aun sin enlazar (12 h) entran al mismo
    // caso. Un fallo de esta lectura no tumba el mensaje: se sigue
    // con el mensaje solo, como antes.
    let recentRows: Array<{ id: string; body: string }> = []
    if (!args.recentMessages?.length && (args.clientId || args.phone)) {
      try {
        const since = new Date(args.eventAt.getTime() - 12 * 60 * 60 * 1000).toISOString()
        const recent = await supabase
          .from("crm_messages")
          .select("id,client_id,from_phone,body,created_at")
          .eq("user_id", args.userId)
          .eq("direction", "inbound")
          .eq("status", "pending")
          .is("reservation_id", null)
          .gte("created_at", since)
          .order("created_at", { ascending: true })
          .limit(50)
        const key = phoneMatchKey(args.phone)
        recentRows = (recent?.data || [])
          .filter(
            (r: any) =>
              r?.body &&
              ((args.clientId && r.client_id === args.clientId) ||
                (!!key && phoneMatchKey(r.from_phone || "") === key)),
          )
          .slice(-12)
          .map((r: any) => ({ id: String(r.id), body: String(r.body) }))
      } catch {
        recentRows = []
      }
    }
    const plan = planAutoReservation({
      ...args,
      existing: data || [],
      recentMessages: args.recentMessages?.length ? args.recentMessages : recentRows,
    })
    if (plan.action === "none") return { reservationId: null, action: "none" }
    // Los mensajes del caso unido quedan enlazados a la misma
    // reservacion (solo los que aun no tienen una).
    const linkRecent = async (reservationId: string) => {
      const ids = recentRows.map((r) => r.id).filter(Boolean)
      if (!ids.length) return
      try {
        await supabase
          .from("crm_messages")
          .update({ reservation_id: reservationId })
          .eq("user_id", args.userId)
          .is("reservation_id", null)
          .in("id", ids)
      } catch { /* el enlace nunca tumba la reservacion */ }
    }
    if (plan.action === "link") {
      await linkRecent(plan.id)
      return { reservationId: plan.id, action: "link" }
    }
    if (plan.action === "update") {
      const upd = await supabase
        .from("crm_reservations")
        .update(plan.patch)
        .eq("id", plan.id)
        .eq("user_id", args.userId)
        .select("id")
        .single()
      if (upd.error) return { reservationId: plan.id, action: "update", error: "reservation_update_failed" }
      await linkRecent(plan.id)
      return { reservationId: plan.id, action: "update" }
    }
    const ins = await supabase
      .from("crm_reservations")
      .insert({ ...plan.row, user_id: args.userId })
      .select("id")
      .single()
    if (ins.error || !ins.data?.id) {
      return { reservationId: null, action: "create", error: "reservation_create_failed" }
    }
    await linkRecent(ins.data.id)
    return { reservationId: ins.data.id, action: "create" }
  } catch {
    return { reservationId: null, action: "none", error: "reservation_ensure_failed" }
  }
}
