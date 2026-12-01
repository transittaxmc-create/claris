"use client"

/** Libro · Bandeja (Inbox) — nothing reaches the book without Miguel's
 *  approval; every approval carries the audited 5-second undo (§6/§12). */
import React, { useEffect, useRef, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import { ACC, type InboxItem, type Unit } from "@/lib/libro/ledger"
import { T, fmt, fmtSigned, FinalButton, SecButton, useToast } from "./libro-ui"

export function LibroInbox({ openScan }: { openScan: () => void }) {
  const { state } = useLibro()
  const [tab, setTab] = useState<"review" | "nemt">("review")
  const pending = state.inbox.filter((i) => i.status === "pending" || i.status === "duplicate" || i.status === "currency_review")
  const high = pending.filter((i) => i.status === "pending" && i.confidence === "high" && i.proposal)
  const highTotal = high.reduce((s, i) => s + Math.abs(i.amountCents), 0)
  const batchRef = useRef<((id: string) => void) | null>(null)

  return (
    <div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setTab("review")} className="min-h-[44px] rounded-full border px-3.5 text-[14px] font-semibold"
          style={tab === "review" ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>
          To review · {pending.length}
        </button>
        <button type="button" onClick={() => setTab("nemt")} className="min-h-[44px] rounded-full border px-3.5 text-[14px] font-semibold"
          style={tab === "nemt" ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>
          NEMT evidence · 2
        </button>
      </div>

      {tab === "nemt" ? (
        <div className="mt-3">
          <div className="rounded-xl border p-3 text-[14px]" style={{ borderColor: T.border, background: T.s0, color: T.sub }}>
            🩺 <b style={{ color: T.text }}>Separate queue:</b> NEMT evidence proves your work and builds claims. <b style={{ color: T.text }}>It creates no entries</b> and never duplicates money.
          </div>
          <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
            <div className="flex items-center justify-between border-b py-2" style={{ borderColor: T.border }}>
              <span><span className="block text-[16px] font-semibold" style={{ color: T.text }}>EcoRide — trip Nov 28</span>
                <span className="block text-[13px]" style={{ color: T.sub }}>Screenshot ✓ · GPS ✓ · Invoice #E-4471 ✓</span></span>
              <span className="text-[13px] font-semibold" style={{ color: T.green }}>✓ Complete evidence</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span><span className="block text-[16px] font-semibold" style={{ color: T.text }}>Classic Ryde — trip Nov 27</span>
                <span className="block text-[13px]" style={{ color: T.sub }}>Screenshot ✓ · GPS ✓ · Invoice #CR-2210 ✓</span></span>
              <span className="text-[13px] font-semibold" style={{ color: T.red }}>✕ Payment differs −$18.50</span>
            </div>
            <SecButton className="mt-2 w-full">Build claim · −$18.50</SecButton>
            <p className="mt-2 text-[13px]" style={{ color: T.sub }}>The claim goes out with the unit's branding; the sending message is signed only “Miguel”.</p>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          {high.length > 0 && (
            <>
              <FinalButton onClick={() => high.forEach((i) => batchRef.current?.(i.id))}>
                Approve the {high.length} high-confidence · {fmt(highTotal)}
              </FinalButton>
              <p className="mb-3 mt-2 text-[13px]" style={{ color: T.sub }}>
                Batch approval only takes <b>high confidence</b> — it shows the list and totals first. Medium and low confidence are always one by one, and every approval carries its 5-second undo (logged in the Audit).
              </p>
            </>
          )}
          <SecButton className="w-full" onClick={openScan}>📷 Scan / upload screenshots &amp; receipts</SecButton>
          <p className="mb-3 mt-2 text-[13px]" style={{ color: T.sub }}>The same scanner lives in <b>Today</b>, right where you enter each trip — this button is the second door.</p>

          <div className="space-y-3">
            {pending.map((item) => (
              <InboxCard key={item.id} item={item} registerBatch={(fn) => { batchRef.current = fn }} />
            ))}
            {pending.length === 0 && (
              <div className="rounded-2xl border p-4 text-[15px]" style={{ background: T.s1, borderColor: T.border, color: T.text }}>
                ✓ Inbox empty — nothing waiting for your approval.
              </div>
            )}
          </div>
          <p className="mt-3 text-[13px]" style={{ color: T.sub }}>When you approve, you get 5 seconds to undo; the approval and the undo stay in the audit log even if the entry isn't written yet.</p>
        </div>
      )}
    </div>
  )
}

function InboxCard({ item, registerBatch }: { item: InboxItem; registerBatch: (fn: (id: string) => void) => void }) {
  const { approveInbox, discardInbox, resolveDuplicate, log } = useLibro()
  const toast = useToast()
  const [undoLeft, setUndoLeft] = useState<number | null>(null)
  const [category, setCategory] = useState<string | null>(null)
  const [unitPick, setUnitPick] = useState<Unit | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const interval = useRef<ReturnType<typeof setInterval> | null>(null)

  const clearTimers = () => {
    if (timer.current) clearTimeout(timer.current)
    if (interval.current) clearInterval(interval.current)
    timer.current = null; interval.current = null
  }
  useEffect(() => clearTimers, [])

  const startApprove = (id: string) => {
    if (id !== item.id || undoLeft !== null) return
    log("Approve (attempt)", `Inbox · ${item.title} ${fmtSigned(item.amountCents)} · 5-second undo window started`, "approval")
    setUndoLeft(5)
    interval.current = setInterval(() => setUndoLeft((v) => (v !== null && v > 1 ? v - 1 : v)), 1000)
    timer.current = setTimeout(() => {
      clearTimers()
      setUndoLeft(null)
      const overrides = {
        ...(category ? { category } : {}),
        ...(unitPick ? { unit: unitPick } : {}),
        ...(item.proposal ? {} : { kind: "expense" as const, unit: (unitPick ?? "transport") as Unit, category: category ?? "Other", accountId: ACC.visa, partyName: item.title }),
      }
      const r = approveInbox(item.id, overrides)
      if (r.ok) toast(`Posted to the Register · ${item.title} ${fmtSigned(item.amountCents)}`)
      else toast(`✕ ${r.message}`)
    }, 5000)
  }
  useEffect(() => { registerBatch(startApprove) })

  const undo = () => {
    clearTimers()
    setUndoLeft(null)
    log("Approval undone", `Inbox · ${item.title} · undone inside the 5 seconds — nothing was written to the book`, "approval")
    toast("Undone. The item stays in the Inbox; the attempt and the undo are in the audit log.")
  }

  const conf = item.confidence === "high"
    ? <span style={{ color: T.green }}>✓ High</span>
    : item.confidence === "medium"
      ? <span style={{ color: T.amber }}>⚠ Medium · check the account</span>
      : item.confidence === "low"
        ? <span style={{ color: T.red }}>✕ Low · unit missing</span>
        : <span style={{ color: T.red }}>✕ None · no rule matches — category PENDING your confirmation</span>

  const blocked = item.status === "duplicate"
    || item.status === "currency_review"
    || (!item.proposal && !category)
    || (item.needsUnit && !unitPick)
    || undoLeft !== null

  return (
    <div className="rounded-2xl border p-4" style={{ background: T.s1, borderColor: item.status === "duplicate" ? T.red : T.border }}>
      {item.status === "duplicate" && (
        <div className="mb-3 rounded-xl border p-3 text-[14px]" style={{ borderColor: T.red, background: T.s0, color: T.text }}>
          ✕ <b>Possible duplicate.</b> This looks exactly like a movement already in the book. It <b>cannot be approved</b> until you decide — and even if this screen failed, the book itself rejects a repeated external ID: no duplicates, ever.
        </div>
      )}
      {item.status === "currency_review" && (
        <div className="mb-3 rounded-xl border p-3 text-[14px]" style={{ borderColor: T.amber, background: T.s0, color: T.text }}>
          ⚠ <b>Currency review.</b> This item is not in USD. The Book is USD only — mark it converted or discard it; it cannot be approved as it stands.
        </div>
      )}
      <div className="flex items-start gap-2">
        <span className="text-[22px]">{item.amountCents >= 0 ? "💸" : "🧾"}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{item.title}</span>
          <span className="block text-[13px]" style={{ color: T.sub }}>{item.dateISO} · {item.sourceLabel}</span>
        </span>
        <span className="text-[16px] font-bold" style={{ color: T.text }}>{fmtSigned(item.amountCents)}</span>
      </div>
      <div className="mt-2 space-y-1 text-[14px]">
        <p><span style={{ color: T.sub }}>Proposal&nbsp;&nbsp;</span>
          <span style={{ color: T.text }}>{item.proposal ? `${item.proposal.kind === "income" ? "Income" : item.proposal.kind === "transfer" ? "Internal transfer" : "Expense"} · ${item.proposal.unit === "transport" ? "Transport" : item.proposal.unit === "medical" ? "Medical · NEMT" : "Taxes"} · ${category ?? item.proposal.category}` : `Expense · category?`}</span></p>
        <p><span style={{ color: T.sub }}>Confidence&nbsp;&nbsp;</span><span className="font-semibold">{conf}</span></p>
        {item.learnedRuleNote && <p><span style={{ color: T.sub }}>Learned rule&nbsp;&nbsp;</span><span style={{ color: T.text }}>{item.learnedRuleNote}</span></p>}
        {item.status === "duplicate" && <p><span style={{ color: T.sub }}>Already in the book&nbsp;&nbsp;</span><span style={{ color: T.text }}>{item.duplicateOfExternalId} · Register</span></p>}
        {item.proposal?.kind === "income" && <p><span style={{ color: T.sub }}>Name rule&nbsp;&nbsp;</span><span style={{ color: T.text }}>Someone else pays → it's income</span></p>}
      </div>

      {!item.proposal && item.status === "pending" && (
        <div className="mt-3">
          <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Pick the category</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {["Equipment", "Vehicle", "Personal", "Other"].map((c) => (
              <button key={c} type="button" onClick={() => setCategory(c)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold"
                style={category === c ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>{c}</button>
            ))}
          </div>
        </div>
      )}
      {item.needsUnit && (
        <div className="mt-3">
          <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Pick the unit — a movement with no unit never posts</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {([["transport", "Transport"], ["medical", "Medical · NEMT"], ["tax", "Taxes"]] as [Unit, string][]).map(([u, l]) => (
              <button key={u} type="button" onClick={() => setUnitPick(u)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold"
                style={unitPick === u ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {undoLeft !== null ? (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[14px] font-semibold" style={{ color: T.green }}>✓ Approved · posting in {undoLeft}s…</span>
            <SecButton onClick={undo}>Undo</SecButton>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: T.s0 }}>
            <div className="h-full" style={{ width: `${(undoLeft / 5) * 100}%`, background: T.green, transition: "width 1s linear" }} />
          </div>
        </div>
      ) : item.status === "duplicate" ? (
        <div className="mt-3 flex gap-2">
          <SecButton className="flex-1" onClick={() => { resolveDuplicate(item.id, "other"); toast("Marked as another movement, with your reason in the audit log. It can now be reviewed like any other item.") }}>It's another movement</SecButton>
          <SecButton className="flex-1" onClick={() => { resolveDuplicate(item.id, "discard"); toast("Duplicate discarded. The original stays in the book; nothing was written twice.") }}>Discard duplicate</SecButton>
        </div>
      ) : (
        <>
          <FinalButton className="mt-3" disabled={blocked} onClick={() => startApprove(item.id)}>
            {!item.proposal && !category ? "Category pending — pick one above"
              : item.needsUnit && !unitPick ? "Unit missing — pick a unit above"
              : `Approve${category ? ` · ${category}` : ""}`}
          </FinalButton>
          <div className="mt-2 flex gap-2">
            <SecButton className="flex-1" onClick={() => toast("Fix opens the fields and asks if it should become a rule for next time")}>Fix</SecButton>
            <SecButton className="flex-1" onClick={() => { discardInbox(item.id); toast("Discarded — removed from the inbox without touching the book") }}>Discard</SecButton>
          </div>
        </>
      )}
    </div>
  )
}
