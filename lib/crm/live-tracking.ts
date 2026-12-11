/** §172 — TRACKING TIPO UBER (Miguel 2026-12-11 10:24 EST): el
 *  mensaje ON MY WAY que Miguel confirma en la app lleva un link;
 *  el cliente lo toca y ve el mapita con la posición en vivo de
 *  Miguel + minutos, sin instalar nada. Link seguro por viaje
 *  (token aleatorio), expira al completar/cancelar o a las 3 horas.
 *  La posición solo se publica mientras el viaje está activo y
 *  Miguel envió el mensaje. Nada automático a ningún cliente. */
export interface LiveTracking {
  token: string
  reservationId: string
  pickupAddress: string
  pickupTime: string
  driverName: string
  lat: number | null
  lng: number | null
  pickupLat: number | null
  pickupLng: number | null
  updatedAt: string
  expiresAt: string
  active: boolean
}
export const TRACK_TTL_MS = 3 * 60 * 60 * 1000
export function trackActive(t: LiveTracking | null | undefined, now = Date.now()): boolean {
  return !!t && t.active && !!t.token && Date.parse(t.expiresAt || "") > now
}
export function haversineMiles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 3958.8, dLat = ((bLat - aLat) * Math.PI) / 180, dLng = ((bLng - aLng) * Math.PI) / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}
/** Minutos aproximados a la recogida (urbano ~22 mph + 2 min). */
export function etaMinutes(t: LiveTracking): number | null {
  if (t.lat == null || t.lng == null || t.pickupLat == null || t.pickupLng == null) return null
  const mi = haversineMiles(t.lat, t.lng, t.pickupLat, t.pickupLng)
  return Math.max(1, Math.round((mi / 22) * 60) + 2)
}
