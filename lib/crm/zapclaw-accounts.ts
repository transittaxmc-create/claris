import { verifyZapClawSignature } from "./message-providers.ts"
import { classifyInbound, type CrmFn, type CrmGroupLike } from "./classify-inbound.ts"

/**
 * ZapClaw multi-account routing (§124).
 *
 * Miguel runs TWO ZapClaw accounts, one WhatsApp number each, both pointing
 * at the same webhook URL:
 *  - "transport": the business account (transittax.mc@gmail.com) holding
 *    (934) 208-1400 — Island City Transit transport lane, exactly as before.
 *  - "personal": the second account (mc.driver@outlook.com) holding
 *    (934) 200-8109 — his personal WhatsApp, now Business by coexistence.
 *    It mixes Transittax clients (1:1 chats) with ~20 company group chats
 *    that post job offers. It files under the app's personal lane
 *    (wa_personal) and NEVER mixes with the 1400 transport lane.
 *
 * The account is identified by its webhook signing secret: each account has
 * its own secret, so the secret that verifies the HMAC names the account,
 * and the payload's phone_number_id must match that same account. No owner
 * or lane is ever inferred from message text.
 */

export type ZapClawAccountKind = "transport" | "personal"

export type ZapClawAccount = {
  /** Stable internal id, used in provider-event dedupe keys. */
  id: string
  kind: ZapClawAccountKind
  phoneNumberId: string
  secret: string
  /** API key for media downloads on this account ("" when not configured). */
  apiKey: string
}

type EnvLike = Record<string, string | undefined>

function clean(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : ""
}

/**
 * Build the configured account list from the environment. An account is
 * configured only when BOTH its signing secret and its phone_number_id are
 * present; a half-configured account never receives traffic.
 */
export function zapclawAccountsFromEnv(env: EnvLike): ZapClawAccount[] {
  const accounts: ZapClawAccount[] = []
  const legacySecret = clean(env.ZAPCLAW_WEBHOOK_SIGNING_SECRET)
  const legacyPhoneId = clean(env.ZAPCLAW_PHONE_NUMBER_ID)
  if (legacySecret && legacyPhoneId) {
    accounts.push({
      id: "zapclaw-1400",
      kind: "transport",
      phoneNumberId: legacyPhoneId,
      secret: legacySecret,
      apiKey: clean(env.ZAPCLAW_API_KEY),
    })
  }
  const personalSecret = clean(env.ZAPCLAW_8109_WEBHOOK_SIGNING_SECRET)
  const personalPhoneId = clean(env.ZAPCLAW_8109_PHONE_NUMBER_ID)
  if (personalSecret && personalPhoneId) {
    accounts.push({
      id: "zapclaw-8109",
      kind: "personal",
      phoneNumberId: personalPhoneId,
      secret: personalSecret,
      apiKey: clean(env.ZAPCLAW_8109_API_KEY),
    })
  }
  return accounts
}

/**
 * The account whose signing secret verifies this exact raw body, or null.
 * Two accounts may never share a secret; if they did, the first match wins
 * and the phone_number_id check in the route still has to pass.
 */
export function zapclawAccountForSignature(
  accounts: readonly ZapClawAccount[],
  rawBody: string,
  signature: string,
): ZapClawAccount | null {
  for (const account of accounts) {
    if (verifyZapClawSignature(rawBody, signature, account.secret)) return account
  }
  return null
}

export type ZapClawChatIdentity = {
  /** Group chat id for group messages; the contact id (BSUID) for 1:1. */
  chatId: string
  chatName: string
  isGroup: boolean
}

/**
 * Extract the conversation identity from a ZapClaw message payload.
 * Group chats carry their own chat/conversation id (Meta group ids often
 * end in "@g.us") and a group subject as chat_name; 1:1 chats are keyed by
 * the contact's user_id, exactly as the original route filed them.
 */
export function zapclawChatIdentity(data: Record<string, unknown>): ZapClawChatIdentity {
  const rawChatId = String(data.chat_id || data.conversation_id || data.thread_id || "").trim()
  const chatType = String(data.chat_type || "").trim().toLowerCase()
  const isGroup =
    data.is_group === true ||
    chatType === "group" ||
    /@g\.us$/i.test(rawChatId)
  if (isGroup && rawChatId) {
    return {
      chatId: rawChatId.slice(0, 240),
      chatName: String(data.chat_name || data.conversation_name || data.contact_name || "").slice(0, 160),
      isGroup: true,
    }
  }
  return {
    chatId: String(data.user_id || "").slice(0, 240),
    chatName: String(data.contact_name || "").slice(0, 160),
    isGroup: false,
  }
}

export type ZapClawJunkReason = "system_sender" | "short_code" | "verification_code" | "carrier_notice"

const CARRIER_NOTICE = /^(free\s+)?(verizon|t-mobile|at&t|att|metropcs|metro by t-mobile)\s+(msg|message|wireless)\b/i
const CODE_WORD = /\b(code|código|codigo|verification|verificación|verificacion|otp|passcode|security code|access code)\b/i
const CODE_DIGITS = /\b\d{4,8}\b/

/** A short body that carries a 4–8 digit code next to a code word. */
export function looksLikeVerificationCode(body: string): boolean {
  const text = String(body || "").trim()
  if (!text || text.length > 240) return false
  return CODE_DIGITS.test(text) && CODE_WORD.test(text)
}

/**
 * Why a 1:1 sender on the personal number is system junk, or null.
 * A sender that matches a client file is NEVER junk (checked by the
 * caller through clientMatched). Username-only contacts (no `from`)
 * are real people and are never junk by sender.
 */
export function zapclawJunkReason(input: {
  rawFrom: unknown
  body: string
  clientMatched: boolean
}): ZapClawJunkReason | null {
  if (input.clientMatched) return null
  const raw = typeof input.rawFrom === "string" ? input.rawFrom.trim() : ""
  if (raw) {
    const digits = raw.replace(/\D/g, "")
    if (!digits) return "system_sender" // alphanumeric sender id: "Verizon", "AMAZON", …
    if (digits.length <= 6) return "short_code" // carrier / promo short codes
  }
  const body = String(input.body || "")
  if (CARRIER_NOTICE.test(body.trim())) return "carrier_notice"
  if (looksLikeVerificationCode(body)) return "verification_code"
  return null
}

export type ZapClawPersonalFiling = {
  lane: "wa_personal"
  fn: CrmFn
  junk: boolean
  junkReason: ZapClawJunkReason | ""
  /** A message from a group Miguel labeled WORK — a detected job offer. */
  isJobOffer: boolean
  /** Miguel must act on it: decide on a job offer, or label the group once. */
  needsFollowUp: boolean
}

/**
 * File one inbound message of the PERSONAL (8109) account, with the app's
 * own deterministic classifier (classify-inbound.ts): routing metadata
 * only, never message text — the single exception is the junk screen,
 * which is a depuration rule, not a lane rule.
 *  - Group Miguel labeled WORK GROUPS → job offer, marked apart.
 *  - Group Miguel labeled TAXES → taxes. Unlabeled group → quarantine
 *    (fn ""), where his one-tap label files it forever after.
 *  - 1:1 chat → taxes (Transittax clients live on this number).
 *  - Carrier/system/short-code/verification-code senders → junk: filed
 *    as "discarded" so they never reach a lane, kept for audit.
 */
export function classifyZapClawPersonalInbound(input: {
  isGroup: boolean
  chatId: string
  groups: readonly CrmGroupLike[]
  rawFrom: unknown
  body: string
  clientMatched: boolean
}): ZapClawPersonalFiling {
  const fn = classifyInbound(
    { lane: "wa_personal", isGroup: input.isGroup, chatId: input.chatId },
    input.groups,
  )
  if (input.isGroup) {
    return {
      lane: "wa_personal",
      fn,
      junk: false,
      junkReason: "",
      isJobOffer: fn === "work_groups",
      needsFollowUp: fn === "work_groups" || fn === "",
    }
  }
  const junkReason = zapclawJunkReason({
    rawFrom: input.rawFrom,
    body: input.body,
    clientMatched: input.clientMatched,
  })
  return {
    lane: "wa_personal",
    fn,
    junk: junkReason !== null,
    junkReason: junkReason ?? "",
    isJobOffer: false,
    needsFollowUp: false,
  }
}
