"use client"

import { useMemo } from "react"
import { Banknote, Car, CircleAlert, PiggyBank, ReceiptText, Wallet } from "lucide-react"
import { localDateKey } from "@/lib/dates"
import { grossOf, money, netOf, normalizePlatformName, tripDateOf, type Expense, type Trip } from "./types"
import { computeDaySummary } from "@/lib/day-summary"
import { PlatformAvatar } from "./platform-avatar"
import { RecordingIndicator } from "./recording-indicator"

function StatCard({
  label,
  value,
  valueClass,
  icon,
}: {
  label: string
  value: string
  valueClass: string
  icon: React.ReactNode
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-[var(--n1-border)] bg-[var(--s1)] p-3">
      <div className="flex items-center gap-2">
        {icon}
        <span className="font-barlow text-[10px] font-bold tracking-wide text-neutral-500">{label}</span>
      </div>
      <p className={`mt-1 truncate font-barlow-condensed text-lg font-extrabold ${valueClass}`}>{value}</p>
    </div>
  )
}

export function DashScreen({ trips, expenses }: { trips: Trip[]; expenses: Expense[] }) {
  const today = localDateKey(new Date())

  const data = useMemo(
    () => computeDaySummary(trips, expenses, today, { dateOf: tripDateOf, grossOf, netOf }),
    [trips, expenses, today],
  )

  const fecha = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
  })

  return (
    <div className="flex flex-col gap-3 px-4 pb-6 pt-2">
      <RecordingIndicator />
      <div>
        <h1 className="font-barlow-condensed text-lg font-extrabold text-white">Day summary</h1>
        <p className="text-xs capitalize text-neutral-500">{fecha}</p>
      </div>

      {data.count === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--n1-border)] bg-[var(--s1)] px-6 py-10 text-center">
          <Car className="size-8 text-neutral-600" />
          <p className="text-sm font-bold text-neutral-300">No trips recorded today</p>
          <p className="text-xs text-neutral-500">
            Add your first trip in EARNINGS and you'll see your day summary here.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <StatCard
              label="GROSS TODAY"
              value={money(data.gross)}
              valueClass="text-[var(--yellow)]"
              icon={<Wallet className="size-3.5 text-[var(--ink)]" />}
            />
            <StatCard
              label="NET TODAY"
              value={money(data.net)}
              valueClass="text-[var(--ink)]"
              icon={<PiggyBank className="size-3.5 text-[var(--ink)]" />}
            />
            <StatCard
              label="TRIPS"
              value={String(data.count)}
              valueClass="text-white"
              icon={<Car className="size-3.5 text-neutral-400" />}
            />
            <StatCard
              label="PENDING COLLECTION"
              value={data.pending.length === 0 ? "All settled" : `${data.pending.length} · ${money(data.pendingAmount)}`}
              valueClass="text-[var(--ink)]"
              icon={<CircleAlert className="size-3.5 text-[var(--ink)]" />}
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[var(--n1-border)] bg-[var(--s1)] p-3">
              <p className="font-barlow text-[10px] font-bold tracking-wide text-neutral-500">TIPS</p>
              <p className="mt-1 font-barlow-condensed text-base font-extrabold text-[var(--ink)]">{money(data.tips)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--n1-border)] bg-[var(--s1)] p-3">
              <p className="font-barlow text-[10px] font-bold tracking-wide text-neutral-500">TOLLS</p>
              <p className="mt-1 font-barlow-condensed text-base font-extrabold text-[var(--ink)]">{money(data.tolls)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--n1-border)] bg-[var(--s1)] p-3">
              <p className="font-barlow text-[10px] font-bold tracking-wide text-neutral-500">EXPENSES TODAY</p>
              <p className="mt-1 font-barlow-condensed text-base font-extrabold text-[var(--ink)]">{money(data.expensesTotal)}</p>
            </div>
          </div>

          {data.platforms.length > 0 && (
            <div className="rounded-2xl border border-[var(--n1-border)] bg-[var(--s1)] p-3">
              <div className="mb-2 flex items-center gap-1.5">
                <Banknote className="size-3.5 text-neutral-400" />
                <p className="font-barlow text-[10px] font-bold tracking-wide text-neutral-500">BY PLATFORM</p>
              </div>
              <div className="flex flex-col gap-2">
                {data.platforms.map((p) => (
                  <div key={p.platform} className="flex items-center gap-2.5">
                    <PlatformAvatar platform={normalizePlatformName(p.platform)} />
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-neutral-200">
                      {p.platform}
                      <span className="ml-1.5 font-normal text-neutral-500">
                        {p.count} {p.count === 1 ? "trip" : "trips"}
                      </span>
                    </span>
                    <span className="font-barlow-condensed text-xs font-extrabold text-[var(--ink)]">{money(p.gross)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.pending.length > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-orange-500/30 bg-orange-500/10 p-3">
              <ReceiptText className="mt-0.5 size-4 shrink-0 text-orange-300" />
              <p className="text-xs text-orange-200">
                You have {data.pending.length} {data.pending.length === 1 ? "pending trip" : "pending trips"} to
                collect for {money(data.pendingAmount)}. Review them in EARNINGS.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
