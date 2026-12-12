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
  postEntry, reverseEntry, reverseEntryAmount, reissueEntry, logAudit,
  closeDayToReceivables, matchReceivable, adjustReceivable, postOwnerDraw, closePeriod, reopenPeriod,
  postPayablePayment, rejectReconPair, localDateISO, ACC, uid, EntryDraft,
  approveInboxItem, approveInboxBatch, addInboxItemToState, addPayableToState,
  migrateLedgerState, ensurePeriods, exportBookJSON, exportRegisterCSV, closeCheck,
  type InboxOverrides,
} from "./ledger"
import { buildSeed } from "./seed"

const STORAGE_KEY = "copiloto-libro-v1"

/** §223 C2: corrupt JSON is NEVER overwritten with an empty seed.
 *  The raw bytes are preserved under a rescue key and the failure is
 *  surfaced; Miguel's book is not silently erased. */
export let libroLoadError: string | null = null
function loadState(): LedgerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const migrated = migrateLedgerState(JSON.parse(raw))
      if (migrated) return migrated
      try { localStorage.setItem(STORAGE_KEY + "-rescue", raw) } catch { /* keep raw in place */ }
      libroLoadError = "Saved Book data could not be read. Nothing was overwritten — a rescue copy was kept on this phone. Export/backup before resetting."
      return ensurePeriods(buildSeed())
    }
  } catch {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) localStorage.setItem(STORAGE_KEY + "-rescue", raw)
    } catch { /* noop */ }
    libroLoadError = "Saved Book data is corrupted. Nothing was overwritten — a rescue copy was kept on this phone."
    return ensurePeriods(buildSeed())
  }
  return ensurePeriods(buildSeed())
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
  approveInbox: (itemId: string, overrides?: InboxOverrides) => PostResult
  approveInboxBatchNow: (itemIds: string[]) => { posted: number; failed: { id: string; message: string }[] }
  /** 5-second undo window lives in the STORE (§223 A3): leaving the
   *  screen never cancels an approval Miguel already confirmed. */
  scheduleApproveInbox: (itemId: string, overrides?: InboxOverrides) => void
  undoScheduledApprove: (itemId: string) => boolean
  pendingApprovals: Record<string, number>
  discardInbox: (itemId: string) => void
  resolveDuplicate: (itemId: string, how: "other" | "discard") => void
  log: (action: string, detail: string, kind: "approval" | "posting" | "match" | "close" | "reversal" | "system") => void
  closeDay: (dateISO: string, days: { platform: string; unit: Unit; grossCents: number; feeCents: number; tollsCents: number }[]) => void
  matchAr: (receivableId: string, depositAccountId: string, depositDateISO: string, depositCents: number) => PostResult
  adjustAr: (receivableId: string, patch: { grossCents?: number; feeCents?: number; reason: string }) => PostResult
  addPayablePayment: (payableId: string, amountCents: number, method: string, note: string, dateISO?: string) => void
  addPayable: (p: { title: string; unit: Unit; category: string; totalCents: number; note?: string }) => PostResult
  confirmPair: (pairId: string) => void
  rejectPair: (pairId: string) => void
  documentException: (exceptionId: string, note: string) => void
  ownerDraw: (unit: Unit, amountCents: number, accountId: string) => PostResult
  closeMonth: (periodId: string) => PostResult
  exportBook: (kind: "json" | "csv") => void
  saveError: string | null
  loadError: string | null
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
  const [state, setState] = useState<LedgerState>(() => ensurePeriods(buildSeed()))
  const [saveError, setSaveError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pendingApprovals, setPendingApprovals] = useState<Record<string, number>>({})
  const hydrated = useRef(false)
  const approveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  useEffect(() => {
    setState(loadState())
    setLoadError(libroLoadError)
    hydrated.current = true
  }, [])

  useEffect(() => {
    if (!hydrated.current) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      setSaveError(null)
    } catch {
      // §223 C2: a failed save is VISIBLE, never swallowed.
      setSaveError("The Book could not save on this phone (storage full or blocked). Export a copy now — do not close the app.")
    }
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

  const approveInbox = useCallback((itemId: string, overrides?: InboxOverrides) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const r = approveInboxItem(s, itemId, overrides ?? {})
      result = r.result
      if (!r.result.ok && r.result.error) {
        return logAudit(r.state, "Miguel", "Posting rejected", `${itemId} · ${r.result.message}`, "posting")
      }
      return r.state
    })
    return result
  }, [])

  const approveInboxBatchNow = useCallback((itemIds: string[]) => {
    let out = { posted: 0, failed: [] as { id: string; message: string }[] }
    setState((s) => {
      const r = approveInboxBatch(s, itemIds)
      out = { posted: r.posted.length, failed: r.failed }
      return r.state
    })
    return out
  }, [])

  const scheduleApproveInbox = useCallback((itemId: string, overrides?: InboxOverrides) => {
    if (approveTimers.current[itemId]) return
    setState((s) => {
      const item = s.inbox.find((i) => i.id === itemId)
      return item ? logAudit(s, "Miguel", "Approve (attempt)", `Inbox · ${item.title} · 5-second undo window started`, "approval") : s
    })
    setPendingApprovals((m) => ({ ...m, [itemId]: Date.now() + 5000 }))
    approveTimers.current[itemId] = setTimeout(() => {
      delete approveTimers.current[itemId]
      setPendingApprovals((m) => { const n = { ...m }; delete n[itemId]; return n })
      approveInbox(itemId, overrides)
    }, 5000)
  }, [approveInbox])

  const undoScheduledApprove = useCallback((itemId: string) => {
    const t = approveTimers.current[itemId]
    if (!t) return false
    clearTimeout(t)
    delete approveTimers.current[itemId]
    setPendingApprovals((m) => { const n = { ...m }; delete n[itemId]; return n })
    setState((s) => {
      const item = s.inbox.find((i) => i.id === itemId)
      return item ? logAudit(s, "Miguel", "Approval undone", `Inbox · ${item.title} · undone inside the 5 seconds — nothing was written`, "approval") : s
    })
    return true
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

  const matchAr = useCallback((receivableId: string, depositAccountId: string, depositDateISO: string, depositCents: number) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const r = matchReceivable(s, receivableId, depositAccountId, depositDateISO, depositCents)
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

  const addPayable = useCallback((p: { title: string; unit: Unit; category: string; totalCents: number; note?: string }) => {
    let result: PostResult = { ok: false }
    setState((s) => { const r = addPayableToState(s, p); result = r.result; return r.state })
    return result
  }, [])

  const addPayablePayment = useCallback((payableId: string, amountCents: number, method: string, note: string, dateISO?: string) => {
    // The payment record (and its id) is created ONCE, outside setState:
    // the journal entry's external_id derives from this id, so a re-sent
    // or double-fired action can never duplicate the payment or its entry.
    const payment = { id: uid("pay"), dateISO: dateISO || localDateISO(), amountCents, method, note }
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
      const r = postOwnerDraw(s, { unit, amountCents, accountId, dateISO: today, attemptId: uid("att") })
      result = r.result
      return r.state
    })
    return result
  }, [])

  const closeMonth = useCallback((periodId: string) => {
    let result: PostResult = { ok: false }
    setState((s) => {
      const check = closeCheck(s, periodId)
      if (check.blockers > 0) {
        result = { ok: false, error: "bad_line", message: `Close blocked by ${check.blockers} pending item(s) — the checklist names them.` }
        return s
      }
      result = { ok: true }
      return closePeriod(s, periodId)
    })
    return result
  }, [])

  const exportBook = useCallback((kind: "json" | "csv") => {
    const content = kind === "json" ? exportBookJSON(state) : exportRegisterCSV(state)
    const blob = new Blob([content], { type: kind === "json" ? "application/json" : "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `copiloto-libro-${localDateISO()}.${kind}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }, [state])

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
    setState((s) => addInboxItemToState(s, item))
  }, [])

  const resetBook = useCallback(() => {
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* noop */ }
    setState(buildSeed())
  }, [])

  const value = useMemo<LibroActions>(() => ({
    state, postManual, reverse, reversePartial, reissue, approveInbox, approveInboxBatchNow,
    scheduleApproveInbox, undoScheduledApprove, pendingApprovals, discardInbox, resolveDuplicate,
    log, closeDay, matchAr, adjustAr, addPayablePayment, addPayable, confirmPair, rejectPair,
    documentException, ownerDraw, closeMonth, reopenMonth, explain1099, addInboxItem, resetBook,
    exportBook, saveError, loadError,
  }), [state, postManual, reverse, reversePartial, reissue, approveInbox, approveInboxBatchNow, scheduleApproveInbox, undoScheduledApprove, pendingApprovals, discardInbox, resolveDuplicate, log, closeDay, matchAr, adjustAr, addPayablePayment, addPayable, confirmPair, rejectPair, documentException, ownerDraw, closeMonth, reopenMonth, explain1099, addInboxItem, resetBook, exportBook, saveError, loadError])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useLibro(): LibroActions {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useLibro must be used inside LibroProvider")
  return ctx
}

export { ACC }
