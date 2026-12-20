import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  attachPlatformIncomeEvidence,
  buildTripFromPlatformIncome,
  findTripForPlatformIncome,
  migratePlatformIncomeInbox,
  type PlatformIncomeDraft,
  type PlatformIncomeRecord,
} from "../components/copiloto/platform-income.ts"
import { groupByPlatform } from "../components/copiloto/reconciliation.ts"
import { entryToTrip, tripToEntry } from "../components/copiloto/storage.ts"
import { grossOf, netOf, tripDateOf, type Trip } from "../components/copiloto/types.ts"

const NOW = "2026-12-19T19:22:00.000Z"
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

function draft(patch: Partial<PlatformIncomeDraft> = {}): PlatformIncomeDraft {
  return {
    schemaVersion: 1,
    platform: "aventus_ride",
    platformIdentified: true,
    platformEvidence: "Aventus Ride printed on voucher",
    documentType: "voucher",
    date: "2026-12-15",
    lineItems: [{ id: "charges", label: "Charges", kind: "base_fare", amount: 24 }],
    displayedTotal: 24,
    currency: "USD",
    reconcileBasis: "displayed",
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText: "Aventus Ride voucher Charges 24.00 USD",
    evidence: {
      bucket: "crm-client-photos",
      path: "platform-income/aventus-24.jpg",
      sha256: "abc",
      mimeType: "image/jpeg",
      byteSize: 1234,
      savedAt: NOW,
    },
    localEvidence: { onDevice: false, cloudUploaded: true },
    ...patch,
  }
}

function entry(id: string, amount: number, d: PlatformIncomeDraft, patch: Partial<PlatformIncomeRecord> = {}): PlatformIncomeRecord {
  return {
    id,
    status: "pending_review",
    description: "Aventus Ride",
    category: "Medical Transportation Revenue",
    amount,
    date: d.date,
    platformIncome: d,
    capturedAt: NOW,
    ...patch,
  }
}

function migrate(entries: PlatformIncomeRecord[], trips: Trip[] = [], extra: Record<string, unknown> = {}) {
  return migratePlatformIncomeInbox({
    entries,
    trips,
    nowIso: NOW,
    fallbackTime: "09:00",
    ...extra,
  } as Parameters<typeof migratePlatformIncomeInbox>[0])
}

test("§286 Aventus $24 Dec 15 already has its trip: linked once, evidence in trip, Dec 19 stays empty", () => {
  const d = draft({ voucherNo: "AV-24" })
  const existing = buildTripFromPlatformIncome({
    id: "trip-av-24",
    entryId: "scan-av-24",
    amount: 24,
    date: "2026-12-15",
    draft: { ...d, sourceText: undefined, evidence: undefined },
    nowIso: NOW,
    fallbackTime: "09:00",
  })
  const result = migrate([entry("scan-av-24", 24, d)], [existing])
  assert.equal(result.trips.length, 1)
  assert.equal(result.createdTripIds.length, 0)
  assert.deepEqual(result.linkedEntryIds, ["scan-av-24"])
  assert.equal(result.remaining.length, 0)
  assert.equal(result.archive.length, 0)
  const trip = result.trips[0]
  assert.equal(tripDateOf(trip), "2026-12-15")
  assert.equal(round2(grossOf(trip)), 24)
  assert.equal(round2(netOf(trip)), 24)
  assert.equal(result.trips.filter((t) => tripDateOf(t) === "2026-12-19").length, 0)
  const savedDraft = (trip.raw as Record<string, unknown>).platformIncome as PlatformIncomeDraft
  assert.match(savedDraft.sourceText ?? "", /Charges 24\.00/)
  assert.equal(savedDraft.evidence?.path, "platform-income/aventus-24.jpg")
})

test("§286 Aventus $57.46 Dec 15 without trip: created once in Aventus Ride group; migration twice does not duplicate", () => {
  const d = draft({
    voucherNo: "AV-5746",
    displayedTotal: 57.46,
    lineItems: [{ id: "charges", label: "Charges", kind: "base_fare", amount: 57.46 }],
    sourceText: "Aventus Ride voucher Charges 57.46 USD",
  })
  const first = migrate([entry("scan-av-5746", 57.46, d)])
  assert.equal(first.trips.length, 1)
  assert.deepEqual(first.createdTripIds, ["platform-income-scan-av-5746"])
  assert.equal(first.trips[0].platform, "Aventus Ride")
  assert.equal(tripDateOf(first.trips[0]), "2026-12-15")
  const groups = groupByPlatform(first.trips.filter((t) => tripDateOf(t) === "2026-12-15"))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].platform, "Aventus Ride")
  assert.equal(round2(groups[0].gross), 57.46)
  assert.equal(round2(groups[0].net), 57.46)

  const second = migrate([entry("scan-av-5746", 57.46, d)], first.trips, { archive: first.archive })
  assert.equal(second.trips.length, 1)
  assert.equal(second.createdTripIds.length, 0)
  assert.equal(round2(second.trips.reduce((sum, t) => sum + netOf(t), 0)), 57.46)
})

test("§286 two similar vouchers with different numbers are two trips; same job enriches once", () => {
  const a = draft({ voucherNo: "AV-1", duplicateKey: "trip:aventus:AV-1" })
  const b = draft({ voucherNo: "AV-2", duplicateKey: "trip:aventus:AV-2" })
  const two = migrate([entry("scan-a", 24, a), entry("scan-b", 24, b)])
  assert.equal(two.trips.length, 2)
  assert.equal(round2(two.trips.reduce((sum, t) => sum + netOf(t), 0)), 48)

  const dispatch = draft({
    platform: "classic_ryde",
    tripId: "2460822",
    voucherNo: undefined,
    displayedTotal: 66.46,
    lineItems: [{ id: "charges", label: "Charges", kind: "base_fare", amount: 66.46 }],
    duplicateKey: "trip:classic_ryde:2460822",
  })
  const detail = draft({
    platform: "classic_ryde",
    documentType: "trip_summary",
    tripId: "2460822",
    voucherNo: undefined,
    displayedTotal: 63.51,
    netAmount: 63.51,
    grossAmount: 66.46,
    lineItems: [
      { id: "fare", label: "Base Fare", kind: "base_fare", amount: 59 },
      { id: "toll", label: "Tolls & Parking", kind: "toll", amount: 7.46 },
      { id: "fee", label: "Owed to Base", kind: "fee", amount: -2.95 },
    ],
    duplicateKey: "trip:classic_ryde:2460822",
    sourceText: "Classic Ryde job 2460822 Tolls & Parking 7.46 Amount Earned 63.51",
  })
  const one = migrate([
    entry("scan-dispatch", 66.46, dispatch),
    entry("scan-detail", 63.51, detail),
  ])
  assert.equal(one.trips.length, 1)
  assert.equal(one.trips[0].platform, "Classic Ryde")
  assert.equal(round2(grossOf(one.trips[0])), 59)
  assert.equal(round2(netOf(one.trips[0])), 56.05) // §277: Amount Earned 63.51 − toll pagado 7.46
  assert.match(one.trips[0].notes ?? "", /7\.46/)
})

test("§286 period, collapsed, missing date and missing amount archive outside Earnings without counting money", () => {
  const period = draft({ platform: "uber", documentType: "weekly_statement", displayedTotal: 500, lineItems: [] })
  const collapsed = draft({ platform: "classic_ryde", documentType: "trip_list", displayedTotal: 120, lineItems: [] })
  const noDate = draft({ date: undefined, voucherNo: "AV-NODATE" })
  const noAmount = draft({ voucherNo: "AV-ZERO", displayedTotal: 0, lineItems: [] })
  const result = migrate([
    entry("scan-period", 500, period),
    entry("scan-collapsed", 120, collapsed),
    entry("scan-nodate", 24, noDate, { date: undefined }),
    entry("scan-zero", 0, noAmount),
  ])
  assert.equal(result.trips.length, 0)
  assert.equal(result.remaining.length, 0)
  assert.equal(result.archive.length, 4)
  assert.deepEqual(result.archiveReasons, {
    "scan-period": "period_document",
    "scan-collapsed": "collapsed_group",
    "scan-nodate": "missing_date",
    "scan-zero": "missing_amount",
  })
  const again = migrate(
    [entry("scan-period", 500, period)],
    result.trips,
    { archive: result.archive },
  )
  assert.equal(again.archive.length, 4, "archive dedupes on rerun")
})

test("§286 deleted scanned trip never resurrects in migration; evidence archives with reason", () => {
  const d = draft({ voucherNo: "AV-DELETED" })
  const result = migrate(
    [entry("scan-deleted", 24, d, { tripBackfilledTripId: "trip-deleted" })],
    [],
    { deletedTripIds: { "trip-deleted": NOW } },
  )
  assert.equal(result.trips.length, 0)
  assert.equal(result.archive.length, 1)
  assert.equal(result.archive[0].archiveReason, "deleted_trip")
  assert.equal(result.archive[0].deletedTripId, "trip-deleted")
})

test("§286 evidence survives save/reopen through trip entry serialization; edit keeps it", () => {
  const d = draft({ voucherNo: "AV-REOPEN" })
  const trip = buildTripFromPlatformIncome({
    id: "trip-reopen",
    entryId: "scan-reopen",
    amount: 24,
    date: "2026-12-15",
    draft: d,
    nowIso: NOW,
    fallbackTime: "09:00",
  })
  const reopened = entryToTrip(tripToEntry({ ...trip, earnings: 25, notes: "Edited note" }))
  assert.equal(reopened.earnings, 25)
  assert.equal(reopened.notes, "Edited note")
  const savedDraft = (reopened.raw as Record<string, unknown>).platformIncome as PlatformIncomeDraft
  assert.match(savedDraft.sourceText ?? "", /Charges 24\.00/)
  assert.equal(savedDraft.evidence?.path, "platform-income/aventus-24.jpg")
  assert.equal(findTripForPlatformIncome([reopened], "another-scan", d)?.id, "trip-reopen")
  const attached = attachPlatformIncomeEvidence(reopened, "scan-reopen-2", d)
  assert.equal(attached.earnings, 25, "attaching evidence does not overwrite edited money")
})

test("§286 wiring: no inbox/Pending in Earnings, ADD TRIP and manual receivables remain, evidence in Edit trip", () => {
  const register = readFileSync(new URL("../components/copiloto/register-screen.tsx", import.meta.url), "utf8")
  const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  const edit = readFileSync(new URL("../components/copiloto/trip-edit-sheet.tsx", import.meta.url), "utf8")
  const evidence = readFileSync(new URL("../components/copiloto/income-evidence-store.ts", import.meta.url), "utf8")
  assert.ok(!register.includes("PLATFORM INCOME INBOX"))
  assert.ok(!register.includes("Pending review"))
  assert.ok(register.includes("ADD TRIP"))
  assert.ok(register.includes("Update receivables → Projections"))
  assert.ok(register.includes("Nothing goes to Projections until you tap this button"))
  assert.ok(!app.includes('status: "pending_review"'))
  assert.ok(app.includes("claris_platform_income_archive_v1"))
  assert.ok(app.includes("migratePlatformIncomeLegacy"))
  assert.ok(edit.includes("SCAN EVIDENCE"))
  assert.ok(edit.includes("View source transcription"))
  assert.ok(edit.includes("Capture archived"))
  assert.ok(evidence.includes("claris_platform_income_archive_v1"))
  assert.ok(evidence.includes("platformIncomeEntryIds"))
})
