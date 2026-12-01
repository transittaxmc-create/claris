export type WhatsAppBusinessLane = "taxes" | "transport_reservations"

export type WhatsAppSenderLaneMapping = {
  phoneNumberId: string
  lane: WhatsAppBusinessLane
}

export type WhatsAppLaneResolution =
  | { status: "mapped"; phoneNumberId: string; lane: WhatsAppBusinessLane }
  | { status: "unmapped"; phoneNumberId: string | null; reason: "missing_sender_id" | "sender_not_configured" }
  | { status: "ambiguous"; phoneNumberId: string; reason: "duplicate_sender_mapping" }

/**
 * Resolve a ZapClaw Business sender to exactly one CRM business lane.
 * Never inspect message text to decide whether a message belongs to Tax
 * or Transport. Unknown/duplicate sender IDs must be reviewed, not guessed.
 */
export function resolveWhatsAppBusinessLane(
  rawPhoneNumberId: unknown,
  mappings: readonly WhatsAppSenderLaneMapping[],
): WhatsAppLaneResolution {
  const phoneNumberId =
    typeof rawPhoneNumberId === "string" && rawPhoneNumberId.trim()
      ? rawPhoneNumberId.trim().slice(0, 120)
      : null

  if (!phoneNumberId) {
    return { status: "unmapped", phoneNumberId: null, reason: "missing_sender_id" }
  }

  const matches = mappings.filter(
    (mapping) =>
      mapping &&
      typeof mapping.phoneNumberId === "string" &&
      mapping.phoneNumberId.trim() === phoneNumberId &&
      (mapping.lane === "taxes" || mapping.lane === "transport_reservations"),
  )

  if (matches.length > 1) {
    return { status: "ambiguous", phoneNumberId, reason: "duplicate_sender_mapping" }
  }

  if (matches.length === 0) {
    return { status: "unmapped", phoneNumberId, reason: "sender_not_configured" }
  }

  return { status: "mapped", phoneNumberId, lane: matches[0].lane }
}
