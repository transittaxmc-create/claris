import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { detectRouteTollsFromGeometry } from "../components/copiloto/toll-detect.ts"

// §276 (Miguel, 2026-12-15 12:19 EST «Wrong tolls»): Manhattan→Brooklyn
// salió con George Washington + Henry Hudson y verde falso. Solo cruces
// confirmados por la geometría real, dentro del corredor de la ruta.
const when = new Date("2026-12-15T12:00:00")

test("Manhattan→Brooklyn por FDR/Brooklyn Bridge: sin GWB ni Henry Hudson, sin toll inventado", () => {
  const geometry = [
    { lat: 40.765, lng: -73.954 }, // UES
    { lat: 40.745, lng: -73.964 },
    { lat: 40.716, lng: -73.984 },
    { lat: 40.706, lng: -73.997 }, // Brooklyn Bridge (gratis)
    { lat: 40.688, lng: -73.985 },
    { lat: 40.655, lng: -73.962 }, // Ocean Ave, Brooklyn
  ]
  const found = detectRouteTollsFromGeometry(geometry, when)
  assert.equal(found.some((t) => t.plazaName.includes("George Washington")), false)
  assert.equal(found.some((t) => t.plazaName.includes("Henry Hudson")), false)
  assert.deepEqual(found, [])
})

test("geometría desviada por GWB con extremos Manhattan/Brooklyn: fuera del corredor, no se pone", () => {
  const geometry = [
    { lat: 40.765, lng: -73.954 },
    { lat: 40.851, lng: -73.95 }, // GWB
    { lat: 40.878, lng: -73.922 }, // Henry Hudson
    { lat: 40.655, lng: -73.962 },
  ]
  assert.deepEqual(detectRouteTollsFromGeometry(geometry, when), [])
})

test("ruta que sí cruza peaje sigue detectándolo: Queens Midtown Tunnel", () => {
  const geometry = [
    { lat: 40.752, lng: -73.985 },
    { lat: 40.744, lng: -73.972 },
    { lat: 40.738, lng: -73.955 },
  ]
  const found = detectRouteTollsFromGeometry(geometry, when)
  assert.ok(found.some((t) => t.plazaName === "Queens Midtown Tunnel" && t.amount === 7.46))
})

test("scanner: sin fallback de zonas, contexto NY, reconciliación sin verde falso", () => {
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.equal(scanner.includes("suggestRouteToll(draft.pickup"), false)
  assert.match(scanner, /withState\(draft\.pickup/)
  assert.match(scanner, /detected route tolls subtract/)
  assert.match(scanner, /net total/)
})
