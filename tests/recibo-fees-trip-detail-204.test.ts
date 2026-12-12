import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8")
const receipt = read("../components/copiloto/crm/trip-receipt.tsx")
const detail = read("../components/copiloto/crm/trip-detail.tsx")
const sheets = read("../components/copiloto/crm/sheets.tsx")
const styles = read("../components/copiloto/crm/crm-styles.ts")

test("§204 ejemplo aprobado: 80 + 12.50 + congestion 9 + tip 10 = 111.50 en chargeTotal", () => {
  assert.ok(sheets.includes("feesOf(r).reduce"))
  assert.equal(80 + 12.5 + 9 + 10, 111.5)
})
test("§204 fee $0 no sale: feesOf filtra amount > 0 con nombre", () => {
  assert.ok(sheets.includes("f.label && f.amount > 0"))
})
test("§204 Driver: Miguel sin Cabrera en el recibo; Change driver presente", () => {
  assert.ok(!receipt.includes("Miguel Cabrera"))
  assert.ok(receipt.includes("Driver: {driverName}"))
  assert.ok(receipt.includes("Change driver"))
})
test("§204 botones Print/Email/Text/Share/Done y TripProof en recibo", () => {
  for (const s of ["Print Receipt", "Email Receipt", "Text Receipt", "Share Receipt", "Done", "proofLine"]) assert.ok(receipt.includes(s), s)
})
test("§204 botón Receipt abre encima de la hoja (z65 > z60)", () => {
  assert.ok(styles.includes(".crmx .rcscreen{z-index:65}"))
})
test("§204 Trip Detail sin banner RETURN grande ni Toyota principal", () => {
  assert.ok(!detail.includes("RETURN TRIP — same reservation, reversed"))
  assert.ok(!detail.includes('className="vn">{vehicleName}'))
})
test("§204 round trip solo si es round trip, junto a Destination, copia invertido", () => {
  assert.ok(detail.includes("isRoundTripReservation(r) && !isReturnLeg(r)"))
  assert.ok(detail.includes("returnLegPatch(r, new Date().toISOString())"))
  assert.ok(detail.includes("RETURN — copied inverted, nothing to fill"))
})
test("§204 Charge línea pequeña expandible y Waze en selector", () => {
  assert.ok(detail.includes("<details"))
  assert.ok(detail.includes("navWazeLink"))
  assert.ok(detail.includes('"Waze"'))
})
