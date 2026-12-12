"use client"

/**
 * MAPA EN VIVO del Trip Detail (manual §66) — el bloque de la foto
 * oscura de diseño: mapa TomTom con mi posición (el GPS del teléfono
 * que ya vigila crm-screen), la recogida y el destino, la ruta por
 * carretera y el ETA CON tráfico en vivo: "ETA: X min • Y min with
 * Traffic".
 *
 * Proveedor: TomTom, por orden de Miguel (2026-12-01 ~21:23 EST).
 * La llave NUNCA llega aquí: las teselas se piden al proxy propio
 * (/api/crm/tomtom/tile/…) y la ruta al endpoint propio
 * (/api/crm/tomtom/route), ambos server-side con TOMTOM_API_KEY.
 * Sin llave, el servidor responde configured:false y el bloque lo
 * dice tal cual — no se pinta ningún mapa falso.
 *
 * La pastilla "Location sharing" es el elemento visual de la foto:
 * dice que MI posición en vivo está pintada en MI mapa. Nada se
 * transmite al pasajero (eso sería otra función, con su orden).
 *
 * La matemática (teselas, encaje, plan por etapa, parseo de TomTom)
 * vive pura y probada en lib/crm/trip-map.ts.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import type { CrmCtx } from "./ctx"
import type { CRMReservation } from "./types"
import { tx } from "./i18n"
import { NavAppSegment, type NavApp } from "./nav-app"
import {
  fitMapView,
  formatEta,
  planWaypoints,
  projectPoint,
  tilePath,
  type MapPoint,
  type ParsedRoute,
  type RouteSlot,
} from "@/lib/crm/trip-map"

type RouteData = ParsedRoute & { points: MapPoint[] }

const slotOf = (lat?: number, lng?: number, address?: string): RouteSlot => ({
  point:
    typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng }
      : null,
  address: (address ?? "").trim(),
})

export function TripMapBlock({
  ctx,
  r,
  navApp,
  onNavAppChange,
  etaFallback,
}: {
  ctx: CrmCtx
  r: CRMReservation
  navApp?: NavApp
  onNavAppChange?: (app: NavApp) => void
  /* §215: ETA/millas de la ruta calculada, para que la pill del
     borde salga aunque TomTom tarde o falle (foto 23:05 sin ETA). */
  etaFallback?: { mins: number; miles: number } | null
}) {
  const gpsReady = ctx.gps.status === "ready"
  const me: MapPoint | null =
    gpsReady && typeof ctx.gps.lat === "number" && typeof ctx.gps.lng === "number"
      ? { lat: ctx.gps.lat, lng: ctx.gps.lng }
      : null
  const pickup = useMemo(
    () => slotOf(r.pickupLatitude, r.pickupLongitude, r.pickupAddress),
    [r.pickupLatitude, r.pickupLongitude, r.pickupAddress],
  )
  const dest = useMemo(
    () => slotOf(r.dropoffLatitude, r.dropoffLongitude, r.dropoffAddress),
    [r.dropoffLatitude, r.dropoffLongitude, r.dropoffAddress],
  )
  const plan = useMemo(() => planWaypoints(r.stage, me, pickup, dest), [r.stage, me, pickup, dest])

  const [configured, setConfigured] = useState<boolean | null>(null)
  const [routeData, setRouteData] = useState<RouteData | null>(null)
  const [routeError, setRouteError] = useState(false)
  const fetchKeyRef = useRef("")
  const lastFetchRef = useRef(0)

  // ¿Hay llave de TomTom en el servidor? (sonda sin coste de ruta)
  useEffect(() => {
    /* §171: un fallo de red de la sonda NO es «falta la llave» —
       a las 09:57 el mapa pintaba y a las 10:11 decía key missing.
       Se reintenta una vez; si sigue fallando queda desconocido
       (null) y el bloque se compacta sin acusar la llave. */
    let alive = true
    const probe = (retry: boolean) => {
      fetch("/api/crm/tomtom/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ probe: true }),
      })
        .then((res) => res.json())
        .then((data: { configured?: boolean }) => {
          if (alive) setConfigured(!!data.configured)
        })
        .catch(() => {
          if (alive && retry) window.setTimeout(() => { if (alive) probe(false) }, 3000)
        })
    }
    probe(true)
    return () => {
      alive = false
    }
  }, [])

  // La ruta de TomTom (traffic=true en el servidor), con freno:
  // solo se repide si cambió la etapa, mi posición se movió ~100 m
  // o cambió un extremo — y nunca más de una vez cada 30 s.
  useEffect(() => {
    if (!plan || configured === false) return
    const key = JSON.stringify(
      plan.slots.map((s) =>
        s.point ? [Math.round(s.point.lat * 1000) / 1000, Math.round(s.point.lng * 1000) / 1000] : [s.address],
      ),
    )
    const now = Date.now()
    if (key === fetchKeyRef.current || now - lastFetchRef.current < 30000) return
    fetchKeyRef.current = key
    lastFetchRef.current = now
    let alive = true
    fetch("/api/crm/tomtom/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        waypoints: plan.slots.map((s) => (s.point ? { lat: s.point.lat, lng: s.point.lng } : { address: s.address })),
      }),
    })
      .then((res) => res.json())
      .then((data: { configured?: boolean; error?: string; points?: MapPoint[] } & Partial<ParsedRoute>) => {
        if (!alive) return
        if (data.configured === false) {
          setConfigured(false)
          return
        }
        if (data.error || !Array.isArray(data.legs) || !Array.isArray(data.points)) {
          setRouteError(true)
          return
        }
        setRouteError(false)
        setRouteData({
          legs: data.legs,
          geometry: data.geometry ?? [],
          durationTrafficS: data.durationTrafficS ?? 0,
          durationNoTrafficS: data.durationNoTrafficS ?? 0,
          distanceM: data.distanceM ?? 0,
          points: data.points,
        })
      })
      .catch(() => {
        if (alive) setRouteError(true)
      })
    return () => {
      alive = false
    }
  }, [plan, configured])

  /* §212 (foto Miguel 22:15): sin ruta cargada el mapa solo encajaba
     el carro y los pins pickup/drop-off nunca salían. Geocodifica
     cada dirección por separado (endpoint existente) para que los
     tres puntos existan aunque la ruta falle o tarde. */
  const [geoPoints, setGeoPoints] = useState<Record<string, MapPoint>>({})
  useEffect(() => {
    let alive = true
    for (const slot of [pickup, dest]) {
      const addr = slot.address
      if (!addr || slot.point || geoPoints[addr]) continue
      fetch("/api/crm/tomtom/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ geocodeOnly: true, address: addr }),
      })
        .then((res) => res.json())
        .then((data: { point?: MapPoint }) => {
          if (alive && data?.point) setGeoPoints((g) => ({ ...g, [addr]: data.point as MapPoint }))
        })
        .catch(() => {})
    }
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup.address, dest.address])

  // Puntos resueltos (el servidor geocodifica lo que falte) o locales.
  const resolvedAt = (slot: RouteSlot): MapPoint | null => {
    if (slot.point) return slot.point
    if (plan && routeData) {
      const idx = plan.slots.indexOf(slot)
      const fromRoute = idx >= 0 ? routeData.points[idx] : null
      if (fromRoute) return fromRoute
    }
    return geoPoints[slot.address] ?? null
  }
  const pickupPoint = resolvedAt(pickup)
  const destPoint = resolvedAt(dest)

  const boxRef = useRef<HTMLDivElement | null>(null)
  const [box, setBox] = useState({ w: 360, h: 200 })
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const read = () => setBox({ w: el.clientWidth || 360, h: el.clientHeight || 200 })
    read()
    if (typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fitPoints = useMemo(() => {
    const pts: MapPoint[] = []
    if (me) pts.push(me)
    if (pickupPoint) pts.push(pickupPoint)
    if (destPoint) pts.push(destPoint)
    if (routeData && routeData.geometry.length > 1) {
      const step = Math.max(1, Math.floor(routeData.geometry.length / 40))
      for (let i = 0; i < routeData.geometry.length; i += step) pts.push(routeData.geometry[i])
    }
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.lat, me?.lng, pickupPoint?.lat, pickupPoint?.lng, destPoint?.lat, destPoint?.lng, routeData])

  const view = useMemo(
    () => (fitPoints.length ? fitMapView(fitPoints, box.w, box.h) : null),
    [fitPoints, box.w, box.h],
  )

  const leg = plan && routeData ? routeData.legs[plan.etaLeg] : undefined
  const etaNoTraffic = leg ? formatEta(leg.durationNoTrafficS, leg.distanceM) : null
  const etaTraffic = leg ? formatEta(leg.durationTrafficS, leg.distanceM) : null

  const pin = (p: MapPoint, color: string, letter: string, label: string) => {
    if (!view) return null
    const px = projectPoint(p.lat, p.lng, view)
    return (
      <span className="td-mapmark" style={{ left: px.x, top: px.y }} title={label} aria-label={label}>
        <span className="td-mappin" style={{ background: color }}>{letter}</span>
      </span>
    )
  }

  return (
    <section className="tdcard td-mapcard" data-map-ready={configured === true && view ? "1" : "0"}>
      {configured === false ? (
        /* §171: una línea pequeña, jamás un bloque gigante. */
        <p className="td-mapmsg" style={{ padding: "0 12px 8px" }}>
          {tx("Live map off — TomTom key missing in Settings. Navigate opens your chosen GPS.")}
        </p>
      ) : !view ? (
        <p className="td-mapmsg">{tx("Map unavailable — the map needs GPS or the trip addresses")}</p>
      ) : (
        <>
          <div className="td-mapview" ref={boxRef}>
            {/* §212: GPS + selector TomTom|Google|Waze como píldoras
                en las esquinas del mapa; sin filas Live map/Navigation
                app desperdiciando espacio arriba. */}
            <span className={gpsReady ? "td-mapshare on td-mapgps" : "td-mapshare td-mapgps"} title={tx(gpsReady ? "GPS on" : "Waiting for GPS")} aria-label={tx(gpsReady ? "GPS on" : "Waiting for GPS")}>
              <i />
            </span>
            {onNavAppChange && (
              <span className="td-mapnavsel">
                <NavAppSegment value={navApp ?? "google"} onChange={onNavAppChange} variant="solo" />
              </span>
            )}
            {view.tiles.map((t) => (
              <img
                key={`${t.z}/${t.x}/${t.y}`}
                className="td-maptile"
                style={{ left: t.left, top: t.top }}
                src={tilePath(t.z, t.x, t.y)}
                alt=""
                draggable={false}
              />
            ))}
            {routeData && routeData.geometry.length > 1 ? (
              <svg className="td-maproute" width={box.w} height={box.h} aria-hidden="true">
                <polyline
                  points={routeData.geometry
                    .map((p) => {
                      const px = projectPoint(p.lat, p.lng, view)
                      return `${px.x},${px.y}`
                    })
                    .join(" ")}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.9"
                />
              </svg>
            ) : null}
            {pickupPoint ? pin(pickupPoint, "#E8C766", "A", "A · " + tx("Pickup")) : null}
            {destPoint ? pin(destPoint, "#22C55E", "B", "B · " + tx("Destination")) : null}
            {me && view
              ? (() => {
                  const px = projectPoint(me.lat, me.lng, view)
                  return (
                    <span className="td-mapme" style={{ left: px.x, top: px.y, filter: "drop-shadow(0 0 7px rgba(56,189,248,.95))" }} title="YOU">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
                        <path d="M5.2 16.6 4 20.4c-.1.4.3.7.6.5L8 19.4c.6-.3 1.3-.4 2-.4h4c.7 0 1.4.1 2 .4l3.4 1.5c.3.2.7-.1.6-.5L18.8 16.6c.8-.4 1.2-1 1.2-1.8v-3.5c0-.4-.2-.8-.5-1L17.6 5c-.3-.7-1-1.2-1.9-1.2H8.3C7.6 3.8 6.9 4.3 6.6 5L4.5 10.3c-.3.2-.5.6-.5 1v3.5c0 .8.4 1.4 1.2 1.8zM8.3 5.6h7.4c.3 0 .5.1.6.4l1.5 4.1H6.2L7.7 6c.1-.3.3-.4.6-.4zM7 15.7a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm10 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z" />
                      </svg>
                    </span>
                  )
                })()
              : null}
            {/* §215: ETA/millas en pill pegada al borde inferior del
                mapa (mockup), sin franja inferior grande debajo. */}
            {etaTraffic && plan ? (
              <span className="td-mapetapill">
                {tx("ETA")} {etaTraffic.mins} min · {etaTraffic.miles} mi
                {etaNoTraffic && etaNoTraffic.mins !== etaTraffic.mins ? ` · ${etaNoTraffic.mins} ${tx("without traffic")}` : ""}
              </span>
            ) : etaFallback && etaFallback.mins > 0 ? (
              <span className="td-mapetapill">
                {tx("ETA")} {etaFallback.mins} min{etaFallback.miles > 0 ? ` · ${Math.round(etaFallback.miles)} mi` : ""}
              </span>
            ) : routeError ? (
              <span className="td-mapetapill">{tx("Route unavailable right now")}</span>
            ) : null}
            <span className="td-mapattr">© TomTom</span>
          </div>
        </>
      )}
    </section>
  )
}
