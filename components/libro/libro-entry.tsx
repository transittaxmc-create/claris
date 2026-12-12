"use client"

/** Libro · Entry (simple mode) — §223 A8: clean form, no preloaded
 *  $40 Fuel, date + memo, transfer destination required, advanced
 *  lines are the lines that post. */
import React, { useMemo, useRef, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import {
  buildSimpleEntry, classifyDeposit, isOwnName, manualExternalId, localDateISO,
  ACC, uid, type JournalLine, type Unit,
} from "@/lib/libro/ledger"
import { T, fmt, FinalButton, SecButton, useToast } from "./libro-ui"

const CATEGORIES = ["Fuel", "Tolls", "GPS", "Equipment", "Repair", "Maintenance", "Oil change", "Vehicle", "Software & office", "Other"]
export const MONEY_ACCOUNTS = [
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
  const [amount, setAmount] = useState("")
  const [fee, setFee] = useState("")
  const [dateISO, setDateISO] = useState(localDateISO())
  const [memo, setMemo] = useState("")
  const [accountId, setAccountId] = useState<string>(ACC.citibank)
  const [destAccountId, setDestAccountId] = useState<string>("")
  const [category, setCategory] = useState("")
  const [payer, setPayer] = useState("")
  const [advOpen, setAdvOpen] = useState(false)
  const [advLines, setAdvLines] = useState<JournalLine[] | null>(null)
  const attemptRef = useRef(uid("att"))

  const amtCents = Math.round(parseFloat(amount || "0") * 100) || 0
  const feeCents = Math.round(parseFloat(fee || "0") * 100) || 0
  const ownName = payer.trim().length > 1 && isOwnName(payer)
  const effectiveKind: Kind = ownName && kind === "income" ? "transfer" : kind

  const builtLines: JournalLine[] = useMemo(() => {
    if (amtCents <= 0) return []
    if (effectiveKind === "transfer" && (!destAccountId || destAccountId === accountId)) return []
    try {
      return buildSimpleEntry({
        kind: effectiveKind, unit, toUnit, amountCents: amtCents, accountId,
        destAccountId: destAccountId || undefined,
        category: category || "Other", feeCents: effectiveKind === "income" ? feeCents : undefined,
      })
    } catch { return [] }
  }, [effectiveKind, unit, toUnit, amtCents, accountId, destAccountId, category, feeCents])

  const lines = advOpen && advLines ? advLines : builtLines
  const shownD = lines.reduce((s, l) => s + l.debit, 0)
  const shownH = lines.reduce((s, l) => s + l.credit, 0)
  const balanced = shownD === shownH && shownD > 0
  const missing = amtCents <= 0 ? "Amount missing"
    : effectiveKind === "expense" && !category ? "Category missing — pick one"
    : effectiveKind === "transfer" && !destAccountId ? "Destination account missing — pick where the money goes"
    : effectiveKind === "transfer" && destAccountId === accountId ? "Destination must be a different account"
    : !dateISO ? "Date missing"
    : !balanced ? "Doesn't balance — fix the lines" : null
  const accName = (id: string) => state.accounts.find((a) => a.id === id)?.name ?? id

  const post = () => {
    if (missing) { toast(`✕ ${missing}. Zero rows written.`); return }
    const party = state.parties.find((p) => p.name.toLowerCase() === payer.trim().toLowerCase())
    const narration = memo.trim()
      || (effectiveKind === "expense" ? `${category} — manual entry` : effectiveKind === "income" ? "Income — manual entry" : "Internal transfer — manual entry")
    const draftBase = {
      voucherType: effectiveKind === "income" ? "sales_invoice" as const : "journal_entry" as const,
      postingDate: dateISO,
      narration,
      lines: lines.map((l) => ({ ...l, partyId: l.partyId ?? party?.id })),
    }
    const r = postManual({
      ...draftBase,
      externalId: manualExternalId(draftBase, attemptRef.current),
      externalSource: "manual",
    })
    if (r.ok && r.noop) {
      toast("Already registered — this exact attempt was already in the Book. Nothing was duplicated.")
      attemptRef.current = uid("att")
    } else if (r.ok) {
      toast(`Posted · ${fmt(amtCents)} — it is in the Register (top of the list).`)
      attemptRef.current = uid("att")
      go("register")
    } else {
      toast(`✕ ${r.message}`)
    }
  }

  const chip = (active: boolean) => active
    ? { background: T.s2, borderColor: T.cobalt, color: T.text, boxShadow: `0 0 0 1px ${T.cobalt}` }
    : { background: "transparent", borderColor: T.border, color: T.sub }
  const inputCls = "mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[16px]"
  const inputStyle = { background: T.s2, borderColor: T.border, color: T.text }

  return (
    <div>
      <div className="rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Type</p>
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {([["expense", "Expense"], ["income", "Income"], ["transfer", "Transfer"]] as [Kind, string][]).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setKind(k)} className="min-h-[44px] rounded-xl border text-[15px] font-bold" style={chip(kind === k)}>{l}</button>
          ))}
        </div>

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Unit · required</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {([["transport", "Transport"], ["medical", "Medical · NEMT"], ["tax", "Taxes"]] as [Unit, string][]).map(([u, l]) => (
            <button key={u} type="button" onClick={() => setUnit(u)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(unit === u)}>{l}</button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <span>
            <label className="text-[13px] font-semibold" style={{ color: T.sub }}>Amount</label>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
              className={inputCls} style={inputStyle} />
          </span>
          <span>
            <label className="text-[13px] font-semibold" style={{ color: T.sub }}>Date</label>
            <input value={dateISO} onChange={(e) => setDateISO(e.target.value)} type="date"
              className={inputCls} style={inputStyle} />
          </span>
        </div>

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>{effectiveKind === "income" ? "Deposited into" : effectiveKind === "transfer" ? "From account" : "Paid with"}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {MONEY_ACCOUNTS.map((a) => (
            <button key={a.id} type="button" onClick={() => setAccountId(a.id)} className="min-h-[44px] rounded-full border px-3 text-[13px] font-semibold" style={chip(accountId === a.id)}>{a.label}</button>
          ))}
        </div>

        {effectiveKind === "transfer" && (
          <>
            <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>To account · required, different from origin</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {MONEY_ACCOUNTS.filter((a) => a.id !== accountId).map((a) => (
                <button key={a.id} type="button" onClick={() => setDestAccountId(a.id)} className="min-h-[44px] rounded-full border px-3 text-[13px] font-semibold" style={chip(destAccountId === a.id)}>{a.label}</button>
              ))}
            </div>
            <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>To unit (between units it passes through the bridge account)</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {([["transport", "Transport"], ["medical", "Medical · NEMT"], ["tax", "Taxes"]] as [Unit, string][]).map(([u, l]) => (
                <button key={u} type="button" onClick={() => setToUnit(u)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(toUnit === u)}>{l}</button>
              ))}
            </div>
          </>
        )}

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Counterparty / payer</p>
        <input value={payer} onChange={(e) => setPayer(e.target.value)} type="text" placeholder="Who pays or receives — e.g. Shell, Uber, a client…"
          className={inputCls} style={inputStyle} />
        {ownName && (
          <div className="mt-2 rounded-xl border p-3" style={{ borderColor: T.amber, background: T.s0 }}>
            <p className="text-[14px] font-bold" style={{ color: T.amber }}>⚠ This name is yours</p>
            <p className="text-[13px]" style={{ color: T.text }}>Money from you or one of your companies is an <b>internal transfer, never income</b> (name rule). Pick the destination account above.</p>
          </div>
        )}
        {payer.trim() && !ownName && kind === "income" && (
          <p className="mt-1 text-[13px]" style={{ color: T.sub }}>Name rule: someone else pays → it's income ({classifyDeposit(payer)}).</p>
        )}

        {effectiveKind === "income" && (
          <>
            <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Platform fee (optional) · its own line, never netted</p>
            <input value={fee} onChange={(e) => setFee(e.target.value)} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
              className={inputCls} style={inputStyle} />
          </>
        )}

        {effectiveKind === "expense" && (
          <>
            <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Category · required</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button key={c} type="button" onClick={() => setCategory(c)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(category === c)}>{c}</button>
              ))}
            </div>
          </>
        )}

        <p className="mt-4 text-[13px] font-semibold" style={{ color: T.sub }}>Memo (optional)</p>
        <input value={memo} onChange={(e) => setMemo(e.target.value)} type="text" placeholder="What was this for?"
          className={inputCls} style={inputStyle} />
      </div>

      <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
        <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>Entry preview — exactly what posts</p>
        {lines.length === 0
          ? <p className="text-[14px]" style={{ color: T.sub }}>{missing ?? "Fill the form and the Debits/Credits appear here."}</p>
          : (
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
                    <td className="py-1.5">{accName(l.accountId)}{l.unit !== "none" ? <span style={{ color: T.sub }}> · {l.unit}</span> : null}</td>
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
          )}
        <p className="mt-2 text-[14px] font-semibold" style={{ color: missing ? T.amber : T.green }}>
          {missing ? `⚠ ${missing}` : "✓ Balanced · ready to post"}
        </p>

        <SecButton className="mt-3 w-full" onClick={() => {
          if (!advOpen) setAdvLines(builtLines.map((l) => ({ ...l })))
          setAdvOpen(!advOpen)
        }}>{advOpen ? "Hide lines ▴" : "Edit lines ▾ (advanced)"}</SecButton>
        {advOpen && advLines && (
          <div className="mt-2 space-y-2">
            {advLines.map((l, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[14px]" style={{ color: T.text }}>{accName(l.accountId)}</span>
                <input aria-label={`Debit ${accName(l.accountId)}`} type="number" inputMode="decimal" step="0.01" min="0"
                  value={l.debit ? (l.debit / 100).toFixed(2) : ""} placeholder="Debit"
                  onChange={(e) => setAdvLines(advLines.map((x, j) => j === i ? { ...x, debit: Math.round(parseFloat(e.target.value || "0") * 100) || 0, credit: 0 } : x))}
                  className="min-h-[44px] w-28 rounded-xl border px-2 text-[15px]" style={inputStyle} />
                <input aria-label={`Credit ${accName(l.accountId)}`} type="number" inputMode="decimal" step="0.01" min="0"
                  value={l.credit ? (l.credit / 100).toFixed(2) : ""} placeholder="Credit"
                  onChange={(e) => setAdvLines(advLines.map((x, j) => j === i ? { ...x, credit: Math.round(parseFloat(e.target.value || "0") * 100) || 0, debit: 0 } : x))}
                  className="min-h-[44px] w-28 rounded-xl border px-2 text-[15px]" style={inputStyle} />
              </div>
            ))}
            <p className="text-[13px]" style={{ color: T.sub }}>These edited lines are what posts. If Debits ≠ Credits, posting is blocked and zero rows are written.</p>
          </div>
        )}

        <FinalButton className="mt-3" disabled={!!missing} onClick={post}>
          {missing ?? "Post entry"}
        </FinalButton>
      </div>
    </div>
  )
}
