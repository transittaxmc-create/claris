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


// Tax contact labels are scoped to the exact Business sender account.
// A contact is classified once; messages are never classified by their text.
import { resolveTaxContact, type TaxContactLabel } from "../lib/crm/whatsapp-tax-contact-routing.ts"

const taxLabels: TaxContactLabel[] = [
  { senderAccountId: "synthetic-tax-account", providerContactId: "BSUID-CLIENT-1", phoneE164: "+15168526314", label: "tax_client" },
]

test("routes a labeled Tax client by durable provider contact ID", () => {
  assert.deepEqual(
    resolveTaxContact("synthetic-tax-account", "BSUID-CLIENT-1", null, taxLabels),
    { status: "classified", senderAccountId: "synthetic-tax-account", matchedBy: "provider_contact_id", label: "tax_client" },
  )
})

test("uses a unique phone fallback when the provider contact ID is not enrolled", () => {
  assert.deepEqual(
    resolveTaxContact("synthetic-tax-account", "BSUID-ROTATED", "+1 (516) 852-6314", taxLabels),
    { status: "classified", senderAccountId: "synthetic-tax-account", matchedBy: "phone", label: "tax_client" },
  )
})

test("never carries a Tax label across different Business sender accounts", () => {
  assert.deepEqual(
    resolveTaxContact("synthetic-transport-account", "BSUID-CLIENT-1", "+15168526314", taxLabels),
    { status: "needs_review", senderAccountId: "synthetic-transport-account", reason: "unknown_contact" },
  )
})

test("unknown and missing sender identities remain in manual review", () => {
  assert.deepEqual(
    resolveTaxContact("synthetic-tax-account", "UNKNOWN", null, taxLabels),
    { status: "needs_review", senderAccountId: "synthetic-tax-account", reason: "unknown_contact" },
  )
  assert.deepEqual(
    resolveTaxContact(null, "BSUID-CLIENT-1", "+15168526314", taxLabels),
    { status: "needs_review", senderAccountId: null, reason: "missing_sender_account" },
  )
})

test("duplicate provider IDs or phone matches are ambiguous, never auto-routed", () => {
  assert.equal(resolveTaxContact("synthetic-tax-account", "BSUID-CLIENT-1", null, [
    ...taxLabels,
    { ...taxLabels[0] },
  ]).status, "needs_review")
  assert.equal(resolveTaxContact("synthetic-tax-account", "OTHER", "+15168526314", [
    ...taxLabels,
    { ...taxLabels[0], providerContactId: "OTHER" },
  ]).status, "needs_review")
})


test("does not route when provider ID and phone resolve to different Tax contacts", () => {
  const twoContacts: TaxContactLabel[] = [
    { senderAccountId: "synthetic-tax-account", providerContactId: "BSUID-ONE", phoneE164: "+15168526314", label: "tax_client" },
    { senderAccountId: "synthetic-tax-account", providerContactId: "BSUID-TWO", phoneE164: "+19175550123", label: "tax_client" },
  ]
  assert.deepEqual(
    resolveTaxContact("synthetic-tax-account", "BSUID-ONE", "+19175550123", twoContacts),
    { status: "needs_review", senderAccountId: "synthetic-tax-account", reason: "ambiguous_contact" },
  )
})

test("disabled Tax contact classification is not applied", () => {
  assert.deepEqual(
    resolveTaxContact("synthetic-tax-account", "BSUID-CLIENT-1", null, [
      { ...taxLabels[0], enabled: false },
    ]),
    { status: "disabled", senderAccountId: "synthetic-tax-account", matchedBy: "provider_contact_id" },
  )
})
