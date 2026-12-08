"use client"

import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { grossOf, money, tripDateOf, type Trip } from "./types"
import { weekStartOf } from "./dinero-forecast"

type HistoryView = "DAY" | "WEEK" | "MONTH" | "YEAR"
type HistoryBucket = {
  key: string
  label: string
  startDate: string
  endDate: string
  selectDate: string
  amount: number
}

function dateFromKey(value: string): Date {
  const [year, month, day] = value.split("-").map(Number)
  return new Date(year, month - 1, day, 12)
}

function keyFromDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function addDays(value: string, amount: number): string {
  const date = dateFromKey(value)
  date.setDate(date.getDate() + amount)
  return keyFromDate(date)
}

function monthStart(value: string): string {
  const date = dateFromKey(value)
  return keyFromDate(new Date(date.getFullYear(), date.getMonth(), 1, 12))
}

function monthEnd(value: string): string {
  const date = dateFromKey(value)
  return keyFromDate(new Date(date.getFullYear(), date.getMonth() + 1, 0, 12))
}

function shiftDate(value: string, view: HistoryView, direction: number): string {
  const date = dateFromKey(value)
  if (view === "DAY") return addDays(value, direction)
  if (view === "WEEK") return addDays(value, direction * 7)
  if (view === "MONTH") return keyFromDate(new Date(date.getFullYear(), date.getMonth() + direction, 1, 12))
  const targetYear = date.getFullYear() + direction
  const lastDay = new Date(targetYear, date.getMonth() + 1, 0).getDate()
  return keyFromDate(new Date(targetYear, date.getMonth(), Math.min(date.getDate(), lastDay), 12))
}

function rangeTitle(value: string, view: HistoryView): string {
  const date = dateFromKey(value)
  if (view === "DAY") return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
  if (view === "MONTH") return date.toLocaleDateString("en-US", { month: "long", year: "numeric" }).toUpperCase()
  if (view === "YEAR") return String(date.getFullYear())
  const start = dateFromKey(weekStartOf(value))
  const end = dateFromKey(addDays(weekStartOf(value), 6))
  const left = start.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  const right = end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
  return `${left} – ${right}`.toUpperCase()
}

function buildBuckets(trips: Trip[], selectedDate: string, view: HistoryView): HistoryBucket[] {
  const byDate = new Map<string, number>()
  for (const trip of trips) {
    const date = tripDateOf(trip)
    byDate.set(date, (byDate.get(date) || 0) + grossOf(trip))
  }
  const sum = (start: string, end: string) => {
    let total = 0
    for (const [date, amount] of byDate) if (date >= start && date <= end) total += amount
    return Math.round(total * 100) / 100
  }

  if (view === "DAY") {
    return [{ key: selectedDate, label: "DAY", startDate: selectedDate, endDate: selectedDate, selectDate: selectedDate, amount: sum(selectedDate, selectedDate) }]
  }
  if (view === "WEEK") {
    const start = weekStartOf(selectedDate)
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(start, index)
      return {
        key: date,
        label: dateFromKey(date).toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
        startDate: date,
        endDate: date,
        selectDate: date,
        amount: sum(date, date),
      }
    })
  }
  if (view === "MONTH") {
    const start = monthStart(selectedDate)
    const end = monthEnd(selectedDate)
    const weeks = new Map<string, { startDate: string; endDate: string }>()
    for (let date = start; date <= end; date = addDays(date, 1)) {
      const week = weekStartOf(date)
      const current = weeks.get(week)
      weeks.set(week, {
        startDate: current?.startDate || date,
        endDate: date,
      })
    }
    return Array.from(weeks.entries()).map(([week, range], index) => ({
      key: week,
      label: `W${index + 1}`,
      startDate: range.startDate,
      endDate: range.endDate,
      selectDate: range.startDate,
      amount: sum(range.startDate, range.endDate),
    }))
  }

  const date = dateFromKey(selectedDate)
  const year = date.getFullYear()
  return Array.from({ length: 12 }, (_, index) => {
    const start = keyFromDate(new Date(year, index, 1, 12))
    const end = keyFromDate(new Date(year, index + 1, 0, 12))
    return {
      key: start,
      label: dateFromKey(start).toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
      startDate: start,
      endDate: end,
      selectDate: start,
      amount: sum(start, end),
    }
  })
}

export function EarningsHistoryPanel({
  trips,
  selectedDate,
  onSelectDate,
}: {
  trips: Trip[]
  selectedDate: string
  onSelectDate: (date: string) => void
}) {
  const [view, setView] = useState<HistoryView>("WEEK")
  const buckets = useMemo(() => buildBuckets(trips, selectedDate, view), [trips, selectedDate, view])
  const total = buckets.reduce((sum, bucket) => sum + bucket.amount, 0)
  const maxAmount = Math.max(1, ...buckets.map((bucket) => bucket.amount))
  const today = keyFromDate(new Date())
  const views: HistoryView[] = ["DAY", "WEEK", "MONTH", "YEAR"]

  function drillInto(bucket: HistoryBucket) {
    if (view === "DAY") return
    onSelectDate(bucket.selectDate)
    setView(view === "WEEK" ? "DAY" : view === "MONTH" ? "WEEK" : "MONTH")
  }

  return (
    <section className="rounded-2xl border border-[var(--n1-surf-hi-2)] bg-[var(--s1)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] font-extrabold tracking-[0.14em] text-neutral-500">{view === "DAY" ? "DAILY GROSS" : view === "WEEK" ? "WEEKLY GROSS" : view === "MONTH" ? "MONTHLY GROSS" : "YEARLY GROSS"}</p>
          <p className="font-barlow-condensed text-2xl font-extrabold leading-tight text-[var(--ink)] tabular-nums">{money(total)}</p>
          <p className="truncate text-[10px] font-semibold tracking-wide text-neutral-400">{rangeTitle(selectedDate, view)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => onSelectDate(shiftDate(selectedDate, view, -1))} aria-label="Previous period" className="flex size-9 items-center justify-center rounded-xl border border-[var(--n1-border)] text-neutral-300"><ChevronLeft className="size-4" /></button>
          <button type="button" onClick={() => onSelectDate(shiftDate(selectedDate, view, 1))} aria-label="Next period" disabled={view === "DAY" && selectedDate >= today} className="flex size-9 items-center justify-center rounded-xl border border-[var(--n1-border)] text-neutral-300 disabled:opacity-30"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      <div className="mt-3 flex rounded-xl bg-black/20 p-1" role="group" aria-label="Earnings history period">
        {views.map((item) => (
          <button key={item} type="button" onClick={() => setView(item)} aria-pressed={view === item} className={`min-h-9 flex-1 rounded-lg px-1 text-[10px] font-extrabold tracking-wide transition-colors ${view === item ? "bg-[var(--yellow)] text-black" : "text-neutral-400 hover:text-white"}`}>
            {item}
          </button>
        ))}
      </div>

      <div className="mt-3 grid items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
        {buckets.map((bucket) => {
          const active = selectedDate >= bucket.startDate && selectedDate <= bucket.endDate
          const height = bucket.amount > 0 ? Math.max(5, Math.round((bucket.amount / maxAmount) * 38)) : 4
          return (
            <button key={bucket.key} type="button" onClick={() => drillInto(bucket)} disabled={view === "DAY"} aria-label={`${bucket.label}: ${money(bucket.amount)}`} className="flex min-w-0 flex-col items-center gap-1 disabled:cursor-default">
              <span className="w-full truncate text-center font-barlow-condensed text-[9px] font-bold tabular-nums text-neutral-300">{bucket.amount > 0 ? money(bucket.amount).replace(".00", "") : "—"}</span>
              <span className={`flex h-10 w-full items-end justify-center rounded-md ${active ? "bg-[var(--yellow)]/10" : "bg-black/15"}`}>
                <span className={`w-[65%] rounded-t-sm ${active ? "bg-[var(--yellow)]" : bucket.amount > 0 ? "bg-[var(--ink)]/75" : "bg-neutral-700"}`} style={{ height }} />
              </span>
              <span className={`w-full truncate text-center text-[8px] font-bold ${active ? "text-[var(--ink)]" : "text-neutral-500"}`}>{bucket.label}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-center text-[9px] text-neutral-600">{view === "YEAR" ? "Tap a month to browse its weeks" : view === "MONTH" ? "Tap a week to see its days" : view === "WEEK" ? "Tap a day to open its platform groups and trips" : "Selected day · platform totals and trip details appear below"}</p>
    </section>
  )
}
