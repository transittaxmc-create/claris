/**
 * EL LIBRO — local data layer (formal book, ERPNext-modeled).
 *
 * Implements Dixie's data design (schema `ledger`) as a pure, framework-free
 * TypeScript module so the whole book runs LOCALLY today and the exact same
 * rules move to Supabase later (migration files live in supabase/migrations/,
 * prepared, NOT applied — Miguel applies them in the SQL Editor).
 *
 * Hard rules enforced here (design v2 §10):
 *  - Amounts are INTEGER CENTS. Debits = Credits or ZERO rows are written.
 *  - external_id is UNIQUE among live entries: identical resend = no-op,
 *    changed resend = rejection (corrections go through reissue, never update).
 *  - Posted entries are IMMUTABLE (deep-frozen): corrections only by
 *    reversal (§11) or reversal + reissue with `reissue_of` + reason.
 *  - Income is always GROSS; fees are expense lines in the SAME entry.
 *  - Name rule BEFORE any matching: a deposit in Miguel's / his companies'
 *    name is an INTERNAL TRANSFER, never income.
 *  - P&L lines REQUIRE a unit (transport / medical / tax).
 *  - USD only: non-USD items wait in "Revisión de moneda".
 *  - Drafts never touch the GL. Reports read ONLY the GL projection.
 */

export type Unit = "transport" | "medical" | "tax"
export type LineUnit = Unit | "none"
export type ScopePB = "business" | "personal"
export type RootType = "asset" | "liability" | "equity" | "income" | "expense"

export interface Account {
  id: string
  code: string
  name: string
  rootType: RootType
  accountType:
    | "bank" | "cash" | "accounts_receivable" | "accounts_payable" | "credit_card"
    | "tax" | "equity" | "owner_draws" | "payroll" | "temporary" | "income" | "expense"
  unit: LineUnit
  isGroup: boolean
  isContra?: boolean
  scheduleCLine?: string
  is1099Payable?: boolean
}

export interface JournalLine {
  accountId: string
  debit: number // cents, >= 0
  credit: number // cents, >= 0 — exactly one of debit/credit is > 0
  unit: LineUnit
  partyId?: string
  category?: string
  scope: ScopePB
}

export type VoucherType =
  | "journal_entry" | "sales_invoice" | "purchase_invoice" | "payment_entry"
  | "square_payout" | "square_fee" | "platform_day" | "adjustment"
  | "closing_entry" | "reversal" | "opening_balance" | "owner_draw"

export type EntryStatus = "draft" | "submitted"

export interface JournalEntry {
  id: string
  voucherNo: string
  voucherType: VoucherType
  postingDate: string // YYYY-MM-DD
  externalId: string
  externalSource: "copiloto_transport" | "copiloto_medical" | "copiloto_tax" | "square_webhook" | "bank_import" | "manual"
  status: EntryStatus
  narration: string
  lines: JournalLine[]
  totalDebit: number
  totalCredit: number
  isReversal: boolean
  reversalOfId?: string
  reversedById?: string
  reissueOfId?: string
  supersededById?: string
  reissueReason?: "enmendada" | "unidad_corregida" | "otro"
  createdBy: "Miguel" | "System"
  createdAt: string
}

export interface GLLine {
  entryId: string
  voucherNo: string
  postingDate: string
  externalId: string
  accountId: string
  rootType: RootType
  debit: number
  credit: number
  unit: LineUnit
  partyId?: string
  category?: string
  isReversal: boolean
}

export interface Period {
  id: string // YYYY-MM
  label: string
  status: "open" | "closed"
  closedAt?: string
  /** Immutable copy of the statements at close time (§5). */
  snapshot?: { income: number; expenses: number; profit: number; draws: number }
}

export type Confidence = "high" | "medium" | "low" | "none"

export interface InboxProposal {
  kind: "income" | "expense" | "transfer"
  unit: Unit
  category: string
  accountId: string // money account (bank/cash/card) the movement touches
  partyName: string
  destAccountId?: string // transfer only: destination money account (REQUIRED, != accountId)
  scope?: ScopePB // personal = owner draw, never a business expense
  feeCents?: number // income only: fee on its OWN line, same entry
}

export interface InboxItem {
  id: string
  externalId: string
  title: string
  dateISO: string
  amountCents: number // signed: + money in, − money out
  currency: string
  sourceLabel: string // "receipt photo", "card feed", "screenshot"…
  proposal: InboxProposal | null // null = cannot classify with confidence
  confidence: Confidence
  learnedRuleNote?: string
  status: "pending" | "approving" | "approved" | "discarded" | "duplicate" | "currency_review"
  needsUnit?: boolean // proposal exists but the unit is missing — approval blocked until picked
  duplicateOfExternalId?: string
  evidenceNote: string
}

export interface Receivable {
  id: string
  platform: string
  unit: Unit
  dateISO: string
  grossCents: number
  feeCents: number
  tollsCents: number
  status: "pending" | "posted" | "exception"
  note?: string
  entryId?: string
}

export interface PayablePayment {
  id: string
  dateISO: string
  amountCents: number
  method: string
  note: string
  /** Journal entry this payment posted (set by postPayablePayment). */
  entryId?: string
}

export interface Payable {
  id: string
  title: string
  unit: Unit
  /** Expense category the obligation belongs to (Vehicle, Tolls…) — the
   *  recognition entry debits expenseAccountFor(category). */
  category: string
  totalCents: number
  payments: PayablePayment[]
  note: string
}

export interface Party {
  id: string
  name: string
  legalName?: string
  tin?: string // "TIN pendiente" when absent
  roles: ("client" | "vendor")[]
  aliases: string[]
  neverMatch: string[]
  ownName: boolean // Miguel or one of his companies → name rule
}

export interface Map1099Row {
  id: string
  partyId: string
  year: number
  form: "1099-K" | "1099-NEC"
  countsInTotal: boolean
  status: "received" | "missing" | "overlap"
  linkedEntryIds: string[]
  /** What the form REPORTS (cents). The book side is computed from the
   *  journal entries of the party — the difference must be explained. */
  reportedCents?: number
  explanation?: string
}

export interface ReconPair {
  id: string
  accountId: string
  bankLabel: string
  bankAmountCents: number
  bankDateISO: string
  candidateLabel: string
  candidateEntryId?: string
  confidence: Confidence
  status: "proposed" | "confirmed" | "rejected"
}

export interface ReconException {
  id: string
  accountId: string
  label: string
  amountCents: number
  dateISO: string
  status: "open" | "documented"
  note?: string
}

export interface AuditEvent {
  id: string
  atISO: string
  who: "Miguel" | "System"
  action: string
  detail: string
  kind: "approval" | "posting" | "match" | "close" | "reversal" | "system"
}

export interface LearnedRule {
  id: string
  matchName: string // normalized counterparty name
  category: string
  unit: Unit
  accountId: string
}

export interface LedgerState {
  accounts: Account[]
  entries: JournalEntry[]
  periods: Period[]
  inbox: InboxItem[]
  receivables: Receivable[]
  payables: Payable[]
  parties: Party[]
  map1099: Map1099Row[]
  reconPairs: ReconPair[]
  reconExceptions: ReconException[]
  audit: AuditEvent[]
  rules: LearnedRule[]
  closedDays: string[] // YYYY-MM-DD already moved to Receivables
  seq: number
}

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

let uidCounter = 0
export function uid(prefix: string): string {
  uidCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}`
}

export function payloadHash(entry: {
  postingDate: string
  voucherType: VoucherType
  lines: JournalLine[]
  narration: string
}): string {
  const canon = JSON.stringify({
    d: entry.postingDate,
    t: entry.voucherType,
    n: entry.narration,
    l: entry.lines.map((l) => [l.accountId, l.debit, l.credit, l.unit, l.partyId ?? "", l.category ?? ""]),
  })
  let h = 5381
  for (let i = 0; i < canon.length; i++) h = ((h << 5) + h + canon.charCodeAt(i)) | 0
  return `h${(h >>> 0).toString(16)}`
}

/**
 * Deterministic external_id for a MANUAL entry (Dixie fix #4): derived
 * from the entry's own content hash — the same hash postEntry uses to
 * recognize a replay. Retrying or double-tapping the SAME manual entry
 * produces the SAME id, so the motor answers no-op instead of writing a
 * duplicate; a genuinely different entry hashes differently. (Before:
 * a random uid per attempt, so idempotency never applied to manual
 * capture and a retry duplicated the entry.)
 */
export function manualExternalId(draft: {
  postingDate: string
  voucherType: VoucherType
  lines: JournalLine[]
  narration: string
}, attemptId?: string): string {
  // §223 C6: the id is per ATTEMPT. A retry of the SAME attempt (double
  // tap / resend) reuses its attemptId and no-ops with an honest notice;
  // a genuinely second identical movement (two $40 fuel stops) is a new
  // attempt and posts — it is never silently discarded.
  const base = `MANUAL-${payloadHash(draft).toUpperCase()}`
  return attemptId ? `${base}-${attemptId}` : base
}

export function normalizeName(raw: string): string {
  return raw
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^(ZELLE FROM|ZELLE|SQ \*|ACH DEPOSIT|ACH|DEPOSIT|PAYMENT FROM)\s+/g, "")
    .replace(/\s+#?\d{3,}$/g, "")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Business-local date (America/New_York) as YYYY-MM-DD — NEVER the UTC
 * date (Dixie fix #5): after 19:00 EST the UTC date is already tomorrow,
 * and an entry dated tomorrow lands in the wrong day — or the wrong
 * month at a month boundary. Every "today" in the Book goes through here.
 */
export function localDateISO(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}`
}

/** Miguel's own names — the NAME RULE (§9.1). Runs before ALL matching. */
export const OWN_NAMES = [
  "MIGUEL CABRERA", "MIGUEL", "BRAKHA GROUP", "BRAKHA GROUP TAX SERVICES",
  "ISLAND CITY TRANSIT", "ISLAND CITY MOBILITY", "TRANSITTAX", "TRANSIT TAX",
]

/** Coined company tokens so distinctive that a whole-token hit is proof
 *  enough on its own (a person's first name is NEVER in this list). */
const OWN_DISTINCTIVE_TOKENS = ["TRANSITTAX"]

/**
 * Name rule, hardened (Dixie fix #6 — no loose `endsWith`): a name counts
 * as Miguel's ONLY when (a) it IS one of his full names exactly, (b) one
 * of his multi-word names appears as a CONTIGUOUS block of tokens
 * ("ISLAND CITY TRANSIT LLC" ✓), or (c) a distinctive coined token
 * ("TRANSITTAX") appears as a whole token. A lone first name matches
 * only as the whole name: "MARIA MIGUEL" and "MIGUEL ANGEL" are OTHER
 * people — their deposits are income, never internal transfers.
 */
export function isOwnName(rawName: string): boolean {
  const n = normalizeName(rawName)
  if (!n) return false
  const tokens = n.split(" ")
  if (OWN_DISTINCTIVE_TOKENS.some((t) => tokens.includes(t))) return true
  return OWN_NAMES.some((own) => {
    if (n === own) return true
    const ownTokens = own.split(" ")
    if (ownTokens.length < 2) return false // single-token own names match exactly only
    for (let i = 0; i + ownTokens.length <= tokens.length; i++) {
      if (ownTokens.every((t, j) => tokens[i + j] === t)) return true
    }
    return false
  })
}

/** A deposit/Zelle from another person or a platform/company = INCOME.
 *  From Miguel or his companies = INTERNAL TRANSFER, never income. */
export function classifyDeposit(payerName: string): "income" | "transfer" {
  return isOwnName(payerName) ? "transfer" : "income"
}

/* Fuzzy cascade (§9.3) — deterministic; phonetics out; embeddings rejected. */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1
  const la = a.length, lb = b.length
  if (!la || !lb) return 0
  const md = Math.floor(Math.max(la, lb) / 2) - 1
  const am = new Array(la).fill(false), bm = new Array(lb).fill(false)
  let m = 0
  for (let i = 0; i < la; i++) {
    const lo = Math.max(0, i - md), hi = Math.min(i + md + 1, lb)
    for (let j = lo; j < hi; j++) if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break }
  }
  if (!m) return 0
  let t = 0, k = 0
  for (let i = 0; i < la; i++) {
    if (!am[i]) continue
    while (!bm[k]) k++
    if (a[i] !== b[k]) t++
    k++
  }
  const jaro = (m / la + m / lb + (m - t / 2) / m) / 3
  let prefix = 0
  while (prefix < Math.min(4, la, lb) && a[prefix] === b[prefix]) prefix++
  return jaro + prefix * 0.1 * (1 - jaro)
}

export function tokenJaccard(a: string, b: string): number {
  const ta = new Set(a.split(" ").filter((w) => w.length >= 3))
  const tb = new Set(b.split(" ").filter((w) => w.length >= 3))
  if (!ta.size || !tb.size) return 0
  let inter = 0
  ta.forEach((w) => { if (tb.has(w)) inter++ })
  return inter / (ta.size + tb.size - inter)
}

export type MatchVerdict = "segura" | "parecida" | "ninguna"
export function nameMatch(feedName: string, partyName: string): MatchVerdict {
  const a = normalizeName(feedName), b = normalizeName(partyName)
  if (!a || !b) return "ninguna"
  if (a === b) return "segura"
  if ((a.includes(b) || b.includes(a)) && Math.min(a.length, b.length) >= 4) return "segura"
  const jw = jaroWinkler(a, b)
  if (jw >= 0.92) return "segura"
  if (jw >= 0.8) return "parecida"
  if (tokenJaccard(a, b) >= 0.6) return "parecida"
  const ta = a.split(" "), tb = b.split(" ")
  if (ta.some((w) => w.length >= 4 && tb.includes(w))) return "parecida"
  return "ninguna"
}

/* ------------------------------------------------------------------ */
/* Core: posting with Dixie's validation order (§10)                   */
/* ------------------------------------------------------------------ */

export type PostError =
  | "unbalanced" | "closed_period" | "missing_unit" | "group_account"
  | "duplicate_external_id" | "zero_amount" | "bad_line"

export interface PostResult {
  ok: boolean
  entry?: JournalEntry
  noop?: boolean // idempotent replay: same external_id + same payload
  error?: PostError
  message?: string
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === "object") {
    Object.values(obj as Record<string, unknown>).forEach(deepFreeze)
    Object.freeze(obj)
  }
  return obj
}

export function periodOf(dateISO: string): string {
  return dateISO.slice(0, 7)
}

export const BOOK_START_PERIOD = "2026-11"
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"]
export function periodLabel(periodId: string): string {
  const [y, m] = periodId.split("-").map(Number)
  return `${MONTH_NAMES[(m || 1) - 1]} ${y}`
}
function nextPeriodId(id: string): string {
  const [y, m] = id.split("-").map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`
}
/** §223 C1: periods exist automatically from Nov 2026 through the
 *  requested month (current/future). Jan 2027 can never reject an entry
 *  for a missing period again. Months before Nov 2026 stay out (the
 *  Book starts Nov 2026 — Miguel's default, not seeded backwards). */
export function ensurePeriods(state: LedgerState, throughPeriodId?: string): LedgerState {
  const target = throughPeriodId && throughPeriodId > periodOf(localDateISO()) ? throughPeriodId : periodOf(localDateISO())
  if (target < BOOK_START_PERIOD) return state
  const have = new Set(state.periods.map((p) => p.id))
  const add: Period[] = []
  let cur = BOOK_START_PERIOD
  while (cur <= target) {
    if (!have.has(cur)) add.push({ id: cur, label: periodLabel(cur), status: "open" })
    cur = nextPeriodId(cur)
  }
  if (!add.length) return state
  const periods = [...state.periods, ...add].sort((a, b) => a.id.localeCompare(b.id))
  return { ...state, periods }
}
export function isPeriodOpen(state: LedgerState, dateISO: string): boolean {
  const p = state.periods.find((x) => x.id === periodOf(dateISO))
  if (p) return p.status === "open"
  return periodOf(dateISO) >= BOOK_START_PERIOD // auto-created on post
}

/**
 * The period the Book is "in" right now (Dixie fix #9 — screens used to
 * hardcode "2026-11"): the period containing business-local today; if
 * that period does not exist yet, the latest OPEN period; last resort,
 * the latest period there is.
 */
export function currentPeriod(state: LedgerState): Period {
  const containing = state.periods.find((p) => p.id === periodOf(localDateISO()))
  if (containing) return containing
  const open = state.periods.filter((p) => p.status === "open").sort((a, b) => a.id.localeCompare(b.id))
  return open[open.length - 1] ?? state.periods[state.periods.length - 1]
}

function audit(state: LedgerState, who: "Miguel" | "System", action: string, detail: string, kind: AuditEvent["kind"]): void {
  state.audit.unshift({
    id: uid("aud"), atISO: new Date().toISOString(), who, action, detail, kind,
  })
}

export function logAudit(state: LedgerState, who: "Miguel" | "System", action: string, detail: string, kind: AuditEvent["kind"]): LedgerState {
  const next = { ...state, audit: [...state.audit] }
  audit(next, who, action, detail, kind)
  return next
}

export interface EntryDraft {
  voucherType: VoucherType
  postingDate: string
  externalId: string
  externalSource: JournalEntry["externalSource"]
  narration: string
  lines: JournalLine[]
  createdBy?: "Miguel" | "System"
  isReversal?: boolean
  reversalOfId?: string
  reissueOfId?: string
  reissueReason?: JournalEntry["reissueReason"]
}

/**
 * Submit an entry. Validation order (Dixie §): balance → period open →
 * unit on P&L lines → movement accounts only → external_id unique.
 * ANY rejection writes ZERO rows (the state is returned untouched) and the
 * attempt is logged in the audit (on the returned state's log via `logAudit`
 * by the caller when state must stay pure — here we log into a copy only on
 * success paths; rejections return `error` and the CALLER logs the attempt).
 */
export function postEntry(stateIn: LedgerState, draft: EntryDraft): { state: LedgerState; result: PostResult } {
  const state = ensurePeriods(stateIn, periodOf(draft.postingDate))
  const fail = (error: PostError, message: string): { state: LedgerState; result: PostResult } => ({
    state,
    result: { ok: false, error, message },
  })

  // Idempotency FIRST among live entries (validation 19): same external_id.
  const existing = state.entries.find((e) => e.externalId === draft.externalId && e.status === "submitted")
  if (existing) {
    const same = payloadHash(existing) === payloadHash(draft)
    if (same) {
      const logged = logAudit(state, "System", "Idempotent replay", `${draft.externalId} re-sent with identical payload — no-op, nothing duplicated`, "system")
      return { state: logged, result: { ok: true, noop: true, entry: existing } }
    }
    return fail("duplicate_external_id", `External ID ${draft.externalId} already exists with different data. A correction goes through reissue — never an update.`)
  }

  // (1) Balance — in integer cents, exact.
  let td = 0, tc = 0
  for (const l of draft.lines) {
    if (l.debit < 0 || l.credit < 0 || (l.debit > 0 && l.credit > 0)) {
      return fail("bad_line", "Each line carries a debit XOR a credit, never both, never negative.")
    }
    if (l.debit === 0 && l.credit === 0) return fail("zero_amount", "A line with $0.00 cannot post.")
    td += l.debit; tc += l.credit
  }
  if (td !== tc || td === 0) return fail("unbalanced", `Debits ${td} ≠ Credits ${tc}. Zero rows written.`)

  // (2) Period open.
  if (!isPeriodOpen(state, draft.postingDate)) {
    return fail("closed_period", `Period ${periodOf(draft.postingDate)} is closed or does not exist. Post in the open month with a reference — zero rows written.`)
  }

  // (3) Unit required on P&L lines (except closing entries).
  if (draft.voucherType !== "closing_entry") {
    for (const l of draft.lines) {
      const acc = state.accounts.find((a) => a.id === l.accountId)
      if (acc && (acc.rootType === "income" || acc.rootType === "expense") && l.unit === "none") {
        return fail("missing_unit", `Line on ${acc.name} has no unit. A movement with no unit never posts.`)
      }
    }
  }

  // (3b) §223 C5: a transfer whose debit and credit hit the SAME single
  // account moves nothing — reject it in the motor, never post net $0.
  const debitAccs = new Set(draft.lines.filter((l) => l.debit > 0).map((l) => l.accountId))
  const creditAccs = new Set(draft.lines.filter((l) => l.credit > 0).map((l) => l.accountId))
  if (debitAccs.size === 1 && creditAccs.size === 1 && [...debitAccs][0] === [...creditAccs][0]) {
    return fail("bad_line", "Origin and destination are the same account — a transfer must move money to a DIFFERENT account. Zero rows written.")
  }

  // (4) Movement accounts only (group accounts take NO entries).
  for (const l of draft.lines) {
    const acc = state.accounts.find((a) => a.id === l.accountId)
    if (!acc) return fail("bad_line", `Unknown account ${l.accountId}.`)
    if (acc.isGroup) return fail("group_account", `${acc.name} is a group account — it takes no entries.`)
  }

  const seq = state.seq + 1
  const entry: JournalEntry = {
    id: uid("je"),
    voucherNo: `JE-${draft.postingDate.slice(0, 4)}-${String(seq).padStart(6, "0")}`,
    voucherType: draft.voucherType,
    postingDate: draft.postingDate,
    externalId: draft.externalId,
    externalSource: draft.externalSource,
    status: "submitted",
    narration: draft.narration,
    lines: draft.lines.map((l) => ({ ...l })),
    totalDebit: td,
    totalCredit: tc,
    isReversal: !!draft.isReversal,
    reversalOfId: draft.reversalOfId,
    reissueOfId: draft.reissueOfId,
    reissueReason: draft.reissueReason,
    createdBy: draft.createdBy ?? "Miguel",
    createdAt: new Date().toISOString(),
  }
  deepFreeze(entry) // posted entries are IMMUTABLE at the layer level (§10.8)
  const next: LedgerState = { ...state, entries: [entry, ...state.entries], seq }
  audit(next, entry.createdBy, "Entry posted", `${entry.voucherNo} · ${entry.narration} · $${(td / 100).toFixed(2)} · ${entry.externalId}`, "posting")
  return { state: next, result: { ok: true, entry } }
}

/** Attempt to mutate a posted entry — MUST fail (§10.8 / Dixie case 6). */
export function mutatePostedLine(state: LedgerState, entryId: string, lineIdx: number, debit: number): never {
  const e = state.entries.find((x) => x.id === entryId)
  if (!e) throw new Error("Entry not found")
  if (e.status === "submitted") {
    throw new Error("Posted entries are immutable. Correct with a reversal or a reissue — never an edit.")
  }
  void lineIdx; void debit
  throw new Error("Drafts are edited through the draft API, not here.")
}

/** Total already reversed of an entry (sum of its reversal entries). */
export function reversedAmountOf(state: LedgerState, entryId: string): number {
  return state.entries
    .filter((e) => e.reversalOfId === entryId && e.status === "submitted")
    .reduce((sum, e) => sum + e.totalDebit, 0)
}

/**
 * Reversal (§11) — full or PARTIAL. Mirrors Debe/Haber scaled to the
 * amount, links both ways, the original stays visible and is only
 * marked fully reversed when the cumulative reversals reach its total.
 * A reversal never lands in a closed month: the caller passes a date in
 * the open month (the UI passes today).
 */
export function reverseEntryAmount(
  state: LedgerState,
  entryId: string,
  amountCents: number,
  dateISO: string,
  reason: string,
): { state: LedgerState; result: PostResult } {
  const orig = state.entries.find((e) => e.id === entryId)
  if (!orig || orig.status !== "submitted") return { state, result: { ok: false, error: "bad_line", message: "Entry not found or not posted." } }
  if (orig.isReversal) return { state, result: { ok: false, error: "bad_line", message: "A reversal cannot be reversed — post a new entry instead." } }
  const already = reversedAmountOf(state, entryId)
  const remaining = orig.totalDebit - already
  if (remaining <= 0) return { state, result: { ok: false, error: "bad_line", message: "This entry is already fully reversed." } }
  if (amountCents <= 0 || amountCents > remaining) {
    return { state, result: { ok: false, error: "bad_line", message: `Type an amount up to the remaining $${(remaining / 100).toFixed(2)}.` } }
  }
  const ratio = amountCents / orig.totalDebit
  const lines = orig.lines.map((l) => ({
    ...l,
    debit: Math.round(l.credit * ratio),
    credit: Math.round(l.debit * ratio),
  }))
  // Rounding fix: each side must sum EXACTLY to amountCents (largest line absorbs).
  for (const side of ["debit", "credit"] as const) {
    const sum = lines.reduce((a, l) => a + l[side], 0)
    const delta = amountCents - sum
    if (delta !== 0) {
      const idx = lines.reduce((best, l, i) => (l[side] > lines[best][side] ? i : best), 0)
      lines[idx][side] += delta
    }
  }
  const { state: s1, result } = postEntry(state, {
    voucherType: "reversal",
    postingDate: dateISO,
    externalId: `${orig.externalId}-REV${countReversals(state, orig.id) + 1}`,
    externalSource: orig.externalSource,
    narration: `Reversal of — ${orig.narration}`,
    lines,
    isReversal: true,
    reversalOfId: orig.id,
  })
  if (!result.ok || !result.entry) return { state: s1, result }
  const fullyReversed = already + amountCents >= orig.totalDebit
  const entries = fullyReversed
    ? s1.entries.map((e) => (e.id === orig.id ? { ...e, reversedById: result.entry!.id } : e))
    : s1.entries
  const next = { ...s1, entries }
  audit(next, "Miguel", amountCents >= remaining ? "Entry reversed" : "Entry partially reversed",
    `${orig.voucherNo} · ${orig.narration} · $${(amountCents / 100).toFixed(2)} of $${(orig.totalDebit / 100).toFixed(2)} · ${reason} · reversal ${result.entry.voucherNo} created and linked`, "reversal")
  return { state: next, result }
}

/** Full reversal (§11): reverses whatever is left of the entry. */
export function reverseEntry(state: LedgerState, entryId: string, dateISO: string, reason: string): { state: LedgerState; result: PostResult } {
  const orig = state.entries.find((e) => e.id === entryId)
  if (!orig || orig.status !== "submitted") return { state, result: { ok: false, error: "bad_line", message: "Entry not found or not posted." } }
  const remaining = orig.totalDebit - reversedAmountOf(state, entryId)
  return reverseEntryAmount(state, entryId, remaining, dateISO, reason)
}

function countReversals(state: LedgerState, entryId: string): number {
  return state.entries.filter((e) => e.reversalOfId === entryId).length
}

/** Reissue (§11): reversal + new entry with reissue_of + reason. Net = the new entry. */
export function reissueEntry(
  state: LedgerState,
  entryId: string,
  corrected: EntryDraft,
  reason: "enmendada" | "unidad_corregida" | "otro",
  dateISO: string,
): { state: LedgerState; result: PostResult } {
  const orig = state.entries.find((e) => e.id === entryId)
  if (!orig) return { state, result: { ok: false, error: "bad_line", message: "Entry not found." } }
  // §223 C4 ATOMIC: simulate reversal + replacement first. If the
  // replacement cannot post, the ORIGINAL state returns untouched —
  // a reissue can never delete the entry it was correcting.
  const rev = reverseEntry(state, entryId, dateISO, `Reissue (${reason})`)
  if (!rev.result.ok) return { state, result: rev.result }
  const correctedDate = isPeriodOpen(rev.state, corrected.postingDate) ? corrected.postingDate : dateISO
  const posted = postEntry(rev.state, {
    ...corrected,
    postingDate: correctedDate,
    externalId: `${orig.externalId}-AMD${countAmendments(rev.state, orig.id) + 1}`,
    reissueOfId: orig.id,
    reissueReason: reason,
  })
  if (!posted.result.ok || !posted.result.entry) return { state, result: posted.result }
  const entries = posted.state.entries.map((e) => (e.id === orig.id ? { ...e, supersededById: posted.result.entry!.id } : e))
  const next = { ...posted.state, entries }
  audit(next, "Miguel", "Entry reissued", `${orig.voucherNo} superseded by ${posted.result.entry.voucherNo} · reason: ${reason}`, "reversal")
  return { state: next, result: posted.result }
}

function countAmendments(state: LedgerState, entryId: string): number {
  return state.entries.filter((e) => e.reissueOfId === entryId).length
}

/** §223 C4: corrected lines are the ORIGINAL lines scaled to the new
 *  amount (and unit) — an owner draw stays an owner draw, income keeps
 *  its fee line, nothing is rebuilt by type into "Other". */
export function scaleEntryLines(orig: JournalEntry, amountCents: number, unit?: Unit): JournalLine[] {
  const ratio = orig.totalDebit > 0 ? amountCents / orig.totalDebit : 0
  const lines = orig.lines.map((l) => ({
    ...l,
    debit: Math.round(l.debit * ratio),
    credit: Math.round(l.credit * ratio),
    unit: unit && l.unit !== "none" ? unit : l.unit,
  }))
  for (const side of ["debit", "credit"] as const) {
    const sum = lines.reduce((a, l) => a + l[side], 0)
    const delta = amountCents - sum
    if (delta !== 0) {
      const idx = lines.reduce((best, l, i) => (l[side] > lines[best][side] ? i : best), 0)
      lines[idx][side] += delta
    }
  }
  return lines.filter((l) => l.debit > 0 || l.credit > 0)
}

/* ------------------------------------------------------------------ */
/* GL projection — the ONLY thing reports read                         */
/* ------------------------------------------------------------------ */

export function glLines(state: LedgerState): GLLine[] {
  const out: GLLine[] = []
  for (const e of state.entries) {
    if (e.status !== "submitted") continue
    for (const l of e.lines) {
      const acc = state.accounts.find((a) => a.id === l.accountId)
      if (!acc) continue
      out.push({
        entryId: e.id, voucherNo: e.voucherNo, postingDate: e.postingDate,
        externalId: e.externalId, accountId: l.accountId, rootType: acc.rootType,
        debit: l.debit, credit: l.credit, unit: l.unit, partyId: l.partyId,
        category: l.category, isReversal: e.isReversal,
      })
    }
  }
  return out
}

export function accountBalance(state: LedgerState, accountId: string, asOf?: string): number {
  // Signed in the account's natural direction: assets/expenses debit-positive,
  // liabilities/equity/income credit-positive (display sign handled by caller).
  let bal = 0
  for (const g of glLines(state)) {
    if (g.accountId !== accountId) continue
    if (asOf && g.postingDate > asOf) continue
    bal += g.debit - g.credit
  }
  return bal
}

export interface TrialBalanceRow { accountId: string; code: string; name: string; rootType: RootType; debit: number; credit: number }
export function trialBalance(state: LedgerState, periodId?: string): { rows: TrialBalanceRow[]; totalDebit: number; totalCredit: number; balanced: boolean } {
  const byAcc = new Map<string, { debit: number; credit: number }>()
  for (const g of glLines(state)) {
    if (periodId && periodOf(g.postingDate) > periodId) continue // cumulative balance AS OF period end (§223 A9)
    const cur = byAcc.get(g.accountId) ?? { debit: 0, credit: 0 }
    cur.debit += g.debit; cur.credit += g.credit
    byAcc.set(g.accountId, cur)
  }
  const rows: TrialBalanceRow[] = []
  let td = 0, tc = 0
  for (const acc of state.accounts) {
    const v = byAcc.get(acc.id)
    if (!v || (v.debit === 0 && v.credit === 0)) continue
    const net = v.debit - v.credit
    const row: TrialBalanceRow = {
      accountId: acc.id, code: acc.code, name: acc.name, rootType: acc.rootType,
      debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0,
    }
    td += row.debit; tc += row.credit
    rows.push(row)
  }
  rows.sort((a, b) => a.code.localeCompare(b.code))
  return { rows, totalDebit: td, totalCredit: tc, balanced: td === tc }
}

export interface PLResult {
  income: number; fees: number; expensesByCategory: Map<string, number>
  totalExpenses: number; profit: number
}
export function profitAndLoss(state: LedgerState, unit: Unit | "all", periodId?: string): PLResult {
  let income = 0, fees = 0
  const byCat = new Map<string, number>()
  for (const g of glLines(state)) {
    if (periodId && periodOf(g.postingDate) !== periodId) continue
    if (unit !== "all" && g.unit !== unit) continue
    if (g.rootType === "income") income += g.credit - g.debit
    if (g.rootType === "expense") {
      const amt = g.debit - g.credit
      const cat = g.category ?? "Other"
      if (cat === "Fees & commissions") fees += amt
      else byCat.set(cat, (byCat.get(cat) ?? 0) + amt)
    }
  }
  let other = 0
  byCat.forEach((v) => { other += v })
  const totalExpenses = fees + other
  return { income, fees, expensesByCategory: byCat, totalExpenses, profit: income - totalExpenses }
}

export function ownerDrawsTotal(state: LedgerState, periodId?: string, unit?: Unit | "all"): number {
  let total = 0
  for (const g of glLines(state)) {
    if (periodId && periodOf(g.postingDate) !== periodId) continue
    if (unit && unit !== "all" && g.unit !== unit) continue
    const acc = state.accounts.find((a) => a.id === g.accountId)
    if (acc?.accountType === "owner_draws") total += g.debit - g.credit
  }
  return total
}

/** §223 A6: full-year P&L (Fiscal is a YEAR, never December in disguise). */
export function profitAndLossYear(state: LedgerState, unit: Unit | "all", year: number): PLResult {
  let income = 0, fees = 0
  const byCat = new Map<string, number>()
  for (const g of glLines(state)) {
    if (!g.postingDate.startsWith(`${year}-`)) continue
    if (unit !== "all" && g.unit !== unit) continue
    if (g.rootType === "income") income += g.credit - g.debit
    if (g.rootType === "expense") {
      const amt = g.debit - g.credit
      const cat = g.category ?? "Other"
      if (cat === "Fees & commissions") fees += amt
      else byCat.set(cat, (byCat.get(cat) ?? 0) + amt)
    }
  }
  let other = 0
  byCat.forEach((v) => { other += v })
  const totalExpenses = fees + other
  return { income, fees, expensesByCategory: byCat, totalExpenses, profit: income - totalExpenses }
}

export interface BalanceSheet {
  assets: number; liabilities: number; opening: number
  accumulatedProfit: number; draws: number; equity: number
  liabilitiesPlusEquity: number; difference: number; balanced: boolean
}
/** §223 C7: real balance — accumulated profit of ALL months reaches
 *  equity; Liabilities+Equity is COMPUTED, ✓ only when it truly ties. */
export function balanceSheet(state: LedgerState): BalanceSheet {
  let assets = 0, liabilities = 0, opening = 0
  for (const g of glLines(state)) {
    const acc = state.accounts.find((a) => a.id === g.accountId)
    if (!acc) continue
    if (acc.rootType === "asset") assets += g.debit - g.credit
    if (acc.rootType === "liability") liabilities += g.credit - g.debit
    if (acc.id === ACC.ownerCapital || acc.id === ACC.retained) opening += g.credit - g.debit
  }
  const accumulatedProfit = profitAndLoss(state, "all").profit
  const draws = ownerDrawsTotal(state)
  const equity = opening + accumulatedProfit - draws
  const liabilitiesPlusEquity = liabilities + equity
  const difference = assets - liabilitiesPlusEquity
  return { assets, liabilities, opening, accumulatedProfit, draws, equity, liabilitiesPlusEquity, difference, balanced: difference === 0 }
}

/** §223 A1/A9: cash In/Out/Net for ONE period, reversals netted by
 *  their own lines, internal transfers kept separate. */
export function cashFlow(state: LedgerState, periodId?: string): { inn: number; out: number; transfers: number; net: number } {
  let inn = 0, out = 0, transfers = 0
  for (const e of state.entries) {
    if (e.status !== "submitted") continue
    if (periodId && periodOf(e.postingDate) !== periodId) continue
    const isTransfer = e.lines.some((l) => l.accountId === ACC.bridge)
      || (e.lines.every((l) => ["bank", "cash"].includes(state.accounts.find((a) => a.id === l.accountId)?.accountType ?? "")) && e.lines.length >= 2)
    for (const l of e.lines) {
      const acc = state.accounts.find((a) => a.id === l.accountId)
      if (!acc || (acc.accountType !== "bank" && acc.accountType !== "cash")) continue
      if (isTransfer) transfers += Math.max(l.debit, l.credit) / 2
      else { inn += l.debit; out += l.credit }
    }
  }
  return { inn, out, transfers, net: inn - out }
}

/* ------------------------------------------------------------------ */
/* Entry builders — the flows                                          */
/* ------------------------------------------------------------------ */

export const ACC = {
  cash: "acc-cash",
  citibank: "acc-citibank",
  paypal: "acc-paypal",
  bizChecking: "acc-bizchecking",
  brakhaChecking: "acc-brakha",
  visa: "acc-visa",
  amex: "acc-amex",
  bridge: "acc-bridge",
  ownerDraws: "acc-draws",
  ownerCapital: "acc-capital",
  retained: "acc-retained",
  salesTax: "acc-salestax",
  accountsPayable: "acc-ap",
  incomeTransport: "acc-inc-transport",
  incomeMedical: "acc-inc-medical",
  incomeTax: "acc-inc-tax",
  fees: "acc-fees",
  medicalCost: "acc-medcost",
} as const

export function incomeAccountFor(unit: Unit): string {
  return unit === "transport" ? ACC.incomeTransport : unit === "medical" ? ACC.incomeMedical : ACC.incomeTax
}

export function expenseAccountFor(category: string): string {
  const map: Record<string, string> = {
    "Fees & commissions": ACC.fees,
    "Medical service cost": ACC.medicalCost,
    Fuel: "acc-fuel", Tolls: "acc-tolls", GPS: "acc-gps", Equipment: "acc-equipment",
    Repair: "acc-repair", Maintenance: "acc-maintenance", "Oil change": "acc-oil",
    "Software & office": "acc-software", Vehicle: "acc-vehicle",
    "Interest & financial charges": "acc-interest", "Reconciliation differences": "acc-recondiff",
  }
  return map[category] ?? "acc-other"
}

/** Simple-mode builder: type + unit + amount + account (+ optional fee). */
export function buildSimpleEntry(p: {
  kind: "income" | "expense" | "transfer"
  unit: Unit
  toUnit?: Unit
  amountCents: number
  accountId: string
  destAccountId?: string
  category: string
  partyId?: string
  feeCents?: number
}): JournalLine[] {
  const { kind, unit, amountCents, accountId, category } = p
  if (kind === "expense") {
    return [
      { accountId: expenseAccountFor(category), debit: amountCents, credit: 0, unit, category, scope: "business", partyId: p.partyId },
      { accountId, debit: 0, credit: amountCents, unit, scope: "business" },
    ]
  }
  if (kind === "income") {
    const fee = p.feeCents ?? 0
    if (fee > 0 && fee < amountCents) {
      // Dixie case 2: ONE entry — bank net + fee expense = GROSS income.
      return [
        { accountId, debit: amountCents - fee, credit: 0, unit, scope: "business" },
        { accountId: ACC.fees, debit: fee, credit: 0, unit, category: "Fees & commissions", scope: "business", partyId: p.partyId },
        { accountId: incomeAccountFor(unit), debit: 0, credit: amountCents, unit, scope: "business", partyId: p.partyId },
      ]
    }
    return [
      { accountId, debit: amountCents, credit: 0, unit, scope: "business" },
      { accountId: incomeAccountFor(unit), debit: 0, credit: amountCents, unit, scope: "business", partyId: p.partyId },
    ]
  }
  // transfer
  const toUnit = p.toUnit ?? unit
  const dest = p.destAccountId ?? ""
  if (!dest || dest === accountId) throw new Error("Transfer needs a destination account different from the origin.")
  if (toUnit !== unit) {
    // Dixie case 9 (recommended): 4 lines through the bridge account 1999.
    return [
      { accountId: ACC.bridge, debit: amountCents, credit: 0, unit, scope: "business" },
      { accountId, debit: 0, credit: amountCents, unit, scope: "business" },
      { accountId: dest, debit: amountCents, credit: 0, unit: toUnit, scope: "business" },
      { accountId: ACC.bridge, debit: 0, credit: amountCents, unit: toUnit, scope: "business" },
    ]
  }
  return [
    { accountId: dest, debit: amountCents, credit: 0, unit, scope: "business" },
    { accountId, debit: 0, credit: amountCents, unit, scope: "business" },
  ]
}

/** Day close → receivable. NO GL entry: only squared data enters the Register. */
export function closeDayToReceivables(
  state: LedgerState,
  dateISO: string,
  days: { platform: string; unit: Unit; grossCents: number; feeCents: number; tollsCents: number }[],
): LedgerState {
  if (state.closedDays.includes(dateISO)) return state
  const receivables: Receivable[] = days.map((d) => ({
    id: uid("ar"), platform: d.platform, unit: d.unit, dateISO,
    grossCents: d.grossCents, feeCents: d.feeCents, tollsCents: d.tollsCents, status: "pending",
  }))
  const next: LedgerState = {
    ...state,
    receivables: [...receivables, ...state.receivables],
    closedDays: [...state.closedDays, dateISO],
  }
  const total = days.reduce((s, d) => s + d.grossCents, 0)
  audit(next, "Miguel", "Day closed", `${dateISO} moved to Receivables by platform · $${(total / 100).toFixed(2)} · nothing posts to the Register until the bank pays and it matches`, "close")
  return next
}

/**
 * §144 — Adjust a PENDING receivable before it reaches the Book
 * (Miguel's rule: before the Libro everything is editable; inside
 * the Libro, correction is by counter-entry). When the bank deposit
 * does not march with the receivable, the adjustment is made HERE,
 * in the receivable itself, specifying why — never by forcing the
 * match and never by touching a posted entry.
 */
export function adjustReceivable(
  state: LedgerState,
  receivableId: string,
  patch: { grossCents?: number; feeCents?: number; reason: string },
): { state: LedgerState; result: PostResult } {
  const r = state.receivables.find((x) => x.id === receivableId)
  if (!r || r.status !== "pending") return { state, result: { ok: false, error: "bad_line", message: "Only a pending receivable can be adjusted — once posted, the Book corrects by counter-entry." } }
  const reason = String(patch.reason || "").trim()
  if (!reason) return { state, result: { ok: false, error: "bad_line", message: "Write why the receivable is being adjusted." } }
  const grossCents = patch.grossCents ?? r.grossCents
  const feeCents = patch.feeCents ?? r.feeCents
  if (!Number.isInteger(grossCents) || grossCents <= 0 || !Number.isInteger(feeCents) || feeCents < 0 || feeCents >= grossCents) {
    return { state, result: { ok: false, error: "bad_line", message: "Gross must be positive and the fee smaller than the gross." } }
  }
  const note = `Adjusted: gross $${(r.grossCents / 100).toFixed(2)} → $${(grossCents / 100).toFixed(2)}, fee $${(r.feeCents / 100).toFixed(2)} → $${(feeCents / 100).toFixed(2)} — ${reason}`
  const receivables = state.receivables.map((x) => (x.id === r.id ? { ...x, grossCents, feeCents, note } : x))
  const next = { ...state, receivables }
  audit(next, "Miguel", "Receivable adjusted", `${r.platform} · ${r.dateISO} · ${note}`, "match")
  return { state: next, result: { ok: true } }
}

/** Bank deposit matches a receivable → COBRADO → ONE gross entry in the Register.
 *  §144: when the deposit amount is given it MUST equal gross − fee to
 *  the cent; if it does not march, nothing posts and the difference is
 *  named — the fix is adjustReceivable with its reason, then match. */
export function matchReceivable(
  state: LedgerState,
  receivableId: string,
  depositAccountId: string,
  depositDateISO: string,
  depositCents?: number,
): { state: LedgerState; result: PostResult } {
  const r = state.receivables.find((x) => x.id === receivableId)
  if (!r || r.status !== "pending") return { state, result: { ok: false, error: "bad_line", message: "Receivable not pending." } }
  if (depositCents != null) {
    const expected = r.grossCents - r.feeCents
    if (!Number.isInteger(depositCents) || depositCents !== expected) {
      const diff = (depositCents - expected) / 100
      return { state, result: { ok: false, error: "bad_line", message: `Deposit $${(depositCents / 100).toFixed(2)} does not march with ${r.platform} ${r.dateISO}: expected net $${(expected / 100).toFixed(2)} (gross $${(r.grossCents / 100).toFixed(2)} − fee $${(r.feeCents / 100).toFixed(2)}), difference ${diff >= 0 ? "+" : "−"}$${Math.abs(diff).toFixed(2)}. Nothing posted — adjust the receivable with the reason, then match.` } }
    }
  }
  const posted = postEntry(state, {
    voucherType: "platform_day",
    postingDate: depositDateISO,
    externalId: `${r.platform.toUpperCase().replace(/[^A-Z0-9]+/g, "")}-DAY-${r.dateISO.replace(/-/g, "")}`,
    externalSource: r.unit === "medical" ? "copiloto_medical" : "copiloto_transport",
    narration: `${r.platform} — day total · ${r.dateISO} (gross)`,
    lines: buildSimpleEntry({
      kind: "income", unit: r.unit, amountCents: r.grossCents,
      accountId: depositAccountId, category: "Platform income", feeCents: r.feeCents,
    }),
  })
  if (!posted.result.ok || !posted.result.entry) return posted
  const receivables = posted.state.receivables.map((x) =>
    x.id === r.id ? { ...x, status: "posted" as const, entryId: posted.result.entry!.id } : x,
  )
  const next = { ...posted.state, receivables }
  audit(next, "Miguel", "Receivable collected", `${r.platform} · ${r.dateISO} · bank deposit matched → PAID → posted gross $${(r.grossCents / 100).toFixed(2)} with the fee on its own line`, "match")
  return { state: next, result: posted.result }
}

/** Where a platform/company deposit lands, by unit — the standing rule
 *  until per-platform configuration arrives at integration (Dixie fix #9:
 *  the Accounts screen used to match EVERY receivable into PayPal). */
export function defaultDepositAccountId(unit: Unit): string {
  return unit === "medical" ? ACC.bizChecking : ACC.paypal
}

/** Money account a payable payment leaves from, by its method label. */
export function moneyAccountForMethod(method: string): string {
  const m = method.toLowerCase()
  if (m.includes("cash")) return ACC.cash
  if (m.includes("paypal")) return ACC.paypal
  if (m.includes("brakha")) return ACC.brakhaChecking
  if (m.includes("7780") || m.includes("business checking")) return ACC.bizChecking
  if (m.includes("visa")) return ACC.visa
  if (m.includes("amex")) return ACC.amex
  return ACC.citibank // card / bank transfer default: Citibank ·2144, the main account
}

export function payablePaymentExternalId(payableId: string, paymentId: string): string {
  return `AP-PAY-${payableId}-${paymentId}`
}

/**
 * Dixie fix #1 (the absolute blocker): a payable payment MUST create its
 * journal entry — before, addPayablePayment only wrote the tracker and
 * the money "left" on screen without ever touching the ledger.
 *
 * Two postings, both through the validated postEntry, both idempotent
 * by deterministic external_id:
 *  1. RECOGNITION (once per payable, external_id AP-OPEN-<payable>):
 *     D Expense (the payable's category) / C Accounts Payable — the
 *     obligation enters the books at its full total.
 *  2. Each recorded payment (external_id AP-PAY-<payable>-<payment>):
 *     D Accounts Payable / C money account (from the payment's method).
 * Payments recorded earlier without an entry (the seed's first CB
 * payment) are posted too, so the Accounts Payable balance ALWAYS ties
 * to the tracker: AP balance = total − payments, to the cent. Re-running
 * this for the same payments is a no-op — nothing duplicates.
 */
export function postPayablePayment(
  state: LedgerState,
  payableId: string,
): { state: LedgerState; result: PostResult } {
  const payable = state.payables.find((p) => p.id === payableId)
  if (!payable) return { state, result: { ok: false, error: "bad_line", message: "Payable not found." } }
  if (payable.payments.length === 0) return { state, result: { ok: true, noop: true } }

  let s = state
  // (1) Recognition — once.
  const recogId = `AP-OPEN-${payable.id}`
  if (!s.entries.some((e) => e.externalId === recogId && e.status === "submitted")) {
    const firstDate = payable.payments.map((p) => p.dateISO).sort()[0]
    const r = postEntry(s, {
      voucherType: "purchase_invoice",
      postingDate: firstDate,
      externalId: recogId,
      externalSource: "manual",
      narration: `Payable recognized — ${payable.title}`,
      lines: [
        { accountId: expenseAccountFor(payable.category), debit: payable.totalCents, credit: 0, unit: payable.unit, category: payable.category, scope: "business" },
        { accountId: ACC.accountsPayable, debit: 0, credit: payable.totalCents, unit: payable.unit, scope: "business" },
      ],
    })
    if (!r.result.ok) return { state: r.state, result: r.result }
    s = r.state
  }

  // (2) Every recorded payment without an entry posts, oldest first.
  let lastResult: PostResult = { ok: true, noop: true }
  let postedAny = false
  for (const payment of payable.payments) {
    if (payment.entryId) continue
    const extId = payablePaymentExternalId(payable.id, payment.id)
    const existing = s.entries.find((e) => e.externalId === extId && e.status === "submitted")
    const r = existing
      ? { state: s, result: { ok: true, noop: true, entry: existing } as PostResult }
      : postEntry(s, {
          voucherType: "payment_entry",
          postingDate: payment.dateISO,
          externalId: extId,
          externalSource: "manual",
          narration: `Payment — ${payable.title} · ${payment.method}`,
          lines: [
            { accountId: ACC.accountsPayable, debit: payment.amountCents, credit: 0, unit: payable.unit, scope: "business" },
            { accountId: moneyAccountForMethod(payment.method), debit: 0, credit: payment.amountCents, unit: payable.unit, scope: "business" },
          ],
        })
    if (!r.result.ok || !r.result.entry) return { state: r.state, result: r.result }
    s = r.state
    postedAny = true
    lastResult = { ...r.result, entry: r.result.entry }
    const entryId = r.result.entry.id
    s = {
      ...s,
      payables: s.payables.map((p) =>
        p.id === payable.id
          ? { ...p, payments: p.payments.map((x) => (x.id === payment.id ? { ...x, entryId } : x)) }
          : p,
      ),
    }
  }
  if (!postedAny) return { state: s, result: { ok: true, noop: true } }
  return { state: s, result: lastResult }
}

/**
 * Reject a proposed reconciliation pair (Dixie fix #3): the rejection is
 * an auditable event — who, when, which pair, how much — exactly like
 * confirming one. Before, rejectPair flipped the status in silence and
 * the Audit screen could not show that a pair had ever been rejected.
 */
export function rejectReconPair(state: LedgerState, pairId: string): LedgerState {
  const pair = state.reconPairs.find((x) => x.id === pairId)
  if (!pair) return state
  const reconPairs = state.reconPairs.map((x) => (x.id === pairId ? { ...x, status: "rejected" as const } : x))
  return logAudit(
    { ...state, reconPairs },
    "Miguel",
    "Match rejected",
    `${pair.bankLabel} · $${(Math.abs(pair.bankAmountCents) / 100).toFixed(2)} · ${pair.confidence} confidence · pair rejected — no entry created`,
    "match",
  )
}

/** Owner draw: Debit Equity/Owner draws — capital, NEVER an expense (§7). */
export function postOwnerDraw(
  state: LedgerState,
  p: { unit: Unit; amountCents: number; accountId: string; dateISO: string; attemptId?: string },
): { state: LedgerState; result: PostResult } {
  return postEntry(state, {
    voucherType: "owner_draw",
    postingDate: p.dateISO,
    externalId: `DRAW-${p.dateISO}-${p.amountCents}-${p.attemptId ?? uid("att")}`,
    externalSource: "manual",
    narration: "Owner draw",
    lines: [
      { accountId: ACC.ownerDraws, debit: p.amountCents, credit: 0, unit: p.unit, scope: "business" },
      { accountId: p.accountId, debit: 0, credit: p.amountCents, unit: p.unit, scope: "business" },
    ],
  })
}

/** Month-close blockers (§5): computed, never hand-written. */
export interface CloseCheck {
  inboxEmpty: boolean
  duplicatesResolved: boolean
  reconClear: boolean
  reconHasEvidence: boolean
  transfersPaired: boolean
  balanced: boolean
  uncategorizedCount: number // warning
  blockers: number
}
export function closeCheck(state: LedgerState, periodId: string): CloseCheck {
  const inboxEmpty = !state.inbox.some((i) => periodOf(i.dateISO) === periodId && (i.status === "pending" || i.status === "duplicate" || i.status === "currency_review"))
  const duplicatesResolved = !state.inbox.some((i) => i.status === "duplicate" && periodOf(i.dateISO) === periodId)
  const reconHasEvidence = state.reconPairs.length > 0 || state.reconExceptions.length > 0
  const reconClear = reconHasEvidence && !state.reconPairs.some((x) => x.status === "proposed") && !state.reconExceptions.some((x) => x.status === "open")
  const bridge = accountBalance(state, ACC.bridge)
  const tb = trialBalance(state)
  const uncategorizedCount = state.inbox.filter((i) => i.status === "pending" && !i.proposal && periodOf(i.dateISO) === periodId).length
  // No recon evidence = honest warning, not a fake ✓ and not a blocker
  // that can never clear before the bank feed exists.
  const reconBlocks = reconHasEvidence && !reconClear
  const blockers =
    (inboxEmpty ? 0 : 1) + (duplicatesResolved ? 0 : 1) + (reconBlocks ? 1 : 0) +
    (bridge === 0 ? 0 : 1) + (tb.balanced ? 0 : 1)
  return { inboxEmpty, duplicatesResolved, reconClear, reconHasEvidence, transfersPaired: bridge === 0, balanced: tb.balanced, uncategorizedCount, blockers }
}

export function closePeriod(state: LedgerState, periodId: string): LedgerState {
  const period = state.periods.find((p) => p.id === periodId)
  if (!period || period.status === "closed") return state
  // §223 C3: the MOTOR validates blockers — closing with pending items
  // is impossible even if a screen forgets to disable its button.
  if (closeCheck(state, periodId).blockers > 0) return state
  const pl = profitAndLoss(state, "all", periodId)
  const snapshot = {
    income: pl.income,
    expenses: pl.totalExpenses,
    profit: pl.profit,
    draws: ownerDrawsTotal(state, periodId),
  }
  const periods = state.periods.map((p) =>
    p.id === periodId ? { ...p, status: "closed" as const, closedAt: new Date().toISOString(), snapshot } : p,
  )
  const next = { ...state, periods }
  audit(next, "Miguel", "Month closed", `${periodId} · hold-to-close seal completed · immutable snapshot saved (profit $${(snapshot.profit / 100).toFixed(2)})`, "close")
  return next
}

/** Reopening is exceptional (§5): it REQUIRES a written reason, and the
 *  reason stays in the Audit log forever. The close snapshot is kept. */
export function reopenPeriod(state: LedgerState, periodId: string, reason: string): LedgerState {
  const period = state.periods.find((p) => p.id === periodId)
  if (!period || period.status !== "closed") return state
  const periods = state.periods.map((p) => (p.id === periodId ? { ...p, status: "open" as const, closedAt: undefined } : p))
  const next = { ...state, periods }
  audit(next, "Miguel", "Month reopened", `${periodId} · reason: ${reason}`, "close")
  return next
}

/* ------------------------------------------------------------------ */
/* §223 — Inbox approval, payables door, export (pure, tested)         */
/* ------------------------------------------------------------------ */

export interface InboxOverrides {
  kind?: InboxProposal["kind"]; unit?: Unit; category?: string
  accountId?: string; destAccountId?: string; partyName?: string
  scope?: ScopePB; feeCents?: number
}

/** Approve ONE inbox item. Defaults never invent: kind/unit/category/
 *  account must be complete (proposal or Miguel's picks); Personal is
 *  an owner draw (equity), never a business expense; a transfer needs
 *  a destination different from the origin; the name rule runs first. */
export function approveInboxItem(
  state: LedgerState, itemId: string, overrides: InboxOverrides = {},
): { state: LedgerState; result: PostResult } {
  const item = state.inbox.find((i) => i.id === itemId)
  if (!item) return { state, result: { ok: false, error: "bad_line", message: "Inbox item not found." } }
  if (item.status !== "pending") return { state, result: { ok: false, error: "bad_line", message: `Item is ${item.status} — it cannot be approved.` } }
  const base: Partial<InboxProposal> = item.proposal ?? {}
  const p: InboxProposal = {
    kind: overrides.kind ?? base.kind ?? (item.amountCents >= 0 ? "income" : "expense"),
    unit: (overrides.unit ?? base.unit) as Unit,
    category: overrides.category ?? base.category ?? "",
    accountId: overrides.accountId ?? base.accountId ?? "",
    destAccountId: overrides.destAccountId ?? base.destAccountId,
    partyName: overrides.partyName ?? base.partyName ?? item.title,
    scope: overrides.scope ?? base.scope ?? (overrides.category === "Personal" || base.category === "Personal" ? "personal" : "business"),
    feeCents: overrides.feeCents ?? base.feeCents,
  }
  if (!p.unit) return { state, result: { ok: false, error: "missing_unit", message: "Pick the unit — a movement with no unit never posts." } }
  if (!p.accountId) return { state, result: { ok: false, error: "bad_line", message: "Pick the account this movement touches." } }
  if (p.kind === "expense" && p.scope !== "personal" && !p.category) {
    return { state, result: { ok: false, error: "bad_line", message: "Pick the category — nothing posts uncategorized." } }
  }
  if (p.kind === "income" && classifyDeposit(p.partyName) === "transfer") p.kind = "transfer"
  const amount = Math.abs(item.amountCents)
  let lines: JournalLine[]
  let voucherType: VoucherType = p.kind === "income" ? "sales_invoice" : "journal_entry"
  if (p.scope === "personal" && p.kind !== "income") {
    voucherType = "owner_draw"
    lines = [
      { accountId: ACC.ownerDraws, debit: amount, credit: 0, unit: p.unit, scope: "personal" },
      { accountId: p.accountId, debit: 0, credit: amount, unit: p.unit, scope: "personal" },
    ]
  } else if (p.kind === "transfer") {
    if (!p.destAccountId || p.destAccountId === p.accountId) {
      return { state, result: { ok: false, error: "bad_line", message: "Pick a destination account different from the origin — a transfer must move money." } }
    }
    lines = buildSimpleEntry({ kind: "transfer", unit: p.unit, amountCents: amount, accountId: p.accountId, destAccountId: p.destAccountId, category: p.category || "Internal transfer" })
  } else {
    lines = buildSimpleEntry({ kind: p.kind, unit: p.unit, amountCents: amount, accountId: p.accountId, category: p.category, feeCents: p.feeCents })
  }
  const r = postEntry(state, {
    voucherType, postingDate: item.dateISO, externalId: item.externalId,
    externalSource: p.unit === "medical" ? "copiloto_medical" : p.unit === "tax" ? "copiloto_tax" : "copiloto_transport",
    narration: item.title, lines,
  })
  if (!r.result.ok) return r
  const inbox = r.state.inbox.map((i) => (i.id === itemId ? { ...i, status: "approved" as const } : i))
  const next = logAudit({ ...r.state, inbox }, "Miguel", "Approved & posted", `Inbox · ${item.title} · ${item.externalId} in the Register`, "approval")
  return { state: next, result: r.result }
}

/** Batch: approves EVERY listed item that can post; failures stay
 *  pending and are named — never "approve max 1" (§223 A3). */
export function approveInboxBatch(
  state: LedgerState, itemIds: string[],
): { state: LedgerState; posted: string[]; failed: { id: string; message: string }[] } {
  let s = state
  const posted: string[] = []
  const failed: { id: string; message: string }[] = []
  for (const id of itemIds) {
    const r = approveInboxItem(s, id)
    if (r.result.ok) { s = r.state; posted.push(id) }
    else failed.push({ id, message: r.result.message ?? "Could not post." })
  }
  return { state: s, posted, failed }
}

/** Add an inbox item; same external_id again = duplicate, never two. */
export function addInboxItemToState(state: LedgerState, item: InboxItem): LedgerState {
  const exists = state.inbox.some((i) => i.externalId === item.externalId)
    || state.entries.some((e) => e.externalId === item.externalId && e.status === "submitted")
  const withStatus: InboxItem = exists
    ? { ...item, status: "duplicate", duplicateOfExternalId: item.externalId }
    : item
  return logAudit({ ...state, inbox: [withStatus, ...state.inbox] }, "System", "Inbox item received",
    `${item.title} · ${item.externalId}${exists ? " · marked duplicate" : ""}`, "system")
}

/** §223 C8: create a payable (the door that never existed). */
export function addPayableToState(
  state: LedgerState,
  p: { title: string; unit: Unit; category: string; totalCents: number; note?: string },
): { state: LedgerState; result: PostResult; payableId?: string } {
  if (!p.title.trim() || !p.category || !Number.isInteger(p.totalCents) || p.totalCents <= 0) {
    return { state, result: { ok: false, error: "bad_line", message: "Payable needs title, category and a positive total." } }
  }
  const payable: Payable = {
    id: uid("ap"), title: p.title.trim(), unit: p.unit, category: p.category,
    totalCents: p.totalCents, payments: [], note: p.note ?? "",
  }
  const next = logAudit({ ...state, payables: [payable, ...state.payables] }, "Miguel", "Payable created",
    `${payable.title} · $${(payable.totalCents / 100).toFixed(2)} · ${payable.category}`, "posting")
  return { state: next, result: { ok: true }, payableId: payable.id }
}

/** §223 C2: full export — JSON (whole book) and CSV (register lines). */
export function exportBookJSON(state: LedgerState): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), book: "Copiloto Libro", state }, null, 2)
}
export function exportRegisterCSV(state: LedgerState): string {
  const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`
  const rows = ["date,voucher,narration,account,debit,credit,unit,external_id"]
  for (const e of [...state.entries].sort((a, b) => a.postingDate.localeCompare(b.postingDate))) {
    for (const l of e.lines) {
      const acc = state.accounts.find((a) => a.id === l.accountId)
      rows.push([e.postingDate, e.voucherNo, esc(e.narration), esc(acc?.name ?? l.accountId),
        (l.debit / 100).toFixed(2), (l.credit / 100).toFixed(2), l.unit, e.externalId].join(","))
    }
  }
  return rows.join("\n")
}

/** Migration of a saved phone state (§223 C1/C2): fill missing arrays,
 *  ensure periods through today, never drop what Miguel recorded. */
export function migrateLedgerState(raw: unknown): LedgerState | null {
  if (!raw || typeof raw !== "object") return null
  const p = raw as Partial<LedgerState>
  if (!Array.isArray(p.entries) || !Array.isArray(p.accounts)) return null
  const state: LedgerState = {
    accounts: p.accounts, entries: p.entries,
    periods: Array.isArray(p.periods) ? p.periods : [],
    inbox: Array.isArray(p.inbox) ? p.inbox : [],
    receivables: Array.isArray(p.receivables) ? p.receivables : [],
    payables: Array.isArray(p.payables) ? p.payables : [],
    parties: Array.isArray(p.parties) ? p.parties : [],
    map1099: Array.isArray(p.map1099) ? p.map1099 : [],
    reconPairs: Array.isArray(p.reconPairs) ? p.reconPairs : [],
    reconExceptions: Array.isArray(p.reconExceptions) ? p.reconExceptions : [],
    audit: Array.isArray(p.audit) ? p.audit : [],
    rules: Array.isArray(p.rules) ? p.rules : [],
    closedDays: Array.isArray(p.closedDays) ? p.closedDays : [],
    seq: typeof p.seq === "number" ? p.seq : p.entries.length,
  }
  return ensurePeriods(state)
}
