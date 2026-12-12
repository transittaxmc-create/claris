import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { msgViewKey } from "../lib/crm/classify-inbound.ts"
import { missingInfo } from "../lib/crm/message-info.ts"
import {
  APPROVABLE_SEND_STATE_FILTER,
  BUSINESS_PHONE_DISPLAY,
  canApproveSendState,
} from "../lib/crm/message-flow.ts"
import { isMessageRecipientAllowedInMode, isOwnerTestHandset } from "../lib/crm/message-providers.ts"
import { dialablePhone, queueApproval, resolveSendPhone } from "../lib/crm/outbox.ts"

// The production sample-inbox helpers (SAMPLE_PHONE_DISPLAY,
// sampleInboxMessages, messageIdsToDelete) were removed with the
// neutralized /api/crm/messages/reset-samples route — seeding sample
// messages into the cloud and deleting every other message is gone
// for good. The synthetic thread below lives only in this test: it
// keeps exercising the real message path (lane view, missing-info,
// send-phone resolution, approval queueing) on the owner's test
// handset without any production sample data.
const SAMPLE_PHONE_DISPLAY = "934-200-8109"

type SampleMessage = {
  id: string
  fromName: string
  fromPhone: string
  channel: string
  body: string
  draftReply: string
}

function sampleInboxMessages(): SampleMessage[] {
  const base = { fromName: "Sample Rider", fromPhone: SAMPLE_PHONE_DISPLAY, channel: "SMS" }
  return [
    { ...base, id: "sample-934-hello", body: "Hi, I need a ride tomorrow.", draftReply: "Hi, this is Miguel from ISLAND CITY TRANSIT. I can help with that ride." },
    { ...base, id: "sample-934-pickup", body: "Pickup at 1283 York Avenue at 9 am.", draftReply: "Confirmed — Miguel will pick you up at 1283 York Avenue at 9 am." },
    { ...base, id: "sample-934-dropoff", body: "Drop-off is JFK Terminal 4.", draftReply: "Got it, drop-off JFK Terminal 4. — Miguel, ISLAND CITY TRANSIT" },
    { ...base, id: "sample-934-price", body: "How much will it be?", draftReply: "The fare is $95.00 total. — Miguel" },
    { ...base, id: "sample-934-confirm", body: "Sounds good, please confirm.", draftReply: "Confirmed. Miguel will text you when he is on his way." },
    { ...base, id: "sample-934-onway", body: "Are you close?", draftReply: "Miguel is on his way and will arrive shortly." },
    { ...base, id: "sample-934-thanks", body: "Thanks for the ride!", draftReply: "Thank you for riding with ISLAND CITY TRANSIT. — Miguel" },
    {
      ...base,
      id: "sample-934-receipt",
      body: "Please send the receipt. (Approve & Queue to send it.)",
      draftReply: [
        "ISLAND CITY TRANSIT — PAYMENT RECEIPT",
        "Driver: Miguel",
        `Business: ${BUSINESS_PHONE_DISPLAY}`,
        `Customer: ${SAMPLE_PHONE_DISPLAY}`,
        "TOTAL: $95.00",
      ].join("\n"),
    },
  ]
}

/** Ids present in the inbox that are not part of the sample thread. */
function messageIdsToDelete(existingIds: string[], keepIds: string[]): string[] {
  const keep = new Set(keepIds)
  return existingIds.filter((id) => !keep.has(id))
}

test("sample inbox is one connected thread on 934-200-8109", async () => {
  const samples = sampleInboxMessages()
  assert.equal(samples.length, 8)
  const ids = new Set(samples.map((m) => m.id))
  assert.equal(ids.size, 8)
  for (const message of samples) {
    assert.equal(message.fromPhone, SAMPLE_PHONE_DISPLAY)
    assert.equal(dialablePhone(message.fromPhone), "19342008109")
    assert.equal(resolveSendPhone(message, []), "19342008109")
    assert.equal(msgViewKey(message), "sms")
    assert.equal(missingInfo(message, []).some((item) => item.key === "phone"), false)
    assert.ok(message.draftReply.includes("Miguel") || message.draftReply.includes("ISLAND CITY"))
  }
  const receipt = samples.find((m) => m.id === "sample-934-receipt")
  assert.ok(receipt)
  assert.match(receipt.draftReply, /934-200-8109/)
  assert.match(receipt.draftReply, /\(934\) 208-1400/)
  assert.match(receipt.draftReply, /PAYMENT RECEIPT/)
  assert.match(receipt.body, /Approve & Queue/)

  const deleted = messageIdsToDelete(
    ["old-daniel", "old-laura", ...samples.map((m) => m.id)],
    samples.map((m) => m.id),
  )
  assert.deepEqual(deleted, ["old-daniel", "old-laura"])
})

test("approval can be saved for an empty send state and then queued to the sample phone", async () => {
  assert.equal(canApproveSendState(""), true)
  assert.equal(canApproveSendState(null), true)
  assert.equal(canApproveSendState("pending"), true)
  assert.equal(canApproveSendState("failed"), true)
  assert.equal(canApproveSendState("queued"), false)
  assert.equal(canApproveSendState("sent"), false)
  assert.match(APPROVABLE_SEND_STATE_FILTER, /send_state\.eq\.""[,)]/)
  assert.doesNotMatch(APPROVABLE_SEND_STATE_FILTER, /send_state\.eq\.,/)

  const receipt = sampleInboxMessages().find((m) => m.id === "sample-934-receipt")!
  let sentBody = ""
  const result = await queueApproval({
    message: receipt,
    clients: [],
    reply: receipt.draftReply,
    isSynced: true,
    fetchFn: async (url, init) => {
      sentBody = init.body
      assert.equal(url, "/api/crm/send")
      return { ok: true, json: async () => ({ ok: true, queued: true }) }
    },
  })
  assert.equal(result.outcome.kind, "queued")
  assert.equal(result.phone, "19342008109")
  const queued = JSON.parse(sentBody) as { to: string; text: string; messageId: string }
  assert.equal(queued.to, "19342008109")
  assert.equal(queued.messageId, "sample-934-receipt")
  assert.match(queued.text, /TOTAL: \$95\.00/)
})

test("test mode still allows the owner's sample handset and blocks another number", () => {
  const env = { CRM_MESSAGE_TEST_MODE: "true", CRM_MESSAGE_TEST_PHONE_ALLOWLIST: "" }
  assert.equal(isOwnerTestHandset("934-200-8109"), true)
  assert.equal(isOwnerTestHandset("(934) 200-8109"), true)
  assert.equal(isMessageRecipientAllowedInMode("9342008109", env), true)
  assert.equal(isMessageRecipientAllowedInMode("2125550199", env), false)
})

test("nothing in trip detail sends a client text except the confirmed send button", () => {
  const source = readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx", import.meta.url), "utf8")
  assert.equal(source.includes("function sendArrived"), false)
  assert.equal(source.includes("press.patch.stage === \"arrived\") sendArrived"), false)
  assert.equal(source.split("ctx.queueOutgoing(").length - 1, 1)
  assert.match(source, /Don't reply/)
  const sheet = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  assert.equal(sheet.includes('className="msgbar-row"'), false)
  const approve = readFileSync(new URL("../app/api/crm/messages/approve/route.ts", import.meta.url), "utf8")
  const send = readFileSync(new URL("../app/api/crm/send/route.ts", import.meta.url), "utf8")
  assert.match(approve, /APPROVABLE_SEND_STATE_FILTER/)
  assert.match(send, /APPROVABLE_SEND_STATE_FILTER/)
  assert.match(approve, /canApproveSendState/)
})
