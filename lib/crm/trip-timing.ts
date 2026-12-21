/**
 * Deterministic trip-stage and waiting-time calculations.
 * Wait duration is derived from absolute server-persisted timestamps,
 * never from a browser interval or a counter stored only in component state.
 */
export type TripStage = "" | "enroute" | "arrived" | "onboard"

export type TripTimingFields = {
  stage?: string
  status?: string
  paid?: boolean
  updatedAt?: string
  pickupKind?: string
  flightStatus?: string
  flightLandedAt?: string
  arrivedAt?: string
  waitMinutes?: string
}

export function waitStartedAt(trip: TripTimingFields): string {
  if (trip.flightStatus === "landed" && trip.flightLandedAt) return trip.flightLandedAt
  return trip.arrivedAt || ""
}

export function elapsedWaitMinutes(trip: TripTimingFields, nowMs = Date.now()): number {
  const anchor = waitStartedAt(trip)
  if (!anchor) return Math.max(0, Math.floor(Number(trip.waitMinutes) || 0))
  const startedMs = Date.parse(anchor)
  if (!Number.isFinite(startedMs)) return Math.max(0, Math.floor(Number(trip.waitMinutes) || 0))
  /* §290 (Miguel 2026-12-21 13:24 EST, foto $335): el reloj de espera
     NUNCA se detenía — arrivedAt 9:03 AM seguía sumando $1/min tras
     completar y cobrar, y a la 1:24 PM el fee fantasma era $245.
     Viaje Completed/Cancelled, pagado u onboard: la espera se congela
     en el instante de cierre (updatedAt), nunca crece con la hora. */
  let endMs = nowMs
  if (trip.status === "Completed" || trip.status === "Cancelled" || trip.paid || trip.stage === "onboard") {
    const closedMs = Date.parse(trip.updatedAt || "")
    endMs = Number.isFinite(closedMs) ? Math.min(nowMs, closedMs) : startedMs
  }
  return Math.max(0, Math.floor((endMs - startedMs) / 60_000))
}

export function nextTripStagePatch(stage: string, nowIso = new Date().toISOString()): {
  stage: TripStage
  arrivedAt?: string
  tollHits?: string[]
  updatedAt: string
} | null {
  const flow: TripStage[] = ["", "enroute", "arrived", "onboard"]
  const index = flow.indexOf(stage as TripStage)
  if (index < 0 || index >= flow.length - 1) return null
  const next = flow[index + 1]
  return {
    stage: next,
    updatedAt: nowIso,
    ...(next === "enroute" ? { tollHits: [] } : {}),
    ...(next === "arrived" ? { arrivedAt: nowIso } : {}),
  }
}
