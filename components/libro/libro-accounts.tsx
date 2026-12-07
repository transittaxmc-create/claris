"use client"

/** Libro · Cuentas — Receivables by platform + Payables by obligation.
 *  Day close → receivable → bank deposit matches → COBRADO → Register. */
import React, { useMemo, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import { defaultDepositAccountId, type Unit } from "@/lib/libro/ledger"
import { SEED_TODAY_ISO, SEED_TODAY_DAYS, SEED_IDLE_PLATFORMS, SEED_SCAN_DEMO } from "@/lib/libro/seed"
import { T, fmt, FinalButton, SecButton, useToast, dateLabel } from "./libro-ui"

// Dixie fix #9: the demo "today" (its date and platform totals) is SEED
// data and lives in ONE documented place — lib/libro/seed.ts. At
// integration, TODAY hands over the real day; this screen just renders it.
const TODAY_ISO = SEED_TODAY_ISO
const TODAY_DAYS = SEED_TODAY_DAYS
const TODAY_TOTAL = TODAY_DAYS.reduce((s, d) => s + d.grossCents, 0)
const TODAY_LABEL = dateLabel(TODAY_ISO)
const TODAY_PLATFORMS = TODAY_DAYS.map((d) => d.platform).join(" · ")

export function LibroAccounts() {
  const { state, closeDay, matchAr } = useLibro()
  const toast = useToast()
  const [confirming, setConfirming] = useState<string | null>(null)
  const closedToday = state.closedDays.includes(TODAY_ISO)
  const todayAr = state.receivables.filter((r) => r.dateISO === TODAY_ISO)
  const olderAr = state.receivables.filter((r) => r.dateISO !== TODAY_ISO)
  const weekTolls = useMemo(
    () => state.receivables.reduce((s, r) => s + r.tollsCents, 0),
    [state.receivables],
  )

  const doCloseDay = () => {
    closeDay(TODAY_ISO, TODAY_DAYS)
    toast(`Day closed: ${fmt(TODAY_TOTAL)} is now in Receivables by platform. The closed day can't be edited — and nothing posts to the Register until the bank pays and it matches.`)
  }

  const doMatch = (id: string, platform: string, unit: Unit) => {
    if (confirming !== id) { setConfirming(id); return }
    // Dixie fix #9: the deposit lands in the account for the receivable's
    // unit (platforms → PayPal · medical companies → Business Checking),
    // never a single account hardcoded for every match.
    const r = matchAr(id, defaultDepositAccountId(unit))
    if (r.ok) toast(`${platform} · ${TODAY_LABEL} is PAID and posted: gross in the Register, fee on its own line — never net.`)
    else toast(`✕ ${r.message}`)
    setConfirming(null)
  }

  // Tolls tracker, computed from the data (used to be typed literals):
  // today's tolls by platform, and the last E-ZPass expense in the Register.
  const todayTolls = TODAY_DAYS.filter((d) => d.tollsCents > 0)
  const todayTollsTotal = todayTolls.reduce((s, d) => s + d.tollsCents, 0)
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
          <b>✓ Day closed.</b> {fmt(TODAY_TOTAL)} moved in by platform — {TODAY_PLATFORMS} each reconcile on their own. The closed day can't be edited, and nothing has posted to the Register: that happens only when the bank pays and it matches.
        </div>
      )}

      {!closedToday ? (
        <div className="rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
          <p className="text-[16px] font-semibold" style={{ color: T.text }}>Today · {TODAY_LABEL} — {TODAY_PLATFORMS} · + {SEED_IDLE_PLATFORMS.length} more platforms</p>
          <p className="text-[13px]" style={{ color: T.sub }}>Still in Today · not closed yet</p>
          <FinalButton className="mt-3" onClick={doCloseDay}>Close day · move {fmt(TODAY_TOTAL)} to Receivables</FinalButton>
        </div>
      ) : (
        <div className="rounded-2xl border px-4 py-1.5" style={{ background: T.s1, borderColor: T.border }}>
          {todayAr.map((r) => (
            <div key={r.id} className="border-b py-3 last:border-0" style={{ borderColor: T.border }}>
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{r.platform} · Today · {TODAY_LABEL}</span>
                  <span className="block text-[13px]" style={{ color: T.sub }}>
                    Gross {fmt(r.grossCents)} · Fee −{fmt(r.feeCents)}{r.tollsCents > 0 ? <> · <span style={{ color: T.amber }}>Tolls in trips {fmt(r.tollsCents)}</span></> : ""}
                    {TODAY_DAYS.find((d) => d.platform === r.platform)?.detail ? ` · ${TODAY_DAYS.find((d) => d.platform === r.platform)?.detail}` : ""}
                  </span>
                </span>
                {r.status === "posted"
                  ? <span className="text-[13px] font-semibold" style={{ color: T.green }}>💵 Paid · posted to Register</span>
                  : <span className="text-[13px] font-semibold" style={{ color: T.amber }}>⏳ Pending · waiting for bank deposit</span>}
              </div>
              {r.status === "pending" && (
                <SecButton className="mt-2 w-full" onClick={() => doMatch(r.id, r.platform, r.unit)}>
                  {confirming === r.id
                    ? `Confirm match · posts gross ${fmt(r.grossCents)} + fee −${fmt(r.feeCents)} (its own line) to the Register`
                    : `💵 Bank deposit arrived · net ${fmt(r.grossCents - r.feeCents)} — review match`}
                </SecButton>
              )}
            </div>
          ))}
          <div className="py-3">
            <p className="text-[16px] font-semibold" style={{ color: T.text }}>{SEED_IDLE_PLATFORMS.join(" · ")} · Today · {TODAY_LABEL}</p>
            <p className="text-[13px]" style={{ color: T.sub }}>No work today · $0.00 each · nothing to reconcile</p>
          </div>
        </div>
      )}

      <div className="mt-3 rounded-2xl border px-4 py-1.5" style={{ background: T.s1, borderColor: T.border }}>
        {olderAr.map((r) => (
          <div key={r.id} className="flex items-start gap-2 border-b py-3 last:border-0" style={{ borderColor: T.border }}>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{r.platform} · {dateLabel(r.dateISO)}</span>
              <span className="block text-[13px]" style={{ color: T.sub }}>
                Gross {fmt(r.grossCents)} · Fee −{fmt(r.feeCents)}{r.tollsCents > 0 ? <> · <span style={{ color: T.amber }}>Tolls in trips {fmt(r.tollsCents)}</span></> : ""}{r.note ? ` · ${r.note}` : ""}
              </span>
            </span>
            {r.status === "posted"
              ? <span className="text-[13px] font-semibold" style={{ color: T.green }}>💵 Paid · posted to Register</span>
              : <span className="text-[13px] font-semibold" style={{ color: T.amber }}>⚠ Not reconciled · {r.note ?? "review"}</span>}
          </div>
        ))}
        <p className="py-2 text-[13px]" style={{ color: T.sub }}>Each platform reconciles <b>on its own</b>: Uber can be fully square while Lyft still waits. A day that doesn't reconcile stays here — it never slips into the Book half-checked.</p>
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

/* ---------------- Scanner sheet (second door; the main one lives in Today) ----------------
 * Dixie fix #9: every value this sheet "reads" comes from SEED_SCAN_DEMO
 * (lib/libro/seed.ts — the ONE documented place for simulated scanner
 * reads). The real scanner replaces that object at integration. */
export function ScanSheet({ onClose }: { onClose: () => void }) {
  const { state, addPayablePayment, log } = useLibro()
  const toast = useToast()
  const [kind, setKind] = useState<"receipt" | "trip" | "incplat" | "incmed" | null>(null)
  const [openAccount, setOpenAccount] = useState(true)
  const demo = SEED_SCAN_DEMO
  const cb = state.payables.find((p) => p.id === demo.receipt.payableId)
  const cbPaid = cb ? cb.payments.reduce((s, x) => s + x.amountCents, 0) : 0
  const alreadyScanned = cb ? cb.payments.some((x) => x.note.includes("just scanned")) : false

  const save = () => {
    if (!kind) { toast("Pick Receipt, Trip or Income first."); return }
    if (kind === "receipt") {
      if (openAccount && cb && !alreadyScanned) {
        // Dixie fix #1: the payment posts its journal entry through
        // Accounts Payable (recognition + payment) the moment it is
        // recorded — so this receipt does NOT also go to the Inbox as an
        // expense proposal: approving that would post the same money a
        // second time. The payment, its entry and the audit are the record.
        addPayablePayment(demo.receipt.payableId, demo.receipt.amountCents, demo.receipt.method, demo.receipt.note)
        toast(`Payment posted to the Book — the Car lease payable now shows ${fmt(cbPaid + demo.receipt.amountCents)} paid of ${fmt(cb.totalCents)}, with its entry in the Register.`)
      } else if (openAccount) {
        toast("The car account already has this scanned payment — payments just add to it, nothing duplicates.")
      } else {
        toast("Not recorded — you left the payable account closed. Nothing was posted.")
      }
    } else {
      log("Day total read", kind === "incmed" ? "Classic Ryde — trip invoice read (data kept, screenshot discarded)" : "Scan added to today (data kept, screenshot discarded)", "system")
      toast("Added to today. The data is kept; the screenshot is not.")
    }
    onClose()
  }

  const opt = (active: boolean) => active
    ? { background: T.s2, borderColor: T.cobalt, color: T.text }
    : { background: "transparent", borderColor: T.border, color: T.sub }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70" onClick={onClose}>
      <div className="max-h-[88vh] overflow-y-auto rounded-t-3xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: T.s1, borderColor: T.border }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h3 className="text-[19px] font-extrabold" style={{ color: T.text }}>📷 Scan</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full border" style={{ borderColor: T.border, color: T.text }}>✕</button>
        </div>
        <p className="text-[14px]" style={{ color: T.sub }}>One scanner, right where you work. What is it?</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setKind("receipt")} className="min-h-[56px] rounded-xl border text-[15px] font-bold" style={opt(kind === "receipt")}>🧾<br />Receipt</button>
          <button type="button" onClick={() => setKind("trip")} className="min-h-[56px] rounded-xl border text-[15px] font-bold" style={opt(kind === "trip")}>🚗<br />Trip</button>
          <button type="button" onClick={() => setKind(kind === "incplat" || kind === "incmed" ? kind : "incplat")} className="min-h-[56px] rounded-xl border text-[15px] font-bold" style={opt(kind === "incplat" || kind === "incmed")}>💰<br />Income</button>
        </div>
        {(kind === "incplat" || kind === "incmed") && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setKind("incplat")} className="min-h-[44px] rounded-xl border text-[14px] font-semibold" style={opt(kind === "incplat")}>Platform · Uber, Lyft…</button>
            <button type="button" onClick={() => setKind("incmed")} className="min-h-[44px] rounded-xl border text-[14px] font-semibold" style={opt(kind === "incmed")}>Medical · NEMT</button>
          </div>
        )}

        {kind === "receipt" && (
          <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s0, borderColor: T.border }}>
            <p className="text-[16px] font-semibold" style={{ color: T.text }}>🧾 CB Livery — car lease payment</p>
            <p className="text-[13px]" style={{ color: T.sub }}>{demo.receipt.readLabel} · {TODAY_LABEL} · <b style={{ color: T.text }}>{fmt(demo.receipt.amountCents)}</b></p>
            <p className="mt-2 text-[13px] font-semibold" style={{ color: T.sub }}>Category · you set it, or confirm the suggestion</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {["Vehicle ✓ suggested", "Fuel", "Tolls", "Personal", "Other"].map((c, i) => (
                <span key={c} className="rounded-full border px-3 py-2 text-[13px] font-semibold" style={i === 0 ? { borderColor: T.cobalt, color: T.text, background: T.s2 } : { borderColor: T.border, color: T.sub }}>{c}</span>
              ))}
            </div>
            <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Suggested from the learned rule: <b>CB Livery → Vehicle · Transport</b>. If nothing is sure, it stays <b>PENDING</b> — nothing enters the book uncategorized.</p>
            <div className="mt-3 rounded-xl border p-3" style={{ borderColor: T.amber }}>
              <p className="text-[14px] font-bold" style={{ color: T.text }}>This pays toward the car lease ({fmt(cb?.totalCents ?? 0)}). Open a payable account for it?</p>
              <label className="mt-2 flex min-h-[44px] items-center gap-2 text-[15px]" style={{ color: T.text }}>
                <input type="checkbox" checked={openAccount} onChange={(e) => setOpenAccount(e.target.checked)} className="size-5" />
                Open account: Car lease — CB Livery
              </label>
              <p className="text-[13px]" style={{ color: T.sub }}>You mark it — accounts never open on their own. If the account already exists, payments just add to it and you're not asked again.</p>
            </div>
            <FinalButton className="mt-3" onClick={save}>Record payment · post to the Book</FinalButton>
          </div>
        )}
        {kind === "trip" && (
          <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s0, borderColor: T.border }}>
            <p className="text-[16px] font-semibold" style={{ color: T.text }}>🚗 {demo.trip.label} · <b>{fmt(demo.trip.amountCents)}</b></p>
            <p className="text-[13px]" style={{ color: T.sub }}>Read from the screenshot · <span style={{ color: T.amber }}>Toll {fmt(demo.trip.tollCents)}</span> · Category: Income · Transport · Platform (automatic). Uber already has its receivable account — trips add to today's total.</p>
            <p className="mt-2 text-[13px]" style={{ color: T.sub }}>The trip's data is kept (pickup, dropoff, toll) — the screenshot itself is not. The day posts <b>once</b>, as a total: gross on one line, the fee on its own line, never net.</p>
            <FinalButton className="mt-3" onClick={save}>Add to today</FinalButton>
          </div>
        )}
        {kind === "incplat" && (
          <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s0, borderColor: T.border }}>
            <p className="text-[16px] font-semibold" style={{ color: T.text }}>💰 {demo.platformDay.platform} — day total · <b>{fmt(demo.platformDay.grossCents)}</b></p>
            <p className="text-[14px]" style={{ color: T.text }}>Gross {fmt(demo.platformDay.grossCents)} · Platform fee · its own line −{fmt(demo.platformDay.feeCents)}</p>
            <p className="text-[13px]" style={{ color: T.sub }}>Goes to: Today's total → day close → Uber receivable</p>
            <FinalButton className="mt-3" onClick={save}>Add to today</FinalButton>
          </div>
        )}
        {kind === "incmed" && (
          <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s0, borderColor: T.border }}>
            <p className="text-[16px] font-semibold" style={{ color: T.text }}>✚ {demo.medicalInvoice.label} · <b>{fmt(demo.medicalInvoice.amountCents)}</b></p>
            <p className="text-[13px]" style={{ color: T.sub }}>Kept: Invoice # · GPS pickup &amp; dropoff · full trip data. Not kept: the screenshot image — only the data. With this data, a dispute letter can be built if the company pays less than the trip was worth.</p>
            <FinalButton className="mt-3" onClick={save}>Add to today</FinalButton>
          </div>
        )}
      </div>
    </div>
  )
}
