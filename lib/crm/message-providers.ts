import type { SupabaseClient } from "@supabase/supabase-js"
import { createHash, createHmac, timingSafeEqual } from "node:crypto"

export const CRM_PROVIDER_BODY_LIMIT = 1_000_000
const PHONE_DIGITS = /^\d{8,15}$/

export function normalizeProviderPhone(value: unknown): string {
  const digits = String(value || "").replace(/\D/g, "")
  return PHONE_DIGITS.test(digits) ? digits : ""
}

const OWNER_TEST_HANDSET = "19342008109"

export function isOwnerTestHandset(phone: unknown): boolean {
  const digits = normalizeProviderPhone(phone)
  if (!digits) return false
  return (digits.length === 10 ? "1" + digits : digits) === OWNER_TEST_HANDSET
}

function phoneMatchKeys(value: unknown): string[] {
  const digits = normalizeProviderPhone(value)
  if (!digits) return []
  if (digits.length === 10) return [digits, "1" + digits]
  if (digits.length === 11 && digits.startsWith("1")) return [digits, digits.slice(1)]
  return [digits]
}

export function isProtectedRecipientName(name: unknown): boolean {
  const words = String(name || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  return words.includes("shah")
}

export function isMessageSendEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.CRM_MESSAGE_TEST_MODE === "true" || env.CRM_LIVE_MESSAGE_SEND_ENABLED === "true"
}

export function isMessageRecipientAllowedInMode(phone: unknown, env: Record<string, string | undefined> = process.env): boolean {
  if (env.CRM_MESSAGE_TEST_MODE !== "true") return true
  const normalizeAllowedPhone = (value: unknown) => {
    const digits = normalizeProviderPhone(value)
    return digits.length === 10 ? "1" + digits : digits
  }
  const target = normalizeAllowedPhone(phone)
  if (!target) return false
  if (target === OWNER_TEST_HANDSET) return true
  const allowed = String(env.CRM_MESSAGE_TEST_PHONE_ALLOWLIST || "").split(/[;,\n]+/)
    .map(normalizeAllowedPhone).filter(Boolean)
  return allowed.includes(target)
}

export async function isProtectedCrmRecipient(
  supabase: SupabaseClient,
  userId: string,
  clientId: string | null | undefined,
  phone: unknown,
): Promise<boolean> {
  if (clientId) {
    const { data, error } = await supabase.from("crm_clients").select("id,name")
      .eq("user_id", userId).eq("id", clientId).maybeSingle()
    if (error) throw new Error("message_recipient_lookup_failed")
    if (data && isProtectedRecipientName(data.name)) return true
    // Still inspect the phone: a duplicate/legacy client record can carry the
    // same protected number even when the selected client row has another name.
  }
  const targetKeys = new Set(phoneMatchKeys(phone))
  if (!targetKeys.size) return false
  const { data, error } = await supabase.from("crm_clients").select("id,name,phone")
    .eq("user_id", userId).not("phone", "is", null).limit(5000)
  if (error) throw new Error("message_recipient_lookup_failed")
  if ((data || []).length >= 1000) return true
  return (data || []).some((row: { phone?: unknown; name?: unknown }) => phoneMatchKeys(row.phone).some(key => targetKeys.has(key)) && isProtectedRecipientName(row.name))
}

export function uniqueClientIdForPhone(rows: Array<{ id: string; phone?: string | null }>, phone: unknown): string | null {
  const keys = new Set(phoneMatchKeys(phone))
  if (!keys.size) return null
  const matches = rows.filter(row => phoneMatchKeys(row.phone).some(key => keys.has(key)))
  return matches.length === 1 ? matches[0].id : null
}

function constantTimeTextEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8")
  const right = Buffer.from(b, "utf8")
  return left.length === right.length && timingSafeEqual(left, right)
}

/** ZapClaw signs the exact raw JSON body with HMAC-SHA256, hex, prefixed sha256=. */
export function verifyZapClawSignature(rawBody: string, signature: string, secret: string): boolean {
  if (!secret || !signature || !signature.startsWith("sha256=")) return false
  const supplied = signature.slice("sha256=".length).toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(supplied)) return false
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")
  return constantTimeTextEqual(expected, supplied)
}

export function providerEventKey(parts: Array<string | number | null | undefined>): string {
  return createHash("sha256").update(parts.map(x => String(x ?? "")).join("|")).digest("hex")
}

export function parseProviderTimestamp(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null
  const n = Number(value)
  const date = typeof value === "number" || /^\d{10,13}$/.test(String(value))
    ? new Date(String(value).length === 13 ? n : n * 1000)
    : new Date(String(value))
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}
