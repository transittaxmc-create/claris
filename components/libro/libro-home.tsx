"use client"

/** Libro · Inicio — the ONLY Libro screen with the Nivel 2 gradient + glow. */
import React, { useMemo } from "react"
import { useLibro } from "@/lib/libro/store"
import { accountBalance, profitAndLoss, ownerDrawsTotal, trialBalance, currentPeriod, glLines, periodOf, ACC, type Unit } from "@/lib/libro/ledger"
import { T, fmt, ScopeChips, SCOPE_LABEL, UNIT_LABEL, UNIT_ICON, type Scope } from "./libro-ui"

export function LibroHome({ scope, setScope, go }: {
  scope: Scope
  setScope: (s: Scope) => void
  go: (s: string, arg?: string) => void
}) {
  const { state } = useLibro()
  const unit: Unit | "all" = scope
  // Dixie fix #9: the period comes from the Book's state (the period that
  // contains business-local today) — never a hardcoded month.
  const period = useMemo(() => currentPeriod(state), [state])
  const PERIOD = period.id
  const pl = useMemo(() => profitAndLoss(state, unit, PERIOD), [state, unit, PERIOD])
  const draws = useMemo(() => ownerDrawsTotal(state, PERIOD), [state, PERIOD])
  const tb = useMemo(() => trialBalance(state), [state])
  const units = useMemo(() => (["transport", "medical", "tax"] as Unit[]).map((u) => ({ u, pl: profitAndLoss(state, u, PERIOD) })), [state, PERIOD])
  const totalIncome = units.reduce((s, x) => s + x.pl.income, 0) || 1

  const moneyAccounts = [
    { id: ACC.citibank, label: "Citibank ·2144", sub: "Main account", unit: "transport" as Unit },
    { id: ACC.paypal, label: "PayPal", sub: "Platform payouts", unit: "transport" as Unit },
    { id: ACC.cash, label: "Cash", sub: "Cash collected", unit: "transport" as Unit },
    { id: ACC.bizChecking, label: "Business Checking ·7780", sub: "NEMT company payments", unit: "medical" as Unit },
    { id: ACC.brakhaChecking, label: "Brakha Checking ·3310", sub: "Tax clients", unit: "tax" as Unit },
    { id: ACC.visa, label: "💳 Visa Business", sub: "Liability · credit card", unit: "transport" as Unit },
    { id: ACC.amex, label: "💳 Amex ·3005", sub: "Liability · credit card", unit: "medical" as Unit },
  ]
  const balances = moneyAccounts.map((a) => ({ ...a, bal: accountBalance(state, a.id) }))
  const assets = balances.filter((b) => b.bal > 0).reduce((s, b) => s + b.bal, 0)
  const liabilities = balances.filter((b) => b.bal < 0).reduce((s, b) => s + b.bal, 0)
  const pendingInbox = state.inbox.filter((i) => i.status === "pending" || i.status === "duplicate").length
  const pendingAr = state.receivables.filter((r) => r.status === "pending" || r.status === "exception").length
  const pendingRecon = state.reconPairs.filter((p) => p.status === "proposed").length + state.reconExceptions.filter((e) => e.status === "open").length

  // Sparkline from the REAL GL (Dixie fix #9 — the points used to be a
  // fixed drawing): daily income vs. expenses of the current period,
  // last 7 days with activity, scaled to the box.
  const spark = useMemo(() => {
    const gl = glLines(state).filter((g) => periodOf(g.postingDate) === PERIOD)
    const days = [...new Set(gl.map((g) => g.postingDate))].sort().slice(-7)
    if (days.length < 2) return null
    const per = days.map((d) => {
      let inc = 0, exp = 0
      for (const g of gl) {
        if (g.postingDate !== d) continue
        if (g.rootType === "income") inc += g.credit - g.debit
        if (g.rootType === "expense") exp += g.debit - g.credit
      }
      return { d, inc, exp }
    })
    const max = Math.max(...per.map((x) => Math.max(x.inc, x.exp)), 1)
    const px = (i: number) => (days.length === 1 ? 160 : (i / (days.length - 1)) * 320)
    const py = (v: number) => 50 - (v / max) * 42
    return {
      days: days.length,
      income: per.map((x, i) => `${px(i)},${py(x.inc)}`).join(" "),
      expenses: per.map((x, i) => `${px(i)},${py(x.exp)}`).join(" "),
    }
  }, [state, PERIOD])

  return (
    <div>
      {/* Nivel 2: gradient + cobalt glow — ONLY here and on the Statements header */}
      <div className="rounded-3xl p-4" style={{ background: "linear-gradient(160deg,var(--n1-v-17305a) 0%,var(--bg-app) 55%,var(--s0) 100%)", boxShadow: `0 0 44px color-mix(in srgb, var(--cobalto) 18%, transparent)` }}>
        <ScopeChips scope={scope} onChange={setScope} />
        <p className="mt-3 text-[14px]" style={{ color: T.sub }}>Profit this month · {SCOPE_LABEL[scope]}</p>
        <p className="text-[44px] font-extrabold leading-none" style={{ color: T.text }}>{fmt(pl.profit)}</p>
        <span className="mt-2 inline-block rounded-full border px-2.5 py-1 text-[12px] font-bold" style={{ borderColor: T.border, color: tb.balanced ? T.green : T.red }}>
          {tb.balanced ? "✓ Book balanced · Debits = Credits" : "✕ Book does not balance"}
        </span>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { k: "Gross income", v: pl.income },
            { k: "Expenses", v: pl.totalExpenses },
            { k: "Owner draws", v: scope === "all" || scope === "transport" ? draws : 0 },
          ].map((m) => (
            <div key={m.k} className="rounded-xl p-2.5" style={{ background: T.s2 }}>
              <p className="text-[12px]" style={{ color: T.sub }}>{m.k}</p>
              <p className="text-[17px] font-bold" style={{ color: T.text }}>{fmt(m.v)}</p>
            </div>
          ))}
        </div>
        {spark && (
          <>
            <svg viewBox="0 0 320 56" preserveAspectRatio="none" className="mt-3 h-12 w-full" aria-hidden="true">
              <polyline points={spark.income} fill="none" stroke={T.cyan} strokeWidth="2.5" strokeLinecap="round" />
              <polyline points={spark.expenses} fill="none" stroke="color-mix(in srgb, var(--n1-ink-3) 35%, transparent)" strokeWidth="2" />
            </svg>
            <p className="text-[12px]" style={{ color: T.sub }}>
              <span style={{ color: T.cyan }}>—</span> Income · last {spark.days} active days&nbsp;&nbsp;<span style={{ color: "color-mix(in srgb, var(--n1-ink-3) 50%, transparent)" }}>—</span> Expenses · last {spark.days} active days
            </p>
          </>
        )}
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>The month by business · share of gross income</p>
        <div className="flex h-2.5 overflow-hidden rounded-full" style={{ background: T.s0 }}>
          {units.map((x, i) => (
            <div key={x.u} style={{ width: `${(x.pl.income / totalIncome) * 100}%`, background: [T.text, "color-mix(in_srgb,_var(--n1-ink-3)_55%,_transparent)", "color-mix(in_srgb,_var(--n1-ink-3)_30%,_transparent)"][i] }} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-1 text-[13px]" style={{ color: T.text }}>
          {units.map((x) => <span key={x.u}>{UNIT_ICON[x.u]} {UNIT_LABEL[x.u]} {fmt(x.pl.income)}</span>)}
        </div>
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>One glance = how the business splits. The units are told apart by name and tone, never by color; cobalt is only for selection. Tap a unit card below to filter the whole Book.</p>
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-1 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Money in accounts</p>
        {balances.map((b) => (
          <button key={b.id} type="button" onClick={() => go("recon")} className="flex w-full items-center gap-2 border-b py-2.5 text-left last:border-0" style={{ borderColor: T.border }}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold" style={{ color: T.text }}>{b.label} <span className="ml-1 rounded-md border px-1.5 py-0.5 text-[11px]" style={{ borderColor: T.border, color: T.sub }}>{UNIT_LABEL[b.unit]}</span></span>
              <span className="block text-[13px]" style={{ color: T.sub }}>{b.sub}</span>
            </span>
            <span className="text-[16px] font-bold" style={{ color: T.text }}>{fmt(b.bal)}</span>
          </button>
        ))}
        <div className="flex items-center justify-between pt-2.5">
          <span className="text-[15px] font-bold" style={{ color: T.text }}>Total in accounts</span>
          <span className="text-[16px] font-bold" style={{ color: T.text }}>{fmt(assets + liabilities)}</span>
        </div>
        <p className="text-[13px]" style={{ color: T.sub }}>Assets {fmt(assets)} · Liabilities {fmt(liabilities)}</p>
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-1 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Needs your attention</p>
        {[
          { label: "Inbox to review", sub: "Receipts and screenshots waiting for approval", n: pendingInbox, target: "intray" },
          { label: "Receivables waiting", sub: "Each platform reconciles on its own", n: pendingAr, target: "receivables" },
          { label: "Reconciliation pending", sub: "Bank movements unconfirmed", n: pendingRecon, target: "recon" },
          { label: `${period.label.replace(/ \d{4}$/, "")} to close`, sub: "Closing unlocks when the pending items are resolved", n: null as number | null, target: "close" },
        ].map((r) => (
          <button key={r.label} type="button" onClick={() => go(r.target)} className="flex w-full items-center gap-2 border-b py-2.5 text-left last:border-0" style={{ borderColor: T.border }}>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{r.label}</span>
              <span className="block text-[13px]" style={{ color: T.sub }}>{r.sub}</span>
            </span>
            {r.n !== null && <span className="text-[20px] font-extrabold" style={{ color: r.n > 0 ? T.amber : T.sub }}>{r.n}</span>}
            <span style={{ color: T.sub }}>›</span>
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-3">
        {units.map((x) => (
          <button key={x.u} type="button" onClick={() => setScope(x.u)} className="block w-full rounded-2xl border p-4 text-left"
            style={{ background: T.s1, borderColor: scope === x.u ? T.cobalt : T.border, boxShadow: scope === x.u ? `0 0 0 1px ${T.cobalt}` : undefined }}>
            <p className="text-[16px] font-bold" style={{ color: T.text }}>{UNIT_ICON[x.u]} {UNIT_LABEL[x.u]}</p>
            <p className="text-[13px]" style={{ color: T.sub }}>{x.u === "transport" ? "Island City Transit" : x.u === "medical" ? "Work for companies" : "Brakha Group Tax Services"}</p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-[14px]">
              <span style={{ color: T.sub }}>Income<br /><b style={{ color: T.text }}>{fmt(x.pl.income)}</b></span>
              <span style={{ color: T.sub }}>Expenses<br /><b style={{ color: T.text }}>{fmt(x.pl.totalExpenses)}</b></span>
              <span style={{ color: T.sub }}>Profit<br /><b style={{ color: T.text }}>{fmt(x.pl.profit)}</b></span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
