/**
 * E-ZPass automatic toll detection (geofencing).
 *
 * While a trip is active (pickup captured), each GPS fix is checked against
 * TOLL_PLAZAS_2026. When the driver passes within radius of a plaza that has
 * not been charged yet on this trip, the toll is auto-added:
 *  - draft.toll += rate (2026 NY E-ZPass discounted rate, peak/off-peak by time)
 *  - draft.notes += "[Oct 29 · HH:MM] Plaza name - $X.XX" (día y hora, Miguel 2026-10-29)
 *
 * Coordinates in the database are crossing midpoints (approx), so the radius
 * is generous on purpose: a missed toll is a lost deduction, while a false
 * positive is visible in the notes and can be deleted (everything editable).
 */
import { TOLL_PLAZAS_2026, type TollPlaza } from "./toll-plazas-2026.ts"

export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** Geofence radius: bridges/tunnels are long structures with approx midpoints. */
export function radiusM(plaza: TollPlaza): number {
  // §277 (Miguel, 2026-12-15): el GPS detectaba la estación equivocada.
  // Solo la estación que la ruta real cruza: 400 m del punto de cruce,
  // igual que la geometría del scanner §276 — pasar cerca no cobra.
  void plaza
  return 400
}

/**
 * Time-of-day pricing.
 * PANYNJ peak: Mon–Fri 6–10am & 4–8pm, Sat–Sun 11am–9pm.
 */
export function isPeak(date: Date, operator: TollPlaza["operator"]): boolean {
  if (operator !== "PANYNJ") return true // flat rate operators: peak rate always applies
  const day = date.getDay() // 0 = Sunday
  const h = date.getHours() + date.getMinutes() / 60
  const weekend = day === 0 || day === 6
  if (weekend) return h >= 11 && h < 21
  return (h >= 6 && h < 10) || (h >= 16 && h < 20)
}

/** 2026 NY E-ZPass rate for this plaza at this moment. null = rate unknown (ticket system). */
export function rateFor(plaza: TollPlaza, date: Date): number | null {
  if (plaza.ezpass2026 == null) return null
  if (plaza.ezpassOffPeak2026 != null) {
    return isPeak(date, plaza.operator) ? plaza.ezpass2026 : plaza.ezpassOffPeak2026
  }
  return plaza.ezpass2026
}

/**
 * Direction filter. Some plazas only toll one way (e.g. Port Authority =
 * eastbound into NY only). heading is degrees 0–360 (0 = north), null = unknown.
 * When heading is unknown we charge it — a visible false positive beats a
 * silent missed toll.
 */
export function headingAllows(direction: string | undefined, heading: number | null): boolean {
  if (!direction || heading == null || !Number.isFinite(heading)) return true
  const d = direction.toLowerCase()
  const h = ((heading % 360) + 360) % 360
  const east = h >= 0 && h < 180 // any eastward component
  const west = h >= 180 && h < 360
  const south = h >= 90 && h < 270
  const north = h >= 270 || h < 90
  // §280: "northbound only (southbound free)" — manda el "only", no la
  // primera palabra que aparezca en el texto.
  const only = d.match(/(east|west|south|north)bound only/)?.[1]
  if (only === "east") return east
  if (only === "west") return west
  if (only === "south") return south
  if (only === "north") return north
  if (d.includes("eastbound")) return east
  if (d.includes("westbound")) return west
  if (d.includes("southbound")) return south
  if (d.includes("northbound")) return north
  return true // "both", "ticket", "one-way barrier", ...
}

/** Plazas newly crossed at this fix (not already charged this trip). */
export function detectNewTolls(
  lat: number,
  lng: number,
  heading: number | null,
  alreadyHit: Set<string>,
  now: Date = new Date()
): TollPlaza[] {
  const out: TollPlaza[] = []
  for (const plaza of TOLL_PLAZAS_2026) {
    if (alreadyHit.has(plaza.name)) continue
    if (!headingAllows(plaza.direction, heading)) continue
    if (haversineM(lat, lng, plaza.lat, plaza.lng) <= radiusM(plaza)) {
      out.push(plaza)
    }
  }
  return out
}

export function tollNoteStamp(date: Date): string {
  // Estampa con DÍA y hora (Miguel, 2026-10-29): la nota de cada trabajo
  // dice qué día y a qué hora pasó el peaje — es su prueba contra el
  // statement de E-ZPass. Formato: "Oct 29 · 14:35".
  const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  const time = date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
  return `${day} · ${time}`
}

/** "[Oct 29 · 09:15] GW Bridge - $14.00" or "[Oct 29 · 09:15] NJTPK Exit 14 — check E-ZPass statement" */
export function formatTollNote(plaza: TollPlaza, date: Date): { text: string; amount: number | null } {
  const stamp = tollNoteStamp(date)
  const rate = rateFor(plaza, date)
  if (rate == null) {
    return { text: `[${stamp}] ${plaza.name} — check E-ZPass statement`, amount: null }
  }
  return { text: `[${stamp}] ${plaza.name} - $${rate.toFixed(2)}`, amount: rate }
}

export function appendNote(existing: string | undefined, addition: string): string {
  const base = (existing || "").trim()
  return base ? `${base} | ${addition}` : addition
}

// §138 (Miguel, 2026-12-09): la ruta del scan SUGIERE un toll — el
// documento escaneado trae direcciones en TEXTO (sin coordenadas), así
// que la zona de cada dirección se clasifica por sus nombres y códigos
// postales, y solo disparan los pares de zonas con UN cruce de peaje
// dominante y conocido. Los pares con cruce gratis (Queens↔Brooklyn) o
// con varios peajes posibles (Long Island↔New Jersey) NO disparan: la
// sugerencia alimenta UNA pregunta en la revisión del scan — nunca se
// añade en silencio por inferencia, y nunca se pierde sin preguntar.
export type RouteZone = "manhattan" | "queens" | "brooklyn" | "bronx" | "staten_island" | "long_island" | "westchester" | "new_jersey"

const ZONE_WORDS: Array<[RouteZone, string[]]> = [
  ["new_jersey", ["new jersey", "newark", "jersey city", "hoboken", "weehawken", "fort lee", "elizabeth", "bayonne", "secaucus", "ewr", ", nj", " nj "]],
  ["staten_island", ["staten island"]],
  ["westchester", ["westchester", "yonkers", "white plains", "new rochelle", "mount vernon", "peekskill", "tarrytown", "scarsdale", "port chester", "ossining", "dobbs ferry"]],
  // Queens va ANTES que Long Island: «Long Island City» es Queens.
  ["queens", ["queens", "jamaica", "flushing", "astoria", "long island city", "woodside", "elmhurst", "jackson heights", "forest hills", "far rockaway", "corona", "bayside", "whitestone", "college point", "jfk", "kennedy airport", "laguardia", "lga airport"]],
  ["long_island", ["nassau", "suffolk", "massapequa", "hempstead", "hicksville", "mineola", "garden city", "freeport", "valley stream", "lynbrook", "rockville centre", "babylon", "huntington", "smithtown", "islip", "patchogue", "riverhead", "syosset", "plainview", "bethpage", "farmingdale", "melville", "hauppauge", "ronkonkoma", "bay shore", "deer park", "commack", "glen cove", "long beach", "oceanside", "baldwin", "merrick", "bellmore", "wantagh", "seaford", "levittown", "east meadow", "uniondale", "westbury", "long island"]],
  ["bronx", ["bronx"]],
  ["brooklyn", ["brooklyn"]],
  ["manhattan", ["manhattan", "harlem"]],
]

export function zoneOfAddress(address: string | undefined): RouteZone | null {
  const text = ` ${String(address || "").toLowerCase()} `
  if (!text.trim()) return null
  // Códigos postales inequívocos de la zona metropolitana.
  const zip = text.match(/\b(1\d{4})\b/)?.[1]
  if (zip) {
    if (zip.startsWith("104")) return "bronx"
    if (zip.startsWith("112")) return "brooklyn"
    if (zip.startsWith("103")) return "staten_island"
    if (zip.startsWith("100") || zip.startsWith("101") || zip.startsWith("102")) return "manhattan"
    if (zip.startsWith("105") || zip.startsWith("106") || zip.startsWith("107") || zip.startsWith("108")) return "westchester"
    if (zip.startsWith("115") || zip.startsWith("117") || zip.startsWith("118") || zip.startsWith("119")) return "long_island"
    if (zip.startsWith("110") || zip.startsWith("111") || zip.startsWith("113") || zip.startsWith("114") || zip.startsWith("116")) return "queens"
  }
  for (const [zone, words] of ZONE_WORDS) {
    if (words.some((w) => text.includes(w))) return zone
  }
  // Abreviaturas que imprimen las bases (p. ej. «Jamaica, QU»).
  if (/\bqu\b/.test(text)) return "queens"
  if (/\bbk\b/.test(text)) return "brooklyn"
  if (/\bbx\b/.test(text)) return "bronx"
  return null
}

// Pares de zonas con UN cruce de peaje dominante (clave sin orden).
const ROUTE_TOLL_CROSSINGS: Record<string, string> = {
  "manhattan|queens": "Queens Midtown Tunnel",
  "long_island|manhattan": "Queens Midtown Tunnel",
  "bronx|manhattan": "Robert F. Kennedy Bridge (Triboro)",
  "manhattan|westchester": "Robert F. Kennedy Bridge (Triboro)",
  "brooklyn|manhattan": "Hugh L. Carey Tunnel (Brooklyn-Battery)",
  "manhattan|staten_island": "Verrazzano-Narrows Bridge",
  "brooklyn|staten_island": "Verrazzano-Narrows Bridge",
  "queens|staten_island": "Verrazzano-Narrows Bridge",
  "long_island|staten_island": "Verrazzano-Narrows Bridge",
  "manhattan|new_jersey": "Lincoln Tunnel",
  "bronx|queens": "Bronx-Whitestone Bridge",
  "queens|westchester": "Bronx-Whitestone Bridge",
  "bronx|long_island": "Throgs Neck Bridge",
  "long_island|westchester": "Throgs Neck Bridge",
  "bronx|new_jersey": "George Washington Bridge",
  "new_jersey|staten_island": "Goethals Bridge",
}

export interface RouteTollSuggestion {
  plazaName: string
  amount: number
}

/** La ruta pickup→drop-off sugiere UN toll conocido, o nada. El monto
 *  es la tarifa E-ZPass 2026 del cruce para la fecha/hora del viaje. */
export function suggestRouteToll(pickup: string | undefined, dropoff: string | undefined, when?: Date): RouteTollSuggestion | null {
  const from = zoneOfAddress(pickup)
  const to = zoneOfAddress(dropoff)
  if (!from || !to || from === to) return null
  const plazaName = ROUTE_TOLL_CROSSINGS[[from, to].sort().join("|")]
  if (!plazaName) return null
  const plaza = TOLL_PLAZAS_2026.find((p) => p.name === plazaName)
  if (!plaza) return null
  const amount = rateFor(plaza, when ?? new Date())
  if (amount == null) return null
  return { plazaName, amount }
}

// §272 (Miguel, 2026-12-15 11:46 EST): «si no lo puse y lo detectó, que
// lo ponga». El toll detectado por la ruta YA NO se pregunta (§138
// preguntaba sí/no): se COLOCA como su línea Toll, marcado visiblemente
// «Detected from route» con plaza, monto y fuente declarada, contado en
// la suma, y Miguel lo corrige o lo borra antes de guardar. El toll del
// documento o el manual de Miguel manda: si ya hay un toll > 0, no se
// coloca nada y no se duplica. Sin detección confiable no se pone nada.
export interface DetectedRouteToll extends RouteTollSuggestion {
  /** Fuente declarada: ruta TomTom o zonas de la ruta + tabla E-ZPass. */
  source: string
}

function headingDeg(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const y = Math.sin(((to.lng - from.lng) * Math.PI) / 180) * Math.cos((to.lat * Math.PI) / 180)
  const x =
    Math.cos((from.lat * Math.PI) / 180) * Math.sin((to.lat * Math.PI) / 180) -
    Math.sin((from.lat * Math.PI) / 180) * Math.cos((to.lat * Math.PI) / 180) * Math.cos(((to.lng - from.lng) * Math.PI) / 180)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** §276 (Miguel, 2026-12-15 12:19 EST «Wrong tolls»): Manhattan→
 *  Brooklyn salió con George Washington + Henry Hudson. La detección
 *  por ruta SOLO pone tolls que la geometría real pickup→drop-off
 *  cruza de verdad: distancia del SEGMENTO de ruta a la plaza
 *  ≤400 m (antes radio de punto 1000 m), dirección válida, y la
 *  plaza dentro del corredor entre los extremos de la ruta
 *  (bounding box + 8 km): un puente muy fuera del corredor es
 *  geocodificación/ruta equivocada, no un cruce — no se pone.
 *  Sin cruce confirmado por geometría no se pone nada; las zonas
 *  ya no inventan tolls en el scanner. */
function segmentDistanceM(a:{lat:number;lng:number},b:{lat:number;lng:number},p:{lat:number;lng:number}):number{
  const kx=111320*Math.cos((p.lat*Math.PI)/180), ky=110540
  const ax=(a.lng-p.lng)*kx, ay=(a.lat-p.lat)*ky, bx=(b.lng-p.lng)*kx, by=(b.lat-p.lat)*ky
  const dx=bx-ax, dy=by-ay, len2=dx*dx+dy*dy
  const t=len2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/len2)):0
  return Math.hypot(ax+t*dx, ay+t*dy)
}
export function detectRouteTollsFromGeometry(
  points: Array<{ lat: number; lng: number }>,
  when: Date = new Date(),
): DetectedRouteToll[] {
  const out: DetectedRouteToll[] = []
  const pts = (points || []).filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng))
  if (pts.length < 2) return out
  const latPad = 8000 / 110540
  const lngPad = 8000 / (111320 * Math.cos((pts[0].lat * Math.PI) / 180))
  const minLat = Math.min(pts[0].lat, pts[pts.length-1].lat) - latPad
  const maxLat = Math.max(pts[0].lat, pts[pts.length-1].lat) + latPad
  const minLng = Math.min(pts[0].lng, pts[pts.length-1].lng) - lngPad
  const maxLng = Math.max(pts[0].lng, pts[pts.length-1].lng) + lngPad
  for (const plaza of TOLL_PLAZAS_2026) {
    if (plaza.lat < minLat || plaza.lat > maxLat || plaza.lng < minLng || plaza.lng > maxLng) continue
    let crossed = false
    for (let i = 0; i + 1 < pts.length && !crossed; i++) {
      if (!headingAllows(plaza.direction, headingDeg(pts[i], pts[i+1]))) continue
      if (segmentDistanceM(pts[i], pts[i+1], plaza) <= 400) crossed = true
    }
    if (!crossed) continue
    const amount = rateFor(plaza, when)
    if (amount == null || !(amount > 0)) continue
    out.push({ plazaName: plaza.name, amount: Math.round(amount*100)/100,
      source: "TomTom route pickup→drop-off crossing confirmed + 2026 E-ZPass rate table (estimate)" })
  }
  return out
}

export interface PlacedRouteTolls<L> {
  lineItems: L[]
  added: Array<L & { note?: string }>
}

/** Coloca las líneas Toll detectadas si el documento/Miguel no traen ya
 *  un toll > 0 (ese manda, sin duplicar). Un toll incompleto en $0 se
 *  completa con el detectado en vez de duplicarse. */
export function placeDetectedRouteTolls<L extends { id: string; label: string; kind: string; amount: number; note?: string }>(
  lineItems: L[],
  detected: DetectedRouteToll[],
): PlacedRouteTolls<L> {
  const lines = Array.isArray(lineItems) ? lineItems : []
  const valid = (detected || []).filter((t) => t && t.plazaName && Number(t.amount) > 0)
  if (!valid.length) return { lineItems: lines, added: [] }
  if (lines.some((l) => l.kind === "toll" && Number(l.amount) > 0)) return { lineItems: lines, added: [] }
  const base = lines.filter((l) => !(l.kind === "toll" && !(Number(l.amount) > 0)))
  const added = valid.map((t, i) => ({
    id: `route-detected-toll-${Date.now().toString(36)}-${i + 1}`,
    label: t.plazaName,
    kind: "toll",
    amount: Math.round(Number(t.amount) * 100) / 100,
    note: `Detected from route — ${t.source}. Not printed on the document; correct or remove before saving (§272).`,
  })) as Array<L & { note?: string }>
  return { lineItems: [...base, ...added], added }
}

/** §280 (Miguel, 2026-12-16, Verrazzano no marcado): el círculo de
 *  400 m sobre el punto medio pierde puentes largos — su fix
 *  40.605980,-74.046988 quedó a ~1.1 km del punto de la plaza
 *  40.60187,-74.05912. La detección correcta es el CRUCE: el segmento
 *  entre el fix anterior y el actual pasa a ≤400 m de la plaza, con
 *  dirección válida. Pasar cerca sin cruzar no marca (§276/§277):
 *  el segmento tiene que atravesar el corredor del cruce, y un
 *  segmento demasiado largo (salto imposible / app dormida horas)
 *  no inventa pasadas: tope 25 km entre fixes. */
export interface GpsPoint { lat: number; lng: number; heading?: number | null; at?: number }
export interface CrossedToll { plaza: TollPlaza; free: boolean; heading: number | null }
/** §280 récord completo (Miguel 2026-12-16 12:16-12:18): TODOS los
 *  tolls según pasa, ida y vuelta — también el cruce GRATIS en el
 *  sentido sin cobro (Goethals westbound $0), registrado en la nota
 *  con $0. El cobro sigue siendo solo en el sentido de la tarifa. */
export function detectCrossedTollsDetailed(
  prev: GpsPoint | null,
  curr: GpsPoint,
  alreadyHit: Set<string>,
  now: Date = new Date(),
): CrossedToll[] {
  void now
  const out: CrossedToll[] = []
  const heading = curr.heading ?? (prev ? headingDeg(prev, curr) : null)
  for (const plaza of TOLL_PLAZAS_2026) {
    if (alreadyHit.has(plaza.name)) continue
    const paid = headingAllows(plaza.direction, heading)
    let crossed = haversineM(curr.lat, curr.lng, plaza.lat, plaza.lng) <= radiusM(plaza)
    if (!crossed && prev) {
      const jump = haversineM(prev.lat, prev.lng, curr.lat, curr.lng)
      if (jump >= 30 && jump <= 25000 && segmentDistanceM(prev, curr, plaza) <= radiusM(plaza)) crossed = true
    }
    if (crossed) out.push({ plaza, free: !paid, heading })
  }
  return out
}
export function detectCrossedTolls(
  prev: GpsPoint | null,
  curr: GpsPoint,
  alreadyHit: Set<string>,
  now: Date = new Date(),
): TollPlaza[] {
  return detectCrossedTollsDetailed(prev, curr, alreadyHit, now).filter((c) => !c.free).map((c) => c.plaza)
}

/** Catch-up al volver a primer plano: recorre la traza guardada
 *  (fixes consecutivos) y devuelve cada plaza cruzada una sola vez. */
export function detectTollsInTrace(trace: GpsPoint[], alreadyHit: Set<string>): TollPlaza[] {
  const hit = new Set(alreadyHit)
  const out: TollPlaza[] = []
  for (let i = 0; i < trace.length; i++) {
    const fresh = detectCrossedTolls(i ? trace[i - 1] : null, trace[i], hit)
    for (const p of fresh) { hit.add(p.name); out.push(p) }
  }
  return out
}

/** §288C (Miguel 2026-12-21 10:35 EST): tollHits con hora —
 *  «Plaza@epochMs». La misma plaza cuenta otra vez tras 20 min
 *  (ida y regreso), pero no dos veces seguidas en tráfico junto a
 *  la plaza. Entradas viejas sin hora cuentan como ya cobradas en
 *  este tramo (la etapa enroute las limpia al armar). */
export const TOLL_HIT_COOLDOWN_MS = 20 * 60_000
export function tollHitNamesRecent(hits: string[] | undefined, nowMs: number): Set<string> {
  const out = new Set<string>()
  for (const h of hits || []) {
    const at = h.lastIndexOf("@")
    if (at > 0 && /^\d+$/.test(h.slice(at + 1))) {
      if (nowMs - Number(h.slice(at + 1)) < TOLL_HIT_COOLDOWN_MS) out.add(h.slice(0, at))
    } else if (h) out.add(h)
  }
  return out
}
export function tollHitEntry(name: string, nowMs: number): string {
  return `${name}@${nowMs}`
}
