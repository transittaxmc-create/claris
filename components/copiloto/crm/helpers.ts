/**
 * Utilidades del CRM nuevo: fechas, dinero, teléfonos, cuentas ACT,
 * lugares frecuentes, enlaces de navegación y textos de cobro. Puerto
 * fiel de los helpers del prototipo aprobado; los enlaces de vuelo y
 * de ruta son los mismos de producción.
 */
import type { CRMReservation, Client, Vehicle } from "./types"
import { payLabel } from "./types"

export const digitsOf = (s: unknown): string => String(s ?? "").replace(/\D/g, "")
/** Clave de comparación de teléfono: 11 dígitos con 1 inicial de
 *  EE. UU. se comparan sin el 1. */
export const phoneKey = (s: unknown): string => {
  const d = digitsOf(s)
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d
}
export const normalizeAccount = (s: unknown): string => String(s ?? "").trim().toUpperCase()

export function money(n: unknown): string {
  const v = Number(n) || 0
  return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
export const roundMoney = (n: number): number => Math.round(n * 100) / 100

export function todayKey(d: Date = new Date()): string {
  const p = (x: number) => String(x).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export function dateKeyOf(iso: unknown): string {
  const d = new Date(String(iso ?? ""))
  return Number.isNaN(d.getTime()) ? "" : todayKey(d)
}
export function addDaysKey(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number)
  const dt = new Date(y, (m || 1) - 1, d || 1)
  dt.setDate(dt.getDate() + n)
  return todayKey(dt)
}
export function parseTimeParts(t: string): { h: number; m: number } | null {
  const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
  if (!m) return null
  let h = parseInt(m[1], 10)
  const mm = parseInt(m[2], 10)
  const ap = (m[3] || "").toUpperCase()
  if (ap === "PM" && h < 12) h += 12
  if (ap === "AM" && h === 12) h = 0
  if (Number.isNaN(h) || Number.isNaN(mm)) return null
  return { h, m: mm }
}
export function fmtDateTime(iso: string, locale: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso || "—"
  return d.toLocaleString(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
}
export function fmtClock(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}

/** Hora de recogida TAL COMO SE PINTA (lote CRM 2026-12-05): los
 *  valores guardados llegaron con un cero de más ("010:30 AM",
 *  "011:30 AM", "012:30 AM") y BOOKINGS/AGENDA los pintaban crudos.
 *  Esta es la ÚNICA forma de pintarla: normaliza cualquier variante
 *  guardada ("010:30 AM", "09:05", "14:30") a "h:MM AM/PM" sin cero
 *  inicial. Lo que no se puede interpretar vuelve tal cual, sin
 *  inventar. No cambia el dato guardado — solo su presentación. */
export function fmtPickupTime(t: string): string {
  const raw = String(t || "").trim()
  if (!raw) return ""
  const m = raw.match(/^0*(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
  if (!m) return raw
  let h = parseInt(m[1], 10)
  const mm = m[2]
  const suffix = (m[3] || "").toUpperCase()
  if (suffix) {
    if (h === 0) h = 12
    return `${h}:${mm} ${suffix}`
  }
  const ap = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${mm} ${ap}`
}

/** Viaje activo para HOY / modo en curso: el de fecha de servicio
 *  próxima o actual, no completado ni cancelado. */
export function openRes(list: CRMReservation[]): CRMReservation | undefined {
  const now = Date.now()
  return list
    .filter((r) => r.status !== "Completed" && r.status !== "Cancelled" && r.serviceDate)
    .map((r) => {
      const t = parseTimeParts(r.pickupTime)
      const [y, mo, d] = r.serviceDate.split("-").map(Number)
      const at = new Date(y, (mo || 1) - 1, d || 1, t ? t.h : 0, t ? t.m : 0).getTime()
      return { r, at }
    })
    .filter((x) => x.at >= now - 3 * 3600e3)
    .sort((a, b) => a.at - b.at)[0]?.r
}

/** Lugares frecuentes del cliente: de SUS reservas (recogida y destino,
 *  por frecuencia; máx. 5). La ficha NO guarda lugares: nacen de su
 *  historial. */
export function frequentPlaces(reservations: CRMReservation[], clientId: string): string[] {
  if (!clientId) return []
  const count = new Map<string, number>()
  for (const r of reservations) {
    if (r.clientId !== clientId) continue
    for (const a of [r.pickupAddress, r.dropoffAddress]) {
      const k = (a || "").trim()
      if (k) count.set(k, (count.get(k) || 0) + 1)
    }
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k)
}

export const initials = (name: string): string =>
  String(name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?"

/* ── Cuentas ACT ─────────────────────────────────────────────────── */
export const ACT_FLOOR_KEY = "claris_crm_act_floor_v1"

/** Próximo número ACT: supera SIEMPRE el mayor jamás asignado —
 *  incluido el de fichas borradas (el suelo persiste). No corrige ni
 *  sobreescribe números ya dados; una ficha sin número no ocupa
 *  secuencia. */
export function nextActNumber(clients: Client[]): string {
  let floor = 100
  try { floor = Math.max(100, parseInt(localStorage.getItem(ACT_FLOOR_KEY) || "100", 10) || 100) } catch {}
  let maxSeen = floor
  for (const c of clients) {
    const m = /^ACT-0-(\d+)$/i.exec(String(c.accountNumber || "").trim())
    if (m) maxSeen = Math.max(maxSeen, parseInt(m[1], 10) + 1)
  }
  // P2-20b: mirar NO escribe. Antes esta función guardaba el suelo
  // al solo CALCULAR el número: si la asignación abortaba por
  // duplicado, el número quedaba quemado. El suelo avanza solo con
  // commitActFloor(), cuando la asignación ya se guardó.
  return "ACT-0-" + maxSeen
}

/** Avanza el suelo histórico tras una asignación ACT ya guardada. */
export function commitActFloor(assigned: string) {
  const m = /^ACT-0-(\d+)$/i.exec(String(assigned || "").trim())
  if (!m) return
  try {
    const cur = Math.max(100, parseInt(localStorage.getItem(ACT_FLOOR_KEY) || "100", 10) || 100)
    localStorage.setItem(ACT_FLOOR_KEY, String(Math.max(cur, parseInt(m[1], 10) + 1)))
  } catch {}
}

/* ── Navegación ──────────────────────────────────────────────────── */
export type LatLng = { lat: number; lng: number }
export const navGoogleLink = (addr: string, from: LatLng | null): string => {
  const q = encodeURIComponent(addr)
  return from
    ? `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${q}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`
}
export const navWazeLink = (addr: string, from: LatLng | null): string =>
  "https://waze.com/ul?q=" + encodeURIComponent(addr) + "&navigate=yes" + (from ? `&ll=${from.lat},${from.lng}` : "")
export const navAppleLink = (addr: string, from: LatLng | null): string =>
  "https://maps.apple.com/?daddr=" + encodeURIComponent(addr) + (from ? `&saddr=${from.lat},${from.lng}` : "")

/* ── App de navegación elegida (orden de Miguel, 2026-12-03 ~12:26
 * EST, manual §71): los botones Navigate del Trip Detail y del hero
 * de TODAY llevan INTEGRADA la elección — un segmento pequeño en el
 * extremo del propio botón («Google ▾» / «TomTom ▾») con un menú de
 * dos opciones — y TODOS obedecen la elección. Persiste en este
 * teléfono con el patrón de las demás preferencias del CRM
 * (localStorage + try/catch, como ACT_FLOOR_KEY y LANG_KEY).
 * Defecto: Google Maps — el comportamiento de siempre. Con TomTom,
 * desde §103 el botón Navigate abre la app TomTom GO con el destino
 * del viaje (enlace tomtomgo:// con las coordenadas que geocodifica
 * el endpoint del mapa en vivo); el mapa interno (§66) queda como
 * vista de la ruta completa. Antes de §103, TomTom solo hacía scroll
 * al mapa y NUNCA navegaba — el defecto que Miguel reportó el
 * 2026-12-05 ~11:03 EST. */
export type NavApp = "google" | "tomtom" | "waze" | "here"
export const NAV_APP_KEY = "claris_crm_nav_app_v1"
export function readNavApp(): NavApp {
  try { const v = localStorage.getItem(NAV_APP_KEY); return v === "waze" || v === "here" ? v : v === "tomtom" ? "here" : "google" } catch { return "google" }
}
export function saveNavApp(app: NavApp) {
  try { localStorage.setItem(NAV_APP_KEY, app) } catch {}
}
/** Enlace de navegación de la app TomTom GO (§103, 2026-12-05).
 *  Formato verificado en fuentes independientes (documentación de
 *  Cachly y el foro oficial de TomTom, con usuarios confirmándolo en
 *  TomTom GO 3.9.x): abre la app y COMIENZA la ruta hacia el destino.
 *  Exige COORDENADAS — la dirección se geocodifica antes con el
 *  endpoint del mapa en vivo (/api/crm/tomtom/route, llave TomTom
 *  solo server-side). TomTom no publica parámetros de ruta para
 *  plan.tomtom.com, por eso la vía es la app, no la web. */
export const tomtomGoLink = (p: LatLng): string =>
  "tomtomgo://x-callback-url/navigate?destination=" + p.lat + "," + p.lng

/** §216 — HERE WeGo gratis, TomTom FUERA de navegación (Miguel
 *  2026-12-11 noche: TomTom GO se paga, «quítalo» del selector
 *  navegar; en el mapa se queda. Escogió HERE WeGo gratis; si
 *  tenía TomTom guardado pasa a HERE). Enlace oficial HERE Deeplinking: /g = guidance
 *  (navegación activa), mylocation = su posición, m=d = carro. */
export const hereWeGoLink = (p: LatLng, title: string): string =>
  "https://share.here.com/g/mylocation/" + p.lat + "," + p.lng + "," + encodeURIComponent(title || "Destination") + "?m=d"

/** Abre HERE WeGo; si la app no responde en 2.5 s, onFallback
 *  muestra aviso claro y Google solo con el toque de Miguel. */
export function launchHereWeGo(p: LatLng, title: string, onFallback: () => void): void {
  let settled = false
  const cleanup = () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", onVis) }
  const onVis = () => { if (document.hidden) { settled = true; cleanup() } }
  const timer = window.setTimeout(() => { cleanup(); if (!settled && !document.hidden) onFallback() }, 2500)
  document.addEventListener("visibilitychange", onVis)
  window.addEventListener("pagehide", onVis)
  window.location.href = hereWeGoLink(p, title)
}

/** §171 — TomTom GO no respondió en este teléfono (app no instalada):
 *  se recuerda para no volver a disparar el esquema y caer en el
 *  «Safari cannot open the page because the address invalid» que
 *  Miguel vio el 2026-12-11. Volver a escoger TomTom en el selector
 *  limpia la marca (pudo instalarla entre tanto). */
export const TOMTOM_GO_MISSING_KEY = "claris_crm_tomtom_go_missing_v1"
export function tomtomGoMissing(): boolean {
  try { return localStorage.getItem(TOMTOM_GO_MISSING_KEY) === "1" } catch { return false }
}
export function clearTomtomGoMissing() {
  try { localStorage.removeItem(TOMTOM_GO_MISSING_KEY) } catch {}
}

/** Abre TomTom GO con el destino (§103; §171; §199).
 *  DEBE llamarse SÍNCRONO dentro del toque. §199 (Miguel en llamada
 *  2026-12-11 20:12 EST: «yo le he apretado TomTom y nunca abre
 *  TomTom»): la causa era doble. (1) Android llevaba
 *  el fallback web a Google: si TomTom GO no está instalado o
 *  no toma el esquema, Chrome abría Google EN SILENCIO y el botón
 *  decía «TomTom GO». (2) iOS marcaba la app «ausente» para siempre
 *  tras 1.8 s sin ocultarse la página y ya nunca volvía a intentarlo.
 *  Ahora: cada toque intenta TomTom de verdad (intent Android sin
 *  fallback web; esquema iOS directo) y si la página sigue visible
 *  a los 2.5 s corre onFallback, que muestra aviso claro con botón
 *  para Google — Google solo con el toque de Miguel, nunca silencio
 *  ni «address invalid». */
export function launchTomTomGo(p: LatLng, onFallback: () => void): void {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : ""
  let settled = false
  const cleanup = () => {
    window.clearTimeout(timer)
    document.removeEventListener("visibilitychange", onVis)
    window.removeEventListener("pagehide", onVis)
  }
  const onVis = () => {
    if (document.hidden) { settled = true; clearTomtomGoMissing(); cleanup() }
  }
  const timer = window.setTimeout(() => {
    cleanup()
    if (!settled && !document.hidden) onFallback()
  }, 2500)
  document.addEventListener("visibilitychange", onVis)
  window.addEventListener("pagehide", onVis)
  if (/Android/i.test(ua)) {
    window.location.href =
      "intent://x-callback-url/navigate?destination=" + p.lat + "," + p.lng +
      "#Intent;scheme=tomtomgo;package=com.tomtom.gplay.navapp;end"
    return
  }
  window.location.href = tomtomGoLink(p)
}
/** Ruta completa recogida → parada (si hay) → destino en UNA visita. */
export function googleRouteLink(r: CRMReservation, from: LatLng | null): string {
  let u =
    "https://www.google.com/maps/dir/?api=1&origin=" +
    (from ? `${from.lat},${from.lng}` : encodeURIComponent(r.pickupAddress || "")) +
    "&destination=" + encodeURIComponent(r.dropoffAddress || "")
  if (from && r.pickupAddress) u += "&waypoints=" + encodeURIComponent(r.pickupAddress)
  if (r.stopAddress) u += (from && r.pickupAddress ? "%7C" : "&waypoints=") + encodeURIComponent(r.stopAddress)
  return u
}
export const flightAwareLink = (flightNumber: string): string =>
  "https://www.flightaware.com/live/flight/" + encodeURIComponent(String(flightNumber || "").replace(/\s+/g, ""))
export const googleMapsLink = (q: string): string => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q)
export const appleMapsLink = (q: string): string => "https://maps.apple.com/?q=" + encodeURIComponent(q)

/* ── Cobro: datos, enlaces, QR y textos (spec §6) ────────────────── */
export const payIdOf = (vehicle: Vehicle, method: string): string =>
  method === "Zelle" ? vehicle.zelle : method === "Venmo" ? vehicle.venmo : method === "Cash App" ? vehicle.cashapp : method === "PayPal" ? vehicle.paypal : ""
export const payPhoneOf = (vehicle: Vehicle, method: string): string =>
  method === "Zelle" ? vehicle.zellePhone : method === "Venmo" ? vehicle.venmoPhone : method === "Cash App" ? vehicle.cashappPhone : method === "PayPal" ? vehicle.paypalPhone : ""

/** Demo values shipped in VEHICLE_DEFAULTS. They must never be sent to a client. */
export function isPlaceholderPayId(value: string): boolean {
  const v = String(value || "").trim().toLowerCase()
  if (!v) return true
  if (v.includes(".example")) return true
  if (v.includes("islandcitydemo")) return true
  if (v.includes("555") && v.includes("010")) return true
  return false
}

/** Datos de cobro DEMO guardados de antes del arreglo E2-4 (lote CRM
 *  2026-12-05): los defaults ya nacen vacíos, pero el registro guardado
 *  de Miguel traía los valores ficticios (demo@islandcity.example,
 *  (555) 010-1234, @IslandCityDemo, $IslandCityDemo) y Settings los
 *  mostraba como si fueran suyos mientras el resumen decía "Not set".
 *  Al cargar el vehículo, cualquier campo de cobro que sea un valor
 *  demo conocido (el mismo detector isPlaceholderPayId que ya bloquea
 *  el cobro) se limpia a "": la pantalla enseña "Not set" de verdad y
 *  ningún dato falso queda para copiar. No inventa valores reales. */
const PAY_ID_FIELDS = ["zelle", "venmo", "cashapp", "paypal"] as const
const PAY_PHONE_FIELDS = ["zellePhone", "venmoPhone", "cashappPhone", "paypalPhone"] as const
export function sanitizeVehiclePayments(vehicle: Vehicle): Vehicle {
  let changed = false
  const out = { ...vehicle }
  for (const k of [...PAY_ID_FIELDS, ...PAY_PHONE_FIELDS]) {
    const v = String(out[k] || "")
    if (v && isPlaceholderPayId(v)) {
      out[k] = ""
      changed = true
    }
  }
  return changed ? out : vehicle
}

/** True when this method can be used at charge time. Square, cash, on-account
 *  and bank transfer do not store a pay-to id here. */
export function paymentConfigured(vehicle: Vehicle, method: string): boolean {
  if (method === "Efectivo" || method === "Cuenta" || method === "Square" || method === "Bank Transfer") return true
  return !isPlaceholderPayId(payIdOf(vehicle, method))
}

/** QR photo saved once in Settings. Only a data-URL image is shown. */
export function payQrPhoto(vehicle: Vehicle, method: string): string {
  const photo =
    method === "Zelle" ? vehicle.zelleQr :
    method === "Venmo" ? vehicle.venmoQr :
    method === "Cash App" ? vehicle.cashappQr :
    method === "PayPal" ? vehicle.paypalQr : ""
  return typeof photo === "string" && photo.startsWith("data:image/") ? photo : ""
}
export const payLinkOf = (vehicle: Vehicle, method: string, amt: number, note: string): string => {
  if (method === "Venmo") {
    // An official Business Profile QR/share URL is used exactly as supplied.
    // Do not append amount/query parameters to Venmo's signed business QR URL.
    const businessUrl = String(vehicle.venmoBusinessProfileUrl || "").trim()
    if (/^https:\/\/(www\.)?venmo\.com\//i.test(businessUrl)) return businessUrl
    const u = (vehicle.venmo || "").replace(/^@/, "")
    return "https://venmo.com/" + u + (amt > 0 ? "?txn=pay&amount=" + amt.toFixed(2) + "&note=" + encodeURIComponent(note) : "")
  }
  if (method === "Cash App") {
    const t = (vehicle.cashapp || "").replace(/^\$/, "")
    return "https://cash.app/$" + t + (amt > 0 ? "/" + amt.toFixed(2) : "")
  }
  if (method === "PayPal") {
    const id = String(vehicle.paypal || "").trim()
    if (/^https:\/\//i.test(id)) return id
    if (id.includes("@")) return ""
    const handle = id.replace(/^@/, "")
    if (!handle) return ""
    return "https://paypal.me/" + encodeURIComponent(handle) + (amt > 0 ? "/" + amt.toFixed(2) : "")
  }
  return ""
}
/** Contenido del QR por app (decisión Gemini 2026-11-28, spec §6):
 *  Zelle = solo el identificador; Venmo/Cash App = el enlace con monto. */
export const payQrPayload = (vehicle: Vehicle, method: string, amt: number, note: string): string =>
  method === "Zelle" ? payIdOf(vehicle, "Zelle") : payLinkOf(vehicle, method, amt, note)
export function payInfoText(vehicle: Vehicle, method: string, amt: number): string {
  if (method === "Bank Transfer") return "Bank Transfer: request verified business bank details before sending" + (amt > 0 ? " · Amount " + money(amt) : "")
  const id = payIdOf(vehicle, method)
  const tel = payPhoneOf(vehicle, method)
  return method + ": " + id + (tel ? " · Tel " + tel : "") + (amt > 0 ? " · Amount " + money(amt) : "")
}
export function paySendText(vehicle: Vehicle, method: string, amt: number, firstName: string): string {
  const who = firstName || "there"
  if (method === "Bank Transfer") return "Hello " + who + ", you can pay " + money(amt) + " by bank transfer. Please contact Island City Transit for verified business bank details before sending. Thank you! — Miguel"
  const id = payIdOf(vehicle, method)
  const tel = payPhoneOf(vehicle, method)
  const link = payLinkOf(vehicle, method, amt, "Island City Transit")
  if (method === "Cash App" || method === "Venmo" || method === "PayPal") {
    return (
      "Hello " + who + ", you can pay " + money(amt) + " with " + payLabel(method) +
      ". Scan the QR on my screen" + (link ? ", or open " + link : "") +
      (id ? ". Account: " + id : "") +
      (tel ? ". Phone on that account: " + tel : "") +
      ". Thank you! — Miguel"
    )
  }
  return (
    "Hello " + who + ", you can pay " + money(amt) + " by " + payLabel(method) + ": " + id +
    (tel ? " (tel " + tel + ")" : "") + (link ? " — " + link : "") + ". Thank you! — Miguel"
  )
}
export function zelleSendText(vehicle: Vehicle, amt: number, firstName: string): string {
  const id = payIdOf(vehicle, "Zelle")
  const tel = payPhoneOf(vehicle, "Zelle")
  return (
    "Hello " + firstName + ", you can pay " + money(amt) + " by Zelle: send it to " + id +
    (tel ? " — the phone linked to that account is " + tel : "") +
    ". Zelle does not allow pre-filling the amount, so please enter " + money(amt) + " when you send it. Thank you! — Miguel"
  )
}
