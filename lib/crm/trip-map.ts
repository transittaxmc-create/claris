/**
 * MAPA EN VIVO del Trip Detail — funciones puras (sin React, sin red,
 * SIN llave): matemática de teselas Web Mercator, encaje de la vista,
 * plan de waypoints por etapa, parseo de la respuesta de routing de
 * TomTom y formato del ETA.
 *
 * El proveedor es TomTom (orden de Miguel, 2026-12-01 ~21:23 EST —
 * "Pero pon TomTom"). La llave vive SOLO en el servidor: las rutas
 * /api/crm/tomtom/* la resuelven en el servidor (entorno o Settings)
 * y este módulo — que viaja al cliente — no contiene ni la llave ni
 * URLs del proveedor: las teselas se piden al proxy propio
 * (/api/crm/tomtom/tile/…) y la ruta al endpoint propio
 * (/api/crm/tomtom/route), que llama a TomTom con traffic=true y
 * devuelve el JSON ya parseado con las formas de aquí.
 */

export type MapPoint = { lat: number; lng: number }
export type MapTile = { x: number; y: number; z: number; left: number; top: number }
export type MapView = {
  zoom: number
  centerLat: number
  centerLng: number
  originX: number
  originY: number
  tiles: MapTile[]
}
export type PointPx = { x: number; y: number }
export type RouteLeg = { durationTrafficS: number; durationNoTrafficS: number; distanceM: number }
export type ParsedRoute = {
  legs: RouteLeg[]
  geometry: MapPoint[]
  durationTrafficS: number
  durationNoTrafficS: number
  distanceM: number
}
export type RouteSlot = { point: MapPoint | null; address: string }
export type RoutePlan = { slots: RouteSlot[]; etaLeg: number; target: "pickup" | "destination" }
export type EtaParts = { mins: number; miles: string }

const TILE = 256
const MAX_LAT = 85.05112878

/** Tesela del mapa: SIEMPRE el proxy server-side propio (la llave de
 *  TomTom nunca viaja al cliente). */
export const tilePath = (z: number, x: number, y: number): string =>
  `/api/crm/tomtom/tile/${z}/${x}/${y}`

export const worldX = (lng: number, zoom: number): number =>
  ((lng + 180) / 360) * TILE * Math.pow(2, zoom)

export const worldY = (lat: number, zoom: number): number => {
  const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat))
  const sin = Math.sin((clamped * Math.PI) / 180)
  return (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * TILE * Math.pow(2, zoom)
}

/** Vista que encaja todos los puntos en el contenedor: centro, zoom
 *  (3–16; un solo punto = 15) y la lista de teselas que lo cubren con
 *  su posición CSS relativa al contenedor. */
export const fitMapView = (points: MapPoint[], width: number, height: number): MapView => {
  const w = Math.max(120, width || 360)
  const h = Math.max(120, height || 200)
  const pad = 46
  let minLat = 90
  let maxLat = -90
  let minLng = 180
  let maxLng = -180
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat
    if (p.lat > maxLat) maxLat = p.lat
    if (p.lng < minLng) minLng = p.lng
    if (p.lng > maxLng) maxLng = p.lng
  }
  const centerLat = (minLat + maxLat) / 2
  const centerLng = (minLng + maxLng) / 2
  let zoom = 15
  if (points.length > 1) {
    const dx0 = worldX(maxLng, 0) - worldX(minLng, 0)
    const dy0 = worldY(minLat, 0) - worldY(maxLat, 0)
    const zx = dx0 > 0.01 ? Math.log2(Math.max(1, w - pad * 2) / dx0) : 16
    const zy = dy0 > 0.01 ? Math.log2(Math.max(1, h - pad * 2) / dy0) : 16
    zoom = Math.max(3, Math.min(16, Math.floor(Math.min(zx, zy))))
  }
  const originX = worldX(centerLng, zoom) - w / 2
  const originY = worldY(centerLat, zoom) - h / 2
  const maxTile = Math.pow(2, zoom) - 1
  const x0 = Math.max(0, Math.floor(originX / TILE))
  const x1 = Math.min(maxTile, Math.floor((originX + w - 1) / TILE))
  const y0 = Math.max(0, Math.floor(originY / TILE))
  const y1 = Math.min(maxTile, Math.floor((originY + h - 1) / TILE))
  const tiles: MapTile[] = []
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      tiles.push({ x: tx, y: ty, z: zoom, left: tx * TILE - originX, top: ty * TILE - originY })
    }
  }
  return { zoom, centerLat, centerLng, originX, originY, tiles }
}

export const projectPoint = (lat: number, lng: number, view: MapView): PointPx => ({
  x: worldX(lng, view.zoom) - view.originX,
  y: worldY(lat, view.zoom) - view.originY,
})

const hasSlot = (s: RouteSlot): boolean => !!s.point || !!s.address.trim()

/**
 * Plan de ruta según la etapa — qué waypoints van a TomTom y cuál
 * tramo (leg) es EL ETA que se muestra:
 * - Sin etapa / en camino: yo → recogida → destino (el ETA es mi
 *   tramo a la recogida). Sin mi GPS: recogida → destino.
 * - Llegado (esperando): recogida → destino (o yo → destino).
 * - Pasajero a bordo: yo → destino (o recogida → destino sin GPS).
 * Devuelve null si no hay ruta posible (falta el destino y no hay
 * par recogida←→yo que rutear).
 */
export const planWaypoints = (
  stage: string,
  me: MapPoint | null,
  pickup: RouteSlot,
  dest: RouteSlot,
): RoutePlan | null => {
  const meSlot: RouteSlot = { point: me, address: "" }
  if (stage === "onboard") {
    if (me && hasSlot(dest)) return { slots: [meSlot, dest], etaLeg: 0, target: "destination" }
    if (hasSlot(pickup) && hasSlot(dest)) return { slots: [pickup, dest], etaLeg: 0, target: "destination" }
    return null
  }
  if (stage === "arrived") {
    if (hasSlot(pickup) && hasSlot(dest)) return { slots: [pickup, dest], etaLeg: 0, target: "destination" }
    if (me && hasSlot(dest)) return { slots: [meSlot, dest], etaLeg: 0, target: "destination" }
    return null
  }
  // "" (sin salir) o "enroute"
  if (me && hasSlot(pickup) && hasSlot(dest)) return { slots: [meSlot, pickup, dest], etaLeg: 0, target: "pickup" }
  if (me && hasSlot(pickup)) return { slots: [meSlot, pickup], etaLeg: 0, target: "pickup" }
  if (hasSlot(pickup) && hasSlot(dest)) return { slots: [pickup, dest], etaLeg: 0, target: "destination" }
  if (me && hasSlot(dest)) return { slots: [meSlot, dest], etaLeg: 0, target: "destination" }
  return null
}

/**
 * Parseo de la respuesta de TomTom Routing (calculateRoute con
 * traffic=true y computeTravelTimeFor=all): por tramo, el tiempo
 * CON tráfico (travelTimeInSeconds), el tiempo SIN tráfico
 * (noTrafficTravelTimeInSeconds; si no viene, se deriva restando
 * trafficDelayInSeconds) y la distancia; más la geometría completa
 * (legs[].points, que TomTom da como {latitude, longitude}).
 */
export const parseTomTomRoute = (data: unknown): ParsedRoute | null => {
  const root = data as { routes?: Array<{ legs?: unknown[] }> } | null
  const route = root?.routes?.[0]
  if (!route || !Array.isArray(route.legs) || route.legs.length === 0) return null
  const legs: RouteLeg[] = []
  const geometry: MapPoint[] = []
  for (const rawLeg of route.legs) {
    const leg = rawLeg as {
      summary?: {
        travelTimeInSeconds?: number
        noTrafficTravelTimeInSeconds?: number
        trafficDelayInSeconds?: number
        lengthInMeters?: number
      }
      points?: Array<{ latitude?: number; longitude?: number }>
    }
    const s = leg.summary ?? {}
    const traffic = Number(s.travelTimeInSeconds) || 0
    const noTraffic =
      s.noTrafficTravelTimeInSeconds != null
        ? Number(s.noTrafficTravelTimeInSeconds) || 0
        : Math.max(0, traffic - (Number(s.trafficDelayInSeconds) || 0))
    legs.push({ durationTrafficS: traffic, durationNoTrafficS: noTraffic, distanceM: Number(s.lengthInMeters) || 0 })
    for (const p of leg.points ?? []) {
      const lat = Number(p.latitude)
      const lng = Number(p.longitude)
      if (Number.isFinite(lat) && Number.isFinite(lng)) geometry.push({ lat, lng })
    }
  }
  return {
    legs,
    geometry,
    durationTrafficS: legs.reduce((a, l) => a + l.durationTrafficS, 0),
    durationNoTrafficS: legs.reduce((a, l) => a + l.durationNoTrafficS, 0),
    distanceM: legs.reduce((a, l) => a + l.distanceM, 0),
  }
}

/** ETA en las unidades de la foto: minutos enteros (mínimo 1) y
 *  millas con un decimal. */
export const formatEta = (durationS: number, distanceM: number): EtaParts => ({
  mins: Math.max(1, Math.round((Number(durationS) || 0) / 60)),
  miles: ((Number(distanceM) || 0) / 1609.344).toFixed(1),
})
