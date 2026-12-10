"use client"

/**
 * Libro store — React state over the pure ledger layer.
 * Persists LOCALLY (localStorage) in this build; the Supabase `ledger`
 * schema (prepared migrations, not applied) replaces this transport at
 * integration without changing the rules in ledger.ts.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import {
  LedgerState, JournalEntry, InboxItem, PostResult, Unit,
  postEntry, reverseEntry, reverseEntryAmount, reissueEntry, logAudit, buildSimpleEntry,
  closeDayToReceivables, matchReceivable, adjustReceivable, postOwnerDraw, closePeriod, reopenPeriod,
  classifyDeposit, postPayablePayment, rejectReconPair, localDateISO, ACC, uid, EntryDraft,
} from "./ledger"
import { buildSeed } from "./seed"

const STORAGE_KEY = "copiloto-libro-v1"

function loadState(): LedgerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as LedgerState
      if (parsed && Array.isArray(parsed.entries) && Array.isArray(parsed.accounts)) return parsed
    }
  } catch { /* first run */ }
  return buildSeed()
}

export interface LibroActions {
  state: LedgerState
  /** Post a manual entry (simple or advanced lines). */
  postManual: (draft: EntryDraft) => PostResult
  reverse: (entryId: string) => PostResult
  /** Partial reversal (§11): reverse only part of an entry's amount. */
  reversePartial: (entryId: string, amountCents: number) => PostResult
  reissue: (entryId: string, corrected: EntryDraft, reason: "enmendada" | "unidad_corregida" | "otro") => PostResult
  /** Inbox: finalize an approval after the 5-second undo window elapsed. */
  approveInbox: (itemId: string, overrides?: Partial<NonNullable<InboxItem["proposal"]>>) => PostResult
  discardInbox: (itemId: string) => void
  resolveDuplicate: (itemId: string, how: "other" | "discard") => void
  log: (action: string, detail: string, kind: "approval" | "posting" | "match" | "close" | "reversal" | "system") => void
  closeDay: (dateISO: string, days: { platform: string; unit: Unit; grossCents: number; feeCents: number; tollsCents: number }[]) => void
  matchAr: (receivableId: string, depositAccountId: string, depositCents?: number) => PostResult
  adjustAr: (receivableId: string, patch: { grossCents?: number; feeCents?: number; reason: string }) => PostResult
  addPayablePayment: (payableId: string, amountCents: number, method: string, note: string) => void
  confirmPair: (pairId: string) => void
  rejectPair: (pairId: string) => void
  documentException: (exceptionId: string, note: string) => void
  ownerDraw: (unit: Unit, amountCents: number, accountId: string) => PostResult
  closeMonth: (periodId: string) => void
  /** Reopen a closed month — exceptional, with a written reason (§5). */
  reopenMonth: (periodId: string, reason: string) => void
  /** Write the explanation of a 1099 difference (Fiscal §7). */
  explain1099: (rowId: string, explanation: string) => void
  /** Scan flow: a receipt/income lands in the Inbox (never posts directly). */
  addInboxItem: (item: InboxItem) => void
  resetBook: () => void
}

const Ctx = createContext<LibroActions | null>(null)

export function LibroProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LedgerState>(() => buildSeed())
  const hydrated = useRef(false)

  useEffect(() => {
    setState(loadState())
    hydrated.current = true
  }, [])

  useEffect(() => {
    if (!hydrated.current) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* quota */ }
  }, [state])

  const postManual = useCallback((draft: EntryDraft) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const r = postEntry(s, draft)
      result = r.result
      if (!r.result.ok && r.result.error) {
        return logAudit(r.state, "Miguel", "Posting rejected", `${draft.externalId} · ${r.result.message}`, "posting")
      }
      return r.state
    })
    return result
  }, [])

  const reverse = useCallback((entryId: string) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const today = localDateISO()
      const r = reverseEntry(s, entryId, today, "Reversed from the entry detail")
      result = r.result
      return r.state
    })
    return result
  }, [])

  const reversePartial = useCallback((entryId: string, amountCents: number) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const today = localDateISO()
      const r = reverseEntryAmount(s, entryId, amountCents, today, "Partial reversal from the entry detail")
      result = r.result
      return r.state
    })
    return result
  }, [])

  const reissue = useCallback((entryId: string, corrected: EntryDraft, reason: "enmendada" | "unidad_corregida" | "otro") => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const today = localDateISO()
      const r = reissueEntry(s, entryId, corrected, reason, today)
      result = r.result
      return r.state
    })
    return result
  }, [])

  const approveInbox = useCallback((itemId: string, overrides?: Partial<NonNullable<InboxItem["proposal"]>>) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const item = s.inbox.find((i) => i.id === itemId)
      if (!item || !item.proposal) { result = { ok: false, error: "bad_line", message: "Item has no complete proposal." }; return s }
      const p = { ...item.proposal, ...(overrides ?? {}) }
      // NAME RULE before anything: an income whose payer is Miguel / his
      // companies is an internal transfer, never income.
      if (p.kind === "income" && classifyDeposit(p.partyName) === "transfer") p.kind = "transfer"
      const lines = buildSimpleEntry({
        kind: p.kind, unit: p.unit, amountCents: Math.abs(item.amountCents),
        accountId: p.accountId, category: p.category, feeCents: p.feeCents,
      })
      const r = postEntry(s, {
        voucherType: p.kind === "income" ? "sales_invoice" : "journal_entry",
        postingDate: item.dateISO, externalId: item.externalId,
        externalSource: p.unit === "medical" ? "copiloto_medical" : p.unit === "tax" ? "copiloto_tax" : "copiloto_transport",
        narration: item.title, lines,
      })
      result = r.result
      if (!r.result.ok) return logAudit(r.state, "Miguel", "Posting rejected", `${item.externalId} · ${r.result.message}`, "posting")
      const inbox = r.state.inbox.map((i) => (i.id === itemId ? { ...i, status: "approved" as const } : i))
      const withAudit = logAudit({ ...r.state, inbox }, "Miguel", "Approved & posted", `Inbox · ${item.title} · ${item.externalId} in the Register`, "approval")
      return withAudit
    })
    return result
  }, [])

  const discardInbox = useCallback((itemId: string) => {
    setState((s) => {
      const item = s.inbox.find((i) => i.id === itemId)
      const inbox = s.inbox.map((i) => (i.id === itemId ? { ...i, status: "discarded" as const } : i))
      return item ? logAudit({ ...s, inbox }, "Miguel", "Inbox item discarded", `${item.title} · removed from the inbox without touching the book`, "approval") : s
    })
  }, [])

  const resolveDuplicate = useCallback((itemId: string, how: "other" | "discard") => {
    setState((s) => {
      const item = s.inbox.find((i) => i.id === itemId)
      if (!item) return s
      const inbox = s.inbox.map((i) =>
        i.id === itemId
          ? { ...i, status: how === "discard" ? ("discarded" as const) : ("pending" as const), externalId: how === "other" ? `${i.externalId}-B` : i.externalId }
          : i,
      )
      return logAudit({ ...s, inbox }, "Miguel", how === "discard" ? "Duplicate discarded" : "Duplicate decided", `${item.title} · ${how === "discard" ? `discarded as a duplicate of ${item.duplicateOfExternalId}` : "marked “It's another movement” with a reason"}`, "approval")
    })
  }, [])

  const log = useCallback((action: string, detail: string, kind: "approval" | "posting" | "match" | "close" | "reversal" | "system") => {
    setState((s) => logAudit(s, "Miguel", action, detail, kind))
  }, [])

  const closeDay = useCallback((dateISO: string, days: { platform: string; unit: Unit; grossCents: number; feeCents: number; tollsCents: number }[]) => {
    setState((s) => closeDayToReceivables(s, dateISO, days))
  }, [])

  const matchAr = useCallback((receivableId: string, depositAccountId: string, depositCents?: number) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const today = localDateISO()
      const r = matchReceivable(s, receivableId, depositAccountId, today, depositCents)
      result = r.result
      return r.state
    })
    return result
  }, [])

  const adjustAr = useCallback((receivableId: string, patch: { grossCents?: number; feeCents?: number; reason: string }) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const r = adjustReceivable(s, receivableId, patch)
      result = r.result
      return r.state
    })
    return result
  }, [])

  const addPayablePayment = useCallback((payableId: string, amountCents: number, method: string, note: string) => {
    // The payment record (and its id) is created ONCE, outside setState:
    // the journal entry's external_id derives from this id, so a re-sent
    // or double-fired action can never duplicate the payment or its entry.
    const payment = { id: uid("pay"), dateISO: localDateISO(), amountCents, method, note }
    setState((s) => {
      const target = s.payables.find((p) => p.id === payableId)
      if (!target) return s
      if (target.payments.some((p) => p.id === payment.id)) return s // same action re-sent — nothing duplicates
      const payables = s.payables.map((p) =>
        p.id === payableId ? { ...p, payments: [...p.payments, payment] } : p,
      )
      const withPayment = { ...s, payables }
      // Dixie fix #1: the payment POSTS its journal entry (recognition +
      // D Accounts Payable / C money account) through the validated motor.
      const r = postPayablePayment(withPayment, payableId)
      if (!r.result.ok) {
        return logAudit(withPayment, "Miguel", "Payable payment posting rejected", `${target.title} · $${(amountCents / 100).toFixed(2)} · ${r.result.message}`, "posting")
      }
      return logAudit(r.state, "Miguel", "Payable payment recorded", `${target.title} · $${(amountCents / 100).toFixed(2)} · ${method} · posted to the Register (${r.result.entry?.voucherNo ?? "already posted"})`, "posting")
    })
  }, [])

  const confirmPair = useCallback((pairId: string) => {
    // Dixie fix #3 — semantics: confirming a pair does NOT create a journal
    // entry, because the bank-side entry is already posted; this only marks
    // the link between the bank movement and its book candidate.
    setState((s) => {
      const pair = s.reconPairs.find((x) => x.id === pairId)
      const reconPairs = s.reconPairs.map((x) => (x.id === pairId ? { ...x, status: "confirmed" as const } : x))
      return pair ? logAudit({ ...s, reconPairs }, "Miguel", "Match confirmed", `${pair.bankLabel} · $${(Math.abs(pair.bankAmountCents) / 100).toFixed(2)} · ${pair.confidence} confidence · pair marked — no entry created`, "match") : s
    })
  }, [])

  const rejectPair = useCallback((pairId: string) => {
    // Dixie fix #3: rejection goes through the motor's rejectReconPair,
    // which writes the audit event — a rejection never happens in silence.
    setState((s) => rejectReconPair(s, pairId))
  }, [])

  const documentException = useCallback((exceptionId: string, note: string) => {
    setState((s) => {
      const ex = s.reconExceptions.find((x) => x.id === exceptionId)
      const reconExceptions = s.reconExceptions.map((x) => (x.id === exceptionId ? { ...x, status: "documented" as const, note } : x))
      return ex ? logAudit({ ...s, reconExceptions }, "Miguel", "Exception documented", `${ex.label} · ${note}`, "match") : s
    })
  }, [])

  const ownerDraw = useCallback((unit: Unit, amountCents: number, accountId: string) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const today = localDateISO()
      const r = postOwnerDraw(s, { unit, amountCents, accountId, dateISO: today })
      result = r.result
      return r.state
    })
    return result
  }, [])

  const closeMonth = useCallback((periodId: string) => {
    setState((s) => closePeriod(s, periodId))
  }, [])

  const reopenMonth = useCallback((periodId: string, reason: string) => {
    setState((s) => reopenPeriod(s, periodId, reason))
  }, [])

  const explain1099 = useCallback((rowId: string, explanation: string) => {
    setState((s) => {
      const row = s.map1099.find((r) => r.id === rowId)
      if (!row) return s
      const map1099 = s.map1099.map((r) => (r.id === rowId ? { ...r, explanation } : r))
      const party = s.parties.find((p) => p.id === row.partyId)
      return logAudit({ ...s, map1099 }, "Miguel", "1099 difference explained", `${party?.name ?? row.partyId} · ${row.form} · ${explanation}`, "system")
    })
  }, [])

  const addInboxItem = useCallback((item: InboxItem) => {
    setState((s) => ({ ...s, inbox: [item, ...s.inbox] }))
  }, [])

  const resetBook = useCallback(() => {
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* noop */ }
    setState(buildSeed())
  }, [])

  const value = useMemo<LibroActions>(() => ({
    state, postManual, reverse, reversePartial, reissue, approveInbox, discardInbox, resolveDuplicate,
    log, closeDay, matchAr, adjustAr, addPayablePayment, confirmPair, rejectPair,
    documentException, ownerDraw, closeMonth, reopenMonth, explain1099, addInboxItem, resetBook,
  }), [state, postManual, reverse, reversePartial, reissue, approveInbox, discardInbox, resolveDuplicate, log, closeDay, matchAr, adjustAr, addPayablePayment, confirmPair, rejectPair, documentException, ownerDraw, closeMonth, reopenMonth, explain1099, addInboxItem, resetBook])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useLibro(): LibroActions {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useLibro must be used inside LibroProvider")
  return ctx
}

export { ACC }
