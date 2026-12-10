import assert from "node:assert/strict"
import test from "node:test"
import { consolidateDayTrips, expectedDepositCents, unitForPlatform } from "../lib/libro/day-close.ts"
import { adjustReceivable, closeDayToReceivables, matchReceivable, ACC } from "../lib/libro/ledger.ts"
import { buildSeed } from "../lib/libro/seed.ts"

const DAY = "2026-12-10"
// Test data only — never Miguel's real amounts.
const trips = [
  { platform: "Uber", dateISO: DAY, gross: 42.41, fee: 3.20, toll: 6.15 },
  { platform: "Uber", dateISO: DAY, gross: 18.00, fee: 1.35, toll: 0 },
  { platform: "Lyft", dateISO: DAY, gross: 25.50, fee: 2.00, toll: 0 },
  { platform: "Classic Ryde", dateISO: DAY, gross: 128.00, fee: 0, toll: 0 },
  { platform: "Cash", dateISO: DAY, gross: 90.00, fee: 0, toll: 0 },
  { platform: "Uber", dateISO: DAY, gross: 0, fee: 0, toll: 0, outcome: "canceled" as const },
  { platform: "Uber", dateISO: "2026-12-09", gross: 99.99, fee: 0, toll: 0 },
]

test("§144 Tray proposal: real trips consolidate per platform, exact cents, Cash/canceled/other-day out", () => {
  const days = consolidateDayTrips(trips, DAY)
  assert.equal(days.length, 3)
  const uber = days.find((d) => d.platform === "Uber")!
  assert.deepEqual(
    { gross: uber.grossCents, fee: uber.feeCents, tolls: uber.tollsCents, trips: uber.trips, unit: uber.unit },
    { gross: 6041, fee: 455, tolls: 615, trips: 2, unit: "transport" },
  )
  assert.equal(expectedDepositCents(uber), 5586)
  assert.equal(days.find((d) => d.platform === "Classic Ryde")!.unit, "medical")
  assert.equal(unitForPlatform("Eco Ride"), "medical")
  assert.equal(consolidateDayTrips([], DAY).length, 0)
})

test("§144 close day → receivable; deposit that marches posts gross + fee own line", () => {
  let s = buildSeed()
  s = closeDayToReceivables(s, DAY, consolidateDayTrips(trips, DAY))
  assert.equal(s.receivables.length, 3)
  assert.equal(s.entries.length, 0) // nothing in the Ledger before the bank pays
  const uber = s.receivables.find((r) => r.platform === "Uber")!
  const r = matchReceivable(s, uber.id, ACC.paypal, DAY, 5586)
  assert.equal(r.result.ok, true)
  const entry = r.state.entries.find((e) => e.id === r.result.entry!.id)!
  const income = entry.lines.find((l) => l.credit > 0)!
  const fee = entry.lines.find((l) => l.category === "Fees & commissions")!
  const bank = entry.lines.find((l) => l.accountId === ACC.paypal)!
  assert.equal(income.credit, 6041) // gross, never net
  assert.equal(fee.debit, 455)
  assert.equal(bank.debit, 5586)
  assert.equal(r.state.receivables.find((x) => x.id === uber.id)!.status, "posted")
})

test("§144 deposit that does NOT march posts nothing; adjustment in the receivable with reason, then match", () => {
  let s = buildSeed()
  s = closeDayToReceivables(s, DAY, consolidateDayTrips(trips, DAY))
  const lyft = s.receivables.find((r) => r.platform === "Lyft")!
  const bad = matchReceivable(s, lyft.id, ACC.paypal, DAY, 2200) // expected 2350
  assert.equal(bad.result.ok, false)
  assert.match(bad.result.message!, /does not march/)
  assert.match(bad.result.message!, /difference −\$1\.50/)
  assert.equal(bad.state.entries.length, 0)
  assert.equal(bad.state.receivables.find((x) => x.id === lyft.id)!.status, "pending")

  // No reason → no adjustment. Posted → no adjustment (counter-entry rule).
  assert.equal(adjustReceivable(s, lyft.id, { feeCents: 350, reason: " " }).result.ok, false)
  const adj = adjustReceivable(s, lyft.id, { feeCents: 350, reason: "Lyft withheld $1.50, settlement 12-10" })
  assert.equal(adj.result.ok, true)
  const fixed = adj.state.receivables.find((x) => x.id === lyft.id)!
  assert.equal(fixed.feeCents, 350)
  assert.match(fixed.note!, /withheld/)
  const ok = matchReceivable(adj.state, lyft.id, ACC.paypal, DAY, 2200)
  assert.equal(ok.result.ok, true)
  assert.equal(adjustReceivable(ok.state, lyft.id, { feeCents: 1, reason: "late" }).result.ok, false)
})

test("§144 day closes once; re-close is a no-op, no duplicate receivables", () => {
  let s = buildSeed()
  const days = consolidateDayTrips(trips, DAY)
  s = closeDayToReceivables(s, DAY, days)
  s = closeDayToReceivables(s, DAY, days)
  assert.equal(s.receivables.length, 3)
})
