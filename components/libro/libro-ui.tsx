"use client"

/** Shared Libro UI: design v2 tokens, formatting, per-screen manual (⋯). */
import React, { createContext, useContext } from "react"
import type { JournalEntry, Unit } from "@/lib/libro/ledger"
import { T as GT } from "@/lib/theme-tokens"

/* Design v2 tokens (Miguel's colors) */
export const T = {
  bg: GT.bgApp, s0: GT.s0, s1: GT.s1, s2: GT.s2,
  border: GT.n1Border, text: GT.ink3, sub: GT.vA9b8d0,
  cobalt: GT.cobalto, cyan: GT.cian, yellow: GT.yellow,
  green: GT.v4ade9a, amber: GT.vFf9f43, red: GT.vFf7b7b,
}

export function fmt(cents: number): string {
  const sign = cents < 0 ? "−" : ""
  return `${sign}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
export function fmtSigned(cents: number): string {
  return (cents > 0 ? "+" : "") + fmt(cents)
}

export const UNIT_LABEL: Record<Unit, string> = {
  transport: "Transport", medical: "Medical · NEMT", tax: "Taxes",
}
export const UNIT_ICON: Record<Unit, string> = { transport: "🚐", medical: "✚", tax: "🧮" }
export type Scope = Unit | "all"
export const SCOPE_LABEL: Record<Scope, string> = {
  all: "Consolidated", transport: "Transport", medical: "Medical · NEMT", tax: "Taxes",
}

export function unitOfEntry(e: JournalEntry): Unit {
  const pl = e.lines.find((l) => l.unit !== "none")
  return (pl?.unit as Unit) ?? "transport"
}

/** Register display amount: income gross +, expenses −, draws −, transfers plain. */
export function entryDisplayAmount(e: JournalEntry): { cents: number; kind: "income" | "expense" | "draw" | "transfer" | "other" } {
  let income = 0, expense = 0, draw = 0
  for (const l of e.lines) {
    if (l.accountId.startsWith("acc-inc")) income += l.credit - l.debit
    else if (l.accountId === "acc-draws") draw += l.debit - l.credit
    else if (["acc-fees", "acc-medcost", "acc-fuel", "acc-tolls", "acc-gps", "acc-equipment", "acc-repair", "acc-maintenance", "acc-oil", "acc-software", "acc-vehicle", "acc-interest", "acc-recondiff", "acc-other"].includes(l.accountId)) expense += l.debit - l.credit
  }
  // §223 A1: reversals carry negative income/expense/draw — they must
  // display with the opposite sign, never fall through to "transfer +".
  if (income !== 0) return { cents: income, kind: "income" }
  if (draw !== 0) return { cents: -draw, kind: "draw" }
  if (expense !== 0) return { cents: -expense, kind: "expense" }
  return { cents: e.totalDebit, kind: e.voucherType === "opening_balance" ? "other" : "transfer" }
}

export function feeOfEntry(e: JournalEntry): number {
  let fee = 0
  for (const l of e.lines) if (l.accountId === "acc-fees") fee += l.debit - l.credit
  return fee
}

export function dateLabel(iso: string): string {
  const d = new Date(iso + "T12:00:00")
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}
export function dateFull(iso: string): string {
  const d = new Date(iso + "T12:00:00")
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

/* ---------------- Toast ---------------- */
const ToastCtx = createContext<(msg: string) => void>(() => {})
export const ToastProvider = ToastCtx.Provider
export function useToast() { return useContext(ToastCtx) }

/* ---------------- Primitives ---------------- */
export function Card({ children, className = "", style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`rounded-2xl border p-4 ${className}`} style={{ background: T.s1, borderColor: T.border, ...style }}>
      {children}
    </div>
  )
}
export function CardTitle({ children }: { children: React.ReactNode }) {
  return <p className="font-barlow-condensed mb-2 text-[13px] font-bold uppercase tracking-wider" style={{ color: T.sub }}>{children}</p>
}
export function ScopeChips({ scope, onChange }: { scope: Scope; onChange: (s: Scope) => void }) {
  const opts: Scope[] = ["all", "transport", "medical", "tax"]
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Scope">
      {opts.map((o) => (
        <button key={o} type="button" onClick={() => onChange(o)}
          className="min-h-[44px] shrink-0 rounded-full border px-3.5 text-[14px] font-semibold"
          style={scope === o
            ? { background: T.s2, borderColor: T.cobalt, color: T.text, boxShadow: `0 0 0 1px ${T.cobalt}` }
            : { background: "transparent", borderColor: T.border, color: T.sub }}>
          {o === "all" ? "All" : UNIT_LABEL[o]}
        </button>
      ))}
    </div>
  )
}
export function UnitChip({ unit }: { unit: Unit }) {
  return (
    <span className="inline-block rounded-md border px-1.5 py-0.5 align-middle text-[11px] font-semibold" style={{ borderColor: T.border, color: T.sub }}>
      {UNIT_LABEL[unit]}
    </span>
  )
}
export function FinalButton({ children, onClick, disabled, className = "" }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`min-h-[44px] w-full rounded-xl px-4 text-[16px] font-extrabold ${className}`}
      style={disabled
        ? { background: T.s2, color: T.sub }
        : { background: T.yellow, color: T.s0 }}>
      {children}
    </button>
  )
}
export function SecButton({ children, onClick, className = "" }: { children: React.ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick}
      className={`min-h-[44px] rounded-xl border px-3.5 text-[14px] font-semibold ${className}`}
      style={{ borderColor: T.border, color: T.text, background: T.s2 }}>
      {children}
    </button>
  )
}
export function StateOk({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] font-semibold" style={{ color: T.green }}>✓ {children}</span>
}
export function StateWarn({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] font-semibold" style={{ color: T.amber }}>⚠ {children}</span>
}
export function StateBad({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] font-semibold" style={{ color: T.red }}>✕ {children}</span>
}

/* ---------------- Per-screen manual (⋯ reference) ---------------- */
export interface ManualEntry { title: string; body: { h: string; p: string }[] }
export const MANUALS: Record<string, ManualEntry> = {
  home: { title: "Book · Home", body: [
    { h: "How it comes in", p: "Nothing is captured here: this screen only summarizes what already came in through Today, the Inbox, Entry and the feeds." },
    { h: "How to read it", p: "Profit is gross income minus expenses; owner draws sit apart because they are equity, not an expense. The selector at the top switches between the consolidated view and each business." },
    { h: "Where it goes", p: "Each card leads to its screen: accounts → Reconciliation, pending items → Inbox, waiting days → Accounts, units → the filtered Book." },
  ]},
  register: { title: "Register / General Ledger", body: [
    { h: "How it comes in", p: "Every approved Inbox item, every Entry, and every paid-and-matched receivable day appears here, newest first. Nothing enters without approval or a matched bank payment." },
    { h: "How it posts", p: "Each row is a journal entry with equal Debits and Credits. Tap a row to see its lines, evidence, origin and reconciliation partner. Platform days post once per day: gross on one line, the fee on its own line — never net." },
    { h: "Where it goes", p: "The Statements, the Month close and the CPA package are all calculated from these entries, never from anywhere else." },
  ]},
  entry: { title: "Entry · simple mode", body: [
    { h: "How it comes in", p: "You pick type, unit, amount, account and category. If the payer is you or one of your companies, the system forces an internal transfer: it is never income." },
    { h: "How it posts", p: "The system builds the Debits/Credits and shows them to you before posting. Income comes in gross; a platform fee is generated as a separate expense line in the same entry." },
    { h: "Where it goes", p: "When you tap Post, the entry joins the Register and feeds the Statements. A draft never touches the book." },
  ]},
  intray: { title: "Inbox", body: [
    { h: "How it comes in", p: "The main door is the scanner in Today; this is the second door. The AI reads date, amount and counterparty and proposes the classification with its confidence level. If a learned rule knows the category, it comes suggested; if not, it stays PENDING and cannot be approved until you pick one." },
    { h: "How it posts", p: "Nothing reaches the book without your approval. When you approve, you get 5 seconds to undo; the attempt and the undo stay in the audit log even if nothing was written yet. Duplicates are marked and cannot be approved until decided." },
    { h: "Where it goes", p: "Approved items become entries in the Register. NEMT evidence lives in its own queue: it proves trips and builds claims, without creating entries." },
  ]},
  receivables: { title: "Receivables & Payables", body: [
    { h: "How it comes in", p: "Closed days land here by platform — every platform in its own account: Uber, Lyft, Empower, Gallant, AKI Mobility, Throo, Jurny, Curb, CO-OP Drive, Dasher, Spark Driver and Medical (Classic Ryde, EcoRide, Aventus Ride). Scanned partial payments land in Payables, like the car lease: $300 here, $200 there, summing toward the $924.00." },
    { h: "How it posts", p: "Each platform reconciles on its own: one can be square while another still waits. When the bank deposit lands and matches, the day is marked PAID and only then posts to the Register — gross on one line, fee on its own line. Tolls are tracked per trip, per day and in total, and tie against the weekly E-ZPass payment." },
    { h: "Where it goes", p: "From the Register it flows to the Statements and the taxes. At year-end, each platform's 1099 is compared against the sum of its posted days; every difference is explained in writing — the book is never forced to equal the 1099." },
  ]},
  recon: { title: "Reconciliation", body: [
    { h: "How it comes in", p: "The bank feed brings movements; the engine proposes pairs against the book by reference, amount, date and name, in that order of weight." },
    { h: "How it posts", p: "Confirming a pair creates no entries: it only marks that the bank and the book say the same thing. The name rule runs before any name similarity. Nothing auto-reconciles — you approve every pair." },
    { h: "Where it goes", p: "An account at $0.00 difference (or with documented exceptions) unlocks its part of the Month close, and the match log travels in the CPA package." },
  ]},
  statements: { title: "Statements · Reports", body: [
    { h: "How it comes in", p: "Statements are never written by hand: they are calculated from the Register entries, as of the date you choose." },
    { h: "How to read it", p: "Profit & Loss = gross income minus fees and expenses. Balance = assets, liabilities and equity (your draws live there). Cash keeps internal transfers separate so nothing is inflated." },
    { h: "Where it goes", p: "The trial balance, the income and expense reports, and the base of the Schedule C in the Fiscal section all come from here." },
  ]},
  close: { title: "Month close", body: [
    { h: "How it comes in", p: "The checklist fills itself: inbox, duplicates, reconciliation, transfers, categories, NEMT queue, payroll and the total tie-out." },
    { h: "How it posts", p: "Items with ✕ block the close; items with ⚠ allow closing with a note. Before the button you see the final profit per unit and the balances you are about to freeze." },
    { h: "Where it goes", p: "Once closed, the month is locked with an immutable copy of its statements. After that, corrections happen only through a reversal in the open month." },
  ]},
  payroll: { title: "Payroll · Owner draws", body: [
    { h: "How it comes in", p: "You record your draw by choosing amount, unit and source account. When there are drivers, each will have a file with unit and pay type." },
    { h: "How it posts", p: "Your draw: Debit Equity / Owner draws, Credit the unit's account. It is never an expense, and it lives in its own account — never mixed with car expenses or income. A driver's pay is an expense, of their unit only." },
    { h: "Where it goes", p: "Your draws show in Balance → Equity; driver payments show in their unit's expenses and in their annual total for the 1099." },
  ]},
  fiscal: { title: "Fiscal / CPA package", body: [
    { h: "How it comes in", p: "You upload each 1099 when it arrives; it is stored as evidence next to its platform, with its legal name and TIN, and linked to the journal entries it supports in the 1099 map." },
    { h: "How it posts", p: "A 1099 is never posted: the income is already in the book from its origin, gross. Each difference against the book is explained in writing; forcing the book to equal the 1099 is prohibited." },
    { h: "Where it goes", p: "With all 12 months closed, the button generates the package: cover letter, statements, ledger, reconciliations, 1099 explanations and the receipt folder by category." },
  ]},
  audit: { title: "Audit", body: [
    { h: "What is recorded", p: "Every action on the book: who did it (you, or “System”), what, on which item, and when — including approval attempts and their 5-second undos, matches, reversals and the month close." },
    { h: "How it posts", p: "It never posts anything: the log is read-only and immutable. A correction is a new action, and it is logged too. Nothing here can be edited or deleted." },
    { h: "Where it goes", p: "The CPA package exports the period's posted actions (no drafts), so the accountant sees the same trail you see here." },
  ]},
}
