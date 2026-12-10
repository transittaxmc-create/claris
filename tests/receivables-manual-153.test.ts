import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

// §153 — Earnings → PROYECCIONES solo con el botón (orden de Miguel, 2026-12-10).
// Montos de la foto de Miguel (12:57 EST): filas Receivable que sumaban
// WEEK IN +$932.93. Aquí se prueba el camino dato → cálculo → libro.

const store = new Map<string, string>()
;(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
}
;(globalThis as any).window = { dispatchEvent: () => true }

import { reconciliarCobrosAlLibro, leerLibroMayor } from "../components/copiloto/cash-flow-store.ts"
import { buildForecast } from "../components/copiloto/dinero-forecast.ts"

const trip = (platform: string, net: number, date = "2026-12-10") => ({
  id: `${platform}-${net}-${date}`,
  platform,
  earnings: net,
  extraCash: 0,
  tips: 0,
  toll: 0,
  platformFee: 0,
  pickup: "",
  dropoff: "",
  time: "10:00",
  status: "pending",
  raw: { datetime: `${date}T10:00` },
})

// Los viajes detrás de la foto: 5 Uber + Classic Ryde + Aventus + Eco Ride.
const tripsFoto = [
  trip("Uber", 107.81),
  trip("Classic Ryde", 81.9),
  trip("Uber", 65.17),
  trip("Aventus Ride", 167.92),
  trip("Uber", 197.95),
  trip("Eco Ride", 22.54),
  trip("Uber", 167.12),
  trip("Uber", 122.52),
] as any[]

test("§153 sin botón no hay pase: el único caller es el botón explícito", () => {
  const reg = readFileSync("components/copiloto/register-screen.tsx", "utf8")
  const calls = reg.match(/reconciliarCobrosAlLibro\(/g) || []
  assert.equal(calls.length, 1, "un solo pase, el del botón")
  assert.match(reg, /reconciliarCobrosAlLibro\(trips, selectedDate, \{ explicit: true \}\)/)
  assert.doesNotMatch(reg, /fechasReconciliacionAuto|limpiarCobrosSinViajes/)
  assert.doesNotMatch(reg, /useEffect\(\(\) => \{\s*const today = localDateKey/)
})

test("§153 el botón es visible en Earnings y ya no vive en el menú ⋯", () => {
  const reg = readFileSync("components/copiloto/register-screen.tsx", "utf8")
  assert.match(reg, /Update receivables → Projections · \{selectedDate\}/)
  assert.match(reg, /Nothing goes to Projections until you tap this button\./)
  assert.equal((reg.match(/onClick=\{reconciliarHaciaDinero\}/g) || []).length, 1)
})

test("§153 apretar el botón: una fila por plataforma, total de la foto $932.93", () => {
  store.clear()
  const r = reconciliarCobrosAlLibro(tripsFoto, "2026-12-10", { explicit: true })
  assert.equal(r.platforms, 4)
  assert.equal(r.totalNet, 932.93)
  const cobros = leerLibroMayor().filter((e) => String(e.id).startsWith("claris:cobro:"))
  assert.equal(cobros.length, 4)
  const uber = cobros.find((e) => e.description === "Receivable · Uber")
  assert.equal(uber?.amount, 660.57) // 107.81+65.17+197.95+167.12+122.52
})

test("§153 apretar dos veces no duplica; corregir un viaje y reapretar actualiza", () => {
  const r2 = reconciliarCobrosAlLibro(tripsFoto, "2026-12-10", { explicit: true })
  assert.equal(r2.totalNet, 932.93)
  assert.equal(
    leerLibroMayor().filter((e) => String(e.id).startsWith("claris:cobro:")).length,
    4,
  )
  const corregidos = tripsFoto.map((t) =>
    t.id === "Uber-107.81-2026-12-10" ? { ...t, earnings: 100 } : t,
  )
  const r3 = reconciliarCobrosAlLibro(corregidos, "2026-12-10", { explicit: true })
  assert.equal(r3.totalNet, 925.12)
  const uber = leerLibroMayor().find((e) => e.description === "Receivable · Uber")
  assert.equal(uber?.amount, 652.76)
})

test("§153 fila vencida de otro día conserva su fecha de origen (From Dec 8)", () => {
  const entries = [
    {
      id: "claris:cobro:2026-12-08:uber",
      date: "2026-12-08",
      description: "Receivable · Uber",
      source: "trip",
      sourceLabel: "Receivable · Uber",
      type: "income",
      status: "projected",
      amount: 107.81,
      category: "Income",
    },
  ] as any[]
  const fc = buildForecast({
    today: "2026-12-10",
    horizonDays: 30,
    startBalance: 0,
    entries,
    schedules: [],
    bills: [],
    bankTxs: [],
    dismissedPaid: [],
    checkedRows: {},
  } as any)
  const line = fc.lines.find((l: any) => l.label === "Receivable · Uber")
  assert.ok(line)
  assert.equal(line.date, "2026-12-10") // sigue contando hoy
  assert.equal(line.originalDate, "2026-12-08") // y dice de dónde viene
  const foto = readFileSync("components/copiloto/proyeccion-foto1.tsx", "utf8")
  assert.match(foto, /from \$\{fmtFechaL\(line\.originalDate\)\} · pending/)
})

test("§153 la página de la foto ES Proyecciones (Foto 1, vista 1 en MONEY)", () => {
  const impl = readFileSync("components/copiloto/account-registers-impl.tsx", "utf8")
  assert.match(impl, /vista === 1 && \(\s*<ProyeccionFoto1/)
  const foto = readFileSync("components/copiloto/proyeccion-foto1.tsx", "utf8")
  assert.match(foto, /Va en la pestaña Proyecciones/)
  assert.match(foto, /WEEK IN/)
  assert.match(foto, /RECONCILED WITH THE BANK — RECORD ONLY/)
  // Las filas Receivable de Proyecciones salen de las entradas claris:cobro:*
  // del libro (status projected) vía buildForecast: mismo alimentador que
  // apaga el botón §153, no hay otro pase Earnings→Proyecciones.
  assert.match(foto, /claris:cobro:/)
})

test("§154 fecha de origen pequeña debajo del nombre, sin deformar la fila", () => {
  const foto = readFileSync("components/copiloto/proyeccion-foto1.tsx", "utf8")
  // La fecha va DEBAJO del nombre (label) y ANTES de la línea meta,
  // en letra pequeña (9.5, menor que el nombre y que los montos).
  const iLabel = foto.indexOf("{line.label}</span>")
  const iOrigen = foto.indexOf("{origenPendiente && (")
  const iMeta = foto.indexOf("{cat} · Bank $")
  assert.ok(iLabel > -1 && iOrigen > iLabel && iMeta > iOrigen, "fecha debajo del nombre")
  assert.match(foto, /\{origenPendiente && \(\s*<div style=\{\{ fontSize: 9\.5/)
  // No añade línea: en un cobro pendiente ocupa el sitio de la
  // plataforma repetida (ya va en el nombre) — mismo alto de fila.
  assert.match(foto, /tagOrigen && !\(esCobro && origenPendiente\)/)
  // Nombre largo completo: Classic Ryde / Aventus Ride se ajustan
  // solo lo necesario (11px) en vez de cortarse con puntos.
  assert.match(foto, /const labelFs = esCobro && line\.label\.length > 22 \? 11 : TYPE\.body/)
  assert.ok("Receivable · Classic Ryde".length > 22)
  assert.ok("Receivable · Aventus Ride".length > 22)
  assert.ok("Receivable · Uber".length <= 22)
  // Datos de la foto intactos: Classic Ryde +$81.90, Aventus +$167.92,
  // total $932.93 (probado arriba con el botón).
  const classic = tripsFoto.find((t: any) => t.platform === "Classic Ryde")
  const aventus = tripsFoto.find((t: any) => t.platform === "Aventus Ride")
  assert.equal(classic.earnings, 81.9)
  assert.equal(aventus.earnings, 167.92)
})
