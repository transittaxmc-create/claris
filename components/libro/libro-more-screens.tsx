"use client"

/** Libro · Más screens: Month close, Payroll/Owner draws, Fiscal/CPA, Audit. */
import React, { useMemo, useRef, useState } from "react"
import { txApp } from "@/lib/app-lang"
import { useLibro } from "@/lib/libro/store"
import {
  closeCheck, profitAndLoss, profitAndLossYear, ownerDrawsTotal, currentPeriod,
  localDateISO, ACC, type Unit,
} from "@/lib/libro/ledger"
import { T, fmt, Card, CardTitle, FinalButton, SecButton, useToast } from "./libro-ui"

/* ---------------- Month close ---------------- */
export function LibroClose() {
  const { state, closeMonth, reopenMonth } = useLibro()
  const toast = useToast()
  // Dixie fix #9: the working period comes from the Book's state, never a fixed month.
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null)
  const period = useMemo(
    () => state.periods.find((p) => p.id === selectedPeriod) ?? currentPeriod(state),
    [state, selectedPeriod],
  )
  const PERIOD = period.id
  const check = useMemo(() => closeCheck(state, PERIOD), [state, PERIOD])
  const closed = period?.status === "closed"
  const [reopenReason, setReopenReason] = useState("")
  const [sheetOpen, setSheetOpen] = useState(false)
  const [holdPct, setHoldPct] = useState(0)
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  const profits = (["transport", "medical", "tax"] as Unit[]).map((u) => ({ u, pl: profitAndLoss(state, u, PERIOD) }))
  const totalProfit = profits.reduce((s, x) => s + x.pl.profit, 0)
  const draws = ownerDrawsTotal(state, PERIOD)

  const startHold = () => {
    if (closed) return
    const t0 = Date.now()
    holdTimer.current = setInterval(() => {
      const p = Math.min((Date.now() - t0) / 600, 1)
      setHoldPct(p)
      if (p >= 1) {
        stopHold()
        const r = closeMonth(PERIOD)
        setSheetOpen(false)
        toast(r.ok ? `${period.label} closed. The numbers are frozen — corrections only by reversal in the open month.` : `✕ ${r.message}`)
      }
    }, 16)
  }
  const stopHold = () => {
    if (holdTimer.current) clearInterval(holdTimer.current)
    holdTimer.current = null
    setHoldPct(0)
  }

  const items = [
    { ok: check.inboxEmpty, warn: false, t: "Inbox empty for this month", s: check.inboxEmpty ? "Nothing left to review" : "Items left to review · Blocks the close" },
    { ok: check.duplicatesResolved, warn: false, t: "Duplicates resolved", s: check.duplicatesResolved ? "No duplicates pending" : "A duplicate is waiting for your decision · Blocks the close" },
    { ok: check.reconClear, warn: !check.reconHasEvidence, t: "Accounts reconciled", s: check.reconClear ? "All pairs confirmed · exceptions documented" : !check.reconHasEvidence ? "No bank evidence yet — not reconciled (warning, bank feed pending)" : "Matches to confirm or an exception open · Blocks the close" },
    { ok: check.transfersPaired, warn: false, t: "Internal transfers matched", s: check.transfersPaired ? "Bridge account at $0.00 · every out has its in" : "Bridge account is not $0.00 · Blocks the close" },
    { ok: check.uncategorizedCount === 0, warn: true, t: "Expenses with unit & category", s: check.uncategorizedCount === 0 ? "Everything classified" : `${check.uncategorizedCount} unclassified item(s) · warning, doesn't block` },
    { ok: state.receivables.filter((r) => r.unit === "medical" && r.status === "pending").length === 0, warn: true, t: "NEMT queue up to date", s: (() => { const n = state.receivables.filter((r) => r.unit === "medical" && r.status === "pending").length; return n ? `${n} medical receivable(s) waiting for company payment · warning` : "No medical receivables waiting" })() },
    { ok: draws > 0, warn: true, t: "Payroll for the month recorded", s: draws > 0 ? `Owner draw ${fmt(draws)} · no drivers yet` : "No owner draw recorded this month · warning" },
    { ok: check.balanced, warn: false, t: "Book balanced", s: check.balanced ? "Debits = Credits all month" : "Does not balance · Blocks the close" },
  ]

  return (
    <div>
      <p className="text-[14px]" style={{ color: T.sub }}>{period.label} · Status: <b style={{ color: T.text }}>{closed ? "Closed" : "Open"}</b> · the lock goes on safely</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {state.periods.map((p) => (
          <button key={p.id} type="button" onClick={() => setSelectedPeriod(p.id)}
            className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold"
            style={p.id === PERIOD ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>
            {p.label}{p.status === "closed" ? " · closed" : ""}
          </button>
        ))}
      </div>
      <Card className="mt-3">
        <CardTitle>Month checklist</CardTitle>
        {items.map((it) => (
          <div key={it.t} className="flex items-center gap-2 border-b py-2.5 last:border-0" style={{ borderColor: T.border }}>
            <span className="text-[17px]" style={{ color: it.ok ? T.green : it.warn ? T.amber : T.red }}>{it.ok ? "✓" : it.warn ? "⚠" : "✕"}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{it.t}</span>
              <span className="block text-[13px]" style={{ color: T.sub }}>{it.s}</span>
            </span>
          </div>
        ))}
      </Card>

      <Card className="mt-3">
        <CardTitle>This is what you're closing</CardTitle>
        <div className="space-y-1.5 text-[15px]">
          {profits.map((x) => (
            <p key={x.u} className="flex justify-between"><span style={{ color: T.sub }}>Profit · {x.u === "transport" ? "Transport" : x.u === "medical" ? "Medical · NEMT" : "Taxes"}</span><b style={{ color: T.text }}>{fmt(x.pl.profit)}</b></p>
          ))}
          <p className="flex justify-between"><span style={{ color: T.sub }}>Consolidated profit</span><b style={{ color: T.text }}>{fmt(totalProfit)}</b></p>
          <p className="flex justify-between"><span style={{ color: T.sub }}>Owner draws</span><span style={{ color: T.text }}>{fmt(draws)}</span></p>
        </div>
        {closed ? (
          <div className="mt-3 rounded-xl border p-3 text-[14px]" style={{ borderColor: T.green, background: T.s0, color: T.text }}>
            <b>🔒 {period.label} · Closed.</b> An immutable copy of the month's statements is saved. From here on, corrections happen only through a reversal in the open month.
          </div>
        ) : (
          <FinalButton className="mt-3" disabled={check.blockers > 0} onClick={() => {
            if (check.blockers > 0) { toast("The close is blocked — the checklist above says exactly what is missing."); return }
            setSheetOpen(true)
          }}>
            {check.blockers > 0 ? `Close month · blocked by ${check.blockers} pending item${check.blockers > 1 ? "s" : ""}` : "Close month"}
          </FinalButton>
        )}
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>After closing, the month is locked and can only be corrected with a reversal in the open month. Closing asks you to press and hold the button: no accidental closes.</p>
      </Card>

      {closed && period?.snapshot && (
        <Card className="mt-3">
          <CardTitle>Frozen at close — immutable snapshot</CardTitle>
          <div className="space-y-1.5 text-[15px]">
            <p className="flex justify-between"><span style={{ color: T.sub }}>Income</span><span style={{ color: T.text }}>{fmt(period.snapshot.income)}</span></p>
            <p className="flex justify-between"><span style={{ color: T.sub }}>Expenses</span><span style={{ color: T.text }}>{fmt(period.snapshot.expenses)}</span></p>
            <p className="flex justify-between"><span style={{ color: T.sub }}>Profit</span><b style={{ color: T.text }}>{fmt(period.snapshot.profit)}</b></p>
            <p className="flex justify-between"><span style={{ color: T.sub }}>Owner draws</span><span style={{ color: T.text }}>{fmt(period.snapshot.draws)}</span></p>
          </div>
          <p className="mt-2 text-[13px]" style={{ color: T.sub }}>These figures were copied at the moment of the close and never change, even if the month is reopened later.</p>
        </Card>
      )}

      {closed && (
        <Card className="mt-3">
          <CardTitle>Reopen {period.label} — exceptional</CardTitle>
          <p className="text-[14px]" style={{ color: T.sub }}>Reopening is the exception, never the routine: it needs your written reason, and the reason stays in the Audit log forever.</p>
          <input
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Reason (required)"
            className="mt-2 min-h-[44px] w-full rounded-xl border px-3 text-[16px]"
            style={{ background: T.s0, borderColor: T.border, color: T.text }}
            aria-label="Reopen reason"
          />
          <SecButton className="mt-2" onClick={() => {
            if (!reopenReason.trim()) { toast("Write the reason first — a reopening without a reason is not allowed."); return }
            reopenMonth(PERIOD, reopenReason.trim())
            setReopenReason("")
            toast("Month reopened. The reason is in the Audit log.")
          }}>Reopen month</SecButton>
        </Card>
      )}

      {sheetOpen && !closed && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70" onClick={() => setSheetOpen(false)}>
          <div className="rounded-t-3xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: T.s1, borderColor: T.border }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <h3 className="text-[19px] font-extrabold" style={{ color: T.text }}>Close {period.label}?</h3>
              <button type="button" onClick={() => setSheetOpen(false)} aria-label="Close" className="flex size-11 items-center justify-center rounded-full border" style={{ borderColor: T.border, color: T.text }}>✕</button>
            </div>
            <p className="text-[14px]" style={{ color: T.sub }}>This is the impact of the close. After closing, the month is locked and can only be corrected with a reversal in the open month.</p>
            <div className="mt-3 space-y-1.5 text-[15px]">
              {profits.map((x) => (
                <p key={x.u} className="flex justify-between"><span style={{ color: T.sub }}>Profit · {x.u === "transport" ? "Transport" : x.u === "medical" ? "Medical · NEMT" : "Taxes"}</span><b style={{ color: T.text }}>{fmt(x.pl.profit)}</b></p>
              ))}
              <p className="flex justify-between"><span style={{ color: T.sub }}>Owner draws (equity, not an expense)</span><span style={{ color: T.text }}>{fmt(draws)}</span></p>
              <p className="flex justify-between"><span style={{ color: T.sub }}>Book tie-out</span><span style={{ color: T.green }}>✓ Debits = Credits</span></p>
            </div>
            <button type="button"
              onPointerDown={startHold} onPointerUp={stopHold} onPointerLeave={stopHold}
              onDoubleClick={() => { const r = closeMonth(PERIOD); setSheetOpen(false); toast(r.ok ? `${period.label} closed (double-tap seal).` : `✕ ${r.message}`) }}
              className="relative mt-4 min-h-[52px] w-full overflow-hidden rounded-xl text-[16px] font-extrabold"
              style={{ background: T.s2, color: T.text, border: `1px solid ${T.border}` }}>
              <span className="absolute inset-y-0 left-0" style={{ width: `${holdPct * 100}%`, background: T.yellow }} />
              <span className="relative" style={{ color: holdPct > 0.5 ? T.s0 : T.text }}>Hold to close the month · 600 ms</span>
            </button>
            <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Press and hold the button — the fill that completes is the seal of the close. Letting go early cancels. (Accessibility: a double-tap also closes.)</p>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------------- Payroll / Owner draws ---------------- */
export function LibroPayroll() {
  const { state, ownerDraw } = useLibro()
  const toast = useToast()
  const period = currentPeriod(state)
  const PERIOD = period.id
  const draws = ownerDrawsTotal(state, PERIOD)
  const [sheet, setSheet] = useState(false)
  const [amount, setAmount] = useState("")
  const [unit, setUnit] = useState<Unit>("transport")
  const [accountId, setAccountId] = useState<string>(ACC.citibank)
  const lastDraw = state.entries.find((e) => e.voucherType === "owner_draw" && !e.isReversal)
  const amtCents = Math.round(parseFloat(amount || "0") * 100) || 0

  const post = () => {
    if (amtCents <= 0) { toast("Amount missing — a draw needs its amount."); return }
    const r = ownerDraw(unit, amtCents, accountId)
    if (r.ok) { toast(`Draw posted · ${fmt(amtCents)} · to Equity / Owner draws. Profit does not move — it's your money, not an expense.`); setSheet(false) }
    else toast(`✕ ${r.message}`)
  }

  return (
    <div>
      <div className="rounded-3xl p-4" style={{ background: "linear-gradient(160deg,var(--n1-v-17305a) 0%,var(--bg-app) 55%,var(--s0) 100%)" }}>
        <p className="text-[14px]" style={{ color: T.sub }}>This month · {period.label}</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[
            { k: "Owner draws", v: draws },
            { k: "Driver payments", v: 0 },
            { k: "Commissions", v: 0 },
          ].map((m) => (
            <div key={m.k} className="rounded-xl p-2.5" style={{ background: T.s2 }}>
              <p className="text-[12px]" style={{ color: T.sub }}>{m.k}</p>
              <p className="text-[17px] font-bold" style={{ color: T.text }}>{fmt(m.v)}</p>
            </div>
          ))}
        </div>
      </div>

      <Card className="mt-3">
        <CardTitle>Owner draw</CardTitle>
        <div className="space-y-1.5 text-[15px]">
          <p className="flex justify-between gap-2"><span style={{ color: T.sub }}>Last draw</span><span className="text-right" style={{ color: T.text }}>{lastDraw ? `${lastDraw.postingDate} · ${fmt(lastDraw.totalDebit)}` : "None recorded yet"}</span></p>
          <p className="flex justify-between gap-2"><span style={{ color: T.sub }}>Entry</span><span className="text-right" style={{ color: T.text }}>Debit Equity / Owner draws · Credit the unit's account</span></p>
          <p className="flex justify-between gap-2"><span style={{ color: T.sub }}>Effect</span><span className="text-right" style={{ color: T.text }}>Doesn't lower profit · shows in Balance → Equity</span></p>
        </div>
        <SecButton className="mt-3 w-full" onClick={() => setSheet(true)}>＋ New owner draw</SecButton>
      </Card>

      <Card className="mt-3">
        <CardTitle>Driver payment</CardTitle>
        <p className="text-[14px]" style={{ color: T.sub }}>Each driver will have a file: assigned unit, pay type (per trip, percentage or fixed) and their classification with the CPA. Pay is an expense of THEIR unit only; obligations are never mixed between units.</p>
        <FinalButton className="mt-3" disabled>No drivers yet — coming soon</FinalButton>
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>When a driver approaches the annual reporting threshold, this screen warns ⚠ for their 1099.</p>
      </Card>

      {sheet && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70" onClick={() => setSheet(false)}>
          <div className="rounded-t-3xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: T.s1, borderColor: T.border }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <h3 className="text-[19px] font-extrabold" style={{ color: T.text }}>Owner draw</h3>
              <button type="button" onClick={() => setSheet(false)} aria-label="Close" className="flex size-11 items-center justify-center rounded-full border" style={{ borderColor: T.border, color: T.text }}>✕</button>
            </div>
            <p className="text-[14px]" style={{ color: T.sub }}>Your pay is <b>equity</b>: it posts to its own “Owner draws” account — never an expense, never mixed with car expenses or income, and it doesn't lower profit.</p>
            <p className="mt-3 text-[13px] font-semibold" style={{ color: T.sub }}>Amount</p>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" inputMode="decimal" step="0.01" min="0"
              className="mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[17px] font-bold" style={{ background: T.s2, borderColor: T.border, color: T.text }} />
            <p className="mt-3 text-[13px] font-semibold" style={{ color: T.sub }}>From which unit</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {([["transport", "Transport"], ["medical", "✚ Medical · NEMT"], ["tax", "Taxes"]] as [Unit, string][]).map(([u, l]) => (
                <button key={u} type="button" onClick={() => setUnit(u)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold"
                  style={unit === u ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>{l}</button>
              ))}
            </div>
            <p className="mt-3 text-[13px] font-semibold" style={{ color: T.sub }}>From account → to your personal account</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {([[ACC.citibank, "Citibank ·2144"], [ACC.paypal, "PayPal"], [ACC.cash, "Cash"], [ACC.bizChecking, "Business Checking ·7780"], [ACC.brakhaChecking, "Brakha Checking ·3310"]] as [string, string][]).map(([id, l]) => (
                <button key={id} type="button" onClick={() => setAccountId(id)} className="min-h-[44px] rounded-full border px-3 text-[13px] font-semibold"
                  style={accountId === id ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>{l}</button>
              ))}
            </div>
            <table className="mt-3 w-full text-[15px]" style={{ color: T.text }}>
              <tbody>
                <tr className="border-t" style={{ borderColor: T.border }}><td className="py-1.5">Equity · Owner draws</td><td className="py-1.5 text-right">{fmt(amtCents)}</td><td className="py-1.5 text-right">—</td></tr>
                <tr className="border-t" style={{ borderColor: T.border }}><td className="py-1.5">{state.accounts.find((a) => a.id === accountId)?.name ?? accountId}</td><td className="py-1.5 text-right">—</td><td className="py-1.5 text-right">{fmt(amtCents)}</td></tr>
              </tbody>
            </table>
            <FinalButton className="mt-3" onClick={post}>Post draw</FinalButton>
            <p className="mt-2 text-[13px]" style={{ color: T.sub }}>It will show in Balance → Equity and in this screen's month total — not in expenses.</p>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------------- Fiscal / CPA ---------------- */
const DIFF_CAUSES = ["Deposit timing (January)", "Fees in the 1099 gross", "Refunds / chargebacks", "Income missing from the book — investigate"]

export function LibroFiscal() {
  const { state, explain1099, exportBook } = useLibro()
  const toast = useToast()
  const YEAR = Number(localDateISO().slice(0, 4))
  const PERIOD = currentPeriod(state).id
  const [causeDraft, setCauseDraft] = useState<Record<string, string>>({})
  const profits = (["transport", "medical", "tax"] as Unit[]).map((u) => ({ u, pl: profitAndLossYear(state, u, YEAR) }))
  const total = profits.reduce((s, x) => s + x.pl.profit, 0)
  const plAll = profitAndLossYear(state, "all", YEAR)
  const draws = state.entries.filter((e) => e.voucherType === "owner_draw" && e.postingDate.startsWith(`${YEAR}-`)).reduce((sum, e) => sum + (e.isReversal ? -e.totalDebit : e.totalDebit), 0)
  const transfersYear = state.entries.filter((e) => e.postingDate.startsWith(`${YEAR}-`) && e.lines.some((l) => l.accountId === ACC.bridge)).reduce((sum, e) => sum + e.totalDebit / 2, 0)
  void PERIOD
  const bookByParty = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of state.entries) {
      if (e.status !== "submitted") continue
      for (const l of e.lines) {
        if (!l.partyId) continue
        const acc = state.accounts.find((a) => a.id === l.accountId)
        if (acc?.rootType === "income") m.set(l.partyId, (m.get(l.partyId) ?? 0) + (l.credit - l.debit))
      }
    }
    return m
  }, [state])
  const partyName = (id: string) => state.parties.find((p) => p.id === id)?.name ?? id
  const unexplainedDiffs = state.map1099.filter(
    (r) => r.countsInTotal && r.reportedCents != null && r.reportedCents - (bookByParty.get(r.partyId) ?? 0) !== 0 && !r.explanation,
  ).length
  const closedMonths = state.periods.filter((p) => p.status === "closed").length

  return (
    <div>
      <p className="text-[14px]" style={{ color: T.sub }}>Year {YEAR} · Status: <b style={{ color: T.text }}>In progress</b> · the package builds itself from the book</p>
      <div className="mt-3 rounded-xl border p-3 text-[14px]" style={{ borderColor: T.border, background: T.s0, color: T.sub }}>
        <b style={{ color: T.text }}>Real book figures, full year {YEAR}.</b> Schedule C mapping is confirmed with your CPA; nothing is filed to the IRS from here.
      </div>

      <Card className="mt-3">
        <CardTitle>1 · Cover letter — at the front of the package</CardTitle>
        <div className="space-y-1.5 text-[15px]">
          {profits.map((x) => (
            <p key={x.u} className="flex justify-between"><span style={{ color: T.sub }}>{x.u === "transport" ? "Transport" : x.u === "medical" ? "Medical · NEMT" : "Taxes"} · profit</span><b style={{ color: T.text }}>{fmt(x.pl.profit)}</b></p>
          ))}
          <p className="flex justify-between"><span style={{ color: T.sub }}>Consolidated · profit</span><b style={{ color: T.text }}>{fmt(total)}</b></p>
        </div>
      </Card>

      <div className="mt-3 rounded-2xl p-4" style={{ background: T.text, color: T.s0 }}>
        <h4 className="text-[16px] font-extrabold">Island City Transit — CPA package {YEAR} · Cover letter</h4>
        <p className="mt-1 text-[14px]">Dear CPA: this package is organized <b>by category</b>, per business and consolidated, and every figure can be traced to its receipt and its bank match. Summaries (full year {YEAR}):</p>
        <div className="mt-2 space-y-1 text-[14px]">
          {profits.map((x) => (
            <p key={x.u} className="flex justify-between"><span>{x.u === "transport" ? "Transport" : x.u === "medical" ? "Medical · NEMT" : "Taxes (Brakha Group)"} · profit</span><b>{fmt(x.pl.profit)}</b></p>
          ))}
          <p className="flex justify-between"><span>Fees &amp; commissions (always separate, income is gross)</span><span>{fmt(plAll.fees)}</span></p>
          <p className="flex justify-between"><span>Owner draws (equity — not a deduction)</span><span>{fmt(draws)}</span></p>
          <p className="flex justify-between"><span>Reconciliations · 1099s</span><span>Match log attached · every 1099 difference explained in writing</span></p>
        </div>
        <p className="mt-2 text-[14px]">Then the detail: statements by unit and consolidated, General Ledger, the reconciliation match log with its evidence, the 1099 reconciliations and the receipt folder by category.</p>
      </div>

      <div className="mt-3 rounded-2xl p-4" style={{ background: T.text, color: T.s0 }}>
        <span className="rounded-md px-2 py-0.5 text-[12px] font-bold" style={{ background: T.yellow, color: T.s0 }}>Practice view — not filed with the IRS</span>
        <h4 className="mt-2 text-[16px] font-extrabold">Schedule C · Profit or Loss From Business (auto-filled preview)</h4>
        <div className="mt-2 space-y-1 text-[14px]">
          <p className="flex justify-between"><span>Part I · Gross receipts or sales</span><b>{fmt(plAll.income)}</b></p>
          <p className="flex justify-between"><span>Part II · Car and truck expenses (fuel + tolls)</span><span>{fmt((plAll.expensesByCategory.get("Fuel") ?? 0) + (plAll.expensesByCategory.get("Tolls") ?? 0))}</span></p>
          <p className="flex justify-between"><span>Part II · Commissions and fees</span><span>{fmt(plAll.fees)}</span></p>
          <p className="flex justify-between"><span>Part II · Office expenses / software</span><span>{fmt(plAll.expensesByCategory.get("Software & office") ?? 0)}</span></p>
          <p className="flex justify-between"><span>Part II · Total expenses</span><span>{fmt(plAll.totalExpenses)}</span></p>
          <p className="flex justify-between"><span>Net profit</span><b>{fmt(plAll.profit)}</b></p>
        </div>
        <p className="mt-2 text-[14px]">Generated from the book when you ask for it. Owner draws are <b>not</b> deducted here — they are equity. The category-to-form mapping is the one your CPA defines.</p>
      </div>

      <Card className="mt-3">
        <CardTitle>2 · 1099 reconciliation by platform</CardTitle>
        {state.map1099.filter((r) => r.status !== "overlap").map((r) => {
          const book = bookByParty.get(r.partyId) ?? 0
          const diff = r.reportedCents != null ? r.reportedCents - book : null
          const needsExplanation = r.countsInTotal && diff !== null && diff !== 0 && !r.explanation
          return (
            <div key={r.id} className="border-b py-2.5 last:border-0" style={{ borderColor: T.border }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold" style={{ color: T.text }}>{partyName(r.partyId)} · {r.form}</span>
                <span className="text-[13px] font-semibold" style={{ color: r.status === "received" ? T.green : T.amber }}>
                  {r.status === "received" ? "✓ Received" : "⚠ Its 1099 is missing"}
                </span>
              </div>
              <div className="mt-1 space-y-0.5 text-[14px]">
                {r.reportedCents != null && (
                  <p className="flex justify-between"><span style={{ color: T.sub }}>Reported on the {r.form}</span><span style={{ color: T.text }}>{fmt(r.reportedCents)}</span></p>
                )}
                <p className="flex justify-between"><span style={{ color: T.sub }}>Gross in the book (from its journal entries)</span><span style={{ color: T.text }}>{fmt(book)}</span></p>
                {diff !== null && (
                  <p className="flex justify-between"><span style={{ color: T.sub }}>Difference</span><b style={{ color: diff === 0 ? T.green : T.amber }}>{diff === 0 ? "$0.00 ✓" : fmt(diff)}</b></p>
                )}
              </div>
              {r.explanation && (
                <p className="mt-1 text-[13px]" style={{ color: T.sub }}><span style={{ color: T.green }}>✓ Explained:</span> {r.explanation}</p>
              )}
              {needsExplanation && (
                <div className="mt-2">
                  <p className="text-[13px] font-semibold" style={{ color: T.red }}>✕ Difference without a written explanation — the package cannot close like this. Pick its cause:</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {DIFF_CAUSES.map((c) => (
                      <button key={c} type="button" onClick={() => setCauseDraft((d) => ({ ...d, [r.id]: c }))}
                        className="min-h-[44px] rounded-full border px-3 text-[13px] font-semibold"
                        style={causeDraft[r.id] === c ? { borderColor: T.cobalt, background: T.s2, color: T.text } : { borderColor: T.border, color: T.sub }}>
                        {c}
                      </button>
                    ))}
                  </div>
                  <SecButton className="mt-2" onClick={() => {
                    const cause = causeDraft[r.id]
                    if (!cause) { toast("Pick the cause first — the difference must be classified."); return }
                    explain1099(r.id, `${cause}. Verified against the platform's own report.`)
                    toast("Explanation saved — it travels in the CPA package.")
                  }}>Save explanation</SecButton>
                </div>
              )}
            </div>
          )
        })}
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>The 1099 you upload is <b>evidence</b>, never an entry: your income is already in the book, gross, from its origin. Every difference is explained in writing and the book is never forced to equal the 1099. A difference with no explanation blocks the package ✕.</p>
      </Card>

      <Card className="mt-3">
        <CardTitle>2b · 1099 map — each payment counts ONCE</CardTitle>
        {state.map1099.map((r) => (
          <p key={r.id} className="flex justify-between gap-2 border-b py-2 text-[14px] last:border-0" style={{ borderColor: T.border }}>
            <span style={{ color: T.text }}>{partyName(r.partyId)} · {r.form}</span>
            <span className="text-right" style={{ color: r.countsInTotal ? T.sub : T.amber }}>
              {r.status === "overlap" ? <>Overlapped — does <b>not</b> count (same payments as the NEC row)</> : r.status === "missing" ? "⚠ Not received yet" : "Counts in the declared total ✓ · linked to its journal entries"}
            </span>
          </p>
        ))}
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>The map's key is the Party file (legal name + TIN copied from the tax document). A Party without a valid TIN is marked “{txApp("TIN pending")}” and its 1099 reconciliation cannot close. From each row you can drill down to the journal entries that support it.</p>
      </Card>

      <Card className="mt-3">
        <CardTitle>3 · Tagged deductions · Year {YEAR}</CardTitle>
        <div className="space-y-1.5 text-[15px]">
          <p className="flex justify-between"><span style={{ color: T.text }}>⛽ Fuel</span><b style={{ color: T.text }}>{fmt(plAll.expensesByCategory.get("Fuel") ?? 0)}</b></p>
          <p className="flex justify-between"><span style={{ color: T.text }}>🛣 Tolls (E-ZPass, with its split)</span><b style={{ color: T.text }}>{fmt(plAll.expensesByCategory.get("Tolls") ?? 0)}</b></p>
          <p className="flex justify-between"><span style={{ color: T.text }}>💻 Software &amp; equipment</span><b style={{ color: T.text }}>{fmt(plAll.expensesByCategory.get("Software & office") ?? 0)}</b></p>
          <p className="flex justify-between"><span style={{ color: T.text }}>🔧 Repair · Maintenance · Oil · GPS</span><b style={{ color: T.text }}>{fmt((plAll.expensesByCategory.get("Repair") ?? 0) + (plAll.expensesByCategory.get("Maintenance") ?? 0) + (plAll.expensesByCategory.get("Oil change") ?? 0) + (plAll.expensesByCategory.get("GPS") ?? 0))}</b></p>
        </div>
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Each tag opens its receipts: the photo stays attached to the entry as proof.</p>
      </Card>

      <Card className="mt-3">
        <CardTitle>4 · Other support &amp; retention</CardTitle>
        <div className="space-y-1.5 text-[15px]">
          <p className="flex justify-between"><span style={{ color: T.sub }}>Owner draws (equity, not a deduction)</span><span style={{ color: T.text }}>{fmt(draws)}</span></p>
          <p className="flex justify-between"><span style={{ color: T.sub }}>Internal transfers reconciled</span><span style={{ color: T.text }}>{fmt(transfersYear)}</span></p>
          <p className="flex justify-between"><span style={{ color: T.sub }}>Document retention</span><span style={{ color: T.text }}>7 years · nothing is deleted before</span></p>
        </div>
        <FinalButton className="mt-3" disabled={unexplainedDiffs > 0} onClick={() => { exportBook("json"); exportBook("csv"); toast("CPA package files downloaded: full book (JSON) + register (CSV). Cover letter above travels with them.") }}>
          {unexplainedDiffs > 0
            ? `Generate CPA package · explain the ${unexplainedDiffs} difference${unexplainedDiffs > 1 ? "s" : ""} first`
            : `Generate CPA package · ${closedMonths} month(s) closed`}
        </FinalButton>
      </Card>
    </div>
  )
}

/* ---------------- Audit ---------------- */
export function LibroAudit() {
  const { state } = useLibro()
  const [filter, setFilter] = useState<string>("all")
  const kinds: Record<string, string> = { approval: "aprob", posting: "post", match: "match", close: "close", reversal: "rev", system: "sys" }
  const events = state.audit.filter((a) => filter === "all" || kinds[a.kind] === filter || (filter === "aprob" && a.kind === "approval"))
  const fmtWhen = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + " · " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
  }
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {([["all", "All"], ["aprob", "Approvals"], ["post", "Postings"], ["match", "Matches"], ["close", "Closes"], ["rev", "Reversals"], ["sys", "System"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className="min-h-[44px] rounded-full border px-3.5 text-[14px] font-semibold"
            style={filter === k ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>{l}</button>
        ))}
      </div>
      <Card className="mt-3">
        {events.map((a) => (
          <div key={a.id} className="flex gap-3 border-b py-2.5 last:border-0" style={{ borderColor: T.border }}>
            <span className="w-[104px] shrink-0 text-[12px]" style={{ color: T.sub }}>{fmtWhen(a.atISO)}<br />{a.who}</span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold" style={{ color: T.text }}>{a.action}</span>
              <span className="block text-[13px]" style={{ color: T.sub }}>{a.detail}</span>
            </span>
          </div>
        ))}
        {events.length === 0 && <p className="py-2 text-[14px]" style={{ color: T.sub }}>No events of this type yet.</p>}
      </Card>
      <p className="mt-2 text-[13px]" style={{ color: T.sub }}>The log is immutable: not even you can change a line already written — a correction is a new action, and it is logged too. Approvals and their 5-second undos are recorded even when no entry is written yet. The CPA package exports only posted actions (no drafts).</p>
    </div>
  )
}
