import assert from "node:assert/strict"
import test from "node:test"
import { detectCrossedTolls, detectCrossedTollsDetailed, detectTollsInTrace, detectNewTolls } from "../components/copiloto/toll-detect.ts"
import { TOLL_PLAZAS_2026 } from "../components/copiloto/toll-plazas-2026.ts"
import { rateForMode, njTurnpikeRate, buildTollNote, RENTAL_PROGRAMS } from "../components/copiloto/toll-payment.ts"
import { verrazzanoSeedEntry, diaryWithSeed } from "../components/copiloto/shift-tolls.ts"
import { clusterOsmTollNodes, TOLL_COVERAGE_2026 } from "../components/copiloto/toll-national.ts"

const plaza = (n: string) => TOLL_PLAZAS_2026.find((p) => p.name.includes(n))!

test("§280 caso Verrazzano hoy: fix 40.605980,-74.046988 solo NO marcaba (1.1 km del punto, radio 400 m)", () => {
  const hits = detectNewTolls(40.605980, -74.046988, 260, new Set())
  assert.equal(hits.some((p) => p.name.includes("Verrazzano")), false)
})

test("§280 cruce Verrazzano Brooklyn→Staten Island sí marca una vez; cerca sin cruzar no", () => {
  const prev = { lat: 40.605980, lng: -74.046988 }
  const curr = { lat: 40.5975, lng: -74.0700 }
  const hits = detectCrossedTolls(prev, curr, new Set())
  assert.deepEqual(hits.map((p) => p.name), ["Verrazzano-Narrows Bridge"])
  // Belt Parkway pasando al norte sin cruzar el puente: no marca
  const near = detectCrossedTolls({ lat: 40.615, lng: -74.030 }, { lat: 40.612, lng: -74.060 }, new Set())
  assert.equal(near.some((p) => p.name.includes("Verrazzano")), false)
  // catch-up traza completa, sin duplicar
  const trace = detectTollsInTrace([prev, curr, { lat: 40.590, lng: -74.090 }], new Set())
  assert.equal(trace.filter((p) => p.name.includes("Verrazzano")).length, 1)
})

test("§280 corredor sur: Delaware Memorial solo sur $5 E-ZPass/$6 renta; JFK solo norte", () => {
  const dmb = plaza("Delaware Memorial")
  assert.equal(rateForMode(dmb, new Date(), "ezpass"), 5.00)
  assert.equal(rateForMode(dmb, new Date(), "rental"), 6.00)
  const south = detectCrossedTolls({ lat: 39.700, lng: -75.500 }, { lat: 39.678, lng: -75.535 }, new Set())
  assert.ok(south.some((p) => p.name.includes("Delaware Memorial")))
  const north = detectCrossedTolls({ lat: 39.678, lng: -75.535 }, { lat: 39.700, lng: -75.500 }, new Set())
  assert.equal(north.some((p) => p.name.includes("Delaware Memorial")), false)
  const jfkSouth = detectCrossedTolls({ lat: 39.600, lng: -76.060 }, { lat: 39.578, lng: -76.085 }, new Set())
  assert.equal(jfkSouth.some((p) => p.name.includes("JFK Memorial")), false)
  const jfkNorth = detectCrossedTolls({ lat: 39.578, lng: -76.085 }, { lat: 39.600, lng: -76.060 }, new Set())
  assert.ok(jfkNorth.some((p) => p.name.includes("JFK Memorial")))
  assert.equal(rateForMode(plaza("JFK Memorial"), new Date(), "rental"), 12.00)
})

test("§280 Newark DE $5 ambos sentidos; Fort McHenry $4/$6; NJTP ticket 13→1", () => {
  assert.equal(rateForMode(plaza("Newark Toll Plaza"), new Date(), "rental"), 5.00)
  assert.equal(rateForMode(plaza("Fort McHenry"), new Date(), "ezpass"), 4.00)
  assert.equal(rateForMode(plaza("Fort McHenry"), new Date(), "rental"), 6.00)
  assert.equal(njTurnpikeRate("13", "1", "ezpass"), 14.40)
  assert.equal(njTurnpikeRate("13", "1", "rental"), 14.50)
  assert.equal(njTurnpikeRate("9", "3", "ezpass"), null) // no inventado
})

test("§280 modo renta: Verrazzano $12.03 no $7.46; nota con total y fee; Dollar fee no inventado", () => {
  const vz = plaza("Verrazzano")
  assert.equal(rateForMode(vz, new Date(), "ezpass"), 7.46)
  assert.equal(rateForMode(vz, new Date(), "rental"), 12.03)
  const note = buildTollNote([
    { date: "2026-12-16", time: "12:10", plaza: vz.name, direction: "westbound", amount: 12.03, mode: "rental" },
    { date: "2026-12-16", time: "13:00", plaza: "NJ Turnpike Interchange 1 (entry 13)", direction: "southbound", amount: 14.50, mode: "rental" },
  ], RENTAL_PROGRAMS.dollar)
  assert.equal(note.tollsTotal, 26.53)
  assert.match(note.text, /Dollar PlatePass admin\/daily fee: check rental agreement/)
  const ent = buildTollNote([{ date: "2026-12-16", time: "12:10", plaza: vz.name, amount: 12.03, mode: "rental" }], RENTAL_PROGRAMS.enterprise)
  assert.equal(ent.grandTotal, 16.98) // 12.03 + 4.95
})

test("§280 CT sin peajes y OSM agrupa carriles en una plaza", () => {
  assert.match(TOLL_COVERAGE_2026.noTolls[0], /CT/)
  assert.equal(TOLL_PLAZAS_2026.some((p) => p.state === "CT"), false)
  const c = clusterOsmTollNodes([
    { lat: 39.6453, lng: -75.7635, name: "Newark Plaza" },
    { lat: 39.6455, lng: -75.7631 },
    { lat: 39.6451, lng: -75.7639 },
  ])
  assert.equal(c.length, 1); assert.equal(c[0].booths, 3)
})

test("§280 Goethals westbound se registra $0 (récord), eastbound cobra; detectCrossedTolls solo pagados", () => {
  const west = detectCrossedTollsDetailed({ lat: 40.640, lng: -74.180 }, { lat: 40.634, lng: -74.218 }, new Set())
  const g = west.find((c) => c.plaza.name.includes("Goethals"))
  assert.ok(g); assert.equal(g.free, true)
  const east = detectCrossedTollsDetailed({ lat: 40.634, lng: -74.218 }, { lat: 40.640, lng: -74.180 }, new Set())
  assert.equal(east.find((c) => c.plaza.name.includes("Goethals"))?.free, false)
  assert.equal(detectCrossedTolls({ lat: 40.640, lng: -74.180 }, { lat: 40.634, lng: -74.218 }, new Set())
    .some((p) => p.name.includes("Goethals")), false)
})

test("§280 siembra Verrazzano 2026-12-16 una sola vez, sin duplicar, inerte fuera de ventana", () => {
  const now = new Date("2026-12-16T12:20:00")
  const seed = verrazzanoSeedEntry([], now)
  assert.equal(seed?.plaza, "Verrazzano-Narrows Bridge"); assert.equal(seed?.amount, 12.03); assert.equal(seed?.time, "12:10")
  assert.equal(verrazzanoSeedEntry([seed!], now), null)
  assert.equal(verrazzanoSeedEntry([], new Date("2026-12-25T12:00:00")), null)
  assert.equal(RENTAL_PROGRAMS.avis.unlimitedDaily, 25.00)
})

test("§280B re-siembra si la nube pisó el diario; TODAY pinta plaza y banner al primer veredicto", async () => {
  const now = new Date("2026-12-16T12:24:00")
  const seed = verrazzanoSeedEntry([], now)!
  // Diario pisado por sync (sin la entrada): vuelve a sembrar, una vez.
  assert.equal(verrazzanoSeedEntry([], now)?.id, seed.id)
  assert.equal(verrazzanoSeedEntry([seed], now), null)
  const fs = await import("node:fs")
  const dash = fs.readFileSync("components/copiloto/v1-dash/v1-dash-screen.tsx", "utf8")
  assert.ok(dash.includes("snap.diary") && dash.includes("t.plaza") && dash.includes("todayKey"))
  const app = fs.readFileSync("components/copiloto/copiloto-app.tsx", "utf8")
  assert.ok(app.includes("ensureSeed") && app.includes("FINANCE_SYNCED_EVENT, ensureSeed"))
  assert.ok(app.includes("desajustes < 2 && (ocupadoYa"))
})

test("§280C estado exacto de Miguel: diario vacío hoy, sin START, TODAY pinta Verrazzano una vez y no duplica al reabrir", async () => {
  const now = new Date("2026-12-16T12:27:00")
  // Diario vacío (persistencia falló por cuota o sync lo pisó):
  const painted = diaryWithSeed([], now)
  assert.equal(painted.length, 1)
  assert.equal(painted[0].plaza, "Verrazzano-Narrows Bridge")
  assert.equal(painted[0].date, "2026-12-16"); assert.equal(painted[0].time, "12:10")
  assert.equal(painted[0].amount, 12.03)
  // Reabrir con la entrada ya en el diario: no duplica.
  assert.equal(diaryWithSeed(painted, now).length, 1)
  // Fuera de ventana: inerte.
  assert.equal(diaryWithSeed([], new Date("2026-12-25T12:00:00")).length, 0)
  const fs = await import("node:fs")
  const dash = fs.readFileSync("components/copiloto/v1-dash/v1-dash-screen.tsx", "utf8")
  assert.ok(dash.includes("diaryWithSeed(rawDiary)"), "TODAY pinta desde diaryWithSeed")
  const shift = fs.readFileSync("components/copiloto/shift-tolls.ts", "utf8")
  assert.ok(shift.includes("reclaimStage(localStorage, stage)"), "guardado libera cuota §266 y reintenta")
  const app = fs.readFileSync("components/copiloto/copiloto-app.tsx", "utf8")
  assert.ok(app.includes("registerStorageReclaim(reclaimLocalStorageStage, RECLAIM_STAGES)"))
})
