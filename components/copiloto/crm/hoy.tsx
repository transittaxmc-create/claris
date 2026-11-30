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
import type { CrmCtx } from "./ctx"
import { addDaysKey, fmtClock, money, openRes, parseTimeParts, todayKey } from "./helpers"
import { tx, txText } from "./i18n"
import { NavLogos, PayLogo } from "./logos"
import { chargeTotal } from "./sheets"
import { isConversationMsg } from "@/lib/crm/classify-inbound"
import type { CRMReservation } from "./types"
import { nextTripStagePatch } from "@/lib/crm/trip-timing"
import { confirmTripArrival } from "./arrival"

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

export function resWhenTs(r: CRMReservation): number {
  const t = parseTimeParts(r.pickupTime)
  const [y, mo, d] = (r.serviceDate || "").split("-").map(Number)
  if (!y) return Number.MAX_SAFE_INTEGER
  return new Date(y, (mo || 1) - 1, d || 1, t ? t.h : 0, t ? t.m : 0).getTime()
}

export const STAGE_FLOW = ["", "enroute", "arrived", "onboard"]
export const STAGE_NAMES: Record<string, string> = { "": "Not started", enroute: "On the way", arrived: "Arrived", onboard: "On board" }
export const stageBtnLabel = (stage: string): string =>
  stage === "" ? "ON THE WAY" : stage === "enroute" ? "ARRIVED" : stage === "arrived" ? "ON BOARD" : "FINISH TRIP"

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
  const earned = reservations
    .filter((r) => r.status === "Completed" && r.serviceDate === today)
    .reduce((s, r) => s + chargeTotal(r), 0)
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
  const gps = ctx.gps.lat != null && ctx.gps.lng != null ? { lat: ctx.gps.lat, lng: ctx.gps.lng } : null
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
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#FFC11A" aria-label="VIP">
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
            onClick={async () => {
              if ((current.stage || "") === "onboard") {
                ctx.patchUi({ paySel: current.id })
                return
              }
              const patch = nextTripStagePatch(current.stage || "")
              if (!patch) return
              if (patch.stage === "arrived") {
                try {
                  const confirmed = await confirmTripArrival(current.id)
                  ctx.updateReservation(current.id, { ...patch, arrivedAt: confirmed.arrivedAt, updatedAt: confirmed.arrivedAt })
                } catch (error) {
                  ctx.toast(error instanceof Error ? error.message : tx("Arrival could not be verified."))
                }
                return
              }
              ctx.updateReservation(current.id, patch)
              if (patch.stage === "enroute") ctx.toast(tx("On the way — toll detection armed (E-ZPass rates)."))
            }}
          >
            {tx(stageBtnLabel(current.stage || ""))}
          </button>
          <div className="pair">
            <a className="sec" href={routeLink} target="_blank" rel="noreferrer">
              {tx("Navigate")}
            </a>
            <a className="sec" href={"tel:" + (clientOf(current)?.phone || current.passengerPhone || "").replace(/[^+\d]/g, "")}>
              {tx("Call")}
            </a>
          </div>
          <button type="button" className="sec" style={{ width: "100%", marginTop: 8, whiteSpace: "nowrap" }} onClick={() => ctx.patchUi({ car: true, carTripId: current.id })}>
            🚗 {tx("CAR MODE — trip screen")}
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
        <section className="card">
          <h3 style={{ color: "var(--due)" }}>
            {tx("Past reservations still open")} · {pastOpen.length}
          </h3>
          {pastOpen.map((r) => (
            <p key={r.id} className="kv">
              <b>{r.passengerName || clientOf(r)?.name || "—"}</b> · {r.serviceDate} {r.pickupTime || ""} · {tx(r.status)} — {tx("mark it Completed or Cancelled so it is not lost.")}
            </p>
          ))}
        </section>
      )}

      <section className="meter">
        <div>
          <p className="lab">{tx("Earned today")}</p>
          <p className="digits">{money(earned)}</p>
        </div>
        <dl>
          <div>
            <dt>{tx("Trips today")}</dt>
            <dd>{allToday.length}</dd>
          </div>
          <div>
            <dt>{tx("To collect")}</dt>
            <dd>{money(owed)}</dd>
          </div>
        </dl>
      </section>

      <section className="queue">
        <div className="sh">
          <h2>{tx("Upcoming")}</h2>
          <button type="button" className="btn primary" style={{ padding: "6px 12px", fontSize: 13 }} onClick={() => ctx.openReservationForm({})}>
            + {tx("New reservation")}
          </button>
        </div>
        <div className="list">
          {upcoming.length === 0 && <p className="empty" style={{ margin: 0 }}>{tx("No upcoming reservations.")}</p>}
          {upcoming.map((r) => (
            <button key={r.id} type="button" className="row" onClick={() => ctx.openReservation(r.id, "today")}>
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
              {/* P26: fare en 0 no se pinta como $0.00; la fila abre el
                  detalle, donde vive la guarda "Set fare". */}
              <span className="fare">{(Number(r.fare) || 0) > 0 ? money(Number(r.fare) || 0) : tx("Set fare")}</span>
            </button>
          ))}
        </div>
      </section>
      <p className="foot">
        {tx("Messages")} ({ctx.messages.filter((m) => m.status === "pending" && isConversationMsg(m)).length} {tx("pending")}) · {fmtClock(new Date().toISOString())}
      </p>
    </>
  )
}

/** Pantalla CURRENT TRIP: una sola pierna visible, botón de etapa
 *  grande (.cgo), logos de navegación (.navrow) y la ruta completa. */
export function CarView({ ctx }: { ctx: CrmCtx }) {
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
  const stage = trip.stage || ""
  const legAddr = stage === "onboard" ? trip.dropoffAddress : trip.pickupAddress
  // P26: CAR MODE usa el MISMO chargeTotal que el cobro (antes sumaba
  // fare+tolls a mano: en una reserva todo-incluido cobraba los peajes
  // dos veces en pantalla y nunca contaba la espera).
  const total = chargeTotal(trip)

  async function advance() {
    if (stage === "onboard") {
      ctx.patchUi({ paySel: trip!.id })
      return
    }
    const patch = nextTripStagePatch(stage)
    if (!patch) return
    if (patch.stage === "arrived") {
      try {
        const confirmed = await confirmTripArrival(trip!.id)
        ctx.updateReservation(trip!.id, { ...patch, arrivedAt: confirmed.arrivedAt, updatedAt: confirmed.arrivedAt })
      } catch (error) {
        ctx.toast(error instanceof Error ? error.message : tx("Arrival could not be verified."))
      }
      return
    }
    ctx.updateReservation(trip!.id, patch)
    if (patch.stage === "enroute") ctx.toast(tx("On the way — toll detection armed (E-ZPass rates)."))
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
    </div>
  )
}
