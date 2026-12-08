import assert from "node:assert/strict"
import test from "node:test"
import { applyIncomeScanToOpenTrip, applyLearnedIncomeFormat, buildTripFromPlatformIncome, completeIncomeTotals, evidenceArchiveTooLarge, incomeFingerprintTokens, learnIncomeFingerprint, matchLearnedIncomePlatform, reconcilePlatformIncome, type LearnedIncomeFingerprint, type PlatformIncomeDraft } from "../components/copiloto/platform-income.ts"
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
  assert.ok(route.includes("completeIncomeTotals"), "scan route must complete the breakdown server-side")
  assert.ok(scanner.includes("completeIncomeTotals(draft)"), "scanner must complete the breakdown before populating the form")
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
  assert.deepEqual(result, { attempted: 1, uploaded: 1, failed: 0 })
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
  assert.deepEqual(first, { attempted: 1, uploaded: 0, failed: 1 })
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
  assert.deepEqual(second, { attempted: 1, uploaded: 1, failed: 0 })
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
  assert.deepEqual(result, { attempted: 0, uploaded: 0, failed: 0 })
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
  assert.ok(!scanner.includes("+ Add line"), "the line editor's add button must be gone")
  assert.ok(!scanner.includes("Source note (optional)"), "the per-line note field must be gone")
  assert.ok(!scanner.includes("Every earning / adjustment line"), "the line EDITOR must be gone")
  assert.ok(scanner.includes("What the document shows"), "the document's lines must still SHOW, read-only, for the one-glance check")
  assert.ok(scanner.includes("Filled in by the scanner."), "the review must say the scanner fills it — no hunting")
  // Lo esencial se queda: plataforma, desglose y el tipo de documento
  // (éste se deja a propósito: decide si nace un viaje — duda reportada).
  assert.ok(scanner.includes(">Platform"), "the platform selector stays")
  assert.ok(scanner.includes('"Gross"'), "the money breakdown stays")
  assert.ok(scanner.includes(">Document type"), "document type stays (reported doubt: it decides whether a trip is born)")
})
