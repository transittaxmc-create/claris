import { NextResponse } from "next/server"
import { SAMPLE_CLIENT_ID, SAMPLE_INBOX_STAMP, SAMPLE_PHONE_DISPLAY, messageIdsToDelete, sampleInboxMessages } from "@/lib/crm/message-flow"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * One-time replacement of the owner's message inbox with the sample thread.
 * Old messages are test data. Nothing is sent to the phone here.
 */
export async function POST() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ ok: false, error: "crm_cloud_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })

  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "crm_admin_not_configured" }, { status: 503 })

  const settings = await admin.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
  const vehicle = (settings.data?.vehicle && typeof settings.data.vehicle === "object") ? settings.data.vehicle as Record<string, unknown> : {}
  if (vehicle.sampleInbox === SAMPLE_INBOX_STAMP) {
    return NextResponse.json({ ok: true, already: true, stamp: SAMPLE_INBOX_STAMP })
  }

  const now = new Date().toISOString()
  const client = await admin.from("crm_clients").upsert({
    id: SAMPLE_CLIENT_ID,
    user_id: userId,
    name: "Sample Rider",
    company: "",
    phone: SAMPLE_PHONE_DISPLAY,
    email: "",
    status: "Lead",
    source: "Referral",
    notes: "Sample handset 934-200-8109. Not a customer file.",
    created_at: now,
    updated_at: now,
  }, { onConflict: "id" })
  if (client.error) return NextResponse.json({ ok: false, error: "sample_client_failed" }, { status: 502 })

  const samples = sampleInboxMessages()
  const rows = samples.map((m, index) => ({
    id: m.id,
    user_id: userId,
    client_id: SAMPLE_CLIENT_ID,
    channel: m.channel,
    lane: m.lane,
    fn: m.fn,
    direction: m.direction,
    from_name: m.fromName,
    from_phone: m.fromPhone,
    body: m.body,
    draft_reply: m.draftReply,
    status: m.status,
    needs_follow_up: m.needsFollowUp,
    send_state: "",
    created_at: new Date(Date.now() - (samples.length - index) * 60_000).toISOString(),
    updated_at: now,
  }))
  const saved = await admin.from("crm_messages").upsert(rows, { onConflict: "id" })
  if (saved.error) return NextResponse.json({ ok: false, error: "sample_messages_failed" }, { status: 502 })

  const existing = await admin.from("crm_messages").select("id").eq("user_id", userId)
  if (existing.error) return NextResponse.json({ ok: false, error: "sample_list_failed" }, { status: 502 })
  const removeIds = messageIdsToDelete((existing.data || []).map((row) => String(row.id)), samples.map((m) => m.id))
  if (removeIds.length) {
    const removed = await admin.from("crm_messages").delete().eq("user_id", userId).in("id", removeIds)
    if (removed.error) return NextResponse.json({ ok: false, error: "sample_delete_failed" }, { status: 502 })
  }

  const marked = await admin.from("crm_settings").upsert({
    user_id: userId,
    vehicle: { ...vehicle, sampleInbox: SAMPLE_INBOX_STAMP },
    updated_at: now,
  }, { onConflict: "user_id" })
  if (marked.error) return NextResponse.json({ ok: false, error: "sample_stamp_failed" }, { status: 502 })

  return NextResponse.json({ ok: true, already: false, kept: samples.length, deleted: removeIds.length })
}
