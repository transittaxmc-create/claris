"use client"

/** Libro · Conciliación — the system proposes, Miguel approves. NOTHING auto-reconciles. */
import React from "react"
import { useLibro } from "@/lib/libro/store"
import { accountBalance, ACC } from "@/lib/libro/ledger"
import { T, fmt, SecButton, useToast, dateLabel } from "./libro-ui"


export function LibroRecon({ go }: { go?: (s: string) => void }) {
  const { state, confirmPair, rejectPair, documentException } = useLibro()
  const toast = useToast()
  const bookBal = accountBalance(state, ACC.citibank)
  // §223 C3: no bank feed yet = NO bank balance is shown. The screen
  // says "not connected" instead of inventing a matching figure.
  const bankBalDemo: number | null = null
  const proposed = state.reconPairs.filter((p) => p.status === "proposed")
  const confirmed = state.reconPairs.filter((p) => p.status === "confirmed")
  const openExceptions = state.reconExceptions.filter((e) => e.status === "open")

  return (
    <div>
      <div className="rounded-xl border p-3 text-[14px]" style={{ borderColor: T.border, background: T.s0, color: T.sub }}>
        <b style={{ color: T.text }}>Bank feed not connected yet.</b> The Book balance below is real (from your entries); the bank side shows “—” until the feed connects — nothing here invents a match. Pairs and exceptions, when they exist, are confirmed by you, never automatically.
      </div>

      <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Account</p>
      <div className="mt-1 rounded-xl border px-3 py-3 text-[16px] font-semibold" style={{ background: T.s2, borderColor: T.border, color: T.text }}>
        Citibank ·2144 · Transport
      </div>

      <div className="mt-3 flex gap-2 rounded-2xl border p-4 text-center" style={{ background: T.s1, borderColor: T.border }}>
        {[
          { k: "Book balance", v: fmt(bookBal) },
          { k: "Bank balance", v: bankBalDemo === null ? "— not connected" : fmt(bankBalDemo) },
          { k: "Difference", v: bankBalDemo === null ? "—" : fmt(bookBal - bankBalDemo) },
        ].map((c) => (
          <div key={c.k} className="flex-1">
            <p className="font-barlow-condensed text-[12px] font-bold uppercase" style={{ color: T.sub }}>{c.k}</p>
            <p className="text-[19px] font-bold" style={{ color: T.text }}>{c.v}</p>
          </div>
        ))}
      </div>

      <div className="mt-2 flex gap-1.5 text-[14px] font-semibold">
        <span className="rounded-full border px-3 py-2" style={{ borderColor: T.border, color: T.text, background: T.s2 }}>Matched · {confirmed.length}</span>
        <span className="rounded-full border px-3 py-2" style={{ borderColor: T.border, color: T.sub }}>To confirm · {proposed.length}</span>
        <span className="rounded-full border px-3 py-2" style={{ borderColor: T.border, color: T.sub }}>Exceptions · {openExceptions.length}</span>
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>To confirm</p>
        {proposed.map((p) => (
          <div key={p.id} className="border-b py-2.5 last:border-0" style={{ borderColor: T.border }}>
            <div className="flex items-start gap-2">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold" style={{ color: T.text }}>Bank: “{p.bankLabel}” {fmt(p.bankAmountCents)} · {dateLabel(p.bankDateISO)}</span>
                <span className="block text-[13px]" style={{ color: T.sub }}>Book candidate: {p.candidateLabel}</span>
              </span>
              <span className="text-[13px] font-semibold" style={{ color: p.confidence === "high" ? T.green : p.confidence === "medium" ? T.amber : T.red }}>
                {p.confidence === "high" ? "✓ High" : p.confidence === "medium" ? "⚠ Medium" : "✕ Low · possible"}
              </span>
            </div>
            <div className="mt-2 flex gap-2">
              <SecButton className="flex-1" onClick={() => { confirmPair(p.id); toast(`Pair confirmed · ${p.bankLabel}. ${proposed.length - 1} to go.`) }}>Confirm match</SecButton>
              <SecButton onClick={() => { rejectPair(p.id); toast("Discards this pair and looks for another candidate") }}>Not this one</SecButton>
            </div>
          </div>
        ))}
        {proposed.length === 0 && <p className="py-2 text-[14px]" style={{ color: T.sub }}>{confirmed.length ? "✓ All proposed pairs confirmed." : "No pairs yet — they appear when bank movements are imported. Nothing is matched until then."}</p>}
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>Penny differences (≤ $0.05) are adjusted with a line to “Reconciliation differences”, always with your confirmation. Every match keeps who confirmed it, when, and at what confidence level.</p>
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Exceptions</p>
        {state.reconExceptions.map((e) => (
          <div key={e.id} className="py-1">
            <p className="text-[16px] font-semibold" style={{ color: T.text }}>{e.label}</p>
            <p className="text-[13px]" style={{ color: T.sub }}>{dateLabel(e.dateISO)} · no reasonable candidate</p>
            {e.status === "documented" ? (
              <p className="mt-2 text-[14px]"><span className="font-semibold" style={{ color: T.green }}>✓ Resolved with a written note</span> <span style={{ color: T.sub }}>· documented in the audit log; it never disappears from the tie-out.</span></p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                <SecButton onClick={() => { if (go) go("entry"); else toast("Create the entry from More → Entry for this movement") }}>Create entry</SecButton>
                <SecButton onClick={() => { documentException(e.id, "marked bank-pending — the bank is expected to reverse or clarify the charge"); toast("Marked bank-pending and documented. It stays visible in the tie-out and in the audit log.") }}>Mark bank-pending</SecButton>
                <SecButton onClick={() => { documentException(e.id, "ignored this month with a written note"); toast("Exception documented with a note. It stays visible in the tie-out and in the audit log.") }}>Ignore this month</SecButton>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
