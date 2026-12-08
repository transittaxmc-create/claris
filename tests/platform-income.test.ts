import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import {
  isPlatformIncomeDuplicate,
  platformIncomeDuplicateKey,
  reconcilePlatformIncome,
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
const earningsHistory = readFileSync(new URL("../components/copiloto/earnings-history.tsx", import.meta.url), "utf8")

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
  assert.equal(draft({ documentType: "income_screenshot" }).documentType, "income_screenshot")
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
  assert.match(incomeScanner, /originalIncomeFileRef/)
  assert.match(incomeScanner, /Saving the original screenshot to private owner-only storage/)
  assert.match(incomeScanner, /\/api\/crm\/platform-income\/evidence/)
})


test("iPhone scan-inbox captures are explicitly routed through platform-income extraction", () => {
  assert.match(incomeScanner, /const escanear = useCallback\(async \(file: File, directionOverride\?: Direccion\)/)
  assert.match(incomeScanner, /const scanDirection = directionOverride \?\? direccion/)
  assert.match(incomeScanner, /setDireccion\("ingreso"\)[\s\S]*?escanear\(initialFile, "ingreso"\)/)
  const inboxEffect = incomeScanner.slice(incomeScanner.indexOf("// Foto del buzón"), incomeScanner.indexOf("async function guardar"))
  assert.match(inboxEffect, /escanear\(initialFile, "ingreso"\)/)
})

test("received iPhone income captures are forced into income extraction even when scanner defaults to Expense", () => {
  assert.match(incomeScanner, /const escanear = useCallback\(async \(file: File, directionOverride\?: Direccion\)/)
  assert.match(incomeScanner, /const scanDirection = directionOverride \?\? direccion/)
  const inboxEffect = incomeScanner.slice(incomeScanner.indexOf("// Foto del buzón"), incomeScanner.indexOf("async function guardar"))
  assert.match(inboxEffect, /setDireccion\("ingreso"\)/)
  assert.match(inboxEffect, /escanear\(initialFile, "ingreso"\)/)
  assert.match(incomeScanner, /body: JSON.stringify\(\{ image, mimeType, \.\.\.\(scanDirection === "ingreso" \? \{ kind: "platform-income" \}/)
})

test("temporary capture confirmation is immediate, visible above camera controls, and read-back verified", () => {
  const saveBlock = incomeScanner.slice(incomeScanner.indexOf("const escanear"), incomeScanner.indexOf("// Foto del buzón"))
  assert.ok(saveBlock.indexOf('setTemporaryCaptureStatus("Saving a temporary copy on this phone…")') < saveBlock.indexOf("new FileReader()"))
  assert.match(incomeScanner, /✓ Capture saved on this phone/)
  assert.match(incomeScanner, /Temporary copy NOT saved/)
  assert.ok(incomeScanner.indexOf("{temporaryCaptureStatus &&") < incomeScanner.indexOf('TAKE PHOTO'))
  const localVault = readFileSync(new URL("../components/copiloto/scan-temp-vault.ts", import.meta.url), "utf8")
  assert.match(localVault, /\.get\(id\)/)
  assert.match(localVault, /verified\.file\.size !== file\.size/)
})

test("temporary iPhone capture folder is local-only, manually clearable, and bounded", () => {
  const localVault = readFileSync(new URL("../components/copiloto/scan-temp-vault.ts", import.meta.url), "utf8")
  assert.match(localVault, /indexedDB\.open\(DB_NAME, 1\)/)
  assert.match(localVault, /MAX_LOCAL_COPIES = 20/)
  assert.match(localVault, /export async function saveTemporaryScan/)
  assert.match(localVault, /export async function clearTemporaryScans/)
  assert.doesNotMatch(localVault, /fetch\(|supabase|localStorage/)
  assert.match(incomeScanner, /saveTemporaryScan\(file\)/)
  assert.match(incomeScanner, /onTemporaryCaptureSaved\?\.\(temporaryCount\)/)
  assert.match(appRoot, /onTemporaryCaptureSaved=\{/)
  assert.match(appRoot, /Temporary captures on this phone/)
  assert.match(appRoot, /stored only in this browser/)
  assert.match(appRoot, /await clearTemporaryScans\(\)/)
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
  assert.match(incomeScanner, /Time to pickup/)
  assert.match(incomeScanner, /value="voucher">Voucher \/ payment confirmation/)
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
  assert.match(incomeScanner, /incomeCategory: incomeCategoryFinal/)
  assert.match(incomeScanner, /setCategoria\(suggestIncomeCategory\(\{ platform: nextPlatform, documentType: incomeDocType, lineItems: incomeLines \}\)\)/)
  assert.match(incomeScanner, /setCategoria\(suggestIncomeCategory\(\{ platform: incomePlatform, documentType: nextType, lineItems: incomeLines \}\)\)/)
  assert.match(incomeScanner, /direccion === "ingreso" \? \[\.\.\.INCOME_CATEGORIES, \.\.\.incomeCustomCategories\]/)
})


test("scanner duplicate detection reads EARNINGS inbox, not recurring schedules", () => {
  assert.match(incomeScanner, /localStorage\.getItem\("claris_platform_income_inbox_v1"\)/)
  assert.match(incomeScanner, /existingIncome\.map\(\(entry: any\) => \(\{ duplicateKey: entry\?\.platformIncome\?\.duplicateKey \}\)\)/)
  assert.doesNotMatch(incomeScanner, /isPlatformIncomeDuplicate\(existing\.map/)
  assert.match(incomeScanner, /Original screenshot could not be archived\. Income was NOT saved/)
  assert.match(incomeScanner, /The original screenshot is missing\. Income was NOT saved/)
})

test("scanned income is grouped and totalled by platform on the existing REGISTER page", () => {
  assert.match(earningsScreen, /const platformIncomeGroups = useMemo/)
  assert.match(earningsScreen, /item\.platformIncome\?\.platform \|\| "unknown"/)
  assert.match(earningsScreen, /total: items\.reduce\(\(sum, item\) => sum \+ \(Number\(item\.amount\) \|\| 0\), 0\)/)
  assert.match(earningsScreen, /platformIncomeGroups\.map\(\(group\) =>/)
  assert.match(earningsScreen, /SCANNED INCOME · BY PLATFORM/)
  assert.match(earningsScreen, /group\.items\.map\(\(item\) =>/)
  assert.match(earningsScreen, /review totals kept separate from trip earnings/)
  assert.match(earningsScreen, /const platformGroups = useMemo\(\(\) => groupByPlatform\(visible\), \[visible\]\)/)
})

test("REGISTER separates prior-day unreconciled trip balances and supports verified scanned-income corrections", () => {
  assert.match(earningsScreen, /const olderPendingTrips = useMemo\(\(\) => trips\.filter\(\(t\) => tripDateOf\(t\) < selectedDate && reconStateOf\(t\) !== "ok"\)/)
  assert.match(earningsScreen, /PRIOR-DAY UNRECONCILED/)
  assert.match(earningsScreen, /excluded from the selected-day total/)
  assert.match(earningsScreen, /olderPendingGross/)
  assert.match(earningsScreen, /olderPendingGroups\.map/)
  assert.match(earningsScreen, /EDIT SCAN/)
  assert.match(earningsScreen, /SAVE CORRECTIONS/)
  assert.match(earningsScreen, /function saveIncomeCorrection/)
  assert.match(earningsScreen, /const verifyRaw = localStorage\.getItem\(PLATFORM_INCOME_INBOX_KEY\)/)
  assert.match(earningsScreen, /reviewedByUser: true/)
  assert.match(earningsScreen, /EARNING BREAKDOWN/)
  assert.match(earningsScreen, /lineItems: editingIncome\.platformIncome!\.lineItems\.map/)
  assert.match(earningsScreen, /setPlatformIncomeInbox\(next\)/)
  assert.match(earningsScreen, /window\.dispatchEvent\(new Event\(PLATFORM_INCOME_INBOX_EVENT\)\)/)
})

test("scanner saves platform income to pending EARNINGS inbox, not MONEY or the ledger", () => {
  assert.match(appRoot, /claris_platform_income_inbox_v1/)
  assert.match(appRoot, /status: "pending_review"/)
  assert.match(appRoot, /claris:platform-income-inbox-updated/)
  const saveBlock = appRoot.slice(appRoot.indexOf("function saveScannedIncome"), appRoot.indexOf("const escanerTotales"))
  assert.doesNotMatch(saveBlock, /FINANCE_SCHEDULES_KEY|FINANCE_SYNCED_EVENT|guardarMovimiento/)
  assert.match(earningsScreen, /SCANNED INCOME · BY PLATFORM/)
  assert.match(earningsScreen, /pending review/)
  assert.match(earningsScreen, /platformIncome\.lineItems\.map/)
  assert.match(earningsScreen, /api\/crm\/platform-income\/evidence\?path=/)
  assert.match(earningsScreen, /No screenshot is attached to this income entry/)
  assert.match(earningsScreen, /Original screenshot archived/)
})


test("expense document type controls are hidden for income and income screenshots have their own document type", () => {
  assert.match(incomeScanner, /direccion === "gasto" && \(/)
  assert.match(incomeScanner, /value="income_screenshot">Income screenshot/)
  assert.match(incomeScanner, /"income_screenshot", "trip_receipt"/)
  assert.match(incomeScanner, /value="weekly_statement">Weekly \/ monthly earnings statement/)
  assert.match(incomeApi, /"income_screenshot"/)
})


test("income save is read-back verified and clears the scanner for the next document without closing it", () => {
  const saveBlock = appRoot.slice(appRoot.indexOf("function saveScannedIncome"), appRoot.indexOf("const escanerTotales"))
  assert.match(saveBlock, /localStorage\.setItem\(key, JSON\.stringify\(\[entry, \.\.\.entries\]\)\)/)
  assert.match(saveBlock, /const savedRaw = localStorage\.getItem\(key\)/)
  assert.match(saveBlock, /verifiedEntry/)
  assert.match(saveBlock, /JSON\.stringify\(verifiedEntry\) !== JSON\.stringify\(entry\)/)
  assert.match(incomeScanner, /INCOME SAVED &amp; VERIFIED/)
  assert.match(incomeScanner, /resetIncomeCaptureForNext\(\)/)
  assert.match(incomeScanner, /The form is now empty and ready for the next document/)
  const resetBlock = incomeScanner.slice(incomeScanner.indexOf("function resetIncomeCaptureForNext"), incomeScanner.indexOf("const escanear"))
  assert.match(resetBlock, /setFecha\(""\)/)
  assert.match(resetBlock, /setIncomeEvidenceRequired\(false\)/)
  assert.match(resetBlock, /originalIncomeFileRef\.current = null/)
  const saveBranchStart = incomeScanner.indexOf('if (direccion === "ingreso") {', incomeScanner.indexOf("async function guardar"))
  const saveBranch = incomeScanner.slice(saveBranchStart, incomeScanner.indexOf("const expense: Expense", saveBranchStart))
  assert.doesNotMatch(saveBranch, /onClose\(\)/)
  for (const field of ["setImporte(\"\")", "setIncomeLines([])", "setIncomeGross(\"\")", "setIncomeNet(\"\")", "setIncomeTripId(\"\")", "setIncomePickup(\"\")", "setIncomeDropoff(\"\")"]) {
    assert.ok(incomeScanner.includes(field), `scanner reset must clear ${field}`)
  }
})


test("EARNINGS history supports day, week, month and year drill-down without changing platform grouping", () => {
  assert.match(earningsHistory, /type HistoryView = "DAY" \| "WEEK" \| "MONTH" \| "YEAR"/)
  assert.match(earningsHistory, /Array\.from\(\{ length: 7 \}/)
  assert.match(earningsHistory, /Array\.from\(\{ length: 12 \}/)
  assert.match(earningsHistory, /weekStartOf\(selectedDate\)/)
  assert.match(earningsHistory, /grossOf\(trip\)/)
  assert.match(earningsHistory, /Tap a day to open its platform groups and trips/)
  assert.match(earningsScreen, /<EarningsHistoryPanel trips=\{trips\} selectedDate=\{selectedDate\}/)
  assert.match(earningsScreen, /TRIPS BY PLATFORM/)
  assert.match(earningsScreen, /groupByPlatform\(visible\)/)
  assert.match(earningsScreen, /tripDateOf\(t\) === selectedDate/)
  assert.doesNotMatch(earningsScreen, /weekTotal|wk \\$\{weekTotal/)
})
