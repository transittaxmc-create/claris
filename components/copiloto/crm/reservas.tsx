"use client"

/**
 * RESERVAS del CRM nuevo — puerto de la vista del prototipo con las
 * mejoras del formulario pedidas por Miguel (2026-11-26, en vivo):
 * indicador de campo requerido (punto rojo → verde al llenarse) y
 * SAVE apagado hasta completar; auto-llenado desde el mensaje para
 * solo verificar; dirección verificable (calle + número + ciudad
 * juntos; si no combina, cambia de color) con botón GPS al lado que
 * la enlaza a la ubicación real (geo.ts de producción); parada
 * opcional verificada igual; bloque de aeropuerto SOLO en recogidas
 * de aeropuerto, con el número de vuelo tocable para ver su estado.
 *
 * Precio: panel de tarifa con la fórmula TLC + tabla de rutas +
 * bandas del estudio del 2026-11-28 (lib/crm/fare.ts); si el cliente
 * tiene tarifa preferencial que calza con la ruta, manda ella. El
 * precio se toca y se ajusta (−10/−15/−20 % o cifra escrita).
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { CURRENT_DROPOFF_KEY, CURRENT_PICKUP_KEY, captureLocation } from "@/components/copiloto/geo"
import { calcPrice, competitiveFare, marketAppLinks, routeEst, specialFareMatch, specialFareProp, zoneOf, type FareForm } from "@/lib/crm/fare"
import { findDuplicateReservation } from "@/lib/crm/message-info"
import { SUGGESTED_AUTOFILL_MAX, isDispatchNotes, plausibleServiceRoute } from "@/lib/crm/scanner-guard"
import { notesWithInternalMarkers, visibleReservationNotes } from "@/lib/crm/crm-cloud"
import { bookingBucket, isReturnLeg, isRoundTripReservation, isTodayCompleted } from "@/lib/crm/stage"
import { tollsIncludedInTotal, waitIncludedInTotal } from "@/lib/crm/receipt-lines"
import type { CrmCtx } from "./ctx"
import { fmtDateTime, fmtPickupTime, googleRouteLink, money, todayKey, navGoogleLink, navWazeLink } from "./helpers"
import { STAGE_FLOW, stageBtnLabel, stepsBar } from "./hoy"
import { tx } from "./i18n"
import { NavLogos } from "./logos"
import { ReservationScanner } from "./reservation-scanner"
import { CrmPhotosBlock } from "./photos-block"
import { TripReceiptPrint } from "./trip-receipt-print"
import { TripDetailScreen } from "./trip-detail"
import { MoneyField, PriceEditPopup, TripReceiptPanel, chargeTotal, waitFeeOf } from "./sheets"
import { elapsedWaitMinutes, nextTripStagePatch, waitStartedAt } from "@/lib/crm/trip-timing"
import { confirmTripArrival } from "./arrival"
import { CRM_AIRPORTS, PAYMENT_METHODS, RES_STATUSES, emptyReservation, payLabel, type CRMReservation, type ReservationStatus } from "./types"

const resTitle = (ctx: CrmCtx, r: CRMReservation) => r.passengerName || ctx.clients.find((c) => c.id === r.clientId)?.name || "—"


/** §219 PRICE CHECK independiente (Miguel 2026-12-11 23:55 EST): el
 *  estimador solo se alcanzaba con un trabajo abierto; viaje completado
 *  no abre estimado. Herramienta sin cliente/viaje: pickup + dropoff,
 *  suggested general + botones Open con viaje puesto (§218). */
function PriceCheckTool() {
  const [open, setOpen] = useState(false)
  const [pickup, setPickup] = useState("")
  const [dropoff, setDropoff] = useState("")
  const [coords, setCoords] = useState<{ pickupLat?: number; pickupLng?: number; dropoffLat?: number; dropoffLng?: number }>({})
  const [route, setRoute] = useState<{ mi: number; mins: number; key: string } | null>(null)
  const [checked, setChecked] = useState<Record<string, number>>({})
  const key = pickup.trim() + ">" + dropoff.trim()
  useEffect(() => {
    const a = pickup.trim(), b = dropoff.trim()
    if (!open || a.length < 6 || b.length < 6) return
    const t = setTimeout(() => {
      const geo = (address: string) => fetch("/api/crm/tomtom/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ geocodeOnly: true, address }) }).then((x) => x.json()).catch(() => null)
      Promise.all([geo(a), geo(b)]).then(([pa, pb]) => {
        if (pa?.point && pb?.point) setCoords({ pickupLat: pa.point.lat, pickupLng: pa.point.lng, dropoffLat: pb.point.lat, dropoffLng: pb.point.lng })
      })
      fetch("/api/crm/tomtom/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ waypoints: [{ address: a }, { address: b }] }) })
        .then((x) => x.json()).then((d) => { if (d && d.configured && d.distanceM > 0) setRoute({ mi: d.distanceM / 1609.344, mins: Math.max(1, Math.round((d.durationTrafficS || d.durationNoTrafficS) / 60)), key: a + ">" + b }) }).catch(() => {})
    }, 700)
    return () => clearTimeout(t)
  }, [open, pickup, dropoff])
  const ready = pickup.trim().length >= 6 && dropoff.trim().length >= 6
  const calc = ready ? calcPrice({ pickupAddress: pickup, dropoffAddress: dropoff, routeMi: route?.key === key ? route.mi : undefined, routeMins: route?.key === key ? route.mins : undefined } as FareForm) : null
  const competitive = competitiveFare([checked.Uber, checked.Lyft, checked.Empower, checked.throo])
  const general = calc ? (competitive ? competitive.suggested : calc.total) : 0
  const links = marketAppLinks(pickup, dropoff, coords)
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)} style={{ width: "100%", minHeight: 48, fontWeight: 800 }}>
        💲 {tx("Price check")} {open ? "▾" : "▸"}
      </button>
      {open && (
        <div className="pricepanel" style={{ marginTop: 8 }}>
          <div className="fld"><label>{tx("Pickup")}</label>
            <input className="search" style={{ width: "100%" }} placeholder={tx("Pickup address…")} value={pickup} onChange={(e) => setPickup(e.target.value)} /></div>
          <div className="fld" style={{ marginTop: 8 }}><label>{tx("Drop-off")}</label>
            <input className="search" style={{ width: "100%" }} placeholder={tx("Drop-off address…")} value={dropoff} onChange={(e) => setDropoff(e.target.value)} /></div>
          {calc ? (<>
            <div className="pp-head" style={{ marginTop: 10 }}>{tx("SUGGESTED PRICE")} · {tx(calc.band.name)}</div>
            <div className="pp-price">{money(general)}</div>
            <div className="pp-note">{tx("General suggested for anybody:")} {money(general)}{competitive ? " · " + tx("average of checked apps") + " " + money(competitive.avg) : " · " + tx("formula estimate, no live app price checked")}. {tx("Zones:")} {calc.za} → {calc.zb}{route?.key === key ? " · " + route.mi.toFixed(1) + " mi · " + route.mins + " min" : ""}. {tx("Only you see this. Never the client.")}</div>
            <div className="pp-head" style={{ marginTop: 10 }}>{tx("CHECK THE APPS — TAP, SEE, TYPE")}</div>
            <div className="grid2">
              {(["Uber", "Lyft", "Empower", "throo"] as const).map((label) => (
                <div className="fld" key={label}><label>{label}</label>
                  <a className="btn" style={{ display: "block", textAlign: "center", marginBottom: 6 }} href={links[label]} target="_blank" rel="noreferrer">{tx("Open")} {label}</a>
                  <MoneyField value={checked[label] || 0} onChange={(n) => setChecked({ ...checked, [label]: Math.max(0, n) })} />
                </div>
              ))}
            </div>
            <div className="pp-note">{tx("Uber/Lyft open with the trip filled in. Empower/throo do not allow prefill: the button opens their app, paste the addresses there.")} <a href={links.FareEstimate} target="_blank" rel="noreferrer">{tx("Open FareEstimate (Uber/Lyft/taxi range, no login)")}</a></div>
          </>) : <div className="pp-note" style={{ marginTop: 8 }}>{tx("Write the pickup and drop-off to see the suggested price.")}</div>}
        </div>
      )}
    </div>
  )
}

export function ReservasTab({ ctx }: { ctx: CrmCtx }) {
  // §168 (Miguel 2026-12-11: abre BOOKINGS y «no hay nada» con la
  // reserva en la nube): entrar a BOOKINGS trae la nube de verdad,
  // sin esperar el ciclo. Sin sesión, el banner §157 arriba lo dice
  // claro con el botón de entrar — nunca «no hay nada» en silencio.
  const refreshCloud = ctx.refreshCloud
  useEffect(() => { refreshCloud() }, [refreshCloud])
  const q = ctx.ui.resQuery.trim().toLowerCase()
  const today = todayKey()
  const [todayCompletedOpen, setTodayCompletedOpen] = useState(false)
  const match = (r: CRMReservation) =>
    !q ||
    resTitle(ctx, r).toLowerCase().includes(q) ||
    (r.passengerPhone || "").toLowerCase().includes(q) ||
    (r.pickupAddress || "").toLowerCase().includes(q) ||
    (r.dropoffAddress || "").toLowerCase().includes(q)
  // Today's closeout includes trips scheduled today and older trips paid today.
  const todayCompleted = ctx.reservations
    .filter((r) => isTodayCompleted(r, today) && match(r))
    .sort((a, b) => ((b.paidAt || b.serviceDate) + b.pickupTime).localeCompare((a.paidAt || a.serviceDate) + a.pickupTime))
  // §289: Completed/Cancelled NUNCA en UPCOMING (el regreso cerrado
  // de Shah salía RETURN TRIP OPEN con el contador en 1 y PAST
  // vacío). Regreso vivo Confirmed sí es upcoming; lo cerrado de
  // hoy cuenta en el contador y vive en PAST & COMPLETED.
  const upcoming = ctx.reservations
    .filter((r) => bookingBucket(r, today) === "upcoming" && match(r))
    .sort((a, b) => (a.serviceDate + a.pickupTime).localeCompare(b.serviceDate + b.pickupTime))
  const past = ctx.reservations
    .filter((r) => bookingBucket(r, today) === "past" && match(r))
    .sort((a, b) => (b.serviceDate + b.pickupTime).localeCompare(a.serviceDate + a.pickupTime))
  const row = (r: CRMReservation) => (
    <div key={r.id} style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", minWidth: 0, marginBottom: 8 }}>
    <button type="button" className="row" style={{ flex: "1 1 auto", width: "auto", minWidth: 0, overflow: "hidden" }} onClick={() => ctx.openReservation(r.id, "reservations")}>
      <span className="row-main">
        <span className="row-t">
          {r.serviceDate} · {fmtPickupTime(r.pickupTime)} — {resTitle(ctx, r)}
        </span>
        <span className="row-s">
          {r.pickupAddress || "—"} → {r.dropoffAddress || "—"}
        </span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
        <span className="chip">{tx(r.status === "Completed" || r.status === "Cancelled" ? r.status : isReturnLeg(r) ? "RETURN TRIP OPEN" : isRoundTripReservation(r) ? "ROUND TRIP" : r.status)}</span>
        {isReturnLeg(r) && !r.returnTime && !r.pickupTime && <span className="flagchip">📌 {tx("RETURN TIME TO CHECK")}</span>}
        {r.status === "Completed" && !r.paid && <span className="stchip st-discarded">{tx("OWES")} {money(chargeTotal(r))}</span>}
        {(Number(r.fare) || 0) > 0 && <span className="row-s">{money(Number(r.fare) || 0)}</span>}
      </span>
    </button>
    {/* §209: botón pequeño dentro de la fila; .btn es width:100% y
        tapaba la tarjeta completa (foto Miguel 21:49). Ancho fijo. */}
    {r.status === "Completed" && (
      <button type="button" className="btn" style={{ flex: "0 0 76px", width: 76, minWidth: 76, maxWidth: 76, padding: "8px 4px", fontSize: 12, lineHeight: 1.15, fontWeight: 800 }} onClick={() => ctx.patchUi({ receiptSel: r.id })}>
        {tx("Receipt")}<br />{tx("Print")}
      </button>
    )}
    </div>
  )
  return (
    <>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          className="search"
          style={{ flex: 1 }}
          placeholder={tx("Search passenger or address…")}
          value={ctx.ui.resQuery}
          onChange={(e) => ctx.patchUi({ resQuery: e.target.value })}
        />
        <button type="button" className="btn primary" onClick={() => ctx.openReservationForm({})}>
          + {tx("NEW")}
        </button>
      </div>
      <PriceCheckTool />
      <ReservationScanner ctx={ctx} />
      <div className="card" style={{ padding: 10, marginTop: 8, marginBottom: 8 }}>
        <button
          type="button"
          className="btn"
          aria-expanded={todayCompletedOpen}
          onClick={() => setTodayCompletedOpen((open) => !open)}
          style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}
        >
          <span>TODAY'S COMPLETED JOBS</span>
          <span className="chip">{todayCompleted.length}</span>
        </button>
        {todayCompletedOpen && (
          <div style={{ marginTop: 8 }}>
            {todayCompleted.length === 0
              ? <div style={{ padding: "6px 2px", fontSize: 12.5, color: "var(--muted)" }}>No completed jobs for today.</div>
              : todayCompleted.map(row)}
          </div>
        )}
      </div>
      <div className="sec-t">{tx("UPCOMING")}</div>
      {upcoming.length === 0 && <div style={{ padding: "6px 2px", fontSize: 12.5, color: "var(--muted)" }}>{tx("No upcoming reservations.")}</div>}
      {upcoming.map(row)}
      <div className="sec-t">{tx("PAST & COMPLETED")}</div>
      {past.length === 0 && <div style={{ padding: "6px 2px", fontSize: 12.5, color: "var(--muted)" }}>{tx("Nothing here yet.")}</div>}
      {past.map(row)}
    </>
  )
}

type FlightData = {
  ok?: boolean
  found?: boolean
  status?: string
  progressPercent?: number | null
  departure?: { airport?: string; scheduled?: string; estimated?: string; actual?: string; terminal?: string; gate?: string }
  arrival?: { airport?: string; scheduled?: string; estimated?: string; actual?: string; terminal?: string; gate?: string }
  source?: string
}

export function ReservationDetail({ ctx, id }: { ctx: CrmCtx; id: string }) {
  // Trip Detail fiel a las fotos vive en ./trip-detail (Bruno,
  // 2026-12-01): esta envoltura conserva el punto de montaje que
  // crm-screen ya usa para ui.resSel.
  return <TripDetailScreen ctx={ctx} id={id} />
}

/* ── Formulario ──────────────────────────────────────────────────── */

const addrOk = (a: string): boolean => {
  const s = (a || "").trim()
  return s.length >= 8 && /\d/.test(s) && /,/.test(s)
}
export function ReservationFormSheet({ ctx }: { ctx: CrmCtx }) {
  const editing = ctx.ui.resForm && ctx.ui.resForm !== "new" ? ctx.reservations.find((r) => r.id === ctx.ui.resForm) : undefined
  const [draft, setDraft] = useState<CRMReservation>(() => {
    if (editing) {
      // §302: completar una reservación abierta desde el mensaje —
      // el pre-llenado solo rellena huecos, nunca pisa lo guardado.
      const fill: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(ctx.ui.resPrefill || {})) {
        if (v !== undefined && v !== "" && v !== null) fill[k] = v
      }
      return { ...editing, ...(fill as Partial<CRMReservation>) }
    }
    const base = { ...emptyReservation(), clientId: ctx.ui.resFormClientId || "", ...(ctx.ui.resPrefill || {}) }
    return base
  })
  const [addrFocus, setAddrFocus] = useState<"pickupAddress" | "stopAddress" | "dropoffAddress">("pickupAddress")
  const [priceEdit, setPriceEdit] = useState(false)
  const [gpsNote, setGpsNote] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  // Alarma anti-duplicado (C): la reservación existente con los
  // mismos datos clave — guardar se bloquea y se ofrece verla.
  const [dupFound, setDupFound] = useState<CRMReservation | null>(null)
  // A fare extracted from a dispatch screenshot is source data, not a market estimate. Preserve it until the user edits it.
  // §299 LENTE: a dispatch screenshot WITHOUT a visible fare also blocks
  // the suggested-price auto-fill — case Mark/Lyft 2026-12-26, where the
  // reader said "Earnings amount not visible" and an absurd suggested
  // price (route geocoded to another state) was written in as the fare
  // and saved as 2365. Missing fare stays 0 / NEEDS REVIEW.
  const dispatchPrefill = isDispatchNotes(ctx.ui.resPrefill?.notes)
  const fareTouched = useRef(dispatchPrefill || (ctx.ui.resPrefill?.fare !== undefined && ctx.ui.resPrefill?.fare !== null))
  const [surge, setSurge] = useState(false)
  // §208 ruta real TomTom para el precio (millas/minutos medidos).
  const [realRoute, setRealRoute] = useState<{ mi: number; mins: number; key: string } | null>(null)
  const set = (p: Partial<CRMReservation>) => setDraft((d) => ({ ...d, ...p }))
  const close = () => ctx.patchUi({ resForm: null, resPrefill: null, resFromMessage: "" })

  const client = ctx.clients.find((c) => c.id === draft.clientId)
  // FREQUENT PLACES del cliente VERDADERO del formulario (regla de
  // Miguel, 2026-11-30): las direcciones COMPLETAS — recogida y
  // destino — de SUS reservas, con la terminal cuando el viaje fue
  // recogida de aeropuerto. Nada de otro cliente (la contaminación
  // Shah/Margaret nació de cargar la ficha ajena) y nada cortado:
  // se pintan como filas completas, no como chips con elipsis.
  const historyPlaces: { addr: string; label: string }[] = (() => {
    if (!client) return []
    const out: { addr: string; label: string }[] = []
    const seen = new Map<string, number>()
    for (const r of ctx.reservations) {
      if (r.clientId !== client.id) continue
      const pk = (r.pickupAddress || "").trim()
      const dp = (r.dropoffAddress || "").trim()
      const entries: { addr: string; label: string }[] = []
      if (pk) {
        const label = r.pickupKind === "airport" && r.terminal && !/terminal/i.test(pk) ? `${pk} · Terminal ${r.terminal}` : pk
        entries.push({ addr: pk, label })
      }
      if (dp) entries.push({ addr: dp, label: dp })
      for (const e of entries) {
        const k = e.addr.toLowerCase()
        const at = seen.get(k)
        if (at === undefined) {
          seen.set(k, out.length)
          out.push(e)
        } else if (!/terminal/i.test(out[at].label) && /terminal/i.test(e.label)) {
          out[at] = e // la misma dirección, pero esta copia trae la terminal
        }
      }
    }
    return out.slice(0, 5)
  })()
  // ¿El viaje toca un aeropuerto? Manda la dirección (regla de
  // Miguel, 2026-11-30): si recogida o destino es aeropuerto, el
  // campo de vuelo se destaca; si no, queda visible sin destacar.
  const airportTrip =
    draft.pickupKind === "airport" ||
    ["jfk", "lga", "ewr", "isp"].includes(zoneOf(draft.pickupAddress)) ||
    ["jfk", "lga", "ewr", "isp"].includes(zoneOf(draft.dropoffAddress))
  const fareForm: FareForm = {
    pickupKind: draft.pickupKind,
    airport: draft.airport,
    pickupAddress: draft.pickupAddress,
    dropoffAddress: draft.dropoffAddress,
    stopAddress: draft.stopAddress,
    serviceDate: draft.serviceDate,
    pickupTime: draft.pickupTime,
    waitMinutes: draft.waitMinutes,
    routeMi: realRoute && realRoute.key === draft.pickupAddress + ">" + draft.dropoffAddress ? realRoute.mi : undefined,
    routeMins: realRoute && realRoute.key === draft.pickupAddress + ">" + draft.dropoffAddress ? realRoute.mins : undefined,
  }
  const calc = useMemo(
    () => (draft.pickupAddress.trim() && draft.dropoffAddress.trim() ? calcPrice(fareForm) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.pickupAddress, draft.dropoffAddress, draft.pickupKind, draft.airport, draft.stopAddress, draft.serviceDate, draft.pickupTime, draft.waitMinutes, realRoute],
  )
  useEffect(() => {
    const a = draft.pickupAddress.trim(), b = draft.dropoffAddress.trim()
    if (a.length < 6 || b.length < 6) return
    const key = a + ">" + b
    if (realRoute?.key === key) return
    const t = setTimeout(() => {
      fetch("/api/crm/tomtom/route", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waypoints: [{ address: a }, { address: b }] }),
      }).then((r) => r.json()).then((d) => {
        if (d && d.configured && d.distanceM > 0) {
          const mi = d.distanceM / 1609.344
          const mins = Math.max(1, Math.round((d.durationTrafficS || d.durationNoTrafficS) / 60))
          // §299: an impossible route (address geocoded to another
          // state) never feeds the price. Zone estimate stands.
          if (plausibleServiceRoute(mi, mins)) setRealRoute({ mi, mins, key })
        }
      }).catch(() => {})
    }, 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.pickupAddress, draft.dropoffAddress])
  const est = calc ? routeEst(calc.za, calc.zb) : null
  const special = calc ? specialFareMatch(client, calc.za, calc.zb) : null
  const prop = calc && !special ? specialFareProp(client, fareForm, calc) : null
  const market = calc ? (surge && calc.basis !== "taxi" ? calc.totalHigh : calc.total) : 0
  const zoneQuote = special ? special.price : prop ? prop.prop : market
  const competitive = competitiveFare([draft.marketUber, draft.marketLyft, draft.marketEmpower, draft.marketThroo])
  // §208: general competitivo manda si chequeó apps; especial del
  // cliente manda al cobrar y el general queda visible de referencia.
  const generalSuggested = competitive ? competitive.suggested : market
  const suggested = special ? special.price : prop ? prop.prop : generalSuggested

  // P2-06: el auto-relleno de la tarifa sugerida aplica SOLO a
  // reservas nuevas o con fare = 0. Al EDITAR una reserva con precio
  // fijado a mano, la sugerencia se muestra en el panel pero NUNCA se
  // escribe hasta que el usuario toca el panel de precio.
  const editingWithPrice = !!editing && (Number(editing.fare) || 0) > 0
  useEffect(() => {
    if (fareTouched.current || editingWithPrice) return
    // §299: suggested price above the ceiling is shown in the panel
    // for Miguel to decide, never written in by itself.
    if (suggested > 0 && suggested <= SUGGESTED_AUTOFILL_MAX) setDraft((d) => (d.fare === suggested ? d : { ...d, fare: suggested }))
  }, [suggested, editingWithPrice])

  const requiredMissing = [
    // §299: platform/dispatch jobs save with no client — platform
    // work never creates one.
    !draft.clientId && !isDispatchNotes(draft.notes) ? tx("Client") : "",
    !draft.serviceDate ? tx("Date") : "",
    !draft.pickupTime.trim() ? tx("Time") : "",
    !draft.pickupAddress.trim() ? tx("Pickup address") : "",
    !draft.dropoffAddress.trim() ? tx("Drop-off address") : "",
  ].filter(Boolean)
  const requiredOk = requiredMissing.length === 0

  async function gpsFor(field: "pickupAddress" | "dropoffAddress") {
    try {
      const p = await captureLocation()
      try { localStorage.setItem(field === "pickupAddress" ? CURRENT_PICKUP_KEY : CURRENT_DROPOFF_KEY, JSON.stringify(p)) } catch {}
      // Keep the verified GPS point with the exact address it resolved.
      // Manual edits below clear the coordinate pair to prevent stale pin reuse.
      if (p.address) set({
        [field]: p.address,
        ...(field === "pickupAddress" ? { pickupLatitude: p.lat, pickupLongitude: p.lng } : { dropoffLatitude: p.lat, dropoffLongitude: p.lng }),
      } as Partial<CRMReservation>)
      setGpsNote((n) => ({ ...n, [field]: `📍 ${p.address || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`} (±${Math.round(p.accuracy)} m)` }))
      ctx.toast(tx("Location linked."))
    } catch {
      ctx.toast(tx("GPS is not available right now."))
    }
  }

  function fillPlace(addr: string) {
    set({ [addrFocus]: addr } as Partial<CRMReservation>)
  }

  function save() {
    if (!requiredOk) {
      setError(tx("Complete the required fields (green dot) before saving."))
      return
    }
    // Alarma anti-duplicado (C, diseño de Miguel 2026-11-28
    // ~20:16 EST): una reservación NUEVA con los mismos datos
    // clave (cliente, fecha, hora, vuelo si lo hay, recogida y
    // destino) que una existente NO se guarda — sería el mismo
    // viaje dos veces. El mensaje de origen queda enlazado a la
    // existente y el formulario ofrece verla.
    if (!editing) {
      const dup = findDuplicateReservation(ctx.reservations, draft, draft.id)
      if (dup) {
        setDupFound(dup)
        setError(tx("Reservation was created — this same trip is already booked. Nothing was saved twice."))
        for (const mid of String(ctx.ui.resFromMessage || "").split(",").filter(Boolean)) {
          const m = ctx.messages.find((x) => x.id === mid)
          if (m && m.reservationId !== dup.id) {
            ctx.saveMessage({ ...m, reservationId: dup.id, updatedAt: new Date().toISOString() })
          }
        }
        return
      }
    }
    setDupFound(null)
    let out: CRMReservation = { ...draft, updatedAt: new Date().toISOString() }
    // P26 (decisión de Miguel, 2026-11-28): el precio vive SOLO en el
    // campo fare. Si el cliente tiene tarifa preferencial para esta
    // ruta, al guardar queda copiada en fare — también cuando el
    // auto-relleno visual no corrió (p. ej. el campo quedó en 0) — y
    // la reserva nace marcada TODO INCLUIDO (fareAllIn): el total a
    // cobrar es la tarifa plana, sin sumar peajes encima. Si Miguel
    // tecleó OTRO precio a mano, manda su número y el camino estándar.
    // Al editar sin tocar precio ni ruta, el marcador se conserva.
    const sfPrice = special ? special.price : prop ? prop.prop : 0
    const fareChanged = !editing || (Number(editing.fare) || 0) !== (Number(out.fare) || 0)
    const routeChanged =
      !editing ||
      editing.clientId !== out.clientId ||
      editing.pickupKind !== out.pickupKind ||
      editing.airport !== out.airport ||
      editing.pickupAddress !== out.pickupAddress ||
      editing.dropoffAddress !== out.dropoffAddress
    if (sfPrice > 0 && (fareChanged || routeChanged)) {
      if ((Number(out.fare) || 0) === 0 && !fareTouched.current) {
        out = { ...out, fare: sfPrice, fareAllIn: true }
      } else {
        out = { ...out, fareAllIn: (Number(out.fare) || 0) === sfPrice }
      }
    } else if (sfPrice === 0 && (fareChanged || routeChanged)) {
      out = { ...out, fareAllIn: false }
    }
    const sourceIds = String(ctx.ui.resFromMessage || "").split(",").filter(Boolean)
    const sourceMessage = sourceIds.length
      ? ctx.messages.find((x) => x.id === sourceIds[0])
      : undefined
    if (sourceMessage?.sourceType === "reservation_scan" && sourceMessage.reservationId && sourceMessage.reservationId !== out.id) {
      setError(tx("This scanner source is already linked to another reservation."))
      return
    }
    ctx.saveReservation(out)
    // Regla de Miguel (2026-11-30): el número de cuenta NACE con la
    // primera reserva del cliente. El formulario abrió sin número
    // (la ficha se creó sin él); al guardar su primera reserva el
    // sistema asigna el siguiente ACT-0-### y de ahí en adelante
    // todo el record de ese cliente vive bajo ese número — al
    // volver, el formulario ya lo muestra. assignAccountNumber no
    // hace nada si el cliente ya tiene número.
    if (!editing && out.clientId) {
      const cNow = ctx.clients.find((c) => c.id === out.clientId)
      if (cNow && !cNow.accountNumber) ctx.assignAccountNumber(out.clientId)
    }
    // §302: TODOS los mensajes del caso quedan enlazados a la
    // reservación guardada, no solo el que se abrió.
    for (const mid of sourceIds) {
      const m = ctx.messages.find((x) => x.id === mid)
      if (m && m.id !== sourceMessage?.id) {
        ctx.saveMessage({ ...m, clientId: out.clientId || m.clientId, reservationId: out.id, updatedAt: new Date().toISOString() })
      }
    }
    if (sourceMessage) {
      const priorReviewed = sourceMessage.extractionReviewed || sourceMessage.extractionOriginal || {}
      const reviewed = sourceMessage.sourceType === "reservation_scan" ? {
        ...priorReviewed,
        passengerName: out.passengerName,
        passengerPhone: out.passengerPhone,
        serviceDate: out.serviceDate,
        pickupTime: out.pickupTime,
        passengers: out.passengers,
        pickupAddress: out.pickupAddress,
        stopAddress: out.stopAddress,
        dropoffAddress: out.dropoffAddress,
        fare: out.fare,
        tolls: out.tolls,
        notes: out.notes,
      } : priorReviewed
      ctx.saveMessage({
        ...sourceMessage,
        clientId: out.clientId,
        reservationId: out.id,
        ...(sourceMessage.sourceType === "reservation_scan" ? { extractionReviewed: reviewed, sourceReviewState: "linked" as const } : {}),
        updatedAt: new Date().toISOString(),
      })
    }
    close()
    ctx.toast(ctx.signedIn ? tx("Saved on this device. Check the cloud status banner for sync confirmation.") : tx("Saved on this device only. Sign in to sync it to your account."))
  }

  const addrField = (
    field: "pickupAddress" | "stopAddress" | "dropoffAddress",
    label: string,
    required: boolean,
    withGps: boolean,
  ) => {
    const val = draft[field]
    const ok = addrOk(val)
    const linked = !!gpsNote[field]
    return (
      <div className="fld">
        <label>{label}</label>
        <div className={"addrwrap" + (linked ? " hasgps" : "")}>
          <input
            className={(val.trim() ? (ok ? "addr-ok" : "addr-warn") : required ? "req-empty" : "") || undefined}
            value={val}
            onFocus={() => setAddrFocus(field)}
            onChange={(e) => set({
              [field]: e.target.value,
              ...(field === "pickupAddress" ? { pickupLatitude: undefined, pickupLongitude: undefined } : field === "dropoffAddress" ? { dropoffLatitude: undefined, dropoffLongitude: undefined } : {}),
            } as Partial<CRMReservation>)}
            placeholder={tx("Street + number + city")}
          />
          {withGps && (
            <button type="button" className={"gpsbtn" + (linked ? " on" : "")} onClick={() => void gpsFor(field as "pickupAddress" | "dropoffAddress")}>
              <span className="gpsdot" /> GPS
            </button>
          )}
        </div>
        {val.trim() && !ok && <div className="addr-msg">{tx("Check the address: street + number + city together — if it does not combine, ask the client.")}</div>}
        {gpsNote[field] && <div className="addr-msg ok">{gpsNote[field]}</div>}
      </div>
    )
  }

  return (
    <div className="sheetwrap">
      <div className="sheet">
        <div className="sheet-h">
          <b>{editing ? tx("Edit reservation") : tx("New reservation")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={close}>✕</button>
        </div>

        <div className="fld">
          <label>{tx("Client")}</label>
          <select
            className={draft.clientId || isDispatchNotes(draft.notes) ? "req-filled" : "req-empty"}
            value={draft.clientId}
            onChange={(e) => {
              const c = ctx.clients.find((x) => x.id === e.target.value)
              set({
                clientId: e.target.value,
                passengerName: draft.passengerName || c?.name || "",
                passengerPhone: draft.passengerPhone || c?.phone || "",
              })
            }}
          >
            <option value="">{tx("Choose a client…")}</option>
            {ctx.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.accountNumber ? ` · ${c.accountNumber}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Passenger")}</label>
            <input value={draft.passengerName} onChange={(e) => set({ passengerName: e.target.value })} />
          </div>
          <div className="fld">
            <label>{tx("Passenger phone")}</label>
            <input inputMode="tel" value={draft.passengerPhone} onChange={(e) => set({ passengerPhone: e.target.value })} />
          </div>
        </div>
        {/* P3-12: rejilla de 2 columnas — la de 3 dejaba la fecha en
            ~110 px y se cortaba el año ("mm/dd/y…"). */}
        <div className="grid2">
          <div className="fld">
            <label>{tx("Date")}</label>
            <input type="date" className={draft.serviceDate ? "req-filled" : "req-empty"} value={draft.serviceDate} onChange={(e) => set({ serviceDate: e.target.value })} />
          </div>
          <div className="fld">
            <label>{tx("Time")}</label>
            <input className={draft.pickupTime ? "req-filled" : "req-empty"} value={draft.pickupTime} onChange={(e) => set({ pickupTime: e.target.value })} placeholder="10:00 AM" />
          </div>
          <div className="fld">
            <label>{tx("Passengers")}</label>
            <input inputMode="numeric" type="number" min={1} value={draft.passengers} onChange={(e) => set({ passengers: Math.max(1, Number(e.target.value) || 1) })} />
          </div>
        </div>

        {addrField("pickupAddress", tx("Pickup address"), true, true)}
        {addrField("stopAddress", tx("Stop on the way (optional)"), false, false)}
        {addrField("dropoffAddress", tx("Drop-off address"), true, true)}

        <div className="lab">{tx("FREQUENT PLACES — tap to fill the selected address")}</div>
        <div className="placechips">
          {["Penn Station, New York, NY", "JFK Airport, Queens, NY", "LaGuardia Airport, Queens, NY"].map((p) => (
            <button key={p} type="button"  onClick={() => fillPlace(p)}>
              <i />
              {p.split(",")[0]}
            </button>
          ))}
        </div>
        {historyPlaces.length > 0 && (
          <div className="placerows">
            {historyPlaces.map((hp) => (
              <button key={hp.label} type="button" className="placerow" onClick={() => fillPlace(hp.addr)}>
                {hp.label}
              </button>
            ))}
          </div>
        )}

        <div className="fld">
          <label>{tx("Pickup type")}</label>
          <select value={draft.pickupKind} onChange={(e) => set({ pickupKind: e.target.value as CRMReservation["pickupKind"] })}>
            <option value="standard">{tx("Standard")}</option>
            <option value="airport">{tx("Airport pickup")}</option>
          </select>
        </div>
        {(draft.pickupKind === "airport" || airportTrip) && (
          <div className="airportbox">
            <div className="fld">
              <label>{tx("Airport")}</label>
              <select value={draft.airport} onChange={(e) => set({ airport: e.target.value })}>
                <option value="">{tx("Choose…")}</option>
                {CRM_AIRPORTS.map((a) => (
                  <option key={a.code} value={a.code}>{a.label}</option>
                ))}
              </select>
            </div>
            <div className="grid2">
              <div className="fld">
                <label>{tx("Airline")}</label>
                <input value={draft.airline} onChange={(e) => set({ airline: e.target.value })} />
              </div>
              <div className="fld">
                <label>{tx("Flight number")}</label>
                <input className={draft.flightNumber.trim() ? "req-filled" : "req-empty"} value={draft.flightNumber} onChange={(e) => set({ flightNumber: e.target.value })} placeholder="AA 1668" />
              </div>
            </div>
            <div className="grid2">
              <div className="fld">
                <label>{tx("Flight date")}</label>
                <input type="date" value={draft.flightDate} onChange={(e) => set({ flightDate: e.target.value })} />
              </div>
              <div className="fld">
                <label>{tx("Scheduled arrival")}</label>
                <input value={draft.scheduledArrival} onChange={(e) => set({ scheduledArrival: e.target.value })} placeholder="9:34 PM" />
              </div>
            </div>
            {/* P2-05: Terminal y Gate son DOS campos — antes el input
                combinado escribía solo terminal y gate quedaba vacío. */}
            <div className="grid2">
              <div className="fld">
                <label>{tx("Terminal")}</label>
                <input value={draft.terminal} onChange={(e) => set({ terminal: e.target.value })} placeholder="8" />
              </div>
              <div className="fld">
                <label>{tx("Gate")}</label>
                <input value={draft.gate} onChange={(e) => set({ gate: e.target.value })} placeholder="B12" />
              </div>
            </div>
          </div>
        )}

        {/* Campo de vuelo fuera de la caja de aeropuerto (regla de
            Miguel, 2026-11-30): el campo SE QUEDA siempre visible —
            no es obligatorio — y se destaca SOLO cuando la dirección
            manda (recogida o destino es aeropuerto). Si el mensaje
            traía el vuelo, la extracción ya lo dejó en el campo. */}
        {draft.pickupKind !== "airport" && (
          <div className="fld">
            <label>{tx("Flight number")}</label>
            <input
              className={airportTrip ? (draft.flightNumber.trim() ? "req-filled" : "req-empty") : undefined}
              value={draft.flightNumber}
              onChange={(e) => set({ flightNumber: e.target.value })}
              placeholder="AA 1668"
            />
            {airportTrip && (
              <div className="addr-msg">{tx("Airport trip — the flight number lets the tracking bring the terminal and the arrival time.")}</div>
            )}
          </div>
        )}

        {(draft.pickupAddress.trim() || draft.dropoffAddress.trim()) && (
          <>
          <div className="pricepanel">
            {special && calc ? (
              <>
                <div className="pp-head">🎖️ {tx("PREFERENTIAL RATE — THIS CLIENT")}</div>
                <button type="button" className="pp-price" onClick={() => setPriceEdit(true)}>
                  {money(draft.fare)} ✎
                </button>
                <div className="pp-note">
                  {tx("Their rate covers this route:")} {special.seg}
                </div>
                <div className="pp-note">{tx("General suggested for anybody:")} {money(generalSuggested)}{competitive ? " · " + tx("average of checked apps") + " " + money(competitive.avg) : " · " + tx("formula estimate, no live app price checked")}. {tx("Special rate charges.")}</div>
              </>
            ) : calc && est ? (
              <>
                <div className="pp-head">{calc.basis === "taxi" ? tx("CITY PRICE · TAXI RULES") : tx("SUGGESTED PRICE") + " · " + tx(calc.band.name)}</div>
                <button type="button" className="pp-price" onClick={() => setPriceEdit(true)}>
                  {money(draft.fare)} ✎
                </button>
                <div className="pp-note">
                  {calc.basis === "taxi"
                    ? tx("TLC taxi schedule for the five boroughs and the airports. $3 to start, then $3.50 a mile or $0.70 a minute, not both. JFK to Manhattan is the $70 flat. This is not an app price.")
                    : tx("Time and miles for Long Island and trips outside the city. The hour can raise it. It cannot cut the floor.")}
                </div>
                {calc.basis !== "taxi" && (
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button" className={surge ? "btn" : "btn primary"} style={{ flex: 1 }} onClick={() => setSurge(false)}>
                    {tx("Normal market")}
                  </button>
                  <button type="button" className={surge ? "btn primary" : "btn"} style={{ flex: 1 }} onClick={() => setSurge(true)}>
                    {tx("Surge now")}
                  </button>
                </div>
                )}
                {fareTouched.current && (
                  <div className="pp-note">{tx("The price was typed by hand. Changing the market does not replace it.")}</div>
                )}
                {prop && (
                  <div className="pp-note">
                    🎖️ {tx("Proportional from their")} {prop.anchorLabel} {tx("rate")} ({money(prop.anchorPrice)}): {money(prop.prop)}
                  </div>
                )}
                {calc.basis !== "taxi" && (
                <>
                <div className="pp-note">
                  {tx("Formula:")} {est[0]} mi × $1.283 + {est[1]} mi × $1.757 + {est[2]} min × $0.681 + {est[3]} min × $0.725
                </div>
                <div className="pp-row">
                  <span>{tx("Base (with band)")} ×{calc.band.mult}</span>
                  <b>{money(calc.adj)}</b>
                </div>
                </>
                )}
                <div className="pp-row">
                  <span>{tx("Tolls (E-ZPass)")}</span>
                  <b>{money(calc.tolls)}</b>
                </div>
                {(calc.airportFee > 0 || calc.congestion > 0 || calc.stopFee > 0 || calc.waitFee > 0) && (
                  <div className="pp-row">
                    <span>
                      {calc.airportFee > 0 ? tx("Airport fee") + " " + money(calc.airportFee) : ""}
                      {calc.congestion > 0 ? " · " + tx("Congestion") + " " + money(calc.congestion) : ""}
                      {calc.stopFee > 0 ? " · " + tx("Stop") + " " + money(calc.stopFee) : ""}
                      {calc.waitFee > 0 ? " · " + tx("Waiting") + " " + money(calc.waitFee) : ""}
                    </span>
                    <b>{money(calc.airportFee + calc.congestion + calc.stopFee + calc.waitFee)}</b>
                  </div>
                )}
                {calc.basis !== "taxi" && calc.totalHigh > calc.total && (
                  <div className="pp-row">
                    <span>{tx("Range for this time band")}</span>
                    <b>{money(calc.total)} – {money(calc.totalHigh)}</b>
                  </div>
                )}
                {calc.bandFromNow && (
                  <div className="pp-note">{tx("Estimated at the current time — it adjusts when you set the service date & time.")}</div>
                )}
                {calc.basis !== "taxi" && calc.band.scarce && (
                  <div className="pp-note">{tx("Few cars on the road at this hour — the real price can run higher than the estimate.")}</div>
                )}
                <div className="pp-note">
                  {tx("Zones:")} {calc.za} → {calc.zb}. {calc.basis === "taxi" ? tx("City taxi rules. The apps below are a reference only.") : tx("Time-and-miles floor") + " " + money(calc.floor) + ". " + tx("The hour can raise this. It cannot cut it.")}
                </div>
              </>
            ) : (
              <div className="pp-note">{tx("Write the pickup and drop-off to compute the price (zone table of the 2026-11-28 study).")}</div>
            )}
          </div>
          <div className="pricepanel" style={{ marginTop: 8 }}>
            <div className="pp-head">{tx("CHECK THE APPS — TAP, SEE, TYPE")}</div>
            <div className="pp-note">{tx("Only you see this. Never the client. Tap an app, see its price, type it: the general suggested becomes the average of what you checked, slightly better than any of them, never too low. No app gives Copiloto a live price by itself.")}</div>
            <div className="grid2">
              {([
                ["Uber", "marketUber"],
                ["Lyft", "marketLyft"],
                ["Empower", "marketEmpower"],
                ["throo", "marketThroo"],
              ] as const).map(([label, key]) => (
                <div className="fld" key={key}>
                  <label>{label}</label>
                  <a className="btn" style={{ display: "block", textAlign: "center", marginBottom: 6 }} href={marketAppLinks(draft.pickupAddress, draft.dropoffAddress, { pickupLat: draft.pickupLatitude, pickupLng: draft.pickupLongitude, dropoffLat: draft.dropoffLatitude, dropoffLng: draft.dropoffLongitude })[label]} target="_blank" rel="noreferrer">
                    {tx("Open")} {label}
                  </a>
                  <MoneyField
                    value={Number(draft[key]) || 0}
                    onChange={(n) => set({
                      [key]: Math.max(0, n),
                      marketCheckedAt: n > 0 ? new Date().toISOString() : draft.marketCheckedAt,
                    })}
                  />
                </div>
              ))}
            </div>
            <div className="pp-note">{tx("Uber/Lyft open with the trip filled in. Empower/throo do not allow prefill: the button opens their app, paste the addresses there.")} <a href="https://fareestimate.com/" target="_blank" rel="noreferrer">{tx("Open FareEstimate (Uber/Lyft/taxi range, no login)")}</a></div>
            {competitive ? (
              <div className="pp-note">
                {tx("Checked average:")} {money(competitive.avg)} · {tx("cheapest")} {money(competitive.low)} · {tx("general suggested")} {money(competitive.suggested)} ({tx("better than any of them, floor")} {money(competitive.floor)}).
                {special ? " " + tx("This client pays their special rate; the general stays for reference.") : ""}
                {draft.marketCheckedAt ? " " + tx("Checked") + " " + draft.marketCheckedAt.slice(11, 16) + "." : ""}
              </div>
            ) : (
              <div className="pp-note">{tx("No live app price checked yet — the general suggested is the formula estimate with the real route when TomTom answers, not an app price.")}</div>
            )}
            {realRoute && realRoute.key === draft.pickupAddress + ">" + draft.dropoffAddress && (
              <div className="pp-note">{tx("Real route (TomTom):")} {realRoute.mi.toFixed(1)} mi · {realRoute.mins} min. {tx("Tolls and fees are shown apart above, never doubled.")}</div>
            )}
          </div>
          </>
        )}

        <div className="grid3">
          <div className="fld">
            <label>{tx("Price ($)")}</label>
            <div style={{ display: "flex", gap: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <MoneyField
                  value={Number(draft.fare) || 0}
                  onChange={(n) => {
                    fareTouched.current = true
                    set({ fare: n })
                  }}
                />
              </div>
              <button
                type="button"
                className="btn"
                aria-label={tx("Calculator")}
                title={tx("Calculator")}
                style={{ minWidth: 52, fontSize: 20 }}
                onClick={() => setPriceEdit(true)}
              >
                🧮
              </button>
            </div>
          </div>
          <div className="fld">
            <label>{tx("Wait (min)")}</label>
            <input inputMode="numeric" value={draft.waitMinutes} onChange={(e) => set({ waitMinutes: e.target.value })} />
          </div>
          <div className="fld">
            <label>{tx("Status")}</label>
            <select value={draft.status} onChange={(e) => set({ status: e.target.value as ReservationStatus })}>
              {RES_STATUSES.map((s) => (
                <option key={s} value={s}>{tx(s)}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Tip ($)")}</label>
            <MoneyField value={Number(draft.tipAmount) || 0} onChange={(n) => set({ tipAmount: Math.max(0, n) })} />
          </div>
          <div className="fld">
            <label>{tx("Luggage count")}</label>
            <input type="number" inputMode="numeric" min={0} step={1} value={draft.luggageCount ?? ""} onChange={(e) => set({ luggageCount: e.target.value === "" ? undefined : Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
          </div>
        </div>
        {/* §289: cada línea con su switch INCLUDE IN RECEIPT TOTAL.
            OFF = ya incluido en el precio: no suma ni sale en el
            recibo; queda registrado para Miguel. */}
        <div className="grid2">
          <div className="fld">
            <label>{tx("Tolls ($)")}</label>
            <MoneyField value={Number(draft.tolls) || 0} onChange={(n) => set({ tolls: Math.max(0, n) })} />
          </div>
          <div className="fld">
            <label>{tx("Tolls — INCLUDE IN RECEIPT TOTAL")}</label>
            <button type="button" className={tollsIncludedInTotal(draft) ? "btn primary" : "btn"} style={{ width: "100%", minHeight: 44, fontWeight: 900 }}
              onClick={() => set({ tollsIncludeInReceiptTotal: !tollsIncludedInTotal(draft) })}>
              {tollsIncludedInTotal(draft) ? "ON — " + tx("shows on receipt, adds to total") : "OFF — " + tx("already in the price")}
            </button>
          </div>
        </div>
        <div className="fld">
          <label>{tx("Waiting — INCLUDE IN RECEIPT TOTAL")}</label>
          <button type="button" className={waitIncludedInTotal(draft) ? "btn primary" : "btn"} style={{ width: "100%", minHeight: 44, fontWeight: 900 }}
            onClick={() => set({ waitIncludeInReceiptTotal: !waitIncludedInTotal(draft) })}>
            {waitIncludedInTotal(draft) ? "ON — " + tx("shows on receipt, adds to total") : "OFF — " + tx("already in the price")}
          </button>
        </div>
        <div className="fld">
          <label>{tx("Fees / extras")}</label>
          {(draft.fees || []).map((f, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8, marginBottom: 6 }}>
              <input value={f.label} placeholder={tx("Fee name (Airport, Congestion…)")} aria-label={tx("Fee name")}
                onChange={(e) => set({ fees: (draft.fees || []).map((x, j) => j === i ? { ...x, label: e.target.value } : x) })} />
              <MoneyField value={Number(f.amount) || 0}
                onChange={(n) => set({ fees: (draft.fees || []).map((x, j) => j === i ? { ...x, amount: Math.max(0, n) } : x) })} />
              <button type="button" className={f.includeInReceiptTotal !== false ? "btn primary" : "btn"} style={{ gridColumn: "1 / -1", minHeight: 40, fontWeight: 900 }}
                onClick={() => set({ fees: (draft.fees || []).map((x, j) => j === i ? { ...x, includeInReceiptTotal: x.includeInReceiptTotal === false } : x) })}>
                {tx("INCLUDE IN RECEIPT TOTAL")}: {f.includeInReceiptTotal !== false ? "ON" : "OFF — " + tx("already in the price")}
              </button>
            </div>
          ))}
          <button type="button" className="btn" style={{ width: "100%", minHeight: 44 }}
            onClick={() => set({ fees: [...(draft.fees || []), { label: "", amount: 0, includeInReceiptTotal: true }] })}>
            + {tx("ADD FEE")}
          </button>
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Payment method")}</label>
            <select value={draft.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value })}>
              <option value="">—</option>
              {PAYMENT_METHODS.map((p) => (
                <option key={p} value={p}>{payLabel(p)}</option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label>{tx("Paid")}</label>
            <select
              value={draft.paid ? "1" : "0"}
              onChange={(e) => set({ paid: e.target.value === "1", paidAt: e.target.value === "1" && !draft.paidAt ? todayKey() : draft.paidAt })}
            >
              <option value="0">{tx("No")}</option>
              <option value="1">{tx("Yes")}</option>
            </select>
          </div>
        </div>
        <div className="fld">
          <label>{tx("Round trip")}</label>
          <select value={draft.roundTrip ? "1" : "0"} onChange={(e) => set({ roundTrip: e.target.value === "1" })}>
            <option value="0">{tx("No — one way")}</option>
            <option value="1">{tx("Yes — return stays open after outbound")}</option>
          </select>
        </div>
        {draft.roundTrip && (
          <div className="fld">
            <label>{tx("Return time (leave empty if not fixed)")}</label>
            <input type="time" value={draft.returnTime || ""} onChange={(e) => set({ returnTime: e.target.value })} />
          </div>
        )}
        <div className="fld">
          <label>{tx("Notes")}</label>
          <textarea rows={3} value={visibleReservationNotes(draft.notes)} onChange={(e) => set({ notes: notesWithInternalMarkers(e.target.value, draft.notes) })} />
        </div>
        <div className="fld">
          <label>{tx("PHOTOS")}</label>
          <CrmPhotosBlock photos={draft.photos} kind="reservations" recordId={draft.id} userId={ctx.ownerId} onChange={(photos) => set({ photos })} />
        </div>
        {!requiredOk && <div className="addr-msg" role="status" style={{ marginBottom: 8 }}>{tx("SAVE is waiting for:")} {requiredMissing.join(" · ")}</div>}
        {error && <div style={{ color: "var(--red)", fontSize: 12.5, fontWeight: 600 }}>{error}</div>}
        {dupFound && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              const id = dupFound.id
              close()
              ctx.openReservation(id, "reservations")
            }}
          >
            {tx("Reservation created — view it")}
          </button>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={close}>{tx("Cancel")}</button>
          <button type="button" className="btn primary" disabled={!requiredOk} onClick={save}>
            {tx("SAVE")}
          </button>
        </div>
      </div>
      {priceEdit && (
        <PriceEditPopup
          value={Number(draft.fare) || suggested}
          onClose={() => setPriceEdit(false)}
          onApply={(n) => {
            fareTouched.current = true
            set({ fare: n })
          }}
        />
      )}
    </div>
  )
}
