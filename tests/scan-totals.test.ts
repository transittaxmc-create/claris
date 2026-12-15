import assert from "node:assert/strict"
import test from "node:test"
import { applyIncomeScanToOpenTrip, applyLearnedIncomeFormat, applyRouteTollAddition, buildTripFromPlatformIncome, completeIncomeTotals, ensureIncomeLineItems, evidenceArchiveTooLarge, INCOME_PLATFORM_VALUES, incomeDraftFromCollapsedGroup, incomeDraftFromListRow, incomeDraftsSameTrip, incomeFingerprintTokens, incomeTripAmounts, normalizeIncomeCurrency, isPlatformIncomeDuplicate, isTripLikeIncomeDraft, learnIncomeFingerprint, markVoucherWithoutReference, matchLearnedIncomePlatform, mergeIncomeDraftEnrichment, NO_REFERENCE_MARK, platformIncomeDuplicateKey, reconcilePlatformIncome, registerPlatformForIncome, scannedIncomeBackfillCandidates, voucherReferenceMissing, type LearnedIncomeFingerprint, type PlatformIncomeDraft } from "../components/copiloto/platform-income.ts"
import { suggestRouteToll, zoneOfAddress } from "../components/copiloto/toll-detect.ts"
import { applyIncomeUploadFailure, applyIncomeUploadSuccess, flushIncomeEvidence, incomeCaptureDueAt, newIncomeCapture, planIncomeEvidenceFlush, type LocalIncomeCapture } from "../components/copiloto/income-evidence-store.ts"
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

function openTodayTrip(): Trip {
  // El viaje ABIERTO de Miguel en TODAY (foto 13:09 EST): customer a
  // bordo, pickup y dropoff ya capturados, plataforma tocada por él
  // (Eco Ride, la primera de la lista) y TODO el dinero todavía en $0.00.
  return {
    ...newTrip(),
    id: "trip-open-today",
    platform: "Eco Ride",
    pickup: "Bloomberg LP, 731 Lexington Avenue, New York, NY",
    dropoff: "Shell, Rockaway Turnpike, Village of Cedarhurst",
    time: "12:57",
    createdAt: "2026-12-08T17:57:00.000Z",
    raw: { datetime: `${DAY}T12:57` },
  }
}

test("§128: scanning at the end of the open TODAY trip fills THAT SAME trip — no second transaction, totals count it once", () => {
  const open = openTodayTrip()
  const merged = applyIncomeScanToOpenTrip(open, { entryId: "income-uber-4241", amount: 42.41, draft: uberDraftFromPhoto() })

  // El MISMO registro: mismo id, y las capturas de Miguel mandan.
  assert.equal(merged.id, "trip-open-today")
  assert.equal(merged.pickup, "Bloomberg LP, 731 Lexington Avenue, New York, NY")
  assert.equal(merged.dropoff, "Shell, Rockaway Turnpike, Village of Cedarhurst")
  assert.equal(merged.time, "12:57")
  // El escáner puebla TODO lo demás: plataforma evidenciada y el dinero
  // en los campos, exactamente como el documento.
  assert.equal(merged.platform, "Uber")
  assert.equal(merged.earnings, 30.41)
  assert.equal(merged.tips, 12)
  assert.equal(grossOf(merged), 42.41)
  assert.equal(netOf(merged), 42.41)
  // Enlazado al ítem del inbox: el puente de §126, sin duplicar.
  assert.equal((merged.raw as { platformIncomeId?: unknown }).platformIncomeId, "income-uber-4241")

  // Al guardar hay UN viaje en el día (no dos) y suma una sola vez.
  const trips = [merged]
  const totals = headerTotals(dayTrips(trips, DAY))
  assert.equal(totals.count, 1)
  assert.equal(totals.gross, 42.41)
  assert.equal(totals.net, 42.41)
  const groups = groupByPlatform(dayTrips(trips, DAY))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].platform, "Uber")
  assert.equal(groups[0].gross, 42.41)
})

test("§128: the merge never overwrites a trip that already carries a receipt, and re-scanning the same receipt changes nothing", () => {
  const open = openTodayTrip()
  const merged = applyIncomeScanToOpenTrip(open, { entryId: "income-uber-4241", amount: 42.41, draft: uberDraftFromPhoto() })
  const again = applyIncomeScanToOpenTrip(merged, { entryId: "income-uber-4241", amount: 42.41, draft: uberDraftFromPhoto() })
  assert.equal(again, merged) // mismo objeto: ni un centavo se mueve
  const other = applyIncomeScanToOpenTrip(merged, { entryId: "income-other-9999", amount: 99.99, draft: { ...uberDraftFromPhoto(), displayedTotal: 99.99 } })
  assert.equal(other, merged) // un segundo recibo NO pisa el viaje ya enlazado
  assert.equal(grossOf(merged), 42.41)
})

test("§128: the receipt fills only the route fields the open trip still lacks, and an unidentified platform never stomps Miguel's tap", () => {
  const open: Trip = { ...openTodayTrip(), dropoff: "" }
  const merged = applyIncomeScanToOpenTrip(open, { entryId: "income-uber-4241", amount: 42.41, draft: uberDraftFromPhoto() })
  assert.equal(merged.pickup, "Bloomberg LP, 731 Lexington Avenue, New York, NY") // la captura de Miguel manda
  assert.equal(merged.dropoff, "Avenue of the Americas, New York, NY") // el recibo rellena el hueco

  const unidentified: PlatformIncomeDraft = { ...uberDraftFromPhoto(), platform: "unknown", platformIdentified: false }
  const kept = applyIncomeScanToOpenTrip(openTodayTrip(), { entryId: "income-unknown-1", amount: 42.41, draft: unidentified })
  assert.equal(kept.platform, "Eco Ride") // sin evidencia, la plataforma tocada por Miguel queda
  assert.equal(kept.earnings, 30.41) // pero el dinero del recibo sí entra
})

test("§128 fingerprint learning: a confirmed scan teaches its platform's fingerprint and the next unidentified scan of that platform is recognized", () => {
  const uberConfirmed: PlatformIncomeDraft = {
    ...uberDraftFromPhoto(),
    platformEvidence: "Uber app receipt screen",
    sourceText: "Uber Technologies Inc. Your trip receipt uberxl downtown",
  }
  let learned: LearnedIncomeFingerprint[] = []
  learned = learnIncomeFingerprint(learned, uberConfirmed, "uber", "2026-12-08T18:00:00.000Z")
  assert.equal(learned.length, 1)
  assert.equal(learned[0].platform, "uber")
  assert.ok(incomeFingerprintTokens(uberConfirmed).includes("technologies"))

  // El próximo escaneo de Uber llega SIN identificar: la huella lo reconoce.
  const unknownUber: PlatformIncomeDraft = {
    ...uberDraftFromPhoto(),
    platform: "unknown",
    platformIdentified: false,
    platformEvidence: undefined,
    sourceText: "Technologies receipt uberxl downtown",
  }
  assert.equal(matchLearnedIncomePlatform(learned, unknownUber), "uber")

  // Un documento sin relación no adivina nada.
  const unrelated: PlatformIncomeDraft = { ...unknownUber, sourceText: "Quarterly tax statement from the bank office" }
  assert.equal(matchLearnedIncomePlatform(learned, unrelated), null)

  // Ambigüedad real (dos huellas con las mismas palabras): no se adivina.
  let both: LearnedIncomeFingerprint[] = []
  const sharedA: PlatformIncomeDraft = { ...uberConfirmed, sourceText: "sharedmarker wordsample" }
  both = learnIncomeFingerprint(both, sharedA, "uber", "2026-12-08T18:00:00.000Z")
  both = learnIncomeFingerprint(both, sharedA, "lyft", "2026-12-08T18:01:00.000Z")
  const ambiguous: PlatformIncomeDraft = { ...unknownUber, sourceText: "sharedmarker wordsample" }
  assert.equal(matchLearnedIncomePlatform(both, ambiguous), null)
})

test("§128 format learning: two confirmed saves teach the platform's label map — the THIRD scan of that format populates the form alone (Miguel's bar)", () => {
  // Un formato donde el fare viene como "Charges" y el tip como
  // "Gratuity" (así rotulan algunas bases). Miguel lo confirma y guarda
  // dos veces con su plataforma: Lyft.
  const quirky = (fare: number, tipAmt: number): PlatformIncomeDraft => ({
    schemaVersion: 1,
    platform: "lyft",
    platformIdentified: true,
    platformEvidence: "Lyft receipt screen",
    documentType: "trip_receipt",
    date: DAY,
    pickupTime: "12:40",
    pickup: "Shell, Rockaway Turnpike",
    dropoff: "JFK Airport",
    lineItems: [
      { id: "c", label: "Charges", kind: "base_fare", amount: fare },
      { id: "g", label: "Gratuity", kind: "tip", amount: tipAmt },
      { id: "t", label: "Tolls", kind: "toll", amount: 3.25 },
    ],
    displayedTotal: fare + tipAmt + 3.25,
    reconcileBasis: "displayed",
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: `Lyft Charges ${fare} Gratuity ${tipAmt} Tolls 3.25`,
  })
  let learned: LearnedIncomeFingerprint[] = []
  learned = learnIncomeFingerprint(learned, quirky(48.5, 6), "lyft", "2026-12-08T18:00:00.000Z")
  learned = learnIncomeFingerprint(learned, quirky(44, 5), "lyft", "2026-12-08T19:00:00.000Z")
  assert.equal(learned.length, 1)
  assert.equal(learned[0].scans, 2) // dos guardados confirmados alimentan la huella
  assert.equal(learned[0].labels["charges"], "base_fare")
  assert.equal(learned[0].labels["gratuity"], "tip")
  assert.equal(learned[0].labels["tolls"], "toll")

  // TERCER escaneo del mismo formato: la IA no identifica la plataforma
  // y deja las líneas sin campo. La huella lo puebla TODO sola.
  const third: PlatformIncomeDraft = {
    ...quirky(52, 5),
    platform: "unknown",
    platformIdentified: false,
    platformEvidence: undefined,
    lineItems: [
      { id: "c", label: "Charges", kind: "other", amount: 52 },
      { id: "g", label: "Gratuity", kind: "unknown", amount: 5 },
    ],
    displayedTotal: 57,
    sourceText: "Lyft Charges 52.00 Gratuity 5.00",
  }
  const populated = applyLearnedIncomeFormat(learned, third)
  assert.equal(populated.platform, "lyft") // plataforma reconocida por la huella
  assert.equal(populated.platformIdentified, true)
  assert.equal(populated.lineItems[0].kind, "base_fare") // "Charges" ya se sabe que es el fare
  assert.equal(populated.lineItems[1].kind, "tip") // "Gratuity" ya se sabe que es el tip

  // Y el viaje que nace de ese tercer escaneo suma completo, sin que
  // Miguel haya tocado un solo campo.
  const trip = buildTripFromPlatformIncome({ id: "trip-third-scan", entryId: "income-third", amount: 57, date: DAY, draft: populated, nowIso: "2026-12-08T20:00:00.000Z", fallbackTime: "12:40" })
  assert.equal(trip.platform, "Lyft")
  assert.equal(trip.earnings, 52)
  assert.equal(trip.tips, 5)
  assert.equal(grossOf(trip), 57)

  // Lo aprendido NUNCA pisa una clasificación que el lector sí hizo.
  const readerClassified: PlatformIncomeDraft = {
    ...third,
    platform: "lyft",
    platformIdentified: true,
    lineItems: [{ id: "x", label: "Charges", kind: "tip", amount: 9 }],
  }
  assert.equal(applyLearnedIncomeFormat(learned, readerClassified).lineItems[0].kind, "tip")
})

test("§128 wiring: the scan from TODAY merges into the open trip, the scanner form shows the platform WITH its logo, and every confirmed save teaches the fingerprint", async () => {
  const { readFileSync } = await import("node:fs")
  const entryScreen = readFileSync(new URL("../components/copiloto/entry-screen.tsx", import.meta.url), "utf8")
  const appRoot = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")

  // TODAY reporta su viaje abierto y consume la fusión en su borrador.
  assert.ok(entryScreen.includes("onOpenTripChange"), "TODAY must report its open trip")
  assert.ok(entryScreen.includes("applyIncomeScanToOpenTrip"), "TODAY must merge the scan into its own draft")
  assert.ok(entryScreen.includes("Receipt added to THIS trip"), "Miguel must be told the scan landed in THIS trip")

  // El app desvía el escaneo al viaje abierto SOLO desde TODAY con viaje
  // abierto; en cualquier otro caso nace el viaje §126 (createTripFromScannedIncome).
  assert.ok(appRoot.includes("entryOpenTripRef"), "app must track the open TODAY trip")
  assert.ok(appRoot.includes('tab === "ENTRY" && entryOpenTripRef.current'), "merge only from TODAY with an open trip")
  assert.ok(appRoot.includes("setIncomeFill"), "app must hand the scan to TODAY's open trip")
  assert.ok(appRoot.includes("settleIncomeFill"), "an unmerged scan must fall back to the §126 trip — income is never lost")
  assert.ok(appRoot.includes("createTripFromScannedIncome"), "the §126 birth stays the cold-scan path")

  // El formulario del escáner abre poblado y enseña la plataforma CON su
  // logo; la huella se consulta al leer y se aprende al guardar.
  assert.ok(scanner.includes("SelectorLogo"), "scanner review must show the platform logo")
  assert.ok(scanner.includes("registerPlatformForIncome(incomePlatform)"), "the logo shown is the saved trip's platform")
  assert.ok(scanner.includes("applyLearnedIncomeFormat(loadLearnedIncomeFingerprints(), draft)"), "an unidentified scan must consult the learned fingerprints (identity + format)")
  assert.ok(scanner.includes("learnIncomeFingerprint(loadLearnedIncomeFingerprints(), draft, draft.platform"), "a confirmed save must teach the fingerprint")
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

  // Va en el grupo derecho del header, ANTES del sobre, con su markup de
  // siempre. (En §127 iba «junto al SCAN»; §137 — Miguel, 2026-12-09 —
  // retiró la píldora SCAN y el chiquito quedó como el acceso al
  // escáner: la píldora ya no existe y el sobre sigue intacto tras él.)
  const btnAt = entryScreen.indexOf('aria-label="Scan platform income"')
  const mailAt = entryScreen.indexOf("<Mail className=\"size-5\" />")
  assert.ok(btnAt > -1 && mailAt > btnAt, "income button must sit in the header's right group, before the mail button")
  assert.ok(!entryScreen.includes('aria-label="Scan"'), "§137: the SCAN pill is gone from TODAY")
  assert.ok(!entryScreen.includes(">SCAN</span>"), "§137: the SCAN pill label is gone")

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
  // ingreso siguen en pie — si el guardado en el dispositivo falla, se
  // avisa y no se finge éxito (el escáner NO se cierra). El fallo del
  // archivo privado cambió con §130: ya no bloquea ni tira el registro —
  // la captura queda en el teléfono y el fallo se ve en su indicador
  // (pin de §130 abajo); lo que §127 exige es que ningún fallo pase en
  // silencio, y eso se mantiene.
  assert.ok(scanner.includes("storeLocalIncomeCapture"), "the capture must be stored on this phone first (§130 local-first)")
  assert.ok(scanner.includes("Income could not be saved on this device."), "income save failure must stay loud")
  const incomeFailAt = scanner.indexOf("if (!incomeSaved)")
  const closeAfterIncomeSave = scanner.indexOf("onClose()", incomeFailAt)
  assert.ok(incomeFailAt > -1 && closeAfterIncomeSave > incomeFailAt, "scanner may only close after a successful income save")
})

/**
 * §129 (Miguel, 2026-12-08, EN VIVO ~14:36 EST, con la foto del fallo):
 * el Trip Details de Uber (Washington Blvd, Jersey City → Park Ave, NYC;
 * Fare $18.80, Toll $14.79, Trip balance $33.59) abrió la revisión con
 * Gross/Deductions/Net VACÍOS, sin fecha, y el banner «Private
 * screenshot archive failed». El desglose se cierra con las líneas
 * visibles, la fecha nunca queda vacía, guardar no se caza, y la
 * captura cabe por la puerta de la plataforma.
 */
function uberTripDetailsDraftFromLivePhoto(): PlatformIncomeDraft {
  // Lo que el lector devuelve de ESE documento con la guía de layout de
  // Uber: las filas componentes (los subtotales «Your earnings» y
  // «Refunds» NO son líneas) y el Trip balance como total exhibido —
  // pero Gross/Deductions/Net en null, como llegó en vivo.
  return {
    schemaVersion: 1,
    platform: "uber",
    platformIdentified: true,
    platformEvidence: "Trip Details header — Uber",
    documentType: "trip_receipt",
    date: DAY,
    pickup: "Washington Blvd, Jersey City, NJ, USA",
    dropoff: "Park Ave, New York City, NY, USA",
    durationMinutes: 49,
    distance: 10.3,
    distanceUnit: "mi",
    lineItems: [
      { id: "fare", label: "Fare", kind: "base_fare", amount: 18.8 },
      { id: "toll", label: "Toll", kind: "toll", amount: 14.79 },
    ],
    displayedTotal: 33.59,
    reconcileBasis: null,
    unrecognizedFields: [],
    uncertainFields: [],
  }
}

test("§129 live photo case: the Uber Trip Details breakdown COMPLETES — Gross/Deductions/Net filled and squared with the document", () => {
  const raw = uberTripDetailsDraftFromLivePhoto()
  assert.equal(raw.grossAmount, undefined) // así llegó en vivo: vacío
  const draft = completeIncomeTotals(raw)
  // Fare 18.80 + Toll 14.79 = Trip balance 33.59: el desglose cierra.
  assert.equal(draft.grossAmount, 33.59)
  assert.equal(draft.deductionsTotal, 0) // el documento no retiene nada
  assert.equal(draft.netAmount, 33.59)
  assert.equal(draft.reconcileBasis, "displayed") // la suma ES el Trip balance, centavo a centavo
  const check = reconcilePlatformIncome(draft)
  assert.equal(check.status, "balanced")
  assert.equal(check.requiresReview, false)

  // Y el viaje que nace reproduce el documento en el register: el total
  // del día cuenta los $33.59 UNA vez, con el peaje en su casilla.
  const trip = buildTripFromPlatformIncome({ id: "trip-uber-live", entryId: "income-uber-live", amount: 33.59, date: DAY, draft, nowIso: "2026-12-08T19:36:00.000Z", fallbackTime: "14:35" })
  assert.equal(trip.platform, "Uber")
  assert.equal(trip.earnings, 33.59)
  assert.equal(trip.toll, 14.79)
  assert.equal(trip.platformFee, 0)
  assert.equal(grossOf(trip), 33.59)
  assert.equal(netOf(trip), 33.59)
  const totals = headerTotals(dayTrips([trip], DAY))
  assert.equal(totals.gross, 33.59)
  assert.equal(totals.net, 33.59)
  assert.equal(totals.count, 1)
})

test("§129 Lyft layout: the breakdown completes by LYFT's own format — fare + tip + tolls − Lyft fee = the top total", () => {
  const lyft: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "lyft",
    platformIdentified: true,
    platformEvidence: "Lyft receipt screen",
    documentType: "trip_receipt",
    date: DAY,
    lineItems: [
      { id: "fare", label: "Lyft fare", kind: "base_fare", amount: 25 },
      { id: "tip", label: "Tip", kind: "tip", amount: 5 },
      { id: "tolls", label: "Tolls", kind: "toll", amount: 6.5 },
      { id: "fee", label: "Lyft fee", kind: "fee", amount: -7.3 },
    ],
    displayedTotal: 29.2,
    reconcileBasis: null,
    unrecognizedFields: [],
    uncertainFields: [],
  }
  const draft = completeIncomeTotals(lyft)
  assert.equal(draft.grossAmount, 36.5) // 25 + 5 + 6.50
  assert.equal(draft.deductionsTotal, 7.3) // el fee de Lyft, retenido
  assert.equal(draft.netAmount, 29.2) // 36.50 − 7.30 = el total de arriba
  assert.equal(draft.reconcileBasis, "displayed")
  assert.equal(reconcilePlatformIncome(draft).status, "balanced")

  const trip = buildTripFromPlatformIncome({ id: "trip-lyft-129", entryId: "income-lyft-129", amount: 29.2, date: DAY, draft, nowIso: "2026-12-08T19:36:00.000Z", fallbackTime: "14:35" })
  assert.equal(trip.platform, "Lyft")
  assert.equal(trip.earnings, 31.5)
  assert.equal(trip.tips, 5)
  assert.equal(trip.toll, 6.5)
  assert.equal(trip.platformFee, 7.3)
  assert.equal(grossOf(trip), 36.5)
  assert.equal(netOf(trip), 29.2) // el register reproduce el documento
})

test("§129: a displayed-total-only read (no lines) is left untouched by the completion — and its trip still sums once", () => {
  const bare: PlatformIncomeDraft = { ...uberTripDetailsDraftFromLivePhoto(), lineItems: [] }
  const out = completeIncomeTotals(bare)
  assert.equal(out, bare) // sin líneas no se inventa ningún desglose
  const trip = buildTripFromPlatformIncome({ id: "trip-bare-129", entryId: "income-bare-129", amount: 33.59, date: DAY, draft: out, nowIso: "2026-12-08T19:36:00.000Z", fallbackTime: "14:35" })
  assert.equal(grossOf(trip), 33.59)
  assert.equal(netOf(trip), 33.59)
})

test("§129: a scan with an undetectable field still saves — platform unknown, no date on the document, flags preserved for later editing", () => {
  const partial: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "unknown",
    platformIdentified: false,
    documentType: "trip_receipt",
    date: undefined, // el documento no traía fecha legible
    lineItems: [{ id: "fare", label: "Fare", kind: "base_fare", amount: 21.4 }],
    displayedTotal: 21.4,
    reconcileBasis: null,
    unrecognizedFields: [],
    uncertainFields: ["date_not_visible"],
  }
  const draft = completeIncomeTotals(partial)
  assert.equal(draft.grossAmount, 21.4)
  assert.equal(draft.netAmount, 21.4)
  // Las marcas del escáner se CONSERVAN en el registro (nada se limpia
  // para fingir certeza): la corrección se hace después, editando.
  assert.deepEqual(draft.uncertainFields, ["date_not_visible"])
  assert.equal(draft.platformIdentified, false)
  // Sin fecha del documento, el viaje nace con la fecha que el escáner
  // garantiza (hoy) — nunca vacío, nunca bloqueando.
  const trip = buildTripFromPlatformIncome({ id: "trip-partial-129", entryId: "income-partial-129", amount: 21.4, date: DAY, draft, nowIso: "2026-12-08T19:36:00.000Z", fallbackTime: "14:35" })
  assert.equal(trip.platform, "Other")
  assert.equal(tripDateOf(trip), DAY)
  assert.equal(grossOf(trip), 21.4)
})

test("§129 archive gate: only an oversized data URL needs the legible copy — the original fits or it does not", () => {
  assert.equal(evidenceArchiveTooLarge("data:image/jpeg;base64," + "A".repeat(1_000_000)), false)
  assert.equal(evidenceArchiveTooLarge("data:image/jpeg;base64," + "A".repeat(4_500_000)), true) // foto de iPhone a resolución completa: moría en la puerta
  assert.equal(evidenceArchiveTooLarge(undefined), false)
  assert.equal(evidenceArchiveTooLarge(null), false)
})

test("§129 wiring: the form arrives complete, the date falls back to today, Save is not hunted, and the capture fits the platform gate", async () => {
  const { readFileSync } = await import("node:fs")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  const evidence = readFileSync(new URL("../app/api/crm/platform-income/evidence/route.ts", import.meta.url), "utf8")

  // El desglose se cierra en AMBOS extremos: la ruta al leer y el
  // escáner tras aplicar la huella — el formulario nunca abre vacío
  // habiendo cifras en el documento.
  assert.ok(route.includes("ensureIncomeLineItems"), "scan route must guarantee the breakdown lines server-side (§261)")
  assert.ok(scanner.includes("ensureIncomeLineItems(draft)"), "scanner must guarantee the breakdown lines before populating the form (§261)")
  // La guía de layouts por plataforma vive en el lector: los subtotales
  // de Uber no son líneas y el fee de Lyft es negativo.
  assert.ok(route.includes("Trip balance"), "Uber layout guide missing from the reader prompt")
  assert.ok(route.includes("LYFT trip receipt"), "Lyft layout guide missing from the reader prompt")

  // LA FECHA: la del documento o la de HOY — nunca vacía.
  assert.ok(scanner.includes("setFecha(draft.date ? String(draft.date).slice(0, 10) : localDateKey(new Date()))"), "income date must fall back to today, never empty")

  // GUARDAR SIN CAZAR: la línea de `listo` ya no exige plataforma
  // identificada ni revisión aceptada — se guarda con lo que el
  // escáner puso y se corrige después editando el registro.
  const listoLine = scanner.split("\n").find((l) => l.includes("const listo")) || ""
  assert.ok(listoLine.length > 0, "listo line not found")
  assert.ok(!listoLine.includes("incomePlatform"), "Save must not gate on the platform being identified")
  assert.ok(!listoLine.includes("incomeCheck"), "Save must not gate on the review being accepted")

  // EL ARCHIVO: el original solo viaja si cabe por la puerta de la
  // plataforma; si no, la copia legible — y un fallo enseña su HTTP.
  assert.ok(scanner.includes("evidenceArchiveTooLarge(originalDataUrl)"), "scanner must size the archive payload before upload")
  assert.ok(scanner.includes("2048"), "the legible archive copy must start at 2048px")
  assert.ok(scanner.includes("(HTTP ${response.status})"), "an archive failure must show its HTTP status")
  assert.ok(evidence.includes("maxDuration"), "evidence route must carry its own duration margin")
  assert.ok(evidence.includes("storage upload failed"), "evidence route must log the real storage error")
})

/**
 * §130 (Miguel, 2026-12-08 ~15:03 EST): «que se guarde en el teléfono y
 * al final del día se sube… para no tener ese problema con ese asunto
 * de rechazo de Vercel» — y el formulario revisado: «yo quiero que se
 * llene fácil y que se guarde… hay muchas cosas y hay que estar con
 * back and forth».
 */
function bigPhotoCapture(): { capture: LocalIncomeCapture; scannedAt: Date } {
  // La foto grande del caso en vivo: el original NO cabe por la puerta
  // de la plataforma; la copia legible de §129 sí.
  const scannedAt = new Date(2026, 11, 8, 14, 36, 0)
  const capture = newIncomeCapture(
    {
      entryId: "income-uber-live-130",
      originalDataUrl: "data:image/jpeg;base64," + "A".repeat(6_000_000),
      originalMimeType: "image/jpeg",
      originalByteSize: 4_500_000,
      archiveDataUrl: "data:image/jpeg;base64," + "B".repeat(2_000_000),
      archiveMimeType: "image/jpeg",
    },
    scannedAt.toISOString(),
    incomeCaptureDueAt(scannedAt),
  )
  return { capture, scannedAt }
}

test("§130: the original is on the phone from the scan — pending, due at the END of its day, and the flush leaves it alone before then", () => {
  const { capture, scannedAt } = bigPhotoCapture()
  assert.equal(capture.status, "pending")
  assert.equal(capture.attempts, 0)
  assert.ok(capture.originalDataUrl.length > 6_000_000) // el ORIGINAL entero, no la copia
  // Vence al final de SU día local (23:59), no antes.
  const due = new Date(capture.dueAt)
  assert.equal(due.getFullYear(), 2026)
  assert.equal(due.getMonth(), 11)
  assert.equal(due.getDate(), 8)
  assert.equal(due.getHours(), 23)
  assert.equal(due.getMinutes(), 59)
  assert.ok(capture.dueAt > scannedAt.toISOString())
  // A media tarde no toca subirla; pasada la medianoche, sí.
  assert.deepEqual(planIncomeEvidenceFlush([capture], new Date(2026, 11, 8, 15, 0, 0).toISOString()), [])
  const afterMidnight = new Date(2026, 11, 9, 0, 30, 0).toISOString()
  assert.deepEqual(planIncomeEvidenceFlush([capture], afterMidnight).map((c) => c.entryId), ["income-uber-live-130"])
})

test("§130 end-of-day flush: the deferred upload processes the pending capture and marks its inbox entry uploaded", async () => {
  const { capture } = bigPhotoCapture()
  const stored = new Map<string, LocalIncomeCapture>([[capture.entryId, capture]])
  const marked: Array<{ entryId: string; path: string }> = []
  const afterMidnight = new Date(2026, 11, 9, 0, 30, 0).toISOString()
  const result = await flushIncomeEvidence({
    listCaptures: async () => [...stored.values()],
    storeCapture: async (c) => { stored.set(c.entryId, c) },
    uploadCapture: async (c) => {
      // Sube la COPIA legible (la que cabe), nunca el original gigante.
      assert.equal(c.archiveDataUrl.includes("B".repeat(100)), true)
      return { path: "owner/platform-income/income-uber-live-130/ev.jpg", sha256: "abc", mimeType: "image/jpeg", byteSize: 1_500_000, savedAt: afterMidnight }
    },
    markEntryUploaded: async (entryId, evidence) => { marked.push({ entryId, path: evidence.path }); return true },
    entryExists: async () => true,
    nowIso: () => afterMidnight,
  })
  assert.deepEqual(result, { attempted: 1, uploaded: 1, failed: 0, purged: 0, freedBytes: 0 })
  const done = stored.get(capture.entryId)!
  assert.equal(done.status, "uploaded")
  assert.equal(done.cloudPath, "owner/platform-income/income-uber-live-130/ev.jpg")
  // El original SIGUE en el teléfono tras la subida (la copia que viajó
  // es la legible; el original es del aparato).
  assert.ok(done.originalDataUrl.length > 6_000_000)
  assert.deepEqual(marked, [{ entryId: "income-uber-live-130", path: "owner/platform-income/income-uber-live-130/ev.jpg" }])
})

test("§130: a failed deferred upload NEVER loses the capture — it stays on the phone, pending, and a later pass retries it", async () => {
  const { capture } = bigPhotoCapture()
  const stored = new Map<string, LocalIncomeCapture>([[capture.entryId, capture]])
  const afterMidnight = new Date(2026, 11, 9, 0, 30, 0).toISOString()
  let uploads = 0
  const deps = (nowIso: string) => ({
    listCaptures: async () => [...stored.values()],
    storeCapture: async (c: LocalIncomeCapture) => { stored.set(c.entryId, c) },
    uploadCapture: async () => {
      uploads++
      if (uploads === 1) throw new Error("Private screenshot archive failed. (HTTP 503)")
      return { path: "owner/platform-income/income-uber-live-130/ev.jpg", sha256: "abc", mimeType: "image/jpeg", byteSize: 1_500_000, savedAt: nowIso }
    },
    markEntryUploaded: async () => true,
    entryExists: async () => true,
    nowIso: () => nowIso,
  })
  const first = await flushIncomeEvidence(deps(afterMidnight))
  assert.deepEqual(first, { attempted: 1, uploaded: 0, failed: 1, purged: 0, freedBytes: 0 })
  const afterFail = stored.get(capture.entryId)!
  assert.equal(afterFail.status, "pending") // NO se perdió
  assert.equal(afterFail.attempts, 1)
  assert.ok(afterFail.lastError!.includes("HTTP 503"))
  assert.ok(afterFail.originalDataUrl.length > 6_000_000) // el original sigue en el teléfono
  // El reintento espera su ventana (15 min): una pasada inmediata no la toca.
  assert.deepEqual(planIncomeEvidenceFlush([afterFail], new Date(new Date(afterMidnight).getTime() + 10 * 60 * 1000).toISOString()), [])
  // Pasada la ventana, el reintento sube.
  const retryAt = new Date(new Date(afterMidnight).getTime() + 16 * 60 * 1000).toISOString()
  const second = await flushIncomeEvidence(deps(retryAt))
  assert.deepEqual(second, { attempted: 1, uploaded: 1, failed: 0, purged: 0, freedBytes: 0 })
  assert.equal(stored.get(capture.entryId)!.status, "uploaded")
})

test("§130: a capture whose record was never saved is never uploaded (no orphan in the cloud) and never counted", async () => {
  const { capture } = bigPhotoCapture()
  let uploads = 0
  const afterMidnight = new Date(2026, 11, 9, 0, 30, 0).toISOString()
  const result = await flushIncomeEvidence({
    listCaptures: async () => [capture],
    storeCapture: async () => {},
    uploadCapture: async () => { uploads++; throw new Error("must not be called") },
    markEntryUploaded: async () => false,
    entryExists: async () => false,
    nowIso: () => afterMidnight,
  })
  assert.equal(uploads, 0)
  assert.deepEqual(result, { attempted: 0, uploaded: 0, failed: 0, purged: 0, freedBytes: 0 })
})

test("§130: localEvidence is inert for the money — the live Uber receipt still closes at 33.59 with the capture riding along", () => {
  const draft: PlatformIncomeDraft = {
    ...completeIncomeTotals(uberTripDetailsDraftFromLivePhoto()),
    localEvidence: { onDevice: true, cloudUploaded: false, originalMimeType: "image/jpeg", originalByteSize: 4_500_000 },
  }
  assert.equal(draft.grossAmount, 33.59)
  assert.equal(draft.netAmount, 33.59)
  const trip = buildTripFromPlatformIncome({ id: "trip-uber-130", entryId: "income-uber-live-130", amount: 33.59, date: DAY, draft, nowIso: "2026-12-08T19:36:00.000Z", fallbackTime: "14:35" })
  assert.equal(grossOf(trip), 33.59)
  assert.equal(netOf(trip), 33.59)
  // Y el estado puro de la cola: éxito y fallo son funciones del registro, sin sorpresas.
  const { capture } = bigPhotoCapture()
  const okState = applyIncomeUploadSuccess(capture, "p/x.jpg", capture.dueAt)
  assert.equal(okState.status, "uploaded")
  const failState = applyIncomeUploadFailure(capture, "HTTP 503", capture.dueAt)
  assert.equal(failState.status, "pending")
  assert.equal(failState.attempts, 1)
})

test("§130 wiring: local-first storage, deferred flush triggers, the register indicator, and the SIMPLIFIED review form", async () => {
  const { readFileSync } = await import("node:fs")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  const appRoot = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  const register = readFileSync(new URL("../components/copiloto/register-screen.tsx", import.meta.url), "utf8")
  const store = readFileSync(new URL("../components/copiloto/income-evidence-store.ts", import.meta.url), "utf8")

  // LOCAL PRIMERO: el original se guarda en el teléfono AL ESCANEAR
  // (antes de la lectura de IA) y el id de la captura ES el del registro.
  assert.ok(store.includes("claris-income-evidence"), "the on-device capture store must be IndexedDB (claris-income-evidence)")
  assert.ok(scanner.includes("storeLocalIncomeCapture(newIncomeCapture("), "the original must be stored on the phone at scan time")
  assert.ok(scanner.indexOf("storeLocalIncomeCapture(newIncomeCapture(") < scanner.indexOf('fetch("/api/scan-receipt"'), "the phone copy must exist BEFORE the AI read — it never depends on the network")
  assert.ok(scanner.includes("incomeScanIdRef.current || crypto.randomUUID()"), "the saved entry must carry the capture's own id")

  // LA SUBIDA NO BLOQUEA: el guardado ya no retorna ante un fallo del
  // archivo ni ante la falta del original — el registro nace con su
  // captura pendiente en el teléfono.
  assert.ok(!scanner.includes("The original screenshot is not available. Select it again before saving."), "a missing in-memory original must never block the record again")
  assert.ok(scanner.includes("draft.localEvidence"), "the record must carry its capture state (on this phone / uploaded)")

  // LA SUBIDA DIFERIDA: la app la dispara al abrir, al volver y en intervalo.
  assert.ok(appRoot.includes("runIncomeEvidenceFlush"), "the app must run the deferred evidence flush")
  assert.ok(store.includes("flushIncomeEvidence"), "the flush orchestrator must live in the evidence store")

  // EL INDICADOR en el registro: discreto, en el ítem del inbox.
  assert.ok(register.includes("Capture on this phone · cloud copy pending"), "a pending capture must show on its register item")
  assert.ok(register.includes("Capture archived"), "an uploaded capture must show as archived")

  // EL FORMULARIO SIMPLIFICADO: fuera la moneda editable, la casilla de
  // aceptación, la parrilla de horas, los IDs como campos y el editor de
  // líneas — las líneas se ENSEÑAN en solo lectura («What the document
  // shows») y el desglose de dinero se queda editable.
  assert.ok(!scanner.includes("incomeReviewAccepted"), "the review-acceptance checkbox state must be gone")
  assert.ok(!scanner.includes("I reviewed the income details and accept"), "the review-acceptance checkbox must be gone")
  assert.ok(!scanner.includes("Currency<input"), "the editable currency field must be gone")
  assert.ok(!scanner.includes("Trip / order ID<input"), "the trip id must stop being a field")
  assert.ok(!scanner.includes("Request / accepted time"), "the times grid must be gone")
  assert.ok(!scanner.includes("Time to pickup"), "the times grid must be gone")
  assert.ok(!scanner.includes("Voucher number<input"), "the voucher number must stop being a field")
  assert.ok(!scanner.includes("Confirmation number<input"), "the confirmation number must stop being a field")
  assert.ok(!scanner.includes("Reference ID<input"), "the reference id must stop being a field")
  assert.ok(!scanner.includes("Pickup / origin<input"), "pickup must stop being a field in this review")
  assert.ok(scanner.includes("+ Add a line"), "§261: Miguel ordered a box per detected line plus a way to add the missing one")
  assert.ok(!scanner.includes("Source note (optional)"), "the per-line note field must be gone")
  assert.ok(!scanner.includes("Every earning / adjustment line"), "the line EDITOR must be gone")
  assert.ok(scanner.includes("Money breakdown — one box per line detected"), "§261: every detected money line shows in its own editable box")
  assert.ok(scanner.includes("Filled in by the scanner."), "the review must say the scanner fills it — no hunting")
  // Lo esencial se queda: plataforma, desglose y el tipo de documento
  // (éste se deja a propósito: decide si nace un viaje — duda reportada).
  assert.ok(scanner.includes(">Platform"), "the platform selector stays")
  assert.ok(scanner.includes('"Gross"'), "the money breakdown stays")
  assert.ok(scanner.includes(">Document type"), "document type stays (reported doubt: it decides whether a trip is born)")
})

/**
 * §131 (Miguel, 2026-12-08, con sus 3 ejemplos): los vouchers/ganancias
 * de Classic Ryde se escanean en el mismo sitio y el formato se aprende.
 * Ejemplo 1: el popup de ganancias del job 2462161 (11/25/26) — Base Fare
 * $59.00, Tolls & Parking $7.46, Grand Total $66.46, Owed to Base ($2.95),
 * Amount Earned $63.51. El popup NO imprime el nombre de la base.
 */
function classicRydePopupDraft(): PlatformIncomeDraft {
  return {
    schemaVersion: 1,
    platform: "unknown",
    platformIdentified: false,
    documentType: "voucher",
    date: "2026-11-25",
    pickupTime: "11:15 AM",
    dropoffTime: "12:02 PM",
    pickup: "43-72 Robinson St Queens NY, Flushing, QU",
    dropoff: "525 E 68th St Manhattan NY, NYC, NY",
    tripId: "2462161",
    lineItems: [
      { id: "base", label: "Base Fare", kind: "base_fare", amount: 59 },
      { id: "tolls", label: "Tolls & Parking", kind: "toll", amount: 7.46 },
      { id: "fee", label: "Owed to Base", kind: "fee", amount: -2.95 },
    ],
    grossAmount: 66.46,
    netAmount: 63.51,
    displayedTotal: 63.51,
    reconcileBasis: "net",
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: "Job 2462161 CH Base Fare 59.00 Tolls & Parking 7.46 Grand Total 66.46 Owed to Base (2.95) Amount Earned 63.51 Robinson Flushing Queens Manhattan",
  }
}

test("§131 Classic Ryde earnings popup (example 1): the breakdown closes by the base's own layout — Gross 66.46 / Deductions 2.95 / Net 63.51", () => {
  const draft = completeIncomeTotals(classicRydePopupDraft())
  assert.equal(draft.grossAmount, 66.46) // 59.00 + 7.46
  assert.equal(draft.deductionsTotal, 2.95) // Owed to Base
  assert.equal(draft.netAmount, 63.51) // 66.46 − 2.95 = Amount Earned
  assert.equal(reconcilePlatformIncome(draft).status, "balanced")
  // El popup no imprime el nombre de la base: la plataforma NO se adivina.
  assert.equal(draft.platformIdentified, false)
  assert.equal(draft.platform, "unknown")
  // Con la plataforma confirmada, el viaje reproduce el documento entero.
  const confirmed: PlatformIncomeDraft = { ...draft, platform: "classic_ryde", platformIdentified: true }
  const trip = buildTripFromPlatformIncome({ id: "trip-cr-popup", entryId: "income-cr-popup", amount: 63.51, date: "2026-11-25", draft: confirmed, nowIso: "2026-11-25T16:15:00.000Z", fallbackTime: "11:15" })
  assert.equal(trip.platform, "Classic Ryde")
  assert.equal(trip.earnings, 59) // Base Fare
  assert.equal(trip.toll, 7.46) // Tolls & Parking
  assert.equal(trip.platformFee, 2.95) // Owed to Base
  assert.equal(round2(grossOf(trip)), 59) // §277: 59 + reembolso 7.46 − toll pagado 7.46
  assert.equal(round2(netOf(trip)), 56.05) // 59 − fee 2.95
  assert.equal(trip.ref, "2462161")
  assert.equal(tripDateOf(trip), "2026-11-25")
  // El popup SÍ trae número (su Job #): ninguna marca de «sin referencia».
  assert.ok(!draft.uncertainFields.includes(NO_REFERENCE_MARK))
  // Auditoría campo por campo (extracción máxima, Miguel 16:09 EST):
  // NADA de lo que la foto enseña queda fuera del registro.
  assert.equal(draft.date, "2026-11-25") // el encabezado «11/25/26 - 11:15 AM»
  assert.equal(draft.pickupTime, "11:15 AM") // la hora junto a la recogida
  assert.equal(draft.dropoffTime, "12:02 PM") // la hora junto a la dejada
  assert.equal(trip.time, "11:15")
  assert.equal(trip.pickup, "43-72 Robinson St Queens NY, Flushing, QU") // dirección + línea de ciudad
  assert.equal(trip.dropoff, "525 E 68th St Manhattan NY, NYC, NY")
  assert.ok(draft.sourceText!.includes("CH")) // el canal «CH» no tiene campo: vive en la transcripción del registro
  assert.ok(draft.sourceText!.includes("2462161"))
})

test("§131 fingerprint learning: a confirmed Classic Ryde popup teaches the format — the NEXT popup of the same layout is recognized alone", () => {
  let learned: LearnedIncomeFingerprint[] = []
  learned = learnIncomeFingerprint(learned, { ...classicRydePopupDraft(), platform: "classic_ryde", platformIdentified: true }, "classic_ryde", "2026-11-25T17:00:00.000Z")
  assert.equal(learned.length, 1)
  assert.equal(learned[0].labels["base fare"], "base_fare")
  assert.equal(learned[0].labels["tolls & parking"], "toll")
  assert.equal(learned[0].labels["owed to base"], "fee")

  // El siguiente popup (otro job, otros montos) llega SIN identificar y
  // con las líneas sin campo: la huella lo reconoce y lo clasifica solo.
  const next: PlatformIncomeDraft = {
    ...classicRydePopupDraft(),
    tripId: "2463000",
    date: "2026-11-26",
    lineItems: [
      { id: "base", label: "Base Fare", kind: "unknown", amount: 70 },
      { id: "tolls", label: "Tolls & Parking", kind: "unknown", amount: 5 },
      { id: "fee", label: "Owed to Base", kind: "unknown", amount: -3.5 },
    ],
    grossAmount: 75,
    netAmount: 71.5,
    displayedTotal: 71.5,
    sourceText: "Job 2463000 CH Base Fare 70.00 Tolls & Parking 5.00 Grand Total 75.00 Owed to Base (3.50) Amount Earned 71.50 Robinson Flushing Queens Manhattan",
  }
  const populated = applyLearnedIncomeFormat(learned, next)
  assert.equal(populated.platform, "classic_ryde")
  assert.equal(populated.platformIdentified, true)
  assert.equal(populated.lineItems[0].kind, "base_fare")
  assert.equal(populated.lineItems[1].kind, "toll")
  assert.equal(populated.lineItems[2].kind, "fee")
})

/**
 * Ejemplo 2: la lista «Ready to Pay» del 11/24/26 — 5 jobs visibles con
 * sus Amount Earned; el total impreso del día ($239.12) es la suma de
 * las filas. (El grupo del 11/23 viene colapsado: sin filas, sin jobs.)
 */
const READY_TO_PAY_1124 = [
  { tripId: "2460096", time: "9:00 AM", pickup: "88-55 199th St Hollis, QU", dropoff: "301 E 17 St NYC", netAmount: 66.36 },
  { tripId: "2460678", time: "9:52 AM", pickup: "301 E 17 St NYC", dropoff: "409 Eastern Pkwy Prospect, BK", netAmount: 44.65 },
  { tripId: "2460621", time: "11:30 AM", pickup: "260 Penn St Williamsburg, BK", dropoff: "51 W 51 St NYC", netAmount: 46.55 },
  { tripId: "2460246", time: "3:55 PM", pickup: "61 E 77 St NYC", dropoff: "238 W 106 St NYC", netAmount: 18.05 },
  { tripId: "2460822", time: "4:34 PM", pickup: "1468 Madison Ave NYC", dropoff: "85-52 151st St Jamaica, QU", netAmount: 63.51 },
]

test("§131 Ready to Pay list (example 2): FIVE individual trips by job # — the printed day total 239.12 is exactly the sum of the rows", () => {
  const trips = READY_TO_PAY_1124.map((row) =>
    buildTripFromPlatformIncome({
      id: `trip-cr-list-${row.tripId}`,
      entryId: `income-cr-list-${row.tripId}`,
      amount: row.netAmount,
      date: "2026-11-24",
      draft: incomeDraftFromListRow({ platform: "classic_ryde", platformIdentified: true, row: { ...row, date: "2026-11-24" } }),
      nowIso: "2026-11-24T22:00:00.000Z",
      fallbackTime: "09:00",
    }),
  )
  assert.equal(trips.length, 5)
  assert.deepEqual(trips.map((t) => t.ref), ["2460096", "2460678", "2460621", "2460246", "2460822"])
  for (const t of trips) {
    assert.equal(t.platform, "Classic Ryde")
    assert.equal(tripDateOf(t), "2026-11-24")
    assert.equal(t.isVoucher, true)
  }
  // Añadido de Miguel (16:07 EST): la ruta de CADA fila queda LLENA en su
  // viaje, tal como la lista la imprime — nada de montos con la ruta a medias.
  for (let i = 0; i < trips.length; i++) {
    assert.equal(trips[i].pickup, READY_TO_PAY_1124[i].pickup)
    assert.equal(trips[i].dropoff, READY_TO_PAY_1124[i].dropoff)
    assert.ok(trips[i].pickup.length > 0 && trips[i].dropoff.length > 0)
  }
  // Y la HORA de cada fila también aterriza en su viaje (16:09 EST).
  assert.deepEqual(trips.map((t) => t.time), ["09:00", "09:52", "11:30", "15:55", "16:34"])
  const totals = headerTotals(dayTrips(trips, "2026-11-24"))
  assert.equal(totals.count, 5)
  assert.equal(totals.net, 239.12) // 66.36 + 44.65 + 46.55 + 18.05 + 63.51
  assert.equal(totals.gross, 239.12)
  const groups = groupByPlatform(dayTrips(trips, "2026-11-24"))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].platform, "Classic Ryde")
  assert.equal(groups[0].net, 239.12)
})

/**
 * Ejemplo 3: la foto de despacho del MISMO job 2460822 — Conf# 2460822,
 * Voucher 1980693700-B, RefId 1980693700-426831024, pasajero Rahman, Md,
 * Charges $59.00. La lista aporta el neto; el despacho, el cargo y la
 * identidad; el popup, el desglose. Un solo viaje, contado una vez.
 */
function classicRydeDispatchDraft(): PlatformIncomeDraft {
  return {
    schemaVersion: 1,
    platform: "classic_ryde",
    platformIdentified: true,
    platformEvidence: "Company line shows 'Classic Ryde'",
    documentType: "voucher",
    date: "2026-11-24",
    pickupTime: "4:34 PM",
    // Las direcciones COMPLETAS tal como la foto las imprime, con sus
    // cruces y su ciudad (añadido de Miguel, 2026-12-08 16:07 EST).
    pickup: "1468 Madison Ave (E 99 St / E 101 St): NYC",
    dropoff: "85-52 151st St (85th Ave / 85th Dr) Jamaica, QU",
    passengerName: "Rahman, Md",
    tripId: "2460822",
    confirmationNo: "2460822",
    voucherNo: "1980693700-B",
    referenceId: "1980693700-426831024",
    lineItems: [{ id: "charges", label: "Charges", kind: "base_fare", amount: 59 }],
    displayedTotal: 59,
    reconcileBasis: null,
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: "Classic Ryde dispatch — passenger Rahman, Md — Conf# 2460822 Voucher 1980693700-B Charges 59.00",
  }
}

test("§131 anti-duplicate by job # (example 3): dispatch photo + list row of job 2460822 are ONE enriched trip — the printed net wins, counted once", () => {
  const dispatch = completeIncomeTotals(classicRydeDispatchDraft())
  assert.equal(dispatch.grossAmount, 59) // el despacho solo trae el cargo
  assert.equal(dispatch.netAmount, 59)
  const tripBefore = buildTripFromPlatformIncome({ id: "trip-cr-2460822", entryId: "income-cr-dispatch", amount: 59, date: "2026-11-24", draft: dispatch, nowIso: "2026-11-24T21:34:00.000Z", fallbackTime: "16:34" })
  assert.equal(netOf(tripBefore), 59)
  // TODO lo que la foto muestra queda LLENO en el viaje: ruta completa
  // con cruces y ciudad, y los números del voucher + el pasajero como
  // DATOS del registro (añadidos de Miguel, 16:06 y 16:07 EST).
  assert.equal(tripBefore.pickup, "1468 Madison Ave (E 99 St / E 101 St): NYC")
  assert.equal(tripBefore.dropoff, "85-52 151st St (85th Ave / 85th Dr) Jamaica, QU")
  assert.equal((tripBefore.raw as any)?.voucherNo, "1980693700-B")
  assert.equal((tripBefore.raw as any)?.referenceId, "1980693700-426831024")
  assert.equal((tripBefore.raw as any)?.confirmationNo, "2460822")
  assert.equal((tripBefore.raw as any)?.passengerName, "Rahman, Md")
  assert.equal(tripBefore.ref, "2460822")
  assert.equal(tripBefore.time, "16:34") // «Tue 11/24/26 4:34 PM» de la foto, en el viaje

  const listRowDraft = incomeDraftFromListRow({ platform: "classic_ryde", row: { tripId: "2460822", date: "2026-11-24", time: "4:34 PM", pickup: "1468 Madison Ave NYC", dropoff: "85-52 151st St Jamaica, QU", netAmount: 63.51 } })
  assert.equal(incomeDraftsSameTrip(dispatch, listRowDraft), true)
  const merged = mergeIncomeDraftEnrichment(dispatch, listRowDraft)
  // El neto impreso de la lista (Amount Earned) manda sobre el cargo pelado.
  assert.equal(merged.netAmount, 63.51)
  assert.equal(merged.displayedTotal, 63.51)
  assert.equal(merged.voucherNo, "1980693700-B") // la identidad del despacho se conserva
  assert.equal(merged.referenceId, "1980693700-426831024")
  // La ruta COMPLETA del despacho manda: la forma corta de la fila de la
  // lista nunca pisa la dirección entera que la foto de despacho trajo.
  assert.equal(merged.pickup, "1468 Madison Ave (E 99 St / E 101 St): NYC")
  assert.equal(merged.dropoff, "85-52 151st St (85th Ave / 85th Dr) Jamaica, QU")
  assert.equal(merged.passengerName, "Rahman, Md")
  const amounts = incomeTripAmounts(merged, 63.51)
  assert.deepEqual(amounts, { earnings: 63.51, tips: 0, toll: 0, tollReimbursed: 0, platformFee: 0 })
  const tripAfter: Trip = { ...tripBefore, earnings: amounts.earnings, tips: amounts.tips, toll: amounts.toll, platformFee: amounts.platformFee }
  assert.equal(round2(netOf(tripAfter)), 63.51)
  const totals = headerTotals(dayTrips([tripAfter], "2026-11-24"))
  assert.equal(totals.count, 1) // UN solo viaje: jamás dos
  assert.equal(totals.net, 63.51)

  // Cuando llega el POPUP de ese mismo job, su desglose manda entero.
  const popupSameJob: PlatformIncomeDraft = { ...classicRydePopupDraft(), tripId: "2460822", date: "2026-11-24" }
  const enriched = mergeIncomeDraftEnrichment(merged, popupSameJob)
  assert.equal(enriched.grossAmount, 66.46)
  assert.equal(enriched.netAmount, 63.51)
  assert.deepEqual(incomeTripAmounts(enriched, 63.51), { earnings: 59, tips: 0, toll: 7.46, tollReimbursed: 7.46, platformFee: 2.95 })
  // Y en orden inverso el desglose guardado NUNCA se degrada por la fila pelada.
  const notDowngraded = mergeIncomeDraftEnrichment(enriched, listRowDraft)
  assert.equal(notDowngraded.grossAmount, 66.46)
  assert.equal(notDowngraded.netAmount, 63.51)
  // Otro job NO es el mismo viaje.
  assert.equal(incomeDraftsSameTrip(dispatch, { ...listRowDraft, tripId: "2460096" }), false)
})

test("§131 addendum (Miguel, 16:06 EST): a voucher with NO number visible is born with the no-reference mark — never a silent hole", () => {
  const bare: PlatformIncomeDraft = { ...classicRydePopupDraft(), tripId: undefined, voucherNo: undefined, confirmationNo: undefined, referenceId: undefined }
  assert.equal(voucherReferenceMissing(bare), true)
  const marked = markVoucherWithoutReference(bare)
  assert.ok(marked.uncertainFields.includes(NO_REFERENCE_MARK))
  // Idempotente: la marca no se duplica.
  assert.equal(markVoucherWithoutReference(marked).uncertainFields.filter((f) => f === NO_REFERENCE_MARK).length, 1)
  // Con CUALQUIER número visible no hay marca (el popup trae su Job #).
  assert.equal(voucherReferenceMissing(classicRydePopupDraft()), false)
  assert.ok(!markVoucherWithoutReference(classicRydePopupDraft()).uncertainFields.includes(NO_REFERENCE_MARK))
  assert.ok(!markVoucherWithoutReference(classicRydeDispatchDraft()).uncertainFields.includes(NO_REFERENCE_MARK))
  // Un documento que NO es voucher no se marca aunque no traiga números.
  const receipt: PlatformIncomeDraft = { ...bare, documentType: "trip_receipt" }
  assert.ok(!markVoucherWithoutReference(receipt).uncertainFields.includes(NO_REFERENCE_MARK))
})

test("§131 maximal extraction (Miguel, 16:09 EST): the COLLAPSED 11/23 group — $49.40 seen, jobs NOT visible — lands as a marked inbox record: no invented job, no trip, nothing lost", () => {
  const placeholder = incomeDraftFromCollapsedGroup({ platform: "classic_ryde", platformIdentified: false, group: { date: "2026-11-23", trips: 1, total: 49.4 } })
  assert.equal(placeholder.documentType, "trip_list")
  assert.equal(placeholder.date, "2026-11-23") // la fecha del encabezado, guardada
  assert.equal(placeholder.displayedTotal, 49.4) // su total impreso, guardado
  assert.equal(placeholder.netAmount, 49.4)
  assert.ok(placeholder.uncertainFields.includes("collapsed_day_group_jobs_not_visible"))
  assert.ok(placeholder.uncertainFields.includes(NO_REFERENCE_MARK)) // sin job #: marcado, no silencioso
  // Jamás nace un viaje de un encabezado colapsado: no suma en ningún total.
  assert.equal(isTripLikeIncomeDraft(placeholder), false)
  // Su identidad anti-duplicado es semántica (plataforma+tipo+fecha+total):
  // re-escanear la misma lista no duplica ni el marcador.
  assert.equal(
    platformIncomeDuplicateKey({ platform: placeholder.platform, documentType: placeholder.documentType, date: placeholder.date, displayedTotal: placeholder.displayedTotal }),
    "semantic:classic_ryde:trip_list:2026-11-23:4940",
  )
})

test("§131 wiring: the list saves row by row, the capture ties to the first row, and the review shows the jobs before saving", async () => {
  const { readFileSync } = await import("node:fs")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  const appRoot = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")

  // El lector devuelve las filas saneadas y la guía prohíbe inventar
  // filas para un encabezado de día colapsado.
  assert.ok(route.includes("listTrips"), "the reader must return the list rows")
  assert.ok(route.includes("NEVER invent a job row"), "a collapsed day header must never invent jobs")
  // El escáner guarda fila por fila y enseña los jobs en la revisión.
  assert.ok(scanner.includes("incomeDraftFromListRow"), "each row must save as its own trip draft")
  assert.ok(scanner.includes("Jobs in this list — each one saves as its own trip"), "the review must show the jobs before saving")
  assert.ok(scanner.includes("i === 0 ? incomeScanIdRef.current || undefined : undefined"), "the phone capture ties to the first row's record (§130)")
  // El desglose de UN documento no se enseña en modo lista.
  assert.ok(scanner.includes("incomeListTrips.length === 0 && (<div"), "the single-document breakdown stays hidden for a list")
  // El app enriquece el viaje enlazado con el dinero fundido.
  assert.ok(appRoot.includes("mergeIncomeDraftEnrichment"), "the app must merge the same job's drafts")
  assert.ok(appRoot.includes("incomeTripAmounts(merged, updatedEntry.amount)"), "the linked trip must be updated with the merged money")
  // Añadidos 16:06/16:07 EST: los números SIEMPRE se piden y se guardan,
  // la ruta se pide COMPLETA, y el voucher sin número nace marcado.
  assert.ok(route.includes("ALWAYS return EVERY number the document prints"), "the reader must always extract the voucher/invoice/reference numbers")
  assert.ok(route.includes("COMPLETE origin and destination exactly as printed"), "the reader must return the full route, cross streets included")
  assert.ok(route.includes("MAXIMUM extraction"), "the reader must extract everything visible — nothing stays only in the photo")
  assert.ok(route.includes("collapsedGroups"), "a collapsed day group must travel back as data, not be dropped")
  assert.ok(scanner.includes("markVoucherWithoutReference"), "a voucher without any number must be born with its visible mark")
  assert.ok(scanner.includes("passengerName"), "the passenger printed on the document must travel into the record")
  assert.ok(scanner.includes("incomeDraftFromCollapsedGroup"), "a collapsed group must land as a marked inbox record")
})

/**
 * §132 (Miguel, 2026-12-08, llamada ~16:43–16:49 EST): TRES frentes.
 * (1) UNA foto con VARIOS viajes separados — cada uno con su total —
 *     debe leerlos TODOS: el otro día subió una y solo leyó uno.
 * (2) VARIAS fotos a la vez: cada una su propio registro (él va a
 *     mandar los viajes por separado, una foto por viaje); dos fotos
 *     que se ven IGUALES pero son viajes distintos NO se juntan — el
 *     número manda.
 * (3) LA BAJADA DEL INBOX: un ítem que es un viaje y quedó sin el suyo
 *     (el Uber de $42.41 guardado antes de §126) baja con su viaje
 *     creado, sin duplicar.
 * Y la verificación de totales que pidió en la misma llamada: los
 * grupos por plataforma y el Gross del día cuadran con los viajes
 * escaneados — el daño de §126 no volvió.
 */

test("§132 one photo with SEVERAL separate trips (another platform): every trip is read and born — none lost in silence", () => {
  // Una pantalla de ganancias de Uber con TRES viajes visibles, cada
  // uno con su número y su total; dos traen su desglose impreso.
  const rows = [
    { tripId: "uber-t1", date: DAY, time: "9:02 AM", pickup: "JFK Airport, Queens, NY", dropoff: "350 5th Ave, New York, NY", grossAmount: 30, deductionsTotal: 2.5, netAmount: 27.5, displayedTotal: 27.5 },
    { tripId: "uber-t2", date: DAY, time: "11:47 AM", pickup: "LaGuardia Airport, Queens, NY", dropoff: "120 E 86th St, New York, NY", grossAmount: 22.4, deductionsTotal: 0, netAmount: 22.4, displayedTotal: 22.4 },
    { tripId: "uber-t3", date: DAY, time: "2:15 PM", pickup: "Penn Station, New York, NY", dropoff: "1 MetLife Stadium Dr, East Rutherford, NJ", netAmount: 15.75, displayedTotal: 15.75 },
  ]
  const trips = rows.map((row, i) =>
    buildTripFromPlatformIncome({
      id: `trip-uber-multi-${row.tripId}`,
      entryId: `income-uber-multi-${row.tripId}`,
      amount: row.netAmount,
      date: DAY,
      draft: incomeDraftFromListRow({ platform: "uber", platformIdentified: true, row }),
      nowIso: "2026-12-08T22:00:00.000Z",
      fallbackTime: "09:00",
    }),
  )
  // TODOS nacen — antes solo nacía el primero.
  assert.equal(trips.length, 3)
  assert.deepEqual(trips.map((t) => t.ref), ["uber-t1", "uber-t2", "uber-t3"])
  // Cada uno con SU dinero: el desglose de la fila manda en su viaje.
  assert.equal(grossOf(trips[0]), 30)
  assert.equal(netOf(trips[0]), 27.5)
  assert.equal(grossOf(trips[1]), 22.4)
  assert.equal(netOf(trips[2]), 15.75)
  // El cuadre del conjunto: la suma de los viajes ES el total impreso.
  const rowsNet = rows.reduce((s, r) => s + r.netAmount, 0)
  assert.equal(round2(rowsNet), 65.65)
  const totals = headerTotals(dayTrips(trips, DAY))
  assert.equal(totals.count, 3)
  assert.equal(totals.net, 65.65)
  assert.equal(totals.gross, 68.15) // 30.00 + 22.40 + 15.75
  const groups = groupByPlatform(dayTrips(trips, DAY))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].platform, "Uber")
  assert.equal(groups[0].net, 65.65)
})

test("§132 the NUMBER rules: two look-alike Classic Ryde photos with different job numbers are TWO trips — never merged by similarity", () => {
  // Las dos fotos que Miguel mandó se veían iguales — misma base,
  // misma fecha, mismo cargo $59.00 — y eran DOS viajes. Solo el
  // número las distingue, y el número manda.
  const a = { ...classicRydeDispatchDraft(), tripId: "2461001", confirmationNo: "2461001" }
  const b = { ...classicRydeDispatchDraft(), tripId: "2461002", confirmationNo: "2461002" }
  assert.equal(incomeDraftsSameTrip(a, b), false)
  const keyA = platformIncomeDuplicateKey({ platform: a.platform, documentType: a.documentType, date: a.date, tripId: a.tripId, displayedTotal: a.displayedTotal })
  const keyB = platformIncomeDuplicateKey({ platform: b.platform, documentType: b.documentType, date: b.date, tripId: b.tripId, displayedTotal: b.displayedTotal })
  assert.notEqual(keyA, keyB)
  assert.equal(isPlatformIncomeDuplicate([{ duplicateKey: keyA }], { platform: b.platform, documentType: b.documentType, date: b.date, tripId: b.tripId, displayedTotal: b.displayedTotal }), false)
  // Y SIN número tampoco hay fusión por parecido: misma plataforma,
  // misma fecha, mismo monto — dos escaneos distintos, dos claves.
  const noNumA = platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, scanId: "scan-a" })
  const noNumB = platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, scanId: "scan-b" })
  assert.notEqual(noNumA, noNumB)
  assert.equal(isPlatformIncomeDuplicate([{ duplicateKey: noNumA }], { platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, scanId: "scan-b" }), false)
  // La MISMA foto sí es duplicado (su hash manda), y el mismo escaneo
  // sin número conserva su clave (scan:).
  assert.equal(
    platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, imageHash: "FOTO1", scanId: "scan-a" }),
    platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, imageHash: "foto1", scanId: "scan-b" }),
  )
  assert.equal(noNumA, platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, scanId: "scan-a" }))
  // Los dos viajes parecidos NACEN y SUMAN los dos: 59 + 59.
  const trips = [a, b].map((draft, i) =>
    buildTripFromPlatformIncome({ id: `trip-cr-twin-${i}`, entryId: `income-cr-twin-${i}`, amount: 59, date: "2026-11-24", draft, nowIso: "2026-11-24T22:00:00.000Z", fallbackTime: "09:00" }),
  )
  const groups = groupByPlatform(dayTrips(trips, "2026-11-24"))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].platform, "Classic Ryde")
  assert.equal(groups[0].gross, 118)
  assert.equal(groups[0].net, 118)
})

test("§132 the inbox comes DOWN: the pre-§126 Uber $42.41 (saved when the scanner was inbox-only) gets its trip — and every guard against double-counting holds", () => {
  const stuckEntry = { id: "income-uber-4241", amount: 42.41, date: DAY, platformIncome: uberDraftFromPhoto() }
  // Sin viajes: el ítem atascado ES candidato y baja.
  const candidates = scannedIncomeBackfillCandidates({ entries: [stuckEntry], trips: [] })
  assert.equal(candidates.length, 1)
  assert.equal(candidates[0].entryId, "income-uber-4241")
  const trip = buildTripFromPlatformIncome({ id: "trip-uber-backfill", entryId: candidates[0].entryId, amount: candidates[0].amount, date: candidates[0].date, draft: candidates[0].draft, nowIso: "2026-12-08T22:30:00.000Z", fallbackTime: "09:00" })
  const totals = headerTotals(dayTrips([trip], DAY))
  assert.equal(totals.gross, 42.41) // el $42.41 por fin suma
  assert.equal(totals.net, 42.41)
  const groups = groupByPlatform(dayTrips([trip], DAY))
  assert.equal(groups[0].platform, "Uber")
  assert.equal(groups[0].gross, 42.41)
  // Ya enlazado → no baja otra vez.
  assert.equal(scannedIncomeBackfillCandidates({ entries: [stuckEntry], trips: [trip] }).length, 0)
  // Un viaje con su misma duplicateKey (image:uber4241) → tampoco.
  assert.equal(scannedIncomeBackfillCandidates({ entries: [stuckEntry], trips: [{ raw: { incomeDuplicateKey: "image:uber4241" } }] }).length, 0)
  // La fusión §128 viva de ese ítem → la bajada no lo toca.
  assert.equal(scannedIncomeBackfillCandidates({ entries: [stuckEntry], trips: [], pendingFillEntryId: "income-uber-4241" }).length, 0)
  // §133 corrige la lectura del sello: sellado por §132 (sin id de
  // viaje) y SIN viaje en pie ya NO es «no baja nunca» — es «su viaje
  // se perdió» y vuelve a bajar (la foto de Miguel, 17:17 EST, probó
  // que el sello solo dejaba el ítem arriba para siempre). Lo que
  // jamás resucita es el viaje BORRADO a propósito: eso lo guarda la
  // tumba con el id del sello §133 — ver el test §133.
  assert.equal(scannedIncomeBackfillCandidates({ entries: [{ ...stuckEntry, tripBackfilledAt: "2026-12-08T22:30:00.000Z" }], trips: [] }).length, 1)
  // Un documento de PERÍODO no es un viaje: se queda en el inbox.
  const periodEntry = { id: "income-period-1", amount: 500, date: DAY, platformIncome: { ...uberDraftFromPhoto(), documentType: "earnings_summary" as const, tripId: undefined, duplicateKey: undefined } }
  assert.equal(scannedIncomeBackfillCandidates({ entries: [periodEntry], trips: [] }).length, 0)
  // Dos ítems del MISMO job (despacho + fila de la lista) bajan UNA vez.
  const dispatchEntry = { id: "income-cr-dispatch-2460822", amount: 59, date: "2026-11-24", platformIncome: classicRydeDispatchDraft() }
  const listEntry = { id: "income-cr-list-2460822", amount: 63.51, date: "2026-11-24", platformIncome: incomeDraftFromListRow({ platform: "classic_ryde", platformIdentified: true, row: { tripId: "2460822", date: "2026-11-24", netAmount: 63.51 } }) }
  assert.equal(scannedIncomeBackfillCandidates({ entries: [dispatchEntry, listEntry], trips: [] }).length, 1)
})

test("§133 the stamp is not the end: Miguel's exact stuck item (Uber $42.41, Pending review, §132-stamped, no trip) comes down — and a trip deleted on purpose never resurrects", () => {
  // EL ÍTEM EXACTO de la foto de Miguel (2026-12-08 17:17 EST):
  // REGISTER Dec 8 enseñaba el Uber de $42.41 en el PLATFORM INCOME
  // INBOX, «Rideshare Earnings · Pending review», y abajo «No trips
  // recorded yet» con GROSS/NET $0.00 — la bajada §132 no lo bajó.
  const miguelEntry = {
    id: "income-uber-4241",
    status: "pending_review",
    description: "Platform income",
    category: "Rideshare Earnings",
    amount: 42.41,
    date: DAY,
    platformIncome: uberDraftFromPhoto(),
  }
  // «Pending review» baja igual: el estado de revisión nunca es una
  // puerta para un documento de viaje con dinero y sin viaje.
  assert.equal(scannedIncomeBackfillCandidates({ entries: [miguelEntry], trips: [] }).length, 1)
  // LA FALLA: la pasada §132 lo selló y el viaje no quedó en pie. Con
  // la regla §132 el ítem quedaba arriba para siempre (candidates = 0
  // con solo ver el sello); con §133 un sello sin viaje y sin tumba
  // significa «viaje perdido» y el ítem vuelve a bajar.
  const sealedBy132 = { ...miguelEntry, tripBackfilledAt: "2026-12-08T22:08:00.000Z" }
  const healed = scannedIncomeBackfillCandidates({ entries: [sealedBy132], trips: [] })
  assert.equal(healed.length, 1)
  assert.equal(healed[0].entryId, "income-uber-4241")
  const trip = buildTripFromPlatformIncome({ id: "trip-uber-4241-healed", entryId: healed[0].entryId, amount: healed[0].amount, date: healed[0].date, draft: healed[0].draft, nowIso: "2026-12-08T22:20:00.000Z", fallbackTime: "09:00" })
  const totals = headerTotals(dayTrips([trip], DAY))
  assert.equal(totals.gross, 42.41) // por fin suma en el día
  assert.equal(totals.net, 42.41)
  const groups = groupByPlatform(dayTrips([trip], DAY))
  assert.equal(groups[0].platform, "Uber")
  assert.equal(groups[0].gross, 42.41)
  // Sellado §133 (con el id de su viaje) y el viaje en pie → no baja
  // otra vez: contado UNA vez.
  const sealedStanding = { ...miguelEntry, tripBackfilledAt: "2026-12-08T22:20:00.000Z", tripBackfilledTripId: trip.id }
  assert.equal(scannedIncomeBackfillCandidates({ entries: [sealedStanding], trips: [trip] }).length, 0)
  // Sellado con id, viaje ausente, SIN tumba → se perdió → baja.
  assert.equal(scannedIncomeBackfillCandidates({ entries: [sealedStanding], trips: [], deletedTripIds: [] }).length, 1)
  // Sellado con id, viaje ausente, CON tumba → Miguel lo borró a
  // propósito → no baja jamás.
  assert.equal(scannedIncomeBackfillCandidates({ entries: [sealedStanding], trips: [], deletedTripIds: [trip.id] }).length, 0)
})

test("§132 totals check (Miguel, same call): platform groups and the day Gross add up with the scanned trips — the §126 damage is NOT back", () => {
  // Día mixto 2026-11-24: la lista de Classic Ryde (5 viajes, $239.12)
  // + el recibo de Uber de $42.41 escaneado ese día.
  const crTrips = READY_TO_PAY_1124.map((row) =>
    buildTripFromPlatformIncome({
      id: `trip-cr-132-${row.tripId}`,
      entryId: `income-cr-132-${row.tripId}`,
      amount: row.netAmount,
      date: "2026-11-24",
      draft: incomeDraftFromListRow({ platform: "classic_ryde", platformIdentified: true, row: { ...row, date: "2026-11-24" } }),
      nowIso: "2026-11-24T22:00:00.000Z",
      fallbackTime: "09:00",
    }),
  )
  const uberTrip = buildTripFromPlatformIncome({
    id: "trip-uber-132",
    entryId: "income-uber-132",
    amount: 42.41,
    date: "2026-11-24",
    draft: { ...uberDraftFromPhoto(), date: "2026-11-24" },
    nowIso: "2026-11-24T22:00:00.000Z",
    fallbackTime: "09:00",
  })
  const day = dayTrips([...crTrips, uberTrip], "2026-11-24")
  const totals = headerTotals(day)
  assert.equal(totals.count, 6)
  assert.equal(totals.gross, 281.53) // 239.12 + 42.41
  assert.equal(totals.net, 281.53)
  const groups = groupByPlatform(day)
  assert.equal(groups.length, 2)
  const crGroup = groups.find((g) => g.platform === "Classic Ryde")!
  const uberGroup = groups.find((g) => g.platform === "Uber")!
  assert.equal(crGroup.gross, 239.12) // el grupo Classic Ryde, exacto
  assert.equal(crGroup.net, 239.12)
  assert.equal(uberGroup.gross, 42.41)
  // El día ES la suma de sus grupos — ni un centavo fuera.
  assert.equal(round2(groups.reduce((s, g) => s + g.gross, 0)), totals.gross)
  assert.equal(round2(groups.reduce((s, g) => s + g.net, 0)), totals.net)
  // Y el popup de Classic Ryde (11/25) reproduce su papel en su grupo:
  // Gross 66.46 (59 + 7.46 de peaje, que en Classic Ryde SÍ suma) y
  // Net 63.51 tras los $2.95 owed to base.
  const popupTrip = buildTripFromPlatformIncome({
    id: "trip-cr-popup-132",
    entryId: "income-cr-popup-132",
    amount: 63.51,
    date: "2026-11-25",
    draft: { ...classicRydePopupDraft(), platform: "classic_ryde", platformIdentified: true },
    nowIso: "2026-11-25T22:00:00.000Z",
    fallbackTime: "09:00",
  })
  assert.equal(round2(grossOf(popupTrip)), 59) // §277
  assert.equal(round2(netOf(popupTrip)), 56.05)
  const popupGroups = groupByPlatform(dayTrips([popupTrip], "2026-11-25"))
  assert.equal(round2(popupGroups[0].gross), 59) // §277
  assert.equal(round2(popupGroups[0].net), 56.05)
})

test("§132 wiring: batch upload with a queue, the general multi-trip reader, and the inbox backfill are all connected", async () => {
  const { readFileSync } = await import("node:fs")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  const appRoot = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")

  // La subida acepta VARIAS fotos y pasan por la cola — ninguna pisa
  // la revisión viva ni se pierde en silencio.
  assert.ok(scanner.includes("multiple"), "the upload input must accept several photos at once")
  assert.ok(scanner.includes("enqueueScanFiles"), "every photo must enter through the queue")
  assert.ok(scanner.includes("scanQueueRef"), "the queue must hold the waiting photos")
  assert.ok(scanner.includes("reviewPendingRef"), "a live review must never be wiped by the next photo")
  assert.ok(scanner.includes("advanceScanQueueOrClose"), "saving one photo must bring the next one in")
  assert.ok(scanner.includes("Photo {scanBatch.current} of {scanBatch.total}"), "the batch progress must be visible")
  // El lector general: una foto con varios viajes devuelve TODOS.
  assert.ok(route.includes("SEVERAL SEPARATE TRIPS"), "the reader must handle any multi-trip photo, not only the Ready to Pay list")
  assert.ok(route.includes("never just the first one"), "the reader must return every visible trip")
  assert.ok(route.includes("droppedListRows"), "a visible row without a job number must be reported, not silently lost")
  // La bajada del inbox está conectada en la raíz.
  assert.ok(appRoot.includes("scannedIncomeBackfillCandidates"), "the app must select the stuck trip items")
  assert.ok(appRoot.includes("backfillScannedIncomeTrips"), "the app must run the inbox backfill")
  assert.ok(appRoot.includes("tripBackfilledAt"), "a backfilled item must be stamped so a deleted trip never resurrects")
})

test("§133 wiring: the descent also runs where Miguel looks (REGISTER) and the stamp carries the trip id", async () => {
  const { readFileSync } = await import("node:fs")
  const appRoot = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  const register = readFileSync(new URL("../components/copiloto/register-screen.tsx", import.meta.url), "utf8")

  // REGISTER dispara la bajada al entrar y al cambiar el inbox — el
  // camino real de Miguel, no solo el arranque en frío de la app.
  assert.ok(register.includes("onInboxDescent"), "REGISTER must receive the descent trigger")
  assert.ok(appRoot.includes("onInboxDescent={backfillScannedIncomeTrips}"), "the app root must hand the descent to REGISTER")
  // El sello §133 guarda el id del viaje creado y la selección conoce
  // las tumbas: sellado sin viaje ni tumba = perdido → baja; con
  // tumba = borrado a propósito → jamás resucita.
  assert.ok(appRoot.includes("tripBackfilledTripId"), "the stamp must carry the created trip id")
  assert.ok(appRoot.includes("deletedTripIds"), "the descent must be told the tombstones")
})

test("§134: a scan whose reader returns a currency SYMBOL can no longer kill REGISTER — the code is normalized at every door and the render falls back to USD", async () => {
  // El lector de IA puede devolver el símbolo («$») o texto («US Dollar»)
  // en vez del código ISO: eso es lo que su prompt pide («code/symbol»).
  assert.equal(normalizeIncomeCurrency("$"), undefined)
  assert.equal(normalizeIncomeCurrency("US Dollar"), undefined)
  assert.equal(normalizeIncomeCurrency("USD$"), undefined)
  assert.equal(normalizeIncomeCurrency(""), undefined)
  assert.equal(normalizeIncomeCurrency(null), undefined)
  assert.equal(normalizeIncomeCurrency(undefined), undefined)
  assert.equal(normalizeIncomeCurrency(42), undefined)
  // Los códigos de verdad pasan, normalizados.
  assert.equal(normalizeIncomeCurrency("USD"), "USD")
  assert.equal(normalizeIncomeCurrency("usd"), "USD")
  assert.equal(normalizeIncomeCurrency(" eur "), "EUR")
  // La expresión EXACTA del render del inbox en REGISTER: con la moneda
  // envenenada de un ítem ya guardado, pintar NO lanza y sale en USD.
  const poisoned = "$"
  const rendered = new Intl.NumberFormat("en-US", { style: "currency", currency: normalizeIncomeCurrency(poisoned) || "USD" }).format(42.41)
  assert.equal(rendered, "$42.41")
  // Y la prueba de que el camino viejo sí era el crash:
  assert.throws(() => new Intl.NumberFormat("en-US", { style: "currency", currency: poisoned }), RangeError)
})

test("§134 wiring: the currency is normalized in the reader route, in the scanner draft, and at the REGISTER render", async () => {
  const { readFileSync } = await import("node:fs")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  const register = readFileSync(new URL("../components/copiloto/register-screen.tsx", import.meta.url), "utf8")

  assert.ok(route.includes("normalizeIncomeCurrency(cleanText((parsed as any).currency, 8))"), "the reader route must normalize the currency it returns")
  assert.ok(scanner.includes("currency: normalizeIncomeCurrency(r.currency)"), "the scanner must not copy the reader's raw currency into the draft")
  assert.ok(register.includes("normalizeIncomeCurrency(item.platformIncome?.currency) || \"USD\""), "REGISTER must render the inbox amount with the normalized currency")
  assert.ok(!register.includes("currency: item.platformIncome?.currency || \"USD\""), "the raw draft currency must never reach Intl.NumberFormat again")
})

test("§135 wiring: in REGISTER the PLATFORM INCOME INBOX paints BELOW the platform-grouped trips — the block moved whole, nothing else moved", async () => {
  const { readFileSync } = await import("node:fs")
  const register = readFileSync(new URL("../components/copiloto/register-screen.tsx", import.meta.url), "utf8")

  // El cuadro del escáner sigue existiendo, entero: header, subtítulo y chip PENDING.
  assert.ok(register.includes("PLATFORM INCOME INBOX"), "the inbox section must still exist in REGISTER")
  assert.ok(register.includes("Captured from TODAY · awaiting review and reconciliation"), "the inbox subtitle must be unchanged")
  assert.ok(register.includes("PENDING</span>"), "the inbox PENDING chip must be unchanged")

  // Orden en el render: los viajes agrupados por plataforma se pintan ANTES
  // que el inbox — el inbox es el último bloque de la zona de scroll.
  const groupsAt = register.indexOf("platformGroups.map((group)")
  const inboxAt = register.indexOf("PLATFORM INCOME INBOX")
  assert.ok(groupsAt > -1, "the platform groups must still render in REGISTER")
  assert.ok(inboxAt > groupsAt, "§135: the inbox must paint AFTER the platform-grouped trips (below them)")

  // Y sigue dentro de la misma zona de scroll de la página, no fuera:
  const scrollAt = register.indexOf("overflow-y-auto")
  assert.ok(scrollAt > -1 && scrollAt < groupsAt && scrollAt < inboxAt, "groups and inbox stay in the same scroll area")
})

// ---------------------------------------------------------------------------
// §136 (Miguel, 2026-12-09 ~10:19–10:23 EST): «Asegúrate que cuando yo esté
// escaneando lea bien esos vouchers. Toda la información la ponga: la
// invoice number, reference number, la plataforma, la fecha, todo.» Y el
// dato clave: en sus últimos screenshots el documento DICE el nombre de la
// plataforma ARRIBA — y el escáner puso OTRA. Causa probada en el código:
// la lista de plataformas del escáner de ingresos estaba cerrada en 7
// valores (prompt, saneador de la ruta, escáner, selector) y la mayoría
// de las plataformas reales de Miguel (Eco Ride, Aventus Ride, Limosys…)
// NO existían para el escáner: el nombre impreso no tenía puerta por
// donde entrar y el lector encajaba el documento en otra plataforma.
// ---------------------------------------------------------------------------

function classicPopupDraft136(): PlatformIncomeDraft {
  // Ejemplo 1 de Miguel: popup de ganancias de Classic Ryde, Job #2462161.
  return {
    schemaVersion: 1,
    platform: "classic_ryde",
    platformIdentified: false, // el popup NO imprime el nombre de la base (§131)
    documentType: "voucher",
    date: "2026-11-25",
    pickupTime: "11:15 AM",
    pickup: "43-72 Robinson St, Queens",
    dropoff: "525 E 68th St, Manhattan",
    tripId: "2462161",
    lineItems: [
      { id: "l1", label: "Base Fare", kind: "base_fare", amount: 59.0 },
      { id: "l2", label: "Tolls & Parking", kind: "toll", amount: 7.46 },
      { id: "l3", label: "Owed to Base", kind: "fee", amount: -2.95 },
    ],
    grossAmount: 66.46,
    deductionsTotal: 2.95,
    netAmount: 63.51,
    displayedTotal: 63.51,
    reconcileBasis: "net",
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: "Job #2462161 CH · Base Fare 59.00 · Tolls & Parking 7.46 · Grand Total 66.46 · Owed to Base (2.95) · Amount Earned 63.51",
  }
}

test("§136 field-by-field — Classic Ryde earnings popup (example 1): every visible datum lands in the record", () => {
  const draft = classicPopupDraft136()
  const trip = buildTripFromPlatformIncome({ id: "t-popup", entryId: "e-popup", amount: 63.51, date: "2026-11-25", draft, nowIso: "2026-12-09T15:00:00.000Z", fallbackTime: "00:00" })
  assert.equal(trip.platform, "Classic Ryde")
  assert.equal(trip.pickup, "43-72 Robinson St, Queens")
  assert.equal(trip.dropoff, "525 E 68th St, Manhattan")
  assert.equal(trip.time, "11:15") // la hora de recogida impresa, en el viaje
  assert.equal(trip.ref, "2462161") // el Job # es la referencia del viaje
  assert.equal(trip.isVoucher, true)
  // Desglose completo: Gross 66.46 (59.00 + 7.46) y Net 63.51 (− 2.95).
  assert.equal(trip.earnings, 59.0)
  assert.equal(trip.toll, 7.46)
  assert.equal(trip.platformFee, 2.95)
  assert.equal(grossOf(trip), 59) // §277: reembolso y pago se cancelan
  assert.equal(round2(netOf(trip)), 56.05)
  // §136: la hora de recogida queda guardada como DATO del registro.
  assert.equal((trip.raw as any).pickupTime, "11:15 AM")
  // El canal «CH», sin casilla propia, vive en la transcripción — no se pierde.
  assert.ok(draft.sourceText?.includes("CH"))
})

test("§136 field-by-field — Ready to Pay list (example 2): five jobs, five records, $239.12; the collapsed 11/23 group invents NO job", () => {
  const rows = [
    { tripId: "2460096", netAmount: 66.36 },
    { tripId: "2460678", netAmount: 44.65 },
    { tripId: "2460621", netAmount: 46.55 },
    { tripId: "2460246", netAmount: 18.05 },
    { tripId: "2460822", netAmount: 63.51 },
  ]
  let sum = 0
  for (const row of rows) {
    const draft = incomeDraftFromListRow({ platform: "classic_ryde", row: { ...row, date: "2026-11-24" } })
    const trip = buildTripFromPlatformIncome({ id: `t-${row.tripId}`, entryId: `e-${row.tripId}`, amount: row.netAmount, date: "2026-11-24", draft, nowIso: "2026-12-09T15:00:00.000Z", fallbackTime: "00:00" })
    assert.equal(trip.platform, "Classic Ryde")
    assert.equal(trip.ref, row.tripId)
    assert.equal(round2(netOf(trip)), row.netAmount)
    sum = Math.round((sum + round2(netOf(trip))) * 100) / 100
  }
  assert.equal(sum, 239.12)
  // El grupo colapsado del 23-nov: dinero visto, NINGÚN job inventado.
  const marker = incomeDraftFromCollapsedGroup({ platform: "classic_ryde", group: { date: "2026-11-23", trips: 1, total: 49.4 } })
  assert.equal(marker.displayedTotal, 49.4)
  assert.equal(marker.date, "2026-11-23")
  assert.equal(marker.tripId, undefined)
  assert.equal(isTripLikeIncomeDraft(marker), false) // no nace viaje de un encabezado colapsado
})

test("§136 field-by-field — dispatch photo (example 3) enriches the SAME record: voucher, RefId, Conf#, passenger and both times are record data", () => {
  const listDraft = incomeDraftFromListRow({ platform: "classic_ryde", row: { tripId: "2460822", date: "2026-11-24", netAmount: 63.51 } })
  const dispatchDraft: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "classic_ryde",
    platformIdentified: true,
    platformEvidence: "Company line shows 'Classic Ryde'",
    documentType: "voucher",
    date: "2026-11-24",
    pickupTime: "4:34 PM",
    tripId: "2460822",
    confirmationNo: "2460822",
    referenceId: "1980693700-426831024",
    voucherNo: "1980693700-B",
    passengerName: "Rahman, Md",
    pickup: "1468 Madison Ave (E 99 St / E 101 St): NYC",
    dropoff: "85-52 151st St (85th Ave / 85th Dr) Jamaica, QU",
    lineItems: [{ id: "l1", label: "Charges", kind: "base_fare", amount: 59.0 }],
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: "Conf# 2460822 · RefId 1980693700-426831024 · Voucher 1980693700-B · Rahman, Md · Charges 59.00",
  }
  assert.equal(incomeDraftsSameTrip(listDraft, dispatchDraft), true) // mismo job = mismo record
  const merged = mergeIncomeDraftEnrichment(listDraft, dispatchDraft)
  assert.equal(merged.voucherNo, "1980693700-B") // invoice/voucher number → su campo
  assert.equal(merged.referenceId, "1980693700-426831024") // reference number → su campo
  assert.equal(merged.confirmationNo, "2460822") // confirmation → su campo
  assert.equal(merged.passengerName, "Rahman, Md") // pasajero → dato del record (nota/detalle)
  assert.equal(merged.pickup, "1468 Madison Ave (E 99 St / E 101 St): NYC") // ruta COMPLETA con cross streets
  assert.equal(merged.dropoff, "85-52 151st St (85th Ave / 85th Dr) Jamaica, QU")
  assert.equal(merged.pickupTime, "4:34 PM")
  const trip = buildTripFromPlatformIncome({ id: "t-disp", entryId: "e-disp", amount: 63.51, date: "2026-11-24", draft: merged, nowIso: "2026-12-09T15:00:00.000Z", fallbackTime: "00:00" })
  const raw = trip.raw as any
  assert.equal(raw.voucherNo, "1980693700-B")
  assert.equal(raw.referenceId, "1980693700-426831024")
  assert.equal(raw.confirmationNo, "2460822")
  assert.equal(raw.passengerName, "Rahman, Md")
  assert.equal(raw.pickupTime, "4:34 PM") // §136: la hora queda guardada en el viaje
  assert.equal(round2(netOf(trip)), 63.51) // el neto impreso manda: contado UNA vez
})

test("§136 THE PRINTED NAME RULES: a document that prints 'Eco Ride' / 'Aventus Ride' at the top is BORN with that platform — and the printed name beats a learned fingerprint", () => {
  for (const [value, printed, registerName] of [
    ["eco_ride", "Eco Ride", "Eco Ride"],
    ["aventus_ride", "Aventus Ride", "Aventus Ride"],
    ["limosys", "Limosys", "Limosys"],
  ] as const) {
    assert.equal(registerPlatformForIncome(value), registerName)
    const draft: PlatformIncomeDraft = {
      schemaVersion: 1,
      platform: value,
      platformIdentified: true,
      platformEvidence: `Header shows '${printed}'`,
      documentType: "voucher",
      date: "2026-12-09",
      pickupTime: "9:05 AM",
      pickup: "1 Main St",
      dropoff: "2 Oak Ave",
      lineItems: [{ id: "l1", label: "Charges", kind: "base_fare", amount: 40 }],
      netAmount: 40,
      unrecognizedFields: [],
      uncertainFields: [],
      sourceText: `${printed} voucher limosys driver earnings amount earned`,
    }
    const trip = buildTripFromPlatformIncome({ id: `t-${value}`, entryId: `e-${value}`, amount: 40, date: "2026-12-09", draft, nowIso: "2026-12-09T15:00:00.000Z", fallbackTime: "00:00" })
    assert.equal(trip.platform, registerName)
    // Ni siquiera una huella aprendida de OTRA base con el mismo formato
    // Limosys puede renombrar un documento que imprime su plataforma:
    // el nombre impreso manda sobre la huella, siempre.
    const foreign = learnIncomeFingerprint([], { ...draft, platform: "classic_ryde", platformIdentified: true, platformEvidence: "Company line shows 'Classic Ryde'" }, "classic_ryde", "2026-12-09T15:00:00.000Z")
    const after = applyLearnedIncomeFormat(foreign, draft)
    assert.equal(after.platform, value)
    assert.equal(after.platformIdentified, true)
  }
})

test("§136 learning: a confirmed save teaches the format — the NEXT scan of the same format is recognized alone (printed-name platforms included)", () => {
  const confirmedEco: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "eco_ride",
    platformIdentified: true,
    platformEvidence: "Header shows 'Eco Ride'",
    documentType: "voucher",
    lineItems: [
      { id: "l1", label: "Trip Amount", kind: "base_fare", amount: 52 },
      { id: "l2", label: "Tolls & Parking", kind: "toll", amount: 5 },
    ],
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: "Eco Ride access-a-ride voucher earnings summary for driver",
  }
  // Guardado confirmado (con el nombre impreso) → la huella se aprende
  // bajo ESA plataforma: el aprendizaje se alimenta del nombre impreso.
  let fingerprints = learnIncomeFingerprint([], confirmedEco, "eco_ride", "2026-12-09T15:00:00.000Z")
  assert.equal(fingerprints.length, 1)
  assert.equal(fingerprints[0].platform, "eco_ride")
  // El siguiente scan del mismo formato SIN nombre visible se reconoce solo.
  const nextScan: PlatformIncomeDraft = {
    ...confirmedEco,
    platform: "unknown",
    platformIdentified: false,
    platformEvidence: undefined,
    lineItems: confirmedEco.lineItems.map((l) => ({ ...l, kind: "unknown" as const })),
  }
  const recognized = applyLearnedIncomeFormat(fingerprints, nextScan)
  assert.equal(recognized.platform, "eco_ride")
  assert.equal(recognized.platformIdentified, true)
  // Y el mapa de etiquetas aprendido clasifica las líneas sin campo.
  assert.equal(recognized.lineItems[0].kind, "base_fare")
  assert.equal(recognized.lineItems[1].kind, "toll")
  // Si Miguel elige la plataforma A MANO en un formato nuevo (el lector
  // no la identificó), ese guardado también enseña: el próximo scan de
  // ese formato sale solo con esa plataforma.
  const manualPick: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "unknown",
    platformIdentified: false,
    documentType: "voucher",
    lineItems: [{ id: "l1", label: "Charges", kind: "base_fare", amount: 61 }],
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: "Aventus Ride voucher dispatch earnings amount earned total",
  }
  fingerprints = learnIncomeFingerprint(fingerprints, manualPick, "aventus_ride", "2026-12-09T15:01:00.000Z")
  const nextAventus = applyLearnedIncomeFormat(fingerprints, { ...manualPick })
  assert.equal(nextAventus.platform, "aventus_ride")
})

test("§136 coverage: every platform the scanner can name maps to its OWN register platform — none falls into 'Other'", () => {
  for (const value of INCOME_PLATFORM_VALUES) {
    if (value === "other" || value === "unknown") continue
    assert.notEqual(registerPlatformForIncome(value), "Other", `${value} must map to its own register platform`)
  }
  assert.equal(registerPlatformForIncome("eco_ride"), "Eco Ride")
  assert.equal(registerPlatformForIncome("aventus_ride"), "Aventus Ride")
  assert.equal(registerPlatformForIncome("thoo" as never), "Other") // un valor inexistente sí cae a Other
})

test("§136 wiring: ONE platform list in the reader route, the scanner draft and the review selector — and the prompt carries the printed-name rule", async () => {
  const { readFileSync } = await import("node:fs")
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")

  assert.ok(route.includes("INCOME_PLATFORM_VALUES"), "the reader route must sanitize against the shared platform list")
  assert.ok(route.includes("THE PRINTED NAME RULES"), "the reader prompt must carry the printed-name rule")
  assert.ok(route.includes("\"aventus_ride\"") && route.includes("\"eco_ride\""), "the reader prompt enum must include the real bases")
  assert.ok(scanner.includes("INCOME_PLATFORM_VALUES"), "the scanner must accept the shared platform list, not its own closed list")
  assert.ok(!scanner.includes('"classic_ryde", "other"].includes'), "the scanner's old closed whitelist must be gone")
  assert.ok(scanner.includes('<option value="eco_ride">Eco Ride</option>'), "Miguel must be able to pick Eco Ride in the review")
  assert.ok(scanner.includes('<option value="aventus_ride">Aventus Ride</option>'), "Miguel must be able to pick Aventus Ride in the review")
})

test("§137 wiring: TODAY keeps ONLY the small §127 scanner icon — the SCAN pill is gone and no scanner function hung on it", async () => {
  const { readFileSync } = await import("node:fs")
  const entry = readFileSync(new URL("../components/copiloto/entry-screen.tsx", import.meta.url), "utf8")
  const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")

  // La píldora SCAN ya no existe en TODAY: ni el botón, ni su ruta, ni su icono.
  assert.ok(!entry.includes(">SCAN<"), "the SCAN pill label must be gone from TODAY")
  assert.ok(!entry.includes("onClick={onScan}"), "the pill's onScan route must be gone from TODAY")
  assert.ok(!entry.includes('aria-label="Scan"'), "the pill's button must be gone from TODAY")

  // El icono chiquito de §127 queda TAL CUAL: mismo handler, misma etiqueta, mismo tamaño.
  assert.ok(entry.includes('aria-label="Scan platform income"'), "the §127 small icon must stay")
  assert.ok(entry.includes("onClick={onScanIncome}"), "the small icon keeps its §127 handler")
  assert.ok(entry.includes("h-9 w-9"), "the small icon keeps its §127 size")
  assert.ok(app.includes("onScanIncome={() => {"), "the app must still wire the small icon")
  assert.ok(!app.includes("<EntryScreen onSave={saveNewFromEntry} trips={trips} shift={shift} onScan="), "the app no longer passes the pill's onScan to TODAY")

  // Ninguna función colgaba SOLO de la píldora:
  // (a) el escáner que abre el icono es el COMPLETO — su selector
  // EXPENSE/INCOME interno da también la ruta de gastos de la píldora;
  assert.ok(scanner.includes('d === "gasto" ? "Expense" : "Income"'), "the full scanner's EXPENSE/INCOME toggle must exist — the expense route survives the pill")
  // (b) la fusión en el viaje abierto (§128) vive en el guardado del
  // ingreso, no en el botón: sigue ahí, con su condición intacta.
  assert.ok(app.includes('if (tab === "ENTRY" && entryOpenTripRef.current)'), "the §128 open-trip merge must still guard the income save")
  // (c) la bandeja de escaneo (scan-inbox) tiene su PROPIO botón en el
  // app — nunca colgó de la píldora.
  assert.ok(app.includes("pickupScanInboxFile(inboxIds[0])"), "the scan-inbox tray keeps its own open route")
})

test("§138 closed-app cycle: a scan saved before the app closed comes DOWN on open and counts in REGISTER totals AND in TODAY — the pending evidence upload never gates it", () => {
  // El ítem quedó guardado (con su copia de evidencia TODAVÍA en el
  // teléfono, sin subir — el estado exacto que deja §130 al cerrar).
  const entry = {
    id: "income-closed-app-1",
    amount: 63.51,
    date: "2026-11-24",
    platformIncome: classicRydeDispatchDraft(),
    localEvidence: { state: "onDevice", sha256: "abc123" },
    evidence: undefined,
  }
  // Al abrir: es candidato aunque su foto nunca subió.
  const candidates = scannedIncomeBackfillCandidates({ entries: [entry], trips: [] })
  assert.equal(candidates.length, 1)
  const trip = buildTripFromPlatformIncome({ id: "trip-closed-app-1", entryId: candidates[0].entryId, amount: candidates[0].amount, date: candidates[0].date, draft: candidates[0].draft, nowIso: "2026-11-24T22:00:00.000Z", fallbackTime: "09:00" })
  // Cuenta en REGISTER (totales del día + grupo por plataforma) — la
  // foto de despacho sola trae su cargo impreso, $59.00…
  const totals = headerTotals(dayTrips([trip], "2026-11-24"))
  assert.equal(round2(totals.gross), 59)
  assert.equal(round2(totals.net), 59)
  assert.equal(groupByPlatform(dayTrips([trip], "2026-11-24"))[0].platform, "Classic Ryde")
  // …y en TODAY: su filtro es el mismo estado de viajes por fecha.
  assert.equal(tripDateOf(trip), "2026-11-24")
  // Segunda pasada con el viaje en pie: no baja otra vez (sin duplicar).
  assert.equal(scannedIncomeBackfillCandidates({ entries: [entry], trips: [trip] }).length, 0)
})

test("§138 no exceptions: an item whose money lives ONLY in its line items (totals zeroed) still descends and counts", () => {
  const linesOnly: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "eco_ride",
    platformIdentified: true,
    documentType: "trip_receipt",
    date: "2026-11-24",
    pickup: "12:40 PM · Shell, Rockaway Turnpike",
    dropoff: "JFK Airport, Queens",
    lineItems: [{ id: "fare", label: "Fare", kind: "base_fare", amount: 48.5 }],
    reconcileBasis: null,
    unrecognizedFields: [],
    uncertainFields: [],
  }
  const entry = { id: "income-lines-only", amount: 0, date: "2026-11-24", platformIncome: linesOnly }
  const candidates = scannedIncomeBackfillCandidates({ entries: [entry], trips: [] })
  assert.equal(candidates.length, 1, "money in the lines alone must be enough to descend")
  const trip = buildTripFromPlatformIncome({ id: "trip-lines-only", entryId: candidates[0].entryId, amount: candidates[0].amount, date: candidates[0].date, draft: candidates[0].draft, nowIso: "2026-11-24T22:00:00.000Z", fallbackTime: "09:00" })
  assert.equal(round2(grossOf(trip)), 48.5)
  assert.equal(round2(netOf(trip)), 48.5)
})

test("§138 printed toll: it lands in the trip's TOLL line — added into the breakdown for base platforms, recorded but NOT double-counted for Uber (Oct-19 rule)", () => {
  // Classic Ryde popup (§136 ejemplo 1): toll impreso $7.46.
  const popupTrip = buildTripFromPlatformIncome({ id: "trip-popup-toll", entryId: "income-popup-toll", amount: 63.51, date: "2026-11-25", draft: classicRydePopupDraft(), nowIso: "2026-11-25T17:00:00.000Z", fallbackTime: "09:00" })
  assert.equal(round2(popupTrip.toll), 7.46, "the printed toll is recorded in the trip's TOLL line")
  assert.equal(round2(popupTrip.earnings), 59, "the fare stays whole")
  assert.equal(round2(grossOf(popupTrip)), 59, "§277 fare + toll reimbursed − toll paid")
  assert.equal(round2(netOf(popupTrip)), 56.05)
  // Uber con toll impreso: queda registrado en su línea TOLL y el total
  // NO lo duplica (el toll de Uber ya viene dentro de lo que paga).
  const uberToll: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "uber",
    platformIdentified: true,
    documentType: "trip_receipt",
    date: DAY,
    lineItems: [
      { id: "fare", label: "Fare", kind: "base_fare", amount: 18.8 },
      { id: "toll", label: "Tolls", kind: "toll", amount: 14.79 },
    ],
    grossAmount: 33.59,
    displayedTotal: 33.59,
    reconcileBasis: "displayed",
    unrecognizedFields: [],
    uncertainFields: [],
  }
  const uberTrip = buildTripFromPlatformIncome({ id: "trip-uber-toll", entryId: "income-uber-toll", amount: 33.59, date: DAY, draft: uberToll, nowIso: "2026-12-08T22:00:00.000Z", fallbackTime: "09:00" })
  assert.equal(round2(uberTrip.toll), 14.79, "Uber's printed toll is recorded in its TOLL line")
  assert.equal(round2(grossOf(uberTrip)), 33.59, "and the total does not count it twice")
  assert.equal(round2(netOf(uberTrip)), 33.59)
})

test("§138 route toll detection: zone pairs with ONE known tolled crossing fire — free and ambiguous pairs stay silent", () => {
  const when = new Date("2026-11-24T16:34:00") // lunes 4:34 PM
  // Manhattan ↔ Queens → Queens Midtown Tunnel $7.46.
  const qmt = suggestRouteToll("1468 Madison Ave, Manhattan, NY", "85-52 151st St, Jamaica, QU", when)
  assert.equal(qmt?.plazaName, "Queens Midtown Tunnel")
  assert.equal(qmt?.amount, 7.46)
  // Al revés, el mismo cruce.
  assert.equal(suggestRouteToll("85-52 151st St, Jamaica, QU", "525 E 68th St, Manhattan", when)?.plazaName, "Queens Midtown Tunnel")
  // Massapequa (Long Island) → Manhattan: primer cruce, el QMT.
  assert.equal(suggestRouteToll("Massapequa, NY 11758", "1283 York Ave, Manhattan, NY", when)?.plazaName, "Queens Midtown Tunnel")
  // Brooklyn → Staten Island → Verrazzano.
  assert.equal(suggestRouteToll("Bay Ridge, Brooklyn, NY 11209", "Staten Island, NY 10301", when)?.plazaName, "Verrazzano-Narrows Bridge")
  // Bronx → Long Island → Throgs Neck.
  assert.equal(suggestRouteToll("Bronx, NY 10467", "Hicksville, NY 11801", when)?.plazaName, "Throgs Neck Bridge")
  // Manhattan → Newark NJ → Lincoln Tunnel (tarifa PANYNJ fuera de pico).
  const lincoln = suggestRouteToll("Midtown, Manhattan, NY", "Newark Airport, NJ", new Date("2026-11-24T12:00:00"))
  assert.equal(lincoln?.plazaName, "Lincoln Tunnel")
  assert.equal(lincoln?.amount, 14.79)
  // Queens ↔ Brooklyn: puentes GRATIS — no dispara.
  assert.equal(suggestRouteToll("Astoria, Queens, NY", "Williamsburg, Brooklyn, NY", when), null)
  // Long Island ↔ New Jersey: varios peajes posibles — no adivina.
  assert.equal(suggestRouteToll("Massapequa, NY", "Newark, NJ", when), null)
  // Misma zona o texto sin zona: nada.
  assert.equal(suggestRouteToll("Astoria, Queens", "Flushing, Queens", when), null)
  assert.equal(suggestRouteToll("Somewhere", "Elsewhere", when), null)
  assert.equal(zoneOfAddress("Jamaica, QU"), "queens")
  assert.equal(zoneOfAddress("Long Island City, Queens"), "queens")
})

test("§138 the question's YES: the toll joins the trip's TOLL line — on top of the printed amounts for base platforms, totals untouched for Uber/Lyft", () => {
  // Despacho Classic Ryde SIN toll impreso (Charges $59.00) + SÍ a la
  // pregunta con el QMT $7.46: el toll se AÑADE encima.
  const dispatch = classicRydeDispatchDraft()
  const added = applyRouteTollAddition(
    { platform: dispatch.platform, lineItems: dispatch.lineItems, grossAmount: 59, netAmount: 59, displayedTotal: undefined },
    { plazaName: "Queens Midtown Tunnel", amount: 7.46 },
  )
  assert.equal(added.amountDelta, -7.46) // §277: el toll pagado descuenta
  const draftWithToll: PlatformIncomeDraft = { ...dispatch, lineItems: added.lineItems, grossAmount: added.grossAmount, netAmount: added.netAmount }
  const trip = buildTripFromPlatformIncome({ id: "trip-route-toll", entryId: "income-route-toll", amount: 51.54, date: "2026-11-24", draft: draftWithToll, nowIso: "2026-11-24T22:00:00.000Z", fallbackTime: "09:00" })
  assert.equal(round2(trip.toll), 7.46, "the accepted toll is in the trip's TOLL line")
  assert.equal(round2(trip.earnings), 59, "the fare stays whole")
  assert.equal(round2(grossOf(trip)), 51.54, "§277 fare − toll paid by Miguel")
  assert.equal(round2(netOf(trip)), 51.54)
  // Uber: SÍ a la pregunta → la línea entra pero los totales NO se
  // mueven (regla 19-oct: su toll vive en su línea, sin duplicar).
  const uberAdded = applyRouteTollAddition(
    { platform: "uber", lineItems: [{ id: "fare", label: "Fare", kind: "base_fare", amount: 50 }], grossAmount: 50, netAmount: 50, displayedTotal: 50 },
    { plazaName: "Queens Midtown Tunnel", amount: 7.46 },
  )
  assert.equal(uberAdded.amountDelta, 0)
  assert.equal(uberAdded.grossAmount, 50)
  assert.equal(uberAdded.lineItems.some((l) => l.kind === "toll" && l.amount === 7.46), true)
  const uberTrip = buildTripFromPlatformIncome({ id: "trip-uber-route-toll", entryId: "income-uber-route-toll", amount: 50, date: DAY, draft: { schemaVersion: 1, platform: "uber", platformIdentified: true, documentType: "trip_receipt", date: DAY, lineItems: uberAdded.lineItems, grossAmount: 50, displayedTotal: 50, reconcileBasis: "displayed", unrecognizedFields: [], uncertainFields: [] }, nowIso: "2026-12-08T22:00:00.000Z", fallbackTime: "09:00" })
  assert.equal(round2(uberTrip.toll), 7.46, "recorded in the TOLL line")
  assert.equal(round2(grossOf(uberTrip)), 50, "totals unchanged — no double count")
})

test("§272 wiring (supersedes §138 question): the detected route toll is placed marked only when NO toll is printed — and the descent never waits on the evidence upload", async () => {
  const fs = await import("node:fs/promises")
  const scanner = await fs.readFile(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.ok(scanner.includes("detectRouteTollsFromGeometry(data.geometry, when)"), "§276: only geometry-confirmed crossings are placed; zones never invent tolls")
  assert.ok(!scanner.includes("suggestRouteToll(draft.pickup"), "§276: no zone fallback in the scanner")
  assert.ok(scanner.includes("printedToll"), "a printed toll suppresses detection — the document toll wins, no duplicate")
  assert.ok(scanner.includes("Detected from route"), "the placed toll is visibly marked in the short review")
  assert.ok(!scanner.includes("Add the toll?"), "no yes/no question anymore — Miguel corrects or removes")
  assert.ok(scanner.includes("applyRouteTollAddition"), "the placed toll counts through the shared arithmetic")
  const income = await fs.readFile(new URL("../components/copiloto/platform-income.ts", import.meta.url), "utf8")
  assert.ok(income.includes("lineMoney"), "the descent's money gate reads the line items too — no scan left uncounted")
})

test("§260 Miguel's Lyft photo 2026-12-14: every detail in its field, lines sum exact", () => {
  const draft: PlatformIncomeDraft = {
    schemaVersion: 1, platform: "lyft", platformIdentified: true,
    platformEvidence: "Lyft Trip Details", documentType: "trip_receipt",
    date: "2026-12-14",
    pickup: "Ford Dr S, Massapequa, NY, USA", dropoff: "3rd Ave, New York, NY, USA",
    durationMinutes: 88, distance: 39.75, distanceUnit: "mi",
    lineItems: [
      { id: "l1", label: "Fare", kind: "base_fare", amount: 52.21 },
      { id: "l2", label: "Refunds", kind: "toll", amount: 7.46 },
    ],
    displayedTotal: 59.67, reconcileBasis: "displayed",
    sourceText: "5 points earned", unrecognizedFields: [], uncertainFields: [],
  }
  const totals = completeIncomeTotals(draft)
  assert.equal(totals.grossAmount, 59.67)
  assert.equal(reconcilePlatformIncome(draft).status, "balanced")
  const trip = buildTripFromPlatformIncome({ id: "t-lyft-260", entryId: "income-lyft-260", draft, amount: 59.67, date: "2026-12-14", nowIso: "2026-12-14T14:00:00Z", fallbackTime: "08:58" })
  assert.equal(trip.pickup, "Ford Dr S, Massapequa, NY, USA")
  assert.equal(trip.dropoff, "3rd Ave, New York, NY, USA")
})

test("§260 invoice/reference visible: each identifier keeps its own field through save", () => {
  const draft: PlatformIncomeDraft = {
    schemaVersion: 1, platform: "classic_ryde", platformIdentified: true,
    documentType: "voucher", date: "2026-12-14", tripId: "2462161",
    invoiceNo: "CBL-1263590", referenceId: "1919809030-414812132",
    confirmationNo: "2460096", voucherNo: "1919809030-A",
    pickup: "A St, Queens, NY", dropoff: "B Ave, Bronx, NY",
    lineItems: [{ id: "l1", label: "Base Fare", kind: "base_fare", amount: 59 }],
    displayedTotal: 59, reconcileBasis: "displayed",
    unrecognizedFields: [], uncertainFields: [],
  }
  const trip = buildTripFromPlatformIncome({ id: "t-inv-260", entryId: "income-inv-260", draft, amount: 59, date: "2026-12-14", nowIso: "2026-12-14T14:00:00Z", fallbackTime: "08:58" })
  const raw = (trip as any).raw || {}
  assert.equal(raw.invoiceNo, "CBL-1263590")
  assert.equal(raw.referenceId, "1919809030-414812132")
  assert.equal(raw.confirmationNo, "2460096")
  assert.equal(raw.voucherNo, "1919809030-A")
  const merged = mergeIncomeDraftEnrichment({ ...draft, invoiceNo: undefined, referenceId: undefined }, draft)
  assert.equal(merged.invoiceNo, "CBL-1263590")
  assert.equal(merged.referenceId, "1919809030-414812132")
})


test("§261 Miguel 2026-12-14 09:45: totals + transcription, lineItems empty — Refunds box appears alone and everything squares", () => {
  // Exactamente su foto: Gross 52.21, Deductions 0, Net/Displayed 59.67,
  // «line items differ by -59.67» porque lineItems llegó vacío.
  const draft: PlatformIncomeDraft = {
    schemaVersion: 1, platform: "uber", platformIdentified: false,
    documentType: "trip_receipt", date: "2026-12-14",
    pickup: "Ford Dr S, Massapequa, NY, USA", dropoff: "3rd Ave, New York, NY, USA",
    durationMinutes: 88, distance: 39.75, distanceUnit: "mi",
    lineItems: [], grossAmount: 52.21, deductionsTotal: 0, netAmount: 59.67,
    displayedTotal: 59.67, reconcileBasis: "displayed",
    sourceText: "Trip Details, Duration 1 hr 28 min, Distance 39.75 mi, Ford Dr S, Massapequa, NY, USA, 3rd Ave, New York, NY, USA, 5 points earned, Your earnings, Fare $52.21, Your earnings $52.21, Refunds $7.46, Trip balance $59.67",
    unrecognizedFields: [], uncertainFields: [],
  }
  const fixed = ensureIncomeLineItems(draft)
  assert.deepEqual(fixed.lineItems.map((l) => [l.label, l.amount]), [["Fare", 52.21], ["Refunds", 7.46]])
  assert.equal(fixed.grossAmount, 59.67)
  assert.equal(fixed.deductionsTotal, 0)
  assert.equal(fixed.netAmount, 59.67)
  assert.equal(reconcilePlatformIncome(fixed).status, "balanced")
  const trip = buildTripFromPlatformIncome({ id: "t-261", entryId: "income-261", draft: fixed, amount: 59.67, date: "2026-12-14", nowIso: "2026-12-14T14:45:00Z", fallbackTime: "09:45" })
  assert.equal(trip.toll, 7.46)
  assert.equal(netOf(trip), 59.67)
})

test("§261 no transcription either: Fare from gross + Refunds difference line, never zero-sum review", () => {
  const fixed = ensureIncomeLineItems({
    schemaVersion: 1, platform: "uber", platformIdentified: true,
    documentType: "trip_receipt", date: "2026-12-14", lineItems: [],
    grossAmount: 52.21, deductionsTotal: 0, netAmount: 59.67, displayedTotal: 59.67,
    reconcileBasis: "displayed", sourceText: "Refunds",
    unrecognizedFields: [], uncertainFields: [],
  })
  assert.deepEqual(fixed.lineItems.map((l) => [l.label, l.amount]), [["Fare", 52.21], ["Refunds", 7.46]])
  assert.equal(reconcilePlatformIncome(fixed).status, "balanced")
})

test("§261 earlier cases keep working: Uber tip+toll separate, Classic Ryde voucher fee, period document untouched", () => {
  const uber = ensureIncomeLineItems({
    schemaVersion: 1, platform: "uber", platformIdentified: true,
    documentType: "trip_receipt", date: "2026-12-13",
    lineItems: [
      { id: "a", label: "Fare", kind: "base_fare", amount: 42.5 },
      { id: "b", label: "Tip", kind: "tip", amount: 8 },
      { id: "c", label: "Toll", kind: "toll", amount: 6.5 },
    ],
    displayedTotal: 57, reconcileBasis: "displayed",
    unrecognizedFields: [], uncertainFields: [],
  })
  assert.equal(uber.lineItems.length, 3)
  assert.equal(uber.grossAmount, 57)
  assert.equal(reconcilePlatformIncome(uber).status, "balanced")
  const voucher = ensureIncomeLineItems({
    schemaVersion: 1, platform: "classic_ryde", platformIdentified: true,
    documentType: "voucher", date: "2026-11-25", tripId: "2462161",
    lineItems: [
      { id: "a", label: "Base Fare", kind: "base_fare", amount: 59 },
      { id: "b", label: "Tolls & Parking", kind: "toll", amount: 7.46 },
      { id: "c", label: "Owed to Base", kind: "fee", amount: -2.95 },
    ],
    grossAmount: 66.46, deductionsTotal: 2.95, netAmount: 63.51, displayedTotal: 63.51,
    reconcileBasis: "net", unrecognizedFields: [], uncertainFields: [],
  })
  assert.equal(voucher.grossAmount, 66.46)
  assert.equal(voucher.deductionsTotal, 2.95)
  assert.equal(voucher.netAmount, 63.51)
  assert.equal(reconcilePlatformIncome(voucher).status, "balanced")
  const period = ensureIncomeLineItems({
    schemaVersion: 1, platform: "uber", platformIdentified: true,
    documentType: "weekly_statement", date: "2026-12-13",
    lineItems: [{ id: "a", label: "Earnings", kind: "other", amount: 900 }],
    displayedTotal: 900, reconcileBasis: "displayed",
    unrecognizedFields: [], uncertainFields: [],
  })
  assert.equal(isTripLikeIncomeDraft(period), false)
  assert.equal(reconcilePlatformIncome(period).status, "balanced")
})

test("§261 wiring: editable box per line, live totals, explanatory review, reader defaults intact", async () => {
  const fs = await import("node:fs/promises")
  const scanner = await fs.readFile(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.ok(scanner.includes("Money breakdown — one box per line detected"))
  assert.ok(scanner.includes("updateIncomeLine(line.id"))
  assert.ok(scanner.includes("applyIncomeLines"))
  assert.ok(scanner.includes("missing ${Math.abs(incomeCheck.differenceCents! / 100).toFixed(2)}"))
  assert.ok(scanner.includes("ensureIncomeLineItems(draft)"))
  assert.ok(scanner.includes('{ id: "gemini", label: "Gemini · image ready" }'))
  assert.ok(scanner.includes('{ id: "meta", label: "Meta · image ready" }'))
  assert.ok(scanner.includes("provider: readerProvider"))
  const route = await fs.readFile(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  assert.ok(route.includes("ensureIncomeLineItems({"))
  assert.ok(route.includes("sourceText: result.sourceText"))
})
