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
import { calcPrice, routeEst, specialFareMatch, specialFareProp, zoneOf, type FareForm } from "@/lib/crm/fare"
import { findDuplicateReservation } from "@/lib/crm/message-info"
import type { CrmCtx } from "./ctx"
import { fmtDateTime, googleRouteLink, money, todayKey } from "./helpers"
import { STAGE_FLOW, stageBtnLabel, stepsBar } from "./hoy"
import { tx } from "./i18n"
import { NavLogos } from "./logos"
import { CrmPhotosBlock } from "./photos-block"
import { MoneyField, PriceEditPopup, chargeTotal, waitFeeOf } from "./sheets"
import { CRM_AIRPORTS, PAYMENT_METHODS, RES_STATUSES, emptyReservation, payLabel, type CRMReservation, type ReservationStatus } from "./types"

const resTitle = (ctx: CrmCtx, r: CRMReservation) => r.passengerName || ctx.clients.find((c) => c.id === r.clientId)?.name || "—"

export function ReservasTab({ ctx }: { ctx: CrmCtx }) {
  const q = ctx.ui.resQuery.trim().toLowerCase()
  const today = todayKey()
  const match = (r: CRMReservation) =>
    !q ||
    resTitle(ctx, r).toLowerCase().includes(q) ||
    (r.pickupAddress || "").toLowerCase().includes(q) ||
    (r.dropoffAddress || "").toLowerCase().includes(q)
  const upcoming = ctx.reservations
    .filter((r) => r.status !== "Completed" && r.status !== "Cancelled" && (r.serviceDate || "") >= today && match(r))
    .sort((a, b) => (a.serviceDate + a.pickupTime).localeCompare(b.serviceDate + b.pickupTime))
  const past = ctx.reservations
    .filter((r) => !(r.status !== "Completed" && r.status !== "Cancelled" && (r.serviceDate || "") >= today) && match(r))
    .sort((a, b) => (b.serviceDate + b.pickupTime).localeCompare(a.serviceDate + a.pickupTime))
  const row = (r: CRMReservation) => (
    <button key={r.id} type="button" className="row" onClick={() => ctx.openReservation(r.id, "reservations")}>
      <span className="row-main">
        <span className="row-t">
          {r.serviceDate} · {r.pickupTime} — {resTitle(ctx, r)}
        </span>
        <span className="row-s">
          {r.pickupAddress || "—"} → {r.dropoffAddress || "—"}
        </span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
        <span className="chip">{tx(r.status)}</span>
        {r.status === "Completed" && !r.paid && <span className="stchip st-discarded">{tx("OWES")} {money(chargeTotal(r))}</span>}
        {(Number(r.fare) || 0) > 0 && <span className="row-s">{money(Number(r.fare) || 0)}</span>}
      </span>
    </button>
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
  const r = ctx.reservations.find((x) => x.id === id)
  const [flightBusy, setFlightBusy] = useState(false)
  const [flight, setFlight] = useState<FlightData | null>(null)
  const [flightError, setFlightError] = useState("")
  const [photosOpen, setPhotosOpen] = useState(false)
  if (!r) {
    return (
      <>
        <button type="button" className="btn" onClick={() => ctx.patchUi({ resSel: null })}>
          ‹ {tx("Back")}
        </button>
        <div style={{ padding: "6px 2px", fontSize: 12.5, color: "var(--muted)" }}>{tx("This reservation no longer exists.")}</div>
      </>
    )
  }
  const gps = ctx.gps.lat != null && ctx.gps.lng != null ? { lat: ctx.gps.lat, lng: ctx.gps.lng } : null
  const total = chargeTotal(r)
  const closed = r.status === "Completed" || r.status === "Cancelled"

  async function trackFlight() {
    if (!r!.flightNumber.trim()) return
    setFlightBusy(true)
    setFlightError("")
    try {
      // P2-01: se envía la aerolínea REAL (antes iba vacía), la fecha
      // del vuelo y los datos programados de la reserva; la ruta
      // responde el contrato {found, status, departure, arrival,
      // progressPercent}.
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
            (r!.terminal ? ` · ${tx("Terminal")} ${r!.terminal}` : "") +
            ".",
        )
      }
    } catch {
      setFlightError(tx("Live tracking is not available right now."))
    } finally {
      setFlightBusy(false)
    }
  }

  function advanceStage() {
    if (r!.stage === "onboard") {
      // Estado UNO (lote TODAY, 2026-11-30): FINISH TRIP desde el
      // detalle también completa la reserva en el mismo acto — el
      // estado es el mismo en el viaje y en la reserva, se entre
      // por donde se entre. El cobro se registra aparte (paid).
      ctx.updateReservation(r!.id, { status: "Completed", updatedAt: new Date().toISOString() })
      ctx.patchUi({ paySel: r!.id })
      return
    }
    const next = STAGE_FLOW[Math.min(STAGE_FLOW.indexOf(r!.stage || "") + 1, STAGE_FLOW.length - 1)]
    const patch: Partial<CRMReservation> = { stage: next, updatedAt: new Date().toISOString() }
    if (next === "enroute") patch.tollHits = []
    ctx.updateReservation(r!.id, patch)
    if (next === "enroute") ctx.toast(tx("On the way — toll detection armed (E-ZPass rates)."))
  }

  // P3-07: ficha COMPACTA — la ficha completa (aeropuerto + foto +
  // peajes) cabe en UNA pantalla de 390×844: paddings de tarjeta de
  // 12 px, ruta compacta, vuelo en UNA línea de metadatos con UN botón
  // de seguimiento, PHOTOS como fila colapsable de ~44 px y barra de
  // acción al pie. P4-07: la barra de fecha lleva fecha · hora ·
  // pasajeros — el nombre va UNA sola vez, como título.
  const addrRow = (label: string, addr: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 0" }}>
      <span style={{ flex: "0 0 64px", fontSize: 11, fontWeight: 700, color: "var(--muted)", letterSpacing: ".4px" }}>
        {tx(label).toUpperCase()}
      </span>
      <b style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{addr || "—"}</b>
      <NavLogos address={addr || ""} gps={gps} />
    </div>
  )

  return (
    <>
      {/* Ítem 4 (2026-11-30): salida SIEMPRE visible — además del
          botón de volver, la X de cierre estándar de las hojas,
          con la misma acción. Ninguna vista queda sin salida. */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <button type="button" className="btn" style={{ width: "auto", padding: "5px 12px", fontSize: 13 }} onClick={() => ctx.patchUi({ resSel: null })}>
          ‹ {tx("Back")}
        </button>
        <button type="button" className="x" aria-label={tx("Close")} onClick={() => ctx.patchUi({ resSel: null })}>✕</button>
      </div>
      <div className="card" style={{ marginTop: 8, padding: 10, marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ font: "700 18px var(--cond)", flex: 1, minWidth: 0 }}>{resTitle(ctx, r)}</div>
          <span className="chip">{tx(r.status)}</span>
          {r.paid ? <span className="stchip st-sent">{tx("PAID")} · {payLabel(r.paymentMethod)}</span> : r.status === "Completed" ? <span className="stchip st-discarded">{tx("OWES")} {money(total)}</span> : null}
          {r.receiptChoice && <span className="chip">{tx("Receipt:")} {tx(r.receiptChoice)}</span>}
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", fontWeight: 600, marginTop: 2 }}>
          {r.serviceDate} · {r.pickupTime} · {r.passengers} {tx(r.passengers === 1 ? "passenger" : "passengers")}
        </div>
        {!closed && (
          <>
            {stepsBar(r)}
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <button type="button" className="btn" style={{ padding: "7px 10px", fontSize: 13 }} onClick={advanceStage}>
                {tx(stageBtnLabel(r.stage || ""))}
              </button>
              <button type="button" className="btn" style={{ padding: "7px 10px", fontSize: 13 }} onClick={() => ctx.patchUi({ car: true, carTripId: r.id })}>
                🚗 {tx("CAR MODE")}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="card" style={{ padding: 10, marginBottom: 8 }}>
        {/* P4-04: Pickup / Stop / Drop-off con LA MISMA maqueta (addrRow). */}
        {addrRow("Pickup", r.pickupAddress || "")}
        {!!r.stopAddress && addrRow("Stop", r.stopAddress)}
        {addrRow("Drop-off", r.dropoffAddress || "")}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 0 }}>
          <a style={{ fontSize: 13, fontWeight: 700, textDecoration: "underline" }} href={googleRouteLink(r, gps)} target="_blank" rel="noreferrer">
            🗺️ {tx("FULL ROUTE")}
          </a>
        </div>
        {r.pickupKind === "airport" && (
          <div style={{ marginTop: 4, borderTop: "1px solid var(--line)", paddingTop: 6 }}>
            {/* P3-07: el vuelo en UNA línea de metadatos + UN botón. */}
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              ✈ {r.airport || "—"}
              {r.airline ? ` · ${r.airline}` : ""}
              {r.flightNumber ? ` ${r.flightNumber}` : ""}
              {r.scheduledArrival ? ` · ${tx("arr")} ${r.scheduledArrival}` : ""}
              {r.terminal ? ` · ${tx("Term")} ${r.terminal}` : ""}
              {r.gate ? ` · ${tx("Gate")} ${r.gate}` : ""}
            </div>
            <button
              type="button"
              className="btn primary"
              style={{ width: "auto", padding: "8px 14px", fontSize: 13, marginTop: 4 }}
              disabled={flightBusy || !r.flightNumber}
              onClick={() => void trackFlight()}
            >
              {flightBusy ? tx("Checking…") : tx("TRACK FLIGHT LIVE")}
            </button>
            {flightError && <div style={{ color: "var(--red)", fontSize: 13, fontWeight: 600, marginTop: 6 }}>{flightError}</div>}
            {flight?.found && (
              <div style={{ marginTop: 6, fontSize: 13 }}>
                <div>
                  <b>{flight.status || "—"}</b>
                  {flight.progressPercent != null ? ` · ${flight.progressPercent}%` : ""}
                  {" · "}{flight.departure?.airport || ""} {fmtDateTime(flight.departure?.estimated || flight.departure?.scheduled || "", "en-US")}
                  {" → "}{flight.arrival?.airport || ""} {fmtDateTime(flight.arrival?.estimated || flight.arrival?.scheduled || "", "en-US")}
                </div>
                <div style={{ color: "var(--muted)", fontWeight: 600 }}>
                  {tx("Terminal / Gate (live)")}: {[flight.arrival?.terminal, flight.arrival?.gate].filter(Boolean).join(" / ") || "—"}
                </div>
              </div>
            )}
          </div>
        )}
        {r.notes && <div style={{ marginTop: 4, fontSize: 13, whiteSpace: "pre-wrap" }}>{r.notes}</div>}
      </div>

      <div className="card" style={{ padding: 10, marginBottom: 8 }}>
        <div className="lab" style={{ marginTop: 0 }}>{tx("FARE & PAYMENT")}</div>
        <div className="kv" style={{ margin: "2px 0" }}><span>{tx("Fare")}</span><b>{(Number(r.fare) || 0) > 0 ? money(Number(r.fare) || 0) : "—"}</b>
          {/* Auditoría Claude p.5 + P26: con tarifa en 0 NO se pinta
              $0.00 como si fuera un precio — solo la guarda "Set fare"
              que abre la edición (con su lápiz en el formulario). La
              raíz era P1-01 (el campo fare ya viaja y se guarda) y la
              copia automática de la tarifa preferencial es P26. */}
          {(Number(r.fare) || 0) === 0 && (
            <button type="button" className="stchip" style={{ cursor: "pointer" }} onClick={() => ctx.openReservationForm({ id: r.id })}>
              ✎ {tx("Set fare")}
            </button>
          )}
        </div>
        <div className="kv" style={{ margin: "2px 0" }}><span>{tx("Tolls")}</span><b>{money(Number(r.tolls) || 0)}</b></div>
        {waitFeeOf(r) > 0 && <div className="kv" style={{ margin: "2px 0" }}><span>{tx("Waiting")}</span><b>{money(waitFeeOf(r))}</b></div>}
        <div className="kv" style={{ margin: "2px 0" }}><span>{tx("Total")}</span><b>{money(total)}</b></div>
        {r.fareAllIn && (
          <div className="notebox" style={{ margin: "4px 0" }}>
            🎖️ {tx("Preferential rate — all-inclusive: the total is the flat fare. Tolls stay recorded in the trip notes and are not added on top.")}
          </div>
        )}
        <div className="kv" style={{ margin: "2px 0" }}><span>{tx("Method")}</span><b>{r.paymentMethod ? payLabel(r.paymentMethod) : "—"}</b></div>
        {r.paid && <div className="kv" style={{ margin: "2px 0" }}><span>{tx("Paid on")}</span><b>{r.paidAt || "—"}{r.payRef ? ` · ${r.payRef}` : ""}</b></div>}
        {r.paymentMethod === "Efectivo" && r.paid && (Number(r.cashTendered) || 0) > 0 && (
          <div className="kv" style={{ margin: "2px 0" }}><span>{tx("Cash / change")}</span><b>{money(r.cashTendered)} / {money(r.cashChange)}</b></div>
        )}
        {!r.paid && (
          <button type="button" className="btn primary" style={{ marginTop: 4, padding: "9px 12px" }} onClick={() => ctx.patchUi({ paySel: r.id })}>
            {tx("CHARGE")} {money(total)}
          </button>
        )}
      </div>

      {/* P4-06/P3-07: PHOTOS colapsada en una fila de ~44 px; al abrir,
          el bloque muestra su fila de miniaturas. */}
      <div className="card" style={{ padding: "0 12px", marginBottom: 8 }}>
        <button
          type="button"
          onClick={() => setPhotosOpen((o) => !o)}
          style={{ display: "flex", width: "100%", alignItems: "center", gap: 8, background: "none", border: "none", padding: "7px 0", cursor: "pointer", color: "inherit" }}
          aria-expanded={photosOpen}
        >
          <span className="lab" style={{ flex: 1, textAlign: "left" }}>
            {tx("PHOTOS")}{r.photos.length ? ` · ${r.photos.length}` : ""}
          </span>
          <span aria-hidden="true">{photosOpen ? "▾" : "▸"}</span>
        </button>
        {photosOpen && (
          <div style={{ paddingBottom: 12 }}>
            <CrmPhotosBlock photos={r.photos} kind="reservations" recordId={r.id} userId={ctx.ownerId} onChange={(photos) => ctx.updateReservation(r.id, { photos })} />
          </div>
        )}
      </div>

      {/* Barra de acción al pie: Status + Edit + Delete en una fila.
          P4-05: la pastilla suelta "Maps: Google · Apple" desaparece —
          los logos de navegación viven junto a cada dirección. */}
      <div className="card" style={{ padding: 10, marginBottom: 0, display: "flex", gap: 8, alignItems: "center" }}>
        <div className="fld" style={{ flex: 1, marginBottom: 0 }}>
          {/* Recorte P3-07 (cierre): la etiqueta visible "Status" sale
              de la fila — el select se explica por sus opciones y lleva
              aria-label; la fila queda a la altura de los botones. */}
          <select aria-label={tx("Status")} value={r.status} onChange={(e) => ctx.updateReservation(r.id, { status: e.target.value as ReservationStatus, updatedAt: new Date().toISOString() })}>
            {RES_STATUSES.map((s) => (
              <option key={s} value={s}>{tx(s)}</option>
            ))}
          </select>
        </div>
        <button type="button" className="btn" style={{ width: "auto" }} onClick={() => ctx.openReservationForm({ id: r.id })}>
          {tx("Edit")}
        </button>
        <button
          type="button"
          className="btn danger"
          style={{ width: "auto" }}
          onClick={() => {
            if (window.confirm(tx("Delete this reservation?"))) {
              ctx.removeReservation(r.id)
              ctx.patchUi({ resSel: null })
            }
          }}
        >
          {tx("Delete")}
        </button>
      </div>
    </>
  )
}

/* ── Formulario ──────────────────────────────────────────────────── */

const addrOk = (a: string): boolean => {
  const s = (a || "").trim()
  return s.length >= 8 && /\d/.test(s) && /,/.test(s)
}
export function ReservationFormSheet({ ctx }: { ctx: CrmCtx }) {
  const editing = ctx.ui.resForm && ctx.ui.resForm !== "new" ? ctx.reservations.find((r) => r.id === ctx.ui.resForm) : undefined
  const [draft, setDraft] = useState<CRMReservation>(() => {
    if (editing) return { ...editing }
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
  const fareTouched = useRef(false)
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
  }
  const calc = useMemo(
    () => (draft.pickupAddress.trim() && draft.dropoffAddress.trim() ? calcPrice(fareForm) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.pickupAddress, draft.dropoffAddress, draft.pickupKind, draft.airport, draft.stopAddress, draft.serviceDate, draft.pickupTime, draft.waitMinutes],
  )
  const est = calc ? routeEst(calc.za, calc.zb) : null
  const special = calc ? specialFareMatch(client, calc.za, calc.zb) : null
  const prop = calc && !special ? specialFareProp(client, fareForm, calc) : null
  const suggested = special ? special.price : prop ? prop.prop : calc?.total || 0

  // P2-06: el auto-relleno de la tarifa sugerida aplica SOLO a
  // reservas nuevas o con fare = 0. Al EDITAR una reserva con precio
  // fijado a mano, la sugerencia se muestra en el panel pero NUNCA se
  // escribe hasta que el usuario toca el panel de precio.
  const editingWithPrice = !!editing && (Number(editing.fare) || 0) > 0
  useEffect(() => {
    if (fareTouched.current || editingWithPrice) return
    if (suggested > 0) setDraft((d) => (d.fare === suggested ? d : { ...d, fare: suggested }))
  }, [suggested, editingWithPrice])

  const requiredOk = !!(draft.clientId && draft.serviceDate && draft.pickupTime && draft.pickupAddress.trim() && draft.dropoffAddress.trim())

  async function gpsFor(field: "pickupAddress" | "dropoffAddress") {
    try {
      const p = await captureLocation()
      try { localStorage.setItem(field === "pickupAddress" ? CURRENT_PICKUP_KEY : CURRENT_DROPOFF_KEY, JSON.stringify(p)) } catch {}
      // P2-13: al capturar, el campo de texto se RELLENA con la
      // dirección resuelta del punto (y sigue editable).
      if (p.address) set({ [field]: p.address } as Partial<CRMReservation>)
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
        if (ctx.ui.resFromMessage) {
          const m = ctx.messages.find((x) => x.id === ctx.ui.resFromMessage)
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
    if (ctx.ui.resFromMessage) {
      const m = ctx.messages.find((x) => x.id === ctx.ui.resFromMessage)
      if (m) ctx.saveMessage({ ...m, reservationId: out.id, updatedAt: new Date().toISOString() })
    }
    close()
    ctx.toast(tx("Reservation saved."))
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
            onChange={(e) => set({ [field]: e.target.value } as Partial<CRMReservation>)}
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
            className={draft.clientId ? "req-filled" : "req-empty"}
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
        {draft.pickupKind === "airport" && (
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
                <div className="pp-note">{tx("Standard formula for this route:")} {money(calc.total)}</div>
              </>
            ) : calc && est ? (
              <>
                <div className="pp-head">{tx("SUGGESTED PRICE")} · {tx(calc.band.name)}</div>
                <button type="button" className="pp-price" onClick={() => setPriceEdit(true)}>
                  {money(draft.fare)} ✎
                </button>
                <div className="pp-note">
                  {tx("Statistical estimate by day & time of the service (base figure) — not a live market price. The live check for this trip is done case by case.")}
                </div>
                {prop && (
                  <div className="pp-note">
                    🎖️ {tx("Proportional from their")} {prop.anchorLabel} {tx("rate")} ({money(prop.anchorPrice)}): {money(prop.prop)}
                  </div>
                )}
                <div className="pp-note">
                  {tx("Formula:")} {est[0]} mi × $1.283 + {est[1]} mi × $1.757 + {est[2]} min × $0.681 + {est[3]} min × $0.725
                </div>
                <div className="pp-row">
                  <span>{tx("Base (with band)")} ×{calc.band.mult}</span>
                  <b>{money(calc.adj)}</b>
                </div>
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
                {calc.totalHigh > calc.total && (
                  <div className="pp-row">
                    <span>{tx("Range for this time band")}</span>
                    <b>{money(calc.total)} – {money(calc.totalHigh)}</b>
                  </div>
                )}
                {calc.bandFromNow && (
                  <div className="pp-note">{tx("Estimated at the current time — it adjusts when you set the service date & time.")}</div>
                )}
                {calc.band.scarce && (
                  <div className="pp-note">{tx("Few cars on the road at this hour — the real price can run higher than the estimate.")}</div>
                )}
                <div className="pp-note">
                  {tx("Route estimate:")} {calc.mi} mi · {calc.mins} min{calc.minApplied ? " · " + tx("local minimum applied") : ""}
                </div>
              </>
            ) : (
              <div className="pp-note">{tx("Write the pickup and drop-off to compute the price (zone table of the 2026-11-28 study).")}</div>
            )}
          </div>
        )}

        <div className="grid3">
          <div className="fld">
            <label>{tx("Price ($)")}</label>
            <MoneyField
              value={Number(draft.fare) || 0}
              onChange={(n) => {
                fareTouched.current = true
                set({ fare: n })
              }}
            />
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
          <label>{tx("Notes")}</label>
          <textarea rows={3} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
        <div className="fld">
          <label>{tx("PHOTOS")}</label>
          <CrmPhotosBlock photos={draft.photos} kind="reservations" recordId={draft.id} userId={ctx.ownerId} onChange={(photos) => set({ photos })} />
        </div>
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
