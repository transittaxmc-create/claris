// CREDIT — register of every credit account (Miguel, 2026-10-26).
//
// One place for cards, credit builders and tradeline subscriptions:
// what is owed, the due day, the frequency, a payoff plan (all at once,
// split in N months, or a fixed amount per month) and the schedule of
// payments through the end of the year and until the account is paid
// off. Overdue accounts are flagged with the date the payment was due.
//
// HONESTY RULE (Miguel: never hand-patch a feed value, never invent a
// number): balances and due days that no feed verifies are stored as
// null and shown as "not verified". The register starts EMPTY
// (Refresh Zero, 2026-12-02 — the old seeded accounts were removed);
// Miguel adds each account himself. When Miguel
// enters the real balance, the schedule becomes an exact payoff plan;
// until then the schedule shows EXPECTED payments estimated from the
// last bank payment, clearly marked as estimates.
//
// Data lives in localStorage as cache and rides the finance cloud blob
// (key is in FINANCE_CLOUD_KEYS) so it is backed up in Supabase like
// the rest of DINERO — never phone-only.

export type CreditFrequency = "monthly" | "weekly" | "biweekly"
export type PlanMode = "full" | "months" | "fixed"
export type AutopayMode = "unknown" | "off" | "minimum" | "full"

export type CreditAccount = {
  id: string
  name: string
  issuer: string
  kind: string
  /** Total owed. null = not verified yet (never invented). */
  balance: number | null
  /** Credit limit. null = unknown. */
  limit: number | null
  /** Due day of month (1–31) for monthly accounts. null = unknown. */
  dueDay: number | null
  frequency: CreditFrequency
  autopay: AutopayMode
  planMode: PlanMode
  /** When planMode = "months": split the balance in this many payments. */
  planMonths: number
  /** When planMode = "fixed": this amount per payment. */
  planFixed: number
  /** When planMode = "fixed" and the creditor set a PROGRAM (e.g. Mercury:
   * $22.86 × 6): exactly this many payments of planFixed, then it stops —
   * whatever balance remains after the program stays owed. null/absent =
   * the fixed amount repeats until the balance is paid off. */
  planPayments?: number | null
  /** Last payment seen (bank record) or recorded by hand. ISO date. */
  lastPaymentDate: string | null
  lastPaymentAmount: number | null
  /** Date the missed payment was due, when the account is late. ISO. */
  overdueSince: string | null
  /** Short flag shown on the card, e.g. "OVER LIMIT". */
  flag: string
  closed: boolean
  /** Evidence / source summary in plain words. */
  note: string
}

export type ScoreEntry = {
  id: string
  date: string // ISO
  bureau: string // TransUnion | Equifax | Experian
  score: number
  source: string // Credit Karma, Experian app, SmartCredit, SoFi Relay…
}

export type CreditDoc = { v: 1; accounts: CreditAccount[]; scores: ScoreEntry[] }

export const CREDIT_KEY = "claris_credit_accounts_v1"

export const money = (n: number) =>
  `$${(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100

export function todayLocal(): string {
  const d = new Date()
  const m = `${d.getMonth() + 1}`.padStart(2, "0")
  const day = `${d.getDate()}`.padStart(2, "0")
  return `${d.getFullYear()}-${m}-${day}`
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function newCreditAccount(name: string): CreditAccount {
  return {
    id: uid("credit"),
    name: name.trim() || "Credit account",
    issuer: "",
    kind: "Credit card",
    balance: null,
    limit: null,
    dueDay: null,
    frequency: "monthly",
    autopay: "unknown",
    planMode: "months",
    planMonths: 3,
    planFixed: 0,
    lastPaymentDate: null,
    lastPaymentAmount: null,
    overdueSince: null,
    flag: "",
    closed: false,
    note: "",
  }
}

export function newScoreEntry(): ScoreEntry {
  return { id: uid("score"), date: todayLocal(), bureau: "TransUnion", score: 0, source: "Credit Karma" }
}

/** Refresh Zero (Miguel, 2026-12-02): the 13 seeded credit accounts
 *  were removed — the register starts empty and Miguel adds his own. */
function seedDoc(): CreditDoc {
  return { v: 1, accounts: [], scores: [] }
}

export function loadCreditDoc(): CreditDoc {
  try {
    const raw = localStorage.getItem(CREDIT_KEY)
    if (!raw) {
      const doc = seedDoc()
      localStorage.setItem(CREDIT_KEY, JSON.stringify(doc))
      return doc
    }
    const p = JSON.parse(raw)
    if (p && Array.isArray(p.accounts)) {
      return { v: 1, accounts: p.accounts, scores: Array.isArray(p.scores) ? p.scores : [] }
    }
    return seedDoc()
  } catch {
    return seedDoc()
  }
}

export function saveCreditDoc(doc: CreditDoc) {
  try {
    localStorage.setItem(CREDIT_KEY, JSON.stringify(doc))
  } catch {}
}

// ---------------------------------------------------------------------------
// Schedule math — dates are local ISO (YYYY-MM-DD), no timezone surprises.
// ---------------------------------------------------------------------------

function parseISO(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map((x) => Number(x) || 0)
  return { y, m: m || 1, d: d || 1 }
}

function toISO(y: number, m: number, d: number): string {
  const dt = new Date(y, m - 1, d, 12, 0, 0)
  const mm = `${dt.getMonth() + 1}`.padStart(2, "0")
  const dd = `${dt.getDate()}`.padStart(2, "0")
  return `${dt.getFullYear()}-${mm}-${dd}`
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate()
}

function addDays(iso: string, days: number): string {
  const { y, m, d } = parseISO(iso)
  const dt = new Date(y, m - 1, d + days, 12, 0, 0)
  return toISO(dt.getFullYear(), dt.getMonth() + 1, dt.getDate())
}

function addMonthsClamped(iso: string, months: number, anchorDay?: number): string {
  const { y, m, d } = parseISO(iso)
  const day = anchorDay ?? d
  const total = y * 12 + (m - 1) + months
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return toISO(ny, nm, Math.min(day, daysInMonth(ny, nm)))
}

/** Step a date by the account frequency. */
function stepDate(iso: string, freq: CreditFrequency, anchorDay?: number): string {
  if (freq === "weekly") return addDays(iso, 7)
  if (freq === "biweekly") return addDays(iso, 14)
  return addMonthsClamped(iso, 1, anchorDay)
}

/**
 * First scheduled date for an account: the overdue date when the account
 * is late; otherwise the next occurrence of the due day (or the next
 * step from the last payment) on or after `from`.
 */
export function firstDueDate(acc: CreditAccount, fromISO: string): string | null {
  if (acc.overdueSince) return acc.overdueSince
  if (acc.dueDay && acc.frequency === "monthly") {
    const { y, m } = parseISO(fromISO)
    const thisMonth = toISO(y, m, Math.min(acc.dueDay, daysInMonth(y, m)))
    if (thisMonth >= fromISO) return thisMonth
    return addMonthsClamped(thisMonth, 1, acc.dueDay)
  }
  if (acc.lastPaymentDate) {
    let cur = acc.lastPaymentDate
    for (let i = 0; i < 60 && cur < fromISO; i++) cur = stepDate(cur, acc.frequency, acc.dueDay ?? undefined)
    return cur
  }
  if (acc.dueDay) return null
  return null
}

export type SchedPayment = {
  accountId: string
  accountName: string
  date: string
  amount: number
  /** plan = computed from a verified balance; expected = estimated from the last payment. */
  kind: "plan" | "expected"
  remainingAfter: number | null
  overdue: boolean
}

/** Installment amounts for a verified balance under the chosen plan. */
export function planAmounts(acc: CreditAccount): number[] {
  const bal = acc.balance
  if (bal == null || bal <= 0) return []
  if (acc.planMode === "full") return [r2(bal)]
  if (acc.planMode === "fixed") {
    const f = r2(acc.planFixed)
    if (f <= 0) return [r2(bal)]
    // Programa del acreedor: exactamente N pagos de `f` y se detiene,
    // aunque quede balance (ese resto se sigue debiendo tras el programa).
    const nProg = Math.floor(Number(acc.planPayments) || 0)
    if (nProg >= 1) return Array.from({ length: Math.min(nProg, 120) }, () => f)
    const out: number[] = []
    let rest = r2(bal)
    while (rest > 0.004 && out.length < 120) {
      const amt = r2(Math.min(f, rest))
      out.push(amt)
      rest = r2(rest - amt)
    }
    return out
  }
  const n = Math.max(1, Math.min(60, Math.floor(acc.planMonths) || 1))
  const base = r2(bal / n)
  const out: number[] = []
  let rest = r2(bal)
  for (let i = 0; i < n; i++) {
    const amt = i === n - 1 ? r2(rest) : base
    out.push(amt)
    rest = r2(rest - amt)
  }
  return out
}

export const YEAR_END = "2026-12-31"

/**
 * Payments for one account from `todayISO`: plan payments until the
 * balance is paid off (verified balance), or expected recurring payments
 * through the end of 2026 (unverified balance, estimated from the last
 * bank payment — clearly marked kind="expected").
 */
export function buildAccountSchedule(acc: CreditAccount, todayISO: string): SchedPayment[] {
  if (acc.closed) return []
  const out: SchedPayment[] = []
  const first = firstDueDate(acc, todayISO)
  if (!first) return []

  const amounts = planAmounts(acc)
  if (amounts.length > 0 && acc.balance != null) {
    let rest = r2(acc.balance)
    let date = first
    for (let i = 0; i < amounts.length; i++) {
      rest = r2(rest - amounts[i])
      out.push({
        accountId: acc.id,
        accountName: acc.name,
        date,
        amount: amounts[i],
        kind: "plan",
        remainingAfter: Math.max(0, rest),
        overdue: date < todayISO,
      })
      date = stepDate(date, acc.frequency, acc.dueDay ?? undefined)
    }
    return out
  }

  // Unverified balance: estimate the recurring payment from the last one.
  const est = acc.lastPaymentAmount
  if (est == null || est <= 0) return []
  let date = first
  for (let i = 0; i < 40 && date <= YEAR_END; i++) {
    out.push({
      accountId: acc.id,
      accountName: acc.name,
      date,
      amount: est,
      kind: "expected",
      remainingAfter: null,
      overdue: date < todayISO,
    })
    date = stepDate(date, acc.frequency, acc.dueDay ?? undefined)
  }
  return out
}

export function buildFullSchedule(accounts: CreditAccount[], todayISO: string): SchedPayment[] {
  const all = accounts.flatMap((a) => buildAccountSchedule(a, todayISO))
  return all.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.accountName.localeCompare(b.accountName)))
}

/** Days between an ISO date and today (positive = date is in the past). */
export function daysBetween(fromISO: string, toISO: string): number {
  const a = parseISO(fromISO)
  const b = parseISO(toISO)
  const da = new Date(a.y, a.m - 1, a.d, 12).getTime()
  const db = new Date(b.y, b.m - 1, b.d, 12).getTime()
  return Math.round((db - da) / 86400000)
}
