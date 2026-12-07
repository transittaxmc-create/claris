"use client"

import { useState } from "react"
import { txApp } from "@/lib/app-lang"
import type { CashFlowEntry } from "./types"
import type { DueItem, RegisterAccount } from "./registers-store"
import type { ForecastBankTx } from "./dinero-forecast"

const REGISTER_IMAGE = "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IMG_2784-3f3YLYSfIX7JntnjaWQ0LKWuLugtn0.jpeg"
const TRENDS_IMAGE = "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IMG_2776-U11IHRNlDvnKSgFQujOw0TrY8poeYH.jpeg"

export function DineroProyeccionV2(props: {
  registers: RegisterAccount[]
  balances: Record<string, number | null>
  dues: DueItem[]
  entries: CashFlowEntry[]
  bankTxs: ForecastBankTx[]
  bankOk: boolean
  otherFunds: string[]
}) {
  const [screen, setScreen] = useState<"register" | "trends">("register")

  return (
    <section className="overflow-hidden rounded-[18px] bg-[var(--bg-app)]" aria-label="Cash flow projections">
      <div className="flex border-b border-[var(--n1-v-292d31)] bg-[var(--s1)] px-4 pt-2">
        <button
          type="button"
          role="tab"
          aria-selected={screen === "register"}
          onClick={() => setScreen("register")}
          className={`flex-1 border-b-2 py-3 font-barlow text-[13px] font-bold tracking-[.02em] transition-colors ${screen === "register" ? "border-[var(--yellow)] text-white" : "border-transparent text-[var(--n1-v-7e858b)]"}`}
        >
          Register & Forecast
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={screen === "trends"}
          onClick={() => setScreen("trends")}
          className={`flex-1 border-b-2 py-3 font-barlow text-[13px] font-bold tracking-[.02em] transition-colors ${screen === "trends" ? "border-[var(--yellow)] text-white" : "border-transparent text-[var(--n1-v-7e858b)]"}`}
        >
          Projection & Trends
        </button>
      </div>
      <img
        src={screen === "register" ? REGISTER_IMAGE : TRENDS_IMAGE}
        alt={screen === "register" ? txApp("Register and cash-flow forecast") : txApp("Projection and cash-flow trends")}
        className="block h-auto w-full"
      />
    </section>
  )
}
