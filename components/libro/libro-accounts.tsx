"use client"

/** Libro · Cuentas — Receivables by platform + Payables by obligation.
 *  §144 real flow: TODAY's real platform trips consolidate into the
 *  Tray proposal below → Miguel closes the day → Accounts Receivable
 *  per platform (exact gross/fee/tolls from Earnings) → the Ledger
 *  only when the bank deposit matches to the cent. No seed/demo
 *  amounts anywhere on this screen. */
import React, { useMemo, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import { defaultDepositAccountId, localDateISO, type Unit } from "@/lib/libro/ledger"
import { consolidateDayTrips, expectedDepositCents } from "@/lib/libro/day-close"
import { loadTrips } from "@/components/copiloto/storage"
import { grossOf, tripDateOf } from "@/components/copiloto/types"
import { T, fmt, FinalButton, SecButton, useToast, dateLabel } from "./libro-ui"

export function LibroAccounts() {
  const { state, closeDay, matchAr, adjustAr } = useLibro()
  const toast = useToast()
  const [confirming, setConfirming] = useState<string | null>(null)
  const [depositText, setDepositText] = useState<Record<string, string>>({})
  const [adjusting, setAdjusting] = useState<string | null>(null)
  const [adjGross, setAdjGross] = useState("")
  const [adjFee, setAdjFee] = useState("")
  const [adjReason, setAdjReason] = useState("")

  // §144: the Tray proposal is built from Miguel's REAL trips of today
  // (TODAY/Earnings), read fresh each time this screen opens.
  const TODAY_ISO = localDateISO()
  const TODAY_DAYS = useMemo(() => {
    const trips = loadTrips() ?? []
    return consolidateDayTrips(
      trips.map((t) => ({
        platform: t.platform, dateISO: tripDateOf(t),
        gross: grossOf(t), fee: t.platformFee, toll: t.toll, outcome: t.outcome,
      })),
      TODAY_ISO,
    )
  }, [TODAY_ISO])
  const TODAY_TOTAL = TODAY_DAYS.reduce((sum, d) => sum + d.grossCents, 0)
  const TODAY_LABEL = dateLabel(TODAY_ISO)
  const TODAY_PLATFORMS = TODAY_DAYS.map((d) => d.platform).join(" · ")

  const closedToday = state.closedDays.includes(TODAY_ISO)
  const todayAr = state.receivables.filter((r) => r.dateISO === TODAY_ISO)
  const olderAr = state.receivables.filter((r) => r.dateISO !== TODAY_ISO)
  const weekTolls = useMemo(
    () => state.receivables.reduce((sum, r) => sum + r.tollsCents, 0),
    [state.receivables],
  )

  const doCloseDay = () => {
    if (!TODAY_DAYS.length) { toast("No platform trips today yet — nothing to close."); return }
    closeDay(TODAY_ISO, TODAY_DAYS)
    toast(`Day closed: ${fmt(TODAY_TOTAL)} is now in Receivables by platform. The closed day can't be edited — and nothing posts to the Register until the bank pays and it matches.`)
  }

  const doMatch = (id: string, platform: string, unit: Unit, expectedCents: number) => {
    const typed = (depositText[id] ?? "").trim()
    const depositCents = typed ? Math.round(Number(typed.replace(/[^0-9.]/g, "")) * 100) : expectedCents
    if (!Number.isFinite(depositCents) || depositCents <= 0) { toast("✕ Type the exact deposit amount that landed in the bank."); return }
    if (confirming !== id) { setConfirming(id); return }
    const r = matchAr(id, defaultDepositAccountId(unit), depositCents)
    if (r.ok) toast(`${platform} · deposit matched to the cent — PAID and posted: gross in the Register, fee on its own line, never net.`)
    else toast(`✕ ${r.message}`)
    setConfirming(null)
  }

  const doAdjust = (id: string) => {
    const grossCents = adjGross.trim() ? Math.round(Number(adjGross.replace(/[^0-9.]/g, "")) * 100) : undefined
    const feeCents = adjFee.trim() ? Math.round(Number(adjFee.replace(/[^0-9.]/g, "")) * 100) : undefined
    const r = adjustAr(id, { grossCents, feeCents, reason: adjReason })
    if (r.ok) { toast("Receivable adjusted with its reason. Now match the deposit."); setAdjusting(null); setAdjGross(""); setAdjFee(""); setAdjReason("") }
    else toast(`✕ ${r.message}`)
  }

  const todayTolls = TODAY_DAYS.filter((d) => d.tollsCents > 0)
  const todayTollsTotal = todayTolls.reduce((sum, d) => sum + d.tollsCents, 0)
  const lastEzpass = useMemo(() => {
    const hits = state.entries
      .filter((e) => e.status === "submitted" && e.lines.some((l) => l.category === "Tolls" && l.debit > 0))
      .sort((a, b) => b.postingDate.localeCompare(a.postingDate))
    const e = hits[0]
    return e ? { amount: e.totalDebit, dateISO: e.postingDate } : null
  }, [state.entries])

  return (
    <div>
      <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Receivables · by platform</p>

      {closedToday && (
        <div className="mb-3 rounded-xl border p-3 text-[14px]" style={{ borderColor: T.green, background: T.s0, color: T.text }}>
          <b>✓ Day closed.</b> {fmt(todayAr.reduce((sum, r) => sum + r.grossCents, 0))} moved in by platform — each reconciles on its own. Nothing has posted to the Register: that happens only when the bank pays and the deposit matches to the cent.
        </div>
      )}

      {!closedToday && (
        <div className="rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
          <p className="text-[16px] font-semibold" style={{ color: T.text }}>Tray proposal · Today · {TODAY_LABEL}</p>
          {TODAY_DAYS.length ? (
            <>
              <div className="mt-2 space-y-1.5 text-[15px]">
                {TODAY_DAYS.map((d) => (
                  <p key={d.platform} className="flex justify-between gap-2">
                    <span style={{ color: T.sub }}>{d.platform} · {d.trips} trip{d.trips === 1 ? "" : "s"}</span>
                    <span style={{ color: T.text }}>Gross <b>{fmt(d.grossCents)}</b> · Fee −{fmt(d.feeCents)}{d.tollsCents > 0 ? <> · <span style={{ color: T.amber }}>Tolls {fmt(d.tollsCents)}</span></> : ""} · Net <b>{fmt(expectedDepositCents(d))}</b></span>
                  </p>
                ))}
              </div>
              <p className="mt-2 text-[13px]" style={{ color: T.sub }}>From your real TODAY/Earnings trips, exact to the cent. Cash trips never become a receivable — that money is already in your hand.</p>
              <FinalButton className="mt-3" onClick={doCloseDay}>Close day · move {fmt(TODAY_TOTAL)} to Receivables</FinalButton>
            </>
          ) : (
            <p className="mt-1 text-[14px]" style={{ color: T.sub }}>No platform trips recorded today yet. Work in TODAY/Earnings first — the day closes from those real trips, never from example numbers.</p>
          )}
        </div>
      )}

      <div className="mt-3 rounded-2xl border px-4 py-1.5" style={{ background: T.s1, borderColor: T.border }}>
        {[...todayAr, ...olderAr].map((r) => (
          <div key={r.id} className="border-b py-3 last:border-0" style={{ borderColor: T.border }}>
            <div className="flex items-start gap-2">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{r.platform} · {r.dateISO === TODAY_ISO ? `Today · ${TODAY_LABEL}` : dateLabel(r.dateISO)}</span>
                <span className="block text-[13px]" style={{ color: T.sub }}>
                  Gross {fmt(r.grossCents)} · Fee −{fmt(r.feeCents)} · Net {fmt(expectedDepositCents(r))}{r.tollsCents > 0 ? <> · <span style={{ color: T.amber }}>Tolls in trips {fmt(r.tollsCents)}</span></> : ""}{r.note ? ` · ${r.note}` : ""}
                </span>
              </span>
              {r.status === "posted"
                ? <span className="text-[13px] font-semibold" style={{ color: T.green }}>💵 Paid · posted to Register</span>
                : <span className="text-[13px] font-semibold" style={{ color: T.amber }}>⏳ Pending · waiting for bank deposit</span>}
            </div>
            {r.status === "pending" && (
              <>
                <label className="mt-2 block text-[13px] font-semibold" style={{ color: T.sub }}>
                  Exact deposit that landed in the bank ($)
                  <input
                    inputMode="decimal" placeholder={(expectedDepositCents(r) / 100).toFixed(2)}
                    value={depositText[r.id] ?? ""}
                    onChange={(e) => { setDepositText((m) => ({ ...m, [r.id]: e.target.value })); setConfirming(null) }}
                    className="mt-1 min-h-[48px] w-full rounded-xl border bg-transparent px-3 text-[16px]"
                    style={{ borderColor: T.border, color: T.text }}
                  />
                </label>
                <SecButton className="mt-2 w-full" onClick={() => doMatch(r.id, r.platform, r.unit, expectedDepositCents(r))}>
                  {confirming === r.id
                    ? `Confirm match · posts gross ${fmt(r.grossCents)} + fee −${fmt(r.feeCents)} (its own line) to the Register`
                    : `💵 Bank deposit arrived · expected net ${fmt(expectedDepositCents(r))} — review match`}
                </SecButton>
                {adjusting === r.id ? (
                  <div className="mt-2 rounded-xl border p-3" style={{ borderColor: T.amber }}>
                    <p className="text-[14px] font-bold" style={{ color: T.text }}>Adjust this receivable (before the Book, editable — with the reason)</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <label className="text-[13px] font-semibold" style={{ color: T.sub }}>New gross ($)
                        <input inputMode="decimal" placeholder={(r.grossCents / 100).toFixed(2)} value={adjGross} onChange={(e) => setAdjGross(e.target.value)} className="mt-1 min-h-[48px] w-full rounded-xl border bg-transparent px-3 text-[16px]" style={{ borderColor: T.border, color: T.text }} />
                      </label>
                      <label className="text-[13px] font-semibold" style={{ color: T.sub }}>New fee ($)
                        <input inputMode="decimal" placeholder={(r.feeCents / 100).toFixed(2)} value={adjFee} onChange={(e) => setAdjFee(e.target.value)} className="mt-1 min-h-[48px] w-full rounded-xl border bg-transparent px-3 text-[16px]" style={{ borderColor: T.border, color: T.text }} />
                      </label>
                    </div>
                    <label className="mt-2 block text-[13px] font-semibold" style={{ color: T.sub }}>Why (required)
                      <input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="e.g. Uber withheld $4.20 chargeback, settlement 12-09" className="mt-1 min-h-[48px] w-full rounded-xl border bg-transparent px-3 text-[16px]" style={{ borderColor: T.border, color: T.text }} />
                    </label>
                    <SecButton className="mt-2 w-full" onClick={() => doAdjust(r.id)}>Save adjustment in the receivable</SecButton>
                  </div>
                ) : (
                  <button type="button" className="mt-2 min-h-[44px] text-[14px] font-semibold underline" style={{ color: T.sub }} onClick={() => setAdjusting(r.id)}>
                    Deposit doesn't march? Adjust the receivable with the reason
                  </button>
                )}
              </>
            )}
          </div>
        ))}
        {!todayAr.length && !olderAr.length && (
          <p className="py-3 text-[14px]" style={{ color: T.sub }}>No receivables yet. Close a day above and each platform waits here for its bank deposit.</p>
        )}
        <p className="py-2 text-[13px]" style={{ color: T.sub }}>Each platform reconciles <b>on its own</b>: Uber can be fully square while Lyft still waits. A deposit that doesn't march posts nothing — adjust the receivable with the reason, then match. A day that doesn't reconcile stays here — it never slips into the Book half-checked.</p>
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Tolls tracker · ties to your weekly E-ZPass payment</p>
        <div className="space-y-1.5 text-[15px]">
          <p className="flex justify-between"><span style={{ color: T.sub }}>Today · {TODAY_LABEL}</span><span style={{ color: T.text }}>{todayTolls.map((d) => `${d.platform} ${fmt(d.tollsCents)}`).join(" + ")} = <b>{fmt(todayTollsTotal)}</b></span></p>
          <p className="flex justify-between"><span style={{ color: T.sub }}>This week (posted days)</span><span style={{ color: T.text }}><b>{fmt(weekTolls)}</b></span></p>
          <p className="flex justify-between"><span style={{ color: T.sub }}>Last E-ZPass payment</span><span style={{ color: T.text }}>{lastEzpass ? <>{fmt(lastEzpass.amount)} · {dateLabel(lastEzpass.dateISO)} · posted in the Register</> : "—"}</span></p>
        </div>
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Tolls ride inside the platform totals, and you still track them per trip, per day, per platform and in total — because the weekly E-ZPass payment is your expense and must tie out.</p>
      </div>

      <p className="font-barlow-condensed mb-2 mt-5 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Payables · what you owe</p>
      <div className="space-y-3">
        {state.payables.map((p) => {
          const paid = p.payments.reduce((s, x) => s + x.amountCents, 0)
          const remaining = p.totalCents - paid
          return (
            <div key={p.id} className="rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
              <div className="flex items-start justify-between gap-2">
                <span>
                  <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{p.title}</span>
                  <span className="block text-[13px]" style={{ color: T.sub }}>{p.note}</span>
                </span>
                <span className="text-[16px] font-bold" style={{ color: T.text }}>{fmt(p.totalCents)}</span>
              </div>
              <div className="mt-2 space-y-1 text-[15px]">
                <p className="flex justify-between"><span style={{ color: T.sub }}>Total owed</span><b style={{ color: T.text }}>{fmt(p.totalCents)}</b></p>
                <p className="flex justify-between"><span style={{ color: T.sub }}>Paid so far</span><b style={{ color: T.text }}>{fmt(paid)}</b></p>
                <p className="flex justify-between"><span style={{ color: T.sub }}>Remaining</span><b style={{ color: T.text }}>{fmt(remaining)}</b></p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: T.s0 }}>
                <div className="h-full" style={{ width: `${p.totalCents ? (paid / p.totalCents) * 100 : 0}%`, background: T.cyan }} />
              </div>
              {p.payments.map((pay) => (
                <div key={pay.id} className="flex items-center justify-between border-b py-2 last:border-0" style={{ borderColor: T.border }}>
                  <span><span className="block text-[15px] font-semibold" style={{ color: T.text }}>Payment · {pay.method}</span>
                    <span className="block text-[13px]" style={{ color: T.sub }}>{dateLabel(pay.dateISO)} · {pay.note}</span></span>
                  <span className="font-bold" style={{ color: T.text }}>{fmt(pay.amountCents)}</span>
                </div>
              ))}
              <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Every scanned payment lands here with its exact amount — $300 here, $200 there — and at reconciliation the parts must sum to the total. The expense is recognized once, in the Register.</p>
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-[13px]" style={{ color: T.sub }}>Accounts open only when you say so. When you scan something new, the assistant asks first — with a checkbox to mark — it never opens an account on its own, and it doesn't ask again for the same thing.</p>
    </div>
  )
}

/* ---------------- Scanner sheet ----------------
 * §144: the simulated scanner reads (SEED_SCAN_DEMO) are GONE from
 * this sheet — a demo amount must never post to Miguel's real Book.
 * The real scanner lives in TODAY/Earnings (it reads the voucher,
 * fills the trip, and the day close above carries it into the
 * Libro); receipts are recorded as payable payments / manual
 * entries with the amount Miguel types. */
export function ScanSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70" onClick={onClose}>
      <div className="max-h-[88vh] overflow-y-auto rounded-t-3xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: T.s1, borderColor: T.border }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h3 className="text-[19px] font-extrabold" style={{ color: T.text }}>📷 Scan</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full border" style={{ borderColor: T.border, color: T.text }}>✕</button>
        </div>
        <p className="mt-2 text-[15px]" style={{ color: T.text }}>The real scanner is in <b>TODAY / Earnings</b> — the small scanner icon. It reads the voucher, fills the trip with its platform, gross, fee and tolls, and saves it there.</p>
        <p className="mt-2 text-[14px]" style={{ color: T.sub }}>Then this screen closes the day from those real trips into Receivables by platform, and the Book posts only when the bank deposit matches. A receipt you paid is recorded in Payables / Entry with the exact amount you type — nothing here invents an amount.</p>
        <FinalButton className="mt-3" onClick={onClose}>Got it</FinalButton>
      </div>
    </div>
  )
}
