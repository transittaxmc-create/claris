import assert from "node:assert/strict"
import test from "node:test"
import { buildTripFromPlatformIncome, type PlatformIncomeDraft } from "../components/copiloto/platform-income.ts"
import { applyDispatchToTrip, type DispatchScan } from "../components/copiloto/dispatch-scan.ts"
import { applyBankMatchesToTrips, groupByPlatform, reconStateOf, reconSummary } from "../components/copiloto/reconciliation.ts"
import { grossOf, netOf, newTrip, tripDateOf, type Trip } from "../components/copiloto/types.ts"
import { weekStartOf } from "../components/copiloto/dinero-forecast.ts"

/**
 * §126 — Verificación de cobertura del arreglo de totales del escáner
 * (Miguel, 2026-12-08, con la foto de su teléfono): el camino COMPLETO
 * dato → cálculo → render, replicando EXACTAMENTE las fórmulas que usa
 * register-screen.tsx (tripsForDay / visible / totals / weekTotal /
 * groupByPlatform), con los dos ítems de la foto:
 *  A) el trip receipt de Uber de $42.41 que vivía solo en el inbox, y
 *  B) el viaje de despacho de Eco Ride (12:40 → Shell, Rockaway Turnpike)
 *     que entraba en $0.00 porque el lector solo buscaba la línea "Charges".
 */

const DAY = "2026-12-08"
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

function uberDraftFromPhoto(): PlatformIncomeDraft {
  return {
    schemaVersion: 1,
    platform: "uber",
    platformIdentified: true,
    platformEvidence: "Uber logo visible",
    documentType: "trip_receipt",
    date: DAY,
    pickupTime: "12:31",
    pickup: "W 57th St, New York, NY",
    dropoff: "Avenue of the Americas, New York, NY",
    lineItems: [
      { id: "fare", label: "Fare", kind: "base_fare", amount: 30.41 },
      { id: "tip", label: "Tip", kind: "tip", amount: 12 },
    ],
    displayedTotal: 42.41,
    reconcileBasis: "displayed",
    unrecognizedFields: [],
    uncertainFields: [],
    duplicateKey: "image:uber4241",
  }
}

function uberTripFromScan(): Trip {
  return buildTripFromPlatformIncome({
    id: "trip-uber-scan",
    entryId: "income-uber-4241",
    amount: 42.41,
    date: DAY,
    draft: uberDraftFromPhoto(),
    nowIso: "2026-12-08T17:44:00.000Z",
    fallbackTime: "09:00",
  })
}

function ecoRideTripFromDispatch(): Trip {
  const scan: DispatchScan = {
    company: "Eco Ride",
    platformIdentified: true,
    platformEvidence: "Header shows 'Eco Ride'",
    date: DAY,
    time: "12:40",
    // La pantalla de Eco Ride rotula el monto como "Fare", no "Charges":
    // con el prompt corregido (§126) la lectura trae el monto del viaje.
    amount: 46.5,
    dropoff: "Shell, Rockaway Turnpike, Village of Cedarhurst",
    confidence: 0.9,
  }
  const base: Trip = { ...newTrip(), id: "trip-eco-dispatch" }
  return applyDispatchToTrip(scan, base)
}

// --- Las fórmulas del header y de los grupos, copiadas de register-screen.tsx
function dayTrips(trips: Trip[], day: string): Trip[] {
  return trips.filter((t) => tripDateOf(t) === day)
}
function headerTotals(visible: Trip[]) {
  return {
    gross: round2(visible.reduce((s, t) => s + grossOf(t), 0)),
    net: round2(visible.reduce((s, t) => s + netOf(t), 0)),
    count: visible.length,
  }
}
function weekTotal(trips: Trip[], day: string) {
  const start = weekStartOf(day)
  return round2(trips.filter((t) => weekStartOf(tripDateOf(t)) === start).reduce((s, t) => s + grossOf(t), 0))
}

test("photo case: the scanned Uber $42.41 now lands in its group and in the day totals", () => {
  const uber = uberTripFromScan()
  // Los campos del registro quedan poblados (Edit trip ya no enseña $0.00).
  assert.equal(uber.platform, "Uber")
  assert.equal(uber.earnings, 30.41)
  assert.equal(uber.tips, 12)
  assert.equal(grossOf(uber), 42.41)
  assert.equal(netOf(uber), 42.41)
  assert.equal(tripDateOf(uber), DAY)

  const trips = [uber]
  const visible = dayTrips(trips, DAY)
  const totals = headerTotals(visible)
  assert.equal(totals.gross, 42.41) // antes de §126: $0.00
  assert.equal(totals.net, 42.41)
  assert.equal(totals.count, 1)

  const groups = groupByPlatform(visible)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].platform, "Uber")
  assert.equal(groups[0].gross, 42.41)
  assert.equal(groups[0].net, 42.41)
  assert.equal(groups[0].pendingCount, 1)
})

test("photo case: the Eco Ride dispatch trip carries its fare instead of $0.00", () => {
  const eco = ecoRideTripFromDispatch()
  assert.equal(eco.platform, "Eco Ride")
  assert.equal(eco.earnings, 46.5)
  assert.equal(grossOf(eco), 46.5)
  assert.equal(netOf(eco), 46.5)
  assert.equal(eco.time, "12:40")
  assert.equal(tripDateOf(eco), DAY)
})

test("full day from the photo: header, week and EVERY platform group sum — first and last group included", () => {
  const trips = [uberTripFromScan(), ecoRideTripFromDispatch()]
  const visible = dayTrips(trips, DAY)
  const totals = headerTotals(visible)
  assert.equal(totals.gross, 88.91) // 42.41 + 46.50
  assert.equal(totals.net, 88.91)
  assert.equal(totals.count, 2)
  assert.equal(weekTotal(trips, DAY), 88.91)

  const groups = groupByPlatform(visible)
  assert.equal(groups.length, 2)
  // Orden canónico de PLATFORMS: Eco Ride primero, Uber después — ambos bordes suman.
  assert.equal(groups[0].platform, "Eco Ride")
  assert.equal(groups[0].gross, 46.5)
  assert.equal(groups[0].net, 46.5)
  assert.equal(groups[0].count, 1)
  assert.equal(groups[1].platform, "Uber")
  assert.equal(groups[1].gross, 42.41)
  assert.equal(groups[1].net, 42.41)
  // La suma de los grupos ES el total del día: nada se cuenta dos veces ni se pierde.
  assert.equal(round2(groups.reduce((s, g) => s + g.gross, 0)), totals.gross)
  assert.equal(round2(groups.reduce((s, g) => s + g.net, 0)), totals.net)
})

test("PENDING → MATCHED never double counts: the same trip, the same totals", () => {
  const trips = [uberTripFromScan(), ecoRideTripFromDispatch()]
  const before = headerTotals(dayTrips(trips, DAY))
  assert.equal(reconSummary(dayTrips(trips, DAY)).pendingCount, 2)

  const matched = applyBankMatchesToTrips(trips, [{ tripId: "trip-uber-scan", amount: 42.41 }])
  assert.equal(matched.applied, 1)
  const uberAfter = matched.trips.find((t) => t.id === "trip-uber-scan")!
  assert.equal(uberAfter.status, "matched")
  assert.equal(reconStateOf(uberAfter), "ok")

  const visibleAfter = dayTrips(matched.trips, DAY)
  const after = headerTotals(visibleAfter)
  assert.equal(after.gross, before.gross)
  assert.equal(after.net, before.net)
  assert.equal(after.count, before.count)

  // Los filtros dicen la verdad tras el macheo.
  assert.equal(visibleAfter.filter((t) => t.status === "pending").length, 1)
  assert.equal(visibleAfter.filter((t) => t.status === "matched").length, 1)
  assert.equal(reconSummary(visibleAfter).problemCount, 0) // DIFF vacío: nada descuadrado
  const groupsAfter = groupByPlatform(visibleAfter)
  assert.equal(round2(groupsAfter.reduce((s, g) => s + g.gross, 0)), after.gross)
})

test("a period document (weekly statement) creates NO trip — its money must not be counted twice", async () => {
  const { isTripLikeIncomeDraft } = await import("../components/copiloto/platform-income.ts")
  const weekly: PlatformIncomeDraft = { ...uberDraftFromPhoto(), documentType: "weekly_statement", displayedTotal: 412.1 }
  assert.equal(isTripLikeIncomeDraft(weekly), false)
})

test("§127 wiring: TODAY gains ONE small income-scan button next to SCAN — same Earnings pipeline, nothing else on TODAY moves, and a failed save can never pass silently", async () => {
  const { readFileSync } = await import("node:fs")
  const entryScreen = readFileSync(new URL("../components/copiloto/entry-screen.tsx", import.meta.url), "utf8")
  const appRoot = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")

  // El botón existe: icono ScanLine, compacto (h-9 w-9), solo con onScanIncome.
  assert.ok(entryScreen.includes('aria-label="Scan platform income"'), "small income-scan button missing from TODAY header")
  assert.ok(entryScreen.includes("<ScanLine className=\"size-4\" />"), "button must be icon-only (ScanLine)")
  assert.ok(entryScreen.includes("flex h-9 w-9 shrink-0 items-center justify-center rounded-full"), "button must stay VERY small (36px)")

  // Va JUNTO al SCAN: dentro del grupo derecho, ANTES de la píldora SCAN,
  // y la píldora SCAN y el sobre quedan con su markup de siempre.
  const btnAt = entryScreen.indexOf('aria-label="Scan platform income"')
  const scanPillAt = entryScreen.indexOf('aria-label="Scan"')
  const mailAt = entryScreen.indexOf("<Mail className=\"size-5\" />")
  assert.ok(btnAt > -1 && scanPillAt > btnAt, "income button must sit immediately before the SCAN pill")
  assert.ok(mailAt > scanPillAt, "mail button must remain after SCAN, untouched")
  assert.ok(entryScreen.includes(">SCAN</span>"), "SCAN pill label unchanged")

  // Cableado: TODAY pasa onScanIncome; el escáner recibe la preselección;
  // TODA otra apertura (SCAN, EXPENSES, MONEY, buzón) resetea el flag.
  assert.ok(appRoot.includes("onScanIncome={() => {"), "EntryScreen must receive onScanIncome")
  assert.ok(appRoot.includes('initialDireccion={scannerIncome ? "ingreso" : undefined}'), "ReceiptScanner must receive the income preselection")
  assert.ok((appRoot.match(/setScannerIncome\(false\)/g) || []).length >= 4, "every non-income opening must reset scannerIncome")

  // El escáner abre en ingreso con el MISMO estado que produce tocar
  // INCOME hoy: direccion "ingreso", modo confirmado, categoría Other Income.
  assert.ok(scanner.includes("initialDireccion?: Direccion"), "scanner must accept initialDireccion")
  assert.ok(scanner.includes('useState<Direccion>(initialDireccion ?? "gasto")'), "direction must start at the preselection")
  assert.ok(scanner.includes("Boolean(initialDocTipo || initialFile || initialDireccion)"), "income opening must start mode-confirmed")
  assert.ok(scanner.includes('initialDireccion === "ingreso" ? "Other Income" : EXPENSE_CATEGORIES[0]'), "income opening must start on Other Income, like tapping INCOME")

  // SIN PERDER LAS CAPTURAS: los avisos visibles de fallo del camino de
  // ingreso siguen en pie — si el archivo privado falla, nada se guarda y
  // se avisa; si el guardado en el dispositivo falla, se avisa y no se
  // finge éxito (el escáner NO se cierra).
  assert.ok(scanner.includes("Private screenshot archive failed. Nothing was saved."), "evidence failure must stay loud")
  assert.ok(scanner.includes("Income could not be saved on this device."), "income save failure must stay loud")
  const incomeFailAt = scanner.indexOf("if (!incomeSaved)")
  const closeAfterIncomeSave = scanner.indexOf("onClose()", incomeFailAt)
  assert.ok(incomeFailAt > -1 && closeAfterIncomeSave > incomeFailAt, "scanner may only close after a successful income save")
})
