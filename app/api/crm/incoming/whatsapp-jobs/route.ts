import { NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { evaluateJobPost } from "@/lib/crm/whatsapp-jobs"
import { isTombstoned, tombstonesFromVehicle } from "@/lib/crm/message-tombstones"

/**
 * §145 — WhatsApp job-group receiving door (Miguel, 2026-12-09/10).
 *
 * Meta/ZapClaw coexistence cannot deliver group messages, so the
 * route is Miguel's iPhone: a Shortcuts notification automation
 * POSTs each WhatsApp group notification here —
 *   { group, sender, text, lat?, lng? }
 * with header  x-copiloto-jobs-secret: <WHATSAPP_JOBS_SECRET>
 * (the same secret Miguel sets in Vercel and in the Shortcut; it is
 * never printed or logged). Filter v1 (lib/crm/whatsapp-jobs.ts)
 * decides; what qualifies lands in MESSAGES → Work groups as a
 * detected job for Miguel to decide — nothing is accepted alone.
 * The same job repeated across groups is ONE (fingerprint dedupe,
 * 12 h window). Filtered-out posts are stored discarded, out of
 * every lane, so their repeats dedupe too.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function secretOk(req: Request): boolean {
  const expected = process.env.WHATSAPP_JOBS_SECRET || ""
  const given = req.headers.get("x-copiloto-jobs-secret") || ""
  if (!expected || !given || expected.length !== given.length) return false
  return timingSafeEqual(Buffer.from(expected), Buffer.from(given))
}

const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max)
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

export async function POST(req: Request) {
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_PHONE_DISPATCH_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
  const admin = crmSupabaseAdmin()
  if (!process.env.WHATSAPP_JOBS_SECRET || !UUID.test(ownerId) || !admin) {
    return NextResponse.json({ ok: false, error: "whatsapp_jobs_not_configured" }, { status: 503 })
  }
  if (!secretOk(req)) {
    return NextResponse.json({ ok: false, error: "invalid_jobs_secret" }, { status: 401 })
  }

  let payload: Record<string, unknown>
  try {
    const raw = await req.text()
    if (Buffer.byteLength(raw, "utf8") > 100_000) {
      return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
    }
    payload = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }

  // Shortcuts is flexible about keys — accept the natural variants.
  const group = str(payload.group ?? payload.chat ?? payload.title, 160) || "WhatsApp group"
  const sender = str(payload.sender ?? payload.from ?? payload.name, 120) || "Unknown sender"
  const text = str(payload.text ?? payload.body ?? payload.message, 4096)
  if (!text) return NextResponse.json({ ok: false, error: "missing_text" }, { status: 400 })

  const verdict = evaluateJobPost({
    group, sender, text,
    lat: num(payload.lat ?? payload.latitude),
    lng: num(payload.lng ?? payload.longitude),
    pickupLat: num(payload.pickupLat),
    pickupLng: num(payload.pickupLng),
    nowMs: Date.now(),
  })

  try {
    // Same job in 20 groups = ONE (12 h window).
    const since = new Date(Date.now() - 12 * 3600_000).toISOString()
    const { data: dup, error: dupError } = await admin.from("crm_messages")
      .select("id,status").eq("user_id", ownerId)
      .eq("ext_source", "whatsapp_jobs").eq("ext_id", verdict.fingerprint)
      .gte("created_at", since).limit(1).maybeSingle()
    if (dupError) throw new Error("whatsapp_jobs_dedupe_failed")
    if (dup) {
      return NextResponse.json({
        ok: true, duplicate: true, qualifies: verdict.qualifies,
        summary: `Same job already detected — counts as one. ${verdict.summary}`,
      })
    }

    // §221: trabajo borrado por Miguel no resucita si el grupo lo repite.
    const tombRes = await admin.from("crm_settings").select("vehicle").eq("user_id", ownerId).maybeSingle()
    if (isTombstoned(tombstonesFromVehicle((tombRes.data as { vehicle?: unknown } | null)?.vehicle), { extId: verdict.fingerprint })) {
      return NextResponse.json({ ok: true, duplicate: true, deleted: true, qualifies: false, summary: "Deleted by owner — not re-imported." })
    }
    const body = `${verdict.summary}\n\n${text}`
    const { error: insertError } = await admin.from("crm_messages").insert({
      user_id: ownerId,
      client_id: null,
      reservation_id: null,
      channel: "WhatsApp",
      from_name: sender,
      from_phone: "",
      to_phone: "",
      body,
      draft_reply: "",
      approved_reply: "",
      status: verdict.qualifies ? "pending" : "discarded",
      send_state: "",
      send_error: "",
      send_via: "",
      sent_at: null,
      approved_at: null,
      needs_follow_up: verdict.qualifies,
      lane: "wa_personal",
      fn: "work_groups",
      direction: "inbound",
      ext_source: "whatsapp_jobs",
      ext_id: verdict.fingerprint,
      provider_message_id: verdict.fingerprint,
      provider_status: "received",
      provider_status_at: new Date().toISOString(),
      media: [],
      chat_id: `wa-jobs:${group}`,
      chat_name: group,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    if (insertError && insertError.code !== "23505") throw new Error("whatsapp_jobs_persist_failed")
    return NextResponse.json({
      ok: true,
      duplicate: insertError?.code === "23505",
      qualifies: verdict.qualifies,
      reasons: verdict.reasons,
      summary: verdict.summary,
    })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "whatsapp_jobs_failed" },
      { status: 503 },
    )
  }
}
