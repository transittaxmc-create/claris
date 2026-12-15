import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { ensureIncomeLineItems, type PlatformIncomeDraft } from "../components/copiloto/platform-income.ts"
import {
  SCAN_DEADLINE_MS,
  scanAttemptTimeoutMs,
  scanBackoffMs,
  scanFailureMessage,
} from "../components/copiloto/scan-retry.ts"

/**
 * §267 (Miguel, 2026-12-15 08:33 EST): voucher de Aventus Ride
 * (Charges $24.00) con Gemini — banner rojo genérico
 * «Could not analyze document» y formulario en blanco.
 * Causa: el presupuesto de reintentos del servidor (3 intentos × 25 s,
 * con el corte revisado DESPUÉS del intento) podía pasar los 60 s de
 * la función; Vercel mata la respuesta SIN JSON y el cliente caía al
 * mensaje genérico. Gemini además devuelve 503 intermitente en imagen
 * (probado en vivo 2026-12-15 con voucher sintético redactado:
 * 503, 503, luego lectura correcta en ~8 s) y los reintentos iban
 * sin espera. Fixture redactado: sin nombre, teléfono ni dirección
 * reales.
 */

test("§267 retry budget never crosses the function limit", () => {
  assert.ok(SCAN_DEADLINE_MS <= 50000, "deadline leaves margin under maxDuration=60s")
  // First attempt gets a bounded timeout, never the old flat 25s x3.
  assert.ok((scanAttemptTimeoutMs(0) ?? 0) <= 20000)
  // At 25s elapsed another attempt still fits inside the deadline.
  const t25 = scanAttemptTimeoutMs(25000)
  assert.ok(t25 != null && 25000 + t25 <= SCAN_DEADLINE_MS)
  // Near/past the deadline no new attempt starts: the route returns
  // its JSON error instead of being killed without JSON.
  assert.equal(scanAttemptTimeoutMs(SCAN_DEADLINE_MS), null)
  assert.equal(scanAttemptTimeoutMs(SCAN_DEADLINE_MS + 10000), null)
  // Backoff grows between transient 5xx attempts (Gemini 503s).
  assert.ok(scanBackoffMs(1) >= 1000)
  assert.ok(scanBackoffMs(2) > scanBackoffMs(1))
  assert.ok(scanBackoffMs(9) <= 4000)
})

test("§267 failure banner names reader and exact cause, never generic alone", () => {
  const nonJson = scanFailureMessage({ readerName: "Gemini", status: 504 })
  assert.match(nonJson, /Gemini/)
  assert.match(nonJson, /504/)
  assert.notEqual(nonJson, "Could not analyze document")
  const dropped = scanFailureMessage({ readerName: "Gemini", fetchFailed: true })
  assert.match(dropped, /Gemini/)
  assert.match(dropped, /connection/i)
  const server = scanFailureMessage({
    readerName: "Gemini",
    status: 502,
    serverError: "Gemini could not read the photo — HTTP 503: Service Unavailable. Try again or choose another AI reader.",
  })
  assert.match(server, /HTTP 503/)
})

test("§267 redacted Aventus-shaped voucher fills every box exact", () => {
  // What the reader returns for this voucher shape (synthetic values).
  const draft: PlatformIncomeDraft = {
    schemaVersion: 1,
    platform: "aventus_ride",
    platformIdentified: true,
    platformEvidence: "Company Aventus Ride",
    documentType: "voucher",
    date: "2026-12-15",
    pickupTime: "8:15 AM",
    pickup: "100 Example Ave (1st St / 2nd St) Queens Village, QU",
    dropoff: "200 Sample St (3rd Rd / Main Pkwy) Jamaica, QU",
    confirmationNo: "111222",
    referenceId: "1234567890-987654321",
    voucherNo: "1234567890-A",
    tripId: "111222",
    lineItems: [],
    grossAmount: 24,
    deductionsTotal: 0,
    netAmount: 24,
    displayedTotal: 24,
    reconcileBasis: "displayed",
    unrecognizedFields: [],
    uncertainFields: [],
    sourceText:
      "Conf# 111222 ReConfirmed RefId 1234567890-987654321 Company Aventus Ride VIP OK to issue voucher Time Tue 12/15/26 - 8:15 AM FOP CH 101 MAS Voucher 1234567890-A Charges 24.00 Pax/Lug 1/0 Class SD Customer Contacted Confirmed",
  }
  const done = ensureIncomeLineItems(draft)
  assert.equal(done.platform, "aventus_ride")
  assert.equal(done.documentType, "voucher")
  assert.equal(done.date, "2026-12-15")
  assert.equal(done.confirmationNo, "111222")
  assert.equal(done.referenceId, "1234567890-987654321")
  assert.equal(done.voucherNo, "1234567890-A")
  assert.equal(done.lineItems.length, 1)
  assert.equal(done.lineItems[0].label, "Charges")
  assert.equal(done.lineItems[0].amount, 24)
  assert.equal(done.grossAmount, 24)
  assert.equal(done.deductionsTotal, 0)
  assert.equal(done.netAmount, 24)
  assert.equal(done.displayedTotal, 24)
})

test("§267 route and client are wired to the bounded retry + exact banner", () => {
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  const client = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.match(route, /scanAttemptTimeoutMs/)
  assert.match(route, /scanBackoffMs/)
  assert.doesNotMatch(route, /setTimeout\(\(\) => controller\.abort\(\), 25000\)/)
  assert.match(client, /scanFailureMessage/)
  assert.doesNotMatch(client, /json\?\.error \|\| "Could not analyze document"/)
})
