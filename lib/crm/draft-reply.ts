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
 *
 * §152 (2026-12-10, orden de Miguel): la sugerencia EVALÚA el
 * mensaje recibido — ya no es genérica. Antes, una plantilla
 * enlatada ganaba primero (el «Thanks» del mensaje de Mr. Shah
 * disparaba «you're welcome» aunque él pedía confirmar su recogida
 * del viernes 11 a las 10:30) y, si no, todo mensaje se trataba
 * como reserva nueva y salía el mini-formulario. Ahora la intención
 * manda: confirmar confirma ESA fecha y hora, cancelar cancela ESE
 * viaje, cambiar mueve a la hora nueva, precio responde sobre ESE
 * viaje — con los datos del mensaje y, si existe, de la reserva
 * enlazada/próxima del cliente. Nada se envía solo: Miguel edita y
 * aprueba en la misma caja de siempre.
 */
import { parseMessageForReservation, type ParsedReservation } from "./parse-message.ts"
import { formalGreeting, formalName } from "./formal-address.ts"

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

/** Fecha completa para confirmar/cancelar/cambiar: «tomorrow, Friday,
 *  December 11» — el cliente pidió confirmar ESE día, no un genérico. */
function fmtDateFull(iso: string, lang: DraftLang, now: Date): string {
  if (!iso) return ""
  const [y, mo, d] = iso.split("-").map((n) => parseInt(n, 10))
  const date = new Date(y, (mo || 1) - 1, d || 1)
  const full = date.toLocaleDateString(lang === "es" ? "es-ES" : "en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  })
  const rel = fmtDate(iso, lang, now)
  return rel === "today" || rel === "tomorrow" || rel === "hoy" || rel === "mañana"
    ? `${rel}, ${full}`
    : full
}

/** §288: nombre formal — «Mr. Shah»/«Mrs. Shah» si el título ya
 *  está guardado; si no, el nombre completo, nunca solo el primero. */
function greetingName(fullName: string): string {
  return formalName(fullName)
}

export type DraftIntent =
  | "confirm"
  | "cancel"
  | "change"
  | "price"
  | "where"
  | "eta"
  | "client_omw"
  | "gate"
  | "thanks"
  | "booking"
  | "pickup_time_change"

/**
 * Qué está pidiendo el cliente EN ESTE mensaje. El orden importa:
 * confirmar/cancelar/cambiar/precio ganan sobre un «thanks» suelto —
 * «Thanks, please confirm» es una confirmación, no un agradecimiento.
 */
export function detectDraftIntent(body: string, parsed?: ParsedReservation): DraftIntent {
  const t = ` ${(body || "").toLowerCase()} `
  if (/\b(cancel|cancelar|cancela|no longer need|don'?t need (?:the|a) (?:ride|trip|car)|ya no necesito|no necesito el viaje)\b/.test(t)) return "cancel"
  if (/\b(change|reschedule|move (?:it|the|my)|instead|new time|can we do|could we do|make it|cambiar|cambia|mover|reprogramar|mejor a las|en vez de)\b/.test(t)) return "change"
  if (/\b(please confirm|confirm|confirming|confirmation|reminder|are we still|still on|is it confirmed|confirmar|confirme|confirmado|recordatorio|recuerde|sigue en pie)\b/.test(t)) return "confirm"
  if (parsed?.priceAsked || /\b(how much|price|fare|cost|cu[aá]nto cuesta|cu[aá]nto sale|precio)\b/.test(t)) return "price"
  if (/\b(where are you|where r u|d[oó]nde est[aá]s|donde estas|your location|ubicaci[oó]n)\b/.test(t)) return "where"
  if (/\b(how long|how much longer|cu[aá]nto falta|cuanto falta|eta|cu[aá]nto tard)\b/.test(t)) return "eta"
  if (/\b(on my way|omw|voy para|ya voy|estoy saliendo|leaving now|coming down|bajando)\b/.test(t)) return "client_omw"
  if (/\b(gate|terminal|puerta|baggage|equipaje)\b/.test(t)) return "gate"
  // Dixie §192: «pick us up by 2.15 pm» es cambio de hora de
  // recogida, no reserva nueva: la sugerencia confirma ESA hora.
  if ((parsed?.pickupTime || parseMessageForReservation(body).pickupTime) && /\b(pick\s?up|pick\s+(me|us|him|her|them)\s+up|recogida|rec[oó]geme|recoger)\b/.test(t)) return "pickup_time_change"
  if (/\b(thank|thanks|gracias)\b/.test(t) && !/\b(pick ?up|ride|trip|airport|recogida|viaje|aeropuerto)\b/.test(t)) return "thanks"
  return "booking"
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
  /** §152: reserva enlazada o próxima del cliente, si existe — la
   *  sugerencia confirma/cancela/cambia ESE viaje con su fecha,
   *  hora y ruta reales. El precio solo se menciona si la reserva
   *  ya lo trae (fare > 0) y el cliente preguntó por precio. */
  /** §175: carril/función y tipos de adjunto — un audio/documento o
   *  una conversación de Taxes NO es una reserva nueva: la sugerencia
   *  responde a ESE contenido, nunca el mini-formulario genérico. */
  lane?: string
  fn?: string
  mediaTypes?: string[]
  reservation?: {
    serviceDate?: string
    pickupTime?: string
    pickupAddress?: string
    dropoffAddress?: string
    flightNumber?: string
    fare?: number
  } | null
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

  // §175 (Miguel 12:06–12:07 EST): «un genérico que hay. Eso no lo
  // quiero. Yo quiero que salga un mensaje propio al mensaje que hay
  // que retornar.» Audio/documento sin texto y conversación Taxes
  // sin señales de reserva: respuesta propia a ese contenido.
  const mediaTypes = opts.mediaTypes || []
  const isPlaceholder = /^\[(audio|image|video|document|sticker|revoke)\]$/i.test(body.trim()) || /^\[WhatsApp \w+ message\]$/i.test(body.trim())
  // §193 (Miguel 2026-12-11 16:46 EST): cuerpo vacío sin media = el
  // mensaje no llegó; NO se inventa sugerencia genérica (antes el
  // carril taxes citaba «» vacío). "" = la hoja avisa honesto.
  if (!body.trim() && mediaTypes.length === 0) return ""
  if (isPlaceholder && mediaTypes.length === 0) return ""
  if (isPlaceholder || mediaTypes.length > 0) {
    const kind = mediaTypes[0] || (body.match(/\[(\w+)\]/)?.[1] || "message").toLowerCase()
    if (lang === "es" || opts.fn === "taxes") {
      const what = kind === "audio" ? "su audio" : kind === "image" ? "su foto" : kind === "document" ? "su documento" : "su mensaje"
      return [`${formalGreeting("es", fullName, now)}. Gracias por su mensaje. Recibí ${what}. Lo reviso ahora y le respondo por aquí mismo.`, "Miguel"].join("\n")
    }
    const what = kind === "audio" ? "your audio message" : kind === "image" ? "your photo" : kind === "document" ? "your document" : "your message"
    return [`${formalGreeting("en", fullName, now)}. Thank you for your message. I received ${what}. I will review it now and reply right here.`, "Miguel"].join("\n")
  }
  const bookingSignals = !!(p.pickupAddress || p.dropoffAddress || p.serviceDate || p.pickupTime || p.flightNumber)
  if ((opts.fn === "taxes" || opts.lane === "wa_personal") && !bookingSignals && detectDraftIntent(body, p) === "booking") {
    const quote = body.trim().replace(/\s+/g, " ").slice(0, 90)
      if (lang === "es") return [`${formalGreeting("es", fullName, now)}. Gracias por su mensaje. Sobre lo que me escribió («${quote}»): lo reviso y le confirmo por aquí mismo.`, "Miguel"].join("\n")
    return [`${formalGreeting("en", fullName, now)}. Thank you for your message. About what you wrote ("${quote}"): I will check it and confirm right here.`, "Miguel"].join("\n")
  }

  // §152 — intención primero: la sugerencia responde a ESTE mensaje.
  // Datos efectivos: lo que el mensaje dice manda; la reserva del
  // cliente completa lo que el mensaje no repite.
  const intent = detectDraftIntent(body, p)
  if (intent !== "booking") {
    const res = opts.reservation || null
    const effDate = p.serviceDate || res?.serviceDate || ""
    const effTime = p.pickupTime || res?.pickupTime || ""
    const effPickup = p.pickupAddress || res?.pickupAddress || ""
    const effDropoff = p.dropoffAddress || res?.dropoffAddress || ""
    const effRoute =
      effPickup && effDropoff
        ? lang === "es"
          ? `de ${effPickup} a ${effDropoff}`
          : `from ${effPickup} to ${effDropoff}`
        : effPickup
          ? lang === "es"
            ? `en ${effPickup}`
            : `at ${effPickup}`
          : ""
    const whenFull = [
      effDate ? fmtDateFull(effDate, lang, now) : "",
      effTime ? fmtTime(effTime, lang) : "",
    ]
      .filter(Boolean)
      .join(lang === "es" ? " a las " : " at ")
    const greet = greetingName(fullName)
    const hour = now.getHours()
    if (lang === "es") {
      const hello = `${formalGreeting("es", fullName, now)}. Gracias por su mensaje.`
      const trip = [whenFull, effRoute].filter(Boolean).join(", ")
      switch (intent) {
        case "confirm":
          return [
            `${hello} Sí, le confirmo su recogida${trip ? ` ${trip}` : ""}. Ahí estaré.`,
            "Miguel",
          ].join("\n")
        case "cancel":
          return [
            `${hello} Entendido, cancelo su recogida${trip ? ` ${trip}` : ""}. Gracias por avisarme.`,
            "Miguel",
          ].join("\n")
        case "pickup_time_change":
          return [
            `${hello} Perfecto, le recojo hoy a las ${p.pickupTime ? fmtTime(p.pickupTime, lang) : ""}${effPickup ? ` en ${effPickup}` : ""}. Ahí estaré.`,
            "Miguel",
          ].join("\n")
        case "change": {
          const newWhen = [
            p.serviceDate ? fmtDateFull(p.serviceDate, lang, now) : effDate ? fmtDateFull(effDate, lang, now) : "",
            p.pickupTime ? fmtTime(p.pickupTime, lang) : "",
          ]
            .filter(Boolean)
            .join(" a las ")
          return p.pickupTime || p.serviceDate
            ? [
                `${hello} Claro, le muevo la recogida para ${newWhen}${effRoute ? `, ${effRoute}` : ""}. Queda confirmado así.`,
                "Miguel",
              ].join("\n")
            : [
                `${hello} Claro, ¿a qué hora quiere la recogida${whenFull ? ` en vez de ${whenFull}` : ""}? Me dice y lo dejo confirmado.`,
                "Miguel",
              ].join("\n")
        }
        case "price": {
          const fare = res?.fare && res.fare > 0 ? res.fare : 0
          return fare
            ? [
                `${hello} El precio de su viaje${trip ? ` ${trip}` : ""} es $${fare.toFixed(2)}.`,
                "Miguel",
              ].join("\n")
            : [
                `${hello} Le confirmo el precio de su viaje${trip ? ` ${trip}` : ""} enseguida por aquí mismo.`,
                "Miguel",
              ].join("\n")
        }
        case "where":
        case "eta":
          return [
            `${hello} Ya voy para allá${effTime ? ` para su recogida de las ${fmtTime(effTime, lang)}` : ""}.`,
            "Miguel",
          ].join("\n")
        case "client_omw":
          return [
            `${hello} Perfecto, le espero${effPickup ? ` en ${effPickup}` : " en la recogida"}.`,
            "Miguel",
          ].join("\n")
        case "gate": {
          const fl = p.flightNumber || res?.flightNumber || ""
          return [
            `${hello} Cuando aterrice${fl ? ` su vuelo ${fl}` : ""}, por favor dígame la terminal y la puerta y le busco ahí. Gracias.`,
            "Miguel",
          ].join("\n")
        }
        case "thanks":
          return [
            `${formalGreeting("es", fullName, now)}. Con gusto.${whenFull ? ` Nos vemos ${whenFull}.` : ""} Gracias.`,
            "Miguel",
          ].join("\n")
      }
    }
    const dayPart = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
    const hello = greet ? `${dayPart}, ${greet}. Thank you for your message.` : `${dayPart}. Thank you for your message.`
    const trip = [whenFull, effRoute].filter(Boolean).join(", ")
    switch (intent) {
      case "confirm":
        return [
          `${hello} Yes, I confirm your pickup${trip ? ` ${trip}` : ""}. See you then.`,
          "Miguel",
        ].join("\n")
      case "cancel":
        return [
          `${hello} Understood, I will cancel your pickup${trip ? ` ${trip}` : ""}. Thank you for letting me know.`,
          "Miguel",
        ].join("\n")
      case "pickup_time_change":
        return [
          `${hello} Perfect, I will pick you up today at ${p.pickupTime ? fmtTime(p.pickupTime, lang) : ""}${effPickup ? ` at ${effPickup}` : ""}. See you then.`,
          "Miguel",
        ].join("\n")
      case "change": {
        const newWhen = [
          p.serviceDate ? fmtDateFull(p.serviceDate, lang, now) : effDate ? fmtDateFull(effDate, lang, now) : "",
          p.pickupTime ? fmtTime(p.pickupTime, lang) : "",
        ]
          .filter(Boolean)
          .join(" at ")
        return p.pickupTime || p.serviceDate
          ? [
              `${hello} Of course, I will move your pickup to ${newWhen}${effRoute ? `, ${effRoute}` : ""}. Confirmed.`,
              "Miguel",
            ].join("\n")
          : [
              `${hello} Of course — what time would you like the pickup${whenFull ? ` instead of ${whenFull}` : ""}? Please let me know and I will confirm it. Thank you.`,
              "Miguel",
            ].join("\n")
      }
      case "price": {
        const fare = res?.fare && res.fare > 0 ? res.fare : 0
        return fare
          ? [`${hello} The price for your trip${trip ? ` ${trip}` : ""} is $${fare.toFixed(2)}.`, "Miguel"].join("\n")
          : [
              `${hello} I'll confirm the price for your trip${trip ? ` ${trip}` : ""} right away, right here.`,
              "Miguel",
            ].join("\n")
      }
      case "where":
      case "eta":
        return [
          `${hello} I am on my way${effTime ? ` for your ${fmtTime(effTime, lang)} pickup` : ""}.`,
          "Miguel",
        ].join("\n")
      case "client_omw":
        return [
          `${hello} Perfect, I will be waiting${effPickup ? ` at ${effPickup}` : " at the pickup"}.`,
          "Miguel",
        ].join("\n")
      case "gate": {
        const fl = p.flightNumber || res?.flightNumber || ""
        return [
          `${hello} When you land${fl ? ` on flight ${fl}` : ""}, please tell me the terminal and gate and I will meet you there. Thank you.`,
          "Miguel",
        ].join("\n")
      }
      case "thanks":
        return [
          `${formalGreeting("en", fullName, now)}. You are welcome.${whenFull ? ` See you ${whenFull}.` : ""} Thank you.`,
          "Miguel",
        ].join("\n")
    }
  }

  if (lang === "es") {
    const head = `${formalGreeting("es", fullName, now)}. Gracias por su mensaje.`
    if (missing.length === 0) {
      const detail = [when, route, pax].filter(Boolean).join(", ")
      return [
        `${head} Tengo su viaje: ${detail}${flight}.`,
        p.priceAsked
          ? "Sobre el precio: se lo confirmo enseguida en otro mensaje."
          : "Por favor responda YES para confirmar, o me avisa por aquí mismo si algo cambia. Gracias.",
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

  const head = `${formalGreeting("en", fullName, now)}. Thank you for your message.`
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
