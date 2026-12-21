import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { cashClose } from "../lib/crm/cash-payment.ts"

test("§194 total con cambio: $180 recibido $200 cambio $20", () => {
  assert.deepEqual(cashClose(180, 0, 200), { effectiveTotal: 180, change: 20, missing: 0, canConfirm: true, needsTotal: false })
})
test("§194 total exacto sin cambio", () => {
  assert.deepEqual(cashClose(90, 0, 90), { effectiveTotal: 90, change: 0, missing: 0, canConfirm: true, needsTotal: false })
})
test("§194 total $0 sin total puesto: bloqueado, nunca PAID $0 ni Change=recibido", () => {
  const c = cashClose(0, 0, 200)
  assert.equal(c.canConfirm, false); assert.equal(c.needsTotal, true); assert.equal(c.change, 0)
})
test("§194 total $0 con total puesto en pantalla: cierra con ese total", () => {
  assert.deepEqual(cashClose(0, 200, 200), { effectiveTotal: 200, change: 0, missing: 0, canConfirm: true, needsTotal: false })
  assert.equal(cashClose(0, 180, 200).change, 20)
})
test("§194 recibido menor que total: falta, no confirma", () => {
  const c = cashClose(180, 0, 100)
  assert.equal(c.missing, 80); assert.equal(c.canConfirm, false)
})
test("§194 centavos exactos", () => {
  assert.equal(cashClose(83.55, 0, 100).change, 16.45)
})
test("§194 la pantalla cash no llama a Square ni ofrece Sandbox", () => {
  const src = readFileSync(new URL("../components/copiloto/crm/sheets.tsx", import.meta.url), "utf8")
  assert.ok(!src.includes("RECORD CASH IN SQUARE SANDBOX"))
  assert.ok(!src.includes("recordSquareCashPayment"))
  assert.ok(!src.includes("/api/square/payments/cash"))
  assert.ok(src.includes('payVia: "Cash"'))
  assert.ok(src.includes("RECORD CASH"))
  assert.ok(src.includes("PRINT RECEIPT") && src.includes("SHARE RECEIPT") && src.includes('"DONE"'))
  assert.ok(src.includes("USE") && src.includes("AS THE TRIP TOTAL"))
})
test("§194 recibo de la foto: PAID método, Text/Email/Print/Share/Done, imagen blanca §206", () => {
  const rc = readFileSync(new URL("../components/copiloto/crm/trip-receipt.tsx", import.meta.url), "utf8")
  for (const x of ["Print Receipt", "Email Receipt", "Text Receipt", "Share Receipt", "Done", "buildWhiteReceiptPng", "Amount received", "Island City Transit", "Driver: {driverName}", "TRIP RECEIPT"]) assert.ok(rc.includes(x), x)
  const sh = readFileSync(new URL("../components/copiloto/crm/sheets.tsx", import.meta.url), "utf8")
  assert.ok((sh.match(/receiptSel:/g) || []).length >= 3, "guardar pago abre la pantalla de recibo")
})
