/**
 * §157 — Sincronización entre teléfonos: estado VISIBLE y guarda
 * anti-pisada (orden de Miguel, 2026-12-11 ~05:53 EST: «en el Samsung
 * no se actualiza… usando el iPhone, lo que se supone que está en
 * Supabase, tan pronto prenda el Samsung se actualiza en el Samsung,
 * pero parece que las cosas no se actualizaron, even estoy usando el
 * mismo link»).
 *
 * ORIGEN encontrado: TODO lo que vive en la nube (clientes, reservas
 * y mensajes del CRM vía /api/crm/state, y viajes/gastos/DINERO vía
 * /api/data/*) exige la sesión de Supabase EN ESE teléfono y EN ESE
 * almacén (el icono instalado y el navegador guardan sesiones
 * separadas, y una sesión puede vencer). Sin sesión, la app enseñaba
 * la copia local vieja EN SILENCIO: el único aviso vivía escondido en
 * Settings → CRM CLOUD y los fallos del sync automático se tragaban.
 * Mismo link, dos teléfonos: el iPhone con sesión se actualiza; el
 * Samsung sin sesión queda congelado sin decir por qué.
 *
 * Este módulo es puro y decide dos cosas:
 *  1. crmSyncBanner: qué aviso se pinta ARRIBA del CRM (todas las
 *     pestañas, MESSAGES incluida) cuando este teléfono NO está
 *     trayendo la nube — sin sesión, con error de lectura, o con los
 *     mensajes pendientes. Con sesión y sin error: ningún aviso.
 *  2. partitionUpserts: la guarda del servidor contra la copia vieja
 *     que pisa. El push sube la colección COMPLETA; si la nube ya
 *     tiene una versión MÁS NUEVA de un récord (editada en el otro
 *     teléfono) que la que trae este push, esa fila NO se escribe —
 *     la nube manda y el próximo pull sana la copia local. Sin
 *     updatedAt comparable en algún lado se escribe como siempre
 *     (compatibilidad con copias viejas que no lo traen).
 */

export type CrmSyncBanner = {
  kind: "signed-out" | "error" | "messages-pending"
  text: string
}

export function crmSyncBanner(input: {
  /** Ya se sabe si hay sesión (getSession respondió). Antes de eso,
   *  ningún aviso: no se asusta a Miguel con un parpadeo al abrir. */
  sessionResolved: boolean
  signedIn: boolean
  cloudError: string
  messagesPending: boolean
  /** §279: código exacto del último fallo de lectura (unauthorized,
   *  timeout, crm_read_failed…). Con unauthorized el banner ofrece
   *  Sign in, no Refresh: refrescar con la sesión vencida no arregla. */
  cloudErrorKind?: string
}): CrmSyncBanner | null {
  if (!input.sessionResolved) return null
  if (!input.signedIn) {
    return {
      kind: "signed-out",
      text: "Not signed in on this phone — you are seeing this phone's copy only and it does NOT update from the cloud. Sign in once here and this phone will bring everything from Supabase.",
    }
  }
  if (input.cloudError) {
    if (input.cloudErrorKind === "unauthorized") {
      return { kind: "signed-out", text: input.cloudError }
    }
    return { kind: "error", text: input.cloudError }
  }
  if (input.messagesPending) {
    return {
      kind: "messages-pending",
      text: "Messages could not load from the cloud yet. The rest of the CRM is fine; messages will appear once the cloud answers.",
    }
  }
  return null
}

/** true solo si AMBAS fechas parsean y la de la nube es ESTRICTAMENTE
 *  más nueva que la que trae el push: escribirla revertiría la
 *  edición del otro teléfono. Igualdad = misma versión, se escribe. */
export function isStaleUpsert(
  existingUpdatedAt: string | null | undefined,
  incomingUpdatedAt: string | null | undefined,
): boolean {
  const existing = Date.parse(existingUpdatedAt || "")
  const incoming = Date.parse(incomingUpdatedAt || "")
  if (Number.isNaN(existing) || Number.isNaN(incoming)) return false
  return existing > incoming
}

export function partitionUpserts<T extends { id: string; updatedAt?: string }>(
  incoming: readonly T[],
  existingUpdatedAtById: ReadonlyMap<string, string | null | undefined>,
): { write: T[]; skippedStale: T[] } {
  const write: T[] = []
  const skippedStale: T[] = []
  for (const item of incoming) {
    if (isStaleUpsert(existingUpdatedAtById.get(item.id), item.updatedAt)) skippedStale.push(item)
    else write.push(item)
  }
  return { write, skippedStale }
}

/** Texto honesto del sync automático entre teléfonos (DATA): el
 *  ciclo ya no falla en silencio. 401 = este teléfono no tiene la
 *  sesión (o la llave) que el servidor exige. */
export function dataSyncNoteText(input: {
  ok: boolean
  status: number
  reason: string
  at: string
}): string {
  const time = new Date(input.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
  if (input.ok) return `Automatic phone-to-phone sync: ON — last cycle OK ${time}.`
  if (input.status === 401 || input.reason === "bad_key") {
    return `Automatic phone-to-phone sync: NOT updating on this phone (last try ${time}) — sign in to the CRM cloud on THIS phone (CRM → Settings → CRM CLOUD) so trips and MONEY can come from Supabase.`
  }
  if (input.reason === "not_configured") {
    return `Automatic phone-to-phone sync: not configured on the server (last try ${time}).`
  }
  return `Automatic phone-to-phone sync: last cycle failed ${time} — it retries by itself when the app comes to the front.`
}

/** §279 — Causa EXACTA del fallo de lectura de nube, en inglés para
 *  la pantalla. Antes todo fallo caía en el genérico «Cloud sync
 *  problem» y Miguel no sabía si era sesión vencida, red o servidor
 *  (foto 2026-12-16 08:10 EST: banner genérico + «Abriendo…» pegado).
 *  status 0 = la petición ni llegó (red) o venció el timeout. */
export function cloudPullErrorText(input: {
  status: number
  code: string
  timedOut: boolean
}): string {
  if (input.timedOut) {
    return "The cloud did not answer in 12 seconds. Your records are safe on this device — check the connection and tap Refresh from cloud."
  }
  if (input.status === 401 || input.code === "unauthorized") {
    return "Your sign-in on this phone expired — the cloud refused the read (401). Sign in again on this phone; your records are safe on this device."
  }
  if (input.status === 503 || input.code === "crm_cloud_not_configured") {
    return "The CRM cloud is not configured on the server (503). Your records are safe on this device."
  }
  if (input.status >= 500) {
    return `The cloud database refused the read (${input.status}). Your records are safe on this device — Refresh from cloud tries again.`
  }
  if (input.status > 0) {
    return `The cloud refused the read (${input.status}). Your records are safe on this device — Refresh from cloud tries again.`
  }
  return "No connection to the cloud from this phone. Your records are safe on this device — Refresh from cloud tries again."
}
