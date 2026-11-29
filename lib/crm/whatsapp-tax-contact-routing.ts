/**
 * Owner-managed WhatsApp Tax contact classification.
 *
 * A contact is enrolled once in Copiloto; subsequent inbound messages from
 * that exact Business sender account are routed by provider identity, never
 * by message text or a display name. Prefer Meta's durable BSUID; use an
 * E.164 phone only as a unique fallback. Unknown/ambiguous contacts stay in
 * review. This module is pure and does not read secrets or write to storage.
 */

export type TaxContactLabel = {
  senderAccountId: string
  providerContactId?: string | null
  phoneE164?: string | null
  label: "tax_client"
  enabled?: boolean
}

export type TaxContactResolution =
  | { status: "classified"; senderAccountId: string; matchedBy: "provider_contact_id" | "phone"; label: "tax_client" }
  | { status: "needs_review"; senderAccountId: string | null; reason: "missing_sender_account" | "unknown_contact" | "ambiguous_contact" }
  | { status: "disabled"; senderAccountId: string; matchedBy: "provider_contact_id" | "phone" }

function clean(value: unknown, max = 180): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

export function normalizeContactPhone(value: unknown): string {
  const digits = clean(value, 80).replace(/\D/g, "")
  if (!digits) return ""
  // Preserve country code; only normalize US 10-digit numbers.
  return digits.length === 10 ? "1" + digits : digits
}

/**
 * Resolve only within the exact WhatsApp Business sender account.
 * A unique BSUID match wins. If no BSUID match exists, a unique phone
 * match may be used as fallback. Conflicts and duplicates never auto-route.
 */
export function resolveTaxContact(
  rawSenderAccountId: unknown,
  rawProviderContactId: unknown,
  rawPhone: unknown,
  labels: readonly TaxContactLabel[],
): TaxContactResolution {
  const senderAccountId = clean(rawSenderAccountId, 120)
  if (!senderAccountId) {
    return { status: "needs_review", senderAccountId: null, reason: "missing_sender_account" }
  }

  const providerContactId = clean(rawProviderContactId, 180)
  const phoneE164 = normalizeContactPhone(rawPhone)
  const scoped = labels.filter((item) =>
    item &&
    clean(item.senderAccountId, 120) === senderAccountId &&
    item.label === "tax_client",
  )

  const byId = providerContactId
    ? scoped.filter((item) => clean(item.providerContactId, 180) === providerContactId)
    : []
  const byPhone = phoneE164
    ? scoped.filter((item) => normalizeContactPhone(item.phoneE164) === phoneE164)
    : []

  // Any duplicate or disagreement between the two identifiers is ambiguous.
  // Do not let a unique BSUID hide a phone number enrolled on multiple records.
  if (byId.length > 1 || byPhone.length > 1) {
    return { status: "needs_review", senderAccountId, reason: "ambiguous_contact" }
  }
  if (byId.length === 1 && byPhone.length === 1 && byId[0] !== byPhone[0]) {
    return { status: "needs_review", senderAccountId, reason: "ambiguous_contact" }
  }

  const match = byId[0] ?? byPhone[0]
  if (match) {
    const matchedBy = byId.length === 1 ? "provider_contact_id" : "phone"
    return match.enabled === false
      ? { status: "disabled", senderAccountId, matchedBy }
      : { status: "classified", senderAccountId, matchedBy, label: "tax_client" }
  }

  return { status: "needs_review", senderAccountId, reason: "unknown_contact" }
}
