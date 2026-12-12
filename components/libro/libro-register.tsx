"use client"

/** Libro · Registro — QuickBooks-style register; tap a row → the full asiento. */
import React, { useMemo, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import { accountBalance, reversedAmountOf, scaleEntryLines, type JournalEntry, type Unit } from "@/lib/libro/ledger"
import {
  T, fmt, fmtSigned, ScopeChips, UnitChip, SecButton, useToast,
  entryDisplayAmount, feeOfEntry, unitOfEntry, dateLabel, dateFull, type Scope,
} from "./libro-ui"

export function LibroRegister({ scope, setScope, openEntryId, setOpenEntryId }: {
  scope: Scope
  setScope: (s: Scope) => void
  openEntryId: string | null
  setOpenEntryId: (id: string | null) => void
}) {
  const { state } = useLibro()
  const [view, setView] = useState<"register" | "ledger">("register")
  const entries = useMemo(
    () => state.entries.filter((e) => e.status === "submitted" && (scope === "all" || unitOfEntry(e) === scope)),
    [state.entries, scope],
  )
  const [query, setQuery] = useState("")

  // Display rows: a platform/income entry with a fee expands into gross row + fee row (same entry).
  const rows = useMemo(() => {
    const out: { key: string; entry: JournalEntry; title: string; cents: number; feeRow?: boolean }[] = []
    for (const e of entries) {
      const d = entryDisplayAmount(e)
      out.push({ key: e.id, entry: e, title: e.narration, cents: d.cents })
      const fee = feeOfEntry(e)
      if (fee > 0 && d.kind === "income") {
        out.push({ key: e.id + "-fee", entry: e, title: e.narration.replace(/\(gross\)|—.*$/, "").trim() + " — fee", cents: -fee, feeRow: true })
      }
    }
    return out
  }, [entries])

  // §223 A1/M9: totals from the DISPLAY rows (fee row included,
  // reversals netted), search filters rows, running net per row.
  const visibleRows = rows.filter((r) => !query.trim()
    || r.entry.narration.toLowerCase().includes(query.trim().toLowerCase())
    || r.entry.voucherNo.toLowerCase().includes(query.trim().toLowerCase()))
  const totals = visibleRows.reduce((t, r) => {
    if (r.cents > 0) t.inn += r.cents; else t.out += -r.cents
    return t
  }, { inn: 0, out: 0 })
  let running = 0
  const runningByKey = new Map<string, number>()
  for (const r of [...visibleRows].reverse()) { running += r.cents; runningByKey.set(r.key, running) }
  const openEntry = state.entries.find((e) => e.id === openEntryId) ?? null

  return (
    <div>
      <ScopeChips scope={scope} onChange={setScope} />
      <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" placeholder="Search narration or voucher…"
        className="mt-2 min-h-[44px] w-full rounded-xl border px-3 text-[16px]" style={{ background: T.s2, borderColor: T.border, color: T.text }} />
      <div className="mt-2 flex gap-1.5">
        <button type="button" onClick={() => setView(view === "register" ? "ledger" : "register")}
          className="min-h-[44px] rounded-full border px-3.5 text-[14px] font-semibold"
          style={{ borderColor: T.border, color: T.text, background: T.s2 }}>
          View: {view === "register" ? "Register" : "Ledger"} ▾
        </button>
      </div>

      {view === "register" ? (
        <div className="mt-3 rounded-2xl border px-4 py-1.5" style={{ background: T.s1, borderColor: T.border }}>
          {visibleRows.map((r) => (
            <button key={r.key} type="button" onClick={() => setOpenEntryId(r.entry.id)}
              className="flex w-full items-center gap-2 border-b py-3 text-left last:border-0" style={{ borderColor: T.border }}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold" style={{ color: T.text }}>
                  {r.feeRow ? r.entry.narration.split("—")[0].trim() + " — platform fee" : r.entry.narration}
                </span>
                <span className="block text-[13px]" style={{ color: T.sub }}>
                  {dateLabel(r.entry.postingDate)} · <UnitChip unit={unitOfEntry(r.entry)} /> · {r.entry.reversedById ? "⚠ Reverted" : r.entry.isReversal ? "Reversal" : reversedAmountOf(state, r.entry.id) > 0 ? `⚠ Partially reversed (${fmt(reversedAmountOf(state, r.entry.id))})` : "✓ Posted"}
                  {r.feeRow ? " · fee on its own line" : ""} · running {fmtSigned(runningByKey.get(r.key) ?? 0)}
                </span>
              </span>
              <span className="text-[16px] font-bold" style={{ color: T.text }}>{fmtSigned(r.cents)}</span>
              <span style={{ color: T.sub }}>›</span>
            </button>
          ))}
          {visibleRows.length === 0 && <p className="py-4 text-[14px]" style={{ color: T.sub }}>No entries in this scope yet.</p>}
        </div>
      ) : (
        <div className="mt-3 rounded-2xl border px-4 py-1.5" style={{ background: T.s1, borderColor: T.border }}>
          <p className="font-barlow-condensed py-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Ledger · balances by account</p>
          {state.accounts.filter((a) => !a.isGroup).map((a) => {
            const bal = accountBalance(state, a.id)
            if (bal === 0 && a.rootType !== "asset") return null
            return (
              <div key={a.id} className="flex items-center justify-between border-b py-2.5 last:border-0" style={{ borderColor: T.border }}>
                <span>
                  <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{a.name}</span>
                  <span className="block text-[13px]" style={{ color: T.sub }}>{a.code} · {a.rootType}{a.accountType === "credit_card" ? " · “Liability”" : ""}{a.accountType === "temporary" ? " · must return to $0.00 at every reconciliation" : ""}</span>
                </span>
                <span className="text-[16px] font-bold" style={{ color: T.text }}>{fmt(bal)}</span>
              </div>
            )
          })}
          <p className="py-2 text-[13px]" style={{ color: T.sub }}>Card balances are liabilities with a “−” sign — never red: red is only for errors.</p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]" style={{ color: T.text }}>
        <span>In <b>{fmt(totals.inn)}</b></span>
        <span>Out <b>{fmt(totals.out)}</b></span>
        <span>Net <b>{fmt(totals.inn - totals.out)}</b></span>
        <span style={{ color: T.green }}>✓ Debits = Credits</span>
      </div>
      <p className="mt-2 text-[13px]" style={{ color: T.sub }}>
        Internal transfers appear once and never count as income or expense. Platform days arrive here only after the bank pays and the day matches — one entry per platform per day, gross on one line and the fee on its own line.
      </p>

      {openEntry && <EntryDetail entry={openEntry} onClose={() => setOpenEntryId(null)} />}
    </div>
  )
}

export function EntryDetail({ entry, onClose }: { entry: JournalEntry; onClose: () => void }) {
  const { state, reverse, reversePartial, reissue } = useLibro()
  const toast = useToast()
  const [mode, setMode] = useState<"view" | "reissue">("view")
  const [partialText, setPartialText] = useState("")
  const disp = entryDisplayAmount(entry)
  const reversedSoFar = reversedAmountOf(state, entry.id)
  const remainingCents = entry.totalDebit - reversedSoFar
  const [newAmount, setNewAmount] = useState(String(Math.abs(disp.cents) / 100))
  const [newUnit, setNewUnit] = useState<Unit>(unitOfEntry(entry))
  const [reason, setReason] = useState<"enmendada" | "unidad_corregida" | "otro">("enmendada")
  const accName = (id: string) => state.accounts.find((a) => a.id === id)?.name ?? id
  const inboxItem = state.inbox.find((i) => i.externalId === entry.externalId)
  const recon = state.reconPairs.find((p) => p.candidateEntryId === entry.id)

  const doReverse = () => {
    const r = reverse(entry.id)
    if (r.ok) { toast("Reversed: the inverse entry was created and linked. The original stays visible, marked ⚠ Reverted — nothing is ever deleted."); onClose() }
    else toast(`✕ ${r.message}`)
  }

  const doReversePartial = () => {
    const cents = Math.round(parseFloat(partialText.replace(/[^0-9.]/g, "")) * 100)
    if (!cents || cents <= 0 || cents >= remainingCents) {
      toast(`Type an amount smaller than the remaining ${fmt(remainingCents)} for a partial reversal.`)
      return
    }
    const r = reversePartial(entry.id, cents)
    if (r.ok) { toast(`Partially reversed: ${fmt(cents)} came back through a linked reversal entry. The original stays visible with its remaining ${fmt(remainingCents - cents)}.`); onClose() }
    else toast(`✕ ${r.message}`)
  }

  const doReissue = () => {
    const cents = Math.round(parseFloat(newAmount || "0") * 100)
    if (cents <= 0) { toast("Amount missing — the reissue needs its amount."); return }
    // §223 C4: original lines scaled — a draw stays a draw.
    const lines = scaleEntryLines(entry, cents, newUnit)
    const r = reissue(entry.id, {
      voucherType: entry.voucherType, postingDate: entry.postingDate, externalId: entry.externalId,
      externalSource: entry.externalSource, narration: entry.narration, lines,
    }, reason)
    if (r.ok) { toast("Reissued: reversal + new entry linked with reissue_of. The active net is the new entry's."); onClose() }
    else toast(`✕ ${r.message}`)
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70" onClick={onClose}>
      <div className="max-h-[86vh] overflow-y-auto rounded-t-3xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: T.s1, borderColor: T.border }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[19px] font-extrabold" style={{ color: T.text }}>{entry.narration}</h3>
            <p className="text-[13px]" style={{ color: T.sub }}>{dateFull(entry.postingDate)} · {entry.voucherNo} · {entry.reversedById ? "⚠ Reverted" : "Posted ✓"}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-full border text-[15px]" style={{ borderColor: T.border, color: T.text }}>✕</button>
        </div>

        <table className="mt-3 w-full text-[15px]" style={{ color: T.text }}>
          <thead>
            <tr style={{ color: T.sub }}>
              <th className="py-1 text-left font-semibold">Account</th>
              <th className="py-1 text-right font-semibold">Debit</th>
              <th className="py-1 text-right font-semibold">Credit</th>
            </tr>
          </thead>
          <tbody>
            {entry.lines.map((l, i) => (
              <tr key={i} className="border-t" style={{ borderColor: T.border }}>
                <td className="py-1.5">{accName(l.accountId)}{l.unit !== "none" ? <span style={{ color: T.sub }}> · {l.unit}</span> : null}</td>
                <td className="py-1.5 text-right">{l.debit ? fmt(l.debit) : "—"}</td>
                <td className="py-1.5 text-right">{l.credit ? fmt(l.credit) : "—"}</td>
              </tr>
            ))}
            <tr className="border-t font-bold" style={{ borderColor: T.border }}>
              <td className="py-1.5">Total</td>
              <td className="py-1.5 text-right">{fmt(entry.totalDebit)}</td>
              <td className="py-1.5 text-right">{fmt(entry.totalCredit)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-1 text-[13px] font-semibold" style={{ color: T.green }}>✓ Balanced</p>

        <div className="mt-3 space-y-1.5 text-[14px]">
          <p><span style={{ color: T.sub }}>Origin&nbsp;&nbsp;</span><span style={{ color: T.text }}>{entry.externalSource}</span></p>
          <p><span style={{ color: T.sub }}>External reference&nbsp;&nbsp;</span><span style={{ color: T.text }}>{entry.externalId}</span></p>
          <p><span style={{ color: T.sub }}>Evidence&nbsp;&nbsp;</span><span style={{ color: T.text }}>{inboxItem?.evidenceNote ?? "—"}</span></p>
          <p><span style={{ color: T.sub }}>Reconciliation&nbsp;&nbsp;</span><span style={{ color: T.text }}>{recon ? (recon.status === "confirmed" ? "✓ Matched" : "To confirm · " + recon.confidence + " confidence") : "—"}</span></p>
          {entry.reversalOfId && <p><span style={{ color: T.sub }}>Reverses&nbsp;&nbsp;</span><span style={{ color: T.text }}>{state.entries.find((e) => e.id === entry.reversalOfId)?.voucherNo}</span></p>}
          {entry.reissueOfId && <p><span style={{ color: T.sub }}>Reissue of&nbsp;&nbsp;</span><span style={{ color: T.text }}>{state.entries.find((e) => e.id === entry.reissueOfId)?.voucherNo} · reason: {entry.reissueReason}</span></p>}
          {entry.supersededById && <p><span style={{ color: T.sub }}>Superseded by&nbsp;&nbsp;</span><span style={{ color: T.text }}>{state.entries.find((e) => e.id === entry.supersededById)?.voucherNo}</span></p>}
        </div>

        <div className="mt-3 rounded-xl border p-3" style={{ borderColor: T.border, background: T.s0 }}>
          <p className="font-barlow-condensed text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>History</p>
          {state.audit.filter((a) => a.detail.includes(entry.voucherNo) || a.detail.includes(entry.externalId)).slice(0, 4).map((a) => (
            <p key={a.id} className="mt-1 text-[13px]" style={{ color: T.text }}>{a.action} — <span style={{ color: T.sub }}>{a.detail}</span></p>
          ))}
          {state.audit.filter((a) => a.detail.includes(entry.voucherNo) || a.detail.includes(entry.externalId)).length === 0 && (
            <p className="mt-1 text-[13px]" style={{ color: T.sub }}>Posted {dateFull(entry.postingDate)} · by {entry.createdBy}</p>
          )}
        </div>

        {reversedSoFar > 0 && !entry.reversedById && (
          <p className="mt-3 text-[14px] font-semibold" style={{ color: T.amber }}>
            ⚠ Partially reversed — {fmt(reversedSoFar)} of {fmt(entry.totalDebit)} · remaining {fmt(remainingCents)}
          </p>
        )}
        {mode === "view" && !entry.reversedById && !entry.isReversal && entry.voucherType !== "opening_balance" && (
          <div className="mt-4">
            <div className="flex gap-2">
              <SecButton className="flex-1" onClick={doReverse}>Reverse entry</SecButton>
              <SecButton className="flex-1" onClick={() => setMode("reissue")}>Reissue (correct)</SecButton>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                value={partialText}
                onChange={(e) => setPartialText(e.target.value)}
                inputMode="decimal"
                placeholder="Partial amount, e.g. 20.00"
                className="min-h-[44px] flex-1 rounded-xl border px-3 text-[16px]"
                style={{ background: T.s0, borderColor: T.border, color: T.text }}
                aria-label="Partial reversal amount"
              />
              <SecButton onClick={doReversePartial}>Reverse part</SecButton>
            </div>
          </div>
        )}
        {mode === "reissue" && (
          <div className="mt-4 rounded-xl border p-3" style={{ borderColor: T.border, background: T.s0 }}>
            <p className="text-[14px] font-bold" style={{ color: T.text }}>Reissue — reversal + new entry (the original is never edited)</p>
            <label className="mt-2 block text-[13px]" style={{ color: T.sub }}>Corrected amount</label>
            <input value={newAmount} onChange={(e) => setNewAmount(e.target.value)} inputMode="decimal" type="number" step="0.01" min="0"
              className="mt-1 min-h-[44px] w-full rounded-xl border px-3 text-[16px]" style={{ background: T.s2, borderColor: T.border, color: T.text }} />
            <label className="mt-2 block text-[13px]" style={{ color: T.sub }}>Unit</label>
            <div className="mt-1 flex gap-1.5">
              {(["transport", "medical", "tax"] as Unit[]).map((u) => (
                <button key={u} type="button" onClick={() => setNewUnit(u)} className="min-h-[44px] flex-1 rounded-full border px-2 text-[13px] font-semibold"
                  style={newUnit === u ? { borderColor: T.cobalt, color: T.text, background: T.s2 } : { borderColor: T.border, color: T.sub }}>
                  {u === "transport" ? "Transport" : u === "medical" ? "Medical" : "Taxes"}
                </button>
              ))}
            </div>
            <label className="mt-2 block text-[13px]" style={{ color: T.sub }}>Reason</label>
            <div className="mt-1 flex gap-1.5">
              {([["enmendada", "Amended"], ["unidad_corregida", "Unit corrected"], ["otro", "Other"]] as const).map(([v, l]) => (
                <button key={v} type="button" onClick={() => setReason(v)} className="min-h-[44px] flex-1 rounded-full border px-2 text-[13px] font-semibold"
                  style={reason === v ? { borderColor: T.cobalt, color: T.text, background: T.s2 } : { borderColor: T.border, color: T.sub }}>
                  {l}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <SecButton className="flex-1" onClick={() => setMode("view")}>Back</SecButton>
              <button type="button" onClick={doReissue} className="min-h-[44px] flex-1 rounded-xl text-[15px] font-extrabold" style={{ background: T.yellow, color: T.s0 }}>Reissue entry</button>
            </div>
          </div>
        )}
        <p className="mt-3 text-[13px]" style={{ color: T.sub }}>There is no “Edit”: a posted entry is only corrected with a reversal. If the month is closed, the reversal is born in the open month.</p>
      </div>
    </div>
  )
}
