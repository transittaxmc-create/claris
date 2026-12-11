// §191 (Miguel 2026-12-11 13:03–13:05 EST): «hay unos texts que
// yo ya los he borrado y vuelven y aparecen».
//
// Orígenes probados en el código:
//  1. ARCHIVAR nunca llegaba a la nube: la ruta de estado quitaba
//     `status` de TODO upsert ordinario (protección del ciclo de
//     despacho), así que status="discarded" se quedaba en el
//     teléfono y el pull traía de vuelta el pending de la nube.
//  2. BORRAR borraba la fila, pero sin tumba en la nube: el otro
//     teléfono con copia vieja (nunca sincronizada o sucia) la
//     volvía a subir, y el importador/poller de historial la
//     reinsertaba por ext_id.
//
// Arreglo en origen: tumba DURABLE en la nube (crm_settings.vehicle
// .deletedMessages, campo reservado que nunca baja como vehículo y
// que el POST preserva) con id + ext_id de cada mensaje borrado.
// La ruta de estado rechaza resucitar una tumba, el GET la baja a
// ambos teléfonos para que limpien su copia local, y los
// importadores (ZapClaw/webhook) la consultan antes de insertar.

export type MessageTombstone = { id: string; extId: string; at: string }

const MAX_TOMBSTONES = 2000

export function parseTombstones(raw: unknown): MessageTombstone[] {
  if (!Array.isArray(raw)) return []
  const out: MessageTombstone[] = []
  for (const t of raw) {
    if (!t || typeof t !== "object") continue
    const id = String((t as { id?: unknown }).id || "")
    const extId = String((t as { extId?: unknown }).extId || "")
    if (!id && !extId) continue
    out.push({ id, extId, at: String((t as { at?: unknown }).at || "") })
  }
  return out.slice(-MAX_TOMBSTONES)
}

export function mergeTombstones(
  existing: readonly MessageTombstone[],
  add: readonly MessageTombstone[],
): MessageTombstone[] {
  const byKey = new Map<string, MessageTombstone>()
  for (const t of [...existing, ...add]) {
    const key = t.id || "ext:" + t.extId
    if (!byKey.has(key)) byKey.set(key, t)
    else if (t.extId && !byKey.get(key)!.extId) byKey.set(key, { ...byKey.get(key)!, extId: t.extId })
  }
  return [...byKey.values()].slice(-MAX_TOMBSTONES)
}

export function isTombstoned(
  tombstones: readonly MessageTombstone[],
  msg: { id?: string | null; extId?: string | null; ext_id?: string | null; providerMessageId?: string | null; provider_message_id?: string | null },
): boolean {
  const id = String(msg.id || "")
  const exts = [msg.extId, msg.ext_id, msg.providerMessageId, msg.provider_message_id]
    .map((v) => String(v || ""))
    .filter(Boolean)
  return tombstones.some(
    (t) => (id && t.id === id) || (t.extId && exts.includes(t.extId)),
  )
}

/** Lee las tumbas del vehículo guardado en crm_settings. */
export function tombstonesFromVehicle(vehicle: unknown): MessageTombstone[] {
  if (!vehicle || typeof vehicle !== "object") return []
  return parseTombstones((vehicle as { deletedMessages?: unknown }).deletedMessages)
}
