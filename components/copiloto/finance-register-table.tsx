"use client"

import { useEffect, useMemo, type ReactNode } from "react"
import { txApp, txData } from "@/lib/app-lang"
import { cn } from "@/lib/utils"
import { useFinance } from "./finance-store"

type Payment = { description: string; amount: number }

type LedgerRow = {
  id: string
  date: string
  description: string
  source: "Bank" | "Proyectada" | "Sistema"
  income: number
  expense: number
  balance: number
  editor?: ReactNode
  low?: boolean
}

const money = (value: number) => `${value < 0 ? "−" : ""}$${Math.abs(value).toFixed(2)}`
const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })

export function FinanceRegisterTable({
  mode = "bank",
  paymentsByDate = {},
  belowZeroDates = new Set<string>(),
}: {
  mode?: "bank" | "projected"
  paymentsByDate?: Record<string, Payment[]>
  belowZeroDates?: Set<string>
}) {
  const { days, startingBalance, updatePlatformAmount, initializeWeek } = useFinance()

  useEffect(() => {
    if (days.length === 0) initializeWeek()
  }, [days.length, initializeWeek])

  const rows = useMemo(() => {
    let balance = startingBalance
    const result: LedgerRow[] = [
      { id: "opening", date: days[0]?.date ?? "", description: "Starting bank balance", source: "Bank", income: 0, expense: 0, balance },
    ]

    for (const day of days) {
      const actual = day.platforms.filter((platform) => Number(platform.actualAmount) > 0)
      const projected = day.platforms.filter((platform) => Number(platform.projectedAmount) > 0)
      const entries = mode === "bank"
        ? actual.map((platform) => ({ platform, isProjected: false }))
        : [
            ...actual.map((platform) => ({ platform, isProjected: false })),
            ...projected.map((platform) => ({ platform, isProjected: true })),
          ]

      for (const { platform, isProjected } of entries) {
        const amount = Number(isProjected ? platform.projectedAmount : platform.actualAmount) || 0
        balance += amount
        result.push({
          id: `${day.id}-${platform.platformName}-${isProjected ? "projected" : "actual"}`,
          date: day.date,
          description: platform.platformName,
          source: isProjected ? "Proyectada" : "Bank",
          income: amount,
          expense: 0,
          balance,
          editor: (
            <label className="flex w-full items-center gap-1">
              <span className="text-neutral-500">$</span>
              <input
                aria-label={`${isProjected ? "Projection" : "Bank"} ${platform.platformName} ${dayLabel(day.date)}`}
                type="number"
                inputMode="decimal"
                value={amount || ""}
                placeholder="0"
                onChange={(event) => updatePlatformAmount(day.id, platform.platformName, isProjected ? "projectedAmount" : "actualAmount", Number(event.target.value) || 0)}
                className="w-full rounded-md border border-transparent bg-transparent px-3 py-0.5 text-right font-barlow-condensed text-base font-bold text-white outline-none hover:border-neutral-700 focus:border-[var(--yellow)]"
              />
            </label>
          ),
          low: balance < 0,
        })
      }

      if (mode === "projected") {
        for (const payment of paymentsByDate[day.date] ?? []) {
          balance -= payment.amount
          result.push({
            id: `${day.id}-${payment.description}`,
            date: day.date,
            description: payment.description,
            source: "Proyectada",
            income: 0,
            expense: payment.amount,
            balance,
            low: balance < 0 || belowZeroDates.has(day.date),
          })
        }
      }
    }
    return result
  }, [days, startingBalance, mode, paymentsByDate, belowZeroDates, updatePlatformAmount])

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--n1-border)] bg-[var(--bg-app)]" aria-label={mode === "bank" ? "Bank register" : "Projected register"}>
      <div className="flex items-center justify-between border-b border-[var(--n1-border)] bg-[var(--s1)] px-4 py-3">
        <div>
          <h2 className="text-sm font-extrabold text-white">{mode === "bank" ? "Bank register" : "Projected register"}</h2>
          <p className="mt-0.5 text-[10px] text-neutral-400">{mode === "bank" ? "Real transactions for reconciliation" : "Bank balance + projected income and payments"}</p>
        </div>
        <span className="rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[var(--yellow)]">Editable</span>
      </div>

      <div className="space-y-2 px-3 py-3">
        {rows.map((row, index) => (
          <article key={row.id} className={cn("rounded-xl border border-[var(--n1-border)] px-3 py-3 text-xs", row.low && "bg-rose-950/25", index === 0 && "bg-neutral-900/50")}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-neutral-500">Date</span>
                <span className="block font-semibold capitalize text-neutral-300">{index === 0 ? "—" : dayLabel(row.date)}</span>
              </div>
              <div className="shrink-0 text-right">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-neutral-500">{txApp("Source")}</span>
                <span className={cn("mt-0.5 inline-block rounded-full px-2 py-1 text-[9px] font-bold", row.source === "Bank" ? "bg-sky-400/10 text-sky-300" : row.source === "Proyectada" ? "bg-amber-400/10 text-amber-300" : "text-neutral-500")}>{txData(row.source)}</span>
              </div>
            </div>
            <div className="mt-2">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-neutral-500">Description</span>
              <span className="block font-semibold text-white">{row.description}</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-neutral-500">Entrada</span>
                <span className="block text-right font-bold text-emerald-400">{row.editor ?? (row.income ? `+${money(row.income)}` : "—")}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wide text-neutral-500">Salida</span>
                <span className="block text-right font-semibold text-rose-300">{row.expense ? `−$${row.expense.toFixed(2)}` : "—"}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wide text-neutral-500">Balance acumulado</span>
                <span className={cn("block text-right text-sm font-extrabold", row.low ? "text-rose-400" : "text-white")}>{money(row.balance)}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
      <p className="border-t border-[var(--n1-border)] px-4 py-2 text-[10px] text-neutral-500">Tap any entry to fix it. The running balance recalculates automatically.</p>
    </section>
  )
}
