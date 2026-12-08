import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import {
  classifyZapClawPersonalInbound,
  looksLikeVerificationCode,
  zapclawAccountForSignature,
  zapclawAccountsFromEnv,
  zapclawChatIdentity,
  zapclawJunkReason,
  type ZapClawAccount,
} from "../lib/crm/zapclaw-accounts.ts"
import type { CrmGroupLike } from "../lib/crm/classify-inbound.ts"

// §124 — the second ZapClaw account (8109, Miguel's personal WhatsApp on
// Business coexistence) files into its own lane: taxes for 1:1 chats,
// WORK GROUPS for the company job chats Miguel labeled, quarantine for
// unlabeled groups, and carrier/system junk discarded out of every lane.
// The transport account (1400) must behave exactly as before.

const transportSecret = "synthetic-transport-signing-secret-1400"
const personalSecret = "synthetic-personal-signing-secret-8109"
const sign = (body: string, secret: string) =>
  "sha256=" + createHmac("sha256", secret).update(body).digest("hex")

const env = {
  ZAPCLAW_WEBHOOK_SIGNING_SECRET: transportSecret,
  ZAPCLAW_PHONE_NUMBER_ID: "synthetic-phone-id-1400",
  ZAPCLAW_API_KEY: "synthetic-api-key-1400",
  ZAPCLAW_8109_WEBHOOK_SIGNING_SECRET: personalSecret,
  ZAPCLAW_8109_PHONE_NUMBER_ID: "synthetic-phone-id-8109",
  ZAPCLAW_8109_API_KEY: "synthetic-api-key-8109",
}

test("builds both accounts from env, each with its own secret and media key", () => {
  const accounts = zapclawAccountsFromEnv(env)
  assert.equal(accounts.length, 2)
  const transport = accounts.find((a) => a.kind === "transport") as ZapClawAccount
  const personal = accounts.find((a) => a.kind === "personal") as ZapClawAccount
  assert.equal(transport.phoneNumberId, "synthetic-phone-id-1400")
  assert.equal(transport.apiKey, "synthetic-api-key-1400")
  assert.equal(personal.phoneNumberId, "synthetic-phone-id-8109")
  assert.equal(personal.apiKey, "synthetic-api-key-8109")
})

test("a half-configured account never receives traffic", () => {
  const accounts = zapclawAccountsFromEnv({
    ZAPCLAW_WEBHOOK_SIGNING_SECRET: transportSecret,
    ZAPCLAW_PHONE_NUMBER_ID: "synthetic-phone-id-1400",
    ZAPCLAW_8109_WEBHOOK_SIGNING_SECRET: personalSecret,
    // ZAPCLAW_8109_PHONE_NUMBER_ID missing on purpose
  })
  assert.equal(accounts.length, 1)
  assert.equal(accounts[0].kind, "transport")
  assert.equal(zapclawAccountsFromEnv({}).length, 0)
})

test("the verifying secret names the account — and only that account", () => {
  const accounts = zapclawAccountsFromEnv(env)
  const body = JSON.stringify({ event: "message.received", data: { message_id: "wamid.x" } })
  assert.equal(zapclawAccountForSignature(accounts, body, sign(body, transportSecret))?.kind, "transport")
  assert.equal(zapclawAccountForSignature(accounts, body, sign(body, personalSecret))?.kind, "personal")
  assert.equal(zapclawAccountForSignature(accounts, body, sign(body, "some-other-secret")), null)
  assert.equal(zapclawAccountForSignature(accounts, body + " ", sign(body, personalSecret)), null)
  assert.equal(zapclawAccountForSignature(accounts, body, ""), null)
})

test("chat identity: group chats keep their own id and subject", () => {
  const group = zapclawChatIdentity({
    chat_id: "120207055555555@g.us",
    chat_name: "Synthetic Dispatch Co",
    contact_name: "Dispatcher",
    user_id: "US.participant",
    from: "+15550001111",
  })
  assert.equal(group.isGroup, true)
  assert.equal(group.chatId, "120207055555555@g.us")
  assert.equal(group.chatName, "Synthetic Dispatch Co")

  const byType = zapclawChatIdentity({ conversation_id: "conv-9", chat_type: "group", chat_name: "Jobs" })
  assert.equal(byType.isGroup, true)
  assert.equal(byType.chatId, "conv-9")

  const dm = zapclawChatIdentity({ user_id: "US.contact-1", contact_name: "Tax Client" })
  assert.equal(dm.isGroup, false)
  assert.equal(dm.chatId, "US.contact-1")
  assert.equal(dm.chatName, "Tax Client")
})

const groups: CrmGroupLike[] = [
  { groupId: "120207055555555@g.us", fn: "work_groups", labelledBy: "miguel" },
  { groupId: "120207066666666@g.us", fn: "taxes", labelledBy: "miguel" },
]

test("personal DM files to taxes — Transittax clients live on this number", () => {
  const filing = classifyZapClawPersonalInbound({
    isGroup: false, chatId: "US.contact-1", groups,
    rawFrom: "+15165550101", body: "Hi, I need my taxes done", clientMatched: false,
  })
  assert.deepEqual(filing, {
    lane: "wa_personal", fn: "taxes", junk: false, junkReason: "", isJobOffer: false, needsFollowUp: false,
  })
})

test("a group Miguel labeled WORK is a detected job offer, marked apart", () => {
  const filing = classifyZapClawPersonalInbound({
    isGroup: true, chatId: "120207055555555@g.us", groups,
    rawFrom: "+17185550102", body: "Need a driver tomorrow 6 AM, JFK run", clientMatched: false,
  })
  assert.equal(filing.fn, "work_groups")
  assert.equal(filing.isJobOffer, true)
  assert.equal(filing.needsFollowUp, true)
  assert.equal(filing.junk, false)
})

test("an unlabeled group waits in quarantine for Miguel's one-tap label", () => {
  const filing = classifyZapClawPersonalInbound({
    isGroup: true, chatId: "120207099999999@g.us", groups,
    rawFrom: "+17185550103", body: "Job posted", clientMatched: false,
  })
  assert.equal(filing.fn, "")
  assert.equal(filing.isJobOffer, false)
  assert.equal(filing.needsFollowUp, true)
})

test("a group labeled TAXES files to taxes, never to jobs", () => {
  const filing = classifyZapClawPersonalInbound({
    isGroup: true, chatId: "120207066666666@g.us", groups,
    rawFrom: "+15165550104", body: "Appointment reminder", clientMatched: false,
  })
  assert.equal(filing.fn, "taxes")
  assert.equal(filing.isJobOffer, false)
})

test("group messages are never junk-screened — companies post from real phones", () => {
  const filing = classifyZapClawPersonalInbound({
    isGroup: true, chatId: "120207055555555@g.us", groups,
    rawFrom: "12345", body: "Your code is 123456", clientMatched: false,
  })
  assert.equal(filing.junk, false)
  assert.equal(filing.fn, "work_groups")
})

test("junk: alphanumeric system senders, short codes, carrier notices, verification codes", () => {
  assert.equal(zapclawJunkReason({ rawFrom: "Verizon", body: "Your bill is ready", clientMatched: false }), "system_sender")
  assert.equal(zapclawJunkReason({ rawFrom: "32665", body: "Promo: 50% off today", clientMatched: false }), "short_code")
  assert.equal(zapclawJunkReason({ rawFrom: "+1900080004000", body: "Free Verizon Msg: your hotspot is at 10%", clientMatched: false }), "carrier_notice")
  assert.equal(zapclawJunkReason({ rawFrom: "+18005550106", body: "Your verification code is 482913. Do not share it.", clientMatched: false }), "verification_code")
})

test("junk screen never touches a known client or a username-only contact", () => {
  assert.equal(zapclawJunkReason({ rawFrom: "32665", body: "Your code is 123456", clientMatched: true }), null)
  assert.equal(zapclawJunkReason({ rawFrom: null, body: "Hi, about my return", clientMatched: false }), null)
  const filing = classifyZapClawPersonalInbound({
    isGroup: false, chatId: "US.contact-2", groups,
    rawFrom: null, body: "Hi, about my return", clientMatched: false,
  })
  assert.equal(filing.junk, false)
  assert.equal(filing.fn, "taxes")
})

test("a junk DM is discarded out of the lanes but keeps its taxes fn for audit", () => {
  const filing = classifyZapClawPersonalInbound({
    isGroup: false, chatId: "", groups,
    rawFrom: "889999", body: "Your OTP code: 771204", clientMatched: false,
  })
  assert.equal(filing.junk, true)
  assert.equal(filing.junkReason, "short_code")
  assert.equal(filing.lane, "wa_personal")
})

test("verification-code detection needs a code word and stays short", () => {
  assert.equal(looksLikeVerificationCode("Your code is 123456"), true)
  assert.equal(looksLikeVerificationCode("Su código de verificación es 998877"), true)
  assert.equal(looksLikeVerificationCode("I have 123456 reasons to file early this year, let me explain them all in a very long message about my taxes and my business and my family situation in detail"), false)
  assert.equal(looksLikeVerificationCode("Pickup at 1234 Main St tomorrow"), false)
  assert.equal(looksLikeVerificationCode(""), false)
})
