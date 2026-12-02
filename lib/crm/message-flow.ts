/** Pure decisions for the CRM message path. No network. */

export const SAMPLE_INBOX_STAMP = "sample-9342008109-v1"
export const SAMPLE_CLIENT_ID = "sample-client-934"
export const SAMPLE_PHONE_DISPLAY = "9342008109"
export const BUSINESS_PHONE_DISPLAY = "(934) 208-1400"

/** PostgREST filter that matches a message still waiting for approval. */
export const APPROVABLE_SEND_STATE_FILTER =
  'send_state.is.null,send_state.eq."",send_state.eq.failed,send_state.eq.pending'

export function canApproveSendState(state: unknown): boolean {
  const value = String(state ?? "").trim().toLowerCase()
  return value === "" || value === "failed" || value === "pending"
}

export function messageIdsToDelete(existingIds: string[], keepIds: string[]): string[] {
  const keep = new Set(keepIds)
  return existingIds.filter((id) => id && !keep.has(id))
}

export type SampleMessage = {
  id: string
  clientId: string
  channel: "SMS"
  lane: "sms_transport"
  fn: "transport"
  direction: "inbound"
  fromName: string
  fromPhone: string
  body: string
  draftReply: string
  status: "pending"
  needsFollowUp: boolean
}

const RECEIPT = [
  "ISLAND CITY TRANSIT",
  BUSINESS_PHONE_DISPLAY,
  "PAYMENT RECEIPT — SAMPLE",
  "Passenger: Sample Rider",
  "Customer phone: 934-200-8109",
  "From: 260 Jericho Turnpike, Mineola, NY",
  "To: Newark Airport Terminal A",
  "Fare: $95.00",
  "TOTAL: $95.00",
  "Payment method: Zelle",
  "Thank you for choosing Island City Transit.",
].join("\n")

export function sampleInboxMessages(): SampleMessage[] {
  const phone = SAMPLE_PHONE_DISPLAY
  const base = {
    clientId: SAMPLE_CLIENT_ID,
    channel: "SMS" as const,
    lane: "sms_transport" as const,
    fn: "transport" as const,
    direction: "inbound" as const,
    fromName: "Sample Rider",
    fromPhone: phone,
    status: "pending" as const,
  }
  return [
    {
      ...base,
      id: "sample-934-book",
      needsFollowUp: true,
      body: "Hello, Sample Rider here. I need a car tomorrow at 7:30 AM from 260 Jericho Turnpike, Mineola, NY 11501 to Newark Airport Terminal A. Two passengers, please confirm. My phone is 934-200-8109.",
      draftReply: "Hi Sample, I have your ride: tomorrow at 7:30 AM, from 260 Jericho Turnpike, Mineola to Newark Airport Terminal A, for 2 passengers. Reply YES to confirm. — Miguel, Island City Transit " + BUSINESS_PHONE_DISPLAY,
    },
    {
      ...base,
      id: "sample-934-where",
      needsFollowUp: false,
      body: "Where are you?",
      draftReply: "Hi Sample, I'm on my way. — Miguel",
    },
    {
      ...base,
      id: "sample-934-omw",
      needsFollowUp: false,
      body: "I'm on my way to the pickup.",
      draftReply: "Hi Sample, perfect, I'll be waiting at the pickup. — Miguel",
    },
    {
      ...base,
      id: "sample-934-price",
      needsFollowUp: false,
      body: "How much is the ride?",
      draftReply: "Hi Sample, the ride to Newark Airport Terminal A is $95. Reply YES to confirm. — Miguel",
    },
    {
      ...base,
      id: "sample-934-cancel",
      needsFollowUp: true,
      body: "Please cancel this trip.",
      draftReply: "Hi Sample, got it. Please confirm if you want to cancel this trip. — Miguel",
    },
    {
      ...base,
      id: "sample-934-thanks",
      needsFollowUp: false,
      body: "I got the receipt. Thank you.",
      draftReply: "Hi Sample, you're welcome. — Miguel",
    },
    {
      ...base,
      id: "sample-934-receipt",
      needsFollowUp: true,
      body: "Please text me the receipt for the Newark trip. This sample sends only after I tap Approve & Queue. Phone 934-200-8109.",
      draftReply: RECEIPT,
    },
    {
      ...base,
      id: "sample-934-arrived",
      needsFollowUp: false,
      body: "Are you outside?",
      draftReply: "Hi Sample, I've arrived and I'm waiting outside. — Miguel",
    },
  ]
}
