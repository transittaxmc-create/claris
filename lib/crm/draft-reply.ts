/**
 * Borrador de respuesta generado LOCALMENTE en la app (2026-11-28,
 * fallo A / punto 36 del inventario, confirmado en vivo por Miguel:
 * "Es el AI. No lo llenó. No hizo la sugerencia.").
 *
 * Los mensajes de la nube llegan SIN draft_reply y nadie de fuera
 * puede escribirlo (RLS por dueño: la bandeja solo la lee/escribe la
 * sesión de Miguel). La app compone la sugerencia en el teléfono, al
 * abrir el mensaje, con la MISMA extracción compartida del
 * auto-llenado (lib/crm/parse-message.ts):
 *
 * - Idioma = el del MENSAJE del cliente (regla reafirmada por Miguel
 *   el 2026-11-28: inglés→inglés, español→español; NUNCA por el nombre).
 * - Si el mensaje trae todo para reservar, el borrador CONFIRMA con
 *   los datos reales de ESE mensaje (nombre, ruta, fecha, hora, vuelo).
 * - Si falta información, el borrador pide SOLO lo que falta como un
 *   mini-formulario DENTRO del mismo texto (idea de Miguel: sin link,
 *   sin salir del hilo — el cliente lo llena y da reply).
 * - Sin precio salvo que el cliente lo haya pedido; sin nombre de
 *   compañía; firma solo "Miguel" (reglas de mensajes de Miguel).
 * - Nada de plantilla rígida: cada borrador se compone con los datos
 *   de ese mensaje y se lee como respuesta a ese cliente.
 *
 * El borrador generado es editable en el mismo textarea de siempre;
 * si un draft_reply real llega de la nube con la hoja abierta, manda
 * él — salvo que Miguel ya haya editado el texto (manda su texto).
 *
 * Cliente conocido (2026-11-28 ~20:22 EST): si el número de origen
 * coincide con una ficha, la hoja pasa `client` y el borrador usa
 * el nombre completo de la ficha; el mini-formulario pide el
 * apellido solo cuando el nombre no se conoce completo, y pide
 * confirmar que el teléfono de la ficha sigue siendo el correcto.
 */
import { parseMessageForReservation, type ParsedReservation } from "./parse-message"

export type DraftLang = "en" | "es"

const ES_MARKERS =
  /\b(hola|buenas|gracias|necesito|quiero|recogida|recoger|viaje|mañana|hoy|noche|tarde|por favor|favor|cu[aá]nto|cuesta|reserva|reservaci[oó]n|direcci[oó]n|pasajeros|personas|somos|soy|aeropuerto|vuelo|llegada|salida|calle|hasta|desde|domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado)\b|[áéíóúñ¡¿]/i
const EN_MARKERS =
  /\b(hello|hi|hey|thanks|thank you|please|need|want|ride|trip|pickup|pick up|tomorrow|today|tonight|passengers?|flight|airport|station|from|address|confirm|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i

/** Idioma del mensaje del cliente — el borrador responde en ESE idioma. */
export function detectMessageLanguage(body: string): DraftLang {
  const text = body || ""
  const es = (text.match(new RegExp(ES_MARKERS.source, "gi")) || []).length
  const en = (text.match(new RegExp(EN_MARKERS.source, "gi")) || []).length
  if (es === 0 && en === 0) return "en"
  return es > en ? "es" : "en"
}

export type MissingField = "pickup" | "dropoff" | "date" | "time" | "passengers"

/** Lo que falta para poder reservar — el mini-formulario pide SOLO esto. */
export function missingReservationFields(p: ParsedReservation): MissingField[] {
  const missing: MissingField[] = []
  if (!p.pickupAddress) missing.push("pickup")
  if (!p.dropoffAddress) missing.push("dropoff")
  if (!p.serviceDate) missing.push("date")
  if (!p.pickupTime) missing.push("time")
  if (!p.passengers) missing.push("passengers")
  return missing
}

function fmtTime(hhmm: string, lang: DraftLang): string {
  const [hRaw, mRaw] = (hhmm || "").split(":")
  const h = parseInt(hRaw, 10)
  if (Number.isNaN(h)) return hhmm
  const m = (mRaw || "00").padStart(2, "0")
  const ampm = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return lang === "es" ? `${h12}:${m} ${ampm}` : `${h12}:${m} ${ampm}`
}

function fmtDate(iso: string, lang: DraftLang, now: Date): string {
  if (!iso) return ""
  const [y, mo, d] = iso.split("-").map((n) => parseInt(n, 10))
  const date = new Date(y, (mo || 1) - 1, d || 1)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  if (date.getTime() === today.getTime()) return lang === "es" ? "hoy" : "today"
  if (date.getTime() === tomorrow.getTime()) return lang === "es" ? "mañana" : "tomorrow"
  return date.toLocaleDateString(lang === "es" ? "es-ES" : "en-US", { weekday: "long", month: "long", day: "numeric" })
}

const FIELD_LABEL: Record<DraftLang, Record<MissingField, string>> = {
  en: {
    pickup: "Pickup address:",
    dropoff: "Drop-off address:",
    date: "Date:",
    time: "Time:",
    passengers: "Passengers:",
  },
  es: {
    pickup: "Dirección de recogida:",
    dropoff: "Dirección de destino:",
    date: "Fecha:",
    time: "Hora:",
    passengers: "Pasajeros:",
  },
}

export function buildDraftReply(opts: {
  body: string
  fromName?: string
  parsed?: ParsedReservation
  now?: Date
  /** Cliente CONOCIDO (diseño de Miguel, 2026-11-28 ~20:22 EST): el
   *  número de origen coincidió con una ficha existente — el
   *  borrador usa su nombre completo de la ficha y, en el
   *  mini-formulario, pide confirmar que el teléfono sigue siendo
   *  el correcto. Sin cliente, el comportamiento es el de siempre. */
  client?: { name?: string; phone?: string } | null
}): string {
  const now = opts.now || new Date()
  const body = opts.body || ""
  const lang = detectMessageLanguage(body)
  const p = opts.parsed || parseMessageForReservation(body, now)
  const clientName = (opts.client?.name || "").trim()
  const fullName = clientName || (opts.fromName || "").trim() || p.senderName || ""
  // Nombre a pedir cuando NO se conoce completo: sin nombre →
  // nombre completo; un solo nombre ("José") → el apellido. Con la
  // ficha enlazada el nombre completo ya está en el sistema.
  const nameWords = fullName ? fullName.split(/\s+/).filter(Boolean).length : 0
  const nameAsk: "full" | "last" | null = clientName ? null : nameWords === 0 ? "full" : nameWords === 1 ? "last" : null
  const confirmPhone = (opts.client?.phone || "").trim()
  const first = fullName.split(/\s+/)[0] || ""
  const missing = missingReservationFields(p)
  const when = [p.serviceDate ? fmtDate(p.serviceDate, lang, now) : "", p.pickupTime ? fmtTime(p.pickupTime, lang) : ""]
    .filter(Boolean)
    .join(lang === "es" ? " a las " : " at ")
  const route =
    p.pickupAddress && p.dropoffAddress
      ? lang === "es"
        ? `de ${p.pickupAddress} a ${p.dropoffAddress}`
        : `from ${p.pickupAddress} to ${p.dropoffAddress}`
      : ""
  const flight = p.flightNumber
    ? lang === "es"
      ? ` (vuelo ${p.flightNumber}${p.airport ? `, ${p.airport}` : ""})`
      : ` (flight ${p.flightNumber}${p.airport ? `, ${p.airport}` : ""})`
    : ""
  const pax =
    p.passengers && p.passengers > 0
      ? lang === "es"
        ? `para ${p.passengers} ${p.passengers === 1 ? "pasajero" : "pasajeros"}`
        : `for ${p.passengers} ${p.passengers === 1 ? "passenger" : "passengers"}`
      : ""

  if (lang === "es") {
    const head = first ? `Hola ${first}, gracias por su mensaje.` : "Hola, gracias por su mensaje."
    if (missing.length === 0) {
      const detail = [when, route, pax].filter(Boolean).join(", ")
      return [
        `${head} Tengo su viaje: ${detail}${flight}.`,
        p.priceAsked
          ? "Sobre el precio: se lo confirmo enseguida en otro mensaje."
          : "Responda YES para confirmar, o me avisa por aquí mismo si algo cambia.",
        "Miguel",
      ].join("\n")
    }
    const lines = [
      ...(nameAsk === "full" ? ["Nombre completo:"] : nameAsk === "last" ? ["Apellido:"] : []),
      ...(confirmPhone ? [`Teléfono (confirme si ${confirmPhone} sigue siendo su número, o escriba el nuevo):`] : []),
      ...missing.map((f) => FIELD_LABEL.es[f]),
    ]
    return [
      `${head} Para hacer su reservación solo me faltan estos datos — puede llenarlos aquí mismo y responder este mensaje:`,
      ...lines,
      "¡Gracias!",
      "Miguel",
    ].join("\n")
  }

  const head = first ? `Hi ${first}, thank you for your message.` : "Hello, thank you for your message."
  if (missing.length === 0) {
    const detail = [when, route, pax].filter(Boolean).join(", ")
    return [
      `${head} I have your ride: ${detail}${flight}.`,
      p.priceAsked
        ? "About the price: I will confirm it for you right away in a separate message."
        : "Please reply YES to confirm, or let me know right here if anything changes.",
      "Miguel",
    ].join("\n")
  }
  const lines = [
    ...(nameAsk === "full" ? ["Full name:"] : nameAsk === "last" ? ["Last name:"] : []),
    ...(confirmPhone ? [`Phone (please confirm ${confirmPhone} is still your number, or write the new one):`] : []),
    ...missing.map((f) => FIELD_LABEL.en[f]),
  ]
  return [
    `${head} To set up your reservation I just need these details — you can fill them in right here and reply:`,
    ...lines,
    "Thank you!",
    "Miguel",
  ].join("\n")
}
