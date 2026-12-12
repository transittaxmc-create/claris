import assert from "node:assert/strict"
import test from "node:test"
import {
  ACC, approveInboxBatch, approveInboxItem, balanceSheet, buildSimpleEntry,
  cashFlow, closeCheck, closePeriod, ensurePeriods, exportBookJSON,
  exportRegisterCSV, manualExternalId, migrateLedgerState, postEntry,
  postOwnerDraw, profitAndLoss, profitAndLossYear, reissueEntry,
  reverseEntry, scaleEntryLines, trialBalance, addPayableToState,
  type LedgerState,
} from "../lib/libro/ledger.ts"
import { unitForPlatform } from "../lib/libro/day-close.ts"
import { buildSeed } from "../lib/libro/seed.ts"

const expense = (s: LedgerState, date: string, cents: number, ext: string, cat = "Fuel") =>
  postEntry(s, {
    voucherType: "journal_entry", postingDate: date, externalId: ext, externalSource: "manual",
    narration: `${cat} — manual entry`,
    lines: buildSimpleEntry({ kind: "expense", unit: "transport", amountCents: cents, accountId: ACC.citibank, category: cat }),
  })
const income = (s: LedgerState, date: string, cents: number, ext: string) =>
  postEntry(s, {
    voucherType: "sales_invoice", postingDate: date, externalId: ext, externalSource: "manual",
    narration: "Income — manual entry",
    lines: buildSimpleEntry({ kind: "income", unit: "transport", amountCents: cents, accountId: ACC.citibank, category: "Platform income" }),
  })

test("C1 periods auto-create: Jan 2027 posts, Oct 2026 (before book) rejects", () => {
  const s0 = buildSeed()
  const jan = expense(s0, "2027-01-15", 4000, "T-JAN27")
  assert.equal(jan.result.ok, true)
  assert.ok(jan.state.periods.some((p) => p.id === "2027-01" && p.status === "open"))
  assert.equal(jan.result.entry!.voucherNo.startsWith("JE-2027-"), true)
  const oct = expense(s0, "2026-10-15", 4000, "T-OCT26")
  assert.equal(oct.result.ok, false)
  assert.equal(oct.result.error, "closed_period")
  const migrated = migrateLedgerState(JSON.parse(JSON.stringify(s0)))!
  assert.ok(migrated.periods.some((p) => p.id >= "2026-12"))
  assert.equal(ensurePeriods(s0, "2027-03").periods.filter((p) => p.id === "2027-03").length, 1)
})

test("C6 identical second movement posts with new attempt; same attempt no-ops", () => {
  let s = buildSeed()
  const draft = {
    voucherType: "journal_entry" as const, postingDate: "2026-12-12",
    narration: "Fuel — manual entry",
    lines: buildSimpleEntry({ kind: "expense", unit: "transport", amountCents: 4000, accountId: ACC.citibank, category: "Fuel" }),
  }
  const a = postEntry(s, { ...draft, externalId: manualExternalId(draft, "att1"), externalSource: "manual" })
  assert.equal(a.result.ok, true); s = a.state
  const retry = postEntry(s, { ...draft, externalId: manualExternalId(draft, "att1"), externalSource: "manual" })
  assert.equal(retry.result.noop, true)
  const second = postEntry(s, { ...draft, externalId: manualExternalId(draft, "att2"), externalSource: "manual" })
  assert.equal(second.result.ok, true)
  assert.equal(second.result.noop, undefined)
  assert.equal(second.state.entries.length, 2)
  const d1 = postOwnerDraw(s, { unit: "transport", amountCents: 15000, accountId: ACC.citibank, dateISO: "2026-12-12", attemptId: "d1" })
  const d2 = postOwnerDraw(d1.state, { unit: "transport", amountCents: 15000, accountId: ACC.citibank, dateISO: "2026-12-12", attemptId: "d2" })
  assert.equal(d2.result.ok, true)
})

test("C5 transfer same account rejected by motor and builder; real transfer moves", () => {
  const s = buildSeed()
  assert.throws(() => buildSimpleEntry({ kind: "transfer", unit: "transport", amountCents: 15000, accountId: ACC.citibank, category: "x" }))
  assert.throws(() => buildSimpleEntry({ kind: "transfer", unit: "transport", amountCents: 15000, accountId: ACC.citibank, destAccountId: ACC.citibank, category: "x" }))
  const bad = postEntry(s, {
    voucherType: "journal_entry", postingDate: "2026-12-12", externalId: "T-SAME", externalSource: "manual",
    narration: "Internal transfer",
    lines: [
      { accountId: ACC.citibank, debit: 15000, credit: 0, unit: "transport", scope: "business" },
      { accountId: ACC.citibank, debit: 0, credit: 15000, unit: "transport", scope: "business" },
    ],
  })
  assert.equal(bad.result.ok, false)
  const good = postEntry(s, {
    voucherType: "journal_entry", postingDate: "2026-12-12", externalId: "T-MOVE", externalSource: "manual",
    narration: "Internal transfer",
    lines: buildSimpleEntry({ kind: "transfer", unit: "transport", amountCents: 15000, accountId: ACC.citibank, destAccountId: ACC.paypal, category: "Internal transfer" }),
  })
  assert.equal(good.result.ok, true)
})

test("C4 reissue atomic: failed replacement leaves original untouched; draw stays draw", () => {
  let s = buildSeed()
  const e = expense(s, "2026-11-10", 5000, "T-EXP50"); s = e.state
  s = closePeriod(s, "2026-11")
  assert.equal(s.periods.find((p) => p.id === "2026-11")!.status, "closed")
  const orig = s.entries[0]
  const bad = reissueEntry(s, orig.id, {
    voucherType: "journal_entry", postingDate: "2026-11-10", externalId: "x", externalSource: "manual",
    narration: "bad", lines: [{ accountId: ACC.citibank, debit: 100, credit: 0, unit: "transport", scope: "business" }],
  }, "enmendada", "2026-12-12")
  assert.equal(bad.result.ok, false)
  assert.equal(bad.state.entries.length, s.entries.length) // nothing deleted
  const good = reissueEntry(s, orig.id, {
    voucherType: orig.voucherType, postingDate: orig.postingDate, externalId: orig.externalId,
    externalSource: orig.externalSource, narration: orig.narration,
    lines: scaleEntryLines(orig, 6000),
  }, "enmendada", "2026-12-12")
  assert.equal(good.result.ok, true)
  assert.equal(profitAndLoss(good.state, "all").totalExpenses, 6000)
  // owner draw reissue keeps equity line
  const d = postOwnerDraw(buildSeed(), { unit: "transport", amountCents: 10000, accountId: ACC.citibank, dateISO: "2026-12-01", attemptId: "x1" })
  const draw = d.result.entry!
  const rd = reissueEntry(d.state, draw.id, {
    voucherType: "owner_draw", postingDate: draw.postingDate, externalId: draw.externalId,
    externalSource: "manual", narration: draw.narration, lines: scaleEntryLines(draw, 12000),
  }, "enmendada", "2026-12-12")
  assert.equal(rd.result.ok, true)
  assert.ok(rd.result.entry!.lines.some((l) => l.accountId === ACC.ownerDraws && l.debit === 12000))
  assert.equal(profitAndLoss(rd.state, "all").totalExpenses, 0)
})

test("C7 balance: accumulated profit reaches equity, ties only when true", () => {
  let s = buildSeed()
  s = income(s, "2026-11-15", 100000, "T-INC-NOV").state
  s = income(s, "2026-12-15", 50000, "T-INC-DEC").state
  const bs = balanceSheet(s)
  assert.equal(bs.assets, 150000)
  assert.equal(bs.accumulatedProfit, 150000)
  assert.equal(bs.liabilitiesPlusEquity, 150000)
  assert.equal(bs.balanced, true)
})

test("C3 close blocked in motor with pending inbox; no recon evidence is warning", () => {
  let s = buildSeed()
  s = { ...s, inbox: [{ id: "i1", externalId: "X1", title: "Fuel", dateISO: "2026-11-20", amountCents: -4000, currency: "USD", sourceLabel: "scan", proposal: null, confidence: "none", status: "pending", evidenceNote: "" }] }
  const check = closeCheck(s, "2026-11")
  assert.ok(check.blockers > 0)
  assert.equal(check.reconHasEvidence, false)
  assert.equal(check.reconClear, false)
  const after = closePeriod(s, "2026-11")
  assert.equal(after.periods.find((p) => p.id === "2026-11")!.status, "open")
})

test("A1/A9 reversals net in cash flow and P&L; trial balance cumulative", () => {
  let s = buildSeed()
  const inc = income(s, "2026-11-10", 10000, "T-I100"); s = inc.state
  const exp = expense(s, "2026-11-11", 4000, "T-E40"); s = exp.state
  s = reverseEntry(s, inc.result.entry!.id, "2026-11-12", "test").state
  s = reverseEntry(s, exp.result.entry!.id, "2026-11-12", "test").state
  const cf = cashFlow(s, "2026-11")
  assert.equal(cf.net, 0)
  assert.equal(profitAndLoss(s, "all", "2026-11").profit, 0)
  const tbDec = trialBalance(s, "2026-12")
  assert.equal(tbDec.balanced, true)
  assert.ok(tbDec.rows.length > 0) // November balances still present in December TB
})

test("A3/A4 inbox: batch approves all, no-proposal needs picks, Personal = draw", () => {
  let s = buildSeed()
  const mk = (id: string, ext: string, cents: number) => ({
    id, externalId: ext, title: `Item ${id}`, dateISO: "2026-12-10", amountCents: cents,
    currency: "USD", sourceLabel: "scan", confidence: "high" as const, status: "pending" as const,
    evidenceNote: "", proposal: { kind: "expense" as const, unit: "transport" as const, category: "Fuel", accountId: ACC.citibank, partyName: "Shell" },
  })
  s = { ...s, inbox: [mk("a", "B1", -1000), mk("b", "B2", -2000), mk("c", "B3", -3000)] }
  const batch = approveInboxBatch(s, ["a", "b", "c"])
  assert.deepEqual(batch.posted, ["a", "b", "c"])
  assert.equal(batch.failed.length, 0)
  const noProp = { ...mk("d", "B4", -5000), proposal: null, confidence: "none" as const }
  const s2 = { ...buildSeed(), inbox: [noProp] }
  assert.equal(approveInboxItem(s2, "d").result.ok, false) // no invented defaults
  const personal = approveInboxItem(s2, "d", { unit: "transport", category: "Personal", accountId: ACC.visa })
  assert.equal(personal.result.ok, true)
  assert.ok(personal.result.entry!.lines.some((l) => l.accountId === ACC.ownerDraws))
  assert.equal(profitAndLoss(personal.state, "all").totalExpenses, 0)
})

test("A6/A7 fiscal year sums all months; Aventus is medical", () => {
  let s = buildSeed()
  s = income(s, "2026-11-15", 100000, "T-Y1").state
  s = income(s, "2026-12-15", 50000, "T-Y2").state
  assert.equal(profitAndLossYear(s, "all", 2026).income, 150000)
  assert.equal(unitForPlatform("Aventus Ride"), "medical")
  assert.equal(unitForPlatform("Uber"), "transport")
})

test("C2/C8 export works; payable door creates; corrupt state migrates to null", () => {
  let s = buildSeed()
  s = expense(s, "2026-12-10", 4000, "T-EXP").state
  assert.ok(exportBookJSON(s).includes("T-EXP"))
  assert.ok(exportRegisterCSV(s).includes("Fuel"))
  const ap = addPayableToState(s, { title: "Verizon", unit: "transport", category: "Software & office", totalCents: 3803 })
  assert.equal(ap.result.ok, true)
  assert.equal(ap.state.payables.length, 1)
  assert.equal(migrateLedgerState({ entries: "broken" }), null)
  assert.equal(migrateLedgerState(null), null)
})
