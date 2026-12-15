import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { detectRouteTollsFromGeometry, placeDetectedRouteTolls, suggestRouteToll } from "../components/copiloto/toll-detect.ts"
import { applyRouteTollAddition, mergeTollNote } from "../components/copiloto/platform-income.ts"
import { sumMoneyLines } from "../components/copiloto/money-text.ts"

// §272 (Miguel, 2026-12-15 11:46 EST): «si no lo puse y lo detectó, que
// lo ponga». Sin toll en el documento y ruta con toll → línea puesta,
// marcada detectada por ruta y contada. Ruta sin toll → nada. Toll del
// documento o manual → manda ese, sin duplicar.
const when = new Date("2026-12-15T10:00:00")

test("sin toll en documento, ruta Manhattan→Queens: línea detectada puesta y contada", () => {
  const detected = suggestRouteToll("525 E 68th St, Manhattan, NY", "85-52 151st St, Jamaica, Queens, NY", when)
  assert.ok(detected)
  const lines = [{ id: "a", label: "Charges", kind: "base_fare", amount: 50 }]
  const placed = placeDetectedRouteTolls(lines, [{ ...detected!, source: "route zones + 2026 E-ZPass rate table (estimate)" }])
  assert.equal(placed.added.length, 1)
  assert.equal(placed.added[0].label, "Queens Midtown Tunnel")
  assert.equal(placed.added[0].amount, 7.46)
  assert.match(placed.added[0].note ?? "", /Detected from route/)
  assert.equal(sumMoneyLines(placed.lineItems), 57.46)
  // Plaza en notas, contada una sola vez.
  assert.equal(mergeTollNote("", placed.lineItems as never), "Tolls: Queens Midtown Tunnel $7.46")
  // §277: el neto BAJA por el toll pagado (plataforma base, no Uber/Lyft).
  const totals = applyRouteTollAddition(
    { platform: "aventus_ride", lineItems: lines, grossAmount: 50, netAmount: 50, displayedTotal: 50 } as never,
    detected!,
  )
  assert.equal(totals.displayedTotal, 42.54)
  assert.equal(totals.amountDelta, -7.46)
})

test("ruta sin toll confiable: no pone nada", () => {
  assert.equal(suggestRouteToll("Astoria, Queens, NY", "Flushing, Queens, NY", when), null)
  const lines = [{ id: "a", label: "Charges", kind: "base_fare", amount: 24 }]
  const placed = placeDetectedRouteTolls(lines, [])
  assert.equal(placed.added.length, 0)
  assert.deepEqual(placed.lineItems, lines)
  assert.equal(sumMoneyLines(placed.lineItems), 24)
})

test("toll manual o del documento manda: no duplica", () => {
  const detected = [{ plazaName: "Queens Midtown Tunnel", amount: 7.46, source: "route" }]
  const manual = [
    { id: "a", label: "Charges", kind: "base_fare", amount: 50 },
    { id: "b", label: "Toll", kind: "toll", amount: 7.46 },
  ]
  const placed = placeDetectedRouteTolls(manual, detected)
  assert.equal(placed.added.length, 0)
  assert.equal(placed.lineItems.filter((l) => l.kind === "toll").length, 1)
  assert.equal(sumMoneyLines(placed.lineItems), 57.46)
})

test("toll incompleto en cero se completa con el detectado, sin duplicar", () => {
  const lines = [
    { id: "a", label: "Charges", kind: "base_fare", amount: 50 },
    { id: "b", label: "Toll", kind: "toll", amount: 0 },
  ]
  const placed = placeDetectedRouteTolls(lines, [{ plazaName: "Queens Midtown Tunnel", amount: 7.46, source: "route" }])
  assert.equal(placed.lineItems.filter((l) => l.kind === "toll").length, 1)
  assert.equal(sumMoneyLines(placed.lineItems), 57.46)
})

test("geometría TomTom que cruza la plaza detecta el toll con su tarifa E-ZPass", () => {
  // Puntos a ambos lados del Queens Midtown Tunnel (40.744,-73.972 aprox).
  const geometry = [
    { lat: 40.752, lng: -73.985 },
    { lat: 40.744, lng: -73.972 },
    { lat: 40.738, lng: -73.955 },
  ]
  const found = detectRouteTollsFromGeometry(geometry, when)
  assert.ok(found.some((t) => t.plazaName === "Queens Midtown Tunnel" && t.amount === 7.46))
  // Geometría lejos de todo peaje: nada.
  assert.equal(detectRouteTollsFromGeometry([{ lat: 40.77, lng: -73.81 }, { lat: 40.76, lng: -73.83 }], when).length, 0)
})

test("scanner coloca solo, marcado, editable/borrable; ya no pregunta sí/no", () => {
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.ok(scanner.includes("Detected from route"), "banner visible de detectado por ruta")
  assert.ok(scanner.includes("placeDetectedRouteTolls"), "coloca la línea detectada")
  assert.ok(scanner.includes("detectRouteTollsFromGeometry"), "usa la ruta TomTom ya conectada")
  assert.ok(!scanner.includes("Add the toll?"), "ya no pregunta: lo pone y Miguel corrige/borra")
  assert.ok(scanner.includes("Remove detected toll"), "Miguel puede borrarlo antes de guardar")
})

test("nota describe la plaza cruzada; sin plaza en documento se declara, nunca se inventa", () => {
  // Detectado por ruta: la plaza detectada va en la nota con su monto.
  const placed = placeDetectedRouteTolls(
    [{ id: "a", label: "Charges", kind: "base_fare", amount: 50 }],
    [{ plazaName: "Queens Midtown Tunnel", amount: 7.46, source: "TomTom route" }],
  )
  assert.equal(mergeTollNote("", placed.lineItems as never), "Tolls: Queens Midtown Tunnel $7.46")
  // Toll del documento sin plaza visible: se declara en inglés.
  const doc = [
    { id: "a", label: "Charges", kind: "base_fare", amount: 50 },
    { id: "b", label: "Toll", kind: "toll", amount: 7.46 },
  ]
  assert.equal(mergeTollNote("", doc as never), "Tolls: $7.46 (toll plaza not shown in screenshot)")
})
