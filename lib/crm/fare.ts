/**
 * Precio sugerido del viaje — puerto del estudio de parámetros del
 * prototipo (2026-11-28). SOLO para los ojos de Miguel: el cliente
 * nunca ve este cálculo.
 *
 * Fórmula TLC partida en la línea de NYC ($1.283/$1.757 por milla,
 * $0.681/$0.725 por minuto) × multiplicador de banda hora×día sobre el
 * subtotal + fijos: peajes a precio descontado E-ZPass, fee Port
 * Authority $3.50 recogida + $3.50 dejada (JFK/LGA/EWR), congestión
 * $2.75 + CRZ $0.75 si toca Manhattan, parada extra +$15, espera
 * $1/min tras la gracia (30 min recogida de aeropuerto, 15 punto a
 * punto). Mínimo local $25 · redondeo a $5.
 *
 * BANDA POR DÍA Y HORA DEL SERVICIO (calibración de Santi aprobada
 * por Miguel, 2026-11-30; investigación en
 * investigacion-precios-en-vivo-2026-11-30.md): ninguna base publica
 * precio en vivo por web — el sugerido es un ESTIMADO ESTADÍSTICO
 * por día/hora, y el panel lo etiqueta así, nunca como precio de
 * mercado en vivo. Cada banda trae DOS factores: el CENTRO modelado
 * (la señal de los modelos por hora: rush AM de aeropuerto ≈ ×1.0,
 * pico PM ≈ ×1.15, madrugada ≈ ×0.9 con escasez, noche tarde
 * ≈ ×0.8) — ese es el sugerido — y la BANDA ALTA con los factores
 * propios de Miguel (AM ×1.2–1.5, PM ×1.3–1.8), que solo aparecen
 * con surge real: el desglose muestra el rango centro–alto. El
 * chequeo en vivo, caso por caso, es la capa operativa de Amani al
 * entrar cada reserva — NO vive en esta fórmula ni se simula aquí.
 * Si la reserva aún no trae fecha/hora, la banda se calcula con la
 * hora ACTUAL y el cálculo lo declara (bandFromNow) para que el
 * panel lo diga: el estimado se ajusta al fijar la hora del servicio.
 *
 * Distancia/tiempo: tabla de rutas del estudio — ESTIMADO (no hay mapas
 * en vivo). La tarifa preferencial del cliente manda sobre todo
 * parámetro, y su equivalente proporcional se deriva del ancla con la
 * misma fórmula (ancla × fórmula de esta ruta ÷ fórmula de la ruta
 * ancla, a $5) — la lógica con la que Miguel derivó los $55 de JFK de
 * los $90 de Manhattan de Mr. Shah.
 */
import { parseTimeParts } from "@/components/copiloto/crm/helpers"

export type FareForm = {
  pickupKind?: string
  airport?: string
  pickupAddress?: string
  dropoffAddress?: string
  stopAddress?: string
  serviceDate?: string
  pickupTime?: string
  waitMinutes?: string | number
  /** Ruta real TomTom (§208): millas/minutos medidos, no tabla. */
  routeMi?: number
  routeMins?: number
}

export function zoneOf(text?: string): string {
  const s = " " + String(text || "").toLowerCase() + " "
  if (/ jfk |kennedy/.test(s)) return "jfk"
  if (/ lga |laguardia|la guardia/.test(s)) return "lga"
  if (/ ewr |newark airport/.test(s)) return "ewr"
  if (/macarthur| isp /.test(s)) return "isp"
  if (/manhattan|midtown|penn station|times square|wall street|harlem|inwood|washington heights|york ave|lexington ave|park ave|madison ave|fifth ave|5th ave|amsterdam ave|columbus ave|riverside dr|west end ave|central park|\b10[0-2]\d\d\b/.test(s)) return "manhattan"
  if (/staten island|st\. george|tottenville/.test(s)) return "staten"
  if (/bronx|riverdale|fordham/.test(s)) return "bronx"
  if (/brooklyn|williamsburg|bushwick|park slope|bay ridge|flatbush|brownsville/.test(s)) return "brooklyn"
  if (/stamford|greenwich|norwalk|darien|westport|new canaan|connecticut|\bct\b/.test(s)) return "ct"
  if (/white plains|yonkers|new rochelle|scarsdale|westchester|\brye\b|mamaroneck/.test(s)) return "westchester"
  if (/riverhead|hampton|montauk|sag harbor|greenport|southold|shelter island|westhampton/.test(s)) return "eastend"
  if (/massapequa|hicksville|nassau|freeport|hempstead|mineola|levittown|farmingdale|bethpage|plainview|syosset|garden city|oceanside|baldwin|valley stream|lynbrook|rockville|long beach|glen cove|oyster bay|seaford|wantagh|bellmore|merrick|east meadow|uniondale|westbury|jericho|woodbury|melville/.test(s)) return "nassau"
  if (/huntington|babylon|smithtown|brookhaven|patchogue|bay shore|deer park|commack|hauppauge|ronkonkoma|lake grove|centereach|selden|medford|islip|brentwood|lindenhurst|amityville|copiague/.test(s)) return "suffolk"
  if (/astoria|queens|long island city| lic |jackson heights|flushing|jamaica|forest hills|sunnyside|woodside|elmhurst|corona|rego park|bayside|whitestone|college point|far rockaway|gantry|ridgewood|maspeth|middle village|glendale|ozone park|richmond hill|kew gardens|mount sinai/.test(s)) return "queens"
  if (/new jersey|jersey city|hoboken|elizabeth|newark/.test(s)) return "nj"
  return "other"
}

/* [millas in, millas out, min in, min out, peajes E-ZPass] — estudio §3/§5 */
export const ROUTE_EST: Record<string, [number, number, number, number, number]> = {
  "nassau>jfk": [7, 18, 20, 30, 0], "jfk>nassau": [7, 18, 20, 30, 0],
  "nassau>lga": [13, 19, 25, 30, 0], "lga>nassau": [13, 19, 25, 30, 0],
  "nassau>manhattan": [20, 18, 50, 25, 14.92], "manhattan>nassau": [20, 18, 50, 25, 14.92],
  "manhattan>jfk": [17, 0, 55, 0, 7.46], "jfk>manhattan": [17, 0, 55, 0, 7.46],
  "manhattan>lga": [10, 0, 30, 0, 7.46], "lga>manhattan": [10, 0, 30, 0, 7.46],
  "ewr>manhattan": [7, 9, 25, 20, 16.79], "manhattan>ewr": [7, 9, 25, 20, 19.79],
  "nassau>ewr": [22, 33, 35, 45, 20.92], "ewr>nassau": [22, 33, 35, 45, 20.92],
  "nassau>nassau": [0, 10, 0, 20, 0], "nassau>suffolk": [0, 18, 0, 35, 0], "suffolk>nassau": [0, 18, 0, 35, 0],
  "nassau>isp": [0, 30, 0, 45, 0], "isp>nassau": [0, 30, 0, 45, 0],
  "queens>lga": [8, 0, 20, 0, 0], "lga>queens": [8, 0, 20, 0, 0],
  "queens>queens": [3, 0, 12, 0, 0], "queens>jfk": [10, 0, 25, 0, 0], "jfk>queens": [10, 0, 25, 0, 0],
  "queens>manhattan": [8, 0, 30, 0, 0], "manhattan>queens": [8, 0, 30, 0, 0],
  "manhattan>manhattan": [3, 0, 15, 0, 0], "queens>nassau": [5, 15, 15, 25, 0], "nassau>queens": [5, 15, 15, 25, 0],
  "suffolk>suffolk": [0, 25, 0, 45, 0], "queens>suffolk": [5, 25, 15, 40, 0], "suffolk>queens": [5, 25, 15, 40, 0],
  "brooklyn>brooklyn": [4, 0, 18, 0, 0], "brooklyn>manhattan": [8, 0, 35, 0, 0], "manhattan>brooklyn": [8, 0, 35, 0, 0],
  "brooklyn>jfk": [12, 0, 30, 0, 0], "jfk>brooklyn": [12, 0, 30, 0, 0],
  "brooklyn>lga": [10, 0, 30, 0, 0], "lga>brooklyn": [10, 0, 30, 0, 0],
  "brooklyn>queens": [8, 0, 25, 0, 0], "queens>brooklyn": [8, 0, 25, 0, 0],
  "brooklyn>nassau": [8, 18, 20, 30, 0], "nassau>brooklyn": [8, 18, 20, 30, 0],
  "bronx>bronx": [5, 0, 18, 0, 0], "bronx>manhattan": [8, 0, 30, 0, 0], "manhattan>bronx": [8, 0, 30, 0, 0],
  "bronx>lga": [6, 0, 20, 0, 0], "lga>bronx": [6, 0, 20, 0, 0],
  "bronx>jfk": [8, 18, 25, 40, 7.46], "jfk>bronx": [8, 18, 25, 40, 7.46],
  "staten>staten": [6, 0, 18, 0, 0],
  "staten>brooklyn": [6, 6, 20, 20, 7.46], "brooklyn>staten": [6, 6, 20, 20, 7.46],
  "staten>manhattan": [8, 8, 25, 25, 7.46], "manhattan>staten": [8, 8, 25, 25, 7.46],
  "staten>jfk": [10, 15, 25, 35, 7.46], "jfk>staten": [10, 15, 25, 35, 7.46],
  "nassau>eastend": [0, 70, 0, 100, 0], "eastend>nassau": [0, 70, 0, 100, 0],
  "suffolk>eastend": [0, 40, 0, 55, 0], "eastend>suffolk": [0, 40, 0, 55, 0],
  "eastend>eastend": [0, 25, 0, 40, 0],
  "eastend>jfk": [0, 75, 0, 110, 0], "jfk>eastend": [0, 75, 0, 110, 0],
  "eastend>lga": [0, 80, 0, 120, 0], "lga>eastend": [0, 80, 0, 120, 0],
  "eastend>manhattan": [0, 90, 0, 130, 14.92], "manhattan>eastend": [0, 90, 0, 130, 14.92],
  "ct>manhattan": [10, 35, 25, 55, 14.92], "manhattan>ct": [10, 35, 25, 55, 14.92],
  "westchester>manhattan": [10, 15, 25, 30, 7.46], "manhattan>westchester": [10, 15, 25, 30, 7.46],
  "westchester>lga": [8, 12, 20, 25, 7.46], "lga>westchester": [8, 12, 20, 25, 7.46],
}

export function routeEst(a: string, b: string): [number, number, number, number, number] {
  if (ROUTE_EST[a + ">" + b]) return ROUTE_EST[a + ">" + b]
  const AP = ["jfk", "lga", "ewr", "isp"]
  if (AP.includes(b) && a === "nassau") return ROUTE_EST["nassau>jfk"]
  if (AP.includes(a) && b === "nassau") return ROUTE_EST["jfk>nassau"]
  if (AP.includes(b) && a === "manhattan") return ROUTE_EST["manhattan>jfk"]
  if (AP.includes(a) && b === "manhattan") return ROUTE_EST["jfk>manhattan"]
  if (AP.includes(a) || AP.includes(b)) return [10, 10, 25, 25, 0]
  const CITY = ["queens", "brooklyn", "bronx", "manhattan", "staten"]
  if (CITY.includes(a) && CITY.includes(b)) return [8, 0, 30, 0, 0]
  if (a === "eastend" || b === "eastend") return [0, 70, 0, 100, 0]
  if (a === "ct" || b === "ct" || a === "westchester" || b === "westchester") return [10, 30, 25, 45, 7.46]
  return [0, 20, 15, 30, 0]
}

/** Banda por día y hora DEL SERVICIO: `mult` = centro modelado
 *  (el sugerido) y `high` = banda alta con los factores de Miguel
 *  (calibración de Santi, 2026-11-30 — ver la nota de cabecera).
 *  `scarce` marca las horas de madrugada con pocos carros: el
 *  estimado modelado baja, pero el precio real puede invertirse
 *  por escasez, y el panel lo avisa. */
export type FareBand = { mult: number; high: number; name: string; scarce?: boolean }

export function bandFor(dateStr?: string, timeStr?: string): FareBand | null {
  if (!dateStr || !timeStr) return null
  const dow = new Date(dateStr + "T12:00:00").getDay()
  // P2-07: parseTimeParts resuelve AM/PM y 24 h — "9:34 PM" y "21:34"
  // dan la MISMA banda (antes el split(":") ignoraba el PM y las
  // recogidas de noche se cotizaban como mañana).
  const tp = parseTimeParts(timeStr)
  const parts = timeStr.split(":")
  const mins = tp ? tp.h * 60 + tp.m : (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0)
  const wknd = dow === 0 || dow === 6
  if (mins < 240) return { mult: 0.9, high: 1.0, name: "Overnight", scarce: true }
  if (mins < 420) return { mult: 0.9, high: 1.1, name: "Early morning", scarce: true }
  if (mins < 600) return wknd ? { mult: 1.0, high: 1.2, name: "Morning" } : { mult: 1.0, high: 1.35, name: "AM rush" }
  if (mins < 900) return { mult: 1.0, high: 1.0, name: wknd ? "Weekend midday" : "Off-peak" }
  if (mins < 1140) return wknd ? { mult: 1.05, high: 1.3, name: "Weekend afternoon" } : { mult: 1.15, high: 1.55, name: "PM peak" }
  if (mins < 1260) return { mult: 0.95, high: 1.15, name: "Evening" }
  return { mult: 0.8, high: 1.0, name: "Late night" }
}

/** Fecha/hora ACTUAL del aparato en el formato del formulario —
 *  respaldo declarado (bandFromNow) cuando la reserva aún no trae
 *  fecha/hora del servicio. */
function nowDateStr(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
function nowTimeStr(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, "0")
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}

export type FareCalc = {
  za: string
  zb: string
  mi: number
  mins: number
  subtotal: number
  band: FareBand
  adj: number
  tolls: number
  airportFee: number
  congestion: number
  stopFee: number
  waitMin: number
  grace: number
  waitFee: number
  minApplied: boolean
  total: number
  /** Tiempo y millas con la banda en ×1, ya con peajes y redondeo. */
  floor: number
  /** Total con el factor de banda ALTA (los factores de Miguel):
   *  el techo del rango que el desglose muestra junto al sugerido. */
  totalHigh: number
  /** true si la reserva no traía fecha/hora y la banda salió de la
   *  hora actual — el panel lo declara, no lo esconde. */
  bandFromNow: boolean
  /** "taxi" = reglas TLC de la ciudad (cinco condados y aeropuertos).
   *  "zone" = tiempo y millas de Long Island y de afuera.
   *  Las apps no entran en ninguno de los dos. */
  basis: "taxi" | "zone"
}

export function calcPrice(f: FareForm): FareCalc {
  const za = f.pickupKind === "airport" && f.airport ? zoneOf(f.airport) : zoneOf(f.pickupAddress)
  const zb = zoneOf(f.dropoffAddress)
  const est = routeEst(za, zb)
  let miIn = est[0], miOut = est[1], minIn = est[2], minOut = est[3]
  const tolls = est[4]
  // §208 ruta real TomTom: millas/minutos medidos reemplazan la
  // tabla, repartidos in/out en la proporción de la zona.
  const realMi = Number(f.routeMi) || 0
  const realMins = Number(f.routeMins) || 0
  if (realMi > 0 && realMins > 0) {
    const estMi = miIn + miOut, estMin = minIn + minOut
    const inShareMi = estMi > 0 ? miIn / estMi : 0.5
    const inShareMin = estMin > 0 ? minIn / estMin : 0.5
    miIn = realMi * inShareMi; miOut = realMi - miIn
    minIn = realMins * inShareMin; minOut = realMins - minIn
  }
  const extraMinOut = za === "manhattan" && zb === "ewr" ? 30 : 0 // regreso vacío monetizado (estudio ruta 7)
  const subtotal = miIn * 1.283 + miOut * 1.757 + minIn * 0.681 + (minOut + extraMinOut) * 0.725
  // La banda manda la hora DEL SERVICIO; sin fecha/hora en la
  // reserva se usa la hora actual y queda declarado (bandFromNow).
  const serviceBand = bandFor(f.serviceDate, f.pickupTime)
  const bandFromNow = !serviceBand
  const band = serviceBand || bandFor(nowDateStr(), nowTimeStr()) || { mult: 1, high: 1, name: "Off-peak" }
  const pricedMult = Math.max(1, band.mult)
  const adj = subtotal * pricedMult
  const PA = ["jfk", "lga", "ewr"]
  const airportFee = (PA.includes(za) ? 3.5 : 0) + (PA.includes(zb) ? 3.5 : 0)
  const congestion = za === "manhattan" || zb === "manhattan" ? 3.5 : 0
  const stopFee = String(f.stopAddress || "").trim() ? 15 : 0
  const waitMin = parseInt(String(f.waitMinutes ?? ""), 10) || 0
  const grace = PA.includes(za) ? 30 : 15
  const waitFee = Math.max(0, waitMin - grace) * 1
  const airportTrip = PA.includes(za) || PA.includes(zb) || za === "isp" || zb === "isp"
  const fixedFees = tolls + airportFee + congestion + stopFee + waitFee
  const totalFor = (mult: number): number => {
    let t = subtotal * mult + fixedFees
    if (!airportTrip && t < 25) t = 25
    return Math.round(t / 5) * 5
  }
  const minApplied = !airportTrip && adj + fixedFees < 25
  const BORO = ["manhattan", "brooklyn", "bronx", "queens", "staten"]
  const inCity = (z: string) => BORO.includes(z) || z === "jfk" || z === "lga"
  const taxiTrip = (inCity(za) && inCity(zb)) || ((za === "ewr" || zb === "ewr") && (inCity(za) || inCity(zb)))
  const taxi = taxiTrip ? taxiFare({
    miles: miIn + miOut,
    mins: minIn + minOut + extraMinOut,
    za, zb, tolls, stopFee, waitFee,
    northManhattan: /harlem|inwood|washington heights/.test(`${f.pickupAddress} ${f.dropoffAddress}`.toLowerCase()),
    weekday: isWeekday(f.serviceDate),
    hourMin: hourMinOf(f.serviceDate, f.pickupTime),
  }) : null
  return {
    za, zb, mi: miIn + miOut, mins: minIn + minOut, subtotal, band, adj, tolls,
    airportFee: taxi ? taxi.airportFee : airportFee,
    congestion: taxi ? taxi.congestion : congestion,
    stopFee, waitMin, grace, waitFee, minApplied,
    total: taxi ? taxi.total : totalFor(pricedMult),
    floor: taxi ? taxi.total : totalFor(1),
    totalHigh: taxi ? taxi.total : totalFor(Math.max(band.high, pricedMult)),
    bandFromNow,
    basis: taxi ? "taxi" : "zone",
  }
}

/** Reglas del taxi de la TLC para un viaje dentro de la ciudad.
 *  El medidor es milla O minuto, nunca los dos a la vez. JFK–Manhattan
 *  es la tarifa plana de $70. No es el precio de una app. */
function taxiFare(a: {
  miles: number
  mins: number
  za: string
  zb: string
  tolls: number
  stopFee: number
  waitFee: number
  northManhattan: boolean
  weekday: boolean
  hourMin: number
}): { total: number; airportFee: number; congestion: number } {
  const jfkManhattan = (a.za === "jfk" && a.zb === "manhattan") || (a.za === "manhattan" && a.zb === "jfk")
  const meter = jfkManhattan ? 70 : 3 + Math.max(a.miles * 3.5, a.mins * 0.7)
  const rush = a.weekday && a.hourMin >= 16 * 60 && a.hourMin < 20 * 60
  const night = a.hourMin >= 20 * 60 || a.hourMin < 6 * 60
  const rushFee = rush ? (jfkManhattan ? 5 : 2.5) : 0
  const nightFee = !jfkManhattan && night ? 1 : 0
  const lgaFee = a.za === "lga" || a.zb === "lga" ? 5 : 0
  const ewrFee = a.za === "ewr" || a.zb === "ewr" ? 20 : 0
  const airportFee = (a.za === "jfk" || a.za === "lga" ? 2 : 0)
  const congestion = (a.za === "manhattan" || a.zb === "manhattan") && !a.northManhattan ? 3.25 : 0
  const total = Math.round((meter + 0.5 + 1 + rushFee + nightFee + lgaFee + ewrFee + airportFee + congestion + a.tolls + a.stopFee + a.waitFee) * 100) / 100
  return { total, airportFee, congestion }
}

function hourMinOf(dateStr?: string, timeStr?: string): number {
  void dateStr
  const m = /^(\d{1,2}):(\d{2})/.exec((timeStr || "").trim())
  if (m) return Number(m[1]) * 60 + Number(m[2])
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

function isWeekday(dateStr?: string): boolean {
  const s = (dateStr || "").trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const day = new Date(`${s}T12:00:00`).getDay()
    return day !== 0 && day !== 6
  }
  const d = new Date().getDay()
  return d !== 0 && d !== 6
}

function sfSegZone(seg: string): string | null {
  const k = String(seg || "").toLowerCase()
  if (k.includes("jfk")) return "jfk"
  if (k.includes("lga") || k.includes("laguardia")) return "lga"
  if (k.includes("ewr") || k.includes("newark")) return "ewr"
  if (k.includes("manhattan") || k.includes("midtown")) return "manhattan"
  return null
}

export type SpecialFareHit = { price: number; seg: string }

/** Tarifa preferencial que cubre ESTA ruta (el segmento nombra la zona). */
export function specialFareMatch(
  client: { specialFare?: string } | null | undefined,
  za: string,
  zb: string,
): SpecialFareHit | null {
  if (!client || !client.specialFare) return null
  const zones = [za, zb]
  const segs = String(client.specialFare).split(/[/·,;]/)
  for (const seg of segs) {
    const m = seg.match(/\$\s*(\d+(?:\.\d+)?)/)
    if (!m) continue
    const z = sfSegZone(seg)
    if (z && zones.includes(z)) return { price: parseFloat(m[1]), seg: seg.trim() }
  }
  return null
}

/** Precio por fórmula de una ruta entre dos zonas con los parámetros
 *  existentes y la misma fecha/hora del formulario, sin parada ni
 *  espera. Null si la ruta no sale de la tabla. */
export function formulaForZones(f: FareForm, z1: string, z2: string): number | null {
  if (!ROUTE_EST[z1 + ">" + z2] && !ROUTE_EST[z2 + ">" + z1]) return null
  const ZTXT: Record<string, string> = {
    jfk: "JFK", lga: "LaGuardia", ewr: "Newark Airport", isp: "MacArthur Airport",
    manhattan: "Manhattan", nassau: "Massapequa", suffolk: "Huntington", eastend: "Riverhead",
    queens: "Astoria", brooklyn: "Brooklyn", bronx: "Bronx", staten: "Staten Island",
    ct: "Stamford", westchester: "White Plains", nj: "New Jersey", other: "",
  }
  const sf2: FareForm = { ...f, pickupKind: "address", airport: "", pickupAddress: ZTXT[z1] || "", dropoffAddress: ZTXT[z2] || "", stopAddress: "", waitMinutes: "" }
  const r = calcPrice(sf2)
  return r.za === z1 && r.zb === z2 && r.total > 0 ? r.total : null
}

/** Compara la tarifa propia con lo que muestran Uber, Lyft, Empower
 *  y throo. Esas apps no publican un precio que esta app pueda leer:
 *  los números los anota Miguel en el momento. Se cobra el menor entre
 *  la fórmula y la calle, nunca bajo $25, cerrado a $5. */
export function streetFare(
  zone: number,
  quotes: Array<number | null | undefined>,
  floor = 25,
): { low: number; charge: number; underFloor: boolean } | null {
  const nums = quotes.map((n) => Number(n) || 0).filter((n) => n > 0)
  if (!nums.length || !(zone > 0)) return null
  const low = Math.min(...nums)
  const min = Math.max(25, floor)
  const raw = Math.min(zone, low)
  const charge = Math.max(min, Math.round(raw / 5) * 5)
  return { low, charge, underFloor: low + 0.001 < min }
}

type SpecialFareProp = {
  anchorPrice: number
  anchorSeg: string
  anchorZone: string
  anchorLabel: string
  anchorFormula: number
  prop: number
}

const SF_ZONE_LABEL: Record<string, string> = { manhattan: "Manhattan", jfk: "JFK", lga: "LaGuardia", ewr: "Newark (EWR)" }

/** Equivalente proporcional de la tarifa preferencial ancla del cliente
 *  para esta ruta. Solo si ambas fórmulas salen de los parámetros
 *  existentes; si no, null y no se muestra nada (nada inventado). */
export function specialFareProp(
  client: { specialFare?: string } | null | undefined,
  f: FareForm,
  p: FareCalc,
): SpecialFareProp | null {
  if (!client || !client.specialFare || !(p.total > 0)) return null
  const HUBS = ["jfk", "lga", "ewr", "isp", "manhattan"]
  const segs = String(client.specialFare).split(/[/·,;]/)
  for (const seg of segs) {
    const m = seg.match(/\$\s*(\d+(?:\.\d+)?)/)
    if (!m) continue
    const az = sfSegZone(seg)
    if (!az) continue
    if (az === p.za || az === p.zb) continue // esa ruta ya la cubre specialFareMatch
    const anchorPrice = parseFloat(m[1])
    if (!(anchorPrice > 0)) continue
    let z1: string, z2: string
    if (!HUBS.includes(p.za) && HUBS.includes(p.zb)) { z1 = p.za; z2 = az }
    else if (HUBS.includes(p.za) && !HUBS.includes(p.zb)) { z1 = az; z2 = p.zb }
    else { z1 = p.za; z2 = az }
    const anchorFormula = formulaForZones(f, z1, z2)
    if (!anchorFormula) continue
    const prop = Math.round(((anchorPrice * p.total) / anchorFormula / 5)) * 5
    if (!(prop > 0)) continue
    return { anchorPrice, anchorSeg: seg.trim(), anchorZone: az, anchorLabel: SF_ZONE_LABEL[az] || az, anchorFormula, prop }
  }
  return null
}

/** §208 PRECIO COMPETITIVO (Miguel aprobó 2026-12-11 21:41 EST):
 *  el sugerido general es el PROMEDIO de lo chequeado en
 *  Uber/Lyft/Empower/Throo, ajustado ligeramente mejor que
 *  cualquiera de ellos (bajo el más barato) pero no demasiado
 *  bajito: piso = 85% del más barato (y nunca bajo $25), para no
 *  regalar el viaje. El cliente revisa 2-3 apps; Miguel queda
 *  competitivo contra todas. Sin chequeo devuelve null y el panel
 *  lo dice honesto: estimado, sin precio en vivo. Solo Miguel. */
export function competitiveFare(
  quotes: Array<number | null | undefined>,
): { avg: number; low: number; high: number; count: number; suggested: number; floor: number } | null {
  const nums = quotes.map((n) => Number(n) || 0).filter((n) => n > 0)
  if (!nums.length) return null
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length
  const low = Math.min(...nums)
  const high = Math.max(...nums)
  const floor = Math.max(25, Math.round((low * 0.85) / 5) * 5)
  // Promedio −5%, pero siempre bajo el más barato (mejor que
  // cualquiera) y nunca bajo el piso.
  let target = Math.min(avg * 0.95, low * 0.98)
  target = Math.max(target, floor)
  let suggested = Math.round(target / 5) * 5
  if (suggested >= low && low - 5 >= floor) suggested = Math.floor((low - 1) / 5) * 5
  suggested = Math.max(suggested, floor)
  return { avg, low, high, count: nums.length, suggested, floor }
}

/** §218 botones de chequeo probados 2026-12-11: Uber exige lat/lng +
 *  dirección (solo dirección = error/cierre); con coordenadas abre
 *  m.uber.com/looking con el viaje puesto. Lyft no tiene deep link web
 *  oficial: lyft://ridetype con coordenadas abre la app en el precio.
 *  Empower/throo no permiten prellenar (app-only, precio por conductor
 *  en Empower): abren su app oficial. FareEstimate = estimador
 *  Uber/Lyft/taxi sin login (rango calculado, no surge vivo). */
export type MarketCoords = { pickupLat?: number; pickupLng?: number; dropoffLat?: number; dropoffLng?: number }
export function marketAppLinks(pickup: string, dropoff: string, c: MarketCoords = {}): Record<string, string> {
  const p = encodeURIComponent(pickup.trim())
  const d = encodeURIComponent(dropoff.trim())
  const has = [c.pickupLat, c.pickupLng, c.dropoffLat, c.dropoffLng].every((n) => typeof n === "number" && isFinite(n) && n !== 0)
  const uberLoc = (lat: number, lng: number, addr: string) =>
    encodeURIComponent(JSON.stringify({ latitude: lat, longitude: lng, addressLine1: addr.trim(), addressLine2: "" }))
  return {
    Uber: has
      ? `https://m.uber.com/looking?pickup=${uberLoc(c.pickupLat!, c.pickupLng!, pickup)}&drop[0]=${uberLoc(c.dropoffLat!, c.dropoffLng!, dropoff)}`
      : `https://m.uber.com/ul/?action=setPickup&pickup[formatted_address]=${p}&dropoff[formatted_address]=${d}`,
    Lyft: has
      ? `lyft://ridetype?id=lyft&pickup[latitude]=${c.pickupLat}&pickup[longitude]=${c.pickupLng}&destination[latitude]=${c.dropoffLat}&destination[longitude]=${c.dropoffLng}`
      : `https://lyft.com/ride?id=lyft&pickup[address]=${p}&destination[address]=${d}`,
    Empower: "https://rideempower.app.link/",
    throo: "https://ridethroo.ai/",
    FareEstimate: "https://fareestimate.com/",
  }
}
