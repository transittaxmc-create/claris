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
 * - TomTom: el mapa en vivo interno YA es TomTom (§66), así que en
 *   el Trip Detail el botón Navigate lleva a ese bloque
 *   (scrollToLiveMap) y en TODAY — que no tiene mapa propio — el
 *   botón abre el detalle del viaje, donde el mapa vive.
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
 *   un enlace web de rutas reutilizable ni el formato de deep link
 *   de su app (plan.tomtom.com no documenta parámetros de ruta;
 *   verificado 2026-12-03): no se inventa ninguno. El esquema
 *   tomtomgo:// circula en fuentes de terceros y exige coordenadas
 *   del destino — queda como decisión abierta de Miguel (§71).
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

const NAV_APP_LABEL: Record<NavApp, string> = { google: "Google", tomtom: "TomTom" }
const NAV_APP_FULL: Record<NavApp, string> = { google: "Google Maps", tomtom: "TomTom" }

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
  return (
    <span style={{ position: "relative", display: "inline-flex", flex: "none" }}>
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
              position: "absolute",
              ...(solo ? { top: "calc(100% + 6px)" } : { bottom: "calc(100% + 6px)" }),
              right: 0,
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
            {(Object.keys(NAV_APP_FULL) as NavApp[]).map((app) => (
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
