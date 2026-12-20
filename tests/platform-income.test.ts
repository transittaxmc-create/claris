import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import {
  buildTripFromPlatformIncome,
  incomeDraftFromListRow,
  incomeTripAmounts,
  isPlatformIncomeDuplicate,
  isTripLikeIncomeDraft,
  platformIncomeDuplicateKey,
  reconcilePlatformIncome,
  registerPlatformForIncome,
  suggestIncomeCategory,
  INCOME_CATEGORIES,
  type PlatformIncomeDraft,
} from "../components/copiloto/platform-income.ts"

const evidenceRoute = readFileSync(new URL("../app/api/crm/platform-income/evidence/route.ts", import.meta.url), "utf8")
const evidenceMigration = readFileSync(new URL("../supabase/migrations/20261126120000_crm_account_photos_messages.sql", import.meta.url), "utf8")
const incomeScanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
const incomeApi = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
const appRoot = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
const earningsScreen = readFileSync(new URL("../components/copiloto/register-screen.tsx", import.meta.url), "utf8")

function draft(overrides: Partial<PlatformIncomeDraft> = {}): PlatformIncomeDraft {
  return {
    schemaVersion: 1,
    platform: "uber",
    platformIdentified: true,
    platformEvidence: "Uber logo visible",
    documentType: "trip_receipt",
    lineItems: [
      { id: "base", label: "Base fare", kind: "base_fare", amount: 18.5 },
      { id: "tip", label: "Tip", kind: "tip", amount: 5 },
      { id: "bonus", label: "Promotion", kind: "bonus", amount: 3.5 },
    ],
    grossAmount: 27,
    displayedTotal: 27,
    reconcileBasis: "displayed",
    unrecognizedFields: [],
    uncertainFields: [],
    ...overrides,
  }
}

test("income reconciliation compares cents and keeps distinct earning types", () => {
  const value = draft()
  assert.deepEqual(value.lineItems.map((x) => x.kind), ["base_fare", "tip", "bonus"])
  assert.equal(reconcilePlatformIncome(value).status, "balanced")
})

test("one-cent discrepancy is flagged without changing source amounts", () => {
  const value = draft({ displayedTotal: 27.01 })
  const before = value.lineItems.map((x) => x.amount)
  const result = reconcilePlatformIncome(value)
  assert.equal(result.status, "discrepancy")
  assert.equal(result.differenceCents, -1)
  assert.equal(result.requiresReview, true)
  assert.deepEqual(value.lineItems.map((x) => x.amount), before)
})

test("does not reconcile when source does not define the line-item total relationship and requires review", () => {
  const result = reconcilePlatformIncome(draft({ reconcileBasis: null }))
  assert.equal(result.status, "not_comparable")
  assert.equal(result.expectedCents, null)
  assert.equal(result.requiresReview, true)
})

test("gross reconciliation excludes withholding rows while net includes their negative amount", () => {
  const rows = [
    { id: "fare", label: "Fare", kind: "base_fare" as const, amount: 20 },
    { id: "tip", label: "Tip", kind: "tip" as const, amount: 5 },
    { id: "fee", label: "Platform fee", kind: "fee" as const, amount: -2 },
  ]
  assert.equal(reconcilePlatformIncome(draft({ lineItems: rows, grossAmount: 25, reconcileBasis: "gross" })).status, "balanced")
  assert.equal(reconcilePlatformIncome(draft({ lineItems: rows, netAmount: 23, reconcileBasis: "net" })).status, "balanced")
})

test("voucher and pickup timing fields remain part of the income draft contract", () => {
  const value = draft({ documentType: "voucher", requestTime: "08:02 AM", timeToPickup: "6 min", pickupTime: "08:08 AM", dropoffTime: "08:41 AM", voucherNo: "V-104", confirmationNo: "C-22", referenceId: "R-3" })
  assert.equal(value.documentType, "voucher")
  assert.equal(value.timeToPickup, "6 min")
  assert.equal(value.voucherNo, "V-104")
})

test("duplicate key prefers exact screenshot hash, then trip id", () => {
  assert.equal(
    platformIncomeDuplicateKey({ platform: "uber", documentType: "trip_receipt", imageHash: "ABC" }),
    "image:abc",
  )
  assert.equal(
    platformIncomeDuplicateKey({ platform: "lyft", documentType: "trip_receipt", tripId: "T-12" }),
    "trip:lyft:t-12",
  )
})

test("duplicate detection uses the stable candidate key", () => {
  const duplicateKey = platformIncomeDuplicateKey({
    platform: "doordash",
    documentType: "earnings_summary",
    date: "2026-12-07",
    displayedTotal: 84.23,
  })
  assert.equal(
    isPlatformIncomeDuplicate([{ duplicateKey }], {
      platform: "doordash",
      documentType: "earnings_summary",
      date: "2026-12-07",
      displayedTotal: 84.23,
    }),
    true,
  )
})


test("original income evidence is owner-authenticated and stored only in the private CRM bucket", () => {
  assert.match(evidenceRoute, /crmSupabaseServer/)
  assert.match(evidenceRoute, /supabase\.auth\.getClaims\(\)/)
  assert.match(evidenceRoute, /session\.userId \+ "\/platform-income\//)
  assert.match(evidenceRoute, /storage\.from\(CRM_PHOTO_BUCKET\)\.upload/)
  assert.match(evidenceRoute, /createSignedUrl\(path, 5 \* 60\)/)
  assert.match(evidenceRoute, /export async function DELETE/)
  assert.doesNotMatch(evidenceRoute, /SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(evidenceMigration, /values \('crm-client-photos', 'crm-client-photos', false\)/)
  assert.match(evidenceMigration, /storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/)
  // §130: el original vive primero en el teléfono (incomeCaptureRef +
  // almacén local); la copia de la nube sigue yendo SOLO al bucket
  // privado del dueño por esta misma ruta autenticada.
  assert.match(incomeScanner, /incomeCaptureRef/)
  assert.match(incomeScanner, /storeLocalIncomeCapture/)
  assert.match(incomeScanner, /on this phone first, then to private storage/)
  assert.match(incomeScanner, /\/api\/crm\/platform-income\/evidence/)
})


test("TODAY requires an explicit Expense or Income choice before camera or gallery scanning", () => {
  assert.match(incomeScanner, /modeConfirmed/)
  assert.match(incomeScanner, /Choose EXPENSE or INCOME above before taking a photo/)
  assert.equal((incomeScanner.match(/disabled=\{leyendo \|\| !modeConfirmed\}/g) || []).length, 2)
})

test("platform income extraction requests all trip timings, voucher identifiers and separate earning rows", () => {
  for (const field of ["requestTime", "timeToPickup", "pickupTime", "dropoffTime", "voucherNo", "confirmationNo", "referenceId"]) {
    assert.match(incomeApi, new RegExp(field))
  }
  assert.match(incomeApi, /preserving EVERY separate earning/)
  assert.match(incomeApi, /encode amount as NEGATIVE/)
  assert.match(incomeApi, /sourceText, 6000/)
  // §130: la extracción sigue pidiendo TODOS los tiempos e ids y el
  // escáner los sigue llevando al registro (timeToPickup viaja en el
  // borrador) — lo que se eliminó del formulario es el CAMPO editable,
  // no el dato.
  assert.match(incomeScanner, /timeToPickup: incomeTimeToPickup/)
  assert.match(incomeScanner, /Medical \/ platform voucher/)
})


test("income category suggestions stay separate from expense categories", () => {
  assert.equal(suggestIncomeCategory({ platform: "uber", documentType: "trip_receipt" }), "Rideshare Earnings")
  assert.equal(suggestIncomeCategory({ platform: "lyft", documentType: "earnings_summary" }), "Rideshare Earnings")
  assert.equal(suggestIncomeCategory({ platform: "doordash", documentType: "trip_summary" }), "Delivery Earnings")
  assert.equal(suggestIncomeCategory({ platform: "instacart", documentType: "weekly_statement" }), "Delivery Earnings")
  assert.equal(suggestIncomeCategory({ platform: "other", documentType: "voucher" }), "Medical Transportation Revenue")
  assert.equal(suggestIncomeCategory({ platform: "other", documentType: "adjustment" }), "Adjustments")
  assert.equal(suggestIncomeCategory({ platform: "unknown", documentType: "unknown" }), "Other Income")
  assert.ok(INCOME_CATEGORIES.includes("Toll Reimbursement"))
  assert.match(incomeScanner, /claris_custom_income_categories/)
  assert.match(incomeScanner, /incomeCategory: categoriaFinal/)
  assert.match(incomeScanner, /setCategoria\(suggestIncomeCategory\(\{ platform: nextPlatform, documentType: incomeDocType, lineItems: incomeLines \}\)\)/)
  assert.match(incomeScanner, /setCategoria\(suggestIncomeCategory\(\{ platform: incomePlatform, documentType: nextType, lineItems: incomeLines \}\)\)/)
  assert.match(incomeScanner, /direccion === "ingreso" \? \[\.\.\.INCOME_CATEGORIES, \.\.\.incomeCustomCategories\]/)
})


test("§286 scanner saves valid income directly as the Earnings trip — no Pending review box", () => {
  assert.match(appRoot, /claris_platform_income_archive_v1/)
  assert.match(appRoot, /migratePlatformIncomeLegacy/)
  assert.doesNotMatch(appRoot, /status: "pending_review"/)
  const saveBlock = appRoot.slice(appRoot.indexOf("function saveScannedIncome"), appRoot.indexOf("const escanerTotales"))
  assert.doesNotMatch(saveBlock, /FINANCE_SCHEDULES_KEY|FINANCE_SYNCED_EVENT|guardarMovimiento/)
  assert.match(saveBlock, /createTripFromScannedIncome/)
  assert.doesNotMatch(earningsScreen, /PLATFORM INCOME INBOX/)
  assert.doesNotMatch(earningsScreen, /Pending review/)
  assert.match(earningsScreen, /ADD TRIP/)
})

test("§126 income platforms map to their REGISTER platform (logo group)", () => {
  assert.equal(registerPlatformForIncome("uber"), "Uber")
  assert.equal(registerPlatformForIncome("lyft"), "Lyft")
  assert.equal(registerPlatformForIncome("doordash"), "Dasher")
  assert.equal(registerPlatformForIncome("instacart"), "Spark Driver")
  assert.equal(registerPlatformForIncome("other"), "Other")
  assert.equal(registerPlatformForIncome("unknown"), "Other")
})

test("§126 only single-trip documents become REGISTER trips — period documents never double count", () => {
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "trip_receipt" })), true)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "trip_summary" })), true)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "voucher" })), true)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "earnings_summary" })), false)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "weekly_statement" })), false)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "adjustment" })), false)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "unknown" })), false)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "unknown", dropoff: "Shell, Rockaway Turnpike" })), true)
  assert.equal(isTripLikeIncomeDraft(draft({ documentType: "unknown", voucherNo: "V-9" })), true)
})

test("§126 trip amounts reproduce the document under the REGISTER formulas", () => {
  // Documento base del fixture: 18.50 + tip 5 + bono 3.50 = bruto 27 (Uber: el peaje no aplica).
  assert.deepEqual(incomeTripAmounts(draft(), 27), { earnings: 22, tips: 5, toll: 0, tollReimbursed: 0, platformFee: 0 })
  // Con retención: fare 20 + tip 5 − fee 2 → bruto 25, neto 23.
  const withFee = draft({
    lineItems: [
      { id: "fare", label: "Fare", kind: "base_fare", amount: 20 },
      { id: "tip", label: "Tip", kind: "tip", amount: 5 },
      { id: "fee", label: "Platform fee", kind: "fee", amount: -2 },
    ],
    grossAmount: 25,
    netAmount: 23,
    displayedTotal: 23,
  })
  assert.deepEqual(incomeTripAmounts(withFee, 23), { earnings: 20, tips: 5, toll: 0, tollReimbursed: 0, platformFee: 2 })
  // Foto de Miguel (2026-12-08): SOLO el total exhibido ($42.41), sin líneas ni desglose —
  // todo el monto cae en FARE y el viaje suma 42.41, nunca $0.00.
  const photoCase = draft({ lineItems: [], grossAmount: undefined, displayedTotal: 42.41, reconcileBasis: "displayed" })
  assert.deepEqual(incomeTripAmounts(photoCase, 42.41), { earnings: 42.41, tips: 0, toll: 0, tollReimbursed: 0, platformFee: 0 })
  // Peaje fuera de Uber/Lyft: base 30 + toll 6 → FARE 30, TOLL 6, bruto 36.
  const tollCase = draft({
    platform: "other",
    lineItems: [
      { id: "base", label: "Base fare", kind: "base_fare", amount: 30 },
      { id: "toll", label: "Toll", kind: "toll", amount: 6 },
    ],
    grossAmount: 36,
    displayedTotal: 36,
  })
  assert.deepEqual(incomeTripAmounts(tollCase, 36), { earnings: 30, tips: 0, toll: 6, tollReimbursed: 6, platformFee: 0 })
  // Solo deductionsTotal conocido: el bruto se deriva del neto revisado + retención.
  const feeOnly = draft({ lineItems: [], grossAmount: undefined, deductionsTotal: 4, netAmount: 40, displayedTotal: 40 })
  assert.deepEqual(incomeTripAmounts(feeOnly, 40), { earnings: 44, tips: 0, toll: 0, tollReimbursed: 0, platformFee: 4 })
})

test("§126 the trip built from a scan carries the money in the REGISTER fields and links to its inbox item", () => {
  const trip = buildTripFromPlatformIncome({
    id: "trip-126",
    entryId: "income-126",
    amount: 42.41,
    date: "2026-12-08",
    draft: draft({
      lineItems: [
        { id: "fare", label: "Fare", kind: "base_fare", amount: 30.41 },
        { id: "tip", label: "Tip", kind: "tip", amount: 12 },
      ],
      grossAmount: undefined,
      displayedTotal: 42.41,
      date: "2026-12-08",
      pickupTime: "12:40 PM",
      pickup: "W 57th St, New York, NY",
      dropoff: "Avenue of the Americas, New York, NY",
      tripId: "uber-trip-1",
      duplicateKey: "image:abc",
    }),
    nowIso: "2026-12-08T17:44:00.000Z",
    fallbackTime: "09:00",
  })
  assert.equal(trip.platform, "Uber")
  assert.equal(trip.status, "pending")
  assert.equal(trip.earnings, 30.41) // FARE poblado — Edit trip ya no enseña $0.00
  assert.equal(trip.tips, 12)
  assert.equal(trip.toll, 0)
  assert.equal(trip.platformFee, 0)
  assert.equal(trip.earnings + trip.extraCash + trip.tips, 42.41) // grossOf de Uber
  assert.equal(trip.time, "12:40") // "12:40 PM" → 24h, formato de la casa
  assert.equal(trip.ref, "uber-trip-1")
  assert.equal((trip.raw as any)?.platformIncomeId, "income-126")
  assert.equal((trip.raw as any)?.incomeDuplicateKey, "image:abc")
  assert.equal((trip.raw as any)?.datetime, "2026-12-08T12:40")
})

test("§126 wiring: the trip is born inside saveScannedIncome AFTER the duplicate guard, and the REGISTER group header presents the platform like TODAY", () => {
  const saveBlock = appRoot.slice(appRoot.indexOf("function saveScannedIncome"), appRoot.indexOf("const escanerTotales"))
  assert.match(saveBlock, /isTripLikeIncomeDraft/)
  // §128: el nacimiento §126 vive en createTripFromScannedIncome (el
  // constructor compartido del camino frío y del fallback de la fusión),
  // y saveScannedIncome lo llama en el MISMO guardado.
  assert.match(saveBlock, /createTripFromScannedIncome/)
  const createBlock = appRoot.slice(appRoot.indexOf("function createTripFromScannedIncome"), appRoot.indexOf("function settleIncomeFill"))
  assert.match(createBlock, /buildTripFromPlatformIncome/)
  // El guard de duplicados retorna ANTES de crear el viaje: re-escanear lo mismo no duplica.
  assert.ok(saveBlock.indexOf("duplicateKey") < saveBlock.indexOf("createTripFromScannedIncome"))
  assert.match(saveBlock, /platformIncomeId/)
  // Grupo del REGISTER con el logo ancho de TODAY (SelectorLogo 56×30), no texto plano.
  assert.match(earningsScreen, /<SelectorLogo platform=\{group\.platform\} width=\{56\} height=\{30\} \/>/)
  assert.match(earningsScreen, /from "\.\/selector-logo"/)
  // El prompt de despacho ya no busca SOLO la línea "Charges": acepta Fare/Total/Amount…
  assert.match(incomeApi, /"Trip Fare", "Trip Amount", "Total", "Amount" or "Price"/)
  // …y TODAY avisa en vez de guardar un viaje de despacho en $0.00 en silencio.
  const entryScreen = readFileSync(new URL("../components/copiloto/entry-screen.tsx", import.meta.url), "utf8")
  assert.match(entryScreen, /NO CHARGE was read from this photo/)
})

test("§131 Classic Ryde is a first-class income platform: register name, category, voucher identity", () => {
  assert.equal(registerPlatformForIncome("classic_ryde"), "Classic Ryde")
  assert.equal(suggestIncomeCategory({ platform: "classic_ryde", documentType: "voucher" }), "Medical Transportation Revenue")
  assert.equal(suggestIncomeCategory({ platform: "classic_ryde", documentType: "trip_list" }), "Medical Transportation Revenue")
  // La lista NO es un solo viaje: sus filas nacen una a una como voucher.
  assert.equal(isTripLikeIncomeDraft(draft({ platform: "classic_ryde", documentType: "trip_list" })), false)
  // La identidad anti-duplicado de un job de Classic Ryde es su job #.
  assert.equal(
    platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", tripId: "2460822" }),
    "trip:classic_ryde:2460822",
  )
})

test("§131 wiring: the reader knows the Classic Ryde layouts, the scanner carries list rows, and the app enriches instead of duplicating", () => {
  // Las tres guías de layout de Classic Ryde viven en el prompt del lector.
  assert.match(incomeApi, /CLASSIC RYDE/)
  assert.match(incomeApi, /Owed to Base/)
  assert.match(incomeApi, /READY TO PAY/)
  assert.match(incomeApi, /trip_list/)
  assert.match(incomeApi, /listTrips/)
  assert.match(incomeApi, /classic_ryde/)
  // El escáner ofrece la plataforma y el tipo, y guarda fila por fila.
  assert.match(incomeScanner, /value="classic_ryde">Classic Ryde/)
  assert.match(incomeScanner, /value="trip_list">Trip list/)
  assert.match(incomeScanner, /incomeListTrips/)
  assert.match(incomeScanner, /incomeDraftFromListRow/)
  // El guardado enriquece el registro del mismo job en vez de duplicarlo.
  assert.match(appRoot, /incomeDraftsSameTrip/)
  assert.match(appRoot, /mergeIncomeDraftEnrichment/)
})

test("§132 duplicate key: the trip NUMBER rules — look-alike trips are never merged by similarity", () => {
  // Dos vouchers de Classic Ryde que se ven iguales (misma plataforma,
  // misma fecha, mismo total) pero de ESCANEOS distintos y sin número
  // legible: claves distintas — jamás se bloquean como duplicado.
  const a = platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, scanId: "scan-a" })
  const b = platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, scanId: "scan-b" })
  assert.notEqual(a, b)
  assert.equal(a, "scan:scan-a")
  assert.equal(
    isPlatformIncomeDuplicate([{ duplicateKey: a }], { platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, scanId: "scan-b" }),
    false,
  )
  // Con número distinto, más claro todavía: trip: gana siempre.
  assert.equal(
    platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "voucher", date: "2026-11-24", displayedTotal: 59, tripId: "2461001", scanId: "scan-a" }),
    "trip:classic_ryde:2461001",
  )
  // La clave semántica sobrevive SOLO donde no hay viaje: el marcador
  // de grupo colapsado (trip_list) y los documentos de período.
  assert.equal(
    platformIncomeDuplicateKey({ platform: "classic_ryde", documentType: "trip_list", date: "2026-11-23", displayedTotal: 49.4 }),
    "semantic:classic_ryde:trip_list:2026-11-23:4940",
  )
  assert.equal(
    platformIncomeDuplicateKey({ platform: "uber", documentType: "weekly_statement", date: "2026-12-07", displayedTotal: 500 }),
    "semantic:uber:weekly_statement:2026-12-07:50000",
  )
})

test("§132 a list row carries its own printed breakdown and numbers into its trip draft", () => {
  const value = incomeDraftFromListRow({
    platform: "uber",
    platformIdentified: true,
    row: {
      tripId: "uber-t9",
      date: "2026-12-08",
      time: "9:02 AM",
      pickup: "JFK Airport, Queens, NY",
      dropoff: "350 5th Ave, New York, NY",
      netAmount: 27.5,
      grossAmount: 30,
      deductionsTotal: 2.5,
      displayedTotal: 27.5,
      voucherNo: "V-9",
      confirmationNo: "C-9",
      referenceId: "R-9",
      passengerName: "Doe, Jane",
    },
  })
  assert.equal(value.documentType, "voucher")
  assert.equal(value.tripId, "uber-t9")
  assert.equal(value.grossAmount, 30)
  assert.equal(value.deductionsTotal, 2.5)
  assert.equal(value.netAmount, 27.5)
  assert.equal(value.displayedTotal, 27.5)
  assert.equal(value.voucherNo, "V-9")
  assert.equal(value.confirmationNo, "C-9")
  assert.equal(value.referenceId, "R-9")
  assert.equal(value.passengerName, "Doe, Jane")
  assert.equal(value.pickup, "JFK Airport, Queens, NY")
  assert.equal(value.dropoff, "350 5th Ave, New York, NY")
  // La fila pelada de siempre (solo neto) sigue naciendo igual que en §131.
  const bare = incomeDraftFromListRow({ platform: "classic_ryde", row: { tripId: "2460096", date: "2026-11-24", netAmount: 66.36 } })
  assert.equal(bare.grossAmount, undefined)
  assert.equal(bare.netAmount, 66.36)
  assert.equal(bare.displayedTotal, 66.36)
  assert.deepEqual(bare.lineItems, [])
})
