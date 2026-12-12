"use client"

/** Libro · Bandeja (Inbox) — nothing reaches the book without Miguel's
 *  approval; every approval carries the audited 5-second undo (§6/§12). */
import React, { useEffect, useRef, useState } from "react"
import { useLibro } from "@/lib/libro/store"
import { ACC, type InboxItem, type Unit } from "@/lib/libro/ledger"
import { MONEY_ACCOUNTS } from "./libro-entry"
import { T, fmt, fmtSigned, FinalButton, SecButton, useToast } from "./libro-ui"

export function LibroInbox({ openScan }: { openScan: () => void }) {
  const { state, approveInboxBatchNow } = useLibro()
  const toast = useToast()
  const [tab, setTab] = useState<"review" | "nemt">("review")
  const pending = state.inbox.filter((i) => i.status === "pending" || i.status === "duplicate" || i.status === "currency_review")
  const high = pending.filter((i) => i.status === "pending" && i.confidence === "high" && i.proposal)
  const highTotal = high.reduce((s, i) => s + Math.abs(i.amountCents), 0)
  const nemtPending = state.receivables.filter((r) => r.unit === "medical" && r.status === "pending")

  return (
    <div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setTab("review")} className="min-h-[44px] rounded-full border px-3.5 text-[14px] font-semibold"
          style={tab === "review" ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>
          To review · {pending.length}
        </button>
        <button type="button" onClick={() => setTab("nemt")} className="min-h-[44px] rounded-full border px-3.5 text-[14px] font-semibold"
          style={tab === "nemt" ? { background: T.s2, borderColor: T.cobalt, color: T.text } : { borderColor: T.border, color: T.sub }}>
          NEMT evidence · {nemtPending.length}
        </button>
      </div>

      {tab === "nemt" ? (
        <div className="mt-3">
          <div className="rounded-xl border p-3 text-[14px]" style={{ borderColor: T.border, background: T.s0, color: T.sub }}>
            🩺 <b style={{ color: T.text }}>Separate queue:</b> NEMT evidence proves your work and builds claims. <b style={{ color: T.text }}>It creates no entries</b> and never duplicates money.
          </div>
          <div className="mt-3 rounded-2xl border p-4" style={{ background: T.s1, borderColor: T.border }}>
            {nemtPending.length === 0
              ? <p className="py-2 text-[14px]" style={{ color: T.sub }}>No medical receivables waiting. Closed medical days (Classic Ryde, EcoRide, Aventus Ride) appear here as evidence until the company pays.</p>
              : nemtPending.map((r) => (
                <div key={r.id} className="flex items-center justify-between border-b py-2 last:border-0" style={{ borderColor: T.border }}>
                  <span><span className="block text-[16px] font-semibold" style={{ color: T.text }}>{r.platform} — {r.dateISO}</span>
                    <span className="block text-[13px]" style={{ color: T.sub }}>Gross {fmt(r.grossCents)} · Fee −{fmt(r.feeCents)} · waiting for company payment</span></span>
                  <span className="text-[13px] font-semibold" style={{ color: T.amber }}>Pending</span>
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="mt-3">
          {high.length > 0 && (
            <>
              <FinalButton onClick={() => {
                const r = approveInboxBatchNow(high.map((i) => i.id))
                toast(r.failed.length
                  ? `Posted ${r.posted} · ${r.failed.length} could not post: ${r.failed[0].message}`
                  : `Posted all ${r.posted} high-confidence items to the Register.`)
              }}>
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
              <InboxCard key={item.id} item={item} />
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

function InboxCard({ item }: { item: InboxItem }) {
  const { scheduleApproveInbox, undoScheduledApprove, pendingApprovals, discardInbox, resolveDuplicate } = useLibro()
  const toast = useToast()
  const [category, setCategory] = useState<string | null>(null)
  const [unitPick, setUnitPick] = useState<Unit | null>(null)
  const [accountPick, setAccountPick] = useState<string | null>(null)
  const [destPick, setDestPick] = useState<string | null>(null)
  const [fixOpen, setFixOpen] = useState(false)
  const [nowMs, setNowMs] = useState(Date.now())
  const deadline = pendingApprovals[item.id]
  const undoLeft = deadline ? Math.max(0, Math.ceil((deadline - nowMs) / 1000)) : null
  useEffect(() => {
    if (!deadline) return
    const iv = setInterval(() => setNowMs(Date.now()), 500)
    return () => clearInterval(iv)
  }, [deadline])

  const kind = item.proposal?.kind ?? (item.amountCents >= 0 ? "income" : "expense")
  const effCategory = category ?? item.proposal?.category ?? null
  const effUnit = unitPick ?? item.proposal?.unit ?? null
  const effAccount = accountPick ?? item.proposal?.accountId ?? null
  const effDest = destPick ?? item.proposal?.destAccountId ?? null
  const missing = !effUnit ? "Unit missing — pick a unit"
    : !effAccount ? "Account missing — pick the account"
    : kind === "expense" && effCategory !== "Personal" && !effCategory ? "Category pending — pick one"
    : kind === "transfer" && (!effDest || effDest === effAccount) ? "Destination missing — pick a different account"
    : null
  const blocked = item.status !== "pending" || !!missing || undoLeft !== null

  const startApprove = () => {
    if (blocked) return
    scheduleApproveInbox(item.id, {
      ...(category ? { category } : {}),
      ...(unitPick ? { unit: unitPick } : {}),
      ...(accountPick ? { accountId: accountPick } : {}),
      ...(destPick ? { destAccountId: destPick } : {}),
    })
  }
  const undo = () => {
    if (undoScheduledApprove(item.id)) toast("Undone. The item stays in the Inbox; the attempt and the undo are in the audit log.")
  }

  const conf = item.confidence === "high"
    ? <span style={{ color: T.green }}>✓ High</span>
    : item.confidence === "medium"
      ? <span style={{ color: T.amber }}>⚠ Medium · check the account</span>
      : item.confidence === "low"
        ? <span style={{ color: T.red }}>✕ Low · unit missing</span>
        : <span style={{ color: T.red }}>✕ None · no rule matches — confirm below</span>

  const chip = (active: boolean) => active
    ? { background: T.s2, borderColor: T.cobalt, color: T.text }
    : { borderColor: T.border, color: T.sub }

  return (
    <div className="rounded-2xl border p-4" style={{ background: T.s1, borderColor: item.status === "duplicate" ? T.red : T.border }}>
      {item.status === "duplicate" && (
        <div className="mb-3 rounded-xl border p-3 text-[14px]" style={{ borderColor: T.red, background: T.s0, color: T.text }}>
          ✕ <b>Possible duplicate.</b> This looks exactly like a movement already in the book. It <b>cannot be approved</b> until you decide.
        </div>
      )}
      {item.status === "currency_review" && (
        <div className="mb-3 rounded-xl border p-3 text-[14px]" style={{ borderColor: T.amber, background: T.s0, color: T.text }}>
          ⚠ <b>Currency review.</b> This item is not in USD. The Book is USD only — discard it or record the converted amount in Entry.
        </div>
      )}
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold" style={{ color: T.text }}>{item.title}</span>
          <span className="block text-[13px]" style={{ color: T.sub }}>{item.dateISO} · {item.sourceLabel}</span>
        </span>
        <span className="text-[16px] font-bold" style={{ color: T.text }}>{fmtSigned(item.amountCents)}</span>
      </div>
      <div className="mt-2 space-y-1 text-[14px]">
        <p><span style={{ color: T.sub }}>Proposal&nbsp;&nbsp;</span>
          <span style={{ color: T.text }}>{item.proposal ? `${kind === "income" ? "Income" : kind === "transfer" ? "Internal transfer" : effCategory === "Personal" ? "Personal → owner draw" : "Expense"} · ${effUnit ?? "unit?"} · ${effCategory ?? "category?"}` : "No proposal — confirm unit, account and category below"}</span></p>
        <p><span style={{ color: T.sub }}>Confidence&nbsp;&nbsp;</span><span className="font-semibold">{conf}</span></p>
        {item.learnedRuleNote && <p><span style={{ color: T.sub }}>Learned rule&nbsp;&nbsp;</span><span style={{ color: T.text }}>{item.learnedRuleNote}</span></p>}
        {item.evidenceNote && <p><span style={{ color: T.sub }}>Evidence&nbsp;&nbsp;</span><span style={{ color: T.text }}>{item.evidenceNote}</span></p>}
      </div>

      {(fixOpen || missing) && item.status === "pending" && (
        <div className="mt-3 space-y-3">
          <div>
            <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Unit</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {([["transport", "Transport"], ["medical", "Medical · NEMT"], ["tax", "Taxes"]] as [Unit, string][]).map(([u, l]) => (
                <button key={u} type="button" onClick={() => setUnitPick(u)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(effUnit === u)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Account</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {MONEY_ACCOUNTS.map((a) => (
                <button key={a.id} type="button" onClick={() => setAccountPick(a.id)} className="min-h-[44px] rounded-full border px-3 text-[13px] font-semibold" style={chip(effAccount === a.id)}>{a.label}</button>
              ))}
            </div>
          </div>
          {kind === "transfer" && (
            <div>
              <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Destination account</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {MONEY_ACCOUNTS.filter((a) => a.id !== effAccount).map((a) => (
                  <button key={a.id} type="button" onClick={() => setDestPick(a.id)} className="min-h-[44px] rounded-full border px-3 text-[13px] font-semibold" style={chip(effDest === a.id)}>{a.label}</button>
                ))}
              </div>
            </div>
          )}
          {kind === "expense" && (
            <div>
              <p className="text-[13px] font-semibold" style={{ color: T.sub }}>Category (Personal = your draw, never a business expense)</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {["Fuel", "Tolls", "Vehicle", "Equipment", "Software & office", "Personal", "Other"].map((c) => (
                  <button key={c} type="button" onClick={() => setCategory(c)} className="min-h-[44px] rounded-full border px-3 text-[14px] font-semibold" style={chip(effCategory === c)}>{c}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {undoLeft !== null ? (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[14px] font-semibold" style={{ color: T.green }}>✓ Approved · posting in {undoLeft}s… (leaving this screen does not cancel it)</span>
            <SecButton onClick={undo}>Undo</SecButton>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: T.s0 }}>
            <div className="h-full" style={{ width: `${(undoLeft / 5) * 100}%`, background: T.green, transition: "width 1s linear" }} />
          </div>
        </div>
      ) : item.status === "duplicate" ? (
        <div className="mt-3 flex gap-2">
          <SecButton className="flex-1" onClick={() => { resolveDuplicate(item.id, "other"); toast("Marked as another movement. It can now be reviewed like any other item.") }}>It's another movement</SecButton>
          <SecButton className="flex-1" onClick={() => { resolveDuplicate(item.id, "discard"); toast("Duplicate discarded. Nothing was written twice.") }}>Discard duplicate</SecButton>
        </div>
      ) : (
        <>
          <FinalButton className="mt-3" disabled={blocked} onClick={startApprove}>
            {missing ?? `Approve${effCategory ? ` · ${effCategory}` : ""}`}
          </FinalButton>
          <div className="mt-2 flex gap-2">
            <SecButton className="flex-1" onClick={() => setFixOpen(!fixOpen)}>{fixOpen ? "Hide fields" : "Fix"}</SecButton>
            <SecButton className="flex-1" onClick={() => { discardInbox(item.id); toast("Discarded — removed from the inbox without touching the book") }}>Discard</SecButton>
          </div>
        </>
      )}
    </div>
  )
}
