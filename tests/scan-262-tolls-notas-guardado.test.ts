import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import {
  buildTripFromPlatformIncome,
  ensureIncomeLineItems,
  incomeTripAmounts,
  mergeIncomeDraftEnrichment,
  mergeTollNote,
  tollNotesText,
  type PlatformIncomeDraft,
} from "../components/copiloto/platform-income.ts"
import {
  flushIncomeEvidence,
  incomeCaptureBytes,
  incomeCaptureExpired,
  newIncomeCapture,
  type LocalIncomeCapture,
} from "../components/copiloto/income-evidence-store.ts"
import { entryToTrip, tripToEntry } from "../components/copiloto/storage.ts"

/**
 * §262 (Miguel, 2026-12-14 10:13–10:16 EST): tolls en notas plaza por
 * plaza + guardado que no se pega por cuota + retención de la imagen
 * temporal. Caso real de hoy: Uber Fare 52.21 + Refunds 7.46 = 59.67,
 * Massapequa → 3rd Ave, sin plaza en la foto.
 */

function draft(partial: Partial<PlatformIncomeDraft>): PlatformIncomeDraft {
  return {
    schemaVersion: 1,
    platform: "uber",
    platformIdentified: true,
    documentType: "trip_receipt",
    date: "2026-12-14",
    lineItems: [],
    unrecognizedFields: [],
    uncertainFields: [],
    ...partial,
  }
}

test("hoy: Refunds $7.46 sin plaza — nota con monto, plaza no inventada", () => {
  const d = ensureIncomeLineItems(draft({
    pickup: "Ford Dr S, Massapequa, NY, USA",
    dropoff: "3rd Ave, New York, NY, USA",
    grossAmount: 52.21,
    displayedTotal: 59.67,
    lineItems: [],
    sourceText: "Fare $52.21\nRefunds $7.46\nTrip balance $59.67",
  }))
  assert.equal(d.notes, "Tolls: $7.46 (toll plaza not shown in screenshot)")
  assert.equal(incomeTripAmounts(d, 59.67).toll, 7.46)
  const trip = buildTripFromPlatformIncome({ id: "t1", entryId: "e1", amount: 59.67, date: "2026-12-14", draft: d, nowIso: "2026-12-14T15:00:00Z", fallbackTime: "10:00" })
  assert.equal(trip.notes, "Tolls: $7.46 (toll plaza not shown in screenshot)")
  assert.equal(trip.toll, 7.46)
  // Reabrir: la nota sobrevive el roundtrip de storage sin pisar el ref.
  const reopened = entryToTrip(tripToEntry({ ...trip, ref: "ABC123" }))
  assert.equal(reopened.notes, trip.notes)
  assert.equal(reopened.ref, "ABC123")
})

test("dos tolls con plaza: casilla suma, nota desglosa cada plaza", () => {
  const lines = [
    { id: "1", label: "Fare", kind: "base_fare" as const, amount: 40 },
    { id: "2", label: "RFK Bridge", kind: "toll" as const, amount: 6.94 },
    { id: "3", label: "Whitestone Bridge", kind: "toll" as const, amount: 6.94 },
  ]
  assert.equal(tollNotesText(lines), "Tolls: RFK Bridge $6.94 + Whitestone Bridge $6.94 = $13.88")
  const d = draft({ lineItems: lines, displayedTotal: 53.88 })
  assert.equal(incomeTripAmounts(d, 53.88).toll, 13.88)
})

test("plazas nombradas en transcripción con línea colapsada cuadran el desglose", () => {
  const note = tollNotesText(
    [{ id: "1", label: "Refunds", kind: "toll", amount: 13.88 }],
    "Refunds $13.88\nRFK Bridge $6.94\nWhitestone Bridge $6.94",
  )
  assert.equal(note, "Tolls: RFK Bridge $6.94 + Whitestone Bridge $6.94 = $13.88")
})

test("re-escanear el mismo viaje no duplica la nota y conserva lo escrito", () => {
  const a = ensureIncomeLineItems(draft({
    notes: "Client paid cash tip",
    lineItems: [
      { id: "1", label: "Fare", kind: "base_fare", amount: 52.21 },
      { id: "2", label: "Refunds", kind: "toll", amount: 7.46 },
    ],
    displayedTotal: 59.67,
  }))
  const merged = mergeIncomeDraftEnrichment(a, a)
  assert.equal(merged.notes, "Tolls: $7.46 (toll plaza not shown in screenshot) | Client paid cash tip")
  assert.equal(mergeTollNote(merged.notes, merged.lineItems), merged.notes)
})

test("retención: captura subida o vencida sale del teléfono y libera peso", async () => {
  const big = "data:image/jpeg;base64," + "A".repeat(2_000_000)
  const uploaded = { ...newIncomeCapture({ entryId: "up", originalDataUrl: big, originalMimeType: "image/jpeg", originalByteSize: 1, archiveDataUrl: big, archiveMimeType: "image/jpeg" }, "2026-12-10T12:00:00Z", "2026-12-10T23:59:59Z"), status: "uploaded" as const }
  const expired = newIncomeCapture({ entryId: "old", originalDataUrl: big, originalMimeType: "image/jpeg", originalByteSize: 1, archiveDataUrl: "", archiveMimeType: "image/jpeg" }, "2026-12-01T12:00:00Z", "2026-12-01T23:59:59Z")
  const fresh = newIncomeCapture({ entryId: "new", originalDataUrl: "", originalMimeType: "image/jpeg", originalByteSize: 1, archiveDataUrl: big, archiveMimeType: "image/jpeg" }, "2026-12-14T12:00:00Z", "2026-12-14T23:59:59Z")
  assert.equal(incomeCaptureExpired(uploaded, "2026-12-14T12:00:00Z"), true)
  assert.equal(incomeCaptureExpired(expired, "2026-12-14T12:00:00Z"), true)
  assert.equal(incomeCaptureExpired(fresh, "2026-12-14T12:00:00Z"), false)
  const deleted: string[] = []
  const out = await flushIncomeEvidence({
    listCaptures: async () => [uploaded, expired, fresh] as LocalIncomeCapture[],
    storeCapture: async () => true,
    uploadCapture: async () => { throw new Error("not due") },
    markEntryUploaded: () => true,
    entryExists: () => true,
    deleteCapture: async (id) => { deleted.push(id) },
    nowIso: () => "2026-12-14T12:00:00Z",
  })
  assert.deepEqual(deleted.sort(), ["old", "up"])
  assert.equal(out.purged, 2)
  assert.equal(out.freedBytes, incomeCaptureBytes(uploaded) + incomeCaptureBytes(expired))
  assert.equal(out.attempted, 0)
})

test("al subir la copia, la imagen temporal se borra del teléfono", async () => {
  const cap = newIncomeCapture({ entryId: "e9", originalDataUrl: "", originalMimeType: "image/jpeg", originalByteSize: 1, archiveDataUrl: "data:image/jpeg;base64,AAAA", archiveMimeType: "image/jpeg" }, "2026-12-13T12:00:00Z", "2026-12-13T23:59:59Z")
  const deleted: string[] = []
  let marked = false
  const out = await flushIncomeEvidence({
    listCaptures: async () => [cap],
    storeCapture: async () => true,
    uploadCapture: async () => ({ path: "u/platform-income/e9/x.jpg", sha256: "s", mimeType: "image/jpeg", byteSize: 3, savedAt: "2026-12-14T00:00:00Z" }),
    markEntryUploaded: () => { marked = true; return true },
    entryExists: () => true,
    deleteCapture: async (id) => { deleted.push(id) },
    nowIso: () => "2026-12-14T12:00:00Z",
  })
  assert.equal(out.uploaded, 1)
  assert.equal(marked, true)
  assert.deepEqual(deleted, ["e9"])
})

test("cableado: guardado a prueba de cuota y Save que explica qué falta", () => {
  const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
  assert.match(app, /writePlatformIncomeRecords/)
  assert.match(app, /ic_tip_tracker_backup/)
  assert.match(app, /runIncomeEvidenceFlush/)
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.match(scanner, /faltaParaGuardar/)
  assert.match(scanner, /setNotas\(completedDraft\.notes/)
  assert.match(scanner, /temporary evidence/)
  assert.doesNotMatch(scanner, /disabled=\{!listo\}/)
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  assert.match(route, /ONE lineItem per plaza/)
  // Causa exacta y escaneo conservado: nada se borra al fallar.
  assert.match(app, /unreadable_backup/)
  assert.match(app, /retrying does not duplicate/)
  assert.match(scanner, /saveErrorText/)
  assert.doesNotMatch(scanner, /method: "DELETE", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ path: uploadedEvidencePath/)
  void 0
})
