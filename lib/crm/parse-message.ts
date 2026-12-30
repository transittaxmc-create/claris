/**
 * Auto-llenado del formulario de reserva desde el texto de un mensaje
 * (sugerencia de Miguel, 2026-11-26): cuando un mensaje de la bandeja
 * trae la información del viaje, "Create reservation from this message"
 * PUEBLA el formulario con lo que el mensaje dice — recogida, destino,
 * fecha, hora, pasajeros y vuelo si aplica. Miguel verifica y corrige;
 * no vuelve a escribir lo que el cliente ya escribió.
 *
 * El parser es conservador: solo extrae lo que el texto dice con un
 * patrón claro. Lo que no se reconoce NO se inventa — el campo queda
 * vacío y el indicador de requeridos del formulario lo marca.
 */

export type ParsedReservation = {
  serviceDate?: string
  pickupTime?: string
  passengers?: number
  pickupAddress?: string
  dropoffAddress?: string
  pickupKind?: "standard" | "airport"
  airport?: string
  airline?: string
  flightNumber?: string
  flightDate?: string
  /** §302: horas del vuelo tal como las dijo el cliente (HH:MM 24h).
   *  No son la recogida; el formulario las pone en notas/campos de
   *  vuelo para que nada de lo que trae el mensaje se pierda. */
  flightDepartureTime?: string
  boardingTime?: string
  terminal?: string
  // Extracción compartida (2026-11-28, fallos A y B): el MISMO parser
  // alimenta el auto-llenado del formulario Y el borrador de respuesta
  // que la app genera localmente cuando draft_reply viene vacío.
  senderName?: string
  senderPhone?: string
  priceAsked?: boolean
}

const MONTHS: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
}
const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
}
const AIRLINE_NAMES: Record<string, string> = {
  AA: "American Airlines", DL: "Delta", UA: "United", B6: "JetBlue",
  WN: "Southwest", AS: "Alaska Airlines", NK: "Spirit", F9: "Frontier", HA: "Hawaiian",
}
const AIRPORT_CODES = ["JFK", "LGA", "EWR", "ISP", "BDL", "HPN", "HVN", "SWF"]

const MONTHS_ES: Record<string, number> = {
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5,
  julio: 6, agosto: 7, septiembre: 8, octubre: 9, noviembre: 10, diciembre: 11,
}
const WEEKDAYS_ES: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miércoles: 3, jueves: 4, viernes: 5, sábado: 6,
  miercoles: 3, sabado: 6,
}
/** Aeropuertos por NOMBRE (el cliente escribe "Newark Airport", no "EWR"). */
const AIRPORT_NAMES: Array<{ re: RegExp; code: string }> = [
  { re: /\bnewark\b/i, code: "EWR" },
  { re: /\b(?:jfk|kennedy)\b/i, code: "JFK" },
  { re: /\blaguardia\b/i, code: "LGA" },
  { re: /\bmacarthur\b/i, code: "ISP" },
  { re: /\bwestchester county\b/i, code: "HPN" },
]
const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
}
/** Palabras que NUNCA son parte de un nombre de remitente válido. */
const NAME_STOP = new Set([
  "here", "writing", "calling", "asking", "looking", "interested", "wondering",
  "espero", "quiero", "necesito",
])

function plausibleName(raw: string): string | undefined {
  const name = raw.replace(/[\s.,;:!¡¿?]+$/, "").trim()
  const words = name.split(/\s+/)
  if (words.length < 1 || words.length > 3) return undefined
  if (words.some((w) => NAME_STOP.has(w.toLowerCase()))) return undefined
  if (!/^[A-ZÁÉÍÓÚÑ]/.test(words[0])) return undefined
  return name
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** Personas tras un posesivo: "from my wife to …" es una frase
 *  social, no una dirección de recogida. */
const ROUTE_PERSON_NOUNS = new Set([
  "wife", "husband", "mother", "father", "mom", "dad", "sister", "brother",
  "friend", "friends", "daughter", "son", "family", "boss", "parents",
  "grandmother", "grandfather", "grandma", "grandpa", "kids", "children",
  "esposa", "esposo", "madre", "padre", "hermana", "hermano", "amigo",
  "amiga", "hija", "hijo", "familia", "jefe",
])
/** Verbos de acción social: si el lado "to …" EMPIEZA por uno, la
 *  frase es "… to celebrate / to meet …", no un destino. */
const ROUTE_ACTION_VERBS = new Set([
  "celebrate", "celebrating", "congratulate", "meet", "meeting", "see",
  "visit", "visiting", "attend", "join", "surprise", "pick", "drop",
  "celebrar", "conocer", "visitar",
])

/**
 * GUARDA DE RUTA (ronda Dixie, 2026-11-30): el patrón "from … to …"
 * corre PRIMERO y sin esta guarda una frase coloquial fijaba
 * recogida/destino con basura — "a gift from my wife to celebrate,
 * pick me up at JFK" dejaba pickup="my wife" y dropoff="celebrate",
 * y el patrón bueno ("pick me up at …") ya nunca tenía turno. La
 * guarda es conservadora, como todo el parser: solo rechaza la ruta
 * cuando una captura es DEMOSTRABLEMENTE no-un-lugar —
 *  1. alguna captura contiene la instrucción "pick me/us up";
 *  2. la recogida es posesivo + persona ("my wife", "mi esposa");
 *  3. el destino empieza por un verbo de acción social
 *     ("to celebrate", "to meet", "to visit"…).
 * Rechazada la ruta, los patrones específicos (etiquetas, "pick me
 * up", "recógeme", "llévame") siguen su turno normal.
 */
export function plausibleRoute(fromCap: string, toCap: string): boolean {
  const from = (fromCap || "").trim()
  const to = (toCap || "").trim()
  if (!from || !to) return false
  if (/\bpick (?:me|us) up\b/i.test(from) || /\bpick (?:me|us) up\b/i.test(to)) return false
  const poss = /^(?:my|his|her|their|our|mi|mis|su|sus)\s+([a-záéíóúñ]+)/i.exec(from)
  if (poss && ROUTE_PERSON_NOUNS.has(poss[1].toLowerCase())) return false
  const firstTo = to.toLowerCase().replace(/^[^a-záéíóúñ]+/, "").split(/\s+/)[0]
  if (ROUTE_ACTION_VERBS.has(firstTo)) return false
  return true
}

function cleanPlace(s: string): string {
  return s
    .replace(/\s+on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b.*$/i, "")
    .replace(/\s+(?:please|thank you|thanks|gracias)\b.*$/i, "")
    // Nada después de un "?" es parte de una dirección ("…to JFK
    // Airport? We are 3 passengers" dejaba el destino sucio).
    .replace(/\?[\s\S]*$/, "")
    .replace(/[\s.]+$/, "")
    .trim()
}

export function parseMessageForReservation(body: string, now = new Date()): ParsedReservation {
  const text = (body || "").replace(/\s+/g, " ").trim()
  const out: ParsedReservation = {}
  if (!text) return out

  // ---- Remitente: nombre y teléfono DENTRO del texto ----
  // Fallo B (2026-11-28): los mensajes de la nube llegan con fromName
  // vacío — el nombre vive solo en el cuerpo ("Hi, this is Laura
  // Bennett", "Hello, Daniel Okafor here", "Buenas, soy Roberto
  // Delgado"). Sin esto, el formulario nacía sin nombre ni cliente.
  // Apóstrofo en apellidos (2026-11-30): "Daniel O'Connor" es UN
  // apellido — sin ' y ’ en la clase, el parser cortaba el nombre en
  // "Daniel" y el banner acusaba un apellido faltante que no faltaba.
  // En la regex española el token admite además mayúscula tras el
  // apóstrofo ("D'Angelo"), como en la clase inglesa.
  const nameMatch =
    /\b(?:this is|my name is|i am|i'm)\s+([A-Z][a-zA-ZáéíóúñÁÉÍÓÚÑ'’]+(?:\s+[A-Z][a-zA-ZáéíóúñÁÉÍÓÚÑ'’]+){0,2})/.exec(text) ||
    /^[\s¡!]*(?:hello|hi|hey)?[\s,]*([A-Z][a-zA-ZáéíóúñÁÉÍÓÚÑ'’]+(?:\s+[A-Z][a-zA-ZáéíóúñÁÉÍÓÚÑ'’]+){0,2})\s+here\b/i.exec(text) ||
    /\b(?:soy|me llamo|habla)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ'’]+(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’]+)*(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’]+(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’]+)*){0,2})/.exec(text)
  if (nameMatch) out.senderName = plausibleName(nameMatch[1])
  const phoneMatch = /(\+?1[\s.\-]?)?(\(\d{3}\)|\d{3})[\s.\-]\d{3}[\s.\-]\d{4}\b/.exec(text)
  if (phoneMatch && !out.flightNumber) out.senderPhone = phoneMatch[0].trim()

  // ---- ¿El cliente PIDIÓ precio? (el borrador solo habla de precio si él lo pidió) ----
  if (/\bhow much\b|\bwhat(?:'s| is) (?:the )?(?:price|fare|cost)\b|cu[aá]nto (?:cuesta|sale|ser[ií]a)\b|\bprecio\b[^.]{0,30}\?/i.test(text)) {
    out.priceAsked = true
  }

  // ---- Pasajeros ----
  const pax =
    /\b(\d{1,2})\s*(?:passengers?|people|persons?|travelers?|pax|pasajeros)\b/i.exec(text) ||
    /\b(?:we are|party of|group of|somos)\s+(\d{1,2})\b/i.exec(text)
  if (pax) {
    const n = parseInt(pax[1], 10)
    if (n >= 1 && n <= 20) out.passengers = n
  }
  if (!out.passengers) {
    // En palabras: "one passenger", "somos dos", "we are three".
    const wp =
      /\b(one|two|three|four|five|six|seven|eight|uno|una|un|dos|tres|cuatro|cinco|seis|siete|ocho)\s+(?:passengers?|people|persons?|travelers?|pasajeros|personas)\b/i.exec(text) ||
      /\b(?:we are|somos)\s+(one|two|three|four|five|six|seven|eight|uno|dos|tres|cuatro|cinco|seis|siete|ocho)\b/i.exec(text)
    if (wp) out.passengers = WORD_NUMBERS[wp[1].toLowerCase()]
    else if (/\bjust me\b|\bsolo yo\b|\bvoy solo\b/i.test(text)) out.passengers = 1
  }

  // ---- Hora ----
  // §301 (caso Isabel, 2026-12-30): la hora del VUELO no es la hora
  // de recogida. «El vuelo sale a las 9:30 pm y comenzamos a bordar
  // a las 8:45pm» + «debo salir a las 5:00 pm» dejaba pickupTime
  // 21:30 (la primera hora del texto). Manda la hora atada a la
  // recogida/salida de casa; una hora atada a salida/embarque del
  // vuelo se salta, y si solo hay horas de vuelo no se inventa
  // recogida. Una llegada («flight lands 9:30») sí puede ser la
  // hora de recogida en el aeropuerto y se conserva.
  const to24 = (hh: string, mm: string | undefined, ap: string) => {
    let h = parseInt(hh, 10) % 12
    if (ap.toLowerCase() === "p") h += 12
    return `${String(h).padStart(2, "0")}:${mm || "00"}`
  }
  // La hora tras «instead of» es la VIEJA («Make it 6 AM pick up
  // (instead of 5:45AM)»): ese amarre se salta y manda la primera
  // hora que no sea de vuelo ni de «instead of».
  const pickupTiedAll = [
    ...text.matchAll(
      /\b(?:pick\s*(?:me|us|him|her|them)?\s*up|recogida|rec[oó]geme|recoger(?:me|nos)?|please come|come at|debo salir|tengo que salir|salgo|salir|leave|leaving|depart(?:ure)? from (?:home|the house))\b([^.;!\n]{0,40}?)\b(1[0-2]|0?[1-9])(?:[:.](\d{2}))?\s*([ap])\.?m\.?\b/gi,
    ),
  ]
  const pickupTied = pickupTiedAll.find((m) => !/\b(instead|en vez de|antes era)\b/i.test(m[1] || ""))
  if (pickupTied) {
    out.pickupTime = to24(pickupTied[2], pickupTied[3], pickupTied[4])
  }
  const ampmAll = [...text.matchAll(/\b(1[0-2]|0?[1-9])(?:[:.](\d{2}))?\s*([ap])\.?m\.?\b/gi)]
  const ampm = out.pickupTime
    ? null
    : ampmAll.find((m) => {
        const before = text.slice(Math.max(0, (m.index || 0) - 60), m.index || 0)
        return !/(?:\b(?:vuelo|flight)\b[^.;!\n]*\b(?:sale|departs?|departure|boarding|abordar|bordar|embarque)\b|\b(?:boarding|abordar|bordar|embarque|departs?|departure|sale el vuelo|salida del vuelo|instead of|en vez de)\b)[^.;!\n]*$/i.test(before)
      }) || null
  if (ampm) {
    out.pickupTime = to24(ampm[1], ampm[2], ampm[3])
  } else if (!out.pickupTime) {
    // Español sin am/pm: "a las 8 de la mañana / de la tarde / de la noche".
    const esTime = /\b(\d{1,2})(?::(\d{2}))?\s*de la (mañana|tarde|noche)\b/i.exec(text)
    if (esTime) {
      let h = parseInt(esTime[1], 10) % 12
      if (esTime[3].toLowerCase() !== "mañana") h += 12
      out.pickupTime = `${String(h).padStart(2, "0")}:${esTime[2] || "00"}`
    } else {
      // §301: sin am/pm pegado — si no, «9:30 pm» del vuelo se
      // recapturaba como hora 24h de recogida.
      const h24 = /\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]\.?m\.?\b)/i.exec(text)
      if (h24) out.pickupTime = `${String(parseInt(h24[1], 10)).padStart(2, "0")}:${h24[2]}`
    }
  }

  // ---- Fecha ----
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text)
  const monthName = /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i.exec(text)
  const monthNameEs = /\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:\s+de\s+(20\d{2}))?\b/i.exec(text)
  if (iso) {
    out.serviceDate = `${iso[1]}-${iso[2]}-${iso[3]}`
  } else if (monthName) {
    const month = MONTHS[monthName[1].toLowerCase()]
    const day = parseInt(monthName[2], 10)
    let year = monthName[3] ? parseInt(monthName[3], 10) : now.getFullYear()
    if (!monthName[3] && new Date(year, month, day) < today) year += 1
    out.serviceDate = dateKey(new Date(year, month, day))
  } else if (monthNameEs) {
    const month = MONTHS_ES[monthNameEs[2].toLowerCase()]
    const day = parseInt(monthNameEs[1], 10)
    let year = monthNameEs[3] ? parseInt(monthNameEs[3], 10) : now.getFullYear()
    if (!monthNameEs[3] && new Date(year, month, day) < today) year += 1
    out.serviceDate = dateKey(new Date(year, month, day))
  } else if (/\btomorrow\b|(?<!de la )(?<!por la )mañana\b/i.test(text)) {
    // "mañana" = tomorrow, pero "de la mañana" = in the morning (no es fecha).
    out.serviceDate = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1))
  } else if (/\b(?:today|tonight)\b|\bhoy\b|\besta noche\b/i.test(text)) {
    out.serviceDate = dateKey(today)
  } else {
    const wd = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(text)
    const wdEs = /\b(domingo|lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado)\b/i.exec(text)
    if (wd) {
      const target = WEEKDAYS[wd[1].toLowerCase()]
      const delta = (target - today.getDay() + 7) % 7
      out.serviceDate = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta))
    } else if (wdEs) {
      const target = WEEKDAYS_ES[wdEs[1].toLowerCase()]
      const delta = (target - today.getDay() + 7) % 7
      out.serviceDate = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta))
    }
  }

  // ---- Recogida / destino ----
  // La ruta genérica solo se acepta si pasa la guarda plausibleRoute
  // (frases coloquiales "from … to …" que no son una ruta quedan
  // fuera y los patrones específicos de abajo deciden).
  const fromTo = /\bfrom\s+(.+?)\s+to\s+(.+?)(?=(?:\s+at\s+\d)|[.,;!\n]|$)/i.exec(text)
  if (fromTo && plausibleRoute(fromTo[1], fromTo[2])) {
    out.pickupAddress = cleanPlace(fromTo[1]) || undefined
    out.dropoffAddress = cleanPlace(fromTo[2]) || undefined
  }
  if (!out.pickupAddress || !out.dropoffAddress) {
    // Español: "desde X hasta Y" (misma guarda).
    const desde = /\bdesde\s+(.+?)\s+hasta\s+(.+?)(?=(?:\s+a las\s+\d)|[.,;!\n]|$)/i.exec(text)
    if (desde && plausibleRoute(desde[1], desde[2])) {
      if (!out.pickupAddress) out.pickupAddress = cleanPlace(desde[1]) || undefined
      if (!out.dropoffAddress) out.dropoffAddress = cleanPlace(desde[2]) || undefined
    }
  }
  if (!out.pickupAddress || !out.dropoffAddress) {
    // Español (caso Tomás Herrera, 2026-11-30): "recogida en Penn
    // Station, Manhattan hasta 1120 Old Country Road, Westbury, NY
    // 11590" — la recogida y el destino van en la misma frase, sin
    // "desde" y sin etiqueta con dos puntos. La captura de la
    // recogida admite comas (ciudad) y se corta en el " hasta "; la
    // del destino admite comas (ciudad, estado, ZIP) y se corta en
    // fin de frase (punto seguido de espacio, ; ! o salto) o en una
    // coletilla de hora (" a las …"). Sin este patrón el banner
    // acusaba FALSAMENTE que faltaban recogida y destino.
    const recogidaEn = /\brecogida\s+en\s+(.+?)\s+hasta\s+(.+?)(?=(?:\s+a las\s+\d)|[;!\n]|(?:\.\s)|$)/i.exec(text)
    if (recogidaEn) {
      if (!out.pickupAddress) out.pickupAddress = cleanPlace(recogidaEn[1]) || undefined
      if (!out.dropoffAddress) out.dropoffAddress = cleanPlace(recogidaEn[2]) || undefined
    }
  }
  if (!out.pickupAddress) {
    const labeled = /(?:pickup|pick-up|pick up|recogida)\s*[:\-]\s*(.+?)(?=[.;!\n]|$)/i.exec(text)
    if (labeled) out.pickupAddress = cleanPlace(labeled[1]) || undefined
  }
  if (!out.pickupAddress) {
    // Llegada de aeropuerto: "pick me up at JFK Terminal 8 and take me to…"
    const at = /\bpick me up\s+(?:at|from)\s+(.+?)(?=(?:\s+and\s+take)|[.,;!\n]|$)/i.exec(text)
    if (at) out.pickupAddress = cleanPlace(at[1]) || undefined
  }
  if (!out.pickupAddress) {
    // §168 (texto real de Shah): "At 62 Riviera Drive South
    // Massapequa,NY Going to 1283 York Avenue" — recogida tras "at"
    // con número de calle, cortada en el "going to".
    const atAddr = /\bat\s+(\d{1,6}\s+[A-Za-z][^.;!]+?)(?=\s+(?:going to|headed to|to)\s+\d|[.;!]|$)/i.exec(text)
    if (atAddr) out.pickupAddress = cleanPlace(atAddr[1]) || undefined
  }
  if (!out.dropoffAddress) {
    const labeled = /(?:drop-?off|destination|destino)\s*[:\-]\s*(.+?)(?=[.;!\n]|$)/i.exec(text)
    if (labeled) out.dropoffAddress = cleanPlace(labeled[1]) || undefined
  }
  if (!out.dropoffAddress) {
    const takeMe = /\btake me to\s+(.+?)(?=[.;!\n]|$)/i.exec(text)
    if (takeMe) out.dropoffAddress = cleanPlace(takeMe[1]) || undefined
  }
  if (!out.pickupAddress) {
    // Español: "recógeme en X" / "me recogen en X".
    const recogeme = /\brec[oó]geme\s+(?:en|de)\s+(.+?)(?=[.;!\n]|$)/i.exec(text)
    if (recogeme) out.pickupAddress = cleanPlace(recogeme[1]) || undefined
  }
  if (!out.dropoffAddress) {
    // Fallo B: la forma de Daniel — "I need a car tomorrow at 5:30 AM
    // to Newark Airport, Terminal C" — sin "from": el destino va tras
    // el verbo del viaje. Solo se acepta si lo capturado NO empieza
    // por una hora (eso sería la hora, no un lugar).
    const rideTo = /\b(?:ride|car|trip|drive|go|going|head|heading|travel)\b[^.;!\n]{0,60}?\bto\s+(.+?)(?=(?:\s+at\s+\d)|[.;!\n]|$)/i.exec(text)
    if (rideTo) {
      const place = cleanPlace(rideTo[1])
      if (place && (!/^\d/.test(place) || /^\d{1,6}\s+[A-Za-z]/.test(place)) && !/^(?:at|on)\b/i.test(place)) out.dropoffAddress = place
    }
  }
  if (!out.dropoffAddress) {
    const llevame = /\bll[eé]vame\s+a\s+(.+?)(?=[.;!\n]|$)/i.exec(text)
    if (llevame) out.dropoffAddress = cleanPlace(llevame[1]) || undefined
  }

  // ---- Vuelo / aeropuerto ----
  const flight = /\b(AA|DL|UA|B6|WN|AS|NK|F9|HA)\s?-?(\d{1,4})\b/.exec(text)
  if (flight) {
    out.flightNumber = `${flight[1]} ${flight[2]}`
    out.airline = AIRLINE_NAMES[flight[1]] || ""
  } else {
    const nameOnly = /\b(American Airlines|Delta|United|JetBlue|Southwest|Spirit|Frontier)\b/i.exec(text)
    if (nameOnly) out.airline = nameOnly[1]
  }
  const airport = new RegExp(`\\b(${AIRPORT_CODES.join("|")})\\b`).exec(text)
  if (airport) out.airport = airport[1]
  if (!out.airport) {
    // Por nombre: "Newark Airport" fija el código aunque el cliente no
    // escriba EWR — el campo airport del formulario lo necesita.
    for (const a of AIRPORT_NAMES) {
      if (a.re.test(text)) {
        out.airport = a.code
        break
      }
    }
  }
  // §302: hora de salida y de abordaje del vuelo. Antes el parser
  // las saltaba (para no tomarlas como recogida) y se PERDÍAN: el
  // formulario manual nacía sin el vuelo que el cliente escribió.
  const flightDep = /\b(?:vuelo|flight)\b[^.;!\n]{0,40}?\b(?:sale|departs?|departure|salida)\b[^.;!\n]{0,30}?\b(1[0-2]|0?[1-9])(?:[:.](\d{2}))?\s*([ap])\.?m\.?\b/i.exec(text)
    || /\b(?:flight departure|salida del vuelo)\b[^.;!\n]{0,30}?\b(1[0-2]|0?[1-9])(?:[:.](\d{2}))?\s*([ap])\.?m\.?\b/i.exec(text)
  if (flightDep) out.flightDepartureTime = to24(flightDep[1], flightDep[2], flightDep[3])
  const boarding = /\b(?:boarding|abordar|bordar|embarque|abordaje)\b[^.;!\n]{0,30}?\b(1[0-2]|0?[1-9])(?:[:.](\d{2}))?\s*([ap])\.?m\.?\b/i.exec(text)
  if (boarding) out.boardingTime = to24(boarding[1], boarding[2], boarding[3])

  const terminal = /\bterminal\s+([A-Za-z0-9]+)\b/i.exec(text)
  if (terminal) out.terminal = terminal[1].toUpperCase()

  if (out.flightNumber && out.airport) {
    out.pickupKind = "airport"
    out.flightDate = out.serviceDate
    if (!out.pickupAddress) {
      out.pickupAddress = `${out.airport} Airport${out.terminal ? ` · Terminal ${out.terminal}` : ""}`
    }
  }

  // §287: una hora sola NUNCA es direccion. «Please come at 6 AM on
  // Monday» dejaba pickupAddress="6 AM" y la reservacion automatica
  // nacia con basura; se descarta y el campo queda vacio honesto.
  const timeOnly = /^\d{1,2}([:.]\d{2})?\s*(am|pm)?[.,;]?$/i
  if (out.pickupAddress && timeOnly.test(out.pickupAddress.trim())) out.pickupAddress = undefined
  if (out.dropoffAddress && timeOnly.test(out.dropoffAddress.trim())) out.dropoffAddress = undefined

  // §287: direccion de calle suelta en su propia linea, como la
  // escriben los clientes reales (Shah 2026-12-17: «Pick up at
  // 5:45 AM. 62,Riviera Drive South, Massapequa»). Sin etiqueta
  // "pickup:" y sin "from...to", ningun patron la recogia y la
  // reservacion nacia sin recogida. Solo se acepta con numero +
  // nombre + tipo de calle; la ciudad/estado que sigue se incluye.
  if (!out.pickupAddress) {
    // §301 (Isabel): «9 Stewards street Bay Shore,NY11706» — tipo de
    // calle en minúscula, ciudad sin coma delante y estado+ZIP
    // pegados. Sin esto la dirección suelta no se reconocía.
    const street =
      /\b(\d{1,6},?\s*[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,4}?\s+(?:Drive|drive|Street|street|St|st|Avenue|avenue|Ave|ave|Road|road|Rd|rd|Boulevard|boulevard|Blvd|blvd|Lane|lane|Ln|ln|Court|court|Ct|ct|Place|place|Pl|pl|Parkway|parkway|Pkwy|pkwy|Highway|highway|Hwy|hwy)\b(?:\s+(?:North|South|East|West))?(?:(?:\s*,\s*|\s+)[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?\s*,\s*[A-Z]{2}\s*\d{5}|(?:\s*,\s*[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?)?(?:\s*,\s*[A-Z]{2}\b)?(?:\s+\d{5})?))/.exec(text)
    if (street) {
      const candidate = cleanPlace(
        street[1].replace(/^(\d+),/, "$1 ").replace(/\s+(Mr|Mrs|Ms|Miss|Dr)\.?$/i, ""),
      )
      // La calle que ya es el destino no se recicla como recogida.
      if (candidate && candidate !== out.dropoffAddress) out.pickupAddress = candidate
    }
  }
  return out
}
