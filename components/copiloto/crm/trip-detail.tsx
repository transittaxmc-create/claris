"use client"

/**
 * TRIP DETAIL — pantalla fiel a las fotos objetivo de Miguel
 * (Bruno, 2026-12-01, copia de prueba local; dueño único).
 *
 * Maqueta EXACTA de la foto: header con FULL ROUTE amarillo arriba a
 * la derecha; tarjeta de pasajero con avatar, píldora "In Progress",
 * carro y placa ARRIBA junto al vuelo; Check Flight azul con píldora
 * de estado; tarjetas Pickup/Destination con ETA y sus botones de
 * la foto; barra de progreso de 5 pasos (Pickup → Arrived/Wait →
 * Passenger On Board → Destination → Drop Off); FARE en la fila de
 * 4 columnas con la propina DENTRO del total ($75 + $8 + $15 = $98
 * — el error del $83 queda corregido en chargeTotal); rejilla I've
 * arrived / Photos / Notes / Receipt; Edit y Delete al pie.
 *
 * DECISIÓN FINAL DE MIGUEL (2026-12-01, llamada): la foto manda
 * sobre la spec de Gemini — las dos desviaciones quedan REVERTIDAS:
 * los botones de etapa van POR TARJETA como en la foto (Navigate +
 * I'm On My Way en Pickup; Navigate + Arrived at Pickup en
 * Destination) y CAMBIAN DE ESTADO al presionarlos según la etapa
 * marcada; la tarifa va en la FILA DE 4 COLUMNAS de la foto
 * (Fare / Cash / Tolls / Tip). El vuelo se actualiza de las DOS
 * maneras: automático cada 5 minutos mientras el viaje está en
 * curso y al instante con el botón Check Flight. El botón Photos
 * es la evidencia en caso de accidente.
 *
 * Nada se envía solo: "I've arrived" ENCOLA el texto en el outbox
 * aprobado del CRM, como el recibo por texto de la hoja de cobro.
 *
 * MENSAJE MANUAL DESDE EL VIAJE (decisión de Miguel, 2026-12-01
 * ~20:26 EST — retoma y aprueba el tema pospuesto a las ~17:33):
 * la tile Message abre un popup con preseteados por etapa (con el
 * carro, la placa y su nombre del registro de Settings) o con la
 * sugerencia de respuesta al último mensaje del cliente (el MISMO
 * sistema de la bandeja: draftReply o buildDraftReply). Él edita
 * y confirma; recién ahí se encola por el mismo outbox aprobado y
 * queda grabado en Mensajes. La rejilla se reorganizó sin quitar
 * funciones (Message abre, Receipt cierra a ancho completo). El
 * avatar muestra la foto del CLIENTE si su archivo tiene una
 * (decisión ~20:24 EST); la foto del carro no va en esta pantalla.
 *
 * TRES DECISIONES MÁS (2026-12-01 ~20:28–20:34 EST): (1) la
 * conversación vive en el viaje si no hay cuenta y en el RÉCORD si
 * la hay — y al abrirse la cuenta después, nombre + teléfono juntan
 * todos los viajes y mensajes anteriores en su historial
 * (lib/crm/account-merge.ts, aplicado en crm-screen); (2) cada
 * etapa presionada sella GPS + hora como PRUEBA (stageProofs,
 * lib/crm/stage-proof.ts) y esta pantalla la muestra bajo las
 * etapas; (3) si el cliente escribe mientras Miguel está AQUÍ, el
 * cuadrito de mensaje se abre solo con la sugerencia precargada —
 * la apertura es automática, el envío sigue 100% manual.
 *
 * TARJETA ÚNICA DE RUTA (2026-12-05, §103): Miguel vio el
 * compacto del §99 en su teléfono y lo rechazó — "No se ve como
 * está en la foto" — porque la maqueta de Claude (su foto) trae
 * etapas + Pickup/Stop/Destination en UNA tarjeta con la línea de
 * ruta A-B-C, y el §99 la había dejado fuera. La foto manda: las
 * etapas (las 5 del §97) viven ahora DENTRO de la tarjeta de ruta,
 * las paradas llevan insignia A/B/C unidas por la línea punteada,
 * la hora de cada parada va en negrita con los minutos en
 * amarillo, y Receipt entra a la fila de 4 acciones de la foto
 * (Message queda a ancho completo abriendo la rejilla — nada se
 * quita). El mapa en vivo sigue entre la tarjeta principal y la
 * de ruta, como se ordenó el 2026-12-01.
 *
 * NAVEGACIÓN TOMTOM (§103, mismo día): Miguel reportó ~11:03 EST
 * que al darle Navigate y escoger TomTom la navegación NO trabaja.
 * Causa: la rama TomTom solo hacía scroll al mapa en vivo — la
 * llave activa hacía funcionar el MAPA, pero ningún botón abría
 * navegación TomTom. Ahora Navigate geocodifica la dirección con
 * el endpoint del mapa y abre la app TomTom GO con el destino
 * (openTomTomDirections aquí; launchTomTomGo en helpers), con
 * respaldo a Google Maps si la app no está instalada.
 *
 * MAPA EN VIVO (orden de Miguel, 2026-12-01 ~21:18 EST — "Yo lo
 * quiero"; proveedor fijado por él ~21:23 EST: "Pero pon TomTom"):
 * entre la tarjeta principal y las tarjetas de direcciones va el
 * bloque de la foto oscura — mapa TomTom con mi posición (el GPS
 * del teléfono), la recogida y el destino, la ruta por carretera
 * y el ETA CON tráfico en vivo ("ETA: X min • Y min with
 * Traffic"), con su pastilla "Location sharing". Es el ETA EN VIVO
 * de la carretera; los ETA de las tarjetas de direcciones son los
 * de la hora programada — dato distinto, añadido por su orden
 * directa (manual §66). La llave de TomTom vive SOLO en el
 * servidor (TOMTOM_API_KEY; rutas /api/crm/tomtom/*): si falta, el
 * bloque lo dice y no pinta ningún mapa falso. Componente:
 * crm/trip-map.tsx; matemática pura: lib/crm/trip-map.ts.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { canEditOrDeleteReservation, healReturnLegPatch, isReturnLeg, isRoundTripReservation, returnLegPatch, stageButtonPress } from "@/lib/crm/stage"
import { calcPrice, competitiveFare, specialFareMatch, type FareForm } from "@/lib/crm/fare"
import { autoReplyText, matchAutoReply } from "@/lib/crm/auto-replies"
import { clearEditedDraft, loadEditedDraft, saveEditedDraft } from "@/lib/crm/edited-draft"
import { clearOpenTrip, rememberOpenTrip } from "@/lib/crm/open-trip"
import { buildDraftReply, detectMessageLanguage } from "@/lib/crm/draft-reply"
import { getLocalPhotoDataUrl, signedPhotoUrl } from "@/lib/crm/crm-photos"
import { crmSupabaseBrowser } from "@/lib/crm/supabase-browser"
import { notesWithInternalMarkers, visibleReservationNotes } from "@/lib/crm/crm-cloud"
import type { CrmCtx } from "./ctx"
import { clearTomtomGoMissing, digitsOf, fmtDateTime, googleRouteLink, launchHereWeGo, launchTomTomGo, money, navGoogleLink, navWazeLink, parseTimeParts, todayKey, type LatLng } from "./helpers"
import { tx } from "./i18n"
import { scrollToLiveMap, useNavApp } from "./nav-app"
import { CrmPhotosBlock } from "./photos-block"
import { SuggestedPricePanel, chargeTotal, tipOf, waitFeeOf } from "./sheets"
import { TripMapBlock } from "./trip-map"
import { waitStartedAt } from "@/lib/crm/trip-timing"
import { internalNet } from "@/lib/crm/receipt-lines"
import { payLabel, type CRMReservation } from "./types"
import { StatusMessagePanel, useStatusSwitch } from "./status-switch-ui"
import type { StatusKind } from "@/lib/crm/status-switch"
import { tripStatusLabel } from "@/lib/crm/scanner-guard"

type FlightData = {
  ok?: boolean
  found?: boolean
  status?: string
  progressPercent?: number | null
  departure?: { airport?: string; scheduled?: string; estimated?: string; actual?: string; terminal?: string; gate?: string }
  arrival?: { airport?: string; scheduled?: string; estimated?: string; actual?: string; terminal?: string; gate?: string }
  source?: string
}

const resTitle = (ctx: CrmCtx, r: CRMReservation) => r.passengerName || ctx.clients.find((c) => c.id === r.clientId)?.name || "—"
/* §212: teléfono siempre formateado, nunca crudo (foto Miguel 22:15). */
const fmtPhone = (raw: string): string => {
  const d = digitsOf(raw)
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d
  return ten.length === 10 ? `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}` : raw
}

/** Respuesta corta según lo que escribió el cliente. No se envía sola. */
function quickReplyFor(body: string, fullName: string, saved: Parameters<typeof autoReplyText>[0]): string | null {
  const key = matchAutoReply(body || "")
  if (!key) return null
  const lang = detectMessageLanguage(body || "")
  return autoReplyText(saved, key, lang, { name: fullName })
}

/* ── Iconos (SVG en línea, trazo/fill currentColor) ─────────────── */
const I = {
  back: (<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M14.5 4.5 8 12l6.5 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  pin: (<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 12.5 7.5 12.5s7.5-7.1 7.5-12.5A7.5 7.5 0 0 0 12 2z" fill="currentColor" /><circle cx="12" cy="9.5" r="3" fill="#0B1A30" /></svg>),
  person: (<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><circle cx="12" cy="8.2" r="4.2" fill="#fff" /><path d="M3.5 20.5c1.2-3.9 4.6-5.7 8.5-5.7s7.3 1.8 8.5 5.7" fill="#fff" /></svg>),
  people: (<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="9" cy="8.5" r="3.4" fill="currentColor" /><path d="M2.5 19.5c.9-3.2 3.5-4.8 6.5-4.8 1.2 0 2.3.3 3.3.8-1 .8-1.8 2-2.2 3.5-2.9.3-5.5.5-7.6.5z" fill="currentColor" /><circle cx="17" cy="9.5" r="2.8" fill="currentColor" /><path d="M15.5 14.6c2.9.1 5.1 1.6 6 4.4-1.9.1-4.1.1-6.3-.1.3-1.7.1-3.1.3-4.3z" fill="currentColor" /></svg>),
  suitcase: (<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M9 7V6a3 3 0 0 1 6 0v1h3.5A1.5 1.5 0 0 1 20 8.5v10A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-10A1.5 1.5 0 0 1 5.5 7H9zm2 0h2V6a1 1 0 0 0-2 0v1z" fill="currentColor" /></svg>),
  plane: (<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M21.5 15.5v-2l-8.5-5V3.2a1.2 1.2 0 0 0-2.4 0v5.3l-8.5 5v2l8.5-2.6v5l-2.3 1.7v1.5l3.5-1 3.5 1v-1.5L13 17.9v-5l8.5 2.6z" fill="currentColor" /></svg>),
  pinBlue: (<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 12.5 7.5 12.5s7.5-7.1 7.5-12.5A7.5 7.5 0 0 0 12 2z" fill="#5EA9FF" /><circle cx="12" cy="9.5" r="3" fill="#0F1D33" /></svg>),
  flag: (<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 21.5v-19" stroke="#5EA9FF" strokeWidth="2.2" strokeLinecap="round" /><path d="M5.8 3.4h11.5l-2.6 3.4 2.6 3.4H5.8z" fill="#5EA9FF" /><path d="M5.8 3.4h5.7v3.4H5.8zM11.5 6.8h5.8l-1.3 1.7h-4.5z" fill="#0F1D33" opacity=".45" /></svg>),
  nav: (<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M21 3 10.2 13.8M21 3l-6.8 18-3.4-7.2L3.6 10.4 21 3z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>),
  check: (<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m4.5 12.5 5 5L19.5 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  clock: (<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M12 7.5V12l3.2 2" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>),
  chat: (<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M12 3.5c5 0 9 3.4 9 7.7 0 4.2-4 7.6-9 7.6-1 0-2-.1-2.9-.4L4.6 20a.6.6 0 0 1-.9-.7l.6-2.5C3.2 15.3 3 14.3 3 11.2 3 6.9 7 3.5 12 3.5z" fill="#EAF1FB" /><circle cx="8.2" cy="11.2" r="1.3" fill="#10264A" /><circle cx="12" cy="11.2" r="1.3" fill="#10264A" /><circle cx="15.8" cy="11.2" r="1.3" fill="#10264A" /></svg>),
  mail: (<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.9" /><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>),
  photo: (<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.9" /><circle cx="9" cy="10" r="1.7" fill="currentColor" /><path d="m5 17.5 4.5-4.5 3 3L16 12.5l3 3.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>),
  note: (<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3.5h9L19.5 8v12a1 1 0 0 1-1 1h-12a1 1 0 0 1-1-1v-15.5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /><path d="M9 12h6.5M9 15.5h6.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>),
  receipt: (<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3h12v18l-2-1.4L14 21l-2-1.4L10 21l-2-1.4L6 21z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /><path d="M9 8h6M9 12h6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>),
  pencil: (<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 20h4.5L20 8.5a2.1 2.1 0 0 0-3-3L5.5 17 4 20z" fill="currentColor" /><path d="m13.8 6.7 3 3" stroke="#0F1D33" strokeWidth="1.8" /></svg>),
  trash: (<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 6.5h16M9.5 6V4.5A1.5 1.5 0 0 1 11 3h2a1.5 1.5 0 0 1 1.5 1.5V6M6.5 6.5l1 13A1.5 1.5 0 0 0 9 20.9h6a1.5 1.5 0 0 0 1.5-1.4l1-13" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  car: (<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M4 15.5 5.6 9.8A2 2 0 0 1 7.5 8.4h9a2 2 0 0 1 1.9 1.4L20 15.5M4 15.5h16M4 15.5v3m16-3v3" fill="none" stroke="#9DB0CB" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="7.6" cy="15.7" r="1.5" fill="#9DB0CB" /><circle cx="16.4" cy="15.7" r="1.5" fill="#9DB0CB" /></svg>),
  carFill: (<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z" fill="currentColor" fillRule="evenodd" /></svg>),
  phone: (<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 3.5h4l1.5 5L8 10.5a12.5 12.5 0 0 0 5.5 5.5l2-2.5 5 1.5v4a1.8 1.8 0 0 1-2 1.9C10.5 20 4 13.5 3.1 5.5a1.8 1.8 0 0 1 1.9-2z" fill="currentColor" /></svg>),
  dollar: (<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.9" /><text x="12" y="16.8" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="currentColor">$</text></svg>),
  cash: (<svg viewBox="0 0 24 24" width="25" height="24" aria-hidden="true"><rect x="2.2" y="6" width="19.6" height="12" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.9" /><circle cx="12" cy="12" r="3.1" fill="currentColor" /><circle cx="6" cy="12" r="1.15" fill="currentColor" /><circle cx="18" cy="12" r="1.15" fill="currentColor" /></svg>),
  road: (<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6.8 20.5 10.2 3.5M17.2 20.5 13.8 3.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /><path d="M12 5.5v2.6M12 10.7v2.6M12 15.9v2.6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>),
  star: (<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path d="M12 3.4l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor" /></svg>),
}

/* Refresco automático del vuelo mientras el viaje está en curso
   (decisión de Miguel 2026-12-01: automático Y con el botón). */
const FLIGHT_AUTO_REFRESH_MS = 5 * 60 * 1000

/* ── Tiempos ───────────────────────────────────────────────────── */
function fmt12(t: string): string {
  const p = parseTimeParts(t || "")
  if (!p) return t || "—"
  const ap = p.h >= 12 ? "PM" : "AM"
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12
  return `${h12}:${String(p.m).padStart(2, "0")} ${ap}`
}
function addMinutes(t: string, mins: number): string {
  const p = parseTimeParts(t || "")
  if (!p) return "—"
  const total = (p.h * 60 + p.m + mins) % (24 * 60)
  const h = Math.floor(total / 60)
  const ap = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(total % 60).padStart(2, "0")} ${ap}`
}
function minutesUntil(dateKey: string, t: string): number | null {
  if (!dateKey || dateKey !== todayKey()) return null
  const p = parseTimeParts(t || "")
  if (!p) return null
  const now = new Date()
  const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate(), p.h, p.m).getTime() - now.getTime()) / 60000)
  return diff >= 0 ? diff : null
}

/* Avatar del pasajero: si el archivo del cliente tiene foto, ESA es
   la foto de arriba (decisión de Miguel, 2026-12-01 ~20:24 EST — el
   espacio de foto es, como máximo, para la foto del CLIENTE; la del
   carro no va en esta pantalla en ninguna forma). Sin foto del
   cliente, el icono genérico de siempre. La resolución de URL es la
   misma de CrmPhotosBlock: copia local primero, URL firmada después. */
function ClientAvatar({ ctx, clientId }: { ctx: CrmCtx; clientId: string }) {
  const photo = ctx.clients.find((c) => c.id === clientId)?.photos?.[0]
  const [url, setUrl] = useState("")
  useEffect(() => {
    let live = true
    setUrl("")
    if (!photo) return
    const local = getLocalPhotoDataUrl(photo.id)
    if (local) {
      setUrl(local)
      return
    }
    if (photo.path && ctx.ownerId) {
      void (async () => {
        const sb = crmSupabaseBrowser()
        if (!sb) return
        const signed = await signedPhotoUrl(sb, photo.path)
        if (signed && live) setUrl(signed)
      })()
    }
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo?.id, ctx.ownerId])
  if (url) {
    return (
      <span className="td-avatar">
        <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </span>
    )
  }
  return <span className="td-avatar">{I.person}</span>
}

const STEP_LABELS = ["Pickup", "Arrived / Wait", "Passenger On Board", "Destination", "Drop Off"]
function stepStates(r: CRMReservation): Array<"done" | "now" | "todo"> {
  if (r.status === "Completed") return ["done", "done", "done", "done", "done"]
  const active = r.stage === "onboard" ? 3 : r.stage === "arrived" ? 2 : r.stage === "enroute" ? 1 : 0
  return STEP_LABELS.map((_, i) => (i < active ? "done" : i === active ? "now" : "todo"))
}

export function TripDetailScreen({ ctx, id }: { ctx: CrmCtx; id: string }) {
  const r = ctx.reservations.find((x) => x.id === id)
  /* App de navegación elegida por Miguel (§71): manda sobre los
     botones Navigate de esta pantalla y del hero de TODAY. */
  const [navApp, setNavApp] = useNavApp()
  const [flightBusy, setFlightBusy] = useState(false)
  const [flight, setFlight] = useState<FlightData | null>(null)
  const [flightError, setFlightError] = useState("")
  const [photosOpen, setPhotosOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  /* D4 (inventario #01 de Claude): la confirmación de Delete es una
     hoja PROPIA con el estilo de la pantalla, no el window.confirm
     nativo del navegador. */
  const [confirmDelete, setConfirmDelete] = useState(false)
  /* §220: Price check desde viaje completado (solo lectura). */
  const [closedPriceOpen, setClosedPriceOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  /* §171: petición de popup de status desde el botón de etapa. */
  const [statusRequest, setStatusRequest] = useState<{ kind: StatusKind; nonce: number } | null>(null)
  /* §199: TomTom GO no respondió — aviso claro, Google solo con toque. */
  const [tomtomFail, setTomtomFail] = useState<{ addr: string; google: string; point: LatLng | null; app?: "tomtom" | "here" } | null>(null)
  /* §171: coordenadas de las paradas pre-geocodificadas al abrir,
     para que Navigate lance TomTom SÍNCRONO en el toque. */
  const navPointsRef = useRef<Record<string, LatLng>>({})
  /* §171: al abrir el viaje, traer la nube ya — la etapa que puso
     en el otro teléfono se ve igual aquí, sin esperar el pull de
     15 s ni avisar a nadie. */
  useEffect(() => { ctx.refreshCloud() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /* §288B: el viaje abierto se recuerda para que BACK/RETRY de la
     pantalla de error vuelvan a ESTE viaje, nunca a TODAY. */
  useEffect(() => { rememberOpenTrip(id) }, [id])
  const [notesDraft, setNotesDraft] = useState<string | null>(null)
  /* Popup de mensaje MANUAL desde el viaje (decisión de Miguel,
     2026-12-01 ~20:26 EST): el texto nace de un preseteado por etapa
     o de la sugerencia de respuesta, él lo edita y SOLO al tocar
     "Send message" se encola en el outbox aprobado. Nada se envía
     solo — "es manual, no me arriesgo que un texto se vaya a lo loco". */
  const [msgOpen, setMsgOpen] = useState(false)
  const [msgText, setMsgText] = useState("")
  /* §288: EDIT visible + SAVE EDIT persistente en este popup. */
  const [msgEditing288, setMsgEditing288] = useState(false)
  const msgSnapshotRef = useRef("")
  const msgTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  /* POPUP AUTOMÁTICO DE MENSAJE ENTRANTE (decisión de Miguel,
     2026-12-01 ~20:30 EST): si el cliente de ESTE viaje escribe
     mientras Miguel está en esta pantalla (no en Mensajes), el
     sistema lo detecta en el siguiente pulso de la bandeja (el
     poll de 15 s de crm-screen) y le abre el cuadrito aquí mismo:
     el mensaje, la sugerencia de respuesta (el mismo sistema de
     la bandeja) y el campo para contestar sin salir del viaje. Es
     la extensión automática del popup manual de la tile Message:
     la APERTURA es automática; el ENVÍO sigue 100% manual — si lo
     cierra sin responder, el cuadrito se va y él se queda en su
     viaje. La línea base se fija al montar (lo que ya había
     llegado no salta) y solo cuenta lo creado tras abrir la
     pantalla, para que una hidratación de la nube no dispare
     popups de mensajes viejos. */
  const [autoMsgId, setAutoMsgId] = useState("")
  const seenInboundRef = useRef<Set<string> | null>(null)
  const seenTripRef = useRef("")
  const mountedAtRef = useRef(0)
  useEffect(() => {
    if (!r) return
    if (seenTripRef.current !== r.id) {
      seenTripRef.current = r.id
      seenInboundRef.current = null
      mountedAtRef.current = Date.now()
    }
    const matching = ctx.messages.filter((m) => {
      if (m.direction !== "inbound" || m.sourceType === "reservation_scan") return false
      if (m.reservationId === r.id) return true
      if (r.clientId && m.clientId === r.clientId) return true
      const from = (m.fromPhone || "").replace(/\D/g, "")
      const clientPhone = (ctx.clients.find((c) => c.id === r.clientId)?.phone || "").replace(/\D/g, "")
      const passengerPhone = (r.passengerPhone || "").replace(/\D/g, "")
      const tail = (value: string) => (value.length > 10 ? value.slice(-10) : value)
      return !!from && (tail(from) === tail(clientPhone) || tail(from) === tail(passengerPhone))
    })
    if (seenInboundRef.current === null) {
      seenInboundRef.current = new Set(matching.map((m) => m.id))
      return
    }
    const seen = seenInboundRef.current
    const fresh = matching.filter((m) => !seen.has(m.id) && Date.parse(m.createdAt || "") >= mountedAtRef.current - 5000)
    for (const m of matching) seen.add(m.id)
    if (!fresh.length || msgOpen) return
    const newest = [...fresh].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0]
    const client = ctx.clients.find((c) => c.id === r.clientId)
    const quick = quickReplyFor(newest.body || "", resTitle(ctx, r), ctx.vehicle.autoReplies)
    const sug = quick || ((newest.draftReply || "").trim()
      ? (newest.draftReply as string)
      : buildDraftReply({
          body: newest.body || "",
          fromName: newest.fromName || "",
          client: client ? { name: client.name, phone: client.phone } : null,
        }))
    setAutoMsgId(newest.id)
    /* §288: una edición guardada para este mensaje manda sobre
     * cualquier sugerencia nueva. */
    const savedEdit = loadEditedDraft(`trip:${r.id}:${newest.id}`)
    setMsgText(savedEdit.trim() ? savedEdit : sug)
    setMsgEditing288(false)
    setMsgOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.messages, r?.id, r?.clientId, msgOpen])
  /* Reloj de espera (factor de las fotos de diseño de ChatGPT,
     orden de Miguel 2026-12-01 ~19:16 EST): mientras la etapa es
     "arrived" la pantalla muestra el tiempo de espera corriendo,
     derivado del timestamp persistido (lib/crm/trip-timing), nunca
     de un contador suelto del navegador. */
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!r || r.stage !== "arrived" || r.status === "Completed" || r.status === "Cancelled") return
    setNowMs(Date.now())
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id, r?.stage, r?.status])
  const trackRef = useRef<() => void>(() => {})
  /* §172 tracking en vivo: mientras el viaje está activo y Miguel ya
     envió el ON MY WAY con link, su posición se publica cada 15 s.
     Al completar/cancelar, el link se apaga. */
  const gpsRef172 = useRef(ctx.gps); gpsRef172.current = ctx.gps
  useEffect(() => {
    if (!r || r.status === "Completed" || r.status === "Cancelled") return
    if (!(r.stage === "enroute" || r.stage === "arrived" || r.stage === "onboard")) return
    let token = ""
    try { token = localStorage.getItem(`claris_track_${r.id}`) || "" } catch {}
    if (!token) return
    const push = () => {
      const g = gpsRef172.current
      if (g.lat == null || g.lng == null) return
      void fetch("/api/crm/tracking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "update", token, lat: g.lat, lng: g.lng }) }).catch(() => {})
    }
    push()
    const id = setInterval(push, 15000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id, r?.stage, r?.status])
  /* §168 — mensajes de status solo con confirmación (nada automático). */
  const statusSwitch = useStatusSwitch(ctx)
  // §168: abrir la reserva trae el estado de la nube (un reset hecho
  // fuera no queda tapado por la copia local vieja).
  const refreshCloud = ctx.refreshCloud
  useEffect(() => { refreshCloud() }, [refreshCloud])
  /* §215 (Miguel foto 23:05 EST): regreso al revés en su teléfono y
     Charge $220. Heal de una sola vez al abrir: (a) general — si
     una copia vieja revirtió las direcciones del regreso, se
     re-invierten desde la ida guardada; (b) Shah 2026-12-11 — el
     regreso real fue pickup 2:15 PM 1283 York → 62 Riviera, pagó
     $200 cash total ($90 por pata + $20 tip), no $220. La
     condición exacta deja de cumplirse tras corregir: no se repite
     y updatedAt nuevo impide que una copia vieja lo revierta. */
  const heal215Ref = useRef("")
  useEffect(() => {
    if (!r || heal215Ref.current === r.id) return
    const nowIso = new Date().toISOString()
    const generic = healReturnLegPatch(r, nowIso)
    if (generic) { heal215Ref.current = r.id; ctx.updateReservation(r.id, generic); return }
    const shahReversed =
      r.id === "aa49a7cf-6b61-41d5-819f-5f2098bb6ef4" &&
      r.leg === "return" &&
      (r.pickupAddress || "").includes("62 Riviera") &&
      (r.dropoffAddress || "").includes("1283 York")
    if (shahReversed) {
      heal215Ref.current = r.id
      // outbound*Address viajan en RESERVATION_EXTRA_FIELDS y en la
      // nube (crm-cloud op=/od=) pero faltan en el tipo CRMReservation.
      const healPatch: Partial<CRMReservation> & {
        outboundPickupAddress: string
        outboundDropoffAddress: string
      } = {
        pickupAddress: r.dropoffAddress,
        dropoffAddress: r.pickupAddress,
        pickupLatitude: r.dropoffLatitude,
        pickupLongitude: r.dropoffLongitude,
        dropoffLatitude: r.pickupLatitude,
        dropoffLongitude: r.pickupLongitude,
        outboundPickupAddress: r.pickupAddress,
        outboundDropoffAddress: r.dropoffAddress,
        fare: 180, tip: 20, tipAmount: 20, fareAllIn: true,
        updatedAt: nowIso,
      }
      ctx.updateReservation(r.id, healPatch)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id, r?.leg, r?.pickupAddress, r?.dropoffAddress])
  /* §171 — PRE-GEOCODIFICACIÓN: al abrir el Trip Detail se resuelven
     las coordenadas de Pickup/Stop/Destination con el endpoint del
     mapa. Así el toque en Navigate lanza TomTom GO SÍNCRONO, dentro
     del gesto: Safari ya no pierde el gesto tras un await, no pide
     permiso para abrir el GPS y no cae en «address invalid». */
  const navAddrKey = [r?.pickupAddress || "", r?.stopAddress || "", r?.dropoffAddress || ""].join("|")
  useEffect(() => {
    if (!r) return
    const seed = (addr: string, lat?: number, lng?: number) => {
      if (addr && typeof lat === "number" && typeof lng === "number") navPointsRef.current[addr.trim()] = { lat, lng }
    }
    seed(r.pickupAddress || "", r.pickupLatitude, r.pickupLongitude)
    seed(r.dropoffAddress || "", r.dropoffLatitude, r.dropoffLongitude)
    const wanted = [r.pickupAddress, r.stopAddress, r.dropoffAddress]
      .map((a) => String(a || "").trim())
      .filter((a) => a && !navPointsRef.current[a])
    if (!wanted.length) return
    let alive = true
    ;(async () => {
      for (const addr of wanted) {
        try {
          const res = await fetch("/api/crm/tomtom/route", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ geocodeOnly: true, address: addr }),
          })
          const data = (await res.json().catch(() => null)) as { point?: { lat: number; lng: number } } | null
          if (alive && data?.point) navPointsRef.current[addr] = data.point
        } catch { /* sin red: el toque cae al respaldo */ }
        /* Respeto al límite de Nominatim si fue el respaldo. */
        await new Promise((res) => setTimeout(res, 1100))
      }
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navAddrKey])

  /* El vuelo se actualiza SOLO: al abrir el detalle y cada 5 min
     mientras el viaje siga en curso; el botón Check Flight lo
     refresca al momento (decisión de Miguel, 2026-12-01). */
  useEffect(() => {
    if (!r) return
    if (r.status === "Completed" || r.status === "Cancelled") return
    if (!(r.flightNumber || "").trim()) return
    trackRef.current()
    const t = setInterval(() => trackRef.current(), FLIGHT_AUTO_REFRESH_MS)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id])
  /* §288B (Miguel 2026-12-21 10:28 EST, foto Samsung): este
     useEffect vivía DESPUÉS del return de viaje cerrado. Al
     completar el viaje con el detalle abierto, el render cerrado
     llamaba menos hooks que el abierto y React tumbaba la
     pantalla al error boundary («Something interrupted this
     screen»). Todos los hooks van ANTES de cualquier return
     anticipado; el efecto ya se guarda solo si no hay reserva. */
  /* §174: pin con tono — doble sonido de viaje, una vez por sesión,
     si el retorno sigue pendiente sin hora por chequear. */
  useEffect(() => {
    if (!r || !isReturnLeg(r) || r.returnTime) return
    const key = `claris_return_tone_${r.id}`
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1") } catch {}
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ac = new AC()
      void ac.resume()
      ;[0, 0.35].forEach((off) => {
        const o = ac.createOscillator(); const g = ac.createGain()
        o.frequency.value = 880; g.gain.value = 0.08
        o.connect(g); g.connect(ac.destination)
        o.start(ac.currentTime + off); o.stop(ac.currentTime + off + 0.22)
      })
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id, r?.leg, r?.returnTime])

  if (!r) {
    return (
      <div className="tdscreen">
        <div className="tdwrap">
          <div className="td-head">
            <button type="button" className="td-back" onClick={() => { clearOpenTrip(); ctx.patchUi({ resSel: null }) }}>{I.back} {tx("Back")}</button>
            <div className="td-title">{tx("Trip Detail")}</div>
            <span style={{ minWidth: 86 }} />
          </div>
          <div style={{ padding: "6px 2px", fontSize: 13.5, color: "var(--muted)" }}>{tx("This reservation no longer exists.")}</div>
        </div>
      </div>
    )
  }
  const gps = ctx.gps.lat != null && ctx.gps.lng != null ? { lat: ctx.gps.lat, lng: ctx.gps.lng } : null
  const total = chargeTotal(r)
  const closed = r.status === "Completed" || r.status === "Cancelled"
  /* VISTA DEL VIAJE TERMINADO (regla del Libro de Miguel,
     2026-12-08 06:36–06:38 EST): el detalle de un viaje cerrado es
     inerte — sin botones de etapa, sin navegación (FULL ROUTE /
     Navigate), sin "I've arrived" (sin mensajes), sin CHARGE. Lo
     ÚNICO que ofrece es Edit y Delete, y solo mientras la reserva
     NO ha llegado al Libro (marca real: `paid`, ver
     isPostedReservation en lib/crm/stage.ts): así Miguel borra
     desde donde la vea — BOOKINGS incluido — un viaje de ejemplo o
     mal puesto, esté cerrado o no, tenga ficha de cliente o sea
     huérfano. Si ya está en el Libro, ni Edit ni Delete: el
     original queda intacto y la corrección va por contra-asiento. */
  if (closed) {
    return (
      <div className="tdscreen">
        <div className="tdwrap">
          <div className="td-head">
            <button type="button" className="td-back" onClick={() => { clearOpenTrip(); ctx.patchUi({ resSel: null }) }}>{I.back} {tx("Back")}</button>
            <div className="td-title">{tx("Trip Detail")}</div>
            <span style={{ minWidth: 86 }} />
          </div>
          {/* §220 (Miguel 2026-12-12 00:06 EST): el viaje completado
              se abre para atrás y se ve el detalle completo SOLO
              LECTURA — sin editar, sin etapas, sin mensajes, sin
              tocar datos. Desde aquí Price check toma pickup y
              dropoff del viaje solos, sin escribir direcciones. */}
          <div className="tdcard" style={{ padding: 18 }}>
            <div style={{ textAlign: "center" }}>
              <span className="td-pill">{I.check} {r.status === "Completed" ? tx("Completed") : tx("Cancelled")}</span>
              <div style={{ marginTop: 10, fontSize: 17, fontWeight: 800 }}>{resTitle(ctx, r)}</div>
              <div style={{ marginTop: 4, fontSize: 13, color: "var(--muted)" }}>
                {r.serviceDate} · {r.pickupTime} · {tx("Read only — this trip can't be changed here.")}
              </div>
            </div>
            <div style={{ marginTop: 14, fontSize: 14, lineHeight: 1.55 }}>
              <div><b>{tx("Pickup")}:</b> {r.pickupAddress || "—"}</div>
              <div style={{ marginTop: 6 }}><b>{tx("Destination")}:</b> {r.dropoffAddress || "—"}</div>
              {(Number(r.fare) || 0) > 0 && <div style={{ marginTop: 10 }}>{tx("Fare")} {money(Number(r.fare) || 0)}{(Number(r.tolls) || 0) > 0 ? " · " + tx("Tolls") + " " + money(Number(r.tolls) || 0) : ""}{(Number(r.tipAmount || r.tip) || 0) > 0 ? " · " + tx("Tip") + " " + money(Number(r.tipAmount || r.tip) || 0) : ""}</div>}
              <div style={{ marginTop: 4, fontWeight: 800 }}>{tx("Total")} {money(total)}{r.paid ? " · " + tx("PAID") + (r.paymentMethod ? " · " + r.paymentMethod : "") : ""}</div>
            </div>
            <button
              type="button"
              className="btn"
              aria-expanded={closedPriceOpen}
              style={{ width: "100%", minHeight: 48, marginTop: 14, fontWeight: 800 }}
              onClick={() => setClosedPriceOpen(!closedPriceOpen)}
            >
              💲 {tx("Price check")} {closedPriceOpen ? "▾" : "▸"}
            </button>
            {closedPriceOpen && (
              <>
                <div style={{ marginTop: 8, fontSize: 12.5, color: "var(--muted)" }}>
                  {tx("Pickup and drop-off filled in from this trip — nothing to type.")}
                </div>
                <SuggestedPricePanel ctx={ctx} reservation={r} readOnly />
              </>
            )}
            {r.status === "Completed" && (
              <button
                type="button"
                className="btn"
                style={{ width: "100%", minHeight: 48, marginTop: 10, fontWeight: 800 }}
                onClick={() => ctx.patchUi({ receiptSel: r.id })}
              >
                {tx("Receipt")} · {tx("Print")}
              </button>
            )}
            {!!r.clientId && (
              <button
                type="button"
                className="btn primary"
                style={{ marginTop: 14, padding: "12px 18px" }}
                onClick={() => {
                  ctx.patchUi({ resSel: null })
                  ctx.openClient(r.clientId, ctx.ui.retTab)
                }}
              >
                {tx("Open client account")}
              </button>
            )}
          </div>
          {/* REGLA DEL LIBRO (Miguel, 2026-12-08): la vista cerrada
              ofrece Edit y Delete desde CUALQUIER pestaña mientras
              la reserva no ha llegado al Libro (paid === false) —
              tenga ficha de cliente o sea huérfana. Sin navegación,
              sin etapas, sin mensajes: solo corregir o borrar. Si ya
              está en el Libro (paid), este bloque no se pinta: el
              original queda intacto. */}
          {(
            <>
              {/* §220: sin Edit — detalle completado solo lectura.
                  Delete se queda (regla del Libro, borrar ejemplo). */}
              <div className="td-edrow">
                <button type="button" className="td-del" onClick={() => setConfirmDelete(true)}>
                  {I.trash} {tx("Delete")}
                </button>
              </div>
                    {tomtomFail && (
        <div role="dialog" aria-label={tx(tomtomFail.app === "here" ? "HERE WeGo did not open" : "TomTom GO did not open")} style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(4,10,20,.72)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
          <div style={{ background: "var(--surface)", color: "var(--ink)", borderRadius: "18px 18px 0 0", padding: 20, width: "100%", maxWidth: 520 }}>
            <div style={{ fontSize: 19, fontWeight: 800 }}>{tx(tomtomFail.app === "here" ? (tomtomFail.point ? "Open HERE WeGo" : "HERE WeGo did not open") : (tomtomFail.point ? "Open TomTom GO" : "TomTom GO did not open"))}</div>
            <div style={{ fontSize: 14.5, lineHeight: 1.5, margin: "8px 0 14px", color: "var(--muted)" }}>
              {tx(tomtomFail.app === "here" ? (tomtomFail.point ? "Coordinates ready. Tap to open HERE WeGo with this destination — nothing opens by itself." : "HERE WeGo did not answer on this phone. It may not be installed. Nothing was opened. Choose what to do:") : (tomtomFail.point ? "Coordinates ready. Tap to open TomTom GO with this destination — nothing opens by itself." : "TomTom GO did not answer on this phone. It may not be installed. Nothing was opened. Choose what to do:"))}
            </div>
            <div style={{ fontSize: 13.5, marginBottom: 14 }}>{tomtomFail.addr}</div>
            {tomtomFail.point && (
              <button type="button" style={{ width: "100%", padding: 14, borderRadius: 12, border: "none", background: "#F5C518", color: "#0A1628", fontWeight: 800, fontSize: 16, marginBottom: 10 }}
                onClick={() => { const pt = tomtomFail.point as LatLng; const app = tomtomFail.app || "tomtom"; const addr = tomtomFail.addr; const google = tomtomFail.google; setTomtomFail(null); if (app === "here") launchHereWeGo(pt, addr, () => setTomtomFail({ addr, google, point: null, app })); else launchTomTomGo(pt, () => setTomtomFail({ addr, google, point: null, app })) }}>
                {tx(tomtomFail.app === "here" ? "Open HERE WeGo" : "Open TomTom GO")}
              </button>
            )}
            <button type="button" style={{ width: "100%", padding: 14, borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--ink)", fontWeight: 700, fontSize: 16, marginBottom: 10 }}
              onClick={() => { const g = tomtomFail.google; setTomtomFail(null); window.open(g, "_blank", "noopener,noreferrer") }}>
              {tx("Open Google Maps instead")}
            </button>
            <button type="button" style={{ width: "100%", padding: 12, borderRadius: 12, border: "none", background: "transparent", color: "var(--muted)", fontWeight: 700, fontSize: 15 }}
              onClick={() => setTomtomFail(null)}>
              {tx("Cancel — open nothing")}
            </button>
          </div>
        </div>
      )}
      {confirmDelete && (
                <div className="td-confirm" role="dialog" aria-modal="true" aria-label={tx("Delete this reservation?")}>
                  <div className="td-confirm-card">
                    <div className="td-confirm-title">{tx("Delete this reservation?")}</div>
                    <div className="td-confirm-sub">
                      {resTitle(ctx, r)} · {r.serviceDate} · {r.pickupTime}
                      {!canEditOrDeleteReservation(r) && (<div>{tx("This trip is marked paid / in the books. Deleting removes the record from this phone and the cloud.")}</div>)}
                    </div>
                    <div className="td-confirm-row">
                      <button type="button" className="td-confirm-cancel" onClick={() => setConfirmDelete(false)}>
                        {tx("Cancel")}
                      </button>
                      <button
                        type="button"
                        className="td-confirm-del"
                        onClick={() => {
                          ctx.removeReservation(r.id)
                          ctx.patchUi({ resSel: null })
                        }}
                      >
                        {I.trash} {tx("Delete")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    )
  }
  const vehicle = ctx.vehicle
  const vehicleName = [vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Vehicle"
  const flightLabel = (() => {
    const raw = (r.flightNumber || "").replace(/\s+/g, "")
    if (/[A-Za-z]/.test(raw)) return raw.toUpperCase()
    return [r.airline, r.flightNumber].filter(Boolean).join(" ")
  })()
  const hasFlight = !!(r.flightNumber || r.airport)
  const fareForm: FareForm = {
    pickupKind: r.pickupKind, airport: r.airport, pickupAddress: r.pickupAddress,
    dropoffAddress: r.dropoffAddress, stopAddress: r.stopAddress,
    serviceDate: r.serviceDate, pickupTime: r.pickupTime, waitMinutes: r.waitMinutes,
  }
  let routeMins = 0
  let routeMi = 0
  let suggestedGeneral = 0
  let specialPrice = 0
  if (r.pickupAddress.trim() && r.dropoffAddress.trim()) {
    try {
      const calc215 = calcPrice(fareForm)
      routeMins = calc215.mins || 0
      routeMi = calc215.mi || 0
      const comp215 = competitiveFare([r.marketUber, r.marketLyft, r.marketEmpower, r.marketThroo])
      suggestedGeneral = comp215 ? comp215.suggested : calc215.total
      specialPrice = specialFareMatch(ctx.clients.find((c) => c.id === r.clientId), calc215.za, calc215.zb)?.price || 0
    } catch { routeMins = 0 }
  }
  const serviceDateLabel = (() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(r.serviceDate || "")
    if (!m) return r.serviceDate || ""
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
  })()
  const pickupIn = minutesUntil(r.serviceDate, r.pickupTime)
  const steps = stepStates(r)
  const flightPill = (() => {
    if (flightError) return { cls: "td-fpill grey", text: tx("No live data") }
    if (!flight) return { cls: "td-fpill grey", text: tx("Not checked") }
    if (flight.found) {
      const s = (flight.status || "").toLowerCase()
      if (s.includes("cancel")) return { cls: "td-fpill red", text: tx("Cancelled") }
      if (s.includes("delay")) return { cls: "td-fpill yellow", text: tx("Delayed") }
      if (s.includes("land")) return { cls: "td-fpill", text: "✓ " + tx("Landed") }
      if (s.includes("air")) return { cls: "td-fpill", text: tx("In the air") }
      if (s.includes("ground")) return { cls: "td-fpill yellow", text: tx("On the ground") }
      if (s.includes("stale")) return { cls: "td-fpill grey", text: tx("Signal stale") }
      if (s.includes("scheduled") || flight.source === "reservation-schedule") return { cls: "td-fpill grey", text: tx("Scheduled") }
      return { cls: "td-fpill", text: "✓ " + tx("On Time") }
    }
    return { cls: "td-fpill grey", text: tx("No live data") }
  })()

  async function trackFlight() {
    if (!r!.flightNumber.trim()) return
    setFlightBusy(true)
    setFlightError("")
    try {
      const res = await fetch("/api/crm/flights/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          airline: r!.airline,
          flightNumber: r!.flightNumber,
          flightDate: r!.flightDate || r!.serviceDate,
          scheduledArrival: r!.scheduledArrival,
          terminal: r!.terminal,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as FlightData & { error?: string }
      if (!res.ok) throw new Error(data.error || "track failed")
      setFlight(data)
      if (!data.found) {
        setFlightError(
          tx("No live data for this flight yet") +
            (r!.scheduledArrival ? ` — ${tx("scheduled arrival")} ${r!.scheduledArrival}` : "") +
            (r!.terminal ? ` · ${tx("Terminal")} ${r!.terminal}` : "") + ".",
        )
      }
    } catch {
      setFlightError(tx("Live tracking is not available right now."))
    } finally {
      setFlightBusy(false)
    }
  }

  trackRef.current = () => { void trackFlight() }

  /* Botones de etapa POR TARJETA, como en la foto de Miguel, y
     cambian de estado al presionarlos (decisión 2026-12-01). */
  function pressPickup() {
    const st = r!.stage || ""
    if (st !== "" && st !== "enroute") return
    const nowIso = new Date().toISOString()
    const press = stageButtonPress(st, nowIso)
    const patch: Partial<CRMReservation> = { ...press.patch }
    if (press.patch.stage === "arrived") patch.arrivedAt = nowIso
    ctx.updateReservation(r!.id, patch)
    /* §168+§171: nada automático. El botón de etapa abre el popup
       con el mensaje exacto; solo si Miguel confirma se envía, y
       si lo cierra no se va. Antes (§168) el botón solo avanzaba
       la etapa y el popup nunca salía — defecto en vivo 10:04. */
    setStatusRequest({ kind: st === "" ? "onmyway" : "arrived", nonce: Date.now() })
    if (press.armsTolls) ctx.toast(tx("On the way — toll detection armed (E-ZPass rates)."))
  }

  function pressDropoff() {
    const st = r!.stage || ""
    if (st === "" || st === "enroute") return
    const nowIso = new Date().toISOString()
    const press = stageButtonPress(st, nowIso, r!)
    if (!press.completes && !press.returnLeg) return
    ctx.updateReservation(r!.id, press.patch)
    /* §172: viaje completado = link de tracking apagado. */
    try { localStorage.removeItem(`claris_track_${r!.id}`) } catch {}
    void fetch("/api/crm/tracking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop", reservationId: r!.id }) }).catch(() => {})
    /* §288B: Completed sube a la nube YA, no en la próxima sync. */
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("copiloto:flush-reservations")), 50)
    ctx.toast(tx(press.returnLeg ? "Outbound done — return trip stays open" : "Marked Completed"))
    if (!r!.paid) ctx.patchUi({ paySel: r!.id })
  }

  function recipientPhone(): string {
    const c = ctx.clients.find((x) => x.id === r!.clientId)
    return (c?.phone || r!.passengerPhone || "").trim()
  }

  /* ── Mensaje manual desde el viaje (decisión ~20:26 EST) ────────
     Preseteados por etapa, con el carro, la placa y su nombre del
     registro de Settings (ctx.vehicle). La respuesta en el sitio usa
     EL MISMO sistema de sugerencias de la bandeja: draftReply de la
     nube si existe; si no, buildDraftReply local. Todo pasa por el
     mismo queueOutgoing: el mensaje queda grabado en Mensajes. */
  const clientObj = ctx.clients.find((c) => c.id === r.clientId)
  const latestInbound = ctx.messages
    .filter((m) => m.direction === "inbound" && (m.reservationId === r.id || (!!r.clientId && m.clientId === r.clientId)))
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0]
  /* El mensaje que disparó el popup automático, si lo hubo: el
     cuadrito muestra ESE mensaje (que es el más reciente) y su
     título lo anuncia como nuevo. */
  const autoMsg = autoMsgId ? ctx.messages.find((m) => m.id === autoMsgId) : undefined
  const shownInbound = autoMsg || latestInbound
  const suggestionFor = (m: (typeof ctx.messages)[number]): string =>
    (m.draftReply || "").trim()
      ? (m.draftReply as string)
      : buildDraftReply({
          body: m.body || "",
          fromName: m.fromName || "",
          client: clientObj ? { name: clientObj.name, phone: clientObj.phone } : null,
        })
  const msgFullName = resTitle(ctx, r)
  const vehDesc = [vehicle.year, vehicle.make, vehicle.model, vehicle.color].filter(Boolean).join(" ")
  const replyLang = detectMessageLanguage(shownInbound?.body || "")
  const plateBit = vehicle.plate ? (replyLang === "es" ? `, placa ${vehicle.plate}` : `, plate ${vehicle.plate}`) : ""
  const replyVars = { name: msgFullName, vehicle: vehDesc || "2025 Toyota Grand Highlander", plate: plateBit }
  const presetTexts: Record<"driver" | "onmyway" | "arrived" | "five" | "outside", string> = {
    driver: autoReplyText(vehicle.autoReplies, "driver", replyLang, replyVars),
    onmyway: autoReplyText(vehicle.autoReplies, "onmyway", replyLang, replyVars),
    arrived: autoReplyText(vehicle.autoReplies, "arrived", replyLang, replyVars),
    five: autoReplyText(vehicle.autoReplies, "five", replyLang, replyVars),
    outside: autoReplyText(vehicle.autoReplies, "outside", replyLang, replyVars),
  }
  const inboundQuick = shownInbound ? quickReplyFor(shownInbound.body || "", msgFullName, vehicle.autoReplies) : null
  const msgEditKey = `trip:${r.id}:${autoMsgId || latestInbound?.id || "manual"}`
  const beginMsgEdit288 = () => {
    msgSnapshotRef.current = msgText
    setMsgEditing288(true)
    window.setTimeout(() => msgTextareaRef.current?.focus(), 30)
  }
  function dismissMessage() {
    /* §288: cerrar no envía; la edición GUARDADA queda para reabrir. */
    setMsgOpen(false)
    setMsgEditing288(false)
    setAutoMsgId("")
    setMsgText("")
  }
  function openArrivedMessage() {
    /* §172: UNA sola ruta ARRIVED — la baldosa abre el mismo popup
       de status (mensaje exacto → confirmar → outbox una vez), no
       una segunda hoja manual que duplicaba y confundía. */
    setStatusRequest({ kind: "arrived", nonce: Date.now() })
  }
  function openMessage() {
    setAutoMsgId("")
    setMsgEditing288(false)
    const savedEdit = loadEditedDraft(`trip:${r!.id}:${latestInbound?.id || "manual"}`)
    if (savedEdit.trim()) {
      setMsgText(savedEdit)
    } else if (latestInbound) {
      setMsgText(suggestionFor(latestInbound))
    } else {
      const st = r!.stage || ""
      setMsgText(st === "enroute" ? presetTexts.onmyway : st === "arrived" ? presetTexts.arrived : st === "onboard" ? "" : presetTexts.driver)
    }
    setMsgOpen(true)
  }
  function confirmSendMessage() {
    if (msgEditing288) {
      ctx.toast(tx("Tap SAVE EDIT first — then send the exact text."))
      return
    }
    const body = msgText.trim()
    if (!body) {
      ctx.toast(tx("Write your message…"))
      return
    }
    /* El preseteado de llegada respeta la guarda §3.1: si ya hay un
       aviso de llegada en el outbox para esta reserva, no va otro. */
    if (body === presetTexts.arrived || body.includes("I have arrived and I am waiting outside") || body.includes("I've arrived and I'm waiting outside")) {
      const alreadyQueued = ctx.messages.some(
        (m) =>
          m.direction === "outbound" &&
          m.reservationId === r!.id &&
          ((m.body || "").includes("I have arrived and I am waiting outside") || (m.body || "").includes("I've arrived and I'm waiting outside")),
      )
      if (alreadyQueued) {
        ctx.toast(tx("Arrival message already queued."))
        return
      }
    }
    const to = recipientPhone()
    if (!to) {
      ctx.toast(tx("No phone number for this client — the message was not sent."))
      return
    }
    ctx.queueOutgoing({
      clientId: r!.clientId,
      reservationId: r!.id,
      channel: "SMS",
      lane: "sms_transport",
      fn: "transport",
      fromName: "Island City Transit",
      fromPhone: to,
      body,
      draftReply: "",
    })
    clearEditedDraft(msgEditKey)
    ctx.toast(tx("Message queued in Messages — it sends only through the approved outbox."))
    dismissMessage()
  }

  function mapReady() {
    return document.querySelector(".td-mapcard")?.getAttribute("data-map-ready") === "1"
  }
  /* §103 — DEFECTO TOMTOM (Miguel, 2026-12-05 ~11:03 EST): con
   * TomTom elegido, Navigate SOLO hacía scroll al mapa en vivo y
   * nunca abría navegación («escoge TomTom y no navega»). La llave
   * TomTom SÍ estaba activa: el mapa y la NAVEGACIÓN son cosas
   * distintas y la rama TomTom de openDirections jamás construía un
   * destino. Arreglo en el origen: la dirección se geocodifica con
   * el endpoint del mapa en vivo (/api/crm/tomtom/route — la misma
   * llave server-side que ya dibuja la ruta) y se abre la app
   * TomTom GO con ese destino (launchTomTomGo en helpers). Si la
   * app no responde en ~2 s, abre Google Maps y lo dice; si la
   * dirección no se pudo geocodificar, muestra el mapa en vivo. */
  function openCoordDirections(addr: string, app: "tomtom" | "here") {
    const target = String(addr || "").trim()
    if (!target) { ctx.toast(tx("This stop has no address.")); return }
    const google = navGoogleLink(target, gps)
    /* §199: sin marca permanente ni Google en silencio. Cada toque
       intenta TomTom GO; si no responde, aviso con botones. */
    const point = navPointsRef.current[target]
    if (point) {
      if (app === "here") launchHereWeGo(point, target, () => setTomtomFail({ addr: target, google, point, app })); else launchTomTomGo(point, () => setTomtomFail({ addr: target, google, point, app }))
      return
    }
    ctx.toast(tx(app === "here" ? "Getting the coordinates for HERE WeGo…" : "Getting the coordinates for TomTom GO…"))
    void (async () => {
      let pt: LatLng | null = null
      try {
        const res = await fetch("/api/crm/tomtom/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ geocodeOnly: true, address: target }),
        })
        const data = (await res.json().catch(() => null)) as { point?: { lat: number; lng: number } } | null
        if (data?.point) pt = data.point
      } catch { /* aviso abajo */ }
      if (pt) {
        navPointsRef.current[target] = pt
        /* Fuera del gesto no se lanza a ciegas: botón para abrir. */
        setTomtomFail({ addr: target, google, point: pt, app })
      } else {
        setTomtomFail({ addr: target, google, point: null, app })
      }
    })()
  }
  function openDirections(addr: string) {
    if (!String(addr || "").trim()) { ctx.toast(tx("This stop has no address.")); return }
    if (navApp === "tomtom" || navApp === "here") { openCoordDirections(addr, navApp); return }
    if (navApp === "waze") { window.open(navWazeLink(addr, gps), "_blank", "noopener,noreferrer"); return }
    window.open(navGoogleLink(addr, gps), "_blank", "noopener,noreferrer")
  }
  function openFullRoute() {
    if (!r) return
    if (!(r.pickupAddress || r.dropoffAddress)) { ctx.toast(tx("This stop has no address.")); return }
    if (navApp === "tomtom" || navApp === "here") {
      /* El enlace de TomTom GO/HERE lleva UN destino: el botón Route
       * navega a la próxima parada pendiente según la etapa (antes
       * de recoger, el Pickup; con el pasajero a bordo, la parada
       * intermedia si la hay y si no el destino). La ruta completa
       * con todas las piernas queda en el mapa en vivo (§66) y, en
       * modo Google, en el enlace de ruta completa de siempre. */
      const next = r.stage === "onboard" ? (r.stopAddress || r.dropoffAddress || "") : (r.pickupAddress || "")
      openCoordDirections(next, navApp)
      return
    }
    window.open(googleRouteLink(r, gps), "_blank", "noopener,noreferrer")
  }

  /* Parada de la TARJETA ÚNICA DE RUTA (§103, 2026-12-05 — la
     maqueta de Claude que Miguel aprobó por foto): la insignia con
     la letra de la parada (A/B/C) la une a las demás la línea
     vertical punteada de la tarjeta; la hora va en negrita y los
     minutos en amarillo a la derecha del título, como en la foto.
     Cada parada conserva su Navigate + su botón de etapa (o los
     iconos de mapas cuando la parada no lleva botón de etapa). */
  const routeStop = (
    kind: "pickup" | "stop" | "destination",
    letter: string,
    label: string,
    addr: string,
    eta: string,
    etaSub: string | null,
    navLabel: string,
    stageBtn?: ReactNode,
  ) => (
    <div className="td-stop" key={kind}>
      <span className="td-stop-badge">{letter}</span>
      <div className="td-stop-main">
        <div className="td-addr-lab">
          <span className="lb">{tx(label)}</span>
          {!!eta && (
            <span className="td-eta">
              <b>{eta}</b>
              {etaSub && <span>{etaSub}</span>}
            </span>
          )}
        </div>
        <div className="td-addr">{addr || "—"}</div>
        <div className="td-navrow">
          {/* El botón Navigate ENTERO, como estaba antes del selector
              (orden de Miguel, 2026-12-03 ~15:11 EST, manual §68): la
              elección Google/TomTom YA NO va pegada a este botón —
              tiene su sitio propio en la tarjeta del mapa en vivo
              (TripMapBlock) y manda sobre este botón igual que antes. */}
          <span style={{ display: "flex", flex: 1, minWidth: 0 }}>
            <button type="button" className="td-nav" aria-label={tx(navLabel)} onClick={() => openDirections(addr || "")}>
              {/* Miguel 2026-12-11 23:33 EST: el botón dice solo
                  «Navigation» — la app escogida ya la muestra el
                  selector del mapa, no va repetida en el botón. */}
              {I.nav} {tx("Navigation")}
            </button>
          </span>
          {stageBtn ?? null}
        </div>
      </div>
    </div>
  )

  const stageNow = r.stage || ""
  /* Teléfono del cliente para el botón Call (factor de la foto
     oscura de ChatGPT; la clase .td-call ya existía sin uso). */
  const bannerClient = ctx.clients.find((c) => c.id === r.clientId)
  const clientPhone = bannerClient?.phone || r.passengerPhone || ""
  const clientAddress = (bannerClient?.address || "").trim() || r.pickupAddress || ""
  /* Tiempo de espera corriendo (HH:MM:SS) desde el ancla
     persistida: flightLandedAt si el vuelo ya aterrizó, si no
     arrivedAt; sin ancla, los minutos de espera registrados. */
  const waitAnchor = stageNow === "arrived" ? waitStartedAt(r) : ""
  const waitTotalSecs = waitAnchor
    ? Math.max(0, Math.floor((nowMs - Date.parse(waitAnchor)) / 1000))
    : Math.max(0, Math.floor(Number(r.waitMinutes) || 0)) * 60
  const waitClock = `${String(Math.floor(waitTotalSecs / 3600)).padStart(2, "0")}:${String(Math.floor((waitTotalSecs % 3600) / 60)).padStart(2, "0")}:${String(waitTotalSecs % 60).padStart(2, "0")}`
  const pickupStageBtn = closed ? undefined : stageNow === "" ? (
    <button type="button" className="td-stagebtn live" onClick={pressPickup}>{I.carFill} {tx("I'm On My Way")}</button>
  ) : stageNow === "enroute" ? (
    <button type="button" className="td-stagebtn live" onClick={pressPickup}>{I.check} {tx("Arrived at Pickup")}</button>
  ) : (
    /* Dixie 2026-12-11: ya no es un botón muerto. Si la etapa llegó a
       Arrived sin que el mensaje se confirmara (p. ej. avanzó desde
       TODAY), tocarlo abre el popup ARRIVED; si ya se envió, avisa.
       Nunca silencio. */
    <button type="button" className="td-stagebtn done" onClick={openArrivedMessage}>{I.check} {tx("Arrived")}</button>
  )
  const destStageBtn = closed || stageNow === "" || stageNow === "enroute" ? undefined : (
    <button type="button" className="td-stagebtn live" onClick={pressDropoff}>
      {I.check} {tx("Complete Trip")}
    </button>
  )

  /* SIN barra fija (§103, 2026-12-05): la barra del §99 repetía
     la acción de la etapa y el botón salía DOS VECES a la vez (la
     tarjeta y la barra). La maqueta de Claude lo muestra UNA sola
     vez — dentro de la tarjeta de ruta — y la foto manda: la
     acción de la etapa vive solo en su parada. */

  return (
    <div className="tdscreen">
      <div className="tdwrap">
        {/* §171: si ESTE teléfono no tiene sesión, la etapa que
            toque aquí NO llega al otro — se dice aquí mismo, donde
            trabaja, no escondido detrás de la hoja. */}
        {!ctx.signedIn ? (
          <div className="notebox syncbanner" role="alert" style={{ margin: "0 0 8px", border: "1.5px solid var(--due)" }}>
            <b>{tx("This phone is not updating from the cloud.")}</b>
            <div style={{ marginTop: 4 }}>{tx("Sign in with the same account as your other phone so the trip stage matches on both.")}</div>
            <button type="button" className="btn primary" style={{ marginTop: 8 }} onClick={() => ctx.patchUi({ settings: true, settingsCloud: true })}>
              {tx("Sign in on this phone")}
            </button>
          </div>
        ) : null}
        {/* Header — FULL ROUTE arriba a la derecha, EN la fila del
            header como en el diseño original de ChatGPT */}
        <div className="td-head">
          <button type="button" className="td-back" onClick={() => { clearOpenTrip(); ctx.patchUi({ resSel: null }) }}>{I.back} {tx("Back")}</button>
          <div className="td-title">{tx("Trip Detail")}</div>
          <button type="button" className="td-routebar" onClick={openFullRoute}>
            {tx("FULL ROUTE")} {I.pin}
          </button>
        </div>

        {/* §212: mapa franja ARRIBA (v7 aprobado), selector píldora en su esquina, pins pickup/drop-off + carro. */}
        <TripMapBlock ctx={ctx} r={r} navApp={navApp} etaFallback={routeMins > 0 ? { mins: routeMins, miles: routeMi } : null} onNavAppChange={(app) => { if (app === "tomtom") clearTomtomGoMissing(); setNavApp(app) }} />

        {/* §212: cliente UNA fila — nombre, pasajeros, estado y Call SIN número visible (§214, Miguel 22:40 EST: el número se desbordaba; el botón llama al número del cliente de esta reserva). Sin dirección repetida (vive en Pickup), sin franja vehículo. */}
        <div className="tdcard">
          <div className="td-toprow td-clientrow">
            <ClientAvatar ctx={ctx} clientId={r.clientId} />
            <div className="td-clientmain">
              <div className="td-name">{resTitle(ctx, r)}</div>
              <div className="td-clientmeta">
                <span>{r.passengers} {tx("pass.")}</span>
                {(Number(r.luggage) || 0) > 0 && <span>· {I.suitcase} {r.luggage}</span>}
                {isReturnLeg(r) && <span className="td-returnchip">· {tx("Return")}</span>}
              </div>
            </div>
            <div className="td-clientstatus">
              {/* §299 LENTE: one status, the record's — In Progress only
                  once the trip started; a Requested booking must not
                  read In Progress here while the list says Requested. */}
              {r.status === "Cancelled" ? (
                <span className="td-pill grey">{tx("Cancelled")}</span>
              ) : (
                <span className="td-pill">{I.check} {tx(tripStatusLabel(r.status, r.stage))}</span>
              )}
              <span className="td-clientclock">{I.clock} {serviceDateLabel} · {fmt12(r.pickupTime)}</span>
            </div>
            {digitsOf(clientPhone).length >= 7 && (
              <a className="td-call" href={`tel:+${digitsOf(clientPhone).length === 10 ? "1" : ""}${digitsOf(clientPhone)}`} aria-label={tx("Call")}>{I.phone} {tx("Call")}</a>
            )}
          </div>
          {hasFlight && (
            <>
              <div className="td-hr" />
              <div className="td-vehrow">
                <div className="td-flight">
                  <span style={{ color: "#E6EDF7", display: "grid", placeItems: "center" }}>{I.plane}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="fn">{flightLabel || r.airport || "—"}</div>
                    {!!r.scheduledArrival && <div className="fa">{tx("Arr:")} {r.scheduledArrival}</div>}
                  </div>
                </div>
              </div>
              <div className="td-checkrow">
                <button type="button" className="td-btn-blue" disabled={flightBusy || !r.flightNumber} onClick={() => void trackFlight()}>
                  {I.plane} {flightBusy ? tx("Checking…") : tx("Check Flight")}
                </button>
                <span className={flightPill.cls} style={{ alignSelf: "center" }}>{flightPill.text}</span>
              </div>
              {flightError && <div style={{ color: "var(--due)", fontSize: 13, fontWeight: 600, marginTop: 8 }}>{flightError}</div>}
              {flight?.found && (
                <div style={{ marginTop: 8, fontSize: 13 }}>
                  <div>
                    <b>{flight.status || "—"}</b>
                    {flight.progressPercent != null ? ` · ${flight.progressPercent}%` : ""}
                    {" · "}{flight.departure?.airport || ""} {fmtDateTime(flight.departure?.estimated || flight.departure?.scheduled || "", "en-US")}
                    {" → "}{flight.arrival?.airport || ""} {fmtDateTime(flight.arrival?.estimated || flight.arrival?.scheduled || "", "en-US")}
                  </div>
                  <div style={{ color: "var(--muted)", fontWeight: 600 }}>
                    {tx(flight.source === "adsb-live+reservation-schedule" ? "Terminal / Gate (live)" : "Terminal on file")}: {[flight.arrival?.terminal, flight.arrival?.gate].filter(Boolean).join(" / ") || "—"}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* TARJETA ÚNICA DE RUTA (§103, 2026-12-05): etapas +
            Pickup/Stop/Destination en UNA tarjeta con la línea de
            ruta A-B-C de la maqueta de Claude (punto 2 de su foto).
            Las etapas son las CINCO del §97 (línea con círculos),
            mudadas aquí arriba; cada parada conserva su Navigate +
            su botón de etapa, como en la foto. */}
        <div className="tdcard">
          <div className="tdsteps">
            {STEP_LABELS.map((label, i) => (
              <div key={label} className={`tdstep ${steps[i]}${i > 0 && steps[i - 1] === "done" ? " segdone" : ""}`}>
                <span className="dot">{steps[i] === "done" ? I.check : steps[i] === "now" && i === 1 ? I.clock : i + 1}</span>
                <small>{tx(label)}</small>
              </div>
            ))}
          </div>
          {stageNow === "arrived" && (
            <div style={{ marginTop: 12, textAlign: "center" }}>
              <span className="td-fpill grey">{I.clock} {tx("Waiting")} · {waitClock}</span>
            </div>
          )}
          {closed && r.paid && (
            <div style={{ marginTop: 12, textAlign: "center" }}>
              <span className="td-pill">{I.check} {tx("PAID")} · {payLabel(r.paymentMethod)}</span>
            </div>
          )}
          <div className="td-hr" />
          <div className="td-route-stops">
            {routeStop("pickup", "A", "Pickup", r.pickupAddress || "", fmt12(r.pickupTime), pickupIn != null ? `${pickupIn} min` : null, "Navigate to Pickup", pickupStageBtn)}
            {!!r.stopAddress && routeStop("stop", "B", "Stop", r.stopAddress, "", null, "Navigate to Stop")}
            {routeStop("destination", r.stopAddress ? "C" : "B", "Destination", r.dropoffAddress || "", routeMins > 0 ? addMinutes(r.pickupTime, routeMins) : "", routeMins > 0 ? `${routeMins} min` : null, "Navigate to Destination", destStageBtn)}
          </div>
          {/* §204 round trip (Miguel 21:21 EST): SOLO si es round trip.
              Botón pequeño junto a Destination / antes de cerrar: al
              cerrarlo genera el regreso copiando todo invertido, sin
              llenar nada; hora/destino editables si cambian. Misma
              reservación. Ya en el regreso: línea RETURN invertida. */}
          {isRoundTripReservation(r) && !isReturnLeg(r) && !closed && (
            /* Miguel 2026-12-11 23:35 EST: cuadro Return Trip visible,
               tamaño normal de pulgar, no miniatura; sin botón extra
               debajo — el propio cuadro es el toque. */
            <button type="button" className="td-returnline" style={{ width: "100%", cursor: "pointer", textAlign: "left", color: "var(--ink)" }}
              onClick={() => { ctx.updateReservation(r.id, returnLegPatch(r, new Date().toISOString())); ctx.toast(tx("Return trip created — copied inverted, nothing to fill.")) }}>
              <span style={{ fontSize: 16 }}>↩ <b>{tx("Return Trip")}</b></span>
              <span style={{ marginLeft: "auto", color: "var(--yellow)", fontWeight: 800 }}>{tx("Round trip")} ›</span>
            </button>
          )}
          {isReturnLeg(r) && (
            /* §212: línea pequeña honesta, sin caja grande ni afirmar
               «copied inverted» sobre direcciones que no lo prueban.
               La hora de recogida del regreso ES pickupTime si ya se
               conoce (Shah 2:15 PM); returnTime solo si difiere. */
            <div className="td-returnline">
              <span style={{ fontSize: 16 }}>⇄ <b>{tx("Return Trip")}</b> · {tx("Pickup")} {fmt12(r.returnTime || r.pickupTime)}</span>
              <label className="td-returntime">
                <span>{tx("Return time")}</span>
                <input type="time" value={r.returnTime || r.pickupTime || ""} onChange={(e) => ctx.updateReservation(r.id, { returnTime: e.target.value, ...(e.target.value ? { pickupTime: e.target.value } : {}), updatedAt: new Date().toISOString() })} />
              </label>
            </div>
          )}
        </div>

        {/* §204: TripProof sin bloques grandes — guardado en el record
            y dentro del recibo; aquí solo una línea expandible. */}
        {(r.stageProofs || []).length > 0 && (
          <details className="tdcard" style={{ padding: "10px 14px" }}>
            <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 13.5 }}>{tx("TripProof · GPS")} ›</summary>
            {r.stageProofs.map((p) => (
              <div key={p.stage} className="td-proof">
                <div className="who"><span>{p.stage === "enroute" ? tx("On the way") : p.stage === "arrived" ? tx("Arrived") : p.stage === "onboard" ? tx("On board") : tx("Drop Off")}</span><b>{fmtDateTime(p.at, "en-US")}</b></div>
                <div className="place">{p.place || (p.lat != null && p.lng != null ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` : tx("Location unavailable"))}</div>
              </div>
            ))}
          </details>
        )}

        {/* §168+§172 — panel de status ARRIBA, junto a la ruta:
            ON THE WAY / ARRIVED / WAITING / I'M OUTSIDE → mensaje
            exacto → Miguel confirma → outbox una vez. Nada automático. */}
        <StatusMessagePanel ctx={ctx} reservation={r} status={statusSwitch} request={statusRequest} onRequestHandled={() => setStatusRequest(null)} />

        {/* FARE — fila de 4 columnas como en la foto de Miguel
            (Fare / método / Tolls / Tip, con su icono y color) */}
        <details className="tdcard" style={{ padding: "12px 14px" }}>
          <summary style={{ cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 700, fontSize: 14.5, listStyle: "none" }}>
            <span>{tx("Charge")} · {tx("Fare")} / {tx("Tolls")} / {tx("Tip")}</span>
            <span style={{ color: "#35D465", fontSize: 17 }}>{money(total)} ›</span>
          </summary>
          {suggestedGeneral > 0 && (
            <div className="td-chargesub">
              {tx("Suggested general")} ~{money(suggestedGeneral)}
              {specialPrice > 0 ? ` · ${tx("Special")} ${money(specialPrice)} ${tx("apart")}` : ""}
            </div>
          )}
          <div className="td-fare4" style={{ marginTop: 12 }}>
            <div className="td-fcol">
              <span className="fi" style={{ color: "#5EA9FF" }}>{I.dollar}</span>
              <span className="fl" style={{ color: "#5EA9FF" }}>{tx("Fare")}</span>
              {(Number(r.fare) || 0) > 0 ? (
                <b>{money(Number(r.fare) || 0)}</b>
              ) : (
                <button type="button" className="stchip" style={{ cursor: "pointer" }} onClick={() => ctx.openReservationForm({ id: r.id })}>
                  ✎ {tx("Set fare")}
                </button>
              )}
            </div>
            {!!r.paymentMethod && (
              <div className="td-fcol">
                <span className="fi" style={{ color: "#35D465" }}>{I.cash}</span>
                <span className="fl" style={{ color: "#35D465" }}>{payLabel(r.paymentMethod)}</span>
                <b style={{ color: "#35D465" }}>{money(Number(r.fare) || 0)}</b>
              </div>
            )}
            <div className="td-fcol">
              <span className="fi" style={{ color: "#8FB4E8" }}>{I.road}</span>
              <span className="fl" style={{ color: "#8FB4E8" }}>{tx("Tolls")}</span>
              <b>{money(Number(r.tolls) || 0)}</b>
            </div>
            <div className="td-fcol">
              <span className="fi" style={{ color: "#FFC11A" }}>{I.star}</span>
              <span className="fl" style={{ color: "#FFC11A" }}>{tx("Tip")}</span>
              <b>{money(tipOf(r))}</b>
            </div>
            {!r.paymentMethod && (
              <div className="td-fcol">
                <span className="fi" style={{ color: "#5EA9FF" }}>{I.receipt}</span>
                <span className="fl" style={{ color: "#5EA9FF" }}>{tx("Total")}</span>
                <b>{money(total)}</b>
              </div>
            )}
          </div>
          {waitFeeOf(r) > 0 && (
            <div className="td-frow" style={{ marginTop: 8 }}><span>{tx("Waiting")}</span><b>{money(waitFeeOf(r))}</b></div>
          )}
          {r.fareAllIn && (
            <div className="notebox" style={{ margin: "4px 0" }}>
              🎖️ {tx("Preferential rate — all-inclusive: the total is the flat fare. Tolls stay recorded in the trip notes and are not added on top.")}
            </div>
          )}
          {/* §289 vista interna SOLO Miguel: toll incluido registrado,
              tip, recibido y ganancia neta tras tolls. El cliente ve
              «Tolls included» sin monto ni neto. */}
          {(Number(r.tolls) || 0) > 0 && (() => {
            const net = internalNet(r, waitFeeOf(r))
            return (
              <div className="notebox" style={{ margin: "4px 0" }}>
                <b>{tx("Your record (not on the client receipt)")}</b>
                <div className="td-frow"><span>{tx(net.tollsIncludedInPrice ? "Tolls included in price" : "Tolls")}</span><b>{money(net.tollsRecorded)}</b></div>
                {net.tip > 0 && <div className="td-frow"><span>{tx("Tip")}</span><b>{money(net.tip)}</b></div>}
                {net.received > 0 && <div className="td-frow"><span>{tx("Amount received")}</span><b>{money(net.received)}</b></div>}
                <div className="td-frow"><span><b>{tx("Net after tolls")}</b></span><b>{money(net.netAfterTolls)}</b></div>
              </div>
            )
          })()}
          {r.paid && (
            <div style={{ fontSize: 13, color: "var(--muted)", fontWeight: 600, marginTop: 2 }}>
              {tx("Paid on")} {r.paidAt || "—"}{r.payRef ? ` · ${r.payRef}` : ""}
              {r.paymentMethod === "Efectivo" && (Number(r.cashTendered) || 0) > 0 ? ` · ${tx("Cash / change")} ${money(r.cashTendered)} / ${money(r.cashChange)}` : ""}
            </div>
          )}
          {!r.paid && (
            <button type="button" className="btn primary" style={{ marginTop: 10, padding: "12px" }} onClick={() => ctx.patchUi({ paySel: r.id })}>
              {tx("CHARGE")} {money(total)}
            </button>
          )}
          <SuggestedPricePanel ctx={ctx} reservation={r} />
        </details>

        {/* Rejilla de acciones (§103, 2026-12-05 — como la maqueta):
            Message a ancho completo ABRE la rejilla (su sitio del
            2026-12-01, ~20:23 EST; la maqueta dice "NADA SE QUITA" y
            Message es función ordenada por Miguel) y la fila de 4
            de la foto cierra: I've arrived / Photos / Notes /
            Receipt, cada tile con su icono y sus dos textos. */}
        <button type="button" className="td-act wide" onClick={openMessage}>
          {I.mail}
          <span>
            <span className="t1">{tx("Message")}</span>
            <span className="t2" style={{ display: "block" }}>{tx("Text this client")}</span>
          </span>
        </button>
        <div className="td-grid td-grid3">
          <button type="button" className="td-act" onClick={() => setPhotosOpen((o) => !o)} aria-expanded={photosOpen}>
            {I.photo}
            <span>
              <span className="t1">{tx("Photos")} ({r.photos.length})</span>
              <span className="t2" style={{ display: "block" }}>{tx("Accident evidence")}</span>
            </span>
          </button>
          <button type="button" className="td-act" onClick={() => setNotesOpen((o) => !o)} aria-expanded={notesOpen}>
            {I.note}
            <span>
              <span className="t1">{tx("Notes")}</span>
              <span className="t2" style={{ display: "block" }}>{visibleReservationNotes(r.notes) ? tx("View note") : tx("Add Note")}</span>
            </span>
          </button>
          <button type="button" className="td-act" onClick={() => { ctx.patchUi({ receiptSel: r.id }); ctx.toast(tx("Opening receipt…")) }}>
            {I.receipt}
            <span>
              <span className="t1">{tx("Receipt")}</span>
              <span className="t2" style={{ display: "block" }}>{tx("Print / Share")}</span>
            </span>
          </button>
        </div>
        {photosOpen && (
          <div className="tdcard">
            <CrmPhotosBlock photos={r.photos} kind="reservations" recordId={r.id} userId={ctx.ownerId} onChange={(photos) => ctx.updateReservation(r.id, { photos })} />
          </div>
        )}
        {notesOpen && (
          <div className="tdcard">
            {/* §168: Notes funciona aquí mismo — escribir y guardar,
                sin dar la vuelta por Edit. */}
            <textarea
              className="td-msg-ta"
              value={notesDraft ?? visibleReservationNotes(r.notes)}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder={tx("Write a note for this trip…")}
              aria-label={tx("Notes")}
              style={{ minHeight: 90 }}
            />
            <button
              type="button"
              className="btn primary"
              style={{ marginTop: 8, width: "100%", padding: 12 }}
              onClick={() => {
                ctx.updateReservation(r.id, { notes: notesWithInternalMarkers(notesDraft ?? visibleReservationNotes(r.notes), r.notes) })
                setNotesDraft(null)
                ctx.toast(tx("Note saved."))
              }}
            >
              {tx("Save note")}
            </button>
          </div>
        )}

        {/* Edit / Delete — REGLA DEL LIBRO (Miguel, 2026-12-08):
            si la reserva ya llegó al Libro (paid), el original no se
            edita ni se borra desde aquí: en vez de la fila va la
            nota de contra-asiento. */}
        {(
        <>
        <div className="td-edrow">
          {canEditOrDeleteReservation(r) && (
          <button type="button" className="td-edit" onClick={() => ctx.openReservationForm({ id: r.id })}>
            {I.pencil} {tx("Edit")}
          </button>
          )}
          {/* §168 (diseño de Miguel): DELETE se divide en dos botones
              uno al lado del otro — DELETE y RESET. RESET devuelve la
              reserva a como si no hubiera empezado. */}
          <button type="button" className="td-del" onClick={() => setConfirmDelete(true)}>
            {I.trash} {tx("DELETE")}
          </button>
          <button type="button" className="td-edit" onClick={() => setConfirmReset(true)}>
            ↺ {tx("RESET")}
          </button>
        </div>
        {confirmReset && (
          <div className="td-confirm" role="dialog" aria-modal="true" aria-label={tx("Reset this reservation?")}>
            <div className="td-confirm-card">
              <div className="td-confirm-title">{tx("Reset this reservation?")}</div>
              <div className="td-confirm-sub">
                {tx("It goes back to not started: trip stage cleared and status messages can be sent again. The reservation itself is not deleted.")}
              </div>
              <div className="td-confirm-row">
                <button type="button" className="td-confirm-cancel" onClick={() => setConfirmReset(false)}>
                  {tx("Cancel")}
                </button>
                <button
                  type="button"
                  className="td-msg-send"
                  onClick={() => {
                    statusSwitch.resetTrip(r.id)
                    ctx.updateReservation(r.id, {
                      stage: "",
                      arrivedAt: "",
                      stageProofs: [],
                      ...(r.status === "Completed" ? { status: "Confirmed" as const } : {}),
                    })
                    setConfirmReset(false)
                    ctx.toast(tx("Reservation reset — not started."))
                  }}
                >
                  ↺ {tx("RESET")}
                </button>
              </div>
            </div>
          </div>
        )}
        {confirmDelete && (
          <div className="td-confirm" role="dialog" aria-modal="true" aria-label={tx("Delete this reservation?")}>
            <div className="td-confirm-card">
              <div className="td-confirm-title">{tx("Delete this reservation?")}</div>
              <div className="td-confirm-sub">
                {resTitle(ctx, r)} · {r.serviceDate} · {r.pickupTime}
                      {!canEditOrDeleteReservation(r) && (<div>{tx("This trip is marked paid / in the books. Deleting removes the record from this phone and the cloud.")}</div>)}
              </div>
              <div className="td-confirm-row">
                <button type="button" className="td-confirm-cancel" onClick={() => setConfirmDelete(false)}>
                  {tx("Cancel")}
                </button>
                <button
                  type="button"
                  className="td-confirm-del"
                  onClick={() => {
                    ctx.removeReservation(r.id)
                    ctx.patchUi({ resSel: null })
                  }}
                >
                  {I.trash} {tx("Delete")}
                </button>
              </div>
            </div>
          </div>
        )}
        </>
        )}
        {msgOpen && (
          <div className="td-confirm" role="dialog" aria-modal="true" aria-label={tx("Message to")}>
            <div className="td-confirm-card msg">
              <div className="td-confirm-title">{autoMsg ? `${tx("New message from")} ${resTitle(ctx, r)}` : `${tx("Message to")} ${resTitle(ctx, r)}`}</div>
              {shownInbound && (
                <div className="td-msg-in">
                  <span className="lb">{tx("Latest message from")} {resTitle(ctx, r)}</span>
                  {shownInbound.body || "—"}
                </div>
              )}
              <div className="td-msg-chips">
                <button type="button" className={`td-msg-chip${msgText === presetTexts.driver ? " on" : ""}`} onClick={() => setMsgText(presetTexts.driver)}>
                  {tx("This is your driver")}
                </button>
                <button type="button" className={`td-msg-chip${msgText === presetTexts.onmyway ? " on" : ""}`} onClick={() => setMsgText(presetTexts.onmyway)}>
                  {tx("On my way")}
                </button>
                <button type="button" className={`td-msg-chip${msgText === presetTexts.five ? " on" : ""}`} onClick={() => setMsgText(presetTexts.five)}>
                  {tx("5 min")}
                </button>
                <button type="button" className={`td-msg-chip${msgText === presetTexts.outside ? " on" : ""}`} onClick={() => setMsgText(presetTexts.outside)}>
                  {tx("I'm outside")}
                </button>
                <button type="button" className={`td-msg-chip${msgText === presetTexts.arrived ? " on" : ""}`} onClick={() => setMsgText(presetTexts.arrived)}>
                  {tx("I've arrived")}
                </button>
                {!!inboundQuick && inboundQuick !== presetTexts.onmyway && inboundQuick !== presetTexts.five && inboundQuick !== presetTexts.arrived && inboundQuick !== presetTexts.outside && (
                  <button type="button" className={`td-msg-chip${msgText === inboundQuick ? " on" : ""}`} onClick={() => setMsgText(inboundQuick)}>
                    {tx("Quick reply")}
                  </button>
                )}
                {latestInbound && (
                  <button type="button" className="td-msg-chip" onClick={() => setMsgText(suggestionFor(latestInbound))}>
                    {tx("Use suggested reply")}
                  </button>
                )}
              </div>
              {!msgEditing288 ? (
                <button type="button" className="btn primary" style={{ width: "100%", minHeight: 58, fontSize: 19, fontWeight: 900, borderRadius: 16, marginTop: 12 }} onClick={beginMsgEdit288}>
                  ✎ {tx("EDIT")}
                </button>
              ) : (
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button type="button" className="btn primary" style={{ flex: "1.4 1 0", minHeight: 58, fontSize: 17, fontWeight: 900, borderRadius: 16 }}
                    onClick={() => {
                      const text = msgText.trim()
                      if (!text) { ctx.toast(tx("Write your message…")); return }
                      saveEditedDraft(msgEditKey, text)
                      setMsgText(text)
                      setMsgEditing288(false)
                      ctx.toast(tx("Edit saved — nothing was sent."))
                    }}>
                    {tx("SAVE EDIT")}
                  </button>
                  <button type="button" className="btn" style={{ flex: "1 1 0", minHeight: 58, fontSize: 17, fontWeight: 900, borderRadius: 16 }}
                    onClick={() => { setMsgText(msgSnapshotRef.current); setMsgEditing288(false) }}>
                    {tx("CANCEL EDIT")}
                  </button>
                </div>
              )}
              <textarea
                ref={msgTextareaRef}
                className="td-msg-ta"
                rows={5}
                value={msgText}
                readOnly={!msgEditing288}
                onFocus={() => { if (!msgEditing288) beginMsgEdit288() }}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={tx("Write your message…")}
                aria-label={tx("Write your message…")}
                style={{ fontSize: 17, lineHeight: 1.45 }}
              />
              <div className="td-msg-note">{tx("Tap EDIT to change the exact text. SAVE EDIT keeps it here until you send. Nothing is sent unless you tap Send message. Don't reply closes this and sends nothing.")}</div>
              <div className="td-confirm-row">
                <button
                  type="button"
                  className="td-confirm-cancel"
                  onClick={dismissMessage}
                >
                  {tx("Don't reply")}
                </button>
                <button type="button" className="td-msg-send" onClick={confirmSendMessage}>
                  {tx("Send message")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
