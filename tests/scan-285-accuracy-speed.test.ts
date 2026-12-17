import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

// §285 (Miguel, 2026-12-16 22:22 EST): afinar el escáner — really
// accurate leyendo, más rápido sin inventar ni redondear. La velocidad
// sale de quitar redundancia serial, nunca de bajar calidad ni prompt.
const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")

test("§285 una sola lectura y una sola decodificación por foto de ingreso", () => {
  assert.match(scanner, /const originalDataUrl = await leerDataUrl\(file\)/)
  assert.match(scanner, /const img = await decodificar\(originalDataUrl\)/)
  assert.match(scanner, /const copy = reducirDesde\(img, maxDim\)/)
  assert.match(scanner, /const reduced = reducirDesde\(img\)/)
  // Ya no se relee el archivo por tamaño ni para la copia del lector.
  assert.doesNotMatch(scanner, /await reducir\(file, maxDim\)/)
})

test("§285 calidad del lector intacta: 1600px JPEG 0.82", () => {
  assert.match(scanner, /function reducirDesde\(img: HTMLImageElement, maxDim = 1600\)/)
  assert.match(scanner, /c\.toDataURL\("image\/jpeg", 0\.82\)/)
})

test("§285 captura local arranca antes del fetch y no bloquea la lectura; Save espera evidenceReady", () => {
  assert.ok(scanner.indexOf("storeLocalIncomeCapture(newIncomeCapture(") < scanner.indexOf('fetch("/api/scan-receipt"'))
  assert.match(scanner, /storePromise = storeLocalIncomeCapture/)
  assert.doesNotMatch(scanner, /^\s*await storeLocalIncomeCapture/m)
  assert.match(scanner, /incomeEvidenceRequired && !incomeEvidenceReady/)
})

test("§285 hash en paralelo con el fetch, esperado antes del formulario", () => {
  assert.match(scanner, /const hashPromise = !isPdf \? hashImage\(image\)/)
  assert.ok(scanner.indexOf("const hashPromise") < scanner.indexOf('fetch("/api/scan-receipt"'))
  assert.match(scanner, /fotoHashRef\.current = await hashPromise/)
})

test("§285 servidor: auth y cuerpo en paralelo, lector solo tras autenticar", () => {
  assert.match(route, /Promise\.all\(\[\s*supabase\.auth\.getClaims\(\),\s*req\.json\(\)/)
  assert.ok(route.indexOf("authentication_required") < route.indexOf("getBuiltInAgentKey(readerProvider"))
})

test("§285 precisión: thinking low solo en platform-income, prompt y reglas intactos", () => {
  assert.match(route, /esPlatformIncome \? \{ thinkingConfig: \{ thinkingLevel: "low" \} \} : \{\}/)
  assert.match(route, /Do not round or alter any amount/)
  assert.match(route, /never invent a plaza name/)
  assert.match(route, /Math\.round\(n \* 100\) \/ 100/)
})
