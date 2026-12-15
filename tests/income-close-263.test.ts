import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { groupByPlatform, incomeCloseBreakdown } from "../components/copiloto/reconciliation.ts"
import { netOf, type Trip } from "../components/copiloto/types.ts"

/**
 * §263 (Miguel, 2026-12-14 11:10 EST, foto de Earnings): cierre del
 * ingreso totalizado — Fare + Tolls + Tips − Fees = Net exacto,
 * junto al NET del día y en cada grupo de plataforma.
 */

function trip(partial: Partial<Trip>): Trip {
  return {
    id: Math.random().toString(36).slice(2),
    platform: "Uber",
    isVoucher: false,
    earnings: 0,
    extraCash: 0,
    tips: 0,
    toll: 0,
    platformFee: 0,
    pickup: "",
    dropoff: "",
    time: "11:06",
    ref: "",
    status: "pending",
    ...partial,
  } as Trip
}

function squares(b: ReturnType<typeof incomeCloseBreakdown>) {
  const sum = Math.round((b.base + b.tollsReimbursed - b.tollsPaid + b.tips - b.fees) * 100) / 100
  assert.equal(sum, b.net, `Base ${b.base} + Tolls ${b.tolls} + Tips ${b.tips} − Fees ${b.fees} != Net ${b.net}`)
}

test("§263 caso real de hoy: Massapequa Uber Fare $52.21 + toll $7.46 = $59.67, sin contar el peaje dos veces", () => {
  // Como lo guardó el escáner §261/§262: earnings trae el total con el
  // toll dentro (regla Uber/Lyft) y la casilla toll lleva los $7.46.
  const t = trip({ platform: "Uber", earnings: 59.67, toll: 7.46, notes: "Tolls: $7.46 (toll plaza not shown in screenshot)" })
  assert.equal(netOf(t), 59.67)
  const b = incomeCloseBreakdown([t])
  assert.deepEqual(b, { base: 52.21, tolls: 7.46, tollsPaid: 0, tollsReimbursed: 7.46, tips: 0, fees: 0, net: 59.67, count: 1 })
  squares(b)
})

test("§263 día de la foto: 4 Uber NET $136.85 cuadran (fixture con los montos de su foto)", () => {
  const trips = [
    trip({ earnings: 59.67, toll: 7.46 }),
    trip({ earnings: 30.96 }),
    trip({ earnings: 15.7 }),
    trip({ earnings: 30.52 }),
  ]
  const b = incomeCloseBreakdown(trips)
  assert.equal(b.net, 136.85)
  assert.equal(b.tolls, 7.46)
  assert.equal(b.base, 129.39)
  squares(b)
  const [group] = groupByPlatform(trips)
  assert.equal(group.platform, "Uber")
  assert.deepEqual(group.breakdown, b)
})

test("§263 Uber con tip y toll separados: Fare $42.50 + Tolls $6.50 + Tips $8.00 = $57.00", () => {
  const t = trip({ earnings: 49, tips: 8, toll: 6.5 })
  const b = incomeCloseBreakdown([t])
  assert.deepEqual(b, { base: 42.5, tolls: 6.5, tollsPaid: 0, tollsReimbursed: 6.5, tips: 8, fees: 0, net: 57, count: 1 })
  squares(b)
})

test("§263/§277 voucher Classic Ryde con toll impreso reembolsado: Fare $59 + Tolls $7.46 − Tolls pagado $7.46 − Fees $2.95 = $56.05", () => {
  const t = trip({ platform: "Classic Ryde", isVoucher: true, earnings: 59, toll: 7.46, tollReimbursed: 7.46, platformFee: 2.95 })
  const b = incomeCloseBreakdown([t])
  assert.deepEqual(b, { base: 59, tolls: 0, tollsPaid: 7.46, tollsReimbursed: 7.46, tips: 0, fees: 2.95, net: 56.05, count: 1 })
  squares(b)
})

test("§263 viaje sin desglose separado cae entero en Fare y cuadra; extraCash va en Fare", () => {
  const b = incomeCloseBreakdown([
    trip({ platform: "Cash", earnings: 90, extraCash: 20 }),
    trip({ platform: "Lyft", earnings: 40, toll: 5, platformFee: 3 }),
  ])
  assert.equal(b.tolls, 5)
  assert.equal(b.fees, 3)
  assert.equal(b.net, 147)
  assert.equal(b.base, 145)
  squares(b)
})

test("§263 grupos por plataforma: cada grupo cuadra y la suma de grupos es el día", () => {
  const trips = [
    trip({ platform: "Uber", earnings: 59.67, toll: 7.46 }),
    trip({ platform: "Classic Ryde", earnings: 59, toll: 7.46, platformFee: 2.95 }),
    trip({ platform: "Uber", earnings: 30.96, tips: 5 }),
  ]
  const day = incomeCloseBreakdown(trips)
  squares(day)
  const groups = groupByPlatform(trips)
  for (const g of groups) squares(g.breakdown)
  const sum = (k: "base" | "tolls" | "tips" | "fees" | "net") =>
    Math.round(groups.reduce((s, g) => s + g.breakdown[k], 0) * 100) / 100
  assert.equal(sum("base"), day.base)
  assert.equal(sum("tolls"), day.tolls)
  assert.equal(sum("tips"), day.tips)
  assert.equal(sum("fees"), day.fees)
  assert.equal(sum("net"), day.net)
})

test("§263 día vacío: todo en cero, sin línea inventada", () => {
  assert.deepEqual(incomeCloseBreakdown([]), { base: 0, tolls: 0, tollsPaid: 0, tollsReimbursed: 0, tips: 0, fees: 0, net: 0, count: 0 })
})

test("§263 cableado: la línea vive junto al NET del día y en el grupo; el botón a Projections no se tocó", () => {
  const src = readFileSync(new URL("../components/copiloto/register-screen.tsx", import.meta.url), "utf8")
  assert.match(src, /Fare <span/)
  assert.doesNotMatch(src, /Base fee/)
  assert.match(src, /<CloseBreakdownLine breakdown=\{dayBreakdown\} \/>/)
  assert.match(src, /<CloseBreakdownLine breakdown=\{group\.breakdown\} \/>/)
  assert.match(src, /Update receivables → Projections/)
  assert.match(src, /Nothing goes to Projections until you tap this button\./)
})
