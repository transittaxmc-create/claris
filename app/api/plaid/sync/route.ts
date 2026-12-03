import { NextResponse } from "next/server"
import { timingSafeEqual } from "crypto"
import { requireCrmOwner } from "@/lib/finance/require-owner"
import {
  listPlaidItems,
  plaidConfigured,
  plaidFetch,
  updatePlaidCursor,
} from "@/lib/plaid"

export const dynamic = "force-dynamic"

/** Shape expected by cash-flow-register / account-registers. */
type OutTx = {
  date: string
  bank_account: string
  detail: string
  category: string | null
  amount: number
  daily_balance: number | null
  pending: boolean
  transaction_id?: string
  pending_transaction_id?: string | null
}

type OutAccount = {
  name: string
  current_balance: number
  institution: string | null
  type: string | null
  account_id?: string
  mask?: string | null
}

type PlaidDelta = {
  itemId: string
  nextCursor: string | null
  rows: OutTx[]
  removed: string[]
}

function accountKey(a: { account_id?: string; name?: string; mask?: string | null; institution?: string | null }) {
  if (a.account_id) return `id:${a.account_id}`
  const mask = a.mask ? String(a.mask) : ""
  const name = String(a.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
  const inst = String(a.institution || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
  return `nm:${inst}|${name}|${mask}`
}

function supa() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "")
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
  if (!url || !key) return null
  return { url, key }
}

function cents(n: unknown): number {
  return Math.round((Number(n) || 0) * 100)
}

function normDetail(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim()
}

function sameAccount(existing: string, incoming: string): boolean {
  const a = existing.toLowerCase().trim()
  const b = incoming.toLowerCase().trim()
  if (!a || !b) return false
  if (a === b || a.includes(b) || b.includes(a)) return true
  const mask = b.match(/(\d{4})\s*$/)?.[1]
  return Boolean(mask && a.includes(mask))
}

function rowIds(t: any): string[] {
  return [t?.bankRef, t?.id, t?.pending_transaction_id]
    .filter((v) => typeof v === "string" && v.length > 0)
    .map(String)
}

/** A Plaid row becomes a register row. Existing notes, splits and a
 *  manual edit are never overwritten. */
function applyPlaidToRow(row: any, tx: OutTx, now: string): any {
  const next = { ...row }
  if (!next.bankRef) next.bankRef = tx.transaction_id
  if (tx.pending_transaction_id) next.pending_transaction_id = tx.pending_transaction_id
  if (next.isManuallyEdited) return next
  next.date = tx.date
  next.account = tx.bank_account
  next.description = tx.detail
  next.merchant = tx.detail
  if (tx.category) next.category = tx.category
  next.amount = tx.amount
  next.type = tx.amount >= 0 ? "income" : "expense"
  next.pending = tx.pending
  next.status = tx.pending ? "pending" : "posted"
  next.ts = now
  next.source = "plaid"
  return next
}

function freshRow(tx: OutTx, now: string): any {
  return {
    id: tx.transaction_id,
    bankRef: tx.transaction_id,
    pending_transaction_id: tx.pending_transaction_id ?? null,
    date: tx.date,
    account: tx.bank_account,
    description: tx.detail,
    merchant: tx.detail,
    category: tx.category,
    amount: tx.amount,
    type: tx.amount >= 0 ? "income" : "expense",
    pending: tx.pending,
    status: tx.pending ? "pending" : "posted",
    ts: now,
    source: "plaid",
  }
}

/**
 * Fold a Plaid delta into app_state register.
 * An id already stored is updated in place. A posted transaction that
 * replaces its pending id takes that same row. Only an unknown id is
 * inserted. Nothing here writes the ledger.
 */
function mergeIntoRegister(txns: any[], deltas: PlaidDelta[], now: string) {
  const index = new Map<string, number>()
  const reindex = () => {
    index.clear()
    txns.forEach((t, i) => {
      for (const id of rowIds(t)) index.set(id, i)
    })
  }
  reindex()

  let fresh = 0
  let skipped = 0
  let updated = 0
  let removed = 0
  const freshTxs: OutTx[] = []

  const findLegacy = (tx: OutTx): number => {
    const detail = normDetail(tx.detail)
    const want = cents(tx.amount)
    for (let i = 0; i < txns.length; i++) {
      const t = txns[i]
      if (t?.bankRef) continue
      if (t?.status === "ignored") continue
      if (String(t?.date || "").slice(0, 10) !== tx.date) continue
      if (cents(t?.amount) !== want) continue
      if (!sameAccount(String(t?.account || ""), tx.bank_account)) continue
      const have = normDetail(String(t?.description || t?.merchant || ""))
      if (have && detail && have !== detail && !have.includes(detail) && !detail.includes(have)) continue
      return i
    }
    return -1
  }

  for (const delta of deltas) {
    for (const id of delta.removed) {
      const i = index.get(id)
      if (i === undefined) continue
      const row = txns[i]
      if (row?.isManuallyEdited) continue
      if (row?.status === "ignored") continue
      txns[i] = { ...row, status: "ignored", pending: false }
      removed += 1
    }
    for (const tx of delta.rows) {
      const id = tx.transaction_id || ""
      let i = id ? index.get(id) : undefined
      if (i === undefined && tx.pending_transaction_id) i = index.get(tx.pending_transaction_id)
      if (i === undefined) {
        const legacy = findLegacy(tx)
        if (legacy >= 0) i = legacy
      }
      if (i === undefined) {
        txns.push(freshRow(tx, now))
        fresh += 1
        freshTxs.push(tx)
        reindex()
        continue
      }
      const prev = txns[i]
      if (prev?.status === "ignored" && id && prev.bankRef === id) {
        skipped += 1
        continue
      }
      const already =
        String(prev?.bankRef || "") === id &&
        String(prev?.date || "").slice(0, 10) === tx.date &&
        cents(prev?.amount) === cents(tx.amount) &&
        Boolean(prev?.pending) === tx.pending &&
        prev?.status !== "ignored"
      if (already) {
        skipped += 1
        continue
      }
      txns[i] = applyPlaidToRow(prev, tx, now)
      if (id) txns[i].bankRef = id
      updated += 1
      reindex()
    }
  }

  return { fresh, skipped, updated, removed, freshTxs }
}

async function persistRegister(txns: any[]): Promise<boolean> {
  const s = supa()
  if (!s) return false
  const headers = {
    apikey: s.key,
    Authorization: `Bearer ${s.key}`,
    "Content-Type": "application/json",
  }
  const r = await fetch(`${s.url}/rest/v1/app_state?id=eq.register&select=data`, {
    headers,
    cache: "no-store",
  })
  if (!r.ok) return false
  const rows = await r.json()
  if (!Array.isArray(rows) || rows.length === 0) return false
  const data = rows[0]?.data && typeof rows[0].data === "object" ? rows[0].data : {}
  const now = new Date().toISOString()
  const w = await fetch(`${s.url}/rest/v1/app_state?id=eq.register`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ data: { ...data, transactions: txns }, updated_at: now }),
  })
  return w.ok
}

async function loadRegister(): Promise<any[] | null> {
  const s = supa()
  if (!s) return null
  const r = await fetch(`${s.url}/rest/v1/app_state?id=eq.register&select=data`, {
    headers: { apikey: s.key, Authorization: `Bearer ${s.key}` },
    cache: "no-store",
  })
  if (!r.ok) return null
  const rows = await r.json()
  if (!Array.isArray(rows) || rows.length === 0) return null
  const txns = rows[0]?.data?.transactions
  return Array.isArray(txns) ? txns : []
}

// Bank feed from Plaid. The cursor asks Plaid only for what changed
// since the last good sync. Those rows are folded into the register:
// an id already stored is not inserted again.
export async function GET(req: Request) {
  // Internal snapshot fallback uses the server-only publish credential.
  // Browser requests must carry the normal authenticated CRM owner session.
  const expected = process.env.BANK_PUBLISH_KEY || ""
  const supplied = req.headers.get("x-bank-key") || ""
  const internal = Boolean(expected && supplied && expected.length === supplied.length &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(supplied)))
  if (!internal) {
    const owner = await requireCrmOwner()
    if (owner.response) return owner.response
  }
  if (!plaidConfigured()) {
    return NextResponse.json(
      { error: "plaid_not_configured", hint: "Add PLAID_CLIENT_ID and PLAID_SECRET in Vercel" },
      { status: 503 },
    )
  }

  const items = await listPlaidItems()
  if (items.length === 0) {
    return NextResponse.json(
      {
        error: "no_plaid_item",
        hint: "Connect a bank with Plaid Link first",
        total_balance: null,
        accounts: [],
        transactions: [],
        fresh: [],
        as_of: new Date().toISOString(),
      },
      { status: 404 },
    )
  }

  const seenInst = new Set<string>()
  const uniqueItems = []
  for (const item of items) {
    const key = String(item.institution_name || item.item_id).toLowerCase()
    if (seenInst.has(key)) continue
    seenInst.add(key)
    uniqueItems.push(item)
  }

  const acctByKey = new Map<string, OutAccount>()
  const deltas: PlaidDelta[] = []

  for (const item of uniqueItems) {
    try {
      const bal = await plaidFetch<{ accounts: any[] }>("/accounts/balance/get", {
        access_token: item.access_token,
      })
      for (const a of bal.accounts || []) {
        const mask = a.mask ? String(a.mask) : null
        const name =
          a.official_name || a.name || mask
            ? `${a.name || a.official_name || "Account"}${mask ? ` · ${mask}` : ""}`
            : "Account"
        const current =
          typeof a.balances?.current === "number"
            ? a.balances.current
            : typeof a.balances?.available === "number"
              ? a.balances.available
              : 0
        const key = accountKey({
          account_id: a.account_id,
          name,
          mask,
          institution: item.institution_name,
        })
        acctByKey.set(key, {
          name,
          current_balance: current,
          institution: item.institution_name || a.official_name || null,
          type: typeof a.type === "string" ? a.type : null,
          account_id: a.account_id,
          mask,
        })
      }

      let cursor: string | null = item.cursor
      let hasMore = true
      const added: any[] = []
      const modified: any[] = []
      const removed: string[] = []
      let guard = 0
      while (hasMore && guard < 20) {
        guard += 1
        const page = await plaidFetch<{
          added: any[]
          modified: any[]
          removed: { transaction_id: string }[]
          next_cursor: string
          has_more: boolean
        }>("/transactions/sync", {
          access_token: item.access_token,
          cursor: cursor || undefined,
          count: 500,
          options: { include_personal_finance_category: true },
        })
        added.push(...(page.added || []))
        modified.push(...(page.modified || []))
        for (const r of page.removed || []) {
          if (r?.transaction_id) removed.push(r.transaction_id)
        }
        cursor = page.next_cursor
        hasMore = Boolean(page.has_more)
      }

      const byId = new Map<string, any>()
      for (const t of [...added, ...modified]) {
        if (t?.transaction_id) byId.set(t.transaction_id, t)
      }
      for (const id of removed) byId.delete(id)

      const rows: OutTx[] = []
      for (const t of byId.values()) {
        const plaidAmt = Number(t.amount) || 0
        const amount = -plaidAmt
        const accountName =
          t.account_id && Array.isArray(bal.accounts)
            ? (() => {
                const a = bal.accounts.find((x: any) => x.account_id === t.account_id)
                if (!a) return item.institution_name || "Bank"
                return `${a.name || a.official_name || "Account"}${a.mask ? ` · ${a.mask}` : ""}`
              })()
            : item.institution_name || "Bank"
        const detail = t.merchant_name || t.name || t.original_description || "Transaction"
        const cat =
          t.personal_finance_category?.primary ||
          (Array.isArray(t.category) ? t.category[0] : null) ||
          null
        rows.push({
          date: String(t.date || t.authorized_date || "").slice(0, 10),
          bank_account: accountName,
          detail: String(detail),
          category: cat ? String(cat) : null,
          amount,
          daily_balance: null,
          pending: Boolean(t.pending),
          transaction_id: t.transaction_id,
          pending_transaction_id: t.pending_transaction_id ?? null,
        })
      }

      deltas.push({ itemId: item.item_id, nextCursor: cursor, rows, removed })
    } catch (e: any) {
      console.error("plaid sync item failed", item.item_id, e?.message)
    }
  }

  const now = new Date().toISOString()
  const existing = await loadRegister()
  let fresh = 0
  let skipped = 0
  let updated = 0
  let removedMarked = 0
  let persisted = false
  const freshTxs: OutTx[] = []

  // Never advance Plaid cursors when the destination register could not
  // be read. A null result means missing/unavailable storage, not an empty
  // register. Advancing here would permanently skip the initial history.
  if (existing === null) {
    return NextResponse.json(
      { error: "register_unavailable", persisted: false, hint: "The bank register could not be read; no Plaid cursor was advanced. Restore register storage and retry." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }

  const merged = mergeIntoRegister(existing, deltas, now)
  fresh = merged.fresh
  skipped = merged.skipped
  updated = merged.updated
  removedMarked = merged.removed
  freshTxs.push(...merged.freshTxs)
  const changed = fresh + updated + removedMarked > 0
  persisted = changed ? await persistRegister(existing) : true
  if (!persisted) {
    return NextResponse.json(
      { error: "register_persist_failed", persisted: false, hint: "The bank register write was not confirmed; no Plaid cursor was advanced. Retry after storage recovers." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
  // Cursor writes are checked by updatePlaidCursor. If one fails, this
  // request fails closed; the already-persisted delta is safe to replay
  // because mergeIntoRegister is idempotent by transaction identity.
  for (const d of deltas) {
    if (d.nextCursor) await updatePlaidCursor(d.itemId, d.nextCursor)
  }

  const allAccounts = Array.from(acctByKey.values())
  let total = 0
  for (const a of allAccounts) {
    if (a.type === "depository" || !a.type) total += Number(a.current_balance) || 0
  }

  const live = (existing || [])
    .filter((t) => t?.status !== "ignored")
    .map((t): OutTx => ({
      date: String(t.date || "").slice(0, 10),
      bank_account: String(t.account || ""),
      detail: String(t.description || t.merchant || ""),
      category: t.category ? String(t.category) : null,
      amount: Number(t.amount) || 0,
      daily_balance: null,
      pending: t.pending === true || t.status === "pending",
      transaction_id: t.bankRef || t.id || undefined,
      pending_transaction_id: t.pending_transaction_id ?? null,
    }))
  const returned = (live.length > 0 ? live : freshTxs).sort((a, b) => String(b.date).localeCompare(String(a.date)))
  const freshSorted = [...freshTxs].sort((a, b) => String(b.date).localeCompare(String(a.date)))

  return NextResponse.json(
    {
      total_balance: Math.round(total * 100) / 100,
      accounts: allAccounts,
      transactions: returned,
      fresh: freshSorted,
      fresh_count: fresh,
      skipped_existing: skipped,
      updated,
      removed_marked: removedMarked,
      persisted,
      as_of: now,
      source: "plaid",
      items_synced: deltas.length,
      items_skipped_dup: items.length - uniqueItems.length,
    },
    { headers: { "Cache-Control": "no-store" } },
  )
}
