/**
 * §299 — LENTE, agente dedicado al escáner (orden de Miguel
 * 2026-12-26 06:45 EST: «el escáner no está extrayendo la
 * información correcta, quiero un agente especialmente para el
 * escáner»). Caso vivo Mark/Lyft 06:42 EST: fare guardado 2365 con
 * notas del lector «Earnings amount not visible», cliente «Mark»
 * creado para un trabajo Lyft, formulario del escáner abierto
 * ofreciendo guardar otra vez, estado Requested en lista e
 * In Progress en detalle, y mapa con A en Illinois y B en
 * Texas/Luisiana (coordenadas null, geocodificación nacional sin
 * sesgo de una dirección sin ciudad).
 *
 * Reglas fijas de extracción, generales para toda puerta:
 * - Monto no visible = monto vacío / NEEDS REVIEW. Nunca un número
 *   tomado de otra parte de la pantalla ni un precio sugerido
 *   escrito como si fuera el fare extraído.
 * - Trabajo de plataforma no crea cliente ni mensajes.
 * - Una ruta imposible para el área de servicio (geocodificación a
 *   otro estado) no alimenta precio ni mapa: se descarta y se
 *   marca, no se pinta en Illinois/Texas.
 * - Un solo estado: el del record, en lista y en detalle.
 */

const PLATFORM_RE =
  /\b(uber|lyft|empower|throo|aventus|classic\s*ryde|myle|vibe|dispatch)/i

export function isPlatformSource(sourcePlatform: unknown): boolean {
  return PLATFORM_RE.test(String(sourcePlatform || ""))
}

export function isDispatchNotes(notes: unknown): boolean {
  return /dispatch platform\s*:/i.test(String(notes || ""))
}

const FARE_NOT_VISIBLE_RE =
  /(earnings|fare|amount|price|total)[^.]{0,40}\bnot\s+(visible|shown|displayed|available)\b|\bnot\s+(visible|shown|displayed)\b[^.]{0,40}(earnings|fare|amount|price)|\bno\s+(visible\s+)?(fare|earnings|amount|price)\b/i

export function fareNotVisible(
  notes: unknown,
  missingFields: unknown,
  uncertainFields: unknown,
): boolean {
  if (FARE_NOT_VISIBLE_RE.test(String(notes || ""))) return true
  const lists = [missingFields, uncertainFields]
  for (const list of lists) {
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (/\b(fare|earnings|amount|price)\b/i.test(String(item || ""))) return true
    }
  }
  return false
}

/** Ruta creíble para cotizar/pintar en el área de servicio de
 *  Miguel (NY/Long Island/NJ/CT y alrededores). Una ruta de
 *  1,000 millas nació de geocodificar a otro estado: no cotiza. */
export function plausibleServiceRoute(mi: number, mins: number): boolean {
  return (
    Number.isFinite(mi) && Number.isFinite(mins) &&
    mi > 0 && mins > 0 && mi <= 300 && mins <= 480
  )
}

/** El precio sugerido jamás se escribe solo por encima de este
 *  techo: se muestra en el panel para que Miguel decida. */
export const SUGGESTED_AUTOFILL_MAX = 600

export type GeoPoint = { lat: number; lng: number }

/** Centro del área de servicio (NYC) para sesgar la
 *  geocodificación de direcciones sin ciudad/estado. */
export const SERVICE_CENTER: GeoPoint = { lat: 40.7128, lng: -74.006 }

export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

const AIRPORT_POINTS: Array<[RegExp, GeoPoint]> = [
  [/\bjfk\b|kennedy international/i, { lat: 40.6413, lng: -73.7781 }],
  [/\blga\b|laguardia/i, { lat: 40.7769, lng: -73.874 }],
  [/\bewr\b|newark liberty/i, { lat: 40.6895, lng: -74.1745 }],
  [/\bisp\b|macarthur/i, { lat: 40.7952, lng: -73.1002 }],
  [/\bhpn\b|westchester county airport/i, { lat: 41.067, lng: -73.7076 }],
]

/** Aeropuerto nombrado en la dirección = punto conocido, nunca
 *  geocodificado a otro estado por el nombre del terminal. */
export function airportPoint(address: unknown): GeoPoint | null {
  const s = String(address || "")
  for (const [re, point] of AIRPORT_POINTS) if (re.test(s)) return point
  return null
}

/** ¿Se acepta este punto para esta dirección? Una dirección sin
 *  estado ni ZIP que geocodifica a más de 350 km del área de
 *  servicio es otra ciudad con la misma calle: se rechaza
 *  (POR CONFIRMAR) en vez de pintarse en otro estado. Con estado
 *  o ZIP explícito, el viaje puede ser interestatal y se acepta. */
export function geocodeAcceptable(address: unknown, point: GeoPoint): boolean {
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return false
  const s = String(address || "")
  const hasStateOrZip = /\b[A-Z]{2}\b/.test(s) || /\b\d{5}(-\d{4})?\b/.test(s)
  if (hasStateOrZip) return true
  return distanceKm(SERVICE_CENTER, point) <= 350
}

/** Un solo estado en lista y detalle: In Progress solo cuando el
 *  viaje empezó (etapa enroute/arrived/onboard); antes manda el
 *  estado del record (Requested/Confirmed). */
export function tripStatusLabel(status: unknown, stage: unknown): string {
  const st = String(status || "")
  if (st === "Completed" || st === "Cancelled") return st
  const sg = String(stage || "")
  if (sg === "enroute" || sg === "arrived" || sg === "onboard") return "In Progress"
  return st || "Requested"
}
