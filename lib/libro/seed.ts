/**
 * Seed for the LOCAL book: the prototype's approved example data (November
 * 2026), built by running every entry through the SAME validated postEntry
 * path the UI uses — so the trial balance squares to the cent by construction.
 * An opening-balance entry (Dixie's OPENING-<year> pattern) anchors the
 * account balances; Equity · opening is the balancing line.
 * This is example data for the local build — the real book starts from
 * Miguel's accountant opening balances at integration.
 */
import {
  ACC, LedgerState, Account, Party, Unit, postEntry, buildSimpleEntry,
} from "./ledger"

export const CHART: Account[] = [
  { id: ACC.cash, code: "1100", name: "Cash", rootType: "asset", accountType: "cash", unit: "transport", isGroup: false },
  { id: ACC.citibank, code: "1110", name: "Citibank ·2144", rootType: "asset", accountType: "bank", unit: "transport", isGroup: false },
  { id: ACC.paypal, code: "1111", name: "PayPal", rootType: "asset", accountType: "bank", unit: "transport", isGroup: false },
  { id: ACC.bizChecking, code: "1112", name: "Business Checking ·7780", rootType: "asset", accountType: "bank", unit: "medical", isGroup: false },
  { id: ACC.brakhaChecking, code: "1113", name: "Brakha Checking ·3310", rootType: "asset", accountType: "bank", unit: "tax", isGroup: false },
  { id: ACC.bridge, code: "1999", name: "Bridge account — Internal transfers", rootType: "asset", accountType: "temporary", unit: "none", isGroup: false },
  { id: ACC.visa, code: "2100", name: "Visa Business", rootType: "liability", accountType: "credit_card", unit: "transport", isGroup: false },
  { id: ACC.amex, code: "2101", name: "Amex ·3005", rootType: "liability", accountType: "credit_card", unit: "medical", isGroup: false },
  { id: ACC.salesTax, code: "2200", name: "Sales tax payable", rootType: "liability", accountType: "tax", unit: "none", isGroup: false },
  { id: ACC.accountsPayable, code: "2300", name: "Accounts payable", rootType: "liability", accountType: "accounts_payable", unit: "none", isGroup: false },
  { id: ACC.ownerCapital, code: "3100", name: "Equity · Opening balance & contributions", rootType: "equity", accountType: "equity", unit: "none", isGroup: false },
  { id: ACC.ownerDraws, code: "3200", name: "Equity · Owner draws", rootType: "equity", accountType: "owner_draws", unit: "none", isGroup: false, isContra: true },
  { id: ACC.retained, code: "3300", name: "Retained earnings", rootType: "equity", accountType: "equity", unit: "none", isGroup: false },
  { id: ACC.incomeTransport, code: "4100", name: "Income · Transport", rootType: "income", accountType: "income", unit: "transport", isGroup: false, scheduleCLine: "Line 1" },
  { id: ACC.incomeMedical, code: "4110", name: "Income · Medical NEMT", rootType: "income", accountType: "income", unit: "medical", isGroup: false, scheduleCLine: "Line 1" },
  { id: ACC.incomeTax, code: "4120", name: "Income · Tax services", rootType: "income", accountType: "income", unit: "tax", isGroup: false, scheduleCLine: "Line 1" },
  { id: ACC.fees, code: "5100", name: "Fees & commissions", rootType: "expense", accountType: "expense", unit: "none", isGroup: false, scheduleCLine: "Line 10" },
  { id: ACC.medicalCost, code: "5200", name: "Medical service cost", rootType: "expense", accountType: "expense", unit: "medical", isGroup: false },
  { id: "acc-fuel", code: "5300", name: "Fuel", rootType: "expense", accountType: "expense", unit: "none", isGroup: false, scheduleCLine: "Line 44" },
  { id: "acc-tolls", code: "5320", name: "Tolls", rootType: "expense", accountType: "expense", unit: "none", isGroup: false, scheduleCLine: "Line 44" },
  { id: "acc-gps", code: "5330", name: "GPS", rootType: "expense", accountType: "expense", unit: "none", isGroup: false },
  { id: "acc-equipment", code: "5340", name: "Equipment", rootType: "expense", accountType: "expense", unit: "none", isGroup: false, scheduleCLine: "Line 22" },
  { id: "acc-repair", code: "5350", name: "Repair", rootType: "expense", accountType: "expense", unit: "none", isGroup: false, scheduleCLine: "Line 21" },
  { id: "acc-maintenance", code: "5360", name: "Maintenance", rootType: "expense", accountType: "expense", unit: "none", isGroup: false },
  { id: "acc-oil", code: "5370", name: "Oil change", rootType: "expense", accountType: "expense", unit: "none", isGroup: false },
  { id: "acc-software", code: "5380", name: "Software & office", rootType: "expense", accountType: "expense", unit: "none", isGroup: false, scheduleCLine: "Line 18" },
  { id: "acc-vehicle", code: "5390", name: "Vehicle", rootType: "expense", accountType: "expense", unit: "none", isGroup: false, scheduleCLine: "Line 44" },
  { id: "acc-interest", code: "5900", name: "Interest & financial charges", rootType: "expense", accountType: "expense", unit: "none", isGroup: false },
  { id: "acc-recondiff", code: "5950", name: "Reconciliation differences", rootType: "expense", accountType: "expense", unit: "none", isGroup: false },
  { id: "acc-other", code: "5990", name: "Other expenses", rootType: "expense", accountType: "expense", unit: "none", isGroup: false },
]

export const PARTIES: Party[] = [
  { id: "pty-uber", name: "Uber", legalName: "Uber Technologies, Inc.", roles: ["client", "vendor"], aliases: ["UBER TRIP", "UBER EATS"], neverMatch: [], ownName: false },
  { id: "pty-lyft", name: "Lyft", legalName: "Lyft, Inc.", roles: ["client", "vendor"], aliases: ["LYFT"], neverMatch: [], ownName: false },
  { id: "pty-classic", name: "Classic Ryde", legalName: "Classic Ryde LLC", roles: ["client", "vendor"], aliases: ["CLASSIC RYDE"], neverMatch: [], ownName: false },
  { id: "pty-square", name: "Square", legalName: "Block, Inc.", roles: ["client", "vendor"], aliases: ["SQ *"], neverMatch: [], ownName: false },
  { id: "pty-cb", name: "CB Livery", roles: ["vendor"], aliases: ["CB LIVERY"], neverMatch: [], ownName: false },
  { id: "pty-ezpass", name: "E-ZPass", roles: ["vendor"], aliases: ["EZPASS NY", "EZ PASS"], neverMatch: [], ownName: false },
  { id: "pty-shell", name: "Shell", roles: ["vendor"], aliases: ["SHELL OIL"], neverMatch: [], ownName: false },
  { id: "pty-bp", name: "BP", roles: ["vendor"], aliases: ["BP"], neverMatch: [], ownName: false },
  { id: "pty-miguel", name: "Miguel Cabrera", roles: [], aliases: [], neverMatch: [], ownName: true },
  { id: "pty-island", name: "Island City Transit", roles: [], aliases: ["ISLAND CITY MOBILITY"], neverMatch: [], ownName: true },
  { id: "pty-brakha", name: "Brakha Group Tax Services", roles: [], aliases: ["BRAKHA GROUP", "TRANSITTAX"], neverMatch: [], ownName: true },
]

function emptyState(): LedgerState {
  return {
    accounts: CHART,
    entries: [],
    periods: [
      { id: "2026-11", label: "November 2026", status: "open" },
      { id: "2026-12", label: "December 2026", status: "open" },
    ],
    inbox: [], receivables: [], payables: [], parties: PARTIES,
    map1099: [], reconPairs: [], reconExceptions: [], audit: [],
    rules: [
      { id: "rule-bp", matchName: "BP", category: "Fuel", unit: "transport", accountId: ACC.citibank },
      { id: "rule-shell", matchName: "SHELL OIL", category: "Fuel", unit: "transport", accountId: ACC.citibank },
      { id: "rule-cb", matchName: "CB LIVERY", category: "Vehicle", unit: "transport", accountId: ACC.citibank },
    ],
    closedDays: ["2026-11-28"],
    seq: 0,
  }
}

export function buildSeed(): LedgerState {
  let s = emptyState()
  const post = (draft: Parameters<typeof postEntry>[1]) => {
    const r = postEntry(s, draft)
    if (!r.result.ok) throw new Error(`Seed failed: ${draft.externalId} — ${r.result.message}`)
    s = r.state
    return r.result.entry!
  }

  // Opening balances (Nov 1) — Equity · opening is the balancing line ($2,916.71).
  post({
    voucherType: "opening_balance", postingDate: "2026-11-01", externalId: "OPENING-2026",
    externalSource: "manual", narration: "Opening balances · November 2026",
    lines: [
      { accountId: ACC.citibank, debit: 159912, credit: 0, unit: "transport", scope: "business" },
      { accountId: ACC.brakhaChecking, debit: 186074, credit: 0, unit: "tax", scope: "business" },
      { accountId: ACC.ownerCapital, debit: 0, credit: 291671, unit: "none", scope: "business" },
      { accountId: ACC.visa, debit: 0, credit: 41230, unit: "transport", scope: "business" },
      { accountId: ACC.amex, debit: 0, credit: 8430, unit: "medical", scope: "business" },
      { accountId: ACC.paypal, debit: 0, credit: 2155, unit: "transport", scope: "business" },
      { accountId: ACC.cash, debit: 0, credit: 2500, unit: "transport", scope: "business" },
    ],
  })

  post({
    voucherType: "owner_draw", postingDate: "2026-11-23", externalId: "DRAW-2026-11-23",
    externalSource: "manual", narration: "Owner draw",
    lines: [
      { accountId: ACC.ownerDraws, debit: 50000, credit: 0, unit: "transport", scope: "business" },
      { accountId: ACC.citibank, debit: 0, credit: 50000, unit: "transport", scope: "business" },
    ],
  })

  post({
    voucherType: "journal_entry", postingDate: "2026-11-24", externalId: "PP-TR-3110",
    externalSource: "bank_import", narration: "PayPal → Citibank · Internal transfer",
    lines: buildSimpleEntry({ kind: "transfer", unit: "transport", amountCents: 15000, accountId: ACC.paypal, destAccountId: ACC.citibank, category: "Transfer" }),
  })
  post({
    voucherType: "square_payout", postingDate: "2026-11-24", externalId: "SQ-90127",
    externalSource: "square_webhook", narration: "Square — card payment",
    lines: buildSimpleEntry({ kind: "income", unit: "transport", amountCents: 8500, accountId: ACC.citibank, category: "Card income", feeCents: 247, partyId: "pty-square" }),
  })
  post({
    voucherType: "journal_entry", postingDate: "2026-11-24", externalId: "SW-2026-11",
    externalSource: "bank_import", narration: "Office software — subscription",
    lines: buildSimpleEntry({ kind: "expense", unit: "tax", amountCents: 5999, accountId: ACC.brakhaChecking, category: "Software & office" }),
  })
  const aventus = post({
    voucherType: "sales_invoice", postingDate: "2026-11-25", externalId: "AV-55231",
    externalSource: "copiloto_medical", narration: "Aventus Ride — trip payment",
    lines: buildSimpleEntry({ kind: "income", unit: "medical", amountCents: 25200, accountId: ACC.bizChecking, category: "Medical income" }),
  })
  post({
    voucherType: "journal_entry", postingDate: "2026-11-25", externalId: "EZP-2026-48",
    externalSource: "bank_import", narration: "E-ZPass — tolls for the week",
    lines: buildSimpleEntry({ kind: "expense", unit: "transport", amountCents: 3875, accountId: ACC.citibank, category: "Tolls", partyId: "pty-ezpass" }),
  })
  post({
    voucherType: "journal_entry", postingDate: "2026-11-26", externalId: "AMX-77120",
    externalSource: "bank_import", narration: "NEMT fuel — Amex",
    lines: buildSimpleEntry({ kind: "expense", unit: "medical", amountCents: 4410, accountId: ACC.amex, category: "Fuel" }),
  })
  post({
    voucherType: "sales_invoice", postingDate: "2026-11-26", externalId: "ZL-00931",
    externalSource: "copiloto_tax", narration: "Tax client — preparation",
    lines: buildSimpleEntry({ kind: "income", unit: "tax", amountCents: 35000, accountId: ACC.brakhaChecking, category: "Tax preparation" }),
  })
  const shell = post({
    voucherType: "journal_entry", postingDate: "2026-11-26", externalId: "SHELL-57442",
    externalSource: "bank_import", narration: "Shell — fuel",
    lines: buildSimpleEntry({ kind: "expense", unit: "transport", amountCents: 5240, accountId: ACC.citibank, category: "Fuel", partyId: "pty-shell" }),
  })
  const classic = post({
    voucherType: "sales_invoice", postingDate: "2026-11-27", externalId: "CR-PAY-2210",
    externalSource: "copiloto_medical", narration: "Classic Ryde — weekly payment",
    lines: buildSimpleEntry({ kind: "income", unit: "medical", amountCents: 64000, accountId: ACC.bizChecking, category: "Medical income", feeCents: 3200, partyId: "pty-classic" }),
  })
  post({
    voucherType: "sales_invoice", postingDate: "2026-11-27", externalId: "LYFT-88412",
    externalSource: "copiloto_transport", narration: "Lyft — weekly payment (gross)",
    lines: buildSimpleEntry({ kind: "income", unit: "transport", amountCents: 21240, accountId: ACC.paypal, category: "Platform income", feeCents: 2620, partyId: "pty-lyft" }),
  })
  post({
    voucherType: "sales_invoice", postingDate: "2026-11-28", externalId: "CASH-TRIP-1128",
    externalSource: "copiloto_transport", narration: "Private client — cash trip",
    lines: buildSimpleEntry({ kind: "income", unit: "transport", amountCents: 12000, accountId: ACC.cash, category: "Private trips" }),
  })
  const uber28 = post({
    voucherType: "platform_day", postingDate: "2026-11-28", externalId: "UBER-DAY-20261128",
    externalSource: "copiloto_transport", narration: "Uber — day total · 2026-11-28 (gross)",
    lines: buildSimpleEntry({ kind: "income", unit: "transport", amountCents: 18640, accountId: ACC.paypal, category: "Platform income", feeCents: 1485, partyId: "pty-uber" }),
  })
  s = {
    ...s,
    inbox: [
      {
        id: "inb-zelle", externalId: "ZL-00932", title: "Zelle deposit — tax client", dateISO: "2026-11-29",
        amountCents: 27500, currency: "USD", sourceLabel: "read from the screenshot",
        proposal: { kind: "income", unit: "tax", category: "Tax preparation", accountId: ACC.brakhaChecking, partyName: "Tax client" },
        confidence: "high", status: "pending", evidenceNote: "Deposit screenshot",
      },
      {
        id: "inb-bp", externalId: "BP-22110", title: "BP receipt — fuel", dateISO: "2026-11-28",
        amountCents: -4890, currency: "USD", sourceLabel: "receipt photo",
        proposal: { kind: "expense", unit: "transport", category: "Fuel", accountId: ACC.citibank, partyName: "BP" },
        confidence: "medium", learnedRuleNote: "BP → Fuel · Transport (from your last confirmation)",
        status: "pending", evidenceNote: "📷 Receipt photo attached",
      },
      {
        id: "inb-dup", externalId: "SHELL-57442-DUP", title: "Shell receipt — fuel", dateISO: "2026-11-26",
        amountCents: -5240, currency: "USD", sourceLabel: "receipt photo (second copy)",
        proposal: { kind: "expense", unit: "transport", category: "Fuel", accountId: ACC.citibank, partyName: "Shell" },
        confidence: "high", status: "duplicate", duplicateOfExternalId: "SHELL-57442",
        evidenceNote: "📷 Receipt photo attached",
      },
      {
        id: "inb-amzn", externalId: "AMZN-5520", title: "Card charge — “AMZN MKTPLACE”", dateISO: "2026-11-29",
        amountCents: -3620, currency: "USD", sourceLabel: "came in on the card",
        proposal: null, confidence: "none", status: "pending", evidenceNote: "Charge from the card feed",
      },
      {
        id: "inb-gps", externalId: "GPS-8810", title: "Visa charge — “GPS TRACKER SVC”", dateISO: "2026-11-27",
        amountCents: -1999, currency: "USD", sourceLabel: "came in on the card",
        proposal: { kind: "expense", unit: "transport", category: "GPS", accountId: ACC.visa, partyName: "GPS Tracker Svc" },
        confidence: "low", needsUnit: true, status: "pending", evidenceNote: "Charge from the card feed",
      },
    ],
    receivables: [
      { id: "ar-uber28", platform: "Uber", unit: "transport", dateISO: "2026-11-28", grossCents: 18640, feeCents: 1485, tollsCents: 1745, status: "posted", entryId: uber28.id, note: "deposit matched Nov 29" },
      { id: "ar-lyft28", platform: "Lyft", unit: "transport", dateISO: "2026-11-28", grossCents: 15430, feeCents: 985, tollsCents: 1230, status: "exception", note: "trips differ by $6.15 — review" },
      { id: "ar-classic", platform: "Classic Ryde", unit: "medical", dateISO: "2026-11-27", grossCents: 64000, feeCents: 3200, tollsCents: 0, status: "posted", entryId: classic.id, note: "Week Nov 24–28 · one weekly payment" },
      { id: "ar-aventus", platform: "Aventus Ride", unit: "medical", dateISO: "2026-11-25", grossCents: 25200, feeCents: 0, tollsCents: 0, status: "posted", entryId: aventus.id },
    ],
    payables: [
      {
        id: "ap-cb", title: "🚗 Car lease — CB Livery", unit: "transport", category: "Vehicle", totalCents: 92400,
        payments: [{ id: "ap-p1", dateISO: "2026-11-29", amountCents: 20000, method: "cash", note: "receipt scanned ✓" }],
        note: "Weekly lease · partial payments add up here",
      },
      {
        id: "ap-ezpass", title: "🛣 E-ZPass · next weekly payment", unit: "transport", category: "Tolls", totalCents: 7365,
        payments: [], note: "Estimated from this week's toll detail",
      },
    ],
    reconPairs: [
      { id: "rp-shell", accountId: ACC.citibank, bankLabel: "SHELL OIL 57442", bankAmountCents: -5240, bankDateISO: "2026-11-26", candidateLabel: "Shell — fuel · same amount, date ±1 day", candidateEntryId: shell.id, confidence: "high", status: "proposed" },
      { id: "rp-ezpass", accountId: ACC.citibank, bankLabel: "EZPASS NY", bankAmountCents: -3875, bankDateISO: "2026-11-25", candidateLabel: "E-ZPass — tolls · weak counterparty", confidence: "medium", status: "proposed" },
      { id: "rp-dep150", accountId: ACC.citibank, bankLabel: "Deposit $150.00", bankAmountCents: 15000, bankDateISO: "2026-11-24", candidateLabel: "PayPal → Citibank · amount and wide date only", confidence: "low", status: "proposed" },
    ],
    reconExceptions: [
      { id: "re-1200", accountId: ACC.citibank, label: "The bank shows a $12.00 charge with no entry in the book", amountCents: -1200, dateISO: "2026-11-22", status: "open" },
    ],
    map1099: [
      { id: "m-uber", partyId: "pty-uber", year: 2026, form: "1099-K", countsInTotal: true, status: "received", linkedEntryIds: [uber28.id], reportedCents: 18640 },
      { id: "m-lyft", partyId: "pty-lyft", year: 2026, form: "1099-K", countsInTotal: true, status: "received", linkedEntryIds: [], reportedCents: 21855 },
      { id: "m-classic-nec", partyId: "pty-classic", year: 2026, form: "1099-NEC", countsInTotal: true, status: "received", linkedEntryIds: [classic.id], reportedCents: 64000, explanation: "Deposit timing — the weekly payment landed the following week." },
      { id: "m-classic-k", partyId: "pty-classic", year: 2026, form: "1099-K", countsInTotal: false, status: "overlap", linkedEntryIds: [classic.id], reportedCents: 64000, explanation: "Same payments as the NEC row — counted once, in the NEC." },
      { id: "m-square", partyId: "pty-square", year: 2026, form: "1099-K", countsInTotal: true, status: "missing", linkedEntryIds: [] },
    ],
    audit: [
      { id: "aud-s1", atISO: "2026-11-29T09:41:00", who: "System", action: "Day total read", detail: "Uber · Nov 29 · gross $142.60 · fee −$11.20 (screenshot discarded, data kept)", kind: "system" },
      { id: "aud-s2", atISO: "2026-11-28T18:15:00", who: "Miguel", action: "Day closed", detail: "Nov 28 moved to Receivables by platform · $547.70", kind: "close" },
      { id: "aud-s3", atISO: "2026-11-28T18:16:00", who: "Miguel", action: "Match confirmed", detail: "Uber · Nov 28 deposit ↔ book day · high confidence · day marked PAID and posted", kind: "match" },
      { id: "aud-s4", atISO: "2026-11-27T20:02:00", who: "Miguel", action: "Entry posted", detail: "Classic Ryde — weekly payment · $640.00 · Medical", kind: "posting" },
      { id: "aud-s5", atISO: "2026-11-26T19:48:00", who: "Miguel", action: "Approved", detail: "Inbox · Shell — fuel $52.40 · Transport (rule: Shell → Fuel)", kind: "approval" },
      { id: "aud-s6", atISO: "2026-11-23T17:30:00", who: "Miguel", action: "Owner draw posted", detail: "$500.00 · Transport · Debit Equity / Owner draws — not an expense", kind: "posting" },
    ],
  }
  return s
}

/* ================================================================== */
/* SEED-ONLY demo data (Dixie fix #9)                                  */
/*                                                                     */
/* The Accounts screen's demo "today" and the ScanSheet's simulated    */
/* scanner reads used to be hardcoded INSIDE the components, mixed     */
/* with real logic. They live HERE — one single, documented place —    */
/* because in this local build the Libro's "today" is the seed day     */
/* (Nov 29) and the scanner is simulated. At integration, TODAY's      */
/* real day totals and the real scanner replace these constants; no    */
/* component may grow its own copy.                                    */
/* ================================================================== */

/** The seed "today": the day after the seed's closed day (2026-11-28). */
export const SEED_TODAY_ISO = "2026-11-29"

export interface SeedDayTotal {
  platform: string
  unit: Unit
  grossCents: number
  feeCents: number
  tollsCents: number
  /** Optional per-platform detail line shown on the Accounts screen. */
  detail?: string
}

/** Platform totals of the seed "today", as TODAY would hand them over. */
export const SEED_TODAY_DAYS: SeedDayTotal[] = [
  { platform: "Uber", unit: "transport", grossCents: 14260, feeCents: 1120, tollsCents: 1130 },
  { platform: "Lyft", unit: "transport", grossCents: 8625, feeCents: 690, tollsCents: 615 },
  { platform: "Empower", unit: "transport", grossCents: 4780, feeCents: 240, tollsCents: 0 },
  { platform: "Gallant", unit: "transport", grossCents: 3645, feeCents: 185, tollsCents: 0 },
  { platform: "AKI Mobility", unit: "transport", grossCents: 2460, feeCents: 120, tollsCents: 0 },
  { platform: "Medical", unit: "medical", grossCents: 21000, feeCents: 0, tollsCents: 0, detail: "Classic Ryde $128.00 · EcoRide $82.00 · companies pay weekly" },
]

/** Platforms with no work on the seed "today" ($0.00 each). */
export const SEED_IDLE_PLATFORMS = ["Throo", "Jurny", "Curb", "CO-OP Drive", "Dasher", "Spark Driver"]

/** Simulated scanner reads for the ScanSheet demo (second door). */
export const SEED_SCAN_DEMO = {
  receipt: {
    payableId: "ap-cb",
    amountCents: 30000,
    method: "card",
    note: "just scanned ✓ · account opened with your OK",
    readLabel: "Read from the receipt · Card",
  },
  trip: { label: "Uber trip · JFK T4 → Massapequa", amountCents: 3850, tollCents: 615 },
  platformDay: { platform: "Uber", grossCents: 14260, feeCents: 1120 },
  medicalInvoice: { label: "Classic Ryde — trip invoice #CR-2214", amountCents: 5200 },
}
