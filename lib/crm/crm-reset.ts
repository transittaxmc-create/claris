/**
 * RESET TOTAL DEL CRM (orden de Miguel, 2026-12-08 00:15 EST): el botón
 * «RESET EVERYTHING FROM SCRATCH (ALL)» de DATA tiene que dejar el CRM
 * en cero DE VERDAD — cero en la nube y cero en el teléfono — con UNA
 * excepción: Mr. Shah (cuenta ACT-0-100), su ficha, sus reservaciones y
 * sus mensajes se quedan.
 *
 * Por qué el botón viejo no lo hacía: solo barría el localStorage del
 * teléfono (clearAllData quita todas las claves claris_*, incluidas las
 * del CRM) pero JAMÁS le decía a la nube que borrara las filas. Al
 * reabrir el CRM, la lectura de la nube devolvía todo: la resurrección
 * que Miguel reporta («los borro y vuelven y salen»).
 *
 * Este módulo hace el reset por la vía probada del §94 (la misma de los
 * botones Delete): los borrados viajan por POST /api/crm/state con
 * deleteClientIds / deleteReservationIds / deleteMessageIds y la ruta
 * confirma por id en `deleted`. Lo no confirmado queda como tombstone
 * persistido (claris_crm_pending_deletes_*), que la fusión del pull
 * excluye de la nube: no resucita en el teléfono y el borrado se
 * reintenta en cada push hasta confirmarse.
 *
 * Reglas de seguridad:
 *  - Shah se identifica por IDENTIDAD: la ficha cuyo accountNumber
 *    normalizado es ACT-0-100. Se conserva esa ficha y todo récord con
 *    clientId === su id. Nada se conserva «por nombre».
 *  - Solo se manda a borrar lo que este teléfono puede VER y clasificar
 *    (está en la copia local Y en el registro de sincronizados). Un id
 *    sincronizado sin récord local visible NO se borra: identidad
 *    desconocida = no se toca; si la nube lo tiene, reaparecerá a la
 *    vista en vez de perderse en silencio.
 *  - Los mensajes de outbox (sendState no vacío, o status approved /
 *    sent) son récords de auditoría de despacho: la ruta los protege y
 *    se niega a borrarlos (409 outbox_messages_cannot_be_deleted). El
 *    reset NO los manda en el lote (uno solo envenena el lote entero);
 *    quedan fuera del teléfono y como tombstone, y el conteo se enseña
 *    ANTES de confirmar y en el reporte final.
 */

export const CRM_CLIENTS_KEY = "claris_crm_clients_v1"
export const CRM_RESERVATIONS_KEY = "claris_crm_reservations_v1"
export const CRM_MESSAGES_KEY = "claris_crm_messages_v1"
export const CRM_SYNCED_CLIENTS_KEY = "claris_crm_synced_clients_v1"
export const CRM_SYNCED_RESERVATIONS_KEY = "claris_crm_synced_reservations_v1"
export const CRM_SYNCED_MESSAGES_KEY = "claris_crm_synced_messages_v1"
export const CRM_PENDING_DELETES_CLIENTS_KEY = "claris_crm_pending_deletes_clients_v1"
export const CRM_PENDING_DELETES_RESERVATIONS_KEY = "claris_crm_pending_deletes_reservations_v1"
export const CRM_PENDING_DELETES_MESSAGES_KEY = "claris_crm_pending_deletes_messages_v1"
export const CRM_GROUPS_KEY = "claris_crm_groups_v1"
export const CRM_BLOCKS_KEY = "claris_crm_blocks_v1"

/** La única cuenta que sobrevive al reset (Mr. Shah). */
export const RESET_KEEP_ACCOUNT = "ACT-0-100"

export type StorageLike = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

type Rec = { id: string; [k: string]: unknown }

export type CrmResetPlan = {
  shah: { id: string; name: string; accountNumber: string } | null
  keep: { clients: Rec[]; reservations: Rec[]; messages: Rec[] }
  /** Ids que se mandan a borrar a la nube por la ruta de estado. */
  deleteIds: { clients: string[]; reservations: string[]; messages: string[] }
  /** Outbox protegido: la ruta no lo borra; queda como tombstone. */
  protectedMessageIds: string[]
  groupKeys: string[]
  blockIds: string[]
  counts: {
    clients: number
    reservations: number
    messages: number
    protectedMessages: number
    keepReservations: number
    keepMessages: number
  }
}

function readArr(storage: StorageLike, key: string): Rec[] {
  try {
    const raw = storage.getItem(key)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? (parsed.filter((x) => x && typeof x === "object" && typeof (x as Rec).id === "string") as Rec[]) : []
  } catch {
    return []
  }
}

function readIds(storage: StorageLike, key: string): string[] {
  try {
    const raw = storage.getItem(key)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && !!x) : []
  } catch {
    return []
  }
}

function normalizeAccount(v: unknown): string {
  return String(v || "").trim().toUpperCase().replace(/\s+/g, "")
}

/** ¿La ruta protege este mensaje? Espejo de la regla de la ruta: send_state
 *  no vacío (409) o status approved/sent (el DELETE lo filtra en silencio). */
export function isProtectedMessage(m: Rec): boolean {
  const sendState = String(m.sendState || "").trim()
  const status = String(m.status || "").trim().toLowerCase()
  return !!sendState || status === "approved" || status === "sent"
}

/**
 * Lee el estado local del CRM y arma el plan del reset. Función pura
 * sobre el storage: la usa el conteo previo de DATA (lo que se enseña
 * antes de confirmar) y la ejecución, para que ambos vean lo mismo.
 */
export function planCrmReset(storage: StorageLike): CrmResetPlan {
  const clients = readArr(storage, CRM_CLIENTS_KEY)
  const reservations = readArr(storage, CRM_RESERVATIONS_KEY)
  const messages = readArr(storage, CRM_MESSAGES_KEY)
  const synced = {
    clients: new Set(readIds(storage, CRM_SYNCED_CLIENTS_KEY)),
    reservations: new Set(readIds(storage, CRM_SYNCED_RESERVATIONS_KEY)),
    messages: new Set(readIds(storage, CRM_SYNCED_MESSAGES_KEY)),
  }
  // Los grupos no traen `id` (su llave es groupId): lectura sin el
  // filtro de récords por id que usa readArr.
  let groups: { groupId?: string }[] = []
  try {
    const parsed = JSON.parse(storage.getItem(CRM_GROUPS_KEY) || "[]") as unknown
    if (Array.isArray(parsed)) groups = parsed.filter((g) => g && typeof g === "object") as { groupId?: string }[]
  } catch {}
  const blocks = readArr(storage, CRM_BLOCKS_KEY)

  const shahRec = clients.find((c) => normalizeAccount(c.accountNumber) === RESET_KEEP_ACCOUNT) || null
  const shah = shahRec
    ? { id: shahRec.id, name: String(shahRec.name || ""), accountNumber: String(shahRec.accountNumber || "") }
    : null

  const keepClients = shah ? clients.filter((c) => c.id === shah.id) : []
  const keepReservations = shah ? reservations.filter((r) => r.clientId === shah.id) : []
  const keepMessages = shah ? messages.filter((m) => m.clientId === shah.id) : []
  const keepIds = {
    clients: new Set(keepClients.map((c) => c.id)),
    reservations: new Set(keepReservations.map((r) => r.id)),
    messages: new Set(keepMessages.map((m) => m.id)),
  }

  // Solo se borra en la nube lo visible Y sincronizado (ver cabecera).
  const deletable = (rows: Rec[], syncedSet: Set<string>, keep: Set<string>) =>
    rows.filter((r) => !keep.has(r.id) && syncedSet.has(r.id)).map((r) => r.id)

  const deleteClients = deletable(clients, synced.clients, keepIds.clients)
  const deleteReservations = deletable(reservations, synced.reservations, keepIds.reservations)
  const nonKeepSyncedMessages = messages.filter((m) => !keepIds.messages.has(m.id) && synced.messages.has(m.id))
  const protectedMessageIds = nonKeepSyncedMessages.filter(isProtectedMessage).map((m) => m.id)
  const protectedSet = new Set(protectedMessageIds)
  const deleteMessages = nonKeepSyncedMessages.filter((m) => !protectedSet.has(m.id)).map((m) => m.id)

  return {
    shah,
    keep: { clients: keepClients, reservations: keepReservations, messages: keepMessages },
    deleteIds: { clients: deleteClients, reservations: deleteReservations, messages: deleteMessages },
    protectedMessageIds,
    groupKeys: groups.map((g) => String(g.groupId || "")).filter(Boolean),
    blockIds: blocks.map((b) => b.id),
    counts: {
      clients: deleteClients.length,
      reservations: deleteReservations.length,
      messages: deleteMessages.length,
      protectedMessages: protectedMessageIds.length,
      keepReservations: keepReservations.length,
      keepMessages: keepMessages.length,
    },
  }
}

export type CrmResetCloudResult = {
  /** Ids que la ruta confirmó borrados, por colección. */
  confirmed: { clients: string[]; reservations: string[]; messages: string[] }
  /** Ids pedidos y NO confirmados: quedan como tombstones. */
  unconfirmed: { clients: string[]; reservations: string[]; messages: string[] }
  extrasPending: boolean
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean
  json: () => Promise<unknown>
}>

/**
 * Ejecuta los borrados contra la nube por la ruta de estado, en lotes
 * separados: clientes+reservas (la ruta los corre en su primer bloque),
 * mensajes SIN los protegidos (uno protegido envenena el lote con 409)
 * y extras (grupos/bloques). Nunca lanza: lo no confirmado vuelve en
 * `unconfirmed` y el llamador lo deja como tombstone.
 */
export async function executeCrmCloudReset(
  plan: CrmResetPlan,
  fetchFn: FetchLike,
): Promise<CrmResetCloudResult> {
  const confirmed = { clients: [] as string[], reservations: [] as string[], messages: [] as string[] }
  let extrasPending = false

  const post = async (body: Record<string, unknown>) => {
    try {
      const res = await fetchFn("/api/crm/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        deleted?: Record<string, string[]>
        extrasPending?: boolean
      }
      return { ok: res.ok && data.ok !== false, data }
    } catch {
      return { ok: false, data: {} as { ok?: boolean; deleted?: Record<string, string[]>; extrasPending?: boolean } }
    }
  }

  if (plan.deleteIds.clients.length || plan.deleteIds.reservations.length) {
    const body: Record<string, unknown> = {}
    if (plan.deleteIds.clients.length) body.deleteClientIds = plan.deleteIds.clients
    if (plan.deleteIds.reservations.length) body.deleteReservationIds = plan.deleteIds.reservations
    const { data } = await post(body)
    confirmed.clients = (data.deleted?.clients || []).filter((id) => plan.deleteIds.clients.includes(id))
    confirmed.reservations = (data.deleted?.reservations || []).filter((id) => plan.deleteIds.reservations.includes(id))
  }

  if (plan.deleteIds.messages.length) {
    const { data } = await post({ deleteMessageIds: plan.deleteIds.messages })
    confirmed.messages = (data.deleted?.messages || []).filter((id) => plan.deleteIds.messages.includes(id))
  }

  if (plan.groupKeys.length || plan.blockIds.length) {
    const body: Record<string, unknown> = {}
    if (plan.groupKeys.length) body.deleteGroupKeys = plan.groupKeys
    if (plan.blockIds.length) body.deleteBlockKeys = plan.blockIds
    const { data } = await post(body)
    extrasPending = !!data.extrasPending
  }

  const diff = (asked: string[], got: string[]) => asked.filter((id) => !got.includes(id))
  return {
    confirmed,
    unconfirmed: {
      clients: diff(plan.deleteIds.clients, confirmed.clients),
      reservations: diff(plan.deleteIds.reservations, confirmed.reservations),
      messages: diff(plan.deleteIds.messages, confirmed.messages),
    },
    extrasPending,
  }
}

/**
 * Escribe el resto local del reset DESPUÉS del barrido total de
 * clearAllData (que quita todas las claves claris_*): solo Shah en las
 * tres colecciones, el registro de sincronizados reducido a lo que se
 * queda, y los tombstones = borrados no confirmados + outbox protegido
 * + tombstones previos de récords sincronizados (no se pierde ninguno).
 * Grupos y bloques quedan en cero.
 */
export function writeCrmResetRemainder(
  storage: StorageLike,
  plan: CrmResetPlan,
  cloud: CrmResetCloudResult,
  previousPending: { clients: string[]; reservations: string[]; messages: string[] },
  previousSynced: { clients: string[]; reservations: string[]; messages: string[] },
): void {
  const write = (key: string, value: unknown) => {
    try {
      storage.setItem(key, JSON.stringify(value))
    } catch {}
  }
  write(CRM_CLIENTS_KEY, plan.keep.clients)
  write(CRM_RESERVATIONS_KEY, plan.keep.reservations)
  write(CRM_MESSAGES_KEY, plan.keep.messages)
  write(CRM_GROUPS_KEY, [])
  write(CRM_BLOCKS_KEY, [])

  const keepSynced = (prev: string[], keep: Rec[]) => {
    const keepSet = new Set(keep.map((r) => r.id))
    return prev.filter((id) => keepSet.has(id))
  }
  write(CRM_SYNCED_CLIENTS_KEY, keepSynced(previousSynced.clients, plan.keep.clients))
  write(CRM_SYNCED_RESERVATIONS_KEY, keepSynced(previousSynced.reservations, plan.keep.reservations))
  write(CRM_SYNCED_MESSAGES_KEY, keepSynced(previousSynced.messages, plan.keep.messages))

  const tombstones = (prev: string[], prevSynced: string[], unconfirmed: string[], extra: string[] = []) => {
    const syncedSet = new Set(prevSynced)
    const out = new Set<string>([...unconfirmed, ...extra])
    for (const id of prev) if (syncedSet.has(id)) out.add(id)
    return [...out]
  }
  write(
    CRM_PENDING_DELETES_CLIENTS_KEY,
    tombstones(previousPending.clients, previousSynced.clients, cloud.unconfirmed.clients),
  )
  write(
    CRM_PENDING_DELETES_RESERVATIONS_KEY,
    tombstones(previousPending.reservations, previousSynced.reservations, cloud.unconfirmed.reservations),
  )
  write(
    CRM_PENDING_DELETES_MESSAGES_KEY,
    tombstones(previousPending.messages, previousSynced.messages, cloud.unconfirmed.messages, plan.protectedMessageIds),
  )
}

/** Lee los registros previos (pendientes y sincronizados) ANTES del barrido. */
export function readCrmRegistries(storage: StorageLike): {
  pending: { clients: string[]; reservations: string[]; messages: string[] }
  synced: { clients: string[]; reservations: string[]; messages: string[] }
} {
  return {
    pending: {
      clients: readIds(storage, CRM_PENDING_DELETES_CLIENTS_KEY),
      reservations: readIds(storage, CRM_PENDING_DELETES_RESERVATIONS_KEY),
      messages: readIds(storage, CRM_PENDING_DELETES_MESSAGES_KEY),
    },
    synced: {
      clients: readIds(storage, CRM_SYNCED_CLIENTS_KEY),
      reservations: readIds(storage, CRM_SYNCED_RESERVATIONS_KEY),
      messages: readIds(storage, CRM_SYNCED_MESSAGES_KEY),
    },
  }
}
