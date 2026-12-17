// GPS capture + reverse geocoding for PICKUP / DROPOFF.
// Uses the browser Geolocation API for real coordinates with high accuracy,
// enforces quality threshold (accuracy <= 50m), and resolves address using
// OpenStreetMap Nominatim with granular place classification.

import { localDateKey } from "@/lib/dates"

export type PlaceKind = "airport" | "business" | "residence"

export type LocationPoint = {
  kind: PlaceKind
  icon: string // ✈️ | 🚉 | 🏥 | 🏨 | 🏫 | ⛽ | 🍽️ | 🛒 | 🏢 | 🏠
  categoryLabel: string // "Airport" | "Station" | "Hospital" | "Business" | "Residence" etc.
  banner: "blue" | "green" // Blue for business/POI, Green for residence
  businessName: string // filled for POIs, empty for residence
  address: string // full formatted address
  street: string
  city: string
  county: string // Condado (Nominatim lo devuelve aparte del display_name)
  zip: string
  lat: number
  lng: number
  accuracy: number
  timestamp: string // ISO
  day: string // YYYY-MM-DD
  time: string // HH:MM
}

export const GPS_ACCURACY_THRESHOLD = 50 // meters

export class GpsAccuracyError extends Error {
  accuracy: number
  constructor(accuracy: number) {
    super(`Insufficient accuracy: ±${accuracy}m (needs ≤ ${GPS_ACCURACY_THRESHOLD}m)`)
    this.name = "GpsAccuracyError"
    this.accuracy = accuracy
  }
}

export const CURRENT_PICKUP_KEY = "CURRENT_PICKUP"
export const CURRENT_DROPOFF_KEY = "CURRENT_DROP_OFF"

export function saveTempLocation(which: "pickup" | "dropoff", loc: LocationPoint): void {
  try {
    localStorage.setItem(which === "pickup" ? CURRENT_PICKUP_KEY : CURRENT_DROPOFF_KEY, JSON.stringify(loc))
  } catch {}
}

export function loadTempLocation(which: "pickup" | "dropoff"): LocationPoint | null {
  try {
    const raw = localStorage.getItem(which === "pickup" ? CURRENT_PICKUP_KEY : CURRENT_DROPOFF_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearTempLocations(): void {
  try {
    localStorage.removeItem(CURRENT_PICKUP_KEY)
    localStorage.removeItem(CURRENT_DROPOFF_KEY)
  } catch {}
}

const BUSINESS_CLASSES = [
  "amenity",
  "shop",
  "office",
  "tourism",
  "leisure",
  "craft",
  "healthcare",
  "building",
  "railway",
  "public_transport",
  "aeroway",
]

function classify(data: any): { kind: PlaceKind; icon: string; categoryLabel: string; banner: "blue" | "green"; businessName: string } {
  const cls = String(data?.class ?? data?.category ?? "")
  const type = String(data?.type ?? "")
  const name = String(data?.name ?? "")
  const display = String(data?.display_name ?? "")
  const road = String(data?.address?.road ?? data?.address?.pedestrian ?? data?.address?.footway ?? "")

  // ✈️ Aeropuerto — muestra el nombre
  if (
    cls === "aeroway" ||
    /aerodrome|terminal/i.test(type) ||
    /airport|aeropuerto/i.test(name) ||
    /airport|aeropuerto/i.test(display)
  ) {
    return { kind: "airport", icon: "✈️", categoryLabel: name || "Airport", banner: "blue", businessName: "" }
  }

  // 🚉 Estación — muestra el nombre
  if (
    cls === "railway" ||
    cls === "public_transport" ||
    /station|subway|metro|terminal/i.test(type + name)
  ) {
    return { kind: "business", icon: "🚉", categoryLabel: name || "Station", banner: "blue", businessName: "" }
  }

  // 🏥 Hospital / Clínica — muestra el nombre
  if (
    cls === "healthcare" ||
    /hospital|clinic|clinica|medical|urgent_care/i.test(type + name)
  ) {
    return { kind: "business", icon: "🏥", categoryLabel: name || "Hospital", banner: "blue", businessName: "" }
  }

  // 🏨 Hotel — muestra el nombre
  if (/hotel|motel|hostel|inn|resort/i.test(type + name)) {
    return { kind: "business", icon: "🏨", categoryLabel: name || "Hotel", banner: "blue", businessName: "" }
  }

  // 🏫 Escuela / Universidad — muestra el nombre
  if (/school|university|college|academy|escuela/i.test(type + name)) {
    return { kind: "business", icon: "🏫", categoryLabel: name || "School", banner: "blue", businessName: "" }
  }

  // ⛽ Gasolinera — muestra el nombre
  if (/fuel|gas_station|petrol/i.test(type + name)) {
    return { kind: "business", icon: "⛽", categoryLabel: name || "Gas station", banner: "blue", businessName: "" }
  }

  // 🍽️ Restaurante / Café — muestra el nombre
  if (/restaurant|cafe|fast_food|food_court|diner|pizz/i.test(type + name)) {
    return { kind: "business", icon: "🍽️", categoryLabel: name || "Restaurant", banner: "blue", businessName: "" }
  }

  // 🛒 Comercio / Tienda — muestra el nombre
  if (cls === "shop" || /supermarket|mall|store|market|shop/i.test(type + name)) {
    return { kind: "business", icon: "🛒", categoryLabel: name || "Store", banner: "blue", businessName: "" }
  }

  // 🏢 Negocio / Oficina general — muestra el nombre (nunca "Negocio")
  if (name && BUSINESS_CLASSES.includes(cls) && type !== "residential" && type !== "house") {
    return { kind: "business", icon: "🏢", categoryLabel: name, banner: "blue", businessName: "" }
  }

  // 🛣️ Highway / Parkway — solo cuando estás EN la vía (sin número de casa).
  // Si hay número de casa, es una dirección específica → residencia o negocio.
  const houseNumber = String(data?.address?.house_number ?? "")
  if (road && !houseNumber && (cls === "highway" || /motorway|trunk|primary|secondary/i.test(type))) {
    return { kind: "business", icon: "🛣️", categoryLabel: road, banner: "blue", businessName: "" }
  }

  // 🏠 Residencia (default — solo cuando es residencia de verdad)
  return { kind: "residence", icon: "🏠", categoryLabel: "Residence", banner: "green", businessName: "" }
}

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation unavailable"))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    })
  })
}

async function reverseGeocode(lat: number, lng: number): Promise<any> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1&namedetails=1&zoom=18`
  const res = await fetch(url, { headers: { Accept: "application/json" } })
  if (!res.ok) throw new Error("Couldn't resolve the address")
  return res.json()
}

// §285 (Miguel, 2026-12-16 22:25 EST): on an Interstate outside city
// limits Nominatim often returns only county+state (Henderson/Middleburg
// NC: "Vance County, NC", no town) and TODAY printed just "NC". The
// municipality/locality for that exact point comes from a second
// reverse-geocode (BigDataCloud client API, no key); it is accepted only
// when its state code agrees with Nominatim's, so a town is never
// invented or borrowed from across a state line. Works in every state;
// rural points with no locality keep the state-only label.
export async function localityFallback(
  lat: number,
  lng: number,
  expectedStateCode: string,
): Promise<string> {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
    const res = await fetch(url, { headers: { Accept: "application/json" } })
    if (!res.ok) return ""
    const data: any = await res.json()
    const code = String(data?.principalSubdivisionCode ?? "").match(/^US-([A-Z]{2})$/i)?.[1]?.toUpperCase() ?? ""
    if (!code || (expectedStateCode && code !== expectedStateCode)) return ""
    if (String(data?.countryCode ?? "").toUpperCase() !== "US") return ""
    return String(data?.city ?? data?.locality ?? "").trim()
  } catch {
    return ""
  }
}

// Se exporta con nombre de test para poder cubrir all sus ramas en
// scripts/_test-classify.mjs, sin depender de la red ni del navegador.
export const __testClassify = classify

export async function captureLocation(): Promise<LocationPoint> {
  const pos = await getPosition()
  const { latitude: lat, longitude: lng, accuracy } = pos.coords
  const roundedAccuracy = Math.round((accuracy ?? 0) * 10) / 10
  const now = new Date()

  // Filtro de Calidad: precisión <= 50m
  if (accuracy > GPS_ACCURACY_THRESHOLD) {
    throw new GpsAccuracyError(roundedAccuracy)
  }

  let data: any = {}
  try {
    data = await reverseGeocode(lat, lng)
  } catch {
    data = {}
  }

  const { kind, icon, categoryLabel, banner, businessName } = classify(data)
  const a = data?.address ?? {}
  const houseNumber = a.house_number ?? ""
  const road = a.road ?? a.pedestrian ?? a.footway ?? ""
  const street = [houseNumber, road].filter(Boolean).join(" ")
  const city = a.city ?? a.town ?? a.village ?? a.suburb ?? a.hamlet ?? ""
  // Nominatim expone el condado en `county`, y en algunos países en
  // `state_district`; el display_name ya lo incluye pero como texto.
  const county = a.county ?? a.state_district ?? ""
  const zip = a.postcode ?? ""
  const address =
    data?.display_name ?? [street, city, zip].filter(Boolean).join(", ")

  return {
    kind,
    icon,
    categoryLabel,
    banner,
    businessName,
    address,
    street,
    city,
    county,
    zip,
    lat,
    lng,
    accuracy: roundedAccuracy,
    timestamp: now.toISOString(),
    day: localDateKey(now),
    time: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
  }
}

// ---------------------------------------------------------------------------
// Cabecera de HOY: lugar actual (CALLE + CIUDAD) para mostrar bajo la fecha.
//
// A diferencia de captureLocation() no exige precisión ≤ 50m (dentro de un
// edificio casi nunca se cumple) y guarda el resultado 10 minutos para no
// martillear Nominatim ni gastar batería en cada render.
// ---------------------------------------------------------------------------
export type HeaderPlace = {
  street: string
  city: string
  /** Town/city only when Nominatim names one; never the nearest town guessed. */
  town: string
  /** Abbreviated state from Nominatim's ISO code (VA, NC, SC, GA...). */
  stateCode: string
  /** Exact TODAY line, e.g. "I-85 South · South Hill, VA". */
  label: string
  /** Barrio/distrito (Nominatim: neighbourhood/suburb/city_district). Ej: "Midtown". */
  neighborhood: string
  address: string
  icon: string
  accuracy: number
  savedAt: string // ISO
  /** §283: true when the fix is too old/imprecise to name a town. */
  stale?: boolean
}

// §283 (Miguel, 2026-12-16 22:09 EST, "hay que hacerlo bien accurate"):
// a fix older than 10 s or worse than ±100 m never names a highway, town
// or state. At highway speed 10 s is already ~300 m; ±100 m can put the
// phone on the wrong carriageway or across a town/state line.
export const HEADER_GPS_MAX_AGE_MS = 10_000
export const HEADER_GPS_MAX_ACCURACY_M = 100

export function headerFixIsTrustworthy(
  fixTimestampMs: number,
  accuracyM: number | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!Number.isFinite(fixTimestampMs) || fixTimestampMs <= 0) return false
  const age = nowMs - fixTimestampMs
  if (age < -5_000 || age > HEADER_GPS_MAX_AGE_MS) return false
  if (accuracyM == null || !Number.isFinite(accuracyM) || accuracyM > HEADER_GPS_MAX_ACCURACY_M) return false
  return true
}

function unavailableHeaderPlace(accuracy: number, stale: boolean): HeaderPlace {
  return {
    street: "", city: "", town: "", stateCode: "",
    label: stale ? "GPS stale · location unavailable" : "Location unavailable",
    neighborhood: "", address: "", icon: "🛣️",
    accuracy: Math.round((accuracy ?? 0) * 10) / 10,
    savedAt: new Date().toISOString(), stale,
  }
}

// §285: key bumped so a pre-fix cached label (e.g. "I-185 South · NC")
// can never paint again; only labels built by current code are read.
const HEADER_PLACE_KEY = "claris_header_place_v285"
// §281 (Miguel, 2026-12-16): while driving, a ten-minute-old header can name
// the wrong highway/town. Two minutes is only an instant-open cache; the
// live poll below replaces it with a fresh GPS fix every 20 seconds.
const HEADER_PLACE_TTL_MS = 30 * 1000

// Lee el último lugar cacheado. Caduca a los 30 segundos (§283: a 70 mph
// dos minutos son casi 4 km, otro pueblo). Old cache entries
// without the §281 label are ignored instead of painting an ambiguous road.
export function loadHeaderPlace(): HeaderPlace | null {
  try {
    const raw = localStorage.getItem(HEADER_PLACE_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as HeaderPlace
    if (!p || !p.label || p.stale || (!p.street && !p.city)) return null
    const saved = new Date(p.savedAt).getTime()
    if (!Number.isFinite(saved) || Date.now() - saved > HEADER_PLACE_TTL_MS) return null
    return p
  } catch {
    return null
  }
}

const US_STATE_CODES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
  Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC",
  Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL",
  Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA",
  Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI",
  Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT",
  Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC",
  "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV",
  Wisconsin: "WI", Wyoming: "WY", "Puerto Rico": "PR",
}

function stateCodeOf(address: any): string {
  const iso = String(address?.["ISO3166-2-lvl4"] ?? "")
  const fromIso = iso.match(/^US-([A-Z]{2})$/i)?.[1]
  if (fromIso) return fromIso.toUpperCase()
  return US_STATE_CODES[String(address?.state ?? "")] ?? ""
}

function normalizeRouteRef(raw: string): string {
  const ref = raw.trim().replace(/\s+/g, " ")
  const interstate = ref.match(/^(?:I|Interstate)[\s-]?(\d{1,3}[A-Z]?)$/i)
  if (interstate) return `I-${interstate[1].toUpperCase()}`
  const us = ref.match(/^(?:US|U\.S\.)[\s-]?(\d{1,3}[A-Z]?)$/i)
  if (us) return `US-${us[1].toUpperCase()}`
  const stateRoute = ref.match(/^([A-Z]{2})[\s-]?(\d{1,4}[A-Z]?)$/i)
  if (stateRoute) return `${stateRoute[1].toUpperCase()}-${stateRoute[2].toUpperCase()}`
  return ""
}

function routeLabelOf(data: any, road: string): { label: string; routeNumber: number | null; explicitDirection: string; concurrency: boolean } {
  const named = data?.namedetails ?? {}
  const refs = [named.ref, data?.extratags?.ref]
    .flatMap((value) => String(value ?? "").split(";"))
    .map(normalizeRouteRef)
    .filter(Boolean)
  // §283: on a concurrency (I-85/I-40 at Greensboro, I-85/I-75 at Atlanta)
  // print every Interstate ref instead of silently picking one road.
  const interstates = [...new Set(refs.filter((value) => value.startsWith("I-")))]
  const ref = interstates.length ? interstates.join("/") : (refs[0] ?? "")
  const roadText = `${road} ${String(data?.name ?? "")}`.trim()
  const explicitDirection = /\bsouthbound\b/i.test(roadText)
    ? "South"
    : /\bnorthbound\b/i.test(roadText)
      ? "North"
      : /\beastbound\b/i.test(roadText)
        ? "East"
        : /\bwestbound\b/i.test(roadText)
          ? "West"
          : ""
  const fromRoad = normalizeRouteRef(
    roadText.match(/\b(?:Interstate|I)[\s-]?\d{1,3}[A-Z]?\b/i)?.[0] ??
      roadText.match(/\b(?:US|U\.S\.)[\s-]?\d{1,3}[A-Z]?\b/i)?.[0] ??
      "",
  )
  const label = ref || fromRoad
  const number = label.match(/-(\d+)/)?.[1]
  // Signed direction is only unambiguous on a single route.
  return { label, routeNumber: interstates.length === 1 && number ? Number(number) : null, explicitDirection, concurrency: interstates.length > 1 }
}

function directionOf(routeNumber: number | null, heading: number | null, speed: number | null): string {
  // Heading is only trusted while actually moving. Stopped or missing GPS
  // heading means no direction is printed; it is never guessed.
  if (heading == null || !Number.isFinite(heading) || speed == null || !Number.isFinite(speed) || speed < 3) return ""
  const h = ((heading % 360) + 360) % 360
  if (routeNumber != null) {
    // Odd Interstates/US routes are signed north-south and even ones
    // east-west. Near the perpendicular (a ramp/crossing), omit direction.
    if (routeNumber % 2 === 1) {
      if (h > 105 && h < 255) return "South"
      if (h > 285 || h < 75) return "North"
      return ""
    }
    if (h > 15 && h < 165) return "East"
    if (h > 195 && h < 345) return "West"
    return ""
  }
  if (h >= 315 || h < 45) return "North"
  if (h < 135) return "East"
  if (h < 225) return "South"
  return "West"
}

/**
 * §281: build the TODAY location line from one Nominatim result plus the
 * phone's real heading/speed. The road ref comes from namedetails (I 85),
 * never from a corridor table; town/state are printed only when Nominatim
 * actually returns them.
 */
export function formatHeaderPlace(
  data: any,
  heading: number | null = null,
  speed: number | null = null,
): { street: string; city: string; town: string; stateCode: string; label: string; neighborhood: string } {
  const a = data?.address ?? {}
  const houseNumber = String(a.house_number ?? "")
  const road = String(a.road ?? a.pedestrian ?? a.footway ?? "")
  const street = [houseNumber, road].filter(Boolean).join(" ")
  const town = String(a.city ?? a.town ?? a.village ?? a.hamlet ?? a.municipality ?? "")
  // city keeps its old meaning for CRM neighbours; suburb is not promoted to
  // "town" in the TODAY line because that would claim more than we know.
  const city = String(a.city ?? a.town ?? a.village ?? a.suburb ?? a.hamlet ?? "")
  const stateCode = stateCodeOf(a)
  const neighborhood = String(a.neighbourhood ?? a.city_district ?? a.suburb ?? "")
  const route = routeLabelOf(data, road)
  // §285 (Miguel, 2026-12-16 22:28 EST: "otra vez dice I-185 South en
  // North Carolina"): a 3-digit auxiliary Interstate (I-185) is never
  // printed when the road itself names its 2-digit parent (Interstate
  // 85) or when the state is not the auxiliary's state. I-185 exists
  // only in Georgia; in NC the road is I-85. General rule, every state:
  // parent named in the road wins; known aux/state mismatch falls back
  // to the parent route instead of painting an impossible highway.
  const AUX_INTERSTATE_STATE: Record<string, string> = { "I-185": "GA" }
  if (route.label && !route.concurrency) {
    const aux = route.label.match(/^I-(\d)(\d{2})$/)
    if (aux) {
      const parent = `I-${Number(aux[2])}`
      const roadNamesParent = new RegExp(`\\b(?:Interstate|I)[\\s-]?${Number(aux[2])}\\b`, "i").test(road)
      const wrongState = AUX_INTERSTATE_STATE[route.label] && stateCode && AUX_INTERSTATE_STATE[route.label] !== stateCode
      if (roadNamesParent || wrongState) {
        route.label = parent
        route.routeNumber = Number(aux[2])
      }
    }
  }
  const place = [town, stateCode].filter(Boolean).join(", ")

  let label: string
  if (route.label) {
    // §283: real heading while moving wins over the matched segment's
    // "southbound" name (Nominatim can match the opposite carriageway).
    const direction = route.concurrency ? "" : directionOf(route.routeNumber, heading, speed) || route.explicitDirection
    label = [`${route.label}${direction ? ` ${direction}` : ""}`, place].filter(Boolean).join(" · ")
  } else {
    const local = neighborhood && neighborhood !== street && neighborhood !== town ? neighborhood : street
    label = [local, place].filter(Boolean).join(" · ") || place || street || town
  }

  return {
    street,
    city,
    town,
    stateCode,
    label,
    neighborhood:
      neighborhood && neighborhood !== street && neighborhood !== city ? neighborhood : "",
  }
}

function getPositionCached(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation unavailable"))
      return
    }
    // maximumAge: solo una fijada de ≤30 s. §281: una posición de minutos
    // atrás puede nombrar otra carretera/pueblo mientras Miguel maneja.
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 30_000,
    })
  })
}

// Nunca lanza: si el GPS o la red fallan devuelve null y la cabecera se queda
// sin línea de ubicación en vez de romper la pantalla.
function getPositionFresh(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation unavailable"))
      return
    }
    // Posición fresca para el header en vivo (sin reusar fijadas viejas).
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 0,
    })
  })
}

export async function refreshHeaderPlace(opts?: { fresh?: boolean }): Promise<HeaderPlace | null> {
  try {
    const pos = opts?.fresh ? await getPositionFresh() : await getPositionCached()
    const { latitude: lat, longitude: lng, accuracy = 0, heading = null, speed = null } = pos.coords

    // §283 accuracy guard: old/imprecise fix => mark stale, hide town/state.
    if (!headerFixIsTrustworthy(pos.timestamp, accuracy)) {
      return unavailableHeaderPlace(accuracy ?? 0, true)
    }

    let data: any = {}
    try {
      data = await reverseGeocode(lat, lng)
    } catch {
      // Lookup failed: never keep painting the previous town.
      return unavailableHeaderPlace(accuracy ?? 0, false)
    }
    // The reverse lookup itself can take seconds at highway speed; if the
    // fix aged past the guard while waiting, do not name that town now.
    if (!headerFixIsTrustworthy(pos.timestamp, accuracy)) {
      return unavailableHeaderPlace(accuracy ?? 0, true)
    }

    const { icon } = classify(data)
    let formatted = formatHeaderPlace(data, heading, speed)
    // §285: no town from Nominatim (county+state only) => confirmed
    // locality for this exact point, same-state validated. The 20 s
    // fresh poll re-runs this, so crossing into a new town updates the
    // label automatically; the old town is never kept.
    if (!formatted.town && formatted.stateCode) {
      const locality = await localityFallback(lat, lng, formatted.stateCode)
      if (locality && headerFixIsTrustworthy(pos.timestamp, accuracy)) {
        data.address = { ...(data.address ?? {}), town: locality }
        formatted = formatHeaderPlace(data, heading, speed)
      }
    }
    if (!formatted.label) return unavailableHeaderPlace(accuracy ?? 0, false)

    const place: HeaderPlace = {
      ...formatted,
      address: data?.display_name ?? formatted.label,
      icon,
      accuracy: Math.round((accuracy ?? 0) * 10) / 10,
      // §283: savedAt is the FIX time, not "now" — staleness math in the
      // header must measure the age of the position, not of the paint.
      savedAt: new Date(pos.timestamp).toISOString(),
    }
    try {
      localStorage.setItem(HEADER_PLACE_KEY, JSON.stringify(place))
    } catch {
      // modo privado / cuota llena: no pasa nada, solo no se cachea
    }
    return place
  } catch {
    return unavailableHeaderPlace(0, true)
  }
}
