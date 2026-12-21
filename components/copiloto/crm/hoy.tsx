"use client"

/**
 * HOY del CRM nuevo + pantalla CURRENT TRIP (modo en curso).
 * Markup y clases EXACTOS del prototipo aprobado (renderToday /
 * carViewHTML): hero con .state/.who/ol.route/.chips/.locline/.heads,
 * barra de etapas .prog/.proglabels, botón .go, .pair de acciones,
 * .meter con .digits y la cola .queue de próximos. Los recordatorios
 * (mañana y < 2 h) son solo para Miguel — nunca salen al cliente.
 * El flujo de etapas arma la detección de peajes al pasar a EN RUTA
 * (la raíz la alimenta con el GPS en vivo y las tarifas E-ZPass de
 * producción).
 */
import { useEffect, useRef, useState } from "react"
import type { CrmCtx } from "./ctx"
import { addDaysKey, fmtClock, money, openRes, parseTimeParts, todayKey } from "./helpers"
import { tx, txText } from "./i18n"
import { NavLogos, PayLogo } from "./logos"
import { useNavApp } from "./nav-app"
import { chargeTotal, waitFeeOf } from "./sheets"
import { earnedBreakdown } from "@/lib/crm/earned-today"
import { vehiclePhotoSrc, type CRMReservation } from "./types"
import { STAGE_FLOW, STAGE_NAMES, completionPatch, stageBtnLabel, stageButtonPress } from "@/lib/crm/stage"
import { useStatusConfirm, useStatusSwitch } from "./status-switch-ui"
import { T } from "@/lib/theme-tokens"

// El flujo de etapas vive en lib/crm/stage.ts (lógica pura, UNA
// sola para el hero, CAR MODE y el detalle); aquí se re-exporta
// para los importadores de siempre (reservas.tsx).
export { STAGE_FLOW, STAGE_NAMES, stageBtnLabel }

/** Inventario punto 27 (Miguel, 2026-11-28): la fecha de un viaje se
 *  pinta en UN solo formato en toda la pantalla — el relativo del hero:
 *  "Today" / "Tomorrow", y para días más lejanos el día corto sin año
 *  ("Sun, Nov 29"). Nunca el ISO crudo con año ("2026-11-29"). */
export function relDayLabel(serviceDate: string | undefined, today: string, tomorrow: string): string {
  if (!serviceDate) return ""
  if (serviceDate === today) return tx("Today")
  if (serviceDate === tomorrow) return tx("Tomorrow")
  const [y, mo, d] = serviceDate.split("-").map(Number)
  if (!y) return serviceDate
  return new Date(y, (mo || 1) - 1, d || 1).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
}

/** Fecha limpia de una fila de "Past reservations still open"
 *  (Reporte Meta #1, punto 6): "Nov 29, 9:34 PM • Yesterday" — nunca
 *  el ISO crudo. Para días más viejos el relativo es el día de semana. */
export function pastWhenLabel(r: CRMReservation, today: string): string {
  const [y, mo, d] = (r.serviceDate || "").split("-").map(Number)
  if (!y) return r.serviceDate || ""
  const dt = new Date(y, (mo || 1) - 1, d || 1)
  const datePart = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  const head = r.pickupTime ? `${datePart}, ${r.pickupTime}` : datePart
  const rel = r.serviceDate === addDaysKey(today, -1) ? tx("Yesterday") : dt.toLocaleDateString("en-US", { weekday: "long" })
  return `${head} • ${rel}`
}

export function resWhenTs(r: CRMReservation): number {
  const t = parseTimeParts(r.pickupTime)
  const [y, mo, d] = (r.serviceDate || "").split("-").map(Number)
  if (!y) return Number.MAX_SAFE_INTEGER
  return new Date(y, (mo || 1) - 1, d || 1, t ? t.h : 0, t ? t.m : 0).getTime()
}

export function stepsBar(r: CRMReservation) {
  const idx = Math.max(0, STAGE_FLOW.indexOf(r.stage || ""))
  return (
    <>
      <div className="prog" aria-hidden="true">
        {STAGE_FLOW.map((s, i) => (
          <i key={s || "start"} className={i < idx ? "done" : i === idx ? "now" : ""} />
        ))}
      </div>
      <div className="proglabels">
        {STAGE_FLOW.map((s, i) => (
          <small key={s || "start"} className={i < idx ? "done" : i === idx ? "now" : ""}>
            {tx(STAGE_NAMES[s])}
          </small>
        ))}
      </div>
    </>
  )
}

export function gpsChipInner(ctx: CrmCtx) {
  const g = ctx.gps
  const cls = g.status === "ready" ? "gpsdot on" : g.status === "off" ? "gpsdot off" : "gpsdot bad"
  const label = g.status === "ready" ? "GPS READY" : g.status === "off" ? "GPS OFF" : "GPS…"
  return (
    <>
      <span className={cls} /> {tx(label)}
    </>
  )
}

export function locLineText(ctx: CrmCtx): string {
  const p = ctx.place
  if (ctx.gps.status !== "ready") return tx("Waiting for GPS…")
  if (!p) return tx("GPS ready")
  const left = p.neighborhood || p.street || p.city || ""
  return `${p.icon || "📍"} ${left}${p.city && p.street ? ", " + p.city : ""}`.trim()
}

export function HoyTab({ ctx }: { ctx: CrmCtx }) {
  const { reservations, clients } = ctx
  /* Dixie 2026-12-11: el botón de etapa del hero abre el MISMO popup
     de confirmación de status que Trip Detail (antes solo avanzaba
     la etapa y no salía popup ni mensaje). Nada visible se añade a
     TODAY: el popup solo aparece al tocar ON THE WAY / ARRIVED. */
  const statusSwitch = useStatusSwitch(ctx)
  const statusConfirm = useStatusConfirm(statusSwitch)
  // Reporte Meta #1: viaje de Upcoming desplegado, confirmación en
  // línea de Canceled y la barra de Undo real de 4 s (ver markPast).
  const [openUp, setOpenUp] = useState<string | null>(null)
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null)
  const [undoState, setUndoState] = useState<{ id: string; prev: Partial<CRMReservation>; next: "Completed" | "Cancelled"; name: string } | null>(null)
  const undoTimer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (undoTimer.current) window.clearTimeout(undoTimer.current)
    },
    [],
  )
  useEffect(() => {
    if (!confirmCancelId) return
    const t = window.setTimeout(() => setConfirmCancelId((cur) => (cur === confirmCancelId ? null : cur)), 4000)
    return () => window.clearTimeout(t)
  }, [confirmCancelId])
  const today = todayKey()
  const tomorrow = addDaysKey(today, 1)
  const current = openRes(reservations)
  const now = Date.now()
  // P2-10: MISMO criterio que el cálculo raíz de recordatorios en
  // crm-screen.tsx (dueReminders): solo Requested/Confirmed; día
  // anterior (serviceDate = mañana) y dos horas (serviceDate = hoy y
  // recogida dentro de (0, 2h], con la hora parseada por parseTimeParts).
  const rems: { r: CRMReservation; when: string }[] = []
  for (const r of reservations) {
    if (r.status !== "Requested" && r.status !== "Confirmed") continue
    if (r.serviceDate === tomorrow) rems.push({ r, when: "Tomorrow" })
    if (r.serviceDate === today && r.pickupTime) {
      const t = parseTimeParts(r.pickupTime)
      if (t) {
        const nowD = new Date()
        const pickup = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate(), t.h, t.m)
        const diff = pickup.getTime() - now
        if (diff > 0 && diff <= 2 * 3600e3) rems.push({ r, when: "In less than 2 hours" })
      }
    }
  }
  // Auditoría Claude p.4: el viaje que ya es el "Next" (hero) NO se
  // repite en "Reminders for you" (a Mr. Shah le salía dos veces).
  const remsFiltered = current ? rems.filter(({ r }) => r.id !== current.id) : rems
  remsFiltered.sort((a, b) => resWhenTs(a.r) - resWhenTs(b.r))
  const allToday = reservations.filter((r) => r.serviceDate === today && r.status !== "Cancelled")
  // P2-08: HOY usa el MISMO chargeTotal que CHARGES (fare + tolls +
  // fee de espera) — antes sumaba fare+tolls sin la espera y no cuadraba.
  const earnedTrips = reservations.filter((r) => r.status === "Completed" && r.serviceDate === today)
  /* §290: ganado = cobrado real (cash: recibido − cambio; tip una
     vez, cambio nunca ingreso, espera congelada al completar) y el
     desglose por viaje se pinta bajo el total, sumando exacto. */
  const earnedOf = (r: CRMReservation) => earnedBreakdown(r, waitFeeOf(r)).earned
  const earned = earnedTrips.reduce((s, r) => s + earnedOf(r), 0)
  // Desglose Cash vs Card (Reporte Meta #1, punto 7): Cash = Efectivo
  // o sin método (el hero pinta "Cash" cuando no hay método); Card =
  // Square, el riel de tarjeta. Otro método digital se muestra como
  // Other para que las partes siempre sumen el total del día.
  const earnedCash = earnedTrips
    .filter((r) => !r.paymentMethod || r.paymentMethod === "Efectivo")
    .reduce((s, r) => s + earnedOf(r), 0)
  const earnedCard = earnedTrips.filter((r) => r.paymentMethod === "Square").reduce((s, r) => s + earnedOf(r), 0)
  const earnedOther = earned - earnedCash - earnedCard
  const owed = reservations
    .filter((r) => r.status === "Completed" && !r.paid)
    .reduce((s, r) => s + chargeTotal(r), 0)
  const pastOpen = reservations
    .filter((r) => r.status !== "Completed" && r.status !== "Cancelled" && r.serviceDate && r.serviceDate < today)
    .sort((a, b) => (a.serviceDate || "").localeCompare(b.serviceDate || ""))
  // Inventario punto 25 (Miguel, 2026-11-28): el viaje que ya es el
  // "Next" (hero) NO se repite como fila en "Upcoming" — mismo criterio
  // que ya excluía al hero de Reminders (arriba).
  const upcoming = reservations
    .filter((r) => r.status !== "Completed" && r.status !== "Cancelled" && r.serviceDate && resWhenTs(r) >= now - 3 * 3600e3)
    .filter((r) => r.id !== current?.id)
    .sort((a, b) => resWhenTs(a) - resWhenTs(b))
    .slice(0, 6)
  const clientOf = (r: CRMReservation) => clients.find((c) => c.id === r.clientId)
  // Reporte Meta #1, punto 2 + ajuste §7 de Claude: Completed va
  // directo y escribe el estado AL MOMENTO; el Undo de 4 s revierte
  // escribiendo el estado anterior sobre el dato real (nada de toast
  // decorativo). Canceled NO va de un toque: markPast solo se llama
  // tras la confirmación mínima en línea (confirmCancelId).
  function markPast(r: CRMReservation, next: "Completed" | "Cancelled") {
    // Dixie pop/round-trip: Completed en la IDA de un round trip no cierra la
    // reserva — voltea al regreso vivo (misma reserva, hora y
    // direcciones del regreso). Undo restaura el tramo entero.
    const prev: Partial<CRMReservation> = {
      status: r.status, stage: r.stage, leg: r.leg, roundTrip: r.roundTrip,
      returnTime: r.returnTime, outboundDoneAt: r.outboundDoneAt,
      pickupAddress: r.pickupAddress, dropoffAddress: r.dropoffAddress,
      pickupTime: r.pickupTime, paid: r.paid, paidAt: r.paidAt,
    }
    ctx.updateReservation(r.id, completionPatch(r, next, new Date().toISOString()))
    setConfirmCancelId(null)
    setUndoState({ id: r.id, prev, next, name: r.passengerName || clientOf(r)?.name || "—" })
    if (undoTimer.current) window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => setUndoState(null), 4000)
  }
  function undoPast() {
    if (!undoState) return
    ctx.updateReservation(undoState.id, { ...undoState.prev, updatedAt: new Date().toISOString() })
    setUndoState(null)
    if (undoTimer.current) window.clearTimeout(undoTimer.current)
  }
  const gps = ctx.gps.lat != null && ctx.gps.lng != null ? { lat: ctx.gps.lat, lng: ctx.gps.lng } : null
  /* App de navegación elegida por Miguel (§71): la misma elección
     que manda en el Trip Detail. Con TomTom, el Navigate de esta
     primera página abre el detalle del viaje — ahí vive el mapa
     en vivo de TomTom (§66); TODAY no tiene mapa propio. */
  const [navApp] = useNavApp()
  const routeLink = current ? (gps ? `https://www.google.com/maps/dir/?api=1&origin=${gps.lat},${gps.lng}&destination=${encodeURIComponent(current.dropoffAddress || "")}&waypoints=${encodeURIComponent(current.pickupAddress || "")}` : `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(current.pickupAddress || "")}&destination=${encodeURIComponent(current.dropoffAddress || "")}`) : ""

  return (
    <>
      {current && (
        <section
          className="hero"
          aria-label={tx("Current trip")}
          style={{ cursor: "pointer" }}
          onClick={(e) => {
            // Requisito de Miguel (2026-11-28, ligado al punto 25):
            // la tarjeta hero abre la reservación completa al
            // tocarla — el MISMO destino que tenía la fila de
            // Upcoming (ctx.openReservation(id, "today")). Los
            // botones y enlaces internos conservan su toque propio:
            // si el toque nace dentro de un <button> o un <a> (Set
            // fare, etapa .go, Navigate, Call, CAR MODE), el detalle
            // NO se abre.
            if ((e.target as HTMLElement).closest("button, a")) return
            ctx.openReservation(current.id, "today")
          }}
        >
          <p className="state">
            {tx("Next")} · {current.serviceDate === today ? tx("Today") : current.serviceDate === tomorrow ? tx("Tomorrow") : current.serviceDate} {current.pickupTime || ""}
          </p>
          <h1 className="who">
            {current.passengerName || clientOf(current)?.name || "—"}
            {clientOf(current)?.vip && (
              <svg width="28" height="28" viewBox="0 0 24 24" fill={T.yellow} aria-label="VIP">
                <path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
              </svg>
            )}
          </h1>
          <ol className="route">
            <li>
              <i>A</i>
              <span>{current.pickupAddress || ""}</span>
            </li>
            {(current.stopAddress || "").trim() && (
              <li>
                <i>•</i>
                <span>{current.stopAddress}</span>
              </li>
            )}
            <li>
              <i>B</i>
              <span>{current.dropoffAddress || ""}</span>
            </li>
          </ol>
          <div className="chips">
            <span className="chip">{gpsChipInner(ctx)}</span>
            {/* P26: sin precio fijado NO se pinta $0.00 — la guarda
                "Set fare" abre la edición, igual que en el detalle. */}
            {(Number(current.fare) || 0) > 0 ? (
              <span className="chip">{money(Number(current.fare) || 0)}</span>
            ) : (
              <button type="button" className="chip" style={{ cursor: "pointer" }} onClick={() => ctx.openReservationForm({ id: current.id })}>
                ✎ {tx("Set fare")}
              </button>
            )}
            {(Number(current.tolls) || 0) > 0 && <span className="chip">🛣️ {money(current.tolls)}</span>}
            <span className="chip">
              <span style={{ width: 16, height: 16, display: "inline-flex", verticalAlign: "-3px", marginRight: 4 }}>
                <PayLogo method={current.paymentMethod || "Efectivo"} />
              </span>
              {current.paymentMethod || tx("Cash")}
            </span>
          </div>
          <p className="locline">
            {ctx.gps.status === "ready" && ctx.place
              ? `📍 ${tx("You're at")} ${(ctx.place.neighborhood || ctx.place.street || ctx.place.city || "")}${ctx.place.city && ctx.place.street ? ", " + ctx.place.city : ""}`.trim()
              : locLineText(ctx)}
          </p>
          {current.notes && (
            <div className="noteblock">
              <span className="nl">{tx("Trip notes")}</span>
              <p className="rnote">{current.notes}</p>
            </div>
          )}
          {stepsBar(current)}
          <button
            type="button"
            className="go"
            onClick={() => {
              // Estado UNO entre el viaje y la reserva (lote TODAY,
              // Miguel 2026-11-30) con la lógica ÚNICA de
              // lib/crm/stage.ts: FINISH TRIP TERMINA el viaje y
              // terminar el viaje COMPLETA la reserva en el mismo
              // acto, desde "arrived" o desde "onboard" (ronda
              // Dixie: antes desde "arrived" el botón solo avanzaba
              // a "onboard" sin completar, y la reserva podía
              // quedar abierta para siempre — el caso Mr. Shah,
              // 2026-11-29, una etapa antes). El cobro queda como
              // hecho APARTE (la marca paid de la hoja de pago):
              // Completed sin pagar va a CHARGES como deuda, no a
              // "still open".
              const stageBefore = current.stage || ""
              const press = stageButtonPress(current.stage, new Date().toISOString(), current)
              ctx.updateReservation(current.id, press.patch)
              if (press.completes || press.returnLeg) {
                ctx.patchUi({ paySel: current.id })
                return
              }
              /* Dixie 2026-12-11: ON THE WAY / ARRIVED abren el popup
                 con el mensaje exacto; solo si Miguel confirma se
                 encola, cerrar no envía, nunca automático. */
              if (stageBefore === "" || stageBefore === "enroute") {
                void statusConfirm.tap(current, stageBefore === "" ? "onmyway" : "arrived")
              }
              if (press.armsTolls) ctx.toast(tx("On the way — toll detection armed (E-ZPass rates)."))
            }}
          >
            {tx(stageBtnLabel(current.stage || ""))}
          </button>
          <div className="pair">
            {/* El Navigate ENTERO, como estaba (orden de Miguel,
                2026-12-03 ~15:11 EST, manual §68): el segmento de la
                elección ya no va pegado a este botón. La elección
                vive en su sitio propio — la tarjeta del mapa en vivo
                del Trip Detail — y la guardada manda aquí igual. */}
            <span style={{ display: "flex", minWidth: 0 }}>
              {navApp === "tomtom" ? (
                <button type="button" className="sec" style={{ flex: 1 }} onClick={() => ctx.openReservation(current.id, "today")}>
                  {tx("Navigate")}
                </button>
              ) : (
                <a className="sec" style={{ flex: 1 }} href={routeLink} target="_blank" rel="noreferrer">
                  {tx("Navigate")}
                </a>
              )}
            </span>
            <a className="sec" href={"tel:" + (clientOf(current)?.phone || current.passengerPhone || "").replace(/[^+\d]/g, "")}>
              {tx("Call")}
            </a>
          </div>
          <button type="button" className="sec" style={{ width: "100%", marginTop: 8, whiteSpace: "nowrap" }} onClick={() => ctx.patchUi({ car: true, carTripId: current.id })}>
            🚗 {tx("CURRENT TRIP")}
          </button>
        </section>
      )}

      {remsFiltered.length > 0 && (
        <section className="card">
          <h3>{tx("Reminders for you")}</h3>
          {remsFiltered.map(({ r, when }) => (
            <p key={r.id} className="kv">
              <b>{r.passengerName || clientOf(r)?.name || "—"}</b> · {txText(when)} · {r.pickupTime} · {r.pickupAddress} → {r.dropoffAddress}
            </p>
          ))}
          <p style={{ fontSize: 11, color: "var(--muted)" }}>{tx("Reminders are only for you — nothing is ever sent to the client.")}</p>
        </section>
      )}

      {pastOpen.length > 0 && (
        <section className="card pastopen">
          <h3 style={{ color: "var(--due)" }}>
            {tx("Past reservations still open")} · {pastOpen.length}
          </h3>
          {pastOpen.map((r) => (
            <div key={r.id} className="pastrow">
              {/* Interacción dual (Meta #1, punto 2): la fila abre el
                  detalle; Completed/Canceled son acciones directas
                  aparte, con sus propios botones. */}
              <button type="button" className="pastmain" onClick={() => ctx.openReservation(r.id, "today")}>
                <span className="pastname">
                  <b>{r.passengerName || clientOf(r)?.name || "—"}</b>
                  <span className="stchip">{tx(r.status)}</span>
                </span>
                <span className="pastwhen">{pastWhenLabel(r, today)}</span>
                <span className="pastaddr">
                  {r.pickupAddress || ""} → {r.dropoffAddress || ""}
                </span>
              </button>
              <div className="pastacts">
                <button type="button" className="minibtn go" onClick={() => markPast(r, "Completed")}>
                  {tx("Completed")}
                </button>
                {confirmCancelId === r.id ? (
                  <div className="pastconfirm">
                    <button type="button" className="minibtn danger armed" onClick={() => markPast(r, "Cancelled")}>
                      {tx("Confirm cancel")}
                    </button>
                    <button type="button" className="minibtn" onClick={() => setConfirmCancelId(null)}>
                      {tx("Keep")}
                    </button>
                  </div>
                ) : (
                  <button type="button" className="minibtn danger" onClick={() => setConfirmCancelId(r.id)}>
                    {tx("Canceled")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* K5 (cruce de opiniones + §7): el micro-encabezado
          RESERVATIONS separa estas métricas de las cajas TODAY'S
          EARNINGS de plataformas — cada cifra vive en un solo lugar. */}
      <section className="meter res">
        <p className="reshead">{tx("RESERVATIONS")}</p>
        <div className="meterrow">
          <div>
            <p className="lab">{tx("Earned today")}</p>
            <p className="digits">{money(earned)}</p>
            {earned > 0 && (
              <p className="breakdown">
                {tx("Cash")} {money(earnedCash)} · {tx("Card")} {money(earnedCard)}
                {earnedOther > 0 ? ` · ${tx("Other")} ${money(earnedOther)}` : ""}
              </p>
            )}
            {earnedTrips.map((r) => {
              const b = earnedBreakdown(r, waitFeeOf(r))
              return (
                <p key={r.id} className="breakdown">
                  <b>{r.passengerName || clientOf(r)?.name || "—"}</b>:{" "}
                  {b.lines.map((l) => `${tx(l.label)} ${money(l.amount)}`).join(" + ")}
                  {b.received > 0 ? ` · ${tx("Amount received")} ${money(b.received)}${b.changeBack > 0 ? ` · ${tx("Change back")} −${money(b.changeBack)}` : ""}` : ""}
                  {" = "}<b>{money(b.earned)}</b>
                </p>
              )
            })}
          </div>
          <dl>
            <div>
              <dt>{tx("Trips today")}</dt>
              <dd>{allToday.length}</dd>
            </div>
            <div>
              <dt>{tx("To collect")}</dt>
              <dd>{owed > 0 ? money(owed) : tx("No pending")}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="queue">
        {/* Meta #1, puntos 1 y 8: el título va en su propia línea y
            el botón amarillo (sistema var(--yellow) vía .btn.primary) va
            debajo, ancho completo, sin tapar el encabezado. */}
        <div className="sh">
          <h2>{tx("Upcoming")}</h2>
        </div>
        <button type="button" className="btn primary newres" onClick={() => ctx.openReservationForm({})}>
          + {tx("New reservation")}
        </button>
        <div className="list">
          {upcoming.length === 0 && <p className="empty" style={{ margin: 0 }}>{tx("No upcoming trips")}</p>}
          {upcoming.map((r) => (
            <div key={r.id}>
              {/* Meta #1, punto 4: tocar el viaje DESPLIEGA los accesos
                  precargados a Pickup/Drop-off (Google Maps / Waze);
                  el detalle se abre desde la expansión. */}
              <button type="button" className="row" aria-expanded={openUp === r.id} onClick={() => setOpenUp(openUp === r.id ? null : r.id)}>
                <span className="time">
                  {r.pickupTime || ""}
                  {/* Punto 27: mismo formato relativo que el hero
                      (Today / Tomorrow / día corto sin año) — antes
                      aquí se pintaba el ISO crudo "2026-11-29". */}
                  <small>{relDayLabel(r.serviceDate, today, tomorrow)}</small>
                </span>
                <span className="rt">
                  <b>{r.passengerName || clientOf(r)?.name || "—"}</b>
                  <small>
                    {r.pickupAddress || ""} → {r.dropoffAddress || ""}
                  </small>
                </span>
                {/* P26: fare en 0 no se pinta como $0.00; en el
                    detalle vive la guarda "Set fare". */}
                <span className="fare">{(Number(r.fare) || 0) > 0 ? money(Number(r.fare) || 0) : tx("Set fare")}</span>
                <span className="upchev" aria-hidden="true">
                  {openUp === r.id ? "▾" : "▸"}
                </span>
              </button>
              {openUp === r.id && (
                <div className="upexp">
                  <p className="uplab">{tx("PICKUP")}</p>
                  <p className="upaddr">
                    <span>{r.pickupAddress || "—"}</span>
                    <NavLogos address={r.pickupAddress || ""} gps={gps} />
                  </p>
                  {(r.stopAddress || "").trim() && (
                    <>
                      <p className="uplab">{tx("STOP")}</p>
                      <p className="upaddr">
                        <span>{r.stopAddress}</span>
                        <NavLogos address={r.stopAddress || ""} gps={gps} />
                      </p>
                    </>
                  )}
                  <p className="uplab">{tx("DROP-OFF")}</p>
                  <p className="upaddr">
                    <span>{r.dropoffAddress || "—"}</span>
                    <NavLogos address={r.dropoffAddress || ""} gps={gps} />
                  </p>
                  <button type="button" className="link" style={{ marginTop: 8 }} onClick={() => ctx.openReservation(r.id, "today")}>
                    {tx("Open trip details")}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
      {/* Meta #1, punto 3: el conteo de mensajes vive SOLO en la
          insignia del icono de correo del encabezado — esta línea ya
          no pinta el contador duplicado, solo la hora. */}
      <p className="foot">{fmtClock(new Date().toISOString())}</p>
      {undoState && (
        <div className="undobar" role="status">
          <span>
            {undoState.next === "Completed" ? tx("Marked Completed") : tx("Marked Canceled")} — {undoState.name}
          </span>
          <button type="button" onClick={undoPast}>
            {tx("Undo")}
          </button>
        </div>
      )}
      {statusConfirm.popup}
    </>
  )
}

/** Pantalla CURRENT TRIP: una sola pierna visible, botón de etapa
 *  grande (.cgo), logos de navegación (.navrow) y la ruta completa. */
export function CarView({ ctx }: { ctx: CrmCtx }) {
  /* Dixie 2026-12-11: CAR MODE abre el mismo popup de confirmación
     de status que Trip Detail/TODAY al tocar ON THE WAY / ARRIVED. */
  const statusSwitch = useStatusSwitch(ctx)
  const statusConfirm = useStatusConfirm(statusSwitch)
  const trip =
    ctx.reservations.find((r) => r.id === ctx.ui.carTripId && r.status !== "Completed" && r.status !== "Cancelled") ||
    ctx.reservations.find((r) => (r.stage === "enroute" || r.stage === "arrived" || r.stage === "onboard") && r.status !== "Completed" && r.status !== "Cancelled") ||
    openRes(ctx.reservations)
  const gps = ctx.gps.lat != null && ctx.gps.lng != null ? { lat: ctx.gps.lat, lng: ctx.gps.lng } : null
  if (!trip) {
    return (
      <div className="carview">
        <div className="cartitle">{tx("CURRENT TRIP")}</div>
        <p style={{ marginTop: 18, color: "var(--muted)" }}>{tx("No active trip.")}</p>
        <button type="button" className="cexit" onClick={() => ctx.patchUi({ car: false })}>
          {tx("EXIT")}
        </button>
      </div>
    )
  }
  const client = ctx.clients.find((c) => c.id === trip.clientId)
  // Carro asignado a este viaje (Miguel, 2026-11-30 ~17:44 EST): hoy
  // hay UN solo carro guardado (Settings → Vehicle & driver) y es el
  // asignado a todo viaje; cuando haya más choferes/carros, la
  // asignación por viaje escogerá de esa lista.
  const veh = ctx.vehicle
  const vehPhoto = vehiclePhotoSrc(veh)
  const stage = trip.stage || ""
  const legAddr = stage === "onboard" ? trip.dropoffAddress : trip.pickupAddress
  // P26: CAR MODE usa el MISMO chargeTotal que el cobro (antes sumaba
  // fare+tolls a mano: en una reserva todo-incluido cobraba los peajes
  // dos veces en pantalla y nunca contaba la espera).
  const total = chargeTotal(trip)

  function advance() {
    // Estado UNO (lote TODAY, 2026-11-30) con la lógica ÚNICA de
    // lib/crm/stage.ts: igual que en el hero — FINISH TRIP completa
    // la reserva en el mismo acto, desde "arrived" o "onboard"; la
    // hoja de cobro registra el pago como hecho aparte.
    const press = stageButtonPress(stage, new Date().toISOString(), trip)
    ctx.updateReservation(trip!.id, press.patch)
    if (press.completes || press.returnLeg) {
      ctx.patchUi({ paySel: trip!.id })
      return
    }
    /* Dixie 2026-12-11: popup con el mensaje exacto; confirmar
       encola una vez, cerrar no envía, nunca automático. */
    if (stage === "" || stage === "enroute") {
      void statusConfirm.tap(trip!, stage === "" ? "onmyway" : "arrived")
    }
    if (press.armsTolls) ctx.toast(tx("On the way — toll detection armed (E-ZPass rates)."))
  }

  return (
    <div className="carview">
      <div className="cartitle">{tx("CURRENT TRIP")}</div>
      <div className="ctime">{trip.pickupTime || ""}</div>
      <div className="cname">{trip.passengerName || client?.name || "—"}</div>
      <div className="croute">
        {trip.pickupAddress || "—"} → {trip.dropoffAddress || "—"}
      </div>
      <div className="cfare">
        {money(total)}
        {trip.fareAllIn
          ? ` · 🎖️ ${tx("All-inclusive")}`
          : (Number(trip.tolls) || 0) > 0
            ? ` · 🛣️ ${money(trip.tolls)}`
            : ""}
      </div>
      <div className="carcard">
        {vehPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={vehPhoto} alt={tx("Assigned car")} />
        ) : null}
        <div className="carinfo">
          <div className="carlab">{tx("ASSIGNED CAR")}</div>
          {/* La placa va EN GRANDE junto a la foto, protagonista
              (Miguel, 2026-11-30 ~18:10 EST) — no como un dato más
              en letra pequeña. Año/marca/modelo acompañan debajo en
              su tamaño normal. */}
          <div className="carplate">{veh.plate || "—"}</div>
          <div className="carname">{[veh.year, veh.make, veh.model].filter(Boolean).join(" ") || "—"}</div>
          <div className="cardet">
            {[veh.color, veh.driver ? `${tx("Driver")}: ${veh.driver}` : ""].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>
      {stepsBar(trip)}
      <p className="locline">{locLineText(ctx)}</p>
      <div style={{ maxWidth: 420, margin: "10px auto 0", textAlign: "left" }}>
        <div className="lab">{stage === "onboard" ? tx("NAVIGATE TO DESTINATION") : tx("NAVIGATE TO PICKUP")}</div>
        <div style={{ fontWeight: 700, fontSize: 17 }}>{legAddr || "—"}</div>
        <NavLogos address={legAddr || ""} gps={gps} />
      </div>
      <button type="button" className="cgo" onClick={advance}>
        {tx(stageBtnLabel(stage))}
      </button>
      <button type="button" className="cexit" onClick={() => ctx.patchUi({ car: false })}>
        {tx("EXIT")}
      </button>
      {statusConfirm.popup}
    </div>
  )
}
