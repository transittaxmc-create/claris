/**
 * §223 C8 — the scanner door into the Book's Inbox.
 * A receipt scanned in TODAY/EXPENSES/MONEY (ReceiptScanner expense
 * route) also lands in the Libro Bandeja as a PENDING item with a
 * proposal — nothing posts without Miguel's approval there. Platform
 * INCOME scans do NOT come through here: they become trips and enter
 * the Book by day close → receivable → matched deposit (no double
 * counting). Same localStorage key the Libro store uses.
 */
import { ACC, addInboxItemToState, migrateLedgerState, uid, type InboxItem } from "./ledger"
import { buildSeed } from "./seed"

const STORAGE_KEY = "copiloto-libro-v1"

const CATEGORY_MAP: Record<string, string> = {
  fuel: "Fuel", gasolina: "Fuel", gas: "Fuel",
  tolls: "Tolls", peajes: "Tolls", "e-zpass": "Tolls", ezpass: "Tolls",
  repair: "Repair", reparacion: "Repair", maintenance: "Maintenance",
  vehicle: "Vehicle", vehiculo: "Vehicle", leasing: "Vehicle", lease: "Vehicle",
  software: "Software & office", office: "Software & office",
  equipment: "Equipment", gps: "GPS", personal: "Personal",
}

export function libroCategoryFor(raw: string): string {
  const k = String(raw || "").trim().toLowerCase()
  return CATEGORY_MAP[k] ?? "Other"
}

export function pushScannedExpenseToLibroInbox(e: {
  id: string; date: string; vendor: string; category: string; amount: number; notes?: string
}): boolean {
  try {
    if (typeof localStorage === "undefined") return false
    const cents = Math.round(Math.abs(Number(e.amount) || 0) * 100)
    if (!cents || !e.date) return false
    const raw = localStorage.getItem(STORAGE_KEY)
    const state = (raw ? migrateLedgerState(JSON.parse(raw)) : null) ?? buildSeed()
    const category = libroCategoryFor(e.category)
    const item: InboxItem = {
      id: uid("inb"),
      externalId: `SCAN-${e.id}`,
      title: `${e.vendor || "Scanned receipt"} — ${category}`,
      dateISO: e.date.slice(0, 10),
      amountCents: -cents,
      currency: "USD",
      sourceLabel: "TODAY scanner",
      proposal: {
        kind: "expense", unit: "transport", category,
        accountId: ACC.citibank, partyName: e.vendor || "Scanned receipt",
        scope: category === "Personal" ? "personal" : "business",
      },
      confidence: "medium",
      status: "pending",
      evidenceNote: e.notes ? `Scanner: ${e.notes}` : "Scanned receipt — check account and category before approving.",
    }
    const next = addInboxItemToState(state, item)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}
