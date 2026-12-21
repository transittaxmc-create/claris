import { NextResponse } from "next/server"
import { partitionUpserts } from "@/lib/crm/sync-state"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import {
  clientToRow,
  reservationToRow,
  messageToRow,
  rowToClient,
  rowToReservation,
  rowToMessage,
  type CrmClientLike,
  type CrmReservationLike,
  type CrmMessageLike,
} from "@/lib/crm/crm-cloud"
import {
  isTombstoned, mergeTombstones, tombstonesFromVehicle, type MessageTombstone,
} from "@/lib/crm/message-tombstones"

export const dynamic = "force-dynamic"

/**
 * Estado del CRM en su Supabase EXCLUSIVO (proyecto mimgwleghecseoymgdug).
 * - Sin sesión autenticada: 401. No hay service key del CRM: todo pasa
 *   por RLS con el usuario (auth.uid() = user_id), igual que el diseño
 *   del manual (Paso 2 Auth → Paso 3 tablas).
 * - El user_id se toma SIEMPRE de la sesión verificada en el servidor;
 *   nunca se acepta del cuerpo de la petición.
 * - Este archivo no toca el Supabase financiero ni app_state.
 * - Fases 2–5 (migración 20261126120000): account_number + photos en
 *   clientes, photos en reservas y tabla crm_messages. Si la migración
 *   aún no se aplicó en el proyecto, la ruta DEGRADA sin romper la fase 1:
 *   reintenta clientes/reservas sin las columnas nuevas y los mensajes
 *   quedan solo en el dispositivo (messagesPending: true).
 */

async function sessionClient() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  }
  return { supabase, userId }
}

export async function GET() {
  const s = await sessionClient()
  if ("error" in s) return s.error
  const { supabase, userId } = s
  // §279: TODAS las lecturas del pull en UN lote paralelo. Antes
  // clientes/reservas iban juntas pero mensajes, grupos, bloques y
  // settings esperaban en serie: 5 viajes a Supabase encadenados en
  // cada pull (al abrir y cada 15 s), y en el teléfono de Miguel el
  // banner de nube y la carga larga salían de esa espera.
  const [clientsRes, reservationsRes, messagesRes, groupsRes, blocksRes, settingsRes] = await Promise.all([
    supabase.from("crm_clients").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("crm_reservations").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("crm_messages").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("crm_groups").select("*").eq("user_id", userId),
    supabase.from("crm_blocks").select("*").eq("user_id", userId),
    supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle(),
  ])
  if (clientsRes.error || reservationsRes.error) {
    return NextResponse.json({ error: "crm_read_failed" }, { status: 502 })
  }
  // Mensajes: tolerante — si la tabla aún no existe (migración pendiente),
  // la bandeja queda local y el resto del estado baja igual que en fase 1.
  let messages: CrmMessageLike[] = []
  let messagesPending = false
  if (messagesRes.error) {
    messagesPending = true
  } else {
    messages = (messagesRes.data || []).map((r) => rowToMessage(r as never))
  }
  // Extras del lote P1-04: grupos, bloques y settings viajan con la
  // forma de la app. Tolerante: sin PC-1/migración del lote, las
  // tablas no existen y estos campos bajan null (la app sigue local).
  let groups: unknown[] | null = null
  let blocks: unknown[] | null = null
  let vehicle: Record<string, unknown> | null = null
  let messageTombstones: MessageTombstone[] = []
  if (!groupsRes.error) {
    groups = (groupsRes.data || []).map((g) => ({
      groupId: (g as { group_key?: string }).group_key || "",
      fn: (g as { fn?: string }).fn || "",
      labelledBy: (g as { labelled_by?: string }).labelled_by || "",
      labelledAt: (g as { labelled_at?: string }).labelled_at || "",
      subjectSnapshot: (g as { subject_snapshot?: string }).subject_snapshot || "",
    }))
  }
  if (!blocksRes.error) {
    blocks = (blocksRes.data || []).map((b) => ({
      id: (b as { block_key?: string }).block_key || "",
      date: (b as { date?: string }).date || "",
      start: (b as { start_time?: string }).start_time || "09:00",
      end: (b as { end_time?: string }).end_time || "17:00",
      kind: (b as { kind?: string }).kind || "Personal",
      note: (b as { note?: string }).note || "",
    }))
  }
  if (!settingsRes.error && settingsRes.data) {
    vehicle = (settingsRes.data as { vehicle?: Record<string, unknown> }).vehicle || null
    // La llave de TomTom (Settings → TomTom, §67) vive en el campo
    // reservado tomtomApiKey y NUNCA baja al cliente: se quita aquí
    // y el POST la preserva cuando el vehículo llega sin ella. Lo
    // mismo aplica a agentConfig (Settings → AGENTS — API KEYS, §75)
    // y a serviceKeys / serviceAccess (Settings → SERVICE KEYS,
    // §77): ninguna clave baja jamás al navegador.
    messageTombstones = tombstonesFromVehicle(vehicle)
    if (
      vehicle &&
      ("deletedMessages" in vehicle ||
        "tomtomApiKey" in vehicle ||
        "agentConfig" in vehicle ||
        "serviceKeys" in vehicle ||
        "serviceAccess" in vehicle ||
        "agentBrief" in vehicle ||
        "agentActivity" in vehicle ||
        "agentAudit" in vehicle ||
        "liveTracking" in vehicle ||
        "pushSubscriptionsEnc" in vehicle)
    ) {
      vehicle = { ...vehicle }
      delete vehicle.deletedMessages
      delete vehicle.tomtomApiKey
      delete vehicle.agentConfig
      delete vehicle.serviceKeys
      delete vehicle.serviceAccess
      delete vehicle.agentBrief
      delete vehicle.agentActivity
      delete vehicle.agentAudit
      delete vehicle.liveTracking
      delete vehicle.pushSubscriptionsEnc
    }
  }
  return NextResponse.json({
    ok: true,
    clients: (clientsRes.data || []).map((r) => rowToClient(r as never)),
    reservations: (reservationsRes.data || []).map((r) => rowToReservation(r as never)),
    messages,
    messagesPending,
    groups,
    blocks,
    vehicle,
    // §191: tumbas de mensajes borrados — ambos teléfonos limpian
    // su copia local y jamás resucitan lo que Miguel borró.
    messageTombstones,
  })
}

type SyncBody = {
  upsertClients?: CrmClientLike[]
  deleteClientIds?: string[]
  upsertReservations?: CrmReservationLike[]
  deleteReservationIds?: string[]
  upsertMessages?: CrmMessageLike[]
  deleteMessageIds?: string[]
  upsertGroups?: { groupId: string; fn: string; labelledBy: string; labelledAt: string; subjectSnapshot: string }[]
  deleteGroupKeys?: string[]
  upsertBlocks?: { id: string; date: string; start: string; end: string; kind: string; note: string }[]
  deleteBlockKeys?: string[]
  vehicle?: Record<string, unknown>
}

export async function POST(req: Request) {
  const s = await sessionClient()
  if ("error" in s) return s.error
  const { supabase, userId } = s
  let body: SyncBody | null = null
  try {
    body = (await req.json()) as SyncBody
  } catch {}
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }
  const now = new Date().toISOString()
  // Confirmación por ids (lote P0-01): la pantalla SOLO marca como
  // sincronizados los ids que aquí se anoten como escritos/borrados.
  const written = { clients: [] as string[], reservations: [] as string[], messages: [] as string[] }
  const deleted = { clients: [] as string[], reservations: [] as string[], messages: [] as string[] }
  let tipPending = false
  let tipPendingReservationIds: string[] = []
  try {
    if (Array.isArray(body.upsertClients) && body.upsertClients.length) {
      // §157 guarda anti-pisada: el push sube la colección completa;
      // si la nube ya tiene una ficha MÁS NUEVA (editada en el otro
      // teléfono) que la que trae este push, esa fila no se escribe.
      // El id se confirma igual: la nube ya tiene algo mejor y el
      // próximo pull sana la copia local de este teléfono.
      const clientIds = body.upsertClients.map((c) => c.id)
      const { data: existingClients, error: existingClientsError } = await supabase
        .from("crm_clients").select("id,updated_at").eq("user_id", userId).in("id", clientIds)
      if (existingClientsError) throw existingClientsError
      const existingClientAt = new Map((existingClients || []).map((row) => [row.id, row.updated_at]))
      const { write: clientsToWrite } = partitionUpserts(body.upsertClients, existingClientAt)
      const rows = clientsToWrite.map((c) => ({ ...clientToRow(c), user_id: userId, updated_at: now }))
      const { error } = rows.length
        ? await supabase.from("crm_clients").upsert(rows, { onConflict: "id" })
        : { error: null }
      if (error) {
        // Degradación pre-migración: sin las columnas nuevas y reintento.
        const legacyRows = rows.map(({ account_number: _a, photos: _p, person_category: _pc, ...rest }) => rest)
        const retry = await supabase.from("crm_clients").upsert(legacyRows, { onConflict: "id" })
        if (retry.error) {
          // Sin las columnas del lote P1-02 (address/special_fare/…):
          // la ficha viaja con la forma base hasta pegar la migración.
          const baseRows = legacyRows.map(({ address: _ad, special_fare: _sf, fare_reason: _fr, vip: _v, lane_label: _ll, referred_by: _rb, ...rest }) => rest)
          const retry2 = await supabase.from("crm_clients").upsert(baseRows, { onConflict: "id" })
          if (retry2.error) throw retry2.error
        }
      }
      written.clients = body.upsertClients.map((c) => c.id)
    }
    if (Array.isArray(body.upsertReservations) && body.upsertReservations.length) {
      // Trip Detail writes are strict: never strip tip, coordinates, payment,
      // or stage fields and then acknowledge a successful cloud save.
      // Paid-lock (from PR #95, adopted 2026-12-01): once a trip is paid,
      // ordinary device sync may not rewrite its financial/payment fields —
      // only the audited correction/settlement paths may change them.
      const reservationIds = body.upsertReservations.map((r) => r.id)
      const { data: existingReservations, error: existingReservationsError } = await supabase
        .from("crm_reservations").select("id,paid,status,updated_at").eq("user_id", userId).in("id", reservationIds)
      if (existingReservationsError) throw existingReservationsError
      const existingById = new Map((existingReservations || []).map((row) => [row.id, row]))
      // §157: misma guarda — una reserva más nueva en la nube (otro
      // teléfono) no la revierte el push completo de una copia vieja.
      const existingReservationAt = new Map((existingReservations || []).map((row) => [row.id, row.updated_at]))
      const { write: reservationsToWrite } = partitionUpserts(body.upsertReservations, existingReservationAt)
      const rows = reservationsToWrite.map((r) => {
        const row: Record<string, unknown> = { ...reservationToRow(r), user_id: userId }
        const prev = existingById.get(r.id)
        if (prev?.paid === true) {
          for (const field of [
            "paid", "paid_at", "payment_method", "pay_via", "pay_ref",
            "cash_tendered", "cash_change", "fare", "fare_all_in", "tolls",
            "toll_hits", "wait_minutes", "tip_amount",
          ]) delete row[field]
        }
        // A closed trip stays closed. A device with an older copy must
        // not reopen it. An open trip is allowed to become Completed.
        if (prev && (prev.status === "Completed" || prev.status === "Cancelled") && row.status !== "Completed" && row.status !== "Cancelled") {
          delete row.status
        }
        return row
      })
      const { error } = rows.length
        ? await supabase.from("crm_reservations").upsert(rows, { onConflict: "id" })
        : { error: null }
      if (error) throw error
      written.reservations = body.upsertReservations.map((r) => r.id)
    }
    if (Array.isArray(body.deleteClientIds) && body.deleteClientIds.length) {
      const { error } = await supabase.from("crm_clients").delete().eq("user_id", userId).in("id", body.deleteClientIds)
      if (error) throw error
      deleted.clients = body.deleteClientIds
    }
    if (Array.isArray(body.deleteReservationIds) && body.deleteReservationIds.length) {
      const { error } = await supabase.from("crm_reservations").delete().eq("user_id", userId).in("id", body.deleteReservationIds)
      if (error) throw error
      deleted.reservations = body.deleteReservationIds
    }
  } catch {
    return NextResponse.json({ error: "crm_write_failed" }, { status: 502 })
  }
  // Mensajes: grupo aislado — si la tabla aún no existe, NO se cae la sync
  // de clientes/reservas; la bandeja sigue local y se avisa con el conteo
  // en null + messagesPending.
  let messagesPending = false
  try {
    if (Array.isArray(body.upsertMessages) && body.upsertMessages.length) {
      // §191: una tumba manda — copia vieja del otro teléfono o
      // reimportación NO resucita un mensaje borrado. Se confirma
      // como escrito para que el teléfono deje de reintentarlo.
      const tombRes = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
      const tombstones = tombstonesFromVehicle((tombRes.data as { vehicle?: unknown } | null)?.vehicle)
      if (tombstones.length) {
        const alive = body.upsertMessages.filter((m) => !isTombstoned(tombstones, m as never))
        written.messages.push(...body.upsertMessages.filter((m) => isTombstoned(tombstones, m as never)).map((m) => m.id))
        body.upsertMessages = alive
      }
    }
    if (Array.isArray(body.upsertMessages) && body.upsertMessages.length) {
      // §157: misma guarda en mensajes. La nube estampa updated_at al
      // escribir; un push viejo trae el updatedAt de su copia, más
      // viejo que el sello de la edición del otro teléfono, y no pisa.
      const messageIds = body.upsertMessages.map((m) => m.id)
      const { data: existingMessages, error: existingMessagesError } = await supabase
        .from("crm_messages").select("id,updated_at").eq("user_id", userId).in("id", messageIds)
      if (existingMessagesError) throw existingMessagesError
      const existingMessageAt = new Map((existingMessages || []).map((row) => [row.id, row.updated_at]))
      const part = partitionUpserts(body.upsertMessages, existingMessageAt)
      /* §221: archivar (discarded) NUNCA se salta por «viejo» — si el
         otro teléfono selló la fila después del toque de archivar, la
         guarda anti-pisada descartaba el archivo, lo confirmaba como
         escrito y el pull resucitaba el pending. Discarded siempre escribe. */
      const discardedStale = part.skippedStale.filter((m) => (m as { status?: string }).status === "discarded")
      const messagesToWrite = [...part.write, ...discardedStale]
      const staleMessages = part.skippedStale.filter((m) => (m as { status?: string }).status !== "discarded")
      const rows = messagesToWrite.map((m) => ({ ...messageToRow(m), user_id: userId, updated_at: now }))
      // Los saltados por viejos se confirman igual (la nube ya tiene
      // la versión buena); si TODOS eran viejos, regularRows va vacío
      // y sin esto el teléfono creería que su push no se confirmó.
      written.messages.push(...staleMessages.map((m) => m.id))
      const scannerRows = rows.filter((row) => row.source_type === "reservation_scan" || row.source_type === "job_offer")
      const regularRows = rows.filter((row) => row.source_type !== "reservation_scan" && row.source_type !== "job_offer")

      // Dispatch lifecycle fields are server-owned. A stale browser snapshot
      // must never move an approved/queued/sending/sent message backwards.
      // PostgREST only updates columns present in the payload, so omit these
      // columns from every ordinary state-sync upsert. The dedicated
      // /api/crm/send approval endpoint is the only client-facing queue writer.
      const withoutDispatchState = (row: Record<string, unknown>) => {
        // §191: ARCHIVAR (status="discarded") SÍ viaja a la nube —
        // quitarlo era el origen de «borro y vuelve»: el pull traía
        // el pending viejo. El resto del ciclo de despacho sigue
        // siendo del servidor y jamás retrocede por un snapshot.
        const keepDiscarded = row.status === "discarded"
        const {
          status: _status,
          approved_at: _approvedAt,
          approved_reply: _approvedReply,
          sent_at: _sentAt,
          send_state: _sendState,
          send_error: _sendError,
          send_via: _sendVia,
          dispatched_at: _dispatchedAt,
          dispatch_claim_token: _dispatchClaimToken,
          dispatch_claimed_at: _dispatchClaimedAt,
          dispatch_result_at: _dispatchResultAt,
          dispatch_device_id: _dispatchDeviceId,
          dispatch_attempts: _dispatchAttempts,
          provider_message_id: _providerMessageId,
          ...clientFields
        } = row
        return keepDiscarded ? { ...clientFields, status: "discarded" } : clientFields
      }

      // Legacy conversation rows keep their pre-migration fallback behavior.
      if (regularRows.length) {
        const safeRows = regularRows.map((row) => withoutDispatchState(row))
        const { error } = await supabase.from("crm_messages").upsert(safeRows, { onConflict: "id" })
        if (error) {
          const legacyRows = safeRows.map(({ needs_follow_up: _f, ...rest }) => rest)
          const retry = await supabase.from("crm_messages").upsert(legacyRows, { onConflict: "id" })
          if (retry.error) {
            const baseRows = legacyRows.map(({ lane: _l, fn: _fn, direction: _d, ext_id: _ei, ext_source: _es, chat_id: _ci, chat_name: _cn, ref_code: _rc, delivered_at: _da, read_at: _ra, campaign_ref: _cr, ...rest }) => rest)
            const retry2 = await supabase.from("crm_messages").upsert(baseRows, { onConflict: "id" })
            if (retry2.error) throw retry2.error
          }
        }
        written.messages.push(...regularRows.map((row) => row.id))
      }

      // Scanner provenance is preserved, but dispatch lifecycle fields remain
      // server-owned here too; scanner sync must not rewrite phone results.
      if (scannerRows.length) {
        const safeScannerRows = scannerRows.map((row) => withoutDispatchState(row))
        const { error } = await supabase.from("crm_messages").upsert(safeScannerRows, { onConflict: "id" })
        if (error) {
          // Degradación pre-migración (defecto del 2026-12-05): las columnas
          // de procedencia del escáner (source_type y compañeras) viven solo
          // en la propuesta de migración del 2026-11-29, NUNCA aplicada a la
          // tabla viva — PostgREST rechaza el upsert entero con PGRST204 y,
          // como este bloque compartía try con los borrados, UN mensaje de
          // escáner en la lista del teléfono dejaba SIN EJECUTAR todo
          // borrado de mensajes para siempre. Reintento sin las columnas de
          // procedencia: el mensaje del escáner sincroniza como mensaje
          // ordinario (su procedencia queda en el dispositivo, igual que el
          // comportamiento pre-migración documentado) y la sync no se cae.
          const baseScannerRows = safeScannerRows.map((row) => {
            const {
              source_type: _st, source_platform: _sp, source_reference: _sr,
              source_metadata: _sm, extraction_original: _eo, extraction_reviewed: _er,
              evidence: _ev, evidence_hashes: _eh, dedupe_key: _dk,
              source_review_state: _srs, scan_attempt_key: _sak,
              ...rest
            } = row as Record<string, unknown>
            return rest
          })
          const retry = await supabase.from("crm_messages").upsert(baseScannerRows, { onConflict: "id" })
          if (retry.error) throw retry.error
        }
        written.messages.push(...scannerRows.map((row) => row.id))
      }
    }
  } catch {
    messagesPending = true
  }
  // Borrados de mensajes: try PROPIO, separado de las subidas (2026-12-05).
  // Antes compartían el try de los upserts: cualquier fallo de subida (p.
  // ej. el PGRST204 del escáner de arriba) abortaba el bloque entero y el
  // DELETE jamás corría — el mensaje "no se iba" ni del teléfono (el pull
  // lo resucitaba) ni de la nube. Un fallo aquí marca messagesPending pero
  // NUNCA arrastra los ids que sí se borraron: van en deleted.messages y
  // la pantalla solo retira de sus pendientes los confirmados.
  try {
    if (Array.isArray(body.deleteMessageIds) && body.deleteMessageIds.length) {
      const ids = [...new Set(body.deleteMessageIds.filter((id): id is string => typeof id === "string" && !!id))]
      if (ids.length) {
        // §156 (Miguel, 2026-12-10 14:13: «Delete not working»):
        // el dueño borra el registro que elija, esté APPROVED,
        // en outbox o despachado. La fila se borra de la nube y
        // el id confirmado vuelve en deleted.messages; la tumba
        // del aparato impide que un pull viejo lo resucite.
        // §191: tumba durable ANTES de borrar — id + ext_id quedan
        // en la nube; ni el otro teléfono ni el importador de
        // historial pueden resucitarlo. Se confirma el borrado
        // aunque la fila ya no exista (la tumba es la prueba).
        const { data: doomed } = await supabase
          .from("crm_messages").select("id,ext_id,provider_message_id")
          .eq("user_id", userId).in("id", ids)
        const curSettings = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
        const curVehicle = ((curSettings.data as { vehicle?: Record<string, unknown> } | null)?.vehicle || {}) as Record<string, unknown>
        const merged = mergeTombstones(tombstonesFromVehicle(curVehicle), [
          ...ids.map((id) => ({ id, extId: "", at: now })),
          ...(doomed || []).map((r) => ({
            id: String((r as { id: string }).id),
            extId: String((r as { ext_id?: string }).ext_id || (r as { provider_message_id?: string }).provider_message_id || ""),
            at: now,
          })),
        ])
        const { error: tombError } = await supabase.from("crm_settings").upsert(
          { user_id: userId, vehicle: { ...curVehicle, deletedMessages: merged }, updated_at: now },
          { onConflict: "user_id" },
        )
        if (tombError) throw tombError
        const { error } = await supabase
          .from("crm_messages")
          .delete()
          .eq("user_id", userId)
          .in("id", ids)
        if (error) throw error
        deleted.messages = ids
      }
    }
  } catch {
    messagesPending = true
  }
  // Grupos / bloques / settings (P1-04): grupo aislado y tolerante —
  // sin PC-1 + migración del lote, no se cae la sync principal; la
  // respuesta lo avisa con extrasPending para que la app no marque
  // nada como sincronizado.
  let extrasPending = false
  try {
    if (Array.isArray(body.upsertGroups)) {
      for (const g of body.upsertGroups) {
        if (!g.groupId) continue
        const { error } = await supabase.from("crm_groups").upsert(
          { user_id: userId, group_key: g.groupId, fn: g.fn || "", labelled_by: g.labelledBy || "", labelled_at: g.labelledAt || null, subject_snapshot: g.subjectSnapshot || "", updated_at: now },
          { onConflict: "user_id,group_key" },
        )
        if (error) throw error
      }
    }
    if (Array.isArray(body.deleteGroupKeys) && body.deleteGroupKeys.length) {
      const { error } = await supabase.from("crm_groups").delete().eq("user_id", userId).in("group_key", body.deleteGroupKeys)
      if (error) throw error
    }
    if (Array.isArray(body.upsertBlocks)) {
      for (const b of body.upsertBlocks) {
        if (!b.id) continue
        const { error } = await supabase.from("crm_blocks").upsert(
          { user_id: userId, block_key: b.id, date: b.date || "", start_time: b.start || "", end_time: b.end || "", kind: b.kind || "", note: b.note || "", updated_at: now },
          { onConflict: "user_id,block_key" },
        )
        if (error) throw error
      }
    }
    if (Array.isArray(body.deleteBlockKeys) && body.deleteBlockKeys.length) {
      const { error } = await supabase.from("crm_blocks").delete().eq("user_id", userId).in("block_key", body.deleteBlockKeys)
      if (error) throw error
    }
    if (body.vehicle && typeof body.vehicle === "object") {
      // Preserva los campos reservados (§67, §75 y §77): el cliente
      // nunca los recibe (el GET los quita), así que un guardado del
      // vehículo sin ellos no debe borrarlos de la fila.
      let vehicleToSave: Record<string, unknown> = body.vehicle as Record<string, unknown>
      if (
        !("tomtomApiKey" in vehicleToSave) ||
        !("agentConfig" in vehicleToSave) ||
        !("serviceKeys" in vehicleToSave) ||
        !("serviceAccess" in vehicleToSave) ||
        !("agentBrief" in vehicleToSave) ||
        !("agentActivity" in vehicleToSave) ||
        !("agentAudit" in vehicleToSave) ||
        !("liveTracking" in vehicleToSave) ||
        !("deletedMessages" in vehicleToSave) ||
        !("pushSubscriptionsEnc" in vehicleToSave)
      ) {
        const cur = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
        const curVehicle = (cur.data as { vehicle?: Record<string, unknown> } | null)?.vehicle
        if (curVehicle) {
          if (!("tomtomApiKey" in vehicleToSave) && typeof curVehicle.tomtomApiKey === "string" && curVehicle.tomtomApiKey) {
            vehicleToSave = { ...vehicleToSave, tomtomApiKey: curVehicle.tomtomApiKey }
          }
          if (!("agentConfig" in vehicleToSave) && curVehicle.agentConfig && typeof curVehicle.agentConfig === "object") {
            vehicleToSave = { ...vehicleToSave, agentConfig: curVehicle.agentConfig }
          }
          if (!("serviceKeys" in vehicleToSave) && curVehicle.serviceKeys && typeof curVehicle.serviceKeys === "object") {
            vehicleToSave = { ...vehicleToSave, serviceKeys: curVehicle.serviceKeys }
          }
          if (!("serviceAccess" in vehicleToSave) && curVehicle.serviceAccess && typeof curVehicle.serviceAccess === "object") {
            vehicleToSave = { ...vehicleToSave, serviceAccess: curVehicle.serviceAccess }
          }
          if (!("agentBrief" in vehicleToSave) && curVehicle.agentBrief && typeof curVehicle.agentBrief === "object") {
            vehicleToSave = { ...vehicleToSave, agentBrief: curVehicle.agentBrief }
          }
          if (!("agentActivity" in vehicleToSave) && Array.isArray(curVehicle.agentActivity)) {
            vehicleToSave = { ...vehicleToSave, agentActivity: curVehicle.agentActivity }
          }
          if (!("agentAudit" in vehicleToSave) && Array.isArray(curVehicle.agentAudit)) {
            vehicleToSave = { ...vehicleToSave, agentAudit: curVehicle.agentAudit }
          }
          if (!("liveTracking" in vehicleToSave) && curVehicle.liveTracking && typeof curVehicle.liveTracking === "object") {
            vehicleToSave = { ...vehicleToSave, liveTracking: curVehicle.liveTracking }
          }
          if (!("deletedMessages" in vehicleToSave) && Array.isArray(curVehicle.deletedMessages)) {
            vehicleToSave = { ...vehicleToSave, deletedMessages: curVehicle.deletedMessages }
          }
          // §287: suscripciones push cifradas del servidor — la
          // sync del telefono nunca las borra ni las ve.
          if (typeof curVehicle.pushSubscriptionsEnc === "string" && curVehicle.pushSubscriptionsEnc) {
            vehicleToSave = { ...vehicleToSave, pushSubscriptionsEnc: curVehicle.pushSubscriptionsEnc }
          } else {
            delete vehicleToSave.pushSubscriptionsEnc
          }
        }
      }
      const { error } = await supabase.from("crm_settings").upsert(
        { user_id: userId, vehicle: vehicleToSave, updated_at: now },
        { onConflict: "user_id" },
      )
      if (error) throw error
    }
  } catch {
    extrasPending = true
  }

  // Conteo de verificación: la pantalla lo compara contra su lista local
  // antes de dar la migración/sync por buena (regla del manual).
  const [clientsCount, reservationsCount, messagesCount] = await Promise.all([
    supabase.from("crm_clients").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("crm_reservations").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("crm_messages").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ])
  if (messagesCount.error) messagesPending = true
  return NextResponse.json({
    ok: true,
    counts: {
      clients: clientsCount.count ?? null,
      reservations: reservationsCount.count ?? null,
      messages: messagesPending ? null : (messagesCount.count ?? null),
    },
    messagesPending,
    extrasPending,
    tipPending,
    tipPendingReservationIds,
    written,
    deleted,
  })
}
