import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Body = { messageId?: string; action?: string }

export async function POST(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ ok: false, error: "crm_cloud_not_configured" }, { status: 503 })
  const { data, error: authError } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (authError || !userId) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })

  let body: Body | null = null
  try { body = (await req.json()) as Body } catch {}
  const messageId = String(body?.messageId || "")
  if (!messageId || body?.action !== "ignore") {
    return NextResponse.json({ ok: false, error: "invalid_status_action" }, { status: 400 })
  }

  const { data: changed, error: updateError } = await supabase
    .from("crm_messages")
    .update({ status: "discarded" })
    .eq("user_id", userId)
    .eq("id", messageId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle()
  if (updateError) return NextResponse.json({ ok: false, error: "status_update_failed" }, { status: 502 })
  if (changed) return NextResponse.json({ ok: true, status: "discarded" })

  const { data: current, error: readError } = await supabase
    .from("crm_messages")
    .select("status")
    .eq("user_id", userId)
    .eq("id", messageId)
    .maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "status_update_failed" }, { status: 502 })
  if (!current) return NextResponse.json({ ok: false, error: "message_not_found" }, { status: 404 })
  if (current.status === "discarded") return NextResponse.json({ ok: true, status: "discarded", alreadyIgnored: true })
  return NextResponse.json({ ok: false, error: "message_not_ignorable" }, { status: 409 })
}
