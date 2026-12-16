"use client"

// DASHBOARD clonado intacto de IslandCity Driver Accounting v1
// (https://islandcity.vercel.app/, pestaña DASH).
//
// Misma configuración, mismos colores, mismos textos, mismos cálculos.
// Solo cambia la fuente de datos: en vez del estado interno de v1, lee los
// viajes y gastos de Copiloto v6 (este repo).
//
// Desviación intencional y única respecto a v1: la tarjeta "Financial
// Intelligence" de v1 calculaba el INCOME del mes filtrando SOLO los viajes
// de hoy (bug de v1); aquí suma los viajes reales del mes, que es lo que la
// tarjeta promete ("October 2026"). Todo lo demás es idéntico.

import { useEffect, useMemo, useState, type CSSProperties } from "react"
import { localDateKey } from "@/lib/dates"
import { txApp, L, appLocale } from "@/lib/app-lang"
import { grossOf, money, tripDateOf, type CashFlowEntry, type Expense, type Trip } from "../types"
import { recommendZones } from "./v1-dash-zones"
import type { ShiftApi } from "../shift"
import { buildForecast, todayKey as forecastTodayKey, type ForecastLine } from "../dinero-forecast"
import { useForecastInputs } from "../dinero-proyeccion"
import { useForecastBills, useForecastShots } from "../proyeccion-shared"
import { LEDGER_KEY, sinSemillas } from "../cash-flow-store"
import { FINANCE_SYNCED_EVENT } from "../finance-sync"
import { buildHourBuckets, hourRangeLabel } from "../hourly-strip"
import { perHourOf } from "../per-hour"
import { loadShiftTolls, diaryWithSeed, addShiftTolls, verrazzanoSeedEntry, SHIFT_TOLLS_EVENT, type ShiftToll } from "../shift-tolls"
import {
  applyAllCorrections,
  loadStatementCharges,
  loadWeekCorrections,
  mergeTollPasses,
  mondayOf,
  addDaysISO,
  WEEK_TOLLS_EVENT,
  type WeekCorrection,
} from "../week-tolls"
import { currentEzpassBill } from "../ezpass-weekly"
import { auditTolls, gpsTollsFromShiftDiary, gpsTollsFromTrips } from "../toll-audit"
import { loadOpenBills, type OpenBill } from "../open-bills-store"
import type { TollCharge } from "@/app/api/scan-toll-statement/route"
import { T } from "@/lib/theme-tokens"

// Estilo dorado de v1 (const us del bundle), intacto.
const GOLD_TEXT: CSSProperties = {
  background: T.accentDim,
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
  backgroundClip: "text",
}

// Tarifa IRS 2025 de v1 (const _s del bundle), intacta.
const IRS_RATE = 0.7

export const V1_DAILY_GOAL_KEY = "claris_v1dash_daily_goal"
const V1_DEFAULT_DAILY_GOAL = 45 // default de v1 (seed $w(): goal:45)

// ---- Viaje/gasto en forma v1 ----
type V1Trip = { datetime: string; earnings: number; tips: number; extraCash: number; toll: number }
type V1Expense = { dueDate?: string; createdAt?: string; amount: number; frequency?: string }

function toV1Trip(t: Trip, todayKey: string): V1Trip {
  const raw = t.raw as { datetime?: unknown } | undefined
  const dt = typeof raw?.datetime === "string" && !Number.isNaN(new Date(raw.datetime).getTime())
    ? (raw.datetime as string)
    : `${todayKey}T${t.time || "12:00"}:00`
  return { datetime: dt, earnings: t.earnings || 0, tips: t.tips || 0, extraCash: t.extraCash || 0, toll: t.toll || 0 }
}

function toV1Expense(e: Expense): V1Expense {
  return { dueDate: e.date, createdAt: e.date, amount: Number(e.amount) || 0 }
}

// ---- s4: gauge semicircular $/HR (v1 intacto) ----
function Gauge({ perHourGross, goal }: { perHourGross: number; goal: number }) {
  const c = (e: number) => 180 + Math.min(e / 100, 1) * 180
  const f = (e: number, m: number) => ({
    x: 150 + e * Math.cos((m * Math.PI) / 180),
    y: 128 + e * Math.sin((m * Math.PI) / 180),
  })
  const d = (e: number, m: number, a: number) => {
    const t = f(e, m)
    const k = f(e, a)
    return `M${t.x.toFixed(1)} ${t.y.toFixed(1)} A${e} ${e} 0 ${a - m >= 180 ? 1 : 0} 1 ${k.x.toFixed(1)} ${k.y.toFixed(1)}`
  }
  const h = [
    { min: 0, max: 60, color: T.neg3 },
    { min: 60, max: 70, color: T.vF97316 },
    { min: 70, max: 80, color: T.warn3 },
    { min: 80, max: 90, color: T.pos3 },
    { min: 90, max: 100, color: T.v3b82f6 },
  ]
  const g = h.find((e) => perHourGross >= e.min && (e.max >= 100 || perHourGross < e.max)) ?? h[0]
  const y = perHourGross > 0 ? g.color : T.grayLine
  const b = c(Math.min(Math.max(perHourGross, 0), 100))
  const x = f(90, b)
  const o = f(9, b + 90)
  const w = f(9, b - 90)
  const s = c(Math.min(goal, 100))
  const j = f(104 - 18 / 2 + 1, s)
  const n = f(104 + 18 / 2 - 3, s)
  return (
    <svg width="100%" height="136" viewBox="0 0 300 136" preserveAspectRatio="xMidYMid meet" style={{ overflow: "hidden" }}>
      <path d={d(104, 180, 360)} fill="none" stroke={T.v1c1c1c} strokeWidth={18} />
      {h.map((e) => (
        <path
          key={e.min}
          d={d(104, c(e.min), c(Math.min(e.max, 100)))}
          fill="none"
          stroke={e.color}
          strokeWidth={18}
          strokeLinecap="butt"
          opacity={0.9}
        />
      ))}
      <line x1={j.x} y1={j.y} x2={n.x} y2={n.y} stroke={T.accentSoft} strokeWidth="3" opacity="0.9" />
      {[60, 70, 80, 90].map((e) => {
        const m2 = c(e)
        const a = f(104 - 18 / 2 + 1, m2)
        const t = f(104 + 18 / 2 - 3, m2)
        return <line key={e} x1={a.x} y1={a.y} x2={t.x} y2={t.y} stroke="#000" strokeWidth="2" opacity="0.6" />
      })}
      {[
        { v: 0, t: "$0" },
        { v: 60, t: "$60" },
        { v: 70, t: "$70" },
        { v: 80, t: "$80" },
        { v: 90, t: "$90" },
        { v: 100, t: "$100+" },
      ].map(({ v: e, t: m2 }) => {
        const a = c(e)
        const t2 = f(104 + 18 / 2 + 9, a)
        return (
          <text
            key={e}
            x={t2.x}
            y={t2.y + 4}
            textAnchor={e <= 20 ? "end" : "start"}
            fill={T.v4b5563}
            fontSize="9"
            fontFamily="monospace"
          >
            {m2}
          </text>
        )
      })}
      <polygon points={`${x.x},${x.y} ${o.x},${o.y} ${w.x},${w.y}`} fill={y} opacity="0.92" />
      <circle cx={150} cy={128} r="9" fill={T.v0a0a0a} stroke={y} strokeWidth="2" />
      <text x={150} y={102} textAnchor="middle" fill={y} fontSize="28" fontWeight="900" fontFamily="'JetBrains Mono',monospace">
        {perHourGross > 0 ? `$${perHourGross.toFixed(0)}` : "$0"}
      </text>
      <text x={150} y={119} textAnchor="middle" fill={T.v6b7280} fontSize="9" fontFamily="monospace">
        /hr gross
      </text>
      {perHourGross > 0 && (
        <text
          x={150}
          y={146}
          textAnchor="middle"
          fill={y}
          fontSize="8"
          fontWeight="bold"
          fontFamily="monospace"
          letterSpacing="2"
        >
          {perHourGross >= 90 ? "EXCEPTIONAL" : perHourGross >= 70 ? "EXCELLENT" : perHourGross >= 60 ? "MINIMUM OK" : "⚠ BELOW $60"}
        </text>
      )}
    </svg>
  )
}

// ---- f4: anillo de progreso de la meta diaria (v1 intacto) ----
function GoalRing({ grossToday, todayGoal, goalPct }: { grossToday: number; todayGoal: number; goalPct: number }) {
  const f = 2 * Math.PI * 36
  const d = f * Math.min(goalPct / 100, 1)
  const h = goalPct >= 100 ? T.pos3 : goalPct >= 70 ? T.accentSoft : T.accentDim
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" className="flex-shrink-0">
      <circle cx={44} cy={44} r={36} fill="none" stroke={T.n7} strokeWidth={9} />
      <circle
        cx={44}
        cy={44}
        r={36}
        fill="none"
        stroke={h}
        strokeWidth={9}
        strokeDasharray={`${d} ${f}`}
        strokeLinecap="round"
        transform="rotate(-90 44 44)"
        style={{ transition: "stroke-dasharray 0.6s ease" }}
      />
      <text x={44} y={45} textAnchor="middle" dominantBaseline="middle" fill={h} fontSize="13" fontWeight="900" fontFamily="'JetBrains Mono',monospace">
        {goalPct.toFixed(0)}%
      </text>
      <text x={44} y={60} textAnchor="middle" fill={T.v4b5563} fontSize="8" fontFamily="monospace">
        ${grossToday.toFixed(0)}/${todayGoal}
      </text>
    </svg>
  )
}

// ---- p4: ZONES TODAY (v1 intacto) ----
function ZonesCard({ zones, clock, hasGps }: { zones: ReturnType<typeof recommendZones>; clock: Date; hasGps: boolean }) {
  return (
    <div className="rounded-xl overflow-hidden" style={{ background: T.n0, border: "1px solid var(--n1-v-2a2200)", borderLeft: "3px solid var(--n1-accent-soft)" }}>
      <div className="flex items-center justify-between px-3.5 pt-3 pb-2.5" style={{ borderBottom: "1px solid var(--n1-v-2a2200)" }}>
        <div className="flex items-center gap-2">
          <span className="text-[15px]">🗺</span>
          <div>
            <p className="text-[9px] tracking-[0.18em] font-bold" style={{ color: T.accentSoft }}>
              ZONES TODAY
            </p>
            <p className="text-[8px] text-neutral-500 mt-0.5">
              {clock.getDay() === 0 || clock.getDay() === 6 ? "Weekend" : "Workday"}
              {" · "}
              {clock.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[8px] text-neutral-500 font-mono-jet">NYC TLC data</p>
          <p className="text-[8px] text-neutral-600">2023–2025 avg</p>
        </div>
      </div>
      <div className="px-3.5 py-2.5 space-y-2.5">
        {zones.length === 0 ? (
          <p className="text-[11px] text-neutral-500 py-1">No data for this hour.</p>
        ) : (
          zones.map((r, o) => {
            const l = o === 0
            const c = r.km !== null ? (r.km < 1 ? `${(r.km * 1e3).toFixed(0)} m` : `${r.km.toFixed(1)} km`) : null
            return (
              <div key={r.id} className="flex items-center gap-2.5">
                <div className="flex flex-col items-center gap-0.5 w-5 flex-shrink-0">
                  <span className="text-[14px] leading-none">{r.heat === "hot" ? "🔥" : r.heat === "warm" ? "🟡" : "⚪"}</span>
                  <span
                    className="text-[7px] font-mono-jet font-bold"
                    style={{ color: r.heat === "hot" ? T.vFb923c : r.heat === "warm" ? T.warn3 : T.v6b7280 }}
                  >
                    {r.heat === "hot" ? txApp("HIGH") : r.heat === "warm" ? txApp("MEDIUM") : txApp("LOW")}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-[12px] font-semibold leading-tight truncate ${l ? "text-white" : "text-neutral-300"}`}>
                    {r.name}
                  </p>
                  {l && (
                    <p className="text-[8px] font-mono-jet mt-0.5" style={{ color: r.heat === "hot" ? T.vFb923c : T.warn3 }}>
                      ↑ Best zone now
                    </p>
                  )}
                </div>
                <div className="flex-shrink-0 text-right">
                  {c ? (
                    <span className="font-mono-jet text-[10px] text-neutral-400">{c}</span>
                  ) : (
                    <span className="font-mono-jet text-[9px] text-neutral-600">GPS off</span>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
      <div className="px-3.5 pb-3 pt-1.5 flex items-center justify-between" style={{ borderTop: "1px solid var(--n1-v-2a2200)" }}>
        <div className="flex items-center gap-2">
          <span className="text-[10px]">🔥</span>
          <span className="text-[8px] text-neutral-600">{txApp("High")}</span>
          <span className="text-[10px] ml-1">🟡</span>
          <span className="text-[8px] text-neutral-600">{txApp("Medium")}</span>
          <span className="text-[10px] ml-1">⚪</span>
          <span className="text-[8px] text-neutral-600">{txApp("Low")}</span>
        </div>
        <span className="text-[8px] font-mono-jet text-neutral-600">{hasGps ? "± GPS active" : "Turn on GPS for distance"}</span>
      </div>
    </div>
  )
}

// ---- m4: tira Weekly TRIPS TODAY / AVG/TRIP / WEEK TOTAL (v1 intacto) ----
function WeekStrip({ todayTripCount, grossToday, weeklyTotal }: { todayTripCount: number; grossToday: number; weeklyTotal: number }) {
  return (
    <div className="grid grid-cols-3 gap-0 bg-[var(--n1-v-0a0a0a)] border border-[var(--n1-v-1f1f1f)] rounded-xl overflow-hidden">
      <div className="p-3 border-r border-[var(--n1-v-1f1f1f)] text-center">
        <p className="text-[9px] text-neutral-400 tracking-widest">TRIPS TODAY</p>
        <p className="font-mono-jet text-[13px] font-semibold mt-1 text-white">{todayTripCount}</p>
      </div>
      <div className="p-3 border-r border-[var(--n1-v-1f1f1f)] text-center">
        <p className="text-[9px] text-neutral-400 tracking-widest">AVG/TRIP</p>
        <p className="font-mono-jet text-[13px] font-semibold mt-1 text-[var(--n1-accent-soft)]">
          ${todayTripCount ? (grossToday / todayTripCount).toFixed(2) : "0.00"}
        </p>
      </div>
      <div className="p-3 text-center">
        <p className="text-[9px] text-neutral-400 tracking-widest">WEEK TOTAL</p>
        <p className="font-mono-jet text-[13px] font-semibold mt-1 text-[var(--n1-v-f5c518)]">${weeklyTotal.toFixed(2)}</p>
      </div>
    </div>
  )
}

// ---- E-ZPASS · RESUMEN (Miguel, 2026-11-22): reemplaza la tarjeta de v1
// que solo sumaba el campo toll de los viajes guardados. Ahora lee el
// REGISTRO MACHADO de peajes (week-tolls.ts: viajes + diario del turno +
// statement, cada pasada una vez, correcciones de Miguel aplicadas) — la
// misma fuente de la caja WEEKLY TOLLS de Proyecciones y del bill del
// viernes — más el bill semanal (ezpass-weekly) y la reconciliación
// contra el statement escaneado (toll-audit.ts). ----
type EzpassSnap = {
  diary: ShiftToll[]
  charges: TollCharge[]
  corrections: WeekCorrection[]
  bills: OpenBill[]
}

// §280C (segundo fallo 12:27 EST «está vacío»): la tarjeta pinta la
// entrada manual de hoy fusionada en la misma fuente que lee, aunque
// la persistencia haya fallado por cuota o un sync haya pisado el
// diario. La persistencia se intenta una vez por sesión (sin bucle
// de eventos si el guardado sigue sin caber).
let seedPersistTried = false
function readEzpassSnap(): EzpassSnap {
  const rawDiary = loadShiftTolls()
  const diary = diaryWithSeed(rawDiary)
  if (diary.length !== rawDiary.length && !seedPersistTried) {
    seedPersistTried = true
    const seed = verrazzanoSeedEntry(rawDiary)
    if (seed) { try { addShiftTolls([seed]) } catch {} }
  }
  return {
    diary,
    charges: loadStatementCharges(),
    corrections: loadWeekCorrections(),
    bills: loadOpenBills(),
  }
}

function useEzpassSnap(): EzpassSnap {
  const [snap, setSnap] = useState<EzpassSnap>(() => readEzpassSnap())
  useEffect(() => {
    const load = () => setSnap(readEzpassSnap())
    load()
    window.addEventListener(SHIFT_TOLLS_EVENT, load)
    window.addEventListener(WEEK_TOLLS_EVENT, load)
    window.addEventListener(FINANCE_SYNCED_EVENT, load)
    window.addEventListener("storage", load)
    return () => {
      window.removeEventListener(SHIFT_TOLLS_EVENT, load)
      window.removeEventListener(WEEK_TOLLS_EVENT, load)
      window.removeEventListener(FINANCE_SYNCED_EVENT, load)
      window.removeEventListener("storage", load)
    }
  }, [])
  return snap
}

const EZPASS_CAR_KEY = "claris_ezpass_car_account_v1"

type ShiftWindow = { start: number; end: number | null }

function EzpassSummaryCard({
  trips,
  todayKey,
  shiftWindow,
}: {
  trips: Trip[]
  todayKey: string
  shiftWindow: ShiftWindow | null
}) {
  const snap = useEzpassSnap()
  const [carLabel, setCarLabel] = useState<string>(() => {
    try {
      return localStorage.getItem(EZPASS_CAR_KEY) || ""
    } catch {
      return ""
    }
  })
  const [carEditing, setCarEditing] = useState(false)
  const [carDraft, setCarDraft] = useState("")

  const data = useMemo(() => {
    const passes = applyAllCorrections(mergeTollPasses(trips, snap.diary, snap.charges), snap.corrections)
    const monday = mondayOf(todayKey)
    const sunday = addDaysISO(monday, 6)
    const year = todayKey.slice(0, 4)
    const sum = (ok: (date: string) => boolean) =>
      Math.round(passes.filter((p) => ok(p.date)).reduce((s, p) => s + (Number(p.amount) || 0), 0) * 100) / 100
    const bill = currentEzpassBill()
    const paid =
      Math.round(
        snap.bills
          .filter((b) => b.id.startsWith("ezpass-weekly-"))
          .reduce((s, b) => s + Math.max(0, (Number(b.originalAmount) || 0) - (Number(b.remainingAmount) || 0)), 0) *
          100,
      ) / 100
    const audit =
      snap.charges.length === 0
        ? null
        : auditTolls(snap.charges, [...gpsTollsFromTrips(trips), ...gpsTollsFromShiftDiary(snap.diary)])
    // HOY con ventana de turno (Miguel, 2026-11-22): si hay turno (activo
    // o el último cerrado), HOY cuenta solo las pasadas selladas desde el
    // inicio de ese turno — el mismo instante date+hora local con el que
    // el registro ordena las pasadas (sin hora anotada: mediodía, la
    // convención que ya usa la app). SEMANA y AÑO NO cambian: son del
    // registro calendario, para que sigan cuadrando con el bill del
    // viernes y la reconciliación.
    const passMs = (date: string, time: string) => new Date(`${date}T${time || "12:00"}:00`).getTime()
    const hoyTurno = shiftWindow
      ? Math.round(
          passes
            .filter((p) => {
              const ms = passMs(p.date, p.time)
              return Number.isFinite(ms) && ms >= shiftWindow.start && (shiftWindow.end == null || ms <= shiftWindow.end)
            })
            .reduce((s, p) => s + (Number(p.amount) || 0), 0) * 100,
        ) / 100
      : null
    return {
      hoy: hoyTurno ?? sum((d) => d === todayKey),
      shiftScoped: hoyTurno != null,
      semana: sum((d) => d >= monday && d <= sunday),
      anio: sum((d) => d.slice(0, 4) === year),
      bill,
      paid,
      audit,
      hasStatement: snap.charges.length > 0,
    }
  }, [trips, snap, todayKey, shiftWindow])

  const fridayLabel = data.bill
    ? new Date(`${data.bill.friday}T12:00:00`).toLocaleDateString(appLocale(), { weekday: "short", day: "numeric", month: "short" })
    : ""

  const commitCar = () => {
    const v = carDraft.trim()
    setCarLabel(v)
    try {
      localStorage.setItem(EZPASS_CAR_KEY, v)
    } catch {}
    setCarEditing(false)
  }

  return (
    <div className="rounded-xl bg-[var(--n1-v-1a1625)] border border-[var(--n1-violet-bg)] border-l-[3px] border-l-[#8b5cf6] p-3.5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-[#8b5cf6]" />
          <p className="text-[10px] tracking-[0.18em] font-bold text-[var(--n1-violet)]">{txApp("E-ZPASS · SUMMARY")}</p>
        </div>
        <span className="font-mono-jet text-[11px] font-bold text-[var(--n1-violet-soft)]">
          ${data.hoy.toFixed(2)} {data.shiftScoped ? txApp("this shift") : txApp("today")}
        </span>
      </div>

      {/* La cuenta del carro: Miguel la anota una vez y queda guardada. */}
      {carEditing ? (
        <input
          autoFocus
          value={carDraft}
          onChange={(e) => setCarDraft(e.target.value)}
          onBlur={commitCar}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitCar()
          }}
          placeholder="e.g. Car tag · account 1234"
          className="mb-2 w-full rounded-lg border border-[var(--n1-violet-bg)] bg-black/40 px-2 py-1.5 text-[11px] text-[var(--n1-v-e9e4ff)] outline-none placeholder:text-[var(--n1-violet-dim)]"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setCarDraft(carLabel)
            setCarEditing(true)
          }}
          className="mb-2 block w-full text-left text-[11px] text-[var(--n1-violet-soft)]/80 active:opacity-60"
        >
          🚗 {carLabel || txApp("Tap to note the car account")}
        </button>
      )}

      <div className="grid grid-cols-3 gap-2">
        {(
          [
            [data.shiftScoped ? "TODAY · SHIFT" : "TODAY", data.hoy],
            [txApp("WEEK"), data.semana],
            [txApp("YEAR"), data.anio],
          ] as Array<[string, number]>
        ).map(([c, f]) => (
          <div key={c} className="text-center">
            <p className="text-[8px] text-[var(--n1-violet-dim)] tracking-widest">{c}</p>
            <p className="font-mono-jet text-[12px] font-semibold text-[var(--n1-violet-soft)] mt-0.5">${f.toFixed(2)}</p>
          </div>
        ))}
      </div>
      {data.shiftScoped && (
        <p className="mt-1 text-center text-[8px] text-[var(--n1-violet-dim)]">{txApp("TODAY counts from the start of the shift")}</p>
      )}

      {/* §280B (Miguel 2026-12-16: «No tiene el Berrazano»): la tarjeta
          solo sumaba; el nombre de cada plaza de hoy no se veía en
          TODAY. Lista visible plaza · hora · monto, según pasa. */}
      {snap.diary.filter((t) => t.date === todayKey).length > 0 && (
        <div className="mt-2 border-t border-[var(--n1-violet-bg)] pt-2 space-y-0.5">
          {snap.diary
            .filter((t) => t.date === todayKey)
            .slice()
            .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
            .map((t) => (
              <div key={t.id} className="flex items-center justify-between text-[11px] text-[var(--n1-violet-soft)]">
                <span>{t.plaza}{t.time ? ` · ${t.time}` : ""}</span>
                <span className="font-mono-jet font-bold">${(Number(t.amount) || 0).toFixed(2)}</span>
              </div>
            ))}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between border-t border-[var(--n1-violet-bg)] pt-2">
        <span className="text-[10px] text-[var(--n1-violet-soft)]/70">
          {txApp("Week to pay")}{data.bill ? ` · ${L("due","vence")} ${fridayLabel}` : ""}
        </span>
        {data.bill ? (
          <span className="font-mono-jet text-[11px] font-bold text-[var(--n1-violet-soft)]">
            ${data.bill.remaining.toFixed(2)}{" "}
            <span className="font-normal text-[var(--n1-violet-dim)]">de ${data.bill.total.toFixed(2)}</span>
          </span>
        ) : (
          <span className="font-mono-jet text-[11px] text-[var(--n1-violet-dim)]">{txApp("No bill this week")}</span>
        )}
      </div>

      <div className="mt-2 border-t border-[var(--n1-violet-bg)] pt-2">
        <p className="text-[10px] font-bold tracking-[0.14em] text-[var(--n1-violet)]">{txApp("RECONCILIATION")}</p>
        {!data.hasStatement ? (
          <p className="mt-1 text-[10px] text-[var(--n1-violet-soft)]/70">{txApp("No statement scanned yet")}</p>
        ) : (
          <div className="mt-1 space-y-0.5 text-[10px] text-[var(--n1-violet-soft)]/80">
            <p>
              {txApp("Consumed (statement)")} :{" "}
              <span className="font-mono-jet font-bold text-[var(--n1-violet-soft)]">${data.audit!.statementTotal.toFixed(2)}</span>
              {" · "}{txApp("Matched")}: {data.audit!.matched}
            </p>
            <p>
              {txApp("Issues: duplicates")}? {data.audit!.duplicates} · {txApp("no GPS match")} {data.audit!.unmatchedStatement} ·
              {txApp("not on the statement")} {data.audit!.unmatchedGps}
            </p>
            <p>
              {txApp("Paid to E-ZPass")}:{" "}
              <span className="font-mono-jet font-bold text-[var(--n1-violet-soft)]">${data.paid.toFixed(2)}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

// ---- d4: Financial Intelligence (card del mes, v1 intacta) ----
function MonthCard({
  clock,
  earnMonth,
  expMonth,
  monthGoal,
  monthPct,
  onTrack,
}: {
  clock: Date
  earnMonth: number
  expMonth: number
  monthGoal: number
  monthPct: number
  onTrack: boolean
}) {
  const c = earnMonth - expMonth
  return (
    <div className="rounded-[20px] p-4" style={{ background: T.n0, border: "1px solid var(--n1-n-7)" }}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-[9px] tracking-[0.22em] text-neutral-300 font-bold uppercase">Financial Intelligence</p>
          <p className="text-[11px] font-semibold text-neutral-300 mt-0.5">
            {clock.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[9px] font-bold tracking-[0.12em] border ${
            onTrack ? "bg-[var(--n1-v-052e16)] border-[#4ade8044] text-[var(--n1-pos-3)]" : "bg-[var(--n1-v-1a0f00)] border-[#f6dd8c44] text-[var(--n1-accent-soft)]"
          }`}
        >
          {onTrack ? "✓ On track" : "↗ Keep pushing"}
        </span>
      </div>
      <div className="mb-3">
        <p className="text-[8px] text-neutral-400 uppercase tracking-widest">Net balance</p>
        <p className={`font-mono-jet text-[30px] font-black leading-none tracking-tight mt-0.5 ${c >= 0 ? "text-[var(--n1-accent-soft)]" : "text-red-400"}`}>
          {c >= 0 ? "+" : ""}
          {c.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}
        </p>
      </div>
      <div className="flex gap-4 mb-3">
        <div>
          <p className="text-[8px] text-neutral-400 uppercase tracking-widest">INCOME</p>
          <p className="font-mono-jet text-[16px] font-bold text-[var(--n1-pos-3)] mt-0.5">
            ${earnMonth.toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </p>
        </div>
        <div>
          <p className="text-[8px] text-neutral-400 uppercase tracking-widest">EXPENSES</p>
          <p className="font-mono-jet text-[16px] font-bold text-red-400 mt-0.5">
            -${expMonth.toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </p>
        </div>
      </div>
      {monthGoal > 0 && (
        <div>
          <div className="flex justify-between text-[9px] mb-1.5">
            <span className="font-mono-jet text-neutral-400">${earnMonth.toFixed(0)} earned</span>
            <span className="font-mono-jet text-[var(--n1-accent-soft)]">Goal ${monthGoal.toLocaleString("en-US", { maximumFractionDigits: 0 })}</span>
          </div>
          <div className="h-1.5 bg-[var(--n1-n-5)] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${monthPct}%`, background: T.accentDim }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

// ---- h4: SHIFT BREAKDOWN (v1 intacto) ----
function ShiftBreakdown({
  todayTrips,
  grossToday,
  expensesToday,
  expensesTodayCount,
  netToday,
  weeklyTotal,
  totalTollsToday,
}: {
  todayTrips: V1Trip[]
  grossToday: number
  expensesToday: number
  expensesTodayCount: number
  netToday: number
  weeklyTotal: number
  totalTollsToday: number
}) {
  return (
    <div>
      <p className="text-[10px] tracking-[0.22em] text-neutral-400 font-bold mb-2.5">SHIFT BREAKDOWN</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 rounded-xl p-3.5 flex items-start justify-between gap-3" style={{ background: T.n0, border: "1px solid var(--n1-v-1e1400)" }}>
          <div className="flex-1">
            <p className="text-[9px] tracking-[0.18em] font-bold mb-2" style={{ color: T.vD97706 }}>
              TODAY&apos;S BREAKDOWN
            </p>
            <div className="space-y-1">
              {(
                [
                  ["Fare", todayTrips.reduce((f, d) => f + (d.earnings || 0), 0)],
                  ["Tips", todayTrips.reduce((f, d) => f + (d.tips || 0) + (d.extraCash || 0), 0)],
                  ["Tolls", totalTollsToday],
                ] as Array<[string, number]>
              ).map(([f, d]) => (
                <div key={f} className="flex items-center gap-4">
                  <span className="text-[10px] text-neutral-400 font-mono-jet w-14">{f}</span>
                  <span className="font-mono-jet text-[12px] font-semibold text-neutral-100">${d.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-[8px] text-neutral-400 tracking-widest uppercase mb-1">GROSS TODAY</p>
            <p className="font-mono-jet text-[22px] font-black text-[var(--n1-accent-soft)] leading-none">${grossToday.toFixed(2)}</p>
            <p className="text-[9px] text-neutral-400 mt-0.5">
              {todayTrips.length} trip{todayTrips.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
        <div className="rounded-xl p-3.5" style={{ background: T.n0, border: "1px solid var(--n1-v-1e0a0a)" }}>
          <p className="text-[9px] tracking-[0.18em] font-bold text-[var(--n1-neg-3)]">TODAY&apos;S EXPENSES</p>
          <p className="font-mono-jet text-[22px] font-black text-[var(--n1-neg-3)] mt-2">
            {expensesToday > 0 ? `−$${expensesToday.toFixed(2)}` : "$0.00"}
          </p>
          <p className="text-[10px] text-neutral-400 mt-1 font-mono-jet">{expensesTodayCount} entries today</p>
        </div>
        <div className="rounded-xl p-3.5" style={{ background: T.n0, border: `1px solid ${netToday >= 0 ? T.v0a1e0a : T.v1e0a0a}` }}>
          <p className={`text-[9px] tracking-[0.18em] font-bold ${netToday >= 0 ? "text-[var(--n1-pos-3)]" : "text-[var(--n1-neg-3)]"}`}>
            NET EARNINGS TODAY
          </p>
          <p className={`font-mono-jet text-[22px] font-black mt-2 ${netToday >= 0 ? "text-[var(--n1-pos-3)]" : "text-[var(--n1-neg-3)]"}`}>
            ${netToday.toFixed(2)}
          </p>
          <p className="text-[10px] text-neutral-400 mt-1 font-mono-jet">
            income − expenses · weekly ref. ${weeklyTotal.toFixed(0)}
          </p>
        </div>
      </div>
    </div>
  )
}

// ================= Pantalla principal (g4 de v1, intacta) =================

function loadDailyGoal(): number {
  try {
    const n = Number(localStorage.getItem(V1_DAILY_GOAL_KEY))
    if (Number.isFinite(n) && n > 0) return n
  } catch {}
  return V1_DEFAULT_DAILY_GOAL
}

// Libro mayor (mismo localStorage que lee MONEY) para el forecast de la
// línea de dinero. Solo lectura: las migraciones/escrituras son de MONEY.
function useLedgerEntries(): CashFlowEntry[] {
  const [entries, setEntries] = useState<CashFlowEntry[]>([])
  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem(LEDGER_KEY)
        const parsed = raw ? JSON.parse(raw) : []
        setEntries(sinSemillas(Array.isArray(parsed) ? parsed : []))
      } catch {
        setEntries([])
      }
    }
    load()
    window.addEventListener(FINANCE_SYNCED_EVENT, load)
    window.addEventListener("storage", load)
    return () => {
      window.removeEventListener(FINANCE_SYNCED_EVENT, load)
      window.removeEventListener("storage", load)
    }
  }, [])
  return entries
}

// Producción hora por hora: vivía como overlay en EARNINGS (botón HOURLY);
// Miguel la consolidó aquí (2026-11-22) — un solo lugar. Mismos buckets y
// mismas cuentas que el overlay (buildHourBuckets de hourly-strip).
function HourlyCard({ trips, clock }: { trips: Trip[]; clock: Date }) {
  const currentHour = clock.getHours()
  const minutesElapsed = clock.getMinutes()
  const buckets = useMemo(() => buildHourBuckets(trips, currentHour), [trips, currentHour])
  const dayTotal = useMemo(() => buckets.reduce((s, b) => s + b.total, 0), [buckets])
  const totalTrips = useMemo(() => buckets.reduce((s, b) => s + b.trips, 0), [buckets])
  const max = Math.max(1, ...buckets.map((b) => b.total))
  const current = buckets[buckets.length - 1]
  return (
    <div className="rounded-[20px] p-4" style={{ background: T.n0, border: "1px solid var(--n1-n-7)" }}>
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] tracking-[0.18em] font-bold" style={GOLD_TEXT}>
          HOURLY
        </h3>
        <span className="font-mono-jet text-[10px] text-neutral-400">
          {clock.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-3">
        <div>
          <p className="text-[8px] text-neutral-400 uppercase tracking-widest">
            {current ? `NOW · ${hourRangeLabel(current.hour)}` : "TOTAL"}
          </p>
          <p className="font-mono-jet text-[20px] font-black mt-0.5" style={GOLD_TEXT}>
            {money(current ? current.total : dayTotal)}
          </p>
        </div>
        <div>
          <p className="text-[8px] text-neutral-400 uppercase tracking-widest">DAY TOTAL</p>
          <p className="font-mono-jet text-[20px] font-black mt-0.5 text-[var(--n1-pos-3)]">{money(dayTotal)}</p>
        </div>
        <div>
          <p className="text-[8px] text-neutral-400 uppercase tracking-widest">ELAPSED</p>
          <p className="font-mono-jet text-[20px] font-black mt-0.5 text-white">{minutesElapsed} min</p>
        </div>
      </div>

      <div className="mt-3 space-y-0.5">
        {buckets.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-neutral-500">No trips recorded for this day.</p>
        ) : (
          buckets.map((b) => {
            const active = b.hour === currentHour
            return (
              <div key={b.hour} className={`flex items-center gap-3 px-2 py-1.5 rounded-lg ${active ? "bg-[var(--n1-accent-soft)]/10" : ""}`}>
                <span className="w-[86px] shrink-0 font-mono-jet text-[12px] font-semibold text-neutral-300">
                  {hourRangeLabel(b.hour)}
                </span>
                <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-neutral-800">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(0, Math.round((b.total / max) * 100))}%`,
                      background: active ? T.accentSoft : T.pos3,
                    }}
                  />
                </div>
                <span className="w-14 shrink-0 text-right text-[11px] font-semibold text-neutral-500">
                  {b.trips} trip{b.trips === 1 ? "" : "s"}
                </span>
                <span className="w-[78px] shrink-0 text-right font-mono-jet text-[14px] font-extrabold text-white">
                  {money(b.total)}
                </span>
              </div>
            )
          })
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--n1-n-7)] mt-3 pt-3">
        <span className="text-[11px] font-bold tracking-wide text-neutral-400">
          TOTAL · {totalTrips} trip{totalTrips === 1 ? "" : "s"}
        </span>
        <span className="font-mono-jet text-[16px] font-black text-[var(--n1-pos-3)]">{money(dayTotal)}</span>
      </div>
    </div>
  )
}

type CoachType = "gold" | "hot" | "warm" | "good" | "purple" | "cold" | "warn" | "neutral"

const COACH_STYLE: Record<CoachType, string> = {
  gold: "bg-[var(--n1-v-1a1600)] border border-[var(--n1-v-2a2200)] border-l-[var(--n1-accent-soft)]",
  hot: "bg-[var(--n1-v-1a0800)] border border-[var(--n1-v-2a1000)] border-l-[var(--n1-v-fb923c)]",
  warm: "bg-[var(--n1-v-1a1200)] border border-[var(--n1-v-2a1e00)] border-l-[var(--n1-warn-3)]",
  good: "bg-[var(--n1-v-052e16)] border border-[var(--n1-v-166534)] border-l-[var(--n1-pos-3)]",
  purple: "bg-[var(--n1-v-1a1625)] border border-[var(--n1-violet-bg)] border-l-[var(--n1-violet)]",
  cold: "bg-[var(--n1-v-0a0a14)] border border-[var(--n1-v-1a1a2a)] border-l-[var(--n1-v-60a5fa)]",
  warn: "bg-[var(--n1-v-1a0f00)] border border-[var(--n1-v-2a1800)] border-l-[var(--n1-v-f59e0b)]",
  neutral: "bg-[var(--n1-v-141414)] border border-[var(--n1-v-2e2e2e)] border-l-[var(--n1-gray-line)]",
}

export function V1DashScreen({
  trips,
  expenses,
  shift,
  onGoData,
}: {
  trips: Trip[]
  expenses: Expense[]
  shift: ShiftApi
  onGoData: () => void
}) {
  const [dailyGoal] = useState<number>(() => loadDailyGoal())

  // Reloj y estado del turno vienen del turno unificado (el mismo que HOY).
  const clock = shift.now
  const {
    shiftActive,
    clockIn,
    lastShift,
    isOnBreak,
    activeHoursDecimal,
    shiftMiles,
    hourlyGoal,
    setHourlyGoal,
    gps,
    onStart,
    onBreak,
    onEnd,
    onRefreshGps,
  } = shift

  const todayKey = localDateKey(clock)
  const monthKey = `${clock.getFullYear()}-${String(clock.getMonth() + 1).padStart(2, "0")}`
  const utcToday = clock.toISOString().slice(0, 10) // v1 usa fecha UTC aquí, intacto

  const v1Trips = useMemo(() => trips.map((t) => toV1Trip(t, todayKey)), [trips, todayKey])
  const v1Expenses = useMemo(() => expenses.map(toV1Expense), [expenses])
  const tripKeys = useMemo(() => trips.map((t) => tripDateOf(t)), [trips])

  const todayTrips = useMemo(
    () => v1Trips.filter((t) => t.datetime.slice(0, 10) === todayKey),
    [v1Trips, todayKey],
  )

  // Ventana del turno (Miguel, 2026-11-22): arrancar un NEW SHIFT abre un
  // "día nuevo" para los contadores del turno — el número grande, el
  // conteo, el desglose fare/tips/tolls, el anillo de meta y el numerador
  // del $/HR cuentan SOLO los viajes sellados desde el inicio del turno.
  // Turno activo: [clockIn, ahora). Turno cerrado: se sigue enseñando la
  // ventana de ESE turno [clockIn, clockOut] hasta que arranque el
  // próximo — el reset pasa en el START, no en el END. Sin ningún turno
  // en el historial: el día calendario de siempre. Es solo una ventana de
  // conteo: los viajes, el registro de peajes y los bills no se tocan,
  // así que nada se pierde ni se duplica. Un viaje tecleado tarde pero
  // sellado ANTES del inicio del turno NO cuenta en estos contadores.
  // Precisión: los sellos de viajes y pasadas tienen granularidad de
  // MINUTO (HH:MM), así que la ventana se redondea al minuto — el inicio
  // baja al minuto del clock-in y el fin sube al final del minuto del
  // clock-out; lo sellado en el mismo minuto en que arrancó (o cerró) el
  // turno cuenta como del turno, porque con ese sello no se puede
  // distinguir nada más fino.
  const shiftWindow = useMemo<ShiftWindow | null>(() => {
    const floorMin = (ms: number) => Math.floor(ms / 60_000) * 60_000
    if (shiftActive && clockIn != null) return { start: floorMin(clockIn), end: null }
    if (lastShift) return { start: floorMin(lastShift.clockIn), end: floorMin(lastShift.clockOut) + 59_999 }
    return null
  }, [shiftActive, clockIn, lastShift])

  const shiftTrips = useMemo(() => {
    if (!shiftWindow) return todayTrips
    return v1Trips.filter((t) => {
      const ts = new Date(t.datetime).getTime()
      return Number.isFinite(ts) && ts >= shiftWindow.start && (shiftWindow.end == null || ts <= shiftWindow.end)
    })
  }, [v1Trips, todayTrips, shiftWindow])

  // "Lo ganado" del tablero = lo ganado del turno (ventana de arriba).
  const grossToday = useMemo(
    () => shiftTrips.reduce((s, t) => s + t.earnings + t.tips + t.extraCash + t.toll, 0),
    [shiftTrips],
  )
  const shiftTolls = useMemo(() => shiftTrips.reduce((s, t) => s + (t.toll || 0), 0), [shiftTrips])
  const todayRawTrips = useMemo(
    () => trips.filter((_, i) => tripKeys[i] === todayKey),
    [trips, tripKeys, todayKey],
  )

  // Línea de dinero del día (Miguel, 2026-11-22): salidas proyectadas de
  // HOY según la MISMA matemática de Proyecciones (buildForecast con los
  // mismos insumos compartidos: recurrentes, overrides, checks, bills y
  // provisionales). Sin feed del banco aquí: bankTxs va vacío, igual que
  // Proyecciones cuando el feed no responde (bankOk=false). Los saldos NO
  // entran: esto es solo salidas proyectadas vs lo ganado hoy.
  const { schedules, overrides, dismissed, checkedRows } = useForecastInputs()
  const forecastBills = useForecastBills()
  const forecastShots = useForecastShots([])
  const ledgerEntries = useLedgerEntries()
  const moneyLine = useMemo(() => {
    const fc = buildForecast({
      startBalance: 0,
      entries: ledgerEntries,
      schedules,
      dues: [],
      balances: {},
      bankTxs: [],
      shots: forecastShots,
      today: forecastTodayKey(),
      horizonDays: 30,
      dismissedPaid: dismissed,
      overrides,
      bills: forecastBills,
      checkedRows,
    })
    const outOf = (lines: ForecastLine[]) =>
      Math.round(lines.reduce((s, l) => s + (!l.checked && l.amount < 0 ? -l.amount : 0), 0) * 100) / 100
    const todayDay = fc.days.find((d) => d.date === fc.today)
    const todayOut = todayDay ? outOf(todayDay.lines) : 0
    let next: { date: string; amount: number } | null = null
    for (const d of fc.days) {
      if (d.date <= fc.today) continue
      const amt = outOf(d.lines)
      if (amt > 0) {
        next = { date: d.date, amount: amt }
        break
      }
    }
    return { todayOut, next }
  }, [ledgerEntries, schedules, overrides, dismissed, checkedRows, forecastBills, forecastShots])
  const nextOutLabel = useMemo(() => {
    if (!moneyLine.next) return null
    const d = new Date(`${moneyLine.next.date}T12:00:00`)
    const wd = d.toLocaleDateString(appLocale(), { weekday: "short" }).replace(/\./g, "")
    return `${wd} ${d.getDate()}`
  }, [moneyLine.next])

  // $/HR — la cuenta vive en components/copiloto/per-hour.ts (fuente
  // única compartida con el chip de TODAY, 2026-11-24). Mismos insumos
  // y misma fórmula de siempre: gross del turno ÷ horas activas, con
  // fallback por lapso de viajes del turno.
  const perHour = useMemo(
    () => perHourOf(grossToday, activeHoursDecimal, shiftTrips, Date.now()),
    [grossToday, activeHoursDecimal, shiftTrips],
  )

  const goalPct = Math.min((grossToday / dailyGoal) * 100, 100)
  const remaining = Math.max(dailyGoal - grossToday, 0)
  const eta = perHour <= 0 || grossToday >= dailyGoal ? null : new Date(Date.now() + (remaining / perHour) * 36e5)

  const expensesToday = useMemo(
    () =>
      v1Expenses
        .filter((p) => (p.dueDate || p.createdAt || "").slice(0, 10) === utcToday)
        .reduce((s, q) => s + q.amount, 0),
    [v1Expenses, utcToday],
  )
  const expensesTodayCount = useMemo(
    () => v1Expenses.filter((p) => (p.dueDate || p.createdAt || "").slice(0, 10) === utcToday).length,
    [v1Expenses, utcToday],
  )
  const netToday = grossToday - expensesToday

  // Semana (lunes a hoy), como v1
  const weeklyTotal = useMemo(() => {
    const te = new Date(clock)
    const me = (te.getDay() + 6) % 7
    te.setDate(te.getDate() - me)
    const mondayKey = localDateKey(te)
    let s = 0
    trips.forEach((t, i) => {
      const k = tripKeys[i]
      if (k >= mondayKey && k <= todayKey) s += grossOf(t)
    })
    return s
  }, [trips, tripKeys, clock, todayKey])

  // Mes: INCOME con los viajes reales del mes (v1 filtraba solo los de hoy;
  // se usa el mes real porque la tarjeta dice "October 2026").
  const earnMonth = useMemo(() => {
    let s = 0
    trips.forEach((t, i) => {
      if (tripKeys[i].startsWith(monthKey)) s += grossOf(t)
    })
    return s
  }, [trips, tripKeys, monthKey])
  const expMonth = useMemo(
    () =>
      v1Expenses
        .filter((p) => (p.dueDate || p.createdAt || "").startsWith(monthKey) && p.frequency !== "monthly" && p.frequency !== "weekly")
        .reduce((s, q) => s + q.amount, 0),
    [v1Expenses, monthKey],
  )
  const monthGoal = dailyGoal * 4.33
  const monthPct = monthGoal > 0 ? Math.min((earnMonth / monthGoal) * 100, 100) : 0
  const daysInMonth = new Date(clock.getFullYear(), clock.getMonth() + 1, 0).getDate()
  const onTrack = earnMonth >= monthGoal * (clock.getDate() / daysInMonth) * 0.85

  // Mensaje coach (lógica v1 intacta)
  const coach = useMemo(() => {
    const p = clock.getHours()
    const q = clock.getDay()
    const wd = q >= 1 && q <= 5
    if (grossToday >= dailyGoal)
      return { emoji: "🏆", text: `Goal $${dailyGoal} reached. Exceptional shift!`, type: "gold" as CoachType }
    if (perHour > 0) {
      if (perHour < 60)
        return {
          emoji: "🚨",
          text: `Your rate of $${perHour.toFixed(0)}/hr is below your healthy zone (minimum $60/hr). Consider repositioning — check the high-demand zones below.`,
          type: "warn" as CoachType,
        }
      if (perHour < 70)
        return {
          emoji: "📊",
          text: `Running $${perHour.toFixed(0)}/hr — acceptable pace, but room to improve. Stay in active zones and catch the peaks.`,
          type: "warm" as CoachType,
        }
      if (perHour < 90)
        return {
          emoji: "💪",
          text: `Strong pace — $${perHour.toFixed(0)}/hr. You're in the sweet spot. Keep it up and make every opportunity count.`,
          type: "good" as CoachType,
        }
      return {
        emoji: "🚀",
        text: `Exceptional pace — $${perHour.toFixed(0)}/hr. Top-tier shift. Don't stop.`,
        type: "gold" as CoachType,
      }
    }
    if (wd && p >= 7 && p < 9)
      return { emoji: "🔥", text: "Morning rush — Midtown, Queens→Manhattan, Penn Station. Get moving.", type: "hot" as CoachType }
    if (p >= 12 && p < 14)
      return { emoji: "🍽", text: "Lunch surge — Midtown, Financial District (FiDi), Brooklyn Heights. Quick short trips.", type: "warm" as CoachType }
    if (wd && p >= 17 && p < 20)
      return { emoji: "⚡", text: "Afternoon peak — best hour of the day. JFK/LGA also active. Push hard.", type: "hot" as CoachType }
    if (!wd && (p >= 22 || p < 2))
      return { emoji: "🌙", text: "Weekend night — LES, Williamsburg, Midtown. High surge potential.", type: "purple" as CoachType }
    if (p >= 2 && p < 6)
      return { emoji: "😴", text: "Dead zone 2–6 AM — very low demand. Rest or reposition.", type: "cold" as CoachType }
    if (wd && p >= 9 && p < 11)
      return { emoji: "📉", text: "Post-rush lull. Good time for a break or queuing at JFK/LGA.", type: "warn" as CoachType }
    return { emoji: "📍", text: "Start your shift to begin tracking your performance.", type: "neutral" as CoachType }
  }, [clock, grossToday, dailyGoal, perHour])

  const zones = useMemo(
    () => recommendZones(clock.getHours(), clock.getDay(), gps?.lat ?? null, gps?.lng ?? null),
    [clock, gps],
  )

  const greeting = clock.getHours() < 6 ? "Good evening" : clock.getHours() < 12 ? "Good morning" : clock.getHours() < 19 ? "Good afternoon" : "Good evening"
  const statusLabel = shiftActive ? (isOnBreak ? "ON BREAK" : "ON DUTY") : "OFF DUTY"
  const badgeStyle: CSSProperties =
    shiftActive && !isOnBreak
      ? { background: T.v052e16, borderColor: "#4ade8066", color: T.pos3 }
      : shiftActive && isOnBreak
        ? { background: T.v1c0d00, borderColor: "#f9731666", color: T.vF97316 }
        : { background: "#111", borderColor: T.v2a2a2a, color: T.v737373 }
  const dotClass = shiftActive && !isOnBreak ? "bg-[var(--n1-pos-3)] animate-pulse" : shiftActive && isOnBreak ? "bg-[var(--n1-v-f97316)] animate-pulse" : "bg-neutral-600"

  return (
    <div className="v1-dash h-full overflow-y-auto">
      <div className="px-3 pt-3 pb-6">
        <div className="space-y-5">
          {/* Encabezado */}
          <div>
            <h2 className="text-[24px] font-bold leading-tight">
              {greeting}, Miguel.
            </h2>
            <p className="font-mono-jet text-[11px] tracking-[0.18em] mt-1.5 uppercase" style={GOLD_TEXT}>
              {clock.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).toUpperCase()}
            </p>
            <p className="font-mono-jet text-[10px] text-neutral-400 mt-1">
              {clock.toLocaleTimeString()}
              {gps ? ` · ${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}` : " · Locating…"}
            </p>
          </div>

          {/* Tarjeta de turno */}
          <div
            className="rounded-[20px] px-4 pt-3.5 pb-3 overflow-hidden relative"
            style={{ background: T.n0, border: "1px solid var(--n1-n-7)", boxShadow: "0 0 0 1px var(--n1-v-1a1200) inset" }}
          >
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: T.vD97706 }} />
            <div className="flex items-center justify-between">
              <p className="font-mono-jet text-[10px] text-neutral-400">
                {clock.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                {" · "}
                {clock.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
              </p>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] tracking-[0.12em] font-bold" style={badgeStyle}>
                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                {statusLabel}
              </span>
            </div>
            <div className="mt-2">
              <p className="font-mono-jet text-[11px] text-neutral-400">
                {gps ? `${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}` : "GPS inactive"}
                {gps?.acc ? ` · ±${Math.round(gps.acc)}m` : ""}
              </p>
            </div>
            <p className="font-mono-jet text-[32px] font-black mt-2 tracking-tight" style={GOLD_TEXT}>
              ${grossToday.toFixed(2)}
            </p>
            <p className="font-mono-jet text-[10px] text-neutral-400 mt-0.5">
              {shiftTrips.length} {shiftTrips.length === 1 ? "trip" : "trips"} · fare + tips + tolls
            </p>
            <div className="mt-3 h-px" style={{ background: T.n7 }} />
            <div className="mt-2.5 flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${shiftActive && !isOnBreak ? "bg-[var(--n1-pos-3)]" : shiftActive && isOnBreak ? "bg-[var(--n1-v-f97316)]" : "bg-neutral-700"}`} />
              <span className={`text-[10px] font-mono-jet ${shiftActive && !isOnBreak ? "text-[var(--n1-pos-3)]" : shiftActive && isOnBreak ? "text-[var(--n1-v-f97316)]" : "text-neutral-400"}`}>
                {shiftActive ? (isOnBreak ? "On break" : "On duty") : "Shift ended"}
              </span>
              <button
                onClick={onRefreshGps}
                className="ml-auto text-[9px] text-neutral-400 font-mono-jet flex items-center gap-1 active:opacity-60"
                title="Tap to refresh GPS"
              >
                <span className={`w-1 h-1 rounded-full ${gps ? "bg-[var(--n1-pos-3)]" : "bg-neutral-600"}`} />
                GPS {gps ? "active" : "inactive"} ↻
              </button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(["START", "BREAK", "END"] as const).map((p) => {
                const activeBtn = (p === "START" && shiftActive && !isOnBreak) || (p === "BREAK" && isOnBreak) || (p === "END" && !shiftActive)
                const disabled = p === "BREAK" && !shiftActive
                return (
                  <button
                    key={p}
                    onClick={() => (p === "START" ? onStart() : p === "BREAK" ? onBreak() : onEnd())}
                    disabled={disabled}
                    className="h-[38px] rounded-full border text-[11px] tracking-[0.12em] font-bold transition-all"
                    style={
                      disabled
                        ? { background: T.v0a0a0a, border: "1px solid var(--n1-n-5)", color: "#444" }
                        : activeBtn
                          ? { background: T.accentDim, border: "1px solid var(--n1-accent-dim)", color: "#000" }
                          : { background: "transparent", border: "1px solid #d9b64f99", color: T.accentSoft }
                    }
                  >
                    {p === "BREAK" ? (isOnBreak ? "RESUME" : "BREAK") : p === "END" ? "END SHIFT" : "START"}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Línea de dinero del día: lo que sale hoy (Proyecciones) vs lo que llevas */}
          <div
            className="flex items-center justify-between gap-2 rounded-[20px] px-4 py-3"
            style={{ background: T.n0, border: "1px solid var(--n1-n-7)" }}
          >
            {moneyLine.todayOut > 0 ? (
              <>
                <p className="font-mono-jet text-[11px] font-bold text-neutral-300 whitespace-nowrap">
                  Going out today <span className="text-[var(--n1-neg-4)]">${moneyLine.todayOut.toFixed(2)}</span>
                </p>
                <p className="font-mono-jet text-[11px] text-neutral-400 whitespace-nowrap">
                  Llevas <span className="text-neutral-200">${grossToday.toFixed(2)}</span>
                  {grossToday < moneyLine.todayOut ? (
                    <>
                      {" · Te faltan "}
                      <span className="font-bold text-[var(--n1-warn-3)]">${(moneyLine.todayOut - grossToday).toFixed(2)}</span>
                    </>
                  ) : (
                    <>
                      {" · "}
                      <span className="font-bold text-[var(--n1-pos-3)]">Already covered ✓</span>
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="font-mono-jet text-[11px] font-bold text-neutral-300 whitespace-nowrap">{txApp("Nothing going out today")}</p>
                {moneyLine.next ? (
                  <p className="font-mono-jet text-[11px] text-neutral-400 whitespace-nowrap">
                    {txApp("Next payment out")}: {nextOutLabel} ·{" "}
                    <span className="text-neutral-200">${moneyLine.next.amount.toFixed(2)}</span>
                  </p>
                ) : null}
              </>
            )}
          </div>

          {/* $/HR NOW */}
          <div className="rounded-[20px] p-4 space-y-4" style={{ background: T.n0, border: "1px solid var(--n1-n-7)" }}>
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] tracking-[0.18em] font-bold" style={GOLD_TEXT}>
                $/HR NOW
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] font-bold tracking-[0.12em]" style={badgeStyle}>
                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                {statusLabel}
              </span>
            </div>

            <Gauge perHourGross={perHour} goal={hourlyGoal} />

            <div className="flex items-center gap-4 bg-[var(--n1-n-00)] border border-[var(--n1-n-5)] rounded-2xl p-3.5">
              <GoalRing grossToday={grossToday} todayGoal={dailyGoal} goalPct={goalPct} />
              <div className="flex-1 min-w-0">
                <p className="text-[8px] text-neutral-400 uppercase tracking-widest">EARNED TODAY</p>
                <p
                  className="font-mono-jet text-[24px] font-black leading-none mt-0.5"
                  style={{ color: goalPct >= 100 ? T.pos3 : goalPct >= 70 ? T.accentSoft : T.accentDim }}
                >
                  ${grossToday.toFixed(2)}
                </p>
                <div className="grid grid-cols-2 gap-x-3 mt-2">
                  <div>
                    <p className="text-[8px] text-neutral-400 uppercase">Remaining</p>
                    <p className="font-mono-jet text-[14px] font-bold text-neutral-300">${remaining.toFixed(0)}</p>
                  </div>
                  <div>
                    <p className="text-[8px] text-neutral-400 uppercase">$/Hour</p>
                    <p className={`font-mono-jet text-[14px] font-bold ${perHour >= 80 ? "text-[var(--n1-pos-3)]" : perHour >= 60 ? "text-[var(--n1-accent-soft)]" : "text-neutral-400"}`}>
                      {perHour > 0 ? `$${perHour.toFixed(2)}` : "—"}
                    </p>
                  </div>
                </div>
                {eta && grossToday < dailyGoal && (
                  <p className="text-[9px] text-[var(--n1-pos-3)] font-semibold mt-1.5">
                    ✓ Goal ~ {eta.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </p>
                )}
                {grossToday >= dailyGoal && (
                  <p className="text-[9px] text-[var(--n1-pos-3)] font-semibold mt-1.5">
                    🏆 Daily goal ${dailyGoal} reached!
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl p-3.5" style={{ background: T.n00, border: "1px solid var(--n1-v-1e1400)" }}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-neutral-400">Gross hourly rate target</span>
                <span className="font-mono-jet text-[20px] font-black" style={GOLD_TEXT}>
                  ${hourlyGoal}/h
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                step={1}
                value={hourlyGoal}
                onChange={(p) => setHourlyGoal(parseInt(p.target.value))}
                className="w-full mt-3"
              />
              <div className="flex justify-between mt-1">
                <span className="text-[10px] font-mono-jet text-neutral-400">$50</span>
                <span className="text-[10px] font-mono-jet text-neutral-400">$100</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["THIS SHIFT", grossToday > 0 ? `$${grossToday.toFixed(2)}` : "—", grossToday > 0 ? T.accentSoft : T.grayLine],
                  ["ACTIVE HRS", activeHoursDecimal > 0 ? `${activeHoursDecimal.toFixed(1)}h` : "—", activeHoursDecimal > 0 ? T.accentSoft : T.grayLine],
                  ["DAILY GOAL", `${goalPct.toFixed(0)}%`, goalPct >= 100 ? T.pos3 : goalPct >= 70 ? T.accentSoft : T.v9ca3af],
                ] as Array<[string, string, string]>
              ).map(([p, q, c2]) => (
                <div key={p} className="rounded-xl p-3" style={{ background: T.n00, border: `1px solid ${c2}22` }}>
                  <p className="text-[9px] tracking-[0.14em] text-neutral-400">{p}</p>
                  <p className="font-mono-jet text-[15px] font-black mt-1" style={{ color: c2 }}>
                    {q}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-xl px-4 py-3" style={{ background: T.n00, border: "1px solid var(--n1-v-1a1e1a)" }}>
              <div>
                <p className="text-[9px] tracking-[0.18em] text-neutral-300 font-bold uppercase">Odometer · This Shift</p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="font-mono-jet text-[26px] font-black text-[var(--n1-accent-soft)]">{shiftMiles.toFixed(1)}</span>
                  <span className="text-[11px] text-neutral-400 font-semibold">mi</span>
                </div>
                <p className="text-[9px] text-neutral-400 mt-0.5">{gps ? "● GPS tracking" : "○ GPS inactive"}</p>
              </div>
              <div className="text-right">
                <p className="text-[9px] tracking-[0.18em] text-neutral-300 font-bold uppercase">IRS Deduction</p>
                <p className="font-mono-jet text-[20px] font-black text-[var(--n1-pos-3)] mt-1">${(shiftMiles * IRS_RATE).toFixed(2)}</p>
                <p className="text-[9px] text-neutral-400 mt-0.5">${IRS_RATE.toFixed(2)}/mi · 2025 rate</p>
              </div>
            </div>

            <div className={`rounded-xl p-3.5 border-l-[3px] ${COACH_STYLE[coach.type] ?? COACH_STYLE.neutral}`}>
              <div className="flex items-start gap-2">
                <span className="text-[16px] flex-shrink-0 mt-0.5">{coach.emoji}</span>
                <p className="text-[11px] leading-[1.5] text-neutral-200">{coach.text}</p>
              </div>
              {perHour > 0 && grossToday < dailyGoal && (
                <p className="text-[10px] font-mono-jet text-neutral-400 mt-2">
                  At this pace you need {(remaining / perHour).toFixed(1)}h more to reach ${dailyGoal}
                </p>
              )}
            </div>

            <ZonesCard zones={zones} clock={clock} hasGps={!!gps} />
            <WeekStrip todayTripCount={shiftTrips.length} grossToday={grossToday} weeklyTotal={weeklyTotal} />
            <EzpassSummaryCard trips={trips} todayKey={todayKey} shiftWindow={shiftWindow} />
          </div>

          <HourlyCard trips={todayRawTrips} clock={clock} />

          <MonthCard
            clock={clock}
            earnMonth={earnMonth}
            expMonth={expMonth}
            monthGoal={monthGoal}
            monthPct={monthPct}
            onTrack={onTrack}
          />

          <ShiftBreakdown
            todayTrips={shiftTrips}
            grossToday={grossToday}
            expensesToday={expensesToday}
            expensesTodayCount={expensesTodayCount}
            netToday={netToday}
            weeklyTotal={weeklyTotal}
            totalTollsToday={shiftTolls}
          />

          <button
            onClick={onGoData}
            className="mt-5 h-12 w-full rounded-2xl border border-[var(--n1-n-5)] bg-[var(--n1-v-0e0e0e)] text-[10px] font-black uppercase tracking-[0.18em] text-neutral-400"
          >
            📦 DATA · BACKUP / RESTORE →
          </button>
        </div>
      </div>
    </div>
  )
}
