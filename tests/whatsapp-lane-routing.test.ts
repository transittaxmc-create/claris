import test from "node:test"
import assert from "node:assert/strict"
import { resolveWhatsAppBusinessLane, type WhatsAppSenderLaneMapping } from "../lib/crm/whatsapp-lane-routing.ts"

const mappings: WhatsAppSenderLaneMapping[] = [
  { phoneNumberId: "synthetic-tax-sender", lane: "taxes" },
  { phoneNumberId: "synthetic-transport-sender", lane: "transport_reservations" },
]

test("routes the Tax WhatsApp sender only to Tax Preparation", () => {
  assert.deepEqual(
    resolveWhatsAppBusinessLane("synthetic-tax-sender", mappings),
    { status: "mapped", phoneNumberId: "synthetic-tax-sender", lane: "taxes" },
  )
})

test("routes the reservations WhatsApp sender only to Transport", () => {
  assert.deepEqual(
    resolveWhatsAppBusinessLane("synthetic-transport-sender", mappings),
    { status: "mapped", phoneNumberId: "synthetic-transport-sender", lane: "transport_reservations" },
  )
})

test("does not infer a business lane for an unknown sender", () => {
  assert.deepEqual(
    resolveWhatsAppBusinessLane("synthetic-unknown-sender", mappings),
    { status: "unmapped", phoneNumberId: "synthetic-unknown-sender", reason: "sender_not_configured" },
  )
})

test("sends missing sender identity to review instead of guessing", () => {
  assert.deepEqual(
    resolveWhatsAppBusinessLane(null, mappings),
    { status: "unmapped", phoneNumberId: null, reason: "missing_sender_id" },
  )
  assert.deepEqual(
    resolveWhatsAppBusinessLane("   ", mappings),
    { status: "unmapped", phoneNumberId: null, reason: "missing_sender_id" },
  )
})

test("flags duplicate sender mappings as ambiguous", () => {
  assert.deepEqual(
    resolveWhatsAppBusinessLane("synthetic-shared-sender", [
      { phoneNumberId: "synthetic-shared-sender", lane: "taxes" },
      { phoneNumberId: "synthetic-shared-sender", lane: "transport_reservations" },
    ]),
    { status: "ambiguous", phoneNumberId: "synthetic-shared-sender", reason: "duplicate_sender_mapping" },
  )
})

test("does not accept unsupported lane values", () => {
  assert.deepEqual(
    resolveWhatsAppBusinessLane("synthetic-bad-sender", [
      { phoneNumberId: "synthetic-bad-sender", lane: "personal" as "taxes" },
    ]),
    { status: "unmapped", phoneNumberId: "synthetic-bad-sender", reason: "sender_not_configured" },
  )
})
