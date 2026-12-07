/**
 * Starting state for the LOCAL book.
 *
 * Refresh Zero (Miguel's order, 2026-12-02): the prototype's example book
 * (November 2026 entries, inbox, receivables, payables, recon pairs, 1099
 * rows and audit trail) was REMOVED. buildSeed() now returns an EMPTY book:
 * only the chart of accounts, the parties and the classification rules stay
 * — they are structure, not data. No entries, no inbox, no balances.
 * The real book starts from Miguel's own first entries.
 */
import {
  ACC, LedgerState, Account, Party, Unit,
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
    closedDays: [],
    seq: 0,
  }
}

export function buildSeed(): LedgerState {
  return emptyState()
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
