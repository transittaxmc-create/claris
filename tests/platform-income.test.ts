import assert from "node:assert/strict"
import test from "node:test"
import {
  isPlatformIncomeDuplicate,
  platformIncomeDuplicateKey,
  reconcilePlatformIncome,
  type PlatformIncomeDraft,
} from "../components/copiloto/platform-income.ts"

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

test("does not reconcile when source does not define the line-item total relationship", () => {
  const result = reconcilePlatformIncome(draft({ reconcileBasis: null }))
  assert.equal(result.status, "not_comparable")
  assert.equal(result.expectedCents, null)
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
