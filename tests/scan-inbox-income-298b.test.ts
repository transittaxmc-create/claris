import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

// §298b — Miguel probó en su teléfono 2026-12-25 22:33 EST la foto
// real UberXL "Tomorrow at 1:30 PM" por "Photo received — Scan" y
// reportó: «no distingue la fecha ni nada ni produce las
// reservaciones como es». Causa: el buzón abría el escáner en GASTO
// (setScannerIncome(false)) y el lector de recibos no conoce fecha
// relativa ni recogida. Estos tests fijan el cableado completo.

const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
const dispatch = readFileSync(new URL("../components/copiloto/dispatch-scan.ts", import.meta.url), "utf8")

test("§298b la foto del buzón abre el escáner en INGRESO, nunca en gasto", () => {
  const inbox = app.slice(app.indexOf("pickupScanInboxFile(inboxIds[0])"))
  const handler = inbox.slice(0, inbox.indexOf("Photo received — Scan"))
  assert.match(handler, /setScannerIncome\(true\)/)
  assert.doesNotMatch(handler, /setScannerIncome\(false\)/)
})

test("§298b ambos lectores de viaje resuelven fecha relativa contra hoy NY", () => {
  // platform-income (§298) y dispatch/trip (§298b)
  const relative = route.match(/RELATIVE DATES/g) || []
  assert.equal(relative.length, 2)
  assert.match(route, /"Tomorrow" is the day AFTER/)
  assert.match(route, /NOT any "Be online by" time/)
  assert.match(route, /UberXL/)
})

test("§298b reserva futura no recibe toll detectado que infle el total impreso", () => {
  assert.match(scanner, /isFutureReservation/)
  assert.match(scanner, /!printedToll && !isFutureReservation/)
})

test("§298b dispatch conserva las paradas en orden (§296 vecino)", () => {
  assert.match(dispatch, /stops\?: string\[\]/)
  assert.match(dispatch, /next\.stops = scan\.stops/)
})
