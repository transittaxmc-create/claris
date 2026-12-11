/**
 * Logos de pago y de navegación del CRM nuevo (SVG en línea, como el
 * prototipo): las baldosas de método son SOLO símbolo — sin texto,
 * porque los nombres se leen en su propia línea (fila METHOD + botones
 * SEND BY TEXT / COPY). Los de navegación son las marcas reales de
 * Google Maps y Waze (P3-08: Apple Maps fuera, sin marco ni fondo,
 * máx. ~18px de alto, a la derecha de cada dirección).
 */
import type { LatLng } from "./helpers"
import { navGoogleLink, navWazeLink } from "./helpers"
import { tx } from "./i18n"

export function PayLogo({ method }: { method: string }) {
  if (method === "Zelle")
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
        <rect width="48" height="48" rx="11" fill="#6D1ED4" />
        <text x="24" y="34" textAnchor="middle" fontFamily="'Barlow Condensed', sans-serif" fontWeight="800" fontSize="26" fill="#fff">Z</text>
      </svg>
    )
  if (method === "Venmo")
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
        <rect width="48" height="48" rx="11" fill="#008CFF" />
        <text x="24" y="35" textAnchor="middle" fontFamily="'Barlow Condensed', sans-serif" fontWeight="800" fontSize="27" fill="#fff">V</text>
      </svg>
    )
  if (method === "Cash App")
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
        <rect width="48" height="48" rx="11" fill="#00D632" />
        <text x="24" y="35" textAnchor="middle" fontFamily="'Barlow Condensed', sans-serif" fontWeight="800" fontSize="27" fill="#fff">$</text>
      </svg>
    )
  if (method === "PayPal")
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
        <rect width="48" height="48" rx="11" fill="#003087" />
        <text x="24" y="34" textAnchor="middle" fontFamily="'Barlow Condensed', sans-serif" fontWeight="800" fontSize="26" fill="#fff">P</text>
      </svg>
    )
  if (method === "Square")
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
        <rect width="48" height="48" rx="11" fill="#fff" stroke="#D8DEE8" />
        <rect x="12" y="12" width="24" height="24" rx="6" fill="none" stroke="#0D1B2E" strokeWidth="4.4" />
        <rect x="20.5" y="20.5" width="7" height="7" rx="1.6" fill="#0D1B2E" />
      </svg>
    )
  if (method === "Apple Pay")
    return (
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", background: "#fff", borderRadius: 11, padding: "16%" }}>
        <img src="/pay/applepay.svg" alt="" style={{ maxWidth: "100%", maxHeight: "100%", display: "block" }} />
      </span>
    )
  if (method === "Google Pay")
    return (
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", background: "#fff", borderRadius: 11, padding: "16%" }}>
        <img src="/pay/googlepay.svg" alt="" style={{ maxWidth: "100%", maxHeight: "100%", display: "block" }} />
      </span>
    )
  if (method === "Cuenta")
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
        <rect width="48" height="48" rx="11" fill="#E9EEF6" />
        <path d="M24 11 L38 19 H10 Z" fill="#0D1B2E" />
        <rect x="13" y="22" width="4" height="9" fill="#0D1B2E" />
        <rect x="22" y="22" width="4" height="9" fill="#0D1B2E" />
        <rect x="31" y="22" width="4" height="9" fill="#0D1B2E" />
        <rect x="10" y="34" width="28" height="3" fill="#0D1B2E" />
      </svg>
    )
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
      <rect width="48" height="48" rx="11" fill="#E9F7EF" />
      <rect x="8" y="14" width="32" height="20" rx="3" fill="none" stroke="#1E9E57" strokeWidth="2.6" />
      <circle cx="24" cy="24" r="5" fill="none" stroke="#1E9E57" strokeWidth="2.4" />
      <circle cx="13.5" cy="24" r="1.8" fill="#1E9E57" />
      <circle cx="34.5" cy="24" r="1.8" fill="#1E9E57" />
    </svg>
  )
}

/** Marcas de navegación junto a cada dirección navegable (P3-08):
 *  SOLO Google Maps y Waze, con sus marcas reales, pequeñas (18px de
 *  alto), SIN baldosas blancas ni fondo — el enlace de cada una abre
 *  su app hacia esa dirección (enlaces ya verificados, H-05). */
export function NavLogos({ address, gps }: { address: string; gps: LatLng | null }) {
  const a = (address || "").trim()
  if (!a) return null
  const lbl = tx("Open in")
  const linkStyle = { display: "inline-flex", alignItems: "center", background: "none", border: "none", padding: 2, lineHeight: 0 } as const
  return (
    <span className="navrow" role="group" aria-label={`${lbl} ${a}`} style={{ display: "inline-flex", gap: 10, margin: 0, verticalAlign: "middle" }}>
      <a href={navGoogleLink(a, gps)} target="_blank" rel="noreferrer" title="Google Maps" aria-label={`Google Maps: ${a}`} style={{ ...linkStyle, gap: 4, fontSize: 11, fontWeight: 700, color: "inherit", textDecoration: "none" }}>
        {/* Marca real de Google Maps: pin multicolor con centro azul. */}
        <svg viewBox="0 0 24 24" aria-hidden="true" style={{ height: 18, width: "auto", display: "block" }}>
          <path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 12.5 7.5 12.5s7.5-7.1 7.5-12.5A7.5 7.5 0 0 0 12 2z" fill="#EA4335" />
          <circle cx="12" cy="9.5" r="3.1" fill="#fff" />
          <circle cx="12" cy="9.5" r="2" fill="#4285F4" />
        </svg>
        <span>Google Maps</span>
      </a>
      <a href={navWazeLink(a, gps)} target="_blank" rel="noreferrer" title="Waze" aria-label={`Waze: ${a}`} style={{ ...linkStyle, gap: 4, fontSize: 11, fontWeight: 700, color: "inherit", textDecoration: "none" }}>
        {/* Marca real de Waze: burbuja azul con la cara sonriente y ruedas. */}
        <svg viewBox="0 0 24 24" aria-hidden="true" style={{ height: 18, width: "auto", display: "block" }}>
          <path d="M12.6 2.5c4.9 0 8.9 3.6 8.9 8 0 4.4-4 8-8.9 8-1 0-2-.1-2.9-.4L5.4 20c-.3.2-.7 0-.7-.3l.4-3.2C3.9 14.9 3.2 12.8 3.2 10.5c0-4.4 4-8 8.9-8h.5z" fill="#33CCFF" />
          <circle cx="9.4" cy="9.8" r="1.25" fill="#fff" />
          <circle cx="15.6" cy="9.8" r="1.25" fill="#fff" />
          <path d="M9.2 13.2c.9 1 2 1.5 3.3 1.5 1.1 0 2.1-.4 3-1.2" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8.6" cy="20.2" r="1.9" fill="#33CCFF" />
          <circle cx="16.6" cy="20.2" r="1.9" fill="#33CCFF" />
        </svg>
        <span>Waze</span>
      </a>
    </span>
  )
}

/** Baldosas de navegación del Trip Detail fiel a las fotos (Bruno,
 *  2026-12-01): junto al botón "Navigate to …" van las dos marcas en
 *  baldosa — Google Maps (pin real sobre blanco) y Waze (cara blanca
 *  sobre su azul) — un toque abre esa app hacia la dirección. */
export function NavTiles({ address, gps, hideGoogle }: { address: string; gps: LatLng | null; hideGoogle?: boolean }) {
  const a = (address || "").trim()
  if (!a) return null
  /* §171 (Miguel 10:19–10:20 EST): nada de iconos solos sin nombre —
     cada botón dice visible qué app abre. Si el botón principal ya
     es Google Maps, la baldosa Google es duplicado y no se pinta. */
  return (
    <>
      {!hideGoogle && (
      <a className="td-navtile td-navtile-lab" style={{ background: "#fff", color: "#123" }} href={navGoogleLink(a, gps)} target="_blank" rel="noreferrer" title="Google Maps" aria-label={`Google Maps: ${a}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true" style={{ height: 27, width: "auto", display: "block" }}>
          <path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 12.5 7.5 12.5s7.5-7.1 7.5-12.5A7.5 7.5 0 0 0 12 2z" fill="#EA4335" />
          <circle cx="12" cy="9.5" r="3.1" fill="#fff" />
          <circle cx="12" cy="9.5" r="2" fill="#4285F4" />
        </svg>
        <span>Google Maps</span>
      </a>
      )}
      <a className="td-navtile td-navtile-lab" style={{ background: "#33CCFF", color: "#06304a" }} href={navWazeLink(a, gps)} target="_blank" rel="noreferrer" title="Waze" aria-label={`Waze: ${a}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true" style={{ height: 27, width: "auto", display: "block" }}>
          <circle cx="9.2" cy="9.6" r="1.5" fill="#fff" />
          <circle cx="15.8" cy="9.6" r="1.5" fill="#fff" />
          <path d="M8.8 13.4c1 1.2 2.3 1.8 3.7 1.8 1.3 0 2.5-.5 3.4-1.4" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="8.4" cy="19.6" r="2" fill="#fff" />
          <circle cx="16.8" cy="19.6" r="2" fill="#fff" />
        </svg>
        <span>Waze</span>
      </a>
    </>
  )
}
