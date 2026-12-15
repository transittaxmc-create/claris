import assert from "node:assert/strict"
import test from "node:test"
import { parseMoneyText, sanitizeMoneyText, suspiciousMoneyLines, sumMoneyLines } from "../components/copiloto/money-text.ts"

// §271 (Miguel, 2026-12-15 10:21 EST, foto Samsung): Charges 50, Toll
// tecleado 7.46 se convirtió en 746 y el total falso dio 796.00 en verde.
test("teclear 7.46 en Toll queda 7.46, nunca 746", () => {
  let text = ""
  for (const ch of "7.46") text = sanitizeMoneyText(text + ch)
  assert.equal(text, "7.46")
  assert.equal(parseMoneyText(text), 7.46)
  // El punto intermedio no se pierde mientras escribe.
  assert.equal(sanitizeMoneyText("7."), "7.")
  assert.equal(parseMoneyText("7."), 7)
})

test("coma decimal del teclado también entra: 7,46 = 7.46", () => {
  assert.equal(sanitizeMoneyText("7,46"), "7.46")
  assert.equal(parseMoneyText("7,46"), 7.46)
})

test("Charges 50 + Toll 7.46 suma 57.46 exacto al centavo", () => {
  const lines = [
    { id: "a", label: "Charges", kind: "base_fare", amount: parseMoneyText("50") },
    { id: "b", label: "Toll", kind: "toll", amount: parseMoneyText("7.46") },
  ]
  assert.equal(sumMoneyLines(lines), 57.46)
})

test("50.00 queda 50 y el campo vacío no inventa monto", () => {
  assert.equal(parseMoneyText("50.00"), 50)
  assert.equal(sanitizeMoneyText(""), "")
  assert.equal(parseMoneyText(""), 0)
  assert.equal(sanitizeMoneyText("abc"), "")
  assert.equal(sanitizeMoneyText("1.234"), "1.23")
  assert.equal(sanitizeMoneyText("-7.46"), "-7.46")
})

test("un toll de $746 en un viaje de $50 salta sospechoso, no verde", () => {
  const bad = [
    { id: "a", label: "Charges", kind: "base_fare", amount: 50 },
    { id: "b", label: "Toll", kind: "toll", amount: 746 },
  ]
  assert.deepEqual(suspiciousMoneyLines(bad).map((l) => l.id), ["b"])
  const good = [
    { id: "a", label: "Charges", kind: "base_fare", amount: 50 },
    { id: "b", label: "Toll", kind: "toll", amount: 7.46 },
  ]
  assert.deepEqual(suspiciousMoneyLines(good), [])
})
