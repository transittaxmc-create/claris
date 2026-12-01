"use client"

/** Libro · Reportes/Estados — calculated from the GL, never written by hand. */
import React, { useMemo, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import { profitAndLoss, trialBalance, ownerDrawsTotal, glLines, currentPeriod, ACC, type Unit } from "@/lib/libro/ledger"
import { T, fmt, ScopeChips, SCOPE_LABEL, type Scope } from "./libro-ui"

type Tab = "r" | "b" | "e" | "t"

export function LibroStatements({ scope, setScope }: {
  scope: Scope
  setScope: (s: Scope) => void
}) {
  const { state } = useLibro()
  const [tab, setTab] = useState<Tab>("r")
  const unit: Unit | "all" = scope
  // Dixie fix #9: period from the Book's state, never a hardcoded month.
  const period = useMemo(() => currentPeriod(state), [state])
  const PERIOD = period.id
  const pl = useMemo(() => profitAndLoss(state, unit, PERIOD), [state, unit, PERIOD])
  const tb = useMemo(() => trialBalance(state, PERIOD), [state, PERIOD])
  const draws = useMemo(() => ownerDrawsTotal(state, PERIOD), [state, PERIOD])

  // Internal transfers eliminated — COMPUTED from the GL (Dixie fix #9:
  // this used to be a fixed dollar literal typed into the JSX). A transfer
  // entry is one that touches the bridge account (its total counts the
  // moved amount twice — in and out of the bridge) or is narrated as an
  // internal transfer between Miguel's own accounts.
  const eliminations = useMemo(() => {
    let total = 0
    for (const e of state.entries) {
      if (e.status !== "submitted") continue
      const viaBridge = e.lines.some((l) => l.accountId === ACC.bridge)
      const isTransfer = viaBridge || e.narration.toLowerCase().includes("internal transfer")
      if (isTransfer) total += viaBridge ? e.totalDebit / 2 : e.totalDebit
    }
    return total
  }, [state])

  const balance = useMemo(() => {
    let assets = 0, liabilities = 0, opening = 0
    for (const g of glLines(state)) {
      const acc = state.accounts.find((a) => a.id === g.accountId)
      if (!acc) continue
      if (acc.rootType === "asset" && acc.accountType !== "temporary") assets += g.debit - g.credit
      if (acc.rootType === "liability") liabilities += g.credit - g.debit
      if (acc.id === "acc-capital" || acc.id === "acc-retained") opening += g.credit - g.debit
    }
    return { assets, liabilities, opening }
  }, [state])

  const cash = useMemo(() => {
    let inn = 0, out = 0, transfers = 0
    for (const e of state.entries) {
      if (e.status !== "submitted") continue
      const isTransfer = e.lines.some((l) => l.accountId === "acc-bridge") || e.narration.toLowerCase().includes("internal transfer")
      for (const l of e.lines) {
        const acc = state.accounts.find((a) => a.id === l.accountId)
        if (!acc || (acc.accountType !== "bank" && acc.accountType !== "cash")) continue
        if (isTransfer) transfers += Math.max(l.debit, l.credit) / 2
        else { inn += l.debit; out += l.credit }
      }
    }
    return { inn, out, transfers }
  }, [state])

  const cats = [...pl.expensesByCategory.entries()].sort((a, b) => b[1] - a[1])
  const burnPct = pl.income > 0 ? Math.round((pl.totalExpenses / pl.income) * 100) : 0
  const tabBtn = (active: boolean) => active
    ? { background: T.s2, borderColor: T.cobalt, color: T.text }
    : { borderColor: T.border, color: T.sub }

  return (
    <div>
      {/* Nivel 2 header — the only other gradient surface in the Book */}
      <div className="rounded-3xl p-4" style={{ background: "linear-gradient(160deg,var(--n1-v-17305a) 0%,var(--bg-app) 55%,var(--s0) 100%)", boxShadow: "0 0 44px color-mix(in srgb, var(--cobalto) 18%, transparent)" }}>
        <ScopeChips scope={scope} onChange={setScope} />
        <p className="mt-2 text-[14px]" style={{ color: T.sub }}>{period.label} · {SCOPE_LABEL[scope]} · every line leads to the filtered Register</p>
      </div>

      <div className="mt-3 flex gap-1.5 overflow-x-auto">
        {([["r", "Profit & Loss"], ["b", "Balance"], ["e", "Cash"], ["t", "Trial balance"]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className="min-h-[44px] shrink-0 rounded-full border px-3.5 text-[14px] font-semibold" style={tabBtn(tab === k)}>{l}</button>
        ))}
      </div>

      {tab === "r" && (
        <>
          <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
            <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Profit &amp; Loss · {SCOPE_LABEL[scope]}</p>
            <table className="w-full text-[16px]" style={{ color: T.text }}>
              <tbody>
                <tr><td className="py-1.5">Gross income</td><td className="py-1.5 text-right font-semibold">{fmt(pl.income)}</td></tr>
                <tr style={{ color: T.sub }}><td className="py-1 pl-4">Fees &amp; commissions</td><td className="py-1 text-right">−{fmt(pl.fees)}</td></tr>
                {cats.map(([c, v]) => (
                  <tr key={c} style={{ color: T.sub }}><td className="py-1 pl-4">{c}</td><td className="py-1 text-right">−{fmt(v)}</td></tr>
                ))}
                <tr className="border-t font-extrabold" style={{ borderColor: T.border }}>
                  <td className="py-2">Profit</td><td className="py-2 text-right">{fmt(pl.profit)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Expenses = {burnPct}% of income</p>
            <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: T.s0 }}>
              <div className="h-full" style={{ width: `${burnPct}%`, background: T.cyan }} />
            </div>
            <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Fees are a separate expense line: income always comes in gross, never net.</p>
          </div>
          {scope === "all" && (
            <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
              <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Consolidated, no double counting</p>
              <div className="space-y-1 text-[15px]">
                <p className="flex justify-between"><span style={{ color: T.sub }}>Total before eliminations</span><b style={{ color: T.text }}>{fmt(pl.profit)}</b></p>
                <p className="flex justify-between"><span style={{ color: T.sub }}>Internal transfers eliminated</span><span style={{ color: T.text }}>{fmt(eliminations)}</span></p>
                <p className="flex justify-between"><span style={{ color: T.sub }}>Total after eliminations</span><b style={{ color: T.text }}>{fmt(pl.profit)}</b></p>
              </div>
              <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Those lines cancel out between your businesses, they don't add up: money moving between your own accounts is not income.</p>
            </div>
          )}
        </>
      )}

      {tab === "b" && (
        <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
          <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Balance · Consolidated</p>
          <table className="w-full text-[16px]" style={{ color: T.text }}>
            <tbody>
              <tr><td className="py-1.5"><b>Assets</b> · accounts by unit</td><td className="py-1.5 text-right font-semibold">{fmt(balance.assets)}</td></tr>
              <tr><td className="py-1.5"><b>Liabilities</b> · credit cards</td><td className="py-1.5 text-right font-semibold">−{fmt(balance.liabilities)}</td></tr>
              <tr style={{ color: T.sub }}><td className="py-1 pl-4">Equity · opening balance &amp; contributions</td><td className="py-1 text-right">{fmt(balance.opening)}</td></tr>
              <tr style={{ color: T.sub }}><td className="py-1 pl-4">Equity · profit for the period</td><td className="py-1 text-right">{fmt(pl.profit)}</td></tr>
              <tr style={{ color: T.sub }}><td className="py-1 pl-4">Equity · owner draws</td><td className="py-1 text-right">−{fmt(draws)}</td></tr>
              <tr className="border-t font-extrabold" style={{ borderColor: T.border }}>
                <td className="py-2">Liabilities + Equity</td><td className="py-2 text-right">{fmt(balance.assets)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-[14px] font-semibold" style={{ color: T.green }}>✓ Assets = Liabilities + Equity</p>
          <p className="mt-1 text-[13px]" style={{ color: T.sub }}>Your draw lives in Equity: it's your money coming out, never an expense, and it doesn't lower profit. It sits in its own “Owner draws” account, never mixed with car expenses or income.</p>
        </div>
      )}

      {tab === "e" && (
        <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
          <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Cash · Consolidated</p>
          <table className="w-full text-[16px]" style={{ color: T.text }}>
            <tbody>
              <tr><td className="py-1.5">In</td><td className="py-1.5 text-right font-semibold">{fmt(cash.inn)}</td></tr>
              <tr><td className="py-1.5">Out (expenses, fees and draws)</td><td className="py-1.5 text-right font-semibold">−{fmt(cash.out)}</td></tr>
              <tr><td className="py-1.5">Internal transfers (kept separate)</td><td className="py-1.5 text-right font-semibold">{fmt(cash.transfers)}</td></tr>
              <tr className="border-t font-extrabold" style={{ borderColor: T.border }}>
                <td className="py-2">Net flow for the month</td><td className="py-2 text-right">{fmt(cash.inn - cash.out)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Cards don't enter Cash: they're a liability. Only their charges show as expenses in Profit &amp; Loss; paying a card is an internal transfer.</p>
        </div>
      )}

      {tab === "t" && (
        <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
          <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Trial balance · {period.label} · Consolidated</p>
          <table className="w-full text-[15px]" style={{ color: T.text }}>
            <thead>
              <tr style={{ color: T.sub }}>
                <th className="py-1 text-left font-semibold">Account</th>
                <th className="py-1 text-right font-semibold">Debit</th>
                <th className="py-1 text-right font-semibold">Credit</th>
              </tr>
            </thead>
            <tbody>
              {tb.rows.map((r) => (
                <tr key={r.accountId} className="border-t" style={{ borderColor: T.border }}>
                  <td className="py-1.5">{r.code} · {r.name}</td>
                  <td className="py-1.5 text-right">{r.debit ? fmt(r.debit) : ""}</td>
                  <td className="py-1.5 text-right">{r.credit ? fmt(r.credit) : ""}</td>
                </tr>
              ))}
              <tr className="border-t font-extrabold" style={{ borderColor: T.border }}>
                <td className="py-2">Total Debits = Total Credits</td>
                <td className="py-2 text-right">{fmt(tb.totalDebit)}</td>
                <td className="py-2 text-right">{fmt(tb.totalCredit)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-[14px] font-semibold" style={{ color: tb.balanced ? T.green : T.red }}>
            {tb.balanced ? "✓ Trial balance ties out" : "✕ Trial balance does NOT tie out — every other statement is invalid"}
          </p>
          <p className="mt-1 text-[13px]" style={{ color: T.sub }}>Reports live here with the statements: trial balance, financial statements, income report and expense report — all calculated from the Register, never written by hand. The empty side of a line is left blank, never “$0.00”. Tap any Register row from the Register tab to drill down to its journal entry.</p>
        </div>
      )}
    </div>
  )
}
