// §302 (Miguel, 2026-12-30 11:52 a.m. EST): «ni siquiera yo
// dándole crear una reservación la crea... toda la información que
// está en el mensaje debería ponerse en el formulario y después
// entonces completar lo que haya que completar».
//
// Causa raíz probada: createReservation() parseaba SOLO el cuerpo
// del mensaje abierto. En el caso Isabel la dirección estaba en un
// texto, el vuelo en otro y la hora en otro: abrir cualquiera de
// los tres llenaba el formulario con un tercio del caso y el resto
// se perdía (las horas del vuelo ni siquiera se extraían).
//
// Esta pieza arma el pre-llenado del formulario MANUAL uniendo los
// mensajes consecutivos del mismo cliente: todo lo que el caso
// trae va a SU campo, lo que falta queda vacío para que Miguel lo
// complete, y nada se inventa (sin aeropuerto en el texto, el
// destino nace vacío). Si ya existe una reservación abierta del
// mismo caso (la Requested automática del §301 o una enlazada),
// el formulario la EDITA/completa en vez de duplicarla.

import { parseMessageForReservation, type ParsedReservation } from "./parse-message.ts"
import { phoneMatchKey } from "./client-match.ts"

export type PrefillMessageLike = {
  id: string
  clientId?: string
  reservationId?: string
  direction?: string
  lane?: string
  fromName?: string
  chatName?: string
  fromPhone?: string
  toPhone?: string
  body?: string
  createdAt?: string
}

export type PrefillReservationLike = {
  id: string
  clientId?: string
  passengerName?: string
  passengerPhone?: string
  serviceDate?: string
  pickupTime?: string
  pickupAddress?: string
  dropoffAddress?: string
  flightNumber?: string
  status?: string
  notes?: string
}

export type MessageReservationPrefill = {
  /** Reservación abierta del mismo caso a editar/completar, si hay. */
  editId: string
  /** Mensajes del caso que quedan enlazados al guardar. */
  messageIds: string[]
  /** Campos del formulario ya puestos desde los mensajes. */
  prefill: Record<string, unknown>
}

const FLIGHT_CONTEXT =
  /\b(vuelo|flight|aeropuerto|airport|boarding|abordar|bordar|embarque|jfk|lga|ewr|laguardia|newark|kennedy|macarthur)\b/i
const TAX_ONLY =
  /\b(w-?2|1099|declaraci[oó]n|tax return|reembolso|refund|irs|itin|ssn|social security)\b/i

function nyDateKey(instant: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(instant)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || ""
  return `${get("year")}-${get("month")}-${get("day")}`
}

function fmt12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "")
  if (!m) return hhmm
  const h = parseInt(m[1], 10)
  const ap = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m[2]} ${ap}`
}

/** ¿Este mensaje aporta algo al caso de viaje? */
function contributes(body: string, parsed: ParsedReservation): boolean {
  if (
    parsed.pickupAddress || parsed.dropoffAddress || parsed.pickupTime ||
    parsed.serviceDate || parsed.flightNumber || parsed.airport ||
    parsed.flightDepartureTime || parsed.boardingTime || parsed.passengers
  ) return true
  return FLIGHT_CONTEXT.test(body)
}

export function buildMessageReservationPrefill(args: {
  anchor: PrefillMessageLike
  messages: PrefillMessageLike[]
  reservations: PrefillReservationLike[]
  client?: { id?: string; name?: string; phone?: string; address?: string } | null
  now?: Date
}): MessageReservationPrefill {
  const { anchor } = args
  const anchorAt = anchor.createdAt ? new Date(anchor.createdAt) : (args.now || new Date())
  const anchorPhone = phoneMatchKey(anchor.direction === "outbound" ? anchor.toPhone : anchor.fromPhone)
  const clientId = args.client?.id || anchor.clientId || ""

  // Caso = entrantes del mismo cliente/teléfono y carril en una
  // ventana de 12 h alrededor del mensaje abierto, que aporten
  // datos de viaje. Un mensaje de impuestos sin viaje no entra y
  // no fuerza datos; el mensaje abierto siempre entra.
  const caseMessages = (args.messages || [])
    .filter((x) => {
      if (x.direction === "outbound") return x.id === anchor.id
      if (anchor.lane && x.lane && x.lane !== anchor.lane) return false
      const xp = phoneMatchKey(x.fromPhone)
      const sameClient = !!clientId && x.clientId === clientId
      const samePhone = !!anchorPhone && xp === anchorPhone
      if (!sameClient && !samePhone && x.id !== anchor.id) return false
      const at = x.createdAt ? new Date(x.createdAt).getTime() : NaN
      if (Number.isFinite(at) && Math.abs(at - anchorAt.getTime()) > 12 * 3600e3) return false
      return true
    })
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")))

  const parsedList: Array<{ msg: PrefillMessageLike; parsed: ParsedReservation }> = []
  for (const msg of caseMessages) {
    const at = msg.createdAt ? new Date(msg.createdAt) : anchorAt
    const parsed = parseMessageForReservation(msg.body || "", at)
    if (msg.id === anchor.id || contributes(msg.body || "", parsed)) {
      parsedList.push({ msg, parsed })
    }
  }
  if (!parsedList.some((p) => p.msg.id === anchor.id)) {
    parsedList.push({ msg: anchor, parsed: parseMessageForReservation(anchor.body || "", anchorAt) })
    parsedList.sort((a, b) => String(a.msg.createdAt || "").localeCompare(String(b.msg.createdAt || "")))
  }

  // Fusión: el dato más reciente manda (una corrección de hora en
  // el último texto gana); lo que un mensaje no trae no borra lo
  // que otro ya puso.
  const merged: ParsedReservation = {}
  for (const { parsed } of parsedList) {
    for (const [k, v] of Object.entries(parsed)) {
      if (v !== undefined && v !== "" && v !== null) {
        ;(merged as Record<string, unknown>)[k] = v
      }
    }
  }
  const combinedBody = parsedList.map((p) => p.msg.body || "").join("\n")
  const hasTripData = !!(
    merged.pickupAddress || merged.dropoffAddress || merged.pickupTime ||
    merged.flightNumber || merged.airport || merged.flightDepartureTime || merged.boardingTime
  )

  // Fecha: la que diga el texto; si no dice ninguna pero el caso
  // trae hora de recogida/vuelo, es el día en que escribió (Isabel:
  // «debo salir a las 5:00 pm» hoy = hoy). Sin datos de viaje no se
  // pone fecha: formulario limpio, nada inventado.
  const serviceDate = merged.serviceDate || (hasTripData ? nyDateKey(anchorAt) : "")

  const flightBits: string[] = []
  if (merged.flightDepartureTime) flightBits.push(`Flight departs ${fmt12(merged.flightDepartureTime)}`)
  if (merged.boardingTime) flightBits.push(`Boarding ${fmt12(merged.boardingTime)}`)
  const notes = flightBits.join(" · ")

  const name =
    anchor.fromName || merged.senderName || anchor.chatName || args.client?.name || ""
  const phone =
    (anchor.direction === "outbound" ? anchor.toPhone : anchor.fromPhone) ||
    merged.senderPhone || args.client?.phone || ""

  const prefill: Record<string, unknown> = {}
  const put = (k: string, v: unknown) => {
    if (v !== undefined && v !== "" && v !== null) prefill[k] = v
  }
  put("passengerName", name)
  put("passengerPhone", phone)
  put("serviceDate", serviceDate)
  put("pickupTime", merged.pickupTime)
  put("passengers", merged.passengers)
  put("pickupAddress", merged.pickupAddress || (hasTripData ? args.client?.address : ""))
  put("dropoffAddress", merged.dropoffAddress)
  put("pickupKind", merged.pickupKind)
  put("airport", merged.airport)
  put("airline", merged.airline)
  put("flightNumber", merged.flightNumber)
  put("flightDate", merged.flightDate || (flightBits.length || merged.flightNumber ? serviceDate : ""))
  put("terminal", merged.terminal)
  put("notes", notes)

  // Reservación abierta del mismo caso: enlazada a algún mensaje
  // del caso, o misma fecha+recogida/hora del mismo cliente. Esa
  // se edita/completa; nunca nace una segunda.
  const linkedIds = new Set(parsedList.map((p) => p.msg.reservationId).filter(Boolean))
  const open = (args.reservations || []).filter(
    (r) => r.status !== "Cancelled" && r.status !== "Completed",
  )
  const norm = (s?: string) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ")
  const existing =
    open.find((r) => linkedIds.has(r.id)) ||
    (hasTripData
      ? open.find((r) => {
          const sameClient =
            (!!clientId && r.clientId === clientId) ||
            (!!anchorPhone && phoneMatchKey(r.passengerPhone) === anchorPhone)
          if (!sameClient) return false
          if (serviceDate && r.serviceDate && r.serviceDate !== serviceDate) return false
          const samePickup = !!merged.pickupAddress && norm(r.pickupAddress) === norm(merged.pickupAddress)
          const sameTime = !!merged.pickupTime && r.pickupTime === merged.pickupTime
          return samePickup || sameTime
        })
      : undefined)

  if (existing) {
    // Completar sin pisar: lo ya guardado manda; el formulario solo
    // rellena huecos con lo que traen los mensajes y añade la nota
    // del vuelo si no estaba.
    const fill: Record<string, unknown> = {}
    const ex = existing as unknown as Record<string, unknown>
    for (const [k, v] of Object.entries(prefill)) {
      if (k === "notes") continue
      if (ex[k] === undefined || ex[k] === "" || ex[k] === null) fill[k] = v
    }
    if (notes && !String(existing.notes || "").includes(notes)) {
      fill.notes = existing.notes ? `${existing.notes}\n${notes}` : notes
    }
    return { editId: existing.id, messageIds: parsedList.map((p) => p.msg.id), prefill: fill }
  }

  // Sin caso de viaje (impuestos/saludo): formulario limpio con
  // solo identidad; ningún dato forzado. Una dirección suelta en
  // un mensaje de impuestos es su casa para la declaración, no una
  // recogida: sin hora/destino/vuelo/pedido, no se fuerza.
  const strongTrip = !!(
    merged.pickupTime || merged.dropoffAddress || merged.flightNumber ||
    merged.airport || merged.flightDepartureTime || merged.boardingTime ||
    /\b(pick\s?(me|us)?\s?up|recogida|rec[oó]geme|need\s+a\s+(ride|car|trip)|necesito|book(ing)?|reservation|reserv(a|aci[oó]n)|ll[eé]vame|ride to|car service)\b/i.test(combinedBody)
  )
  if (!strongTrip && TAX_ONLY.test(combinedBody)) {
    return {
      editId: "",
      messageIds: [anchor.id],
      prefill: {
        ...(name ? { passengerName: name } : {}),
        ...(phone ? { passengerPhone: phone } : {}),
      },
    }
  }

  return { editId: "", messageIds: parsedList.map((p) => p.msg.id), prefill }
}
