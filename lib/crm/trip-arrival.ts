export type GeoPoint = { latitude: number; longitude: number }
export type ArrivalFix = GeoPoint & { accuracy: number; capturedAt: string }
export type ArrivalFixResult =
  | { ok: true; distanceMeters: number }
  | { ok: false; reason: "invalid_coordinates" | "inaccurate" | "stale" | "future" | "too_far" }

export const ARRIVAL_RADIUS_METERS = 100
export const ARRIVAL_MAX_ACCURACY_METERS = 50
export const ARRIVAL_MAX_AGE_MS = 60_000
const FUTURE_CLOCK_SKEW_MS = 5_000
const EARTH_RADIUS_METERS = 6_371_000

function validPoint(point: GeoPoint): boolean {
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
    point.latitude >= -90 && point.latitude <= 90 &&
    point.longitude >= -180 && point.longitude <= 180
}

export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const rad = (v: number) => (v * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const lat1 = rad(a.latitude)
  const lat2 = rad(b.latitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function validateArrivalFix(fix: ArrivalFix, pickup: GeoPoint, nowMs = Date.now()): ArrivalFixResult {
  if (!validPoint(fix) || !validPoint(pickup) || !Number.isFinite(fix.accuracy) || !fix.capturedAt) {
    return { ok: false, reason: "invalid_coordinates" }
  }
  if (fix.accuracy <= 0 || fix.accuracy > ARRIVAL_MAX_ACCURACY_METERS) return { ok: false, reason: "inaccurate" }
  const capturedMs = Date.parse(fix.capturedAt)
  if (!Number.isFinite(capturedMs)) return { ok: false, reason: "invalid_coordinates" }
  if (capturedMs > nowMs + FUTURE_CLOCK_SKEW_MS) return { ok: false, reason: "future" }
  if (nowMs - capturedMs > ARRIVAL_MAX_AGE_MS) return { ok: false, reason: "stale" }
  const distance = distanceMeters(fix, pickup)
  if (!Number.isFinite(distance) || distance > ARRIVAL_RADIUS_METERS) return { ok: false, reason: "too_far" }
  return { ok: true, distanceMeters: Math.round(distance * 10) / 10 }
}
