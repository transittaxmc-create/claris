/**
 * §130 (Miguel, 2026-12-08 ~15:03 EST): LA CAPTURA SE GUARDA PRIMERO EN
 * EL TELÉFONO — «que se guarde en el teléfono y al final del día se
 * sube… para no tener ese problema con ese asunto de rechazo de
 * Vercel.»
 *
 * Hasta §129 el archivo de la captura era un paso del guardado: si la
 * subida a la nube fallaba, el registro no nacía («Nothing was
 * saved»). Desde §130 la captura ORIGINAL queda guardada en ESTE
 * aparato (IndexedDB) en el acto del escaneo, amarrada a su registro
 * por entryId — existe sin depender de ninguna subida. La copia de la
 * nube (la legible más grande que cabe por la puerta de la plataforma,
 * §129) se intenta al guardar y, si falla, queda PENDIENTE: la subida
 * diferida la procesa al final del día (y en cada apertura de la app
 * cuando su reintento ya venció). Una subida fallida NUNCA pierde la
 * captura — sigue en el teléfono, marcada pendiente — y NUNCA bloquea
 * el guardado del registro.
 *
 * Si el original tampoco cupiera diferido tal cual (la puerta no
 * cambia con la hora), sube la copia legible más grande posible y el
 * ORIGINAL se queda en el teléfono: eso es lo que este módulo promete,
 * ni más ni menos.
 *
 * La lógica de la cola (qué toca subir, qué pasa si sube, qué pasa si
 * falla) es pura y vive aquí mismo; el adaptador IndexedDB es fino y
 * jamás lanza hacia el camino de guardado: si el almacén del aparato
 * no responde, el escaneo sigue con su copia en memoria.
 */
import type { PlatformIncomeDraft } from "./platform-income"

export interface LocalIncomeCapture {
  entryId: string
  /** El ORIGINAL, tal cual salió del teléfono — solo vive aquí. */
  originalDataUrl: string
  originalMimeType: string
  originalByteSize: number
  /** La copia legible más grande que cabe por la puerta (§129): es la que sube. */
  archiveDataUrl: string
  archiveMimeType: string
  status: "pending" | "uploaded"
  cloudPath?: string
  attempts: number
  lastError?: string
  createdAt: string
  /** Fin del día local del escaneo: la subida diferida vence aquí. */
  dueAt: string
  /** Próximo intento permitido (fin del día, o el reintento tras un fallo). */
  nextAttemptAt: string
  updatedAt: string
}

/** Fin del día LOCAL de `now`, como ISO — la hora de la subida diferida. */
export function incomeCaptureDueAt(now: Date): string {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  return end.toISOString()
}

export function newIncomeCapture(
  input: {
    entryId: string
    originalDataUrl: string
    originalMimeType: string
    originalByteSize: number
    archiveDataUrl: string
    archiveMimeType: string
  },
  nowIso: string,
  dueAtIso: string,
): LocalIncomeCapture {
  return {
    ...input,
    status: "pending",
    attempts: 0,
    createdAt: nowIso,
    dueAt: dueAtIso,
    nextAttemptAt: dueAtIso,
    updatedAt: nowIso,
  }
}

const RETRY_DELAY_MS = 15 * 60 * 1000

export function applyIncomeUploadSuccess(capture: LocalIncomeCapture, cloudPath: string, nowIso: string): LocalIncomeCapture {
  return { ...capture, status: "uploaded", cloudPath, updatedAt: nowIso }
}

export function applyIncomeUploadFailure(capture: LocalIncomeCapture, error: string, nowIso: string): LocalIncomeCapture {
  const next = new Date(new Date(nowIso).getTime() + RETRY_DELAY_MS).toISOString()
  return { ...capture, status: "pending", attempts: capture.attempts + 1, lastError: error, nextAttemptAt: next, updatedAt: nowIso }
}

/** Las capturas que toca intentar en esta pasada: pendientes y vencidas, la más vieja primero. */
export function planIncomeEvidenceFlush(captures: LocalIncomeCapture[], nowIso: string): LocalIncomeCapture[] {
  return captures
    .filter((c) => c && c.status === "pending" && typeof c.nextAttemptAt === "string" && c.nextAttemptAt <= nowIso)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
}

// ---------------------------------------------------------------------------
// Adaptador IndexedDB — fino, guardado, nunca lanza: cualquier fallo se
// resuelve como "no se pudo" y el camino de guardado sigue sin él.
// ---------------------------------------------------------------------------

const DB_NAME = "claris-income-evidence"
const STORE_NAME = "captures"

function openIncomeEvidenceDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null)
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        try {
          if (!req.result.objectStoreNames.contains(STORE_NAME)) req.result.createObjectStore(STORE_NAME, { keyPath: "entryId" })
        } catch {}
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function idbRequest<T>(run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return openIncomeEvidenceDb().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null)
        try {
          const tx = db.transaction(STORE_NAME, "readwrite")
          const req = run(tx.objectStore(STORE_NAME))
          req.onsuccess = () => resolve((req.result as T) ?? null)
          req.onerror = () => resolve(null)
          tx.oncomplete = () => { try { db.close() } catch {} }
          tx.onerror = () => resolve(null)
        } catch {
          resolve(null)
        }
      }),
  )
}

/** Guarda (o reemplaza) la captura en el teléfono. true solo si quedó escrita. */
export async function storeLocalIncomeCapture(capture: LocalIncomeCapture): Promise<boolean> {
  const out = await idbRequest<IDBValidKey>((store) => store.put(capture))
  return out !== null
}

export async function getLocalIncomeCapture(entryId: string): Promise<LocalIncomeCapture | null> {
  const out = await idbRequest<LocalIncomeCapture>((store) => store.get(entryId) as IDBRequest<LocalIncomeCapture>)
  return out && typeof out === "object" ? out : null
}

export async function listLocalIncomeCaptures(): Promise<LocalIncomeCapture[]> {
  const out = await idbRequest<LocalIncomeCapture[]>((store) => store.getAll() as IDBRequest<LocalIncomeCapture[]>)
  return Array.isArray(out) ? out : []
}

export async function deleteLocalIncomeCapture(entryId: string): Promise<void> {
  await idbRequest<undefined>((store) => store.delete(entryId) as IDBRequest<undefined>)
}

// ---------------------------------------------------------------------------
// La subida diferida — orquestador con dependencias inyectadas (la app
// usa las reales; la suite usa dobles y simula el fin del día y el fallo).
// ---------------------------------------------------------------------------

export interface IncomeEvidenceUploadResult {
  path: string
  sha256: string
  mimeType: string
  byteSize: number
  savedAt: string
}

export interface IncomeEvidenceFlushDeps {
  listCaptures: () => Promise<LocalIncomeCapture[]>
  storeCapture: (capture: LocalIncomeCapture) => Promise<unknown>
  uploadCapture: (capture: LocalIncomeCapture) => Promise<IncomeEvidenceUploadResult>
  /** Escribe la evidencia en el ítem del inbox dueño de la captura. */
  markEntryUploaded: (entryId: string, evidence: NonNullable<PlatformIncomeDraft["evidence"]>) => Promise<boolean> | boolean
  /** ¿Existe todavía el ítem del inbox dueño de esta captura? */
  entryExists: (entryId: string) => Promise<boolean> | boolean
  /** Limpieza opcional de capturas huérfanas viejas (escaneo nunca guardado). */
  deleteCapture?: (entryId: string) => Promise<unknown>
  nowIso: () => string
}

const ORPHAN_CAPTURE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/**
 * §262 (Miguel, 2026-12-14 10:16 EST) — RETENCIÓN: la imagen de un
 * screenshot de ingreso es evidencia TEMPORAL. Los datos, el desglose,
 * la nota de tolls y la transcripción quedan guardados; la foto completa
 * NO se acumula para siempre en el teléfono (cada captura guardaba el
 * original Y la copia en base64, y las ya subidas nunca se borraban:
 * ese peso llena la cuota del origen y rompe el guardado local).
 * La imagen vive en el teléfono solo hasta que su copia sube a la nube
 * (fin del día); al subir, se retira del teléfono. Si la subida falla,
 * reintenta y a los 7 días la imagen temporal se retira igual — el
 * registro y sus datos nunca se borran por esto. Recibos/gastos y
 * documentos de respaldo NO pasan por aquí: esos son permanentes.
 */
export const INCOME_CAPTURE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/** Peso aproximado en bytes de una captura guardada (base64 en IndexedDB). */
export function incomeCaptureBytes(capture: LocalIncomeCapture): number {
  return (capture?.originalDataUrl?.length ?? 0) + (capture?.archiveDataUrl?.length ?? 0)
}

/** ¿Esta captura temporal ya venció y su imagen debe salir del teléfono? */
export function incomeCaptureExpired(capture: LocalIncomeCapture, nowIso: string): boolean {
  if (!capture) return false
  if (capture.status === "uploaded") return true
  const created = new Date(capture.createdAt).getTime()
  const now = new Date(nowIso).getTime()
  return Number.isFinite(created) && Number.isFinite(now) && now - created > INCOME_CAPTURE_MAX_AGE_MS
}

export async function flushIncomeEvidence(deps: IncomeEvidenceFlushDeps): Promise<{ attempted: number; uploaded: number; failed: number; purged: number; freedBytes: number }> {
  const captures = await deps.listCaptures().catch(() => [] as LocalIncomeCapture[])
  // §262 retención: primero se retira la evidencia temporal vencida
  // (ya subida, o pendiente de más de 7 días) y se libera su peso.
  let purged = 0
  let freedBytes = 0
  const alive: LocalIncomeCapture[] = []
  for (const capture of captures) {
    if (deps.deleteCapture && incomeCaptureExpired(capture, deps.nowIso())) {
      freedBytes += incomeCaptureBytes(capture)
      purged++
      await deps.deleteCapture(capture.entryId).catch(() => {})
    } else {
      alive.push(capture)
    }
  }
  const plan = planIncomeEvidenceFlush(alive, deps.nowIso())
  let attempted = 0
  let uploaded = 0
  let failed = 0
  for (const capture of plan) {
    // Una captura cuyo registro nunca se guardó (escaneo abandonado) no
    // sube: no hay ítem al que amarrarla. Se queda en el teléfono y, si
    // envejece una semana sin dueño, se limpia — nunca se pierde un
    // registro por ella ni se crea un archivo huérfano en la nube.
    const exists = await Promise.resolve().then(() => deps.entryExists(capture.entryId)).catch(() => false)
    if (!exists) {
      if (deps.deleteCapture && new Date(deps.nowIso()).getTime() - new Date(capture.createdAt).getTime() > ORPHAN_CAPTURE_MAX_AGE_MS) {
        freedBytes += incomeCaptureBytes(capture)
        purged++
        await deps.deleteCapture(capture.entryId).catch(() => {})
      }
      continue
    }
    attempted++
    try {
      const result = await deps.uploadCapture(capture)
      const done = applyIncomeUploadSuccess(capture, result.path, deps.nowIso())
      // §262: la copia ya está en la nube — la imagen temporal sale del
      // teléfono y libera su peso. Sin deleteCapture (dobles viejos) se
      // guarda el estado subido como antes.
      if (deps.deleteCapture) {
        freedBytes += incomeCaptureBytes(capture)
        purged++
        await deps.deleteCapture(capture.entryId).catch(() => {})
      } else {
        await deps.storeCapture(done).catch(() => {})
      }
      await Promise.resolve()
        .then(() =>
          deps.markEntryUploaded(capture.entryId, {
            bucket: "crm-client-photos",
            path: result.path,
            sha256: result.sha256,
            mimeType: result.mimeType,
            byteSize: result.byteSize,
            savedAt: result.savedAt,
          }),
        )
        .catch(() => false)
      uploaded++
    } catch (error) {
      // La captura NO se pierde: queda en el teléfono, pendiente, con su
      // error anotado, y la próxima pasada la reintenta.
      const next = applyIncomeUploadFailure(capture, String((error as Error)?.message || error), deps.nowIso())
      await deps.storeCapture(next).catch(() => {})
      failed++
    }
  }
  return { attempted, uploaded, failed, purged, freedBytes }
}

// ---------------------------------------------------------------------------
// Cableado real de la app: IndexedDB + ruta de evidencia + dueño §286.
// El dueño de una captura ya no es un inbox visible: es el viaje en
// Earnings (raw.platformIncome) o el archivo interno recuperable. La
// clave legacy solo se mira mientras la migración §286 la resuelve.
// ---------------------------------------------------------------------------

export const PLATFORM_INCOME_INBOX_KEY = "claris_platform_income_inbox_v1"
export const PLATFORM_INCOME_ARCHIVE_KEY = "claris_platform_income_archive_v1"
export const PLATFORM_INCOME_INBOX_EVENT = "claris:platform-income-inbox-updated"

function readRecordList(key: string): any[] {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function tripEntries(): any[] {
  try {
    const raw = localStorage.getItem("ic_tip_tracker")
    const parsed = raw ? JSON.parse(raw) : null
    return Array.isArray(parsed?.entries) ? parsed.entries : []
  } catch {
    return []
  }
}

function entryIdsOfTripEntry(entry: any): string[] {
  const ids = Array.isArray(entry?.platformIncomeEntryIds)
    ? entry.platformIncomeEntryIds.filter((x: unknown) => typeof x === "string" && Boolean(x))
    : []
  if (typeof entry?.platformIncomeId === "string" && entry.platformIncomeId && !ids.includes(entry.platformIncomeId)) {
    ids.push(entry.platformIncomeId)
  }
  return ids
}

function incomeEntryExists(entryId: string): boolean {
  try {
    if (typeof localStorage === "undefined") return false
    if (tripEntries().some((entry) => entryIdsOfTripEntry(entry).includes(entryId))) return true
    return [PLATFORM_INCOME_ARCHIVE_KEY, PLATFORM_INCOME_INBOX_KEY].some((key) =>
      readRecordList(key).some((item) => item && item.id === entryId),
    )
  } catch {
    return false
  }
}

function markIncomeEntryUploaded(entryId: string, evidence: NonNullable<PlatformIncomeDraft["evidence"]>): boolean {
  try {
    if (typeof localStorage === "undefined") return false
    let changed = false

    // Viaje dueño en Earnings.
    try {
      const raw = localStorage.getItem("ic_tip_tracker")
      const parsed = raw ? JSON.parse(raw) : null
      if (parsed && Array.isArray(parsed.entries)) {
        let tripChanged = false
        const entries = parsed.entries.map((entry: any) => {
          if (!entry?.platformIncome || !entryIdsOfTripEntry(entry).includes(entryId)) return entry
          tripChanged = true
          return {
            ...entry,
            platformIncome: {
              ...entry.platformIncome,
              evidence,
              localEvidence: {
                ...(entry.platformIncome.localEvidence ?? { onDevice: true }),
                onDevice: true,
                cloudUploaded: true,
              },
            },
          }
        })
        if (tripChanged) {
          localStorage.setItem("ic_tip_tracker", JSON.stringify({ ...parsed, entries }))
          changed = true
        }
      }
    } catch {}

    // Archivo interno / legacy en migración.
    for (const key of [PLATFORM_INCOME_ARCHIVE_KEY, PLATFORM_INCOME_INBOX_KEY]) {
      const entries = readRecordList(key)
      let recordChanged = false
      const next = entries.map((item: any) => {
        if (!item || item.id !== entryId || !item.platformIncome) return item
        recordChanged = true
        return {
          ...item,
          platformIncome: {
            ...item.platformIncome,
            evidence,
            localEvidence: {
              ...(item.platformIncome.localEvidence ?? { onDevice: true }),
              onDevice: true,
              cloudUploaded: true,
            },
          },
        }
      })
      if (recordChanged) {
        try {
          localStorage.setItem(key, JSON.stringify(next))
          changed = true
        } catch {}
      }
    }

    if (!changed) return false
    try { window.dispatchEvent(new Event(PLATFORM_INCOME_INBOX_EVENT)) } catch {}
    return true
  } catch {
    return false
  }
}

/**
 * La pasada de subida diferida de la app: sube la copia de cada captura
 * pendiente ya vencida y marca su viaje/archivo dueño. Corre al abrir la app,
 * al volver a ella y en intervalo — el fin del día llega solo, porque
 * cada captura vence a las 23:59 de su día. Nunca lanza.
 */
export async function runIncomeEvidenceFlush(): Promise<{ attempted: number; uploaded: number; failed: number; purged: number; freedBytes: number }> {
  try {
    if (typeof window === "undefined") return { attempted: 0, uploaded: 0, failed: 0, purged: 0, freedBytes: 0 }
    return await flushIncomeEvidence({
      listCaptures: listLocalIncomeCaptures,
      storeCapture: storeLocalIncomeCapture,
      uploadCapture: async (capture) => {
        const response = await fetch("/api/crm/platform-income/evidence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entryId: capture.entryId, image: capture.archiveDataUrl, mimeType: capture.archiveMimeType }),
        })
        const result = await response.json().catch(() => null)
        if (!response.ok || !result?.ok || typeof result.path !== "string") {
          throw new Error(result?.error || `Private screenshot archive failed. (HTTP ${response.status})`)
        }
        return { path: result.path, sha256: result.sha256, mimeType: result.mimeType, byteSize: result.byteSize, savedAt: result.savedAt }
      },
      markEntryUploaded: markIncomeEntryUploaded,
      entryExists: incomeEntryExists,
      deleteCapture: deleteLocalIncomeCapture,
      nowIso: () => new Date().toISOString(),
    })
  } catch {
    return { attempted: 0, uploaded: 0, failed: 0, purged: 0, freedBytes: 0 }
  }
}
