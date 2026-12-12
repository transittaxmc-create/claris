import { parseMessageForReservation } from "./parse-message.ts"
import { isPickupAlert } from "./pickup-alert.ts"
import { uniqueClientIdForPhone } from "./message-providers.ts"
import { contactRealName, planClientFile } from "./client-match.ts"
import { isTombstoned, tombstonesFromVehicle } from "./message-tombstones.ts"
import {
  normalizeCrmIncomingChannel,
  resolveCrmWebhookAccount,
  verifyCrmIncomingWebhookSignature,
} from "./incoming-webhook-security.ts"

export type IncomingWebhookResult = { status: number; body: Record<string, unknown> }
export type IncomingWebhookNotification = {
  userId: string
  messageId: string
  channel: "SMS" | "WhatsApp" | "Other"
  fromName: string
  fromPhone: string
  body: string
  isOrder: boolean
}
export type IncomingWebhookDeps = {
  secret?: string
  accountMap?: string
  createAdminClient: () => any
  nowMs?: number
  /**
   * Instant owner alert, fired by the server right after the row is written.
   * Best-effort: a failed alert never fails the webhook — the message is
   * already filed in the CRM. Returns how many devices were reached.
   */
  notify?: (notification: IncomingWebhookNotification) => Promise<{ sent: number } | void>
}

const MAX_BODY_BYTES = 64 * 1024
/** Idempotency identity for this route, stored in crm_messages.ext_source. */
export const CRM_WEBHOOK_EXT_SOURCE = "crm_webhook"

/**
 * The lane the CRM screens file a message under, in the app's own
 * vocabulary (crm_messages.lane): taxes live in the personal lane,
 * WhatsApp Business in its own, everything else is the SMS lane.
 */
function laneFor(fn: "transport" | "taxes", channel: "SMS" | "WhatsApp" | "Other"): string {
  if (fn === "taxes") return "wa_personal"
  if (channel === "WhatsApp") return "wa_business_transport"
  return "sms_transport"
}

/** Framework-independent handler; the dependency seam keeps all webhook tests fully offline. */
export async function handleCrmIncomingWebhook(request: Request, deps: IncomingWebhookDeps): Promise<IncomingWebhookResult> {
  const rawBody = await request.text().catch(() => "")
  if (!rawBody || Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return { status: 400, body: { error: "invalid_or_oversized_body" } }
  }
  if (!verifyCrmIncomingWebhookSignature(
    rawBody,
    request.headers.get("x-webhook-signature"),
    request.headers.get("x-webhook-timestamp"),
    deps.secret,
    deps.nowMs ?? Date.now(),
  )) return { status: 401, body: { error: "unauthorized" } }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(rawBody)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { status: 400, body: { error: "invalid_json" } }
    }
    body = parsed as Record<string, unknown>
  } catch {
    return { status: 400, body: { error: "invalid_json" } }
  }

  const providerAccountId = body.providerAccountId ?? body.phoneNumberId
  const account = resolveCrmWebhookAccount(providerAccountId, deps.accountMap)
  if (!account) return { status: 403, body: { error: "provider_account_not_configured" } }

  const externalMessageId = body.externalMessageId ?? body.messageId ?? body.message_id
  if (typeof externalMessageId !== "string" || !externalMessageId.trim() || externalMessageId.length > 240) {
    return { status: 400, body: { error: "missing_provider_message_id" } }
  }
  // §161 llamadas: record sin contenido — quién, cuándo, contestada
  // o perdida, duración. La puerta queda lista para el registro de
  // llamadas del teléfono en cuanto Miguel autorice ese permiso.
  const isCall = body.kind === "call"
  const callOutcome = body.callOutcome === "missed" ? "missed" : "answered"
  const callSecs = Number.isFinite(Number(body.durationSeconds)) ? Math.max(0, Math.floor(Number(body.durationSeconds))) : 0
  const messageText = typeof body.body === "string" && body.body.trim()
    ? body.body.trim().slice(0, 10000)
    : isCall
      ? "📞 Call · " + (callOutcome === "missed" ? "missed" : "answered") +
        (callSecs ? " · " + Math.floor(callSecs / 60) + "m " + String(callSecs % 60).padStart(2, "0") + "s" : "")
      : ""
  const from = typeof body.from === "string" ? body.from.replace(/\D/g, "").slice(0, 20) : ""
  const fromName = typeof body.fromName === "string" ? body.fromName.trim().slice(0, 120) : ""
  const to = typeof body.to === "string" ? body.to.replace(/\D/g, "").slice(0, 20) : ""
  // §161: el saliente manual (Miguel envió desde su teléfono) también
  // se registra. direction solo puede ser inbound|outbound; cualquier
  // otro valor se trata como inbound, como siempre.
  const direction = body.direction === "outbound" ? "outbound" : "inbound"
  const contactPhone = direction === "outbound" ? to : from
  if (!messageText || !from || (direction === "outbound" && !to)) {
    return { status: 400, body: { error: "missing_fields" } }
  }
  // §200: el saliente manual se archiva con su HORA ORIGINAL del
  // teléfono (occurredAt ISO o timestampMs), no con la hora en que el
  // poller lo bajó. Si viene una hora inválida, futura o vieja de más
  // de 30 días, falla cerrado: nunca se archiva con una hora inventada.
  const nowMs = deps.nowMs ?? Date.now()
  let occurredMs: number | null = null
  if (direction === "outbound" && (body.occurredAt !== undefined || body.timestampMs !== undefined)) {
    const raw = body.occurredAt !== undefined ? Date.parse(String(body.occurredAt)) : Number(body.timestampMs)
    if (!Number.isFinite(raw) || raw > nowMs + 5 * 60 * 1000 || raw < nowMs - 30 * 24 * 60 * 60 * 1000) {
      return { status: 400, body: { error: "invalid_occurred_at" } }
    }
    occurredMs = raw
  }

  const channel = normalizeCrmIncomingChannel(body.channel ?? "WhatsApp")
  if (!channel) return { status: 400, body: { error: "unsupported_channel" } }

  const supabase = deps.createAdminClient()
  if (!supabase) return { status: 503, body: { error: "crm_server_writer_not_configured" } }

  // Preflight on the columns this route actually writes. The live table
  // carries ext_source/ext_id (the app's own provider identity pair); the
  // provider_account_id/external_message_id columns an earlier design
  // waited for were never applied, which is why this route used to fail
  // closed at 409 and write nothing.
  const schema = await supabase.from("crm_messages")
    .select("id,ext_source,ext_id")
    .eq("user_id", account.userId).limit(1)
  if (schema.error) {
    return { status: 409, body: {
      error: "secure_webhook_schema_not_ready",
      detail: "The crm_messages columns this route writes are not readable. No message was written.",
    } }
  }

  const existing = await supabase.from("crm_messages").select("id")
    .eq("user_id", account.userId)
    .eq("ext_source", CRM_WEBHOOK_EXT_SOURCE)
    .eq("ext_id", externalMessageId)
    .maybeSingle()
  if (existing.error) return { status: 502, body: { error: "webhook_idempotency_check_failed" } }
  if (existing.data) return { status: 200, body: { ok: true, duplicate: true } }
  // §191: lo borrado por Miguel no resucita por replay del poller.
  try {
    const tombRes = await supabase.from("crm_settings").select("vehicle").eq("user_id", account.userId).maybeSingle()
    if (isTombstoned(tombstonesFromVehicle((tombRes.data as { vehicle?: unknown } | null)?.vehicle), { extId: externalMessageId })) {
      return { status: 200, body: { ok: true, duplicate: true, deleted: true } }
    }
  } catch {}

  // Link the message to the client's file when the phone matches exactly
  // one client — the same rule the ZapClaw route applies. A lookup failure
  // never blocks the message itself.
  let clientId: string | null = null
  const parsed = parseMessageForReservation(messageText)
  try {
    const clients = await supabase.from("crm_clients")
      .select("id,phone,name,lane_label").eq("user_id", account.userId).not("phone", "is", null).limit(5000)
    if (!clients.error) {
      clientId = uniqueClientIdForPhone(clients.data || [], contactPhone)
      // §176 función general: match por número, ficha se actualiza
      // con datos reales o se crea sola en Copiloto (carril de la
      // línea). Un cliente por número, sin inventar. Llamadas no
      // crean ficha; un fallo aquí nunca tumba el mensaje.
      if (!isCall && contactPhone) {
        const plan = planClientFile({
          clients: clients.data || [], phone: contactPhone,
          realName: contactRealName(direction === "inbound" ? fromName : "", parsed.senderName),
          lane: account.fn === "taxes" ? "taxes" : "transport",
        })
        if (plan.action === "create") {
          const created = await supabase.from("crm_clients").insert({
            user_id: account.userId, name: plan.name, phone: plan.phone, status: "Lead",
            // §191: remitente nuevo = persona por clasificar, no
            // cliente forzado. El marcador viaja en notes (nube).
            source: channel, lane_label: plan.laneLabel, notes: "[Copiloto category: unclassified]",
          }).select("id").single()
          if (created.data?.id) clientId = created.data.id
        } else if (plan.action === "link") {
          clientId = plan.clientId
          const upd: Record<string, string> = {}
          if (plan.updateName) upd.name = plan.updateName
          if (plan.updateLane) upd.lane_label = plan.updateLane
          if (Object.keys(upd).length) await supabase.from("crm_clients").update(upd).eq("id", plan.clientId).eq("user_id", account.userId)
        }
      }
    }
  } catch { /* el mensaje manda */ }

  // §192: recogida/reservación/cambio de hora POP aunque no traiga
  // dirección ni fecha (Mrs. Shah «pick us up by 2.15 pm»).
  const isOrder = direction === "inbound" && (isPickupAlert({ body: messageText, lane: laneFor(account.fn, channel), fn: account.fn, direction }) || !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate))
  const nowIso = new Date(nowMs).toISOString()
  const eventIso = occurredMs !== null ? new Date(occurredMs).toISOString() : nowIso
  // §161 dedupe contra el outbox: si este saliente es el mismo que ya
  // salió aprobado desde la app (mismo cliente, mismo texto, ventana
  // corta alrededor de la HORA ORIGINAL), se enlaza ese record en vez
  // de crear un duplicado.
  if (direction === "outbound") {
    const anchorMs = occurredMs ?? nowMs
    const cutoff = new Date(anchorMs - 10 * 60 * 1000).toISOString()
    const pending = await supabase.from("crm_messages").select("id,created_at")
      .eq("user_id", account.userId).eq("direction", "outbound")
      .eq("to_phone", to).eq("approved_reply", messageText)
      .in("send_state", ["sending", "queued", "sent", "indeterminate"])
      .gte("created_at", cutoff).limit(2)
    const near = (pending.data || []).filter((row: { created_at?: string }) => {
      const t = row.created_at ? Date.parse(row.created_at) : NaN
      return !Number.isFinite(t) || Math.abs(t - anchorMs) <= 10 * 60 * 1000
    })
    if (!pending.error && near.length === 1) {
      pending.data = near
      await supabase.from("crm_messages").update({
        ext_source: CRM_WEBHOOK_EXT_SOURCE, ext_id: externalMessageId,
        send_state: "sent", provider_status: "sent", provider_status_at: nowIso,
        updated_at: nowIso,
      }).eq("id", pending.data[0].id).eq("user_id", account.userId)
      return { status: 200, body: { ok: true, duplicate: true, linkedExisting: true, direction } }
    }
  }
  const inserted = await supabase.from("crm_messages").insert({
    user_id: account.userId,
    client_id: clientId,
    reservation_id: null,
    lane: laneFor(account.fn, channel),
    fn: account.fn,
    direction,
    channel,
    ext_source: CRM_WEBHOOK_EXT_SOURCE,
    ext_id: externalMessageId,
    from_phone: from,
    from_name: fromName || from,
    to_phone: to,
    body: messageText,
    draft_reply: "",
    approved_reply: direction === "outbound" ? messageText : "",
    status: isCall ? (callOutcome === "missed" ? "pending" : "sent") : direction === "outbound" ? "sent" : "pending",
    send_state: direction === "outbound" ? "sent" : "",
    send_error: "",
    send_via: isCall ? "call_log" : direction === "outbound" ? "phone_manual" : "",
    sent_at: direction === "outbound" ? eventIso : null,
    needs_follow_up: isOrder || (isCall && callOutcome === "missed"),
    provider_status: direction === "outbound" ? "sent" : "received",
    provider_status_at: direction === "outbound" ? eventIso : nowIso,
    media: [],
    created_at: direction === "outbound" ? eventIso : nowIso,
    updated_at: nowIso,
  }).select("id").single()

  if (inserted.error) {
    if (inserted.error.code === "23505") return { status: 200, body: { ok: true, duplicate: true } }
    return { status: 502, body: { error: "webhook_message_write_failed" } }
  }

  // §161: un saliente propio no alerta a Miguel de su propio envío.
  if (direction === "outbound") {
    return { status: 200, body: { ok: true, duplicate: false, direction, alert: "not_configured" } }
  }
  // The row is filed. Fire the instant alert from the server — no agent
  // pass, no phone bridge. A failed alert is reported, never hidden, and
  // never unmakes the filed message.
  let alert: "sent" | "failed" | "not_configured" = "not_configured"
  if (deps.notify) {
    try {
      const result = await deps.notify({
        userId: account.userId,
        messageId: String(inserted.data?.id || ""),
        channel,
        fromName: fromName || from,
        fromPhone: from,
        body: messageText,
        isOrder,
      })
      alert = !result || result.sent > 0 ? "sent" : "failed"
    } catch { alert = "failed" }
  }
  return { status: 200, body: { ok: true, duplicate: false, isOrder, alert } }
}
