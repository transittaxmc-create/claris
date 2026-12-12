"use client"

/**
 * ELECCIÓN DE APP DE NAVEGACIÓN (orden de Miguel, 2026-12-03 ~12:26
 * EST, manual §71; forma fijada por él mismo ~12:28 EST: «una sola
 * opción limpia y discreta» — NADA de filas nuevas ni paneles).
 *
 * La elección vive INTEGRADA en el propio botón Navigate: en su
 * extremo derecho va un segmento pequeño con la app actual
 * («Google ▾» / «TomTom ▾»); tocar el segmento abre un menú
 * compacto de dos opciones y tocar el resto del botón navega como
 * siempre. La elección manda sobre los botones Navigate del Trip
 * Detail y del hero de TODAY y persiste en este teléfono
 * (helpers: NAV_APP_KEY). Defecto: Google Maps.
 *
 * - Google Maps: los enlaces de siempre (navGoogleLink /
 *   googleRouteLink) — nada cambia.
 * - TomTom: hasta §103 el botón Navigate solo llevaba al mapa en
 *   vivo interno (§66) y NUNCA navegaba — el defecto que Miguel
 *   reportó el 2026-12-05 ~11:03 EST. Desde §103, Navigate abre la
 *   app TomTom GO con el destino geocodificado (ver
 *   openTomTomDirections en trip-detail.tsx y launchTomTomGo en
 *   helpers.ts); el mapa en vivo queda como vista de la ruta. En
 *   TODAY — que no tiene mapa propio — el botón abre el detalle del
 *   viaje, donde Navigate ya trabaja así.
 *
 * REUBICACIÓN (orden de Miguel, 2026-12-03 ~15:11 EST, manual §68):
 * el segmento YA NO vive pegado al botón Navigate — Miguel no lo
 * reconocía ahí y el botón de Google queda COMO ESTABA, entero y
 * solo. La elección tiene ahora SU PROPIO SITIO: una fila rotulada
 * «Navigation app» dentro de la tarjeta del mapa en vivo del Trip
 * Detail (variante «solo» de NavAppSegment: pastilla independiente,
 * con su menú abriendo hacia abajo para no salir de la tarjeta).
 * La elección guardada sigue mandando sobre TODOS los botones
 * Navigate (las tarjetas de dirección y el FULL ROUTE del detalle,
 * y el hero de TODAY, que ya no lleva segmento propio).
 *   TomTom NO publica en su documentación oficial de desarrollador
 *   un enlace web de rutas reutilizable (plan.tomtom.com no
 *   documenta parámetros de ruta; verificado 2026-12-03). El
 *   esquema tomtomgo://x-callback-url/navigate?destination=lat,lng
 *   está confirmado por fuentes independientes y por el foro de
 *   TomTom en versiones actuales de TomTom GO, y exige coordenadas
 *   del destino: era la «decisión abierta» del §71 y Miguel la
 *   cerró con su orden directa del 2026-12-05 ~11:03 EST («escoge
 *   TomTom y no navega» — arréglalo). Implementado en §103.
 */
import { useEffect, useState } from "react"
import { readNavApp, saveNavApp, type NavApp } from "./helpers"
import { tx } from "./i18n"

export type { NavApp }

/** Estado de la elección: nace en «google» (el defecto histórico) y
 *  se hidrata de localStorage al montar, como el resto de la app. */
export function useNavApp(): [NavApp, (app: NavApp) => void] {
  const [app, setApp] = useState<NavApp>("google")
  useEffect(() => { setApp(readNavApp()) }, [])
  const choose = (next: NavApp) => { saveNavApp(next); setApp(next) }
  return [app, choose]
}

/** Lleva la vista al bloque del mapa en vivo del Trip Detail
 *  (TripMapBlock, .td-mapcard — §66). */
export function scrollToLiveMap() {
  try {
    document.querySelector(".td-mapcard")?.scrollIntoView({ behavior: "smooth", block: "center" })
  } catch {}
}

const NAV_APP_LABEL: Record<NavApp, string> = { google: "Google", tomtom: "TomTom", waze: "Waze", here: "HERE" }
const NAV_APP_FULL: Record<NavApp, string> = { google: "Google Maps", tomtom: "TomTom", waze: "Waze", here: "HERE WeGo" }

/**
 * El segmento discreto que se acopla al extremo derecho del botón
 * Navigate existente (variante «td» = pastilla del Trip Detail;
 * variante «sec» = botón del hero de TODAY). Muestra solo la app
 * actual; su menú de dos opciones existe solo mientras está abierto.
 */
export function NavAppSegment({
  value,
  onChange,
  variant,
}: {
  value: NavApp
  onChange: (app: NavApp) => void
  variant: "td" | "sec" | "solo"
}) {
  const [open, setOpen] = useState(false)
  const td = variant === "td"
  const solo = variant === "solo"
  /* Cierre con Escape (§103, 2026-12-05 — hallazgo de la pasada
     autenticada: el menú solo se cerraba eligiendo una opción).
     El segundo toque sobre el disparador también cierra: el
     disparador queda POR ENCIMA del telón mientras está abierto
     (zIndex 72), así que el toque cae en él y el toggle actúa. */
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open ])
  /* §215 (mockup aprobado 👍): dentro del mapa el selector se ve
     entero — HERE | Google | Waze (TomTom fuera de navegación §216; orden Miguel 23:35 EST) — no un dropdown «TomTom ▾»
     solo. Este bloque quedó local en §212 y nunca se pusheó. */
  if (solo) {
    return (
      <span role="radiogroup" aria-label={tx("Navigation app")} style={{ display: "inline-flex", gap: 2, background: "rgba(7,17,31,.78)", border: "1px solid var(--line)", borderRadius: 999, padding: 3 }}>
        {(["here", "google", "waze"] as NavApp[]).map((app) => (
          <button key={app} type="button" role="radio" aria-checked={value === app} onClick={() => onChange(app)}
            style={{ border: value === app ? "1.5px solid #E8C766" : "1.5px solid transparent", background: value === app ? "rgba(232,199,102,.18)" : "transparent",
              color: value === app ? "#E8C766" : "var(--ink)", borderRadius: 999, padding: "5px 9px", font: "800 11.5px var(--body)", cursor: "pointer", whiteSpace: "nowrap" }}>
            {NAV_APP_LABEL[app]}
          </button>
        ))}
      </span>
    )
  }
  return (
    <span
      style={
        solo
          ? { position: "relative", display: "flex", flexDirection: "column", alignItems: "flex-end", flex: "none" }
          : { position: "relative", display: "inline-flex", flex: "none" }
      }
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={tx("Navigation app")}
        title={tx("Navigation app")}
        onClick={() => setOpen((o) => !o)}
        style={
          solo
            ? {
                position: "relative",
                zIndex: open ? 72 : undefined,
                background: "var(--surface-2)",
                border: "1px solid var(--line)",
                color: "var(--ink)",
                borderRadius: 999,
                padding: "7px 12px",
                font: "600 12.5px var(--body)",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }
            : td
            ? {
                position: "relative",
                zIndex: open ? 72 : undefined,
                background: "var(--td-btn-2)",
                border: "1px solid var(--td-line-3)",
                borderLeft: "none",
                color: "var(--td-ink-2)",
                borderTopRightRadius: 8,
                borderBottomRightRadius: 8,
                padding: "0 9px",
                font: "600 11.5px var(--body)",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }
            : {
                position: "relative",
                zIndex: open ? 72 : undefined,
                background: "var(--surface-2)",
                border: "none",
                borderLeft: "1px solid var(--line)",
                color: "var(--muted)",
                borderTopRightRadius: 12,
                borderBottomRightRadius: 12,
                padding: "0 10px",
                fontSize: 11.5,
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }
        }
      >
        {NAV_APP_LABEL[value]} ▾
      </button>
      {open && (
        <>
          {/* El telón es un <button> a propósito: en el hero de TODAY
              el toque fuera de botones/enlaces abre el detalle, y
              cerrar este menú no debe disparar esa apertura. */}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setOpen(false)}
            style={{ position: "fixed", inset: 0, zIndex: 70, background: "transparent", border: "none", padding: 0, cursor: "default" }}
          />
          <span
            role="menu"
            onClick={(e) => e.stopPropagation()}
            style={{
              /* Variante «solo» (§103, 2026-12-05): el menú va EN
                 FLUJO, debajo de su fila — empuja el contenido de la
                 tarjeta en vez de encimarse sobre el texto del ETA,
                 como lo vio la pasada autenticada. Las demás
                 variantes conservan el menú absoluto de siempre. */
              ...(solo
                ? { position: "static" as const, marginTop: 6 }
                : { position: "absolute" as const, bottom: "calc(100% + 6px)", right: 0 }),
              zIndex: 71,
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: 12,
              padding: 4,
              display: "flex",
              flexDirection: "column",
              minWidth: 158,
              boxShadow: "0 12px 32px rgba(0,0,0,.38)",
            }}
          >
            {(["here", "google", "waze"] as NavApp[]).map((app) => (
              <button
                key={app}
                type="button"
                role="menuitemradio"
                aria-checked={value === app}
                onClick={() => { onChange(app); setOpen(false) }}
                style={{
                  background: value === app ? "var(--surface-2)" : "transparent",
                  border: "none",
                  borderRadius: 8,
                  padding: "9px 10px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--ink)",
                  textAlign: "left",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {NAV_APP_FULL[app]}
                {value === app ? " ✓" : ""}
              </button>
            ))}
          </span>
        </>
      )}
    </span>
  )
}
