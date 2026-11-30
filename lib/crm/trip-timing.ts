/**
 * Deterministic trip-stage and waiting-time calculations.
 * Wait duration is derived from absolute server-persisted timestamps,
 * never from a browser interval or a counter stored only in component state.
 */
export type TripStage = "" | "enroute" | "arrived" | "onboard"

export type TripTimingFields = {
  stage?: string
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
  return Math.max(0, Math.floor((nowMs - startedMs) / 60_000))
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
