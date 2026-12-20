import { type Trip, type Platform, type Reconciliation, type LocationPoint, normalizePlatformName, grossOf, type Expense, stampExpense } from "./types"
import { L } from "@/lib/app-lang"
import { round2, reconciliationMatches } from "./reconciliation"
import { parseTombstones, pruneTombstones, type Tombstones } from "@/lib/sync"
import { localDateTimeKey } from "@/lib/dates"

// Reads and writes the exact same localStorage key/format used by the
// original IslandCity Tip Tracker export, so this redesign stays compatible
// with your real data (including GPS/coords, which are preserved untouched).
const KEY = "ic_tip_tracker"
// Copia de seguridad: si el guardado principal se corrompe o queda a medias,
// se puede recuperar desde aquí.
const BACKUP_KEY = "ic_tip_tracker_backup"
export const SYNC_CODE_KEY = "claris_sync_code"
export const DELETED_KEY = "claris_deleted_ids"

// Gastos: mismo esquema que los viajes (clave propia + copia de seguridad).
const EXPENSES_KEY = "ic_expenses"
const EXPENSES_BACKUP_KEY = "ic_expenses_backup"
export const DELETED_EXPENSES_KEY = "claris_deleted_expense_ids"

// Claves temporales de GPS (ver components/copiloto/geo.ts).
const TEMP_KEYS = ["CURRENT_PICKUP", "CURRENT_DROP_OFF"]

type RawEntry = Record<string, any>

// localStorage puede estar bloqueado (modo privado, WebView, permisos) o
// LLENO (cuota). Son dos cosas distintas y no se pueden confundir:
//  - Si la cuota está llena, LEER sigue funcionando. La sonda anterior
//    probaba ESCRITURA y devolvía null, así que loadTrips() descartaba
//    los viajes guardados, la app hidrataba vacía y el siguiente guardado
//    podía pisar la copia buena (IndexedDB/nube) con la lista vacía.
//  - safeLocal() = se puede leer. La escritura se comprueba aparte y el
//    guardado intenta de verdad, con recuperación de cuota (abajo).
export function safeLocal(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null
    // Lectura de sonda: si ni leer se puede, está bloqueado de verdad.
    localStorage.getItem("__claris_probe__")
    return localStorage
  } catch {
    return null
  }
}

// ¿Se puede ESCRIBIR ahora mismo? (cuota llena = false, aunque se lea bien)
export function localStorageWritable(ls: Storage | null = safeLocal()): boolean {
  if (!ls) return false
  try {
    const probe = "__claris_probe__"
    ls.setItem(probe, "1")
    ls.removeItem(probe)
    return true
  } catch {
    return false
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const e = err as { name?: string; code?: number; message?: string }
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22 ||
    e.code === 1014 ||
    /quota|storage.*full|exceeded/i.test(e.message ?? "")
  )
}

// ---------------------------------------------------------------------
// §266 (Miguel, 2026-12-15 06:15 EST, foto iPhone): arriba en TODAY
// "Saved on this phone (backup copy) — browser storage is full or
// blocked. Nothing was lost." §241 soltaba los duplicados ic_*_backup
// y reintentaba UNA vez; si lo que llena la cuota es otra cosa, la
// escritura primaria nunca se recupera y la copia IndexedDB queda como
// estado normal. Eso no es listo.
//
// Escalera de liberación, SOLO de lo seguro, reintentando tras cada
// escalón hasta que el guardado primario entre:
//  1. Duplicados de respaldo (IndexedDB es la segunda copia completa).
//  2. Copias locales de fotos CRM que YA están en la nube (path en el
//     récord): la foto sigue viva en el bucket privado con URL firmada.
//     Una foto solo-local (path vacío) no se toca jamás.
//  3. Transcripciones largas de ítems VIEJOS del archivo interno de ingreso (§286; legacy inbox mientras migra)
//     (datos, desglose, notas de tolls e ítems quedan enteros; §262 ya
//     compactaba así al guardar income, pero el guardado de TODAY no).
//  4. Espejos locales de Sala (copia temporal §90; el hilo vive en la
//     nube): se recorta lo viejo y queda la cola reciente. Igual el
//     chat local de Amani y el historial local de AI (cola reciente).
//  5. Transcripciones del archivo interno/legacy fuera (salvo el ítem más nuevo) y las
//     transacciones de la caché del banco (las cuentas quedan; el feed
//     la vuelve a bajar).
//  6. Último recurso seguro: espejos de Sala a la cola mínima, caché
//     del banco e historial AI fuera (todo re-descargable / en nube).
// NUNCA se tocan: viajes/gastos principales, clientes, reservaciones,
// mensajes, finanzas (ledger/schedules/registers/crédito), recibos,
// impuestos, ítems del archivo interno/legacy, fotos solo-locales, tombstones, llaves de
// sync ni el respaldo ilegible. Si ni así cabe, el error
// sigue siendo honesto ("Browser storage is full") y la copia
// IndexedDB salva — como último recurso, no como estado normal.
// ---------------------------------------------------------------------

function tryParse(raw: string | null): any {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

// Reescribe una clave solo si el resultado es más chico; si la escritura
// compactada tampoco cabe, suelta la clave solo cuando `dropIfStuck`.
function rewriteSmaller(ls: Storage, key: string, next: string, dropIfStuck = false): boolean {
  try {
    const cur = ls.getItem(key)
    if (cur == null || next.length >= cur.length) return false
    ls.setItem(key, next)
    return true
  } catch {
    if (dropIfStuck) {
      try {
        ls.removeItem(key)
        return true
      } catch {}
    }
    return false
  }
}

function dropKey(ls: Storage, key: string): boolean {
  try {
    if (ls.getItem(key) == null) return false
    ls.removeItem(key)
    return true
  } catch {
    return false
  }
}

// Escalón 2: fotos CRM ya en la nube fuera de la copia local.
function freeCloudBackedCrmPhotos(ls: Storage): boolean {
  const map = tryParse(ls.getItem("claris_crm_photos_v1"))
  if (!map || typeof map !== "object" || Array.isArray(map)) return false
  const cloudIds = new Set<string>()
  for (const key of ["claris_crm_clients_v1", "claris_crm_reservations_v1"]) {
    const list = tryParse(ls.getItem(key))
    if (!Array.isArray(list)) continue
    for (const rec of list) {
      const photos = Array.isArray(rec?.photos) ? rec.photos : []
      for (const p of photos) {
        if (p && typeof p.id === "string" && typeof p.path === "string" && p.path) cloudIds.add(p.id)
      }
    }
  }
  if (!cloudIds.size) return false
  let changed = false
  const next: Record<string, string> = {}
  for (const [id, dataUrl] of Object.entries(map)) {
    if (cloudIds.has(id)) {
      changed = true
    } else if (typeof dataUrl === "string") {
      next[id] = dataUrl
    }
  }
  if (!changed) return false
  if (!Object.keys(next).length) return dropKey(ls, "claris_crm_photos_v1")
  return rewriteSmaller(ls, "claris_crm_photos_v1", JSON.stringify(next), true)
}

// Escalones 3 y 5: transcripción del archivo interno de ingreso §286
// (y del legacy mientras migra); nunca el ítem ni sus datos.
function compactInboxSourceText(ls: Storage, mode: "slice" | "drop"): boolean {
  let freed = false
  for (const key of ["claris_platform_income_archive_v1", "claris_platform_income_inbox_v1"]) {
    const entries = tryParse(ls.getItem(key))
    if (!Array.isArray(entries) || entries.length < 2) continue
    let changed = false
    const next = entries.map((item: any, i: number) => {
      const source = item?.platformIncome?.sourceText
      if (i === 0 || typeof source !== "string" || !source) return item
      changed = true
      return {
        ...item,
        platformIncome: {
          ...item.platformIncome,
          sourceText: mode === "slice" ? source.slice(0, 1200) : undefined,
        },
      }
    })
    if (changed && rewriteSmaller(ls, key, JSON.stringify(next))) freed = true
  }
  return freed
}

// Escalones 4 y 6: espejos locales de chat (la nube es la copia buena).
function trimLocalChatMirrors(ls: Storage, keep: number): boolean {
  let changed = false
  const keys: string[] = []
  try {
    for (let i = 0; i < ls.length; i += 1) {
      const k = ls.key(i)
      if (k && (k.startsWith("copiloto_agent_thread_v1_") || k === "claris_crm_amani_chat_v3" || k === "claris_ai_history")) {
        keys.push(k)
      }
    }
  } catch {}
  for (const k of keys) {
    const list = tryParse(ls.getItem(k))
    if (!Array.isArray(list) || list.length <= keep) continue
    if (rewriteSmaller(ls, k, JSON.stringify(list.slice(-keep)), true)) changed = true
  }
  return changed
}

// Escalón 5: la caché del banco suelta sus transacciones (cuentas quedan).
function compactBankSnapshotCache(ls: Storage): boolean {
  const key = "claris_bank_snapshot_cache_v1"
  const cache = tryParse(ls.getItem(key))
  if (!cache || typeof cache !== "object" || !Array.isArray(cache.transactions) || !cache.transactions.length) {
    return false
  }
  return rewriteSmaller(ls, key, JSON.stringify({ ...cache, transactions: [] }), true)
}

export const RECLAIM_STAGES = 6

/** Un escalón de liberación segura. Devuelve true si liberó algo. */
export function reclaimLocalStorageStage(ls: Storage, stage: number, droppableBackups: string[] = []): boolean {
  switch (stage) {
    case 1: {
      let freed = false
      for (const backup of droppableBackups) if (dropKey(ls, backup)) freed = true
      return freed
    }
    case 2:
      return freeCloudBackedCrmPhotos(ls)
    case 3:
      return compactInboxSourceText(ls, "slice")
    case 4:
      return trimLocalChatMirrors(ls, 100)
    case 5: {
      const a = compactInboxSourceText(ls, "drop")
      const b = compactBankSnapshotCache(ls)
      return a || b
    }
    case 6: {
      const a = trimLocalChatMirrors(ls, 30)
      const b = dropKey(ls, "claris_bank_snapshot_cache_v1")
      const c = dropKey(ls, "claris_ai_history")
      return a || b || c
    }
    default:
      return false
  }
}

// Escribe la clave principal. Si la cuota está llena, sube la escalera
// de liberación segura (§266) reintentando tras cada escalón: guardar
// lo nuevo manda sobre conservar duplicados/cachés/espejos. IndexedDB
// queda como segunda copia y como último recurso honesto.
function writeMainKey(
  ls: Storage,
  key: string,
  serialized: string,
  droppableBackups: string[],
): { ok: boolean; error?: string; freedBackup?: boolean } {
  try {
    ls.setItem(key, serialized)
    return { ok: true }
  } catch (err) {
    if (!isQuotaError(err)) {
      return { ok: false, error: err instanceof Error ? err.message : "Couldn't save" }
    }
  }
  let freed = false
  for (let stage = 1; stage <= RECLAIM_STAGES; stage += 1) {
    if (reclaimLocalStorageStage(ls, stage, droppableBackups)) freed = true
    try {
      ls.setItem(key, serialized)
      return { ok: true, freedBackup: freed }
    } catch (err) {
      if (!isQuotaError(err)) {
        return { ok: false, error: err instanceof Error ? err.message : "Couldn't save" }
      }
    }
  }
  return { ok: false, error: "Browser storage is full" }
}

// El duplicado local de respaldo solo se reescribe si el documento es
// chico: un documento grande duplicado es él mismo lo que llena la
// cuota (§266) y IndexedDB ya es la segunda copia completa.
const LOCAL_BACKUP_MAX_CHARS = 1_000_000
function writeLocalBackup(ls: Storage, backupKey: string, serialized: string, freedBackup?: boolean) {
  if (freedBackup) return
  if (serialized.length > LOCAL_BACKUP_MAX_CHARS) {
    dropKey(ls, backupKey)
    return
  }
  try {
    ls.setItem(backupKey, serialized)
  } catch {
    dropKey(ls, backupKey)
  }
}

function toTime(datetime: string): string {
  const d = new Date(datetime)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
}

function normalizePlatform(p: unknown): Platform {
  // Se delega en types.ts para que los nombres antiguos ("EcoRide", "Aventus")
  // se conserven en vez de caer todos a "Other".
  return normalizePlatformName(p)
}

// Lee un número del objeto reconciliation aceptando que venga como string
// (exports antiguos) o como número. Devuelve undefined si no es utilizable.
function reconNumber(value: unknown): number | undefined {
  if (value == null || value === "") return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

// Reconstruye el LocationPoint guardado dentro del viaje.
//
// El objeto GPS se guarda expandido dentro de pickup/dropoff, junto a su
// `address`. Un viaje escrito a mano (o guardado por la versión anterior) solo
// tiene `address`, así que se exige una coordenada para considerarlo un punto
// GPS válido en vez de fabricar uno a medias.
function pointFromEntry(p: RawEntry | undefined): LocationPoint | undefined {
  if (!p || typeof p !== "object") return undefined
  if (typeof p.lat !== "number" || typeof p.lng !== "number") return undefined
  return {
    kind: p.kind ?? "business",
    icon: p.icon ?? "📍",
    categoryLabel: p.categoryLabel ?? "",
    banner: p.banner ?? "blue",
    businessName: p.businessName ?? "",
    address: p.address ?? "",
    street: p.street ?? "",
    city: p.city ?? "",
    county: p.county ?? "",
    zip: p.zip ?? "",
    lat: p.lat,
    lng: p.lng,
    accuracy: typeof p.accuracy === "number" ? p.accuracy : 0,
    timestamp: p.timestamp ?? "",
    day: p.day ?? "",
    time: p.time ?? "",
  }
}

// Expande el punto GPS dentro del objeto de la ubicación, conservando lo que ya
// hubiera (por ejemplo las coords del export original) y dejando `address` al
// final para que el texto que se muestra siempre mande. Con pickupLoc
// undefined, la entrada queda exactamente como estaba: los viajes manuales y
// los antiguos no cambian.
function locationEntry(
  base: RawEntry | undefined,
  loc: LocationPoint | undefined,
  address: string,
): RawEntry {
  return { ...(base ?? {}), ...(loc ?? {}), address }
}

export function entryToTrip(e: RawEntry): Trip {
  const rec = e.reconciliation ?? {}
  const expected = reconNumber(rec.expected)
  const received = reconNumber(rec.received)
  const note = typeof rec.note === "string" && rec.note ? rec.note : undefined
  const reconciledAt = typeof rec.reconciledAt === "string" && rec.reconciledAt ? rec.reconciledAt : undefined
  // Se deja undefined cuando no hay nada: así un viaje sin reconciliar no
  // arrastra un objeto vacío por todo el estado.
  const reconciliation: Reconciliation | undefined =
    expected === undefined && received === undefined && !note && !reconciledAt
      ? undefined
      : { expected, received, note, reconciledAt }

  return {
    id: String(e.id ?? crypto.randomUUID()),
    platform: normalizePlatform(e.platform),
    isVoucher: e.platformType === "VOUCHER",
    earnings: Number(e.earnings) || 0,
    extraCash: Number(e.extraCash) || 0,
    tips: Number(e.tips) || 0,
    toll: Number(e.toll) || 0,
    platformFee: Number(e.platformFee) || 0,
    pickup: e.pickup?.address ?? "",
    dropoff: e.dropoff?.address ?? "",
    // El GPS vuelve desde el mismo objeto donde se guardó, para que editar un
    // viaje y volver a guardarlo no descarte las coordenadas.
    pickupLoc: pointFromEntry(e.pickup),
    dropoffLoc: pointFromEntry(e.dropoff),
    time: e.datetime ? toTime(e.datetime) : "",
    ref: e.notes ?? "",
    // §262: la nota del viaje (tolls plaza por plaza) vive en tripNotes;
    // `notes` de la entrada es el ref heredado y no se pisa.
    notes: typeof e.tripNotes === "string" && e.tripNotes ? e.tripNotes : undefined,
    status: e.reconciliation?.status === "matched" ? "matched" : "pending",
    // Marca de trabajo no realizado y estampe de recibido (2026-11-24):
    // solo se leen si vienen con un valor válido; los viajes viejos no
    // los traen y quedan undefined, como si nada.
    outcome: e.outcome === "noshow" || e.outcome === "canceled" ? e.outcome : undefined,
    createdAt: typeof e.createdAt === "string" && e.createdAt ? e.createdAt : undefined,
    reconciliation,
    raw: e,
  }
}

export function tripToEntry(t: Trip): RawEntry {
  const base: RawEntry = t.raw ? { ...t.raw } : {}
  const gross = grossOf(t)
  const net = gross - t.platformFee

  // La reconciliación conserva lo que ya existiera en el objeto original
  // (incluido `status`, que es el campo que lee la app vieja) y añade los
  // montos. Se escriben solo si tienen valor, para no ensuciar el export.
  const rec = t.reconciliation ?? {}
  //
  // El `status` que ya usaba la app vieja se mantiene coherente con los montos:
  // si el pago registrado cuadra con el neto, el viaje ES matched. Antes había
  // que marcarlo a mano y el filtro MATCHED quedaba mintiendo.
  const reconciliado = t.status === "matched" || reconciliationMatches(t)
  const reconciliation: RawEntry = { ...(base.reconciliation ?? {}), status: reconciliado ? "matched" : "pending" }
  if (typeof rec.expected === "number" && Number.isFinite(rec.expected)) reconciliation.expected = round2(rec.expected)
  if (typeof rec.received === "number" && Number.isFinite(rec.received)) reconciliation.received = round2(rec.received)
  if (rec.note) reconciliation.note = rec.note
  if (rec.reconciledAt) reconciliation.reconciledAt = rec.reconciledAt

  return {
    ...base,
    id: t.id,
    // R26 (2026-11-15): el sello es la fecha/hora LOCAL del teléfono, sin
    // zona. Antes era `new Date().toISOString()` (UTC): un viaje guardado
    // a las 21:30 EST quedaba "…T02:30:00Z" y se fechaba al día siguiente.
    // Los viajes viejos con "Z" NO se reescriben: tripDateOf ya los lee
    // en fecha local.
    datetime: (base.datetime as string) ?? localDateTimeKey(),
    platform: t.platform,
    platformType: t.isVoucher ? "VOUCHER" : (base.platformType ?? "RIDESHARE"),
    earnings: t.earnings,
    extraCash: t.extraCash || null,
    tips: t.tips || null,
    toll: t.toll || null,
    tollDetails: base.tollDetails ?? [],
    platformFee: t.platformFee || null,
    grossIncome: gross,
    netPayout: net,
    pickup: locationEntry(base.pickup, t.pickupLoc, t.pickup),
    dropoff: locationEntry(base.dropoff, t.dropoffLoc, t.dropoff),
    notes: t.ref,
    tripNotes: t.notes || undefined,
    status: base.status ?? "open",
    // La marca y el estampe viajan en la entrada guardada; si el viaje
    // no los trae, quedan undefined y el JSON ni los escribe (y una
    // marca quitada no resucita desde el raw viejo).
    outcome: t.outcome,
    createdAt: t.createdAt,
    reconciliation,
  }
}

// Sella el viaje con la hora de modificación: es lo que permite combinar dos
// teléfonos sin perder cambios (gana el más reciente de cada id).
export function stampTrip(t: Trip, at: string = new Date().toISOString()): Trip {
  return { ...t, raw: { ...(t.raw ?? {}), savedAt: at } }
}

export type SaveResult = { ok: boolean; error?: string }

function parseDoc(raw: string | null): Trip[] | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    const entries = Array.isArray(parsed?.entries) ? parsed.entries : null
    if (!entries) return null
    return entries.map(entryToTrip)
  } catch {
    return null
  }
}

export function loadTrips(): Trip[] | null {
  const ls = safeLocal()
  if (!ls) return null
  return parseDoc(ls.getItem(KEY)) ?? parseDoc(ls.getItem(BACKUP_KEY))
}

export function lastSavedAt(): string | null {
  const ls = safeLocal()
  if (!ls) return null
  try {
    const doc = JSON.parse(ls.getItem(KEY) ?? "null")
    return typeof doc?.savedAt === "string" ? doc.savedAt : null
  } catch {
    return null
  }
}

// Guarda los viajes. Devuelve el resultado en vez de ignorar los errores:
// si el teléfono no deja guardar (storage lleno/bloqueado) la app lo avisa
// en pantalla, que es lo que antes hacía que los viajes "desaparecieran".
export function saveTrips(trips: Trip[]): SaveResult {
  const ls = safeLocal()
  if (!ls) return { ok: false, error: "Browser storage is blocked" }

  const now = new Date().toISOString()
  let doc: RawEntry = {}
  const existing = ls.getItem(KEY)
  if (existing) {
    try {
      doc = JSON.parse(existing)
    } catch {
      doc = {}
    }
  }

  doc.entries = trips.map(tripToEntry)
  doc.savedAt = now
  doc.version = typeof doc.version === "number" ? doc.version : 1

  const serialized = JSON.stringify(doc)
  const written = writeMainKey(ls, KEY, serialized, [BACKUP_KEY, EXPENSES_BACKUP_KEY])
  if (!written.ok) return { ok: false, error: written.error }

  writeLocalBackup(ls, BACKUP_KEY, serialized, written.freedBackup)

  return { ok: true }
}

// ---------------------------------------------------------------------
// Borrados (tombstones): hacen que un borrado también se propague al otro
// teléfono en vez de que el viaje "reviva" al sincronizar.
// ---------------------------------------------------------------------
export function loadTombstones(): Tombstones {
  const ls = safeLocal()
  if (!ls) return {}
  return pruneTombstones(parseTombstones(ls.getItem(DELETED_KEY)))
}

export function saveTombstones(deleted: Tombstones): void {
  const ls = safeLocal()
  if (!ls) return
  try {
    ls.setItem(DELETED_KEY, JSON.stringify(pruneTombstones(deleted)))
  } catch {}
}

export function addTombstone(id: string, at: string = new Date().toISOString()): Tombstones {
  const next = { ...loadTombstones(), [id]: at }
  saveTombstones(next)
  return next
}

export function loadSyncCode(): string | null {
  const ls = safeLocal()
  if (!ls) return null
  const value = ls.getItem(SYNC_CODE_KEY)
  return value && value.trim() ? value : null
}

export function saveSyncCode(code: string | null): void {
  const ls = safeLocal()
  if (!ls) return
  try {
    if (code) ls.setItem(SYNC_CODE_KEY, code)
    else ls.removeItem(SYNC_CODE_KEY)
  } catch {}
}

// ---------------------------------------------------------------------
// GASTOS: persistencia idéntica a la de los viajes
// (localStorage principal + copia de seguridad + IndexedDB como copia viva).
// ---------------------------------------------------------------------
type RawExpenseDoc = { version?: number; savedAt?: string; entries?: Expense[] }

function parseExpenseDoc(raw: string | null): Expense[] | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as RawExpenseDoc
    if (!Array.isArray(parsed?.entries)) return null
    return parsed.entries.filter((e) => e && typeof e.id === "string")
  } catch {
    return null
  }
}

export function loadExpenses(): Expense[] | null {
  const ls = safeLocal()
  if (!ls) return null
  return parseExpenseDoc(ls.getItem(EXPENSES_KEY)) ?? parseExpenseDoc(ls.getItem(EXPENSES_BACKUP_KEY))
}

export function saveExpenses(expenses: Expense[]): SaveResult {
  const ls = safeLocal()
  if (!ls) return { ok: false, error: "Browser storage is blocked" }

  const doc = { version: 1, savedAt: new Date().toISOString(), entries: expenses }
  const serialized = JSON.stringify(doc)
  const written = writeMainKey(ls, EXPENSES_KEY, serialized, [EXPENSES_BACKUP_KEY, BACKUP_KEY])
  if (!written.ok) return { ok: false, error: written.error }
  writeLocalBackup(ls, EXPENSES_BACKUP_KEY, serialized, written.freedBackup)
  return { ok: true }
}

// Los borrados de gastos también viajan en el sync para no revivir en el otro.
export function loadExpenseTombstones(): Tombstones {
  const ls = safeLocal()
  if (!ls) return {}
  return pruneTombstones(parseTombstones(ls.getItem(DELETED_EXPENSES_KEY)))
}

export function saveExpenseTombstones(deleted: Tombstones): void {
  const ls = safeLocal()
  if (!ls) return
  try {
    ls.setItem(DELETED_EXPENSES_KEY, JSON.stringify(pruneTombstones(deleted)))
  } catch {}
}

export function addExpenseTombstone(id: string, at: string = new Date().toISOString()): Tombstones {
  const next = { ...loadExpenseTombstones(), [id]: at }
  saveExpenseTombstones(next)
  return next
}

// All localStorage keys used by the original IslandCity Tip Tracker, so an
// export from this redesign is a drop-in replacement for the original app.
const ALL_KEYS = [
  "ic_tip_tracker",
  "ic_expenses",
  "ic_shift",
  "ic-bank-adj-history",
  "ic-day-targets",
  "ic-work-days",
  "ic-recurring-plan",
  "ic-bank-balance",
  "ic-week-overrides",
  // FINANCE Weekly (sin zustand): week, próximas facturas y reserva.
  "claris_finance_week_v1",
  // Ledger programado + facturas de peajes (mismas claves que REGISTER).
  "claris_scheduled_entries",
  "claris_toll_bills",
  // Cash Flow Register (Libro Mayor) — asientos reales y proyectados.
  "claris_cash_flow_entries",
  // Excepciones puntuales de recurrentes usadas por Proyecciones.
  "claris_schedule_overrides",
]

// Build the full export document (version 2) in the exact shape the original
// app produces, merging the current trips into ic_tip_tracker.
export function buildExport(trips: Trip[]): string {
  const data: Record<string, string> = {}
  for (const key of ALL_KEYS) {
    const val = localStorage.getItem(key)
    if (val != null) data[key] = val
  }

  // Ensure ic_tip_tracker reflects the current in-memory trips.
  let tracker: RawEntry = {}
  try {
    tracker = data["ic_tip_tracker"] ? JSON.parse(data["ic_tip_tracker"]) : {}
  } catch {
    tracker = {}
  }
  tracker.entries = trips.map(tripToEntry)
  data["ic_tip_tracker"] = JSON.stringify(tracker)

  const doc = {
    app: "IslandCity Tip Tracker",
    version: 2,
    exportDate: new Date().toISOString(),
    data,
  }
  return JSON.stringify(doc, null, 2)
}

// Import a full export document: writes every key back to localStorage and
// returns the parsed trips so the UI can refresh immediately.
export function importExport(json: string): Trip[] | null {
  try {
    const doc = JSON.parse(json)
    const data = doc?.data
    if (!data || typeof data !== "object") return null

    for (const key of ALL_KEYS) {
      if (typeof data[key] === "string") localStorage.setItem(key, data[key])
    }

    const tracker = data["ic_tip_tracker"] ? JSON.parse(data["ic_tip_tracker"]) : null
    const entries = Array.isArray(tracker?.entries) ? tracker.entries : []
    return entries.map(entryToTrip)
  } catch {
    return null
  }
}

// =====================================================================
// Almacenamiento Permanente en IndexedDB (CopilotoV1DB)
// =====================================================================
const IDB_NAME = "CopilotoV1DB"
const IDB_VERSION = 2
const IDB_STORE = "transactions"
const IDB_EXPENSES_STORE = "expenses"

function getIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error(L("IndexedDB not available", "IndexedDB no disponible")))
      return
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = (e: any) => {
      const db = e.target.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        const store = db.createObjectStore(IDB_STORE, { keyPath: "id" })
        store.createIndex("datetime", "datetime", { unique: false })
        store.createIndex("platform", "platform", { unique: false })
      }
      // v2: store de gastos (la app anterior sólo guardaba viajes).
      if (!db.objectStoreNames.contains(IDB_EXPENSES_STORE)) {
        const store = db.createObjectStore(IDB_EXPENSES_STORE, { keyPath: "id" })
        store.createIndex("date", "date", { unique: false })
      }
    }
    req.onsuccess = (e: any) => resolve(e.target.result)
    req.onerror = (e: any) => reject(e.target.error)
  })
}

// Guarda toda la lista (no sólo el último trip) para que IndexedDB sea una
// segunda copia completa: si el teléfono borra localStorage, aquí queda todo.
export async function saveTripsToIndexedDB(trips: Trip[]): Promise<void> {
  const db = await getIndexedDB()
  const now = new Date().toISOString()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([IDB_STORE], "readwrite")
    const store = tx.objectStore(IDB_STORE)
    // IndexedDB es una copia espejo, no un historial: limpiar primero evita
    // que un viaje eliminado reaparezca al reabrir la aplicación.
    store.clear()
    for (const trip of trips) {
      store.put({ ...tripToEntry(stampTrip(trip)), savedAt: trip.raw?.savedAt ?? now })
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

// Lee la copia permanente de IndexedDB. Antes nunca se leía: era el motivo por
// el que al cerrar la app volvían las transacciones viejas y desaparecían las
// nuevas.
export async function loadTripsFromIndexedDB(): Promise<Trip[]> {
  const db = await getIndexedDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([IDB_STORE], "readonly")
    const store = tx.objectStore(IDB_STORE)
    const req = store.getAll()
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? req.result : []
      resolve(rows.map((row: RawEntry) => entryToTrip(row)))
    }
    req.onerror = () => reject(req.error)
  })
}

export async function countIndexedDB(): Promise<number> {
  const db = await getIndexedDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([IDB_STORE, IDB_EXPENSES_STORE], "readonly")
    let total = 0
    const a = tx.objectStore(IDB_STORE).count()
    const b = tx.objectStore(IDB_EXPENSES_STORE).count()
    let pending = 2
    const done = () => {
      pending -= 1
      if (pending === 0) resolve(total)
    }
    a.onsuccess = () => {
      total += Number(a.result) || 0
      done()
    }
    b.onsuccess = () => {
      total += Number(b.result) || 0
      done()
    }
    a.onerror = () => reject(a.error)
    b.onerror = () => reject(b.error)
  })
}

export async function clearIndexedDB(): Promise<void> {
  const db = await getIndexedDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([IDB_STORE, IDB_EXPENSES_STORE], "readwrite")
    tx.objectStore(IDB_STORE).clear()
    tx.objectStore(IDB_EXPENSES_STORE).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

// Expenses: segunda copia completa en IndexedDB (misma idea que los trips).
export async function saveExpensesToIndexedDB(expenses: Expense[]): Promise<void> {
  const db = await getIndexedDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([IDB_EXPENSES_STORE], "readwrite")
    const store = tx.objectStore(IDB_EXPENSES_STORE)
    // Mantener el store como espejo evita que los gastos borrados regresen.
    store.clear()
    for (const expense of expenses) {
      store.put(stampExpense(expense, expense.savedAt ?? new Date().toISOString()))
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function loadExpensesFromIndexedDB(): Promise<Expense[]> {
  const db = await getIndexedDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([IDB_EXPENSES_STORE], "readonly")
    const req = tx.objectStore(IDB_EXPENSES_STORE).getAll()
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? (req.result as Expense[]) : []
      resolve(rows.filter((e) => e && typeof e.id === "string"))
    }
    req.onerror = () => reject(req.error)
  })
}

// RESET TOTAL: borra trips, copia de seguridad, GPS temporal e IndexedDB.
// Los tombstones se guardan aparte (no se borran aquí) para que el borrado
// también llegue al otro teléfono y no "revivan" los trips.
export async function clearAllData(): Promise<{ ok: boolean; error?: string }> {
  const ls = safeLocal()
  if (ls) {
    // claris_finance_sync_state_v1: foto del último sync de DINERO. Sin borrarla,
    // el próximo sync tomaría el libro vacío como "borrado" y lo borraría en la nube.
    for (const key of [...ALL_KEYS, ...TEMP_KEYS, BACKUP_KEY, "claris_finance_sync_state_v1"]) {
      try {
        ls.removeItem(key)
      } catch {}
    }
    // RESET TOTAL: además barrer TODAS las claves claris_* (AI diaria,
    // decisiones del cierre, categorías aprendidas, ajustes, schedules...) para
    // que nada de la historia vieja sobreviva al probar la sync de Plaid fresco.
    for (let i = ls.length - 1; i >= 0; i -= 1) {
      const k = ls.key(i)
      if (k && k.startsWith("claris_")) {
        try {
          ls.removeItem(k)
        } catch {}
      }
    }
  }
  try {
    await clearIndexedDB()
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't clear IndexedDB" }
  }
  return { ok: true }
}

export type StorageInfo = {
  trips: number
  expenses: number
  bytes: number
  keys: number
  lastSavedAt: string | null
  localStorageOk: boolean
  indexedDbOk: boolean
  indexedDbCount: number
  tombstones: number
  syncCodeSet: boolean
}

// Datos que se muestran en la pestaña DATA para que se vea de un vistazo si el
// teléfono está guardando de verdad.
export async function storageInfo(tripCount: number, expenseCount: number = 0): Promise<StorageInfo> {
  const ls = safeLocal()
  let bytes = 0
  let keys = 0
  if (ls) {
    for (let i = 0; i < ls.length; i += 1) {
      const key = ls.key(i)
      if (!key) continue
      keys += 1
      bytes += key.length + (ls.getItem(key) ?? "").length
    }
  }

  let indexedDbOk = false
  let indexedDbCount = 0
  try {
    indexedDbCount = await countIndexedDB()
    indexedDbOk = true
  } catch {}

  return {
    trips: tripCount,
    expenses: expenseCount,
    bytes,
    keys,
    lastSavedAt: lastSavedAt(),
    // "Ok" = se puede escribir, no solo leer (cuota llena no es ok).
    localStorageOk: localStorageWritable(ls),
    indexedDbOk,
    indexedDbCount,
    tombstones: Object.keys(loadTombstones()).length + Object.keys(loadExpenseTombstones()).length,
    syncCodeSet: !!loadSyncCode(),
  }
}

