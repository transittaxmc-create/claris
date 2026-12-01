import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession, getCrmSession } from "@/lib/crm/square"
import { normalizeProviderPhone } from "@/lib/crm/message-providers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const session = await getCrmSession()
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  const phone = normalizeProviderPhone(new URL(req.url).searchParams.get("phone"))
  if (!phone) return NextResponse.json({ error: "invalid_phone" }, { status: 400 })
  const { data, error } = await session.supabase.from("crm_message_contact_preferences")
    .select("phone,sms_consent_status,whatsapp_consent_status,sms_consent_at,whatsapp_consent_at,sms_opted_out_at,whatsapp_opted_out_at,sms_consent_source,whatsapp_consent_source,sms_consent_evidence,whatsapp_consent_evidence")
    .eq("user_id", session.userId).eq("phone", phone).maybeSingle()
  if (error) return NextResponse.json({ error: "message_consent_read_failed" }, { status: 503 })
  return NextResponse.json({ ok: true, preferences: data || {
    phone, sms_consent_status: "unknown", whatsapp_consent_status: "unknown",
    sms_consent_at: null, whatsapp_consent_at: null, sms_opted_out_at: null, whatsapp_opted_out_at: null,
    sms_consent_source: "", whatsapp_consent_source: "", sms_consent_evidence: "", whatsapp_consent_evidence: "",
  } })
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_message_consent_storage_not_configured" }, { status: 503 })
  let body: { phone?: unknown; channel?: unknown; status?: unknown; evidence?: unknown; source?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const phone = normalizeProviderPhone(body.phone)
  const channel = body.channel === "SMS" || body.channel === "WhatsApp" ? body.channel : ""
  const status = body.status === "opted_in" || body.status === "opted_out" ? body.status : ""
  const evidence = typeof body.evidence === "string" ? body.evidence.trim().slice(0, 1000) : ""
  const source = typeof body.source === "string" ? body.source.trim().slice(0, 80) : "operator_attestation"
  if (!phone || !channel || !status || (status === "opted_in" && evidence.length < 10)) {
    return NextResponse.json({ error: "valid_phone_channel_status_and_optin_evidence_required" }, { status: 400 })
  }
  const now = new Date().toISOString()
  const patch: Record<string, unknown> = { user_id: auth.session.userId, phone, updated_at: now }
  if (channel === "SMS") Object.assign(patch, {
    sms_consent_status: status,
    sms_consent_at: status === "opted_in" ? now : null,
    sms_opted_out_at: status === "opted_out" ? now : null,
    sms_consent_source: source,
    sms_consent_evidence: evidence,
  })
  else Object.assign(patch, {
    whatsapp_consent_status: status,
    whatsapp_consent_at: status === "opted_in" ? now : null,
    whatsapp_opted_out_at: status === "opted_out" ? now : null,
    whatsapp_consent_source: source,
    whatsapp_consent_evidence: evidence,
  })
  const { data, error } = await admin.from("crm_message_contact_preferences").upsert(patch, { onConflict: "user_id,phone" })
    .select("phone,sms_consent_status,whatsapp_consent_status,sms_consent_at,whatsapp_consent_at,sms_opted_out_at,whatsapp_opted_out_at,sms_consent_source,whatsapp_consent_source")
    .single()
  if (error || !data) return NextResponse.json({ error: "message_consent_write_failed" }, { status: 503 })
  return NextResponse.json({ ok: true, preferences: data })
}
