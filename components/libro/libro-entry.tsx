"use client"

/** Libro · Asiento (Entry, simple mode) — the system builds Debe/Haber. */
import React, { useMemo, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import {
  buildSimpleEntry, classifyDeposit, isOwnName, manualExternalId, localDateISO,
  ACC, type JournalLine, type Unit,
} from "@/lib/libro/ledger"
import { T, fmt, FinalButton, SecButton, useToast } from "./libro-ui"

const CATEGORIES = ["Fuel", "Tolls", "GPS", "Equipment", "Repair", "Maintenance", "Oil change", "Vehicle", "Software & office", "Other"]
const MONEY_ACCOUNTS = [
  { id: ACC.citibank, label: "Citibank ·2144" },
  { id: ACC.paypal, label: "PayPal" },
  { id: ACC.cash, label: "Cash" },
  { id: ACC.bizChecking, label: "Business Checking ·7780" },
  { id: ACC.brakhaChecking, label: "Brakha Checking ·3310" },
  { id: ACC.visa, label: "Visa Business (card)" },
  { id: ACC.amex, label: "Amex ·3005 (card)" },
]

type Kind = "expense" | "income" | "transfer"

export function LibroEntry({ go }: { go: (s: string) => void }) {
  const { state, postManual } = useLibro()
  const toast = useToast()
  const [kind, setKind] = useState<Kind>("expense")
  const [unit, setUnit] = useState<Unit>("transport")
  const [toUnit, setToUnit] = useState<Unit>("transport")
  const [amount, setAmount] = useState("40.00")
  const [fee, setFee] = useState("")
  const [accountId, setAccountId] = useState<string>(ACC.citibank)
  const [category, setCategory] = useState("Fuel")
  const [payer, setPayer] = useState("")
  const [advOpen, setAdvOpen] = useState(false)
  const [advD, setAdvD] = useState("")
  const [advH, setAdvH] = useState("")

  const amtCents = Math.round(parseFloat(amount || "0") * 100) || 0
  const feeCents = Math.round(parseFloat(fee || "0") * 100) || 0
  const ownName = payer.trim().length > 1 && isOwnName(payer)
  const effectiveKind: Kind = ownName && kind === "income" ? "transfer" : kind

  const lines: JournalLine[] = useMemo(() => buildSimpleEntry({
    kind: effectiveKind, unit, toUnit, amountCents: amtCents, accountId,
    category, feeCents: effectiveKind === "income" ? feeCents : undefined,
  }), [effectiveKind, unit, toUnit, amtCents, accountId, category, feeCents])

  const builtTotal = lines.reduce((s, l) => s + l.debit, 0)
  const shownD = advOpen ? Math.round(parseFloat(advD || "0") * 100) || 0 : builtTotal
  const shownH = advOpen ? Math.round(parseFloat(advH || "0") * 100) || 0 : builtTotal
  const balanced = shownD === shownH && shownD > 0
  const accName = (id: string) => state.accounts.find((a) => a.id === id)?.name ?? id

  const post = () => {
    if (amtCents <= 0) { toast("Amount missing — the button always tells you what's missing."); return }
    if (!balanced) { toast("Blocked: the entry doesn't balance. Zero rows are written — no half-states in the book."); return }
    const party = state.parties.find((p) => p.name.toLowerCase() === payer.trim().toLowerCase())
    const draftBase = {
      voucherType: effectiveKind === "income" ? "sales_invoice" as const : "journal_entry" as const,
      postingDate: localDateISO(),
      narration: effectiveKind === "expense" ? `${category} — manual entry` : effectiveKind === "income" ? "Income — manual entry" : "Internal transfer — manual entry",
      lines: lines.map((l) => ({ ...l, partyId: l.partyId ?? party?.id })),
    }
    const r = postManual({
      ...draftBase,
      // Dixie fix #4: deterministic external_id from the entry's content —
      // retrying this same entry no-ops in the motor instead of duplicating.
      externalId: manualExternalId(draftBase),
      externalSource: "manual",
    })
    if (r.ok) {
      toast(`Posted · ${fmt(amtCents)} · ${unit === "transport" ? "Transport" : unit === "medical" ? "Medical · NEMT" : "Taxes"} — it is in the Register (top of the list).`)
      go("register")
    } else {
      toast(`✕ ${r.message}`)
    }
  }

  const chip = (active: boolean) => active
    ? { background: T.s2, borderColor: T.cobalt, color: T.text, boxShadow: `0 0 0 1px ${T.cobalt}` }
    : { background: "transparent", borderColor: T.border, color: T.sub }

  return (
    <div>
      <div className="rounded-xl border p-3 text-[14px]" style={{ borderColor: T.border, background: T.s0, color: T.sub }}>
        🧩 <b style={{ color: T.text }}>Working local flow.</b> Fill it in and post: the entry lands in this Book's Register with its Debits = Credits. The real ledger (Supabase / GL) connects at integration.
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Type</p>
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {([["expense", "Expense"], ["income", "Income"], ["transfer", "Transfer"]] as [Kind, string][]).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setKind(k)} className="min-h-[44px] rounded-xl border text-[15px] font-bold" style={chip(kind === k)}>{l}</button>
          ))}
        </div>

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Unit · required</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {([["transport", "🚐 Transport"], ["medical", "✚ Medical · NEMT"], ["tax", "🧮 Taxes"]] as [Unit, string][]).map(([u, l]) => (
            <button key={u} type="button" onClick={() => setUnit(u)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(unit === u)}>{l}</button>
          ))}
        </div>

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Amount</p>
        <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" inputMode="decimal" step="0.01" min="0"
          className="mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[17px] font-bold" style={{ background: T.s2, borderColor: T.border, color: T.text }} />

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>{effectiveKind === "income" ? "Deposited into" : effectiveKind === "transfer" ? "From" : "Paid with"}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {MONEY_ACCOUNTS.map((a) => (
            <button key={a.id} type="button" onClick={() => setAccountId(a.id)} className="min-h-[44px] rounded-full border px-3 text-[13px] font-semibold" style={chip(accountId === a.id)}>{a.label}</button>
          ))}
        </div>

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Counterparty / payer</p>
        <input value={payer} onChange={(e) => setPayer(e.target.value)} type="text" placeholder="Who pays or receives — e.g. Shell, Uber, a client…"
          className="mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[16px]" style={{ background: T.s2, borderColor: T.border, color: T.text }} />
        {ownName && (
          <div className="mt-2 rounded-xl border p-3" style={{ borderColor: T.amber, background: T.s0 }}>
            <p className="text-[14px] font-bold" style={{ color: T.amber }}>⚠ This name is yours</p>
            <p className="text-[13px]" style={{ color: T.text }}>Money from you or one of your companies is an <b>internal transfer, never income</b> (name rule). The type was switched to Transfer — the origin is traced, so nothing is counted twice.</p>
          </div>
        )}
        {payer.trim() && !ownName && kind === "income" && (
          <p className="mt-1 text-[13px]" style={{ color: T.sub }}>Name rule: someone else pays → it's income ({classifyDeposit(payer)}).</p>
        )}

        {effectiveKind === "income" && (
          <>
            <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Platform fee (optional) · its own line, never netted</p>
            <input value={fee} onChange={(e) => setFee(e.target.value)} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
              className="mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[16px]" style={{ background: T.s2, borderColor: T.border, color: T.text }} />
            <p className="mt-1 text-[13px]" style={{ color: T.sub }}>Try it: amount 100.00 with a 3.20 fee — the preview builds the Square case exactly: bank $96.80 + fee $3.20 = gross income $100.00.</p>
          </>
        )}

        {effectiveKind === "transfer" && (
          <>
            <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>To unit (transfers between units use the bridge account)</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {([["transport", "🚐 Transport"], ["medical", "✚ Medical · NEMT"], ["tax", "🧮 Taxes"]] as [Unit, string][]).map(([u, l]) => (
                <button key={u} type="button" onClick={() => setToUnit(u)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(toUnit === u)}>{l}</button>
              ))}
            </div>
          </>
        )}

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Category</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" onClick={() => setCategory(c)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(category === c)}>{c}</button>
          ))}
        </div>
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Entry preview</p>
        <table className="w-full text-[15px]" style={{ color: T.text }}>
          <thead>
            <tr style={{ color: T.sub }}>
              <th className="py-1 text-left font-semibold">Account</th>
              <th className="py-1 text-right font-semibold">Debit</th>
              <th className="py-1 text-right font-semibold">Credit</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="border-t" style={{ borderColor: T.border }}>
                <td className="py-1.5">{accName(l.accountId)}{l.category ? <span style={{ color: T.sub }}> · {l.unit}</span> : null}</td>
                <td className="py-1.5 text-right">{l.debit ? fmt(l.debit) : "—"}</td>
                <td className="py-1.5 text-right">{l.credit ? fmt(l.credit) : "—"}</td>
              </tr>
            ))}
            <tr className="border-t font-bold" style={{ borderColor: T.border }}>
              <td className="py-1.5">Total</td>
              <td className="py-1.5 text-right">{fmt(shownD)}</td>
              <td className="py-1.5 text-right">{fmt(shownH)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-[14px] font-semibold" style={{ color: amtCents <= 0 ? T.amber : balanced ? T.green : T.red }}>
          {amtCents <= 0 ? "⚠ Amount missing" : balanced ? "✓ Balanced · ready to post" : `✕ Still doesn't balance: Debits ${fmt(shownD)} vs Credits ${fmt(shownH)} — nothing is written`}
        </p>

        <SecButton className="mt-3 w-full" onClick={() => {
          if (!advOpen) { setAdvD((builtTotal / 100).toFixed(2)); setAdvH((builtTotal / 100).toFixed(2)) }
          setAdvOpen(!advOpen)
        }}>{advOpen ? "Hide lines ▴" : "See / edit lines ▾ (advanced)"}</SecButton>
        {advOpen && (
          <div className="mt-2">
            <div className="flex gap-2">
              <span className="flex-1">
                <label className="text-[13px]" style={{ color: T.sub }}>Total Debits</label>
                <input value={advD} onChange={(e) => setAdvD(e.target.value)} type="number" inputMode="decimal" step="0.01" min="0" className="mt-1 min-h-[44px] w-full rounded-xl border px-3 text-[16px]" style={{ background: T.s2, borderColor: T.border, color: T.text }} />
              </span>
              <span className="flex-1">
                <label className="text-[13px]" style={{ color: T.sub }}>Total Credits</label>
                <input value={advH} onChange={(e) => setAdvH(e.target.value)} type="number" inputMode="decimal" step="0.01" min="0" className="mt-1 min-h-[44px] w-full rounded-xl border px-3 text-[16px]" style={{ background: T.s2, borderColor: T.border, color: T.text }} />
              </span>
            </div>
            <p className="mt-1 text-[13px]" style={{ color: T.sub }}>Advanced mode is the exception: if the totals don't match, posting is blocked and <b>zero rows are written</b> — the book never holds a half-state.</p>
          </div>
        )}

        <FinalButton className="mt-3" disabled={!balanced} onClick={post}>
          {amtCents <= 0 ? "Amount missing" : balanced ? "Post entry" : "Doesn't balance — fix the lines"}
        </FinalButton>
        <p className="mt-2 text-[13px]" style={{ color: T.sub }}>If something is missing, this button says it in words: what's missing and where. A draft never touches the book; a posted entry is never edited, only reversed.</p>
      </div>
    </div>
  )
}
