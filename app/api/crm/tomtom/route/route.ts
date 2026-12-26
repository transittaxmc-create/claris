import { NextResponse } from "next/server"
import { isSameOriginRequest } from "@/lib/crm-push"
import { parseTomTomRoute, type MapPoint } from "@/lib/crm/trip-map"
import { getTomTomKey } from "@/lib/crm/tomtom-key"
import { SERVICE_CENTER, airportPoint, geocodeAcceptable } from "@/lib/crm/scanner-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * MAPA EN VIVO del Trip Detail — ruta de TomTom, SOLO server-side
 * (manual §66). La llave se resuelve en lib/crm/tomtom-key.ts
 * (variable TOMTOM_API_KEY, o la que Miguel guardó en Settings →
 * TomTom) y NUNCA sale al cliente: este endpoint recibe los
 * waypoints (coordenadas o dirección), geocodifica con TomTom
 * Search lo que falte y pide la ruta a TomTom Routing con
 * traffic=true y computeTravelTimeFor=all (ETA con tráfico en vivo
 * y sin tráfico, como en la foto de diseño). Sin llave configurada
 * responde { configured: false } y el bloque del viaje lo dice tal
 * cual — no se pinta ningún mapa falso.
 */

type WaypointIn = { lat?: unknown; lng?: unknown; address?: unknown }

const validPoint = (w: WaypointIn): MapPoint | null => {
  const lat = Number(w.lat)
  const lng = Number(w.lng)
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return { lat, lng }
  }
  return null
}

const geocode = async (key: string, query: string): Promise<MapPoint | null> => {
  // §299 LENTE: a named airport is a known point; an address with no
  // city/state is geocoded BIASED to the service area and a result in
  // another state is rejected, never painted. Case Mark/Lyft
  // 2026-12-26: "533 N Lewis Ave" (no city) landed in Illinois and
  // JFK Terminal 4 in Texas/Louisiana, bounds opened to the whole US.
  const airport = airportPoint(query)
  if (airport) return airport
  const url = `https://api.tomtom.com/search/2/geocode/${encodeURIComponent(query)}.json?key=${encodeURIComponent(key)}&countrySet=US&limit=5&lat=${SERVICE_CENTER.lat}&lon=${SERVICE_CENTER.lng}&radius=200000`
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) return null
  const data = (await res.json()) as { results?: Array<{ position?: { lat?: number; lon?: number } }> }
  for (const row of data.results ?? []) {
    const lat = Number(row.position?.lat)
    const lng = Number(row.position?.lon)
    if (Number.isFinite(lat) && Number.isFinite(lng) && geocodeAcceptable(query, { lat, lng })) {
      return { lat, lng }
    }
  }
  return null
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "same_origin_required" }, { status: 403 })
  }
  const key = await getTomTomKey()
  let body: { probe?: unknown; waypoints?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }
  // Sonda de configuración: el bloque pregunta si hay llave antes de
  // pintar teselas (que también pasan por el proxy server-side).
  if (body.probe === true) {
    return NextResponse.json({ configured: !!key })
  }
  /* §171 — GEOCODIFICAR SOLO, para el botón Navigate: abrir TomTom
     GO exige coordenadas, y eso NO puede depender de la llave del
     mapa en vivo (Miguel: «TomTom map is off» y Navigate caía en
     Safari inválido). Con llave se geocodifica con TomTom; sin
     llave, con OpenStreetMap Nominatim (server-side, una dirección
     por llamada). Devuelve solo el punto; ninguna llave sale. */
  if ((body as { geocodeOnly?: unknown }).geocodeOnly === true) {
    const address = typeof (body as { address?: unknown }).address === "string"
      ? String((body as { address?: unknown }).address).trim().slice(0, 300)
      : ""
    if (address.length < 3) return NextResponse.json({ error: "address_required" }, { status: 400 })
    try {
      let point = airportPoint(address) || (key ? await geocode(key, address) : null)
      if (!point) {
        const res = await fetch(
          "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=us&viewbox=-75.8,42.6,-71.2,39.2&q=" + encodeURIComponent(address),
          { headers: { "User-Agent": "CopilotoV7/1.0 (Island City Transit)" }, signal: AbortSignal.timeout(8000) },
        )
        if (res.ok) {
          const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>
          for (const row of rows ?? []) {
            const lat = Number(row.lat)
            const lng = Number(row.lon)
            if (Number.isFinite(lat) && Number.isFinite(lng) && geocodeAcceptable(address, { lat, lng })) {
              point = { lat, lng }
              break
            }
          }
        }
      }
      if (!point) return NextResponse.json({ error: "waypoint_unresolved" }, { status: 422 })
      return NextResponse.json({ configured: !!key, point })
    } catch {
      return NextResponse.json({ error: "geocode_unavailable" }, { status: 502 })
    }
  }
  if (!key) {
    return NextResponse.json({ configured: false })
  }
  const raw = Array.isArray(body.waypoints) ? (body.waypoints as WaypointIn[]) : []
  if (raw.length < 2 || raw.length > 4) {
    return NextResponse.json({ error: "waypoints_required" }, { status: 400 })
  }
  try {
    const points: MapPoint[] = []
    for (const w of raw) {
      const p = validPoint(w)
      if (p) {
        points.push(p)
        continue
      }
      const address = typeof w.address === "string" ? w.address.trim().slice(0, 300) : ""
      if (address.length < 3) {
        return NextResponse.json({ configured: true, error: "waypoint_unresolved" }, { status: 422 })
      }
      const g = await geocode(key, address)
      if (!g) {
        return NextResponse.json({ configured: true, error: "waypoint_unresolved" }, { status: 422 })
      }
      points.push(g)
    }
    const locs = points.map((p) => `${p.lat},${p.lng}`).join(":")
    const url =
      `https://api.tomtom.com/routing/1/calculateRoute/${locs}/json?key=${encodeURIComponent(key)}` +
      `&traffic=true&travelMode=car&routeType=fastest&computeTravelTimeFor=all`
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) })
    if (!res.ok) {
      return NextResponse.json({ configured: true, error: "route_unavailable" }, { status: 502 })
    }
    const parsed = parseTomTomRoute(await res.json())
    if (!parsed) {
      return NextResponse.json({ configured: true, error: "route_unavailable" }, { status: 502 })
    }
    return NextResponse.json({ configured: true, points, ...parsed })
  } catch {
    return NextResponse.json({ configured: true, error: "route_unavailable" }, { status: 502 })
  }
}
