"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, Camera, Check, ChevronDown, Languages } from "lucide-react"
import { BottomNav, TABS_EN_CAJON, TABS_EN_MAS, type Tab } from "./bottom-nav"
import { AIScreen } from "./ai-screen"
import { DataScreen } from "./data-screen"
import { HowItWorksScreen } from "./how-it-works-screen"
import { DashScreen } from "./dash-screen"
import { V1DashScreen } from "./v1-dash/v1-dash-screen"
import { EntryScreen } from "./entry-screen"
import { ExpensesScreen } from "./expenses-screen"
import { FinanceScreen } from "./finance-screen"
import { RegisterScreen } from "./register-screen"
import { ReportsScreen } from "./reports-screen"
import { SobresScreen } from "./sobres-screen"
import { TollAuditScreen } from "./toll-audit-screen"
import { CreditScreen } from "./credit-screen"
import { CRMScreen } from "./crm-screen"
import { Tax2026Screen } from "./tax-2026-screen"
import { LibroApp } from "../libro/libro-app"
import { pushScannedExpenseToLibroInbox } from "@/lib/libro/scan-door"
import { syncEzpassWeekly } from "./ezpass-weekly"
import { detectCrossedTollsDetailed } from "./toll-detect"
import { loadTollPaymentMode, rateForMode, saveTollPaymentMode } from "./toll-payment"
import { addShiftTolls, loadShiftTolls, SHIFT_TOLLS_EVENT, verrazzanoSeedEntry, VERRAZZANO_SEED_KEY, registerStorageReclaim } from "./shift-tolls"
import { CURRENT_PICKUP_KEY } from "./geo"
import { TripEditSheet } from "./trip-edit-sheet"
import { ReceiptScanner } from "./receipt-scanner"
import { runIncomeEvidenceFlush } from "./income-evidence-store"
import { checkScanInbox, pickupScanInboxFile } from "./scan-inbox"
import { DispatchFab } from "./dispatch-fab"
import { CameraRecordingSwitch } from "./recording-indicator"
import { findDispatchDuplicate, type DispatchScan } from "./dispatch-scan"
import { requestOpenAccount } from "./account-flags"
import { useShift } from "./shift"
import { resolvePanelReservation, type PanelClientLike, type PanelReservationDraft, type PanelReservationOutcome } from "@/lib/crm/panel-reservation"
import { buildPlatformScanReservation } from "@/lib/crm/platform-scan-reservation"
import { guardarMovimiento, movimientoDeGasto } from "./cash-flow-store"
import { purgeFinanceCloud, startFinanceCloud } from "./finance-cloud"
import { executeCrmCloudReset, planCrmReset, readCrmRegistries, writeCrmResetRemainder } from "@/lib/crm/crm-reset"
import { applyDifferenceToTrip, applyBankMatchesToTrips, normalizeTripStatus } from "./reconciliation"
import { attachPlatformIncomeEvidence, buildTripFromPlatformIncome, findTripForPlatformIncome, incomeDraftsSameTrip, isTripLikeIncomeDraft, mergeIncomeDraftEnrichment, migratePlatformIncomeInbox, registerPlatformForIncome, type PlatformIncomeDraft, type PlatformIncomeRecord } from "./platform-income"
import { recordTrip } from "./mileage-log"
import { SEED_TRIPS, newTrip, stampExpense, applyExpenseUpdatesToExpenses, grossOf, netOf, tripDateOf, money, type Expense, type ExpenseDocType, type Trip, type ScheduledEntry } from "./types"
import {
  addBillPayment,
  billRemaining,
  learnConfirm,
  offerReceiptBillMatch,
  ruleKeyFor,
  syncBillToProjections,
} from "./bill-payments"
import { buildBackupHtml, collectAppKeys } from "@/lib/backup"
import {
  addExpenseTombstone,
  addTombstone,
  buildExport,
  clearAllData,
  importExport,
  loadExpenseTombstones,
  loadExpenses,
  loadExpensesFromIndexedDB,
  loadSyncCode,
  loadTombstones,
  loadTrips,
  loadTripsFromIndexedDB,
  saveExpenseTombstones,
  saveExpenses,
  saveExpensesToIndexedDB,
  saveSyncCode,
  saveTombstones,
  saveTrips,
  saveTripsToIndexedDB,
  stampTrip,
  reclaimLocalStorageStage,
  RECLAIM_STAGES,
  storageInfo,
  type StorageInfo,
} from "./storage"
import {
  deleteCloudDoc,
  isValidSyncCode,
  mergeTrips,
  MIN_SYNC_CODE_LENGTH,
  savedAtOf,
  syncWithCloud,
  type Tombstones,
} from "@/lib/sync"
import { DATA_SYNC_KEY_STORAGE, resolveDataSyncKey, syncDataWithServer } from "@/lib/data-sync"
import { dataSyncNoteText } from "@/lib/crm/sync-state"
import { localDateKey } from "@/lib/dates"
import { compareVersion } from "@/lib/version-check"
import { getAppLang, setAppLang, txApp, txAppText, L, LANG_EVENT, type AppLang } from "@/lib/app-lang"
import {
  applyMergedFinance,
  collectLocalFinance,
  financeCounts,
  FINANCE_BLOB_KEYS,
  FINANCE_LEDGER_KEY,
  FINANCE_SCHEDULES_KEY,
  FINANCE_SYNCED_EVENT,
  hashText,
} from "./finance-sync"
import { queueDualSync, flushDualSyncQueue } from "./dual-sync"

const PRODUCCION_URL = "https://claris-lime.vercel.app"
const PLATFORM_INCOME_LEGACY_KEY = "claris_platform_income_inbox_v1"
const PLATFORM_INCOME_ARCHIVE_KEY = "claris_platform_income_archive_v1"

// Sync automático entre teléfonos (2026-11-19): firmas baratas para
// detectar cambios sin tocar la red. Cada guardado/edición de viaje o
// gasto re-sella su savedAt, así que id@savedAt cambia con CUALQUIER
// cambio; las finanzas se escriben directo a localStorage desde muchas
// pantallas, así que su firma es el hash del contenido crudo de sus
// claves (el mismo truco de detección que usa finance-sync.ts).
function dataSigOf(trips: Trip[], expenses: Expense[]): string {
  const part = (list: { id: string }[]) => list.map((x) => `${x.id}@${savedAtOf(x as any)}`).join(",")
  return `${part(trips)}|${part(expenses)}`
}

function financeRawSig(): string {
  try {
    const keys: string[] = [FINANCE_LEDGER_KEY, FINANCE_SCHEDULES_KEY, ...FINANCE_BLOB_KEYS]
    return keys.map((k) => `${k}=${hashText(localStorage.getItem(k) || "")}`).join("|")
  } catch {
    return ""
  }
}

function Placeholder({ label }: { label: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
      <p className="text-lg font-bold text-white">{label}</p>
      <p className="font-barlow text-sm text-[var(--ink)]/60">This section isn't in the redesign yet.</p>
    </div>
  )
}

export function CopilotoApp() {
  const [tab, setTab] = useState<Tab>("ENTRY")
  // SWITCH ÚNICO DE IDIOMA (Miguel, 2026-12-01): la raíz escucha el
  // evento global y re-monta TODO el árbol con key={appLang} — cada
  // pantalla se repinta en el idioma elegido, sin recargar la página.
  const [appLang, setAppLangState] = useState<AppLang>(() => getAppLang())
  useEffect(() => {
    const onLang = () => setAppLangState(getAppLang())
    window.addEventListener(LANG_EVENT, onLang)
    return () => window.removeEventListener(LANG_EVENT, onLang)
  }, [])
  // §130 (Miguel, 2026-12-08): la subida diferida de las capturas de
  // ingreso — cada captura vence al final de SU día y esta pasada corre
  // al abrir la app, al volver a ella y cada 10 minutos con la app
  // abierta. Una captura pendiente jamás bloquea nada: vive en el
  // teléfono hasta que su copia sube (income-evidence-store).
  useEffect(() => {
    const run = () => { void runIncomeEvidenceFlush().catch(() => {}) }
    run()
    const iv = setInterval(run, 10 * 60 * 1000)
    const onVis = () => { if (document.visibilityState === "visible") run() }
    document.addEventListener("visibilitychange", onVis)
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", onVis) }
  }, [])
  // §287: aviso instantaneo con Copiloto cerrado. Si Miguel ya dio
  // permiso de notificaciones en este dispositivo, al abrir la app
  // la suscripcion push se re-registra sola en el servidor (antes
  // solo pasaba si entraba a Settings → Notifications, y el almacen
  // viejo de Blob quedo pausado). Sin permiso no se pide nada aqui:
  // pedirlo sigue siendo su toque en Settings.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (!("serviceWorker" in navigator) || !("Notification" in window) || !("PushManager" in window)) return
        if (Notification.permission !== "granted") return
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" })
        const existing = await registration.pushManager.getSubscription()
        if (!existing || cancelled) return
        await fetch("/api/crm/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: existing.toJSON() }),
        }).catch(() => {})
      } catch {}
    })()
    return () => { cancelled = true }
  }, [])
  // Bombillito MESSAGE de TODAY (Miguel, 2026-11-26): tocarlo abre el CRM
  // directo en la pestaña Messages — el nonce le avisa al CRM cada vez.
  const [crmMessagesNonce, setCrmMessagesNonce] = useState(0)
  // P2-18 (lote CRM 2026-11-28): la puerta "Accounting assistant
  // (Gemini)" del panel de Amani pide navegar a Copiloto AI con este
  // evento; sin listener, la puerta solo cerraba el panel.
  useEffect(() => {
    const go = () => setTab("AI")
    window.addEventListener("copiloto:open-copiloto-ai", go)
    return () => window.removeEventListener("copiloto:open-copiloto-ai", go)
  }, [])
  // Auditoría Claude 2026-11-28, punto 1: el logo del CRM es la salida
  // clara de vuelta a Copiloto (el CRM pide salir con este evento).
  useEffect(() => {
    const exit = () => setTab("ENTRY")
    window.addEventListener("copiloto:exit-crm", exit)
    return () => window.removeEventListener("copiloto:exit-crm", exit)
  }, [])
  // §116 (2026-12-05): la Sala de Agentes vive en su propia ruta
  // (/agents); su botón «← CRM» regresa con /?go=crm y esta raíz
  // abre directo en la pestaña CRM. El parámetro se limpia al
  // leerlo para que un refresh no vuelva a forzar la pestaña.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.get("go") === "crm") {
        setTab("CRM")
        params.delete("go")
        const qs = params.toString()
        window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash)
      }
    } catch {}
  }, [])
  const shift = useShift()
  const [trips, setTrips] = useState<Trip[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [editing, setEditing] = useState<Trip | null>(null)
  const [dayClosed, setDayClosed] = useState(false)
  const [hydrated, setHydrated] = useState(false)
  const [saveState, setSaveState] = useState<"idle" | "saved" | "backup" | "error">("idle")
  const [saveError, setSaveError] = useState<string | null>(null)
  const [info, setInfo] = useState<StorageInfo | null>(null)
  const [syncCode, setSyncCode] = useState<string | null>(null)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [syncTone, setSyncTone] = useState<"ok" | "error" | "info">("info")
  const [syncing, setSyncing] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  /** Document type preseleccionado al abrir el escáner desde un register. */
  const [scannerHint, setScannerHint] = useState<ExpenseDocType | "">("")
  /** §127 (Miguel, 2026-12-08): true SOLO cuando el escáner se abre
   *  desde el botón chiquito de TODAY — abre preseleccionado en INGRESO
   *  (la función del escáner de Earnings). Toda otra apertura lo deja en
   *  false y el escáner se comporta como siempre. */
  const [scannerIncome, setScannerIncome] = useState(false)
  // Buzón de fotos del escáner (atajo de iOS): ids esperando en el buzón,
  // la foto ya recogida lista para el escáner, y si Miguel descartó el aviso.
  const [inboxIds, setInboxIds] = useState<string[]>([])
  const [scanInboxError, setScanInboxError] = useState<string | null>(null)
  const [inboxFile, setInboxFile] = useState<File | null>(null)
  const [inboxDismissed, setInboxDismissed] = useState(false)

  // §172 (Miguel 2026-12-11 10:25): la camarita NO sale sola. Igual
  // que la otra cámara: apagada sin popup; solo aparece cuando él la
  // activa con el botón en "Más". Clave v2: los teléfonos que la
  // tenían encendida por defecto dejan de verla al actualizar.
  const [fabOn, setFabOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem("claris_dispatch_fab_on_v2") === "1"
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem("claris_dispatch_fab_on_v2", fabOn ? "1" : "0")
    } catch {}
  }, [fabOn])
  // Lectura de una foto de despacho lista para llenar TODAY.
  const [dispatchFill, setDispatchFill] = useState<{ scan: DispatchScan; n: number } | null>(null)

  // §128 (Miguel, 2026-12-08): escaneo de ingreso esperando fundirse en
  // el viaje ABIERTO de TODAY (el que ya tiene pickup/dropoff), y si ese
  // viaje abierto existe. Si no se funde, nace el viaje §126 — el ingreso
  // nunca se pierde ni se cuenta dos veces.
  const [incomeFill, setIncomeFill] = useState<{ entryId: string; amount: number; date: string; draft: PlatformIncomeDraft; n: number } | null>(null)
  const entryOpenTripRef = useRef(false)
  // §132: espejo en ref de la fusión §128 viva — la bajada del inbox
  // no debe tocar el ítem que TODAY está fundiendo en este momento.
  const incomeFillRef = useRef<typeof incomeFill>(null)
  useEffect(() => { incomeFillRef.current = incomeFill }, [incomeFill])

  // §286: lectura/escritura de registros de ingreso legacy/archivo.
  // Un contenido ilegible se respalda tal cual y la migración se detiene:
  // nunca se pisa ni se pierde evidencia por limpiar la pantalla.
  function readPlatformIncomeRecords(key: string): PlatformIncomeRecord[] | null {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return []
      try {
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed : null
      } catch {
        try { localStorage.setItem(`${key}_unreadable_backup`, raw) } catch {}
        return null
      }
    } catch {
      return null
    }
  }

  function writePlatformIncomeRecords(key: string, entries: PlatformIncomeRecord[]): boolean {
    try {
      localStorage.setItem(key, JSON.stringify(entries))
      return true
    } catch {}
    for (const backup of ["ic_tip_tracker_backup", "ic_expenses_backup"]) {
      try { localStorage.removeItem(backup) } catch {}
    }
    try {
      localStorage.setItem(key, JSON.stringify(entries))
      return true
    } catch {}
    const compact = (keepSource: boolean) =>
      entries.map((item, i) => {
        if (!item?.platformIncome?.sourceText) return item
        if (keepSource && i === 0) return item
        return {
          ...item,
          platformIncome: {
            ...item.platformIncome,
            sourceText: keepSource ? String(item.platformIncome.sourceText).slice(0, 1200) : undefined,
          },
        }
      })
    try {
      localStorage.setItem(key, JSON.stringify(compact(true)))
      return true
    } catch {}
    try {
      localStorage.setItem(key, JSON.stringify(compact(false)))
      return true
    } catch {
      return false
    }
  }

  function replaceTripFromIncome(updated: Trip): Trip {
    const stamped = stampTrip(normalizeTripStatus(updated))
    tripsRef.current = tripsRef.current.map((t) => (t.id === stamped.id ? stamped : t))
    setTrips((prev) => prev.map((t) => (t.id === stamped.id ? stamped : t)))
    queueDualSync(stamped)
    return stamped
  }

  function removePlatformIncomeRecordEverywhere(entryId: string, draft?: PlatformIncomeDraft) {
    for (const key of [PLATFORM_INCOME_LEGACY_KEY, PLATFORM_INCOME_ARCHIVE_KEY]) {
      const records = readPlatformIncomeRecords(key)
      if (!records?.length) continue
      const next = records.filter((item) => {
        if (item.id === entryId) return false
        if (!draft || !item.platformIncome) return true
        if (draft.duplicateKey && item.platformIncome.duplicateKey === draft.duplicateKey) return false
        return !incomeDraftsSameTrip(item.platformIncome, draft)
      })
      if (next.length !== records.length) writePlatformIncomeRecords(key, next)
    }
  }

  /**
   * §286: nace el Trip de Earnings de un escaneo válido, directamente
   * arriba en su fecha/plataforma. Id determinista por captura: guardar,
   * migrar o reintentar nunca crea un segundo viaje del mismo escaneo.
   */
  function createTripFromScannedIncome(entryId: string, amount: number, date: string, draft: PlatformIncomeDraft): Trip | null {
    const linked = findTripForPlatformIncome(tripsRef.current, entryId, draft)
    if (linked) return linked
    const trip = buildTripFromPlatformIncome({
      id: `platform-income-${entryId}`,
      entryId,
      amount,
      date,
      draft,
      nowIso: new Date().toISOString(),
      fallbackTime: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    })
    const stamped = stampTrip(normalizeTripStatus(trip))
    tripsRef.current = [stamped, ...tripsRef.current]
    setTrips((prev) => (prev.some((t) => t.id === stamped.id) ? prev : [stamped, ...prev]))
    queueDualSync(stamped)
    // §298 (Miguel, 2026-12-25): el trabajo de plataforma de hoy/mañana
    // nace TAMBIÉN en CRM TRIPS, enlazado a este viaje. Sin cliente,
    // sin mensajes, dinero contado una sola vez (aquí en Earnings).
    // Si el CRM local no se puede leer/escribir, el viaje de dinero
    // ya quedó guardado y esto nunca lo tumba.
    try {
      const rawRes = JSON.parse(localStorage.getItem("claris_crm_reservations_v1") || "[]")
      const existingRes = Array.isArray(rawRes) ? (rawRes as Array<Record<string, unknown>>) : []
      const outcome = buildPlatformScanReservation(existingRes, {
        entryId,
        tripId: stamped.id,
        platformLabel: String(registerPlatformForIncome(draft.platform)),
        serviceDate: date,
        todayKey: localDateKey(new Date()),
        pickupTime: draft.pickupTime || draft.time || stamped.time,
        pickup: draft.pickup || stamped.pickup,
        stops: draft.stops,
        dropoff: draft.dropoff || stamped.dropoff,
        amount,
        duplicateKey: draft.duplicateKey,
        confirmationNo: draft.confirmationNo,
        voucherNo: draft.voucherNo,
        nowIso: new Date().toISOString(),
        newId: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `scan-res-${Date.now()}`,
      })
      let reservation: Record<string, unknown> | undefined
      if (outcome.kind === "created") {
        const next = [outcome.reservation, ...existingRes]
        localStorage.setItem("claris_crm_reservations_v1", JSON.stringify(next))
        const verifyRaw = JSON.parse(localStorage.getItem("claris_crm_reservations_v1") || "[]")
        if (!Array.isArray(verifyRaw) || !verifyRaw.some((r: Record<string, unknown>) => r?.id === outcome.reservation.id)) {
          throw new Error("reservation_local_write_not_verified")
        }
        reservation = outcome.reservation
      } else if (outcome.kind === "duplicate") {
        reservation = existingRes.find((r) => String(r.id || "") === outcome.existingId)
      } else {
        const message = `Earnings was saved, but CRM reservation was not created: ${outcome.reason}.`
        setSyncTone("error")
        setSyncMessage(message)
        window.alert(message)
      }

      // A localStorage write is not proof of a CRM cloud save. Push this
      // exact reservation through the authenticated CRM state API and
      // require the server to acknowledge its id. No messages are created.
      if (reservation) {
        void (async () => {
          try {
            const response = await fetch("/api/crm/state", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ upsertReservations: [reservation] }),
            })
            const result = await response.json().catch(() => ({})) as {
              ok?: boolean
              written?: { reservations?: string[] }
            }
            if (!response.ok || !result.ok || !result.written?.reservations?.includes(String(reservation?.id || ""))) {
              throw new Error(typeof (result as any).error === "string" ? (result as any).error : `crm_sync_http_${response.status}`)
            }
            setSyncTone("ok")
            setSyncMessage("Scanned job saved in CRM TRIPS and confirmed by the CRM server. Earnings counts the money once.")
          } catch (error) {
            const reason = error instanceof Error ? error.message : "unknown_error"
            const message = `Earnings was saved. The CRM reservation is on this phone, but cloud confirmation failed (${reason}); do not rescan. Open CRM and retry sync.`
            setSyncTone("error")
            setSyncMessage(message)
            window.alert(message)
          }
        })()
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown_error"
      const message = `Earnings was saved, but the CRM reservation could not be saved locally (${reason}). Do not rescan; review CRM TRIPS before retrying.`
      setSyncTone("error")
      setSyncMessage(message)
      window.alert(message)
    }
    try {
      recordTrip(
        { pickup: stamped.pickup, dropoff: stamped.dropoff, platform: String(stamped.platform ?? ""), time: stamped.time },
        tripDateOf(stamped),
      )
    } catch {}
    return stamped
  }

  /** §128: TODAY reporta si el escaneo se fundió en su viaje abierto. */
  function settleIncomeFill(merged: boolean) {
    const fill = incomeFill
    setIncomeFill(null)
    if (!fill) return
    if (!merged) {
      try { createTripFromScannedIncome(fill.entryId, fill.amount, fill.date, fill.draft) } catch {}
    }
    // El viaje ya lleva la evidencia (§286): ningún registro legacy o de
    // archivo del mismo escaneo queda esperando abajo.
    try { removePlatformIncomeRecordEverywhere(fill.entryId, fill.draft) } catch {}
  }

  /**
   * §286 (Miguel, 2026-12-19, foto Earnings Dec 19, 26 PENDING): no hay
   * cuadro PLATFORM INCOME INBOX. Al abrir la versión nueva, cada ítem
   * legacy se enlaza a su viaje existente, crea su viaje una sola vez
   * si faltaba, o queda en archivo interno recuperable si es documento
   * de período o le falta un dato esencial. El archivo se escribe ANTES
   * de limpiar el legacy; si no cabe, no se limpia nada y se reintenta.
   */
  function migratePlatformIncomeLegacy() {
    try {
      const entries = readPlatformIncomeRecords(PLATFORM_INCOME_LEGACY_KEY)
      if (!entries?.length) return
      const archive = readPlatformIncomeRecords(PLATFORM_INCOME_ARCHIVE_KEY)
      if (!archive) return
      const result = migratePlatformIncomeInbox({
        entries,
        trips: tripsRef.current,
        archive,
        deletedTripIds: tombstonesRef.current ?? {},
        pendingFillEntryId: incomeFillRef.current?.entryId,
        nowIso: new Date().toISOString(),
        fallbackTime: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
      })
      if (result.archive.length !== archive.length || result.archivedEntryIds.length > 0) {
        if (!writePlatformIncomeRecords(PLATFORM_INCOME_ARCHIVE_KEY, result.archive)) return
      }
      if (result.changedTripIds.length > 0) {
        const changed = new Set(result.changedTripIds)
        const stampedTrips = result.trips.map((t) =>
          changed.has(t.id) ? stampTrip(normalizeTripStatus(t)) : t,
        )
        tripsRef.current = stampedTrips
        setTrips(stampedTrips)
        for (const trip of stampedTrips) {
          if (!changed.has(trip.id)) continue
          queueDualSync(trip)
          if (result.createdTripIds.includes(trip.id)) {
            try {
              recordTrip(
                { pickup: trip.pickup, dropoff: trip.dropoff, platform: String(trip.platform ?? ""), time: trip.time },
                tripDateOf(trip),
              )
            } catch {}
          }
        }
      }
      writePlatformIncomeRecords(PLATFORM_INCOME_LEGACY_KEY, result.remaining)
    } catch {}
  }

  useEffect(() => {
    if (!hydrated) return
    migratePlatformIncomeLegacy()
    const onVis = () => { if (document.visibilityState === "visible") migratePlatformIncomeLegacy() }
    document.addEventListener("visibilitychange", onVis)
    // §286: la subida diferida de evidencia marca la captura en el viaje
    // guardado; se funde ese campo en memoria para que el próximo
    // persist no lo pise con una copia vieja.
    const onEvidence = () => {
      try {
        const stored = loadTrips() ?? []
        let changed = false
        const next = tripsRef.current.map((trip) => {
          const saved = stored.find((t) => t.id === trip.id)
          const savedDraft = (saved?.raw as Record<string, unknown> | undefined)?.platformIncome as PlatformIncomeDraft | undefined
          const currentDraft = (trip.raw as Record<string, unknown> | undefined)?.platformIncome as PlatformIncomeDraft | undefined
          if (!savedDraft || !currentDraft) return trip
          if (savedDraft.evidence === currentDraft.evidence && savedDraft.localEvidence === currentDraft.localEvidence) return trip
          changed = true
          return {
            ...trip,
            raw: {
              ...(trip.raw ?? {}),
              platformIncome: {
                ...currentDraft,
                evidence: savedDraft.evidence ?? currentDraft.evidence,
                localEvidence: savedDraft.localEvidence ?? currentDraft.localEvidence,
              },
            },
          }
        })
        if (changed) {
          tripsRef.current = next
          setTrips(next)
        }
      } catch {}
    }
    window.addEventListener("claris:platform-income-inbox-updated", onEvidence)
    return () => {
      document.removeEventListener("visibilitychange", onVis)
      window.removeEventListener("claris:platform-income-inbox-updated", onEvidence)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated])

  function handleDispatchFill(scan: DispatchScan): string | null {
    // Anti-duplicado: el mismo trabajo (voucher / Conf#) no entra dos veces.
    const dup = findDispatchDuplicate(tripsRef.current, scan)
    if (dup) {
      return `This job is already entered (${scan.voucherNo ? `Voucher ${scan.voucherNo}` : `Conf# ${scan.confNo}`}). Nothing was filled.`
    }
    setDispatchFill({ scan, n: Date.now() })
    setTab("ENTRY")
    return null
  }

  const refreshScanInbox = useCallback(() => {
    checkScanInbox()
      .then((list) => {
        setInboxIds(list.map((x) => x.id))
        setScanInboxError(null)
      })
      .catch((error) => {
        setInboxIds([])
        setScanInboxError(error instanceof Error ? error.message : "inbox_check_failed")
      })
  }, [])

  // Revisa el buzón al abrir la app y cada vez que vuelve a primer plano.
  useEffect(() => {
    refreshScanInbox()
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshScanInbox()
    }
    // Detect a new iPhone Shortcut upload while Copiloto is already open.
    // Poll only in the foreground; the API returns metadata, never photo bytes.
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshScanInbox()
    }, 10_000)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.clearInterval(poll)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [refreshScanInbox])

  const [mas, setMas] = useState(false)
  const [cajonOpen, setCajonOpen] = useState(false)
  const [copiaVieja, setCopiaVieja] = useState<string | null>(null)
  const [updateSha, setUpdateSha] = useState<string | null>(null)
  // Sha de producción cuando ESTA copia es una versión de prueba más nueva.
  const [versionPrueba, setVersionPrueba] = useState<string | null>(null)
  const [avisoCerrado, setAvisoCerrado] = useState(false)

  const tripsRef = useRef<Trip[]>([])
  const expensesRef = useRef<Expense[]>([])
  const tombstonesRef = useRef<Tombstones>({})
  const expenseTombstonesRef = useRef<Tombstones>({})
  const savedTimer = useRef<number | null>(null)
  const autoSynced = useRef(false)
  const syncInFlight = useRef(false)
  // Sync automático entre teléfonos (/api/data/*, sin código): activo
  // solo si hay llave guardada en este teléfono. Silencioso siempre.
  const [dataSyncKey, setDataSyncKey] = useState<string | null>(null)
  // §157: el último ciclo del sync automático, VISIBLE en DATA. Antes
  // todo fallo se tragaba y el teléfono sin sesión parecía "al día".
  const [dataSyncNote, setDataSyncNote] = useState<string | null>(null)
  const dataSyncInFlight = useRef(false)
  const dataAutoSynced = useRef(false)
  const dataDebounce = useRef<number | null>(null)
  const lastDataSig = useRef<string | null>(null)
  const lastFinanceSig = useRef<string | null>(null)

  useEffect(() => {
    tripsRef.current = trips
  }, [trips])

  // Proyecciones ↔ Supabase (Miguel, 2026-10-26): libro, recurrentes y
  // demás datos de DINERO viven en la nube (app_state 'finance') para
  // que se abran en cualquier teléfono; el localStorage es solo caché.
  useEffect(() => {
    startFinanceCloud()
  }, [])

  useEffect(() => {
    // §168 (Miguel, 2026-12-11: «cada vez tengo que ser yo quien diga
    // que no sincroniza»): la raíz solo chequeaba al abrir y pintaba
    // un banner chiquito — una app dejada abierta en un teléfono
    // corría la versión vieja para siempre y cada teléfono pintaba
    // distinto. Ahora, misma disciplina que la Sala (§119): chequeo
    // al abrir, a los 8s, cada 60s, al restaurar (pageshow) y al
    // volver al frente; dos veredictos «older» seguidos → recarga
    // automática UNA vez por sha de producción (marca sessionStorage,
    // sin bucle); si tras recargar sigue vieja, banner claro. Así
    // iPhone y Samsung convergen solos a la misma versión.
    const propio = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA
    if (!propio) return
    let vivo = true
    let desajustes = 0
    // §169 (Miguel en vivo 2026-12-11: «está pegado»): la recarga de
    // actualización NO cae encima de un toque suyo — si tocó/tecleó
    // hace menos de 20 s, se espera al siguiente chequeo (60 s). Una
    // recarga a mitad de uso se siente como pantalla congelada.
    let ultimoToque = 0
    const marcarToque = () => { ultimoToque = Date.now() }
    window.addEventListener("pointerdown", marcarToque, { passive: true })
    window.addEventListener("keydown", marcarToque)
    async function revisar() {
      try {
        const res = await fetch(`${PRODUCCION_URL}/api/version`, { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as { sha?: string; short?: string; builtAt?: string | null }
        if (!vivo || !data.sha) return
        const estado = compareVersion(
          { sha: propio, builtAt: process.env.NEXT_PUBLIC_BUILD_TIME },
          { sha: data.sha, builtAt: data.builtAt },
        )
        if (estado === "older") {
          desajustes += 1
          setVersionPrueba(null)
          // §280B: banner visible desde el PRIMER veredicto (Miguel cerró
          // y abrió y miró de inmediato: copia vieja sin aviso = «no
          // tiene el Berrazano»).
          // §280C (segundo fallo 12:27 EST «está vacío»): esperar el
          // segundo veredicto (8 s) + 20 s sin tocar dejaba su teléfono
          // en la copia vieja mientras él miraba TODAY manejando. Si no
          // ha tocado en 20 s y no hay hoja/recibo abierto, la recarga
          // va al PRIMER veredicto (una vez por sha, sin bucle); si
          // está tocando, banner con tap-to-update como antes (§169/§198
          // intactos: nunca encima de un toque ni de un cobro).
          const ocupadoYa = !!document.querySelector(".sheetwrap, .rcscreen") || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")
          if (desajustes < 2 && (ocupadoYa || Date.now() - ultimoToque < 20000)) { setCopiaVieja(data.short ?? data.sha.slice(0, 7)); return }
          const key = "claris_app_reloaded_for_" + data.sha
          let already = false
          try { already = sessionStorage.getItem(key) === "1" } catch {}
          setUpdateSha(data.sha)
          if (!already) {
            /* §198 (Miguel 19:51 EST procesando cash): NUNCA recargar
               encima de una hoja de cobro/recibo abierta ni tecleando:
               el deploy §197 cayó con su pestaña en el pago y la
               pantalla murió blanca. Se avisa y se espera a que cierre. */
            const ocupado = !!document.querySelector(".sheetwrap, .rcscreen") || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")
            if (ocupado || Date.now() - ultimoToque < 20000) {
              /* §172 (Miguel 10:19 EST: «no se está actualizando»):
                 posponer en silencio dejaba el iPhone en la versión
                 vieja mientras él probaba. Ahora se AVISA con botón
                 visible «tap to update»; la recarga automática sigue
                 esperando 20 s sin tocar. */
              setCopiaVieja(data.short ?? data.sha.slice(0, 7))
              return
            }
            try { sessionStorage.setItem(key, "1") } catch {}
            const u = new URL(window.location.href)
            u.searchParams.set("v", data.sha.slice(0, 7))
            window.location.replace(u.toString())
          } else {
            setCopiaVieja(data.short ?? data.sha.slice(0, 7))
          }
        } else if (estado === "newer") {
          // Preview más nueva que producción: aviso informativo, no "copia vieja".
          desajustes = 0
          setCopiaVieja(null)
          setVersionPrueba(data.short ?? data.sha.slice(0, 7))
        } else {
          desajustes = 0
          setCopiaVieja(null)
          setVersionPrueba(null)
        }
      } catch {}
    }
    void revisar()
    const id = window.setTimeout(() => void revisar(), 8000)
    const cadaMinuto = window.setInterval(() => void revisar(), 60000)
    const onShow = () => { void revisar() }
    const onVis = () => { if (document.visibilityState === "visible") void revisar() }
    window.addEventListener("pageshow", onShow)
    document.addEventListener("visibilitychange", onVis)
    return () => {
      vivo = false
      window.clearTimeout(id)
      window.clearInterval(cadaMinuto)
      window.removeEventListener("pageshow", onShow)
      document.removeEventListener("visibilitychange", onVis)
      window.removeEventListener("pointerdown", marcarToque)
      window.removeEventListener("keydown", marcarToque)
    }
  }, [])

  useEffect(() => {
    expensesRef.current = expenses
  }, [expenses])

  // Guardado con dos copias SIEMPRE (Miguel, 2026-12-13: «Error saving:
  // Browser storage is blocked» en TODAY). Antes, si localStorage fallaba
  // (bloqueado o cuota llena), persist() regresaba ANTES de escribir
  // IndexedDB: la copia de rescate nunca se escribía y solo quedaba el
  // error rojo. Ahora IndexedDB se escribe pase lo que pase con
  // localStorage, y el estado dice la verdad:
  //  - local ok                  -> "Saved"
  //  - local falla, IndexedDB ok -> guardado en la copia del teléfono,
  //    aviso honesto, nada perdido (al reabrir, hydrate fusiona IndexedDB)
  //  - ambas fallan              -> error visible; los datos quedan en
  //    memoria y se reintenta al volver a primer plano / recuperar red.
  const persist = useCallback(async (list: Trip[], expenseList: Expense[] = expensesRef.current) => {
    const res = saveTrips(list)
    const resExp = saveExpenses(expenseList)
    const localError = !res.ok ? res.error : !resExp.ok ? resExp.error : undefined
    const [idbTrips, idbExpenses] = await Promise.allSettled([
      saveTripsToIndexedDB(list),
      saveExpensesToIndexedDB(expenseList),
    ])
    const idbOk = idbTrips.status === "fulfilled" && idbExpenses.status === "fulfilled"
    if (!localError) {
      setSaveState("saved")
      setSaveError(null)
      if (savedTimer.current) window.clearTimeout(savedTimer.current)
      savedTimer.current = window.setTimeout(() => setSaveState("idle"), 2000)
      return
    }
    if (idbOk) {
      setSaveState("backup")
      setSaveError(localError ?? "Browser storage is blocked")
      return
    }
    setSaveState("error")
    setSaveError(localError ?? "Couldn't save")
  }, [])

  // Reintento del guardado cuando la copia principal falló: al volver a
  // primer plano o recuperar conexión se vuelve a intentar con lo que hay
  // en memoria (nunca se descarta ni se pisa con una copia vieja).
  const saveStateRef = useRef(saveState)
  saveStateRef.current = saveState
  useEffect(() => {
    if (!hydrated) return
    const retry = () => {
      if (saveStateRef.current === "backup" || saveStateRef.current === "error") {
        void persist(tripsRef.current, expensesRef.current)
      }
    }
    const onVis = () => {
      if (document.visibilityState === "visible") retry()
    }
    window.addEventListener("focus", retry)
    window.addEventListener("online", retry)
    document.addEventListener("visibilitychange", onVis)
    return () => {
      window.removeEventListener("focus", retry)
      window.removeEventListener("online", retry)
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [hydrated, persist])

  useEffect(() => {
    let cancelled = false
    async function hydrate() {
      const local = loadTrips() ?? []
      const at = new Date().toISOString()
      const withStamps = local.some((t) => !t.raw?.savedAt)
        ? local.map((t) => (t.raw?.savedAt ? t : stampTrip(t, at)))
        : local
      let permanent: Trip[] = []
      try {
        permanent = await loadTripsFromIndexedDB()
      } catch {}
      const merged = mergeTrips(withStamps, permanent, loadTombstones())
      const localExp = loadExpenses() ?? []
      let permanentExp: Expense[] = []
      try {
        permanentExp = await loadExpensesFromIndexedDB()
      } catch {}
      const mergedExp = mergeTrips(localExp, permanentExp, loadExpenseTombstones())
      if (cancelled) return
      tombstonesRef.current = merged.deleted
      saveTombstones(merged.deleted)
      expenseTombstonesRef.current = mergedExp.deleted
      saveExpenseTombstones(mergedExp.deleted)
      setTrips(merged.trips)
      tripsRef.current = merged.trips
      setExpenses(mergedExp.trips as Expense[])
      expensesRef.current = mergedExp.trips as Expense[]
      setSyncCode(loadSyncCode())
      const dkey = resolveDataSyncKey()
      if (dkey) setDataSyncKey(dkey)
      lastFinanceSig.current = financeRawSig()
      setHydrated(true)
    }
    hydrate()
    return () => {
      cancelled = true
    }
  }, [])

  // E-ZPass semanal: los peajes del día se totalizan y se acumulan en el bill
  // del viernes (idempotente: solo aplica deltas). Corre al hidratar y con cada
  // cambio de trips.
  useEffect(() => {
    if (!hydrated) return
    try {
      syncEzpassWeekly(tripsRef.current || [])
    } catch {}
  }, [hydrated, trips])

  // Diario de peajes del turno (Miguel, 2026-10-29): con el turno prendido,
  // la detección corre TODO el turno — también entre trabajos, sin viaje
  // activo — y esas pasadas van al diario del turno (shift-tolls), no se
  // pierden. Si hay un viaje activo (pickup capturado), el viaje mismo
  // registra sus peajes en su nota: aquí se salta para no duplicar.
  // La misma plaza no se anota dos veces en 20 min a nivel turno (tráfico
  // detenido junto a la plaza no cobra doble); pasada esa ventana, si la
  // cruza otra vez, cuenta otra vez.
  const shiftTollCooldown = useRef<Map<string, number>>(new Map())
  // §280 (Miguel, 2026-12-16): «tengo Copiloto abierto porque quiero que
  // se vaya marcando cada toll» — la vigilancia de tolls corre con
  // Copiloto abierto, no solo con START. En iPhone PWA el GPS se pausa
  // en segundo plano/pantalla apagada: al volver, el cruce se recupera
  // con el segmento último-fix→fix-actual (catch-up), sin duplicar.
  const lastTollFix = useRef<{ lat: number; lng: number; heading?: number | null } | null>(null)
  useEffect(() => {
    // §280 siembra Verrazzano ya pasado hoy + modo renta Avis de este viaje.
    // §280B (fallo en teléfono 12:24 EST «No tiene el Berrazano»): la
    // llave única sellaba el intento aunque la entrada no quedara
    // pintada (bundle viejo al cerrar/abrir, o la nube pisando el
    // diario tras sembrar). Ahora se RE-VERIFICA presencia en cada
    // apertura, al volver al frente y tras cada sync de finanzas:
    // si falta y sigue en ventana, se siembra; si ya está, no duplica
    // (verrazzanoSeedEntry devuelve null). Idempotente por plaza+día.
    registerStorageReclaim(reclaimLocalStorageStage, RECLAIM_STAGES)
    const ensureSeed = () => {
      try {
        const seed = verrazzanoSeedEntry(loadShiftTolls())
        if (seed) { addShiftTolls([seed]); saveTollPaymentMode("rental") }
        localStorage.setItem(VERRAZZANO_SEED_KEY, "1")
      } catch {}
    }
    ensureSeed()
    const onVisSeed = () => { if (document.visibilityState === "visible") ensureSeed() }
    window.addEventListener(FINANCE_SYNCED_EVENT, ensureSeed)
    document.addEventListener("visibilitychange", onVisSeed)
    shift.ensureGpsWatch()
    return () => {
      window.removeEventListener(FINANCE_SYNCED_EVENT, ensureSeed)
      document.removeEventListener("visibilitychange", onVisSeed)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const fix = shift.gps
    if (!fix) return
    try {
      /* §288C: un CURRENT_PICKUP viejo (de otro día/viaje) apagaba
         el diario TODAY para siempre. Solo salta si el pickup es
         reciente (<12 h): ese viaje anota sus tolls en su nota. */
      const rawPickup = localStorage.getItem(CURRENT_PICKUP_KEY)
      if (rawPickup) {
        const at = Date.parse(JSON.parse(rawPickup)?.timestamp || "")
        if (Number.isFinite(at) && Date.now() - at < 12 * 3600_000) return
      }
    } catch {}
    const now = new Date()
    const nowMs = now.getTime()
    const COOLDOWN_MS = 20 * 60_000
    const hit = new Set<string>()
    for (const [plaza, at] of shiftTollCooldown.current) {
      if (nowMs - at < COOLDOWN_MS) hit.add(plaza)
    }
    // Semilla desde el diario de hoy (por si la app se reabrió a mitad de turno).
    const pad = (n: number) => String(n).padStart(2, "0")
    const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    const nowMin = now.getHours() * 60 + now.getMinutes()
    for (const t of loadShiftTolls()) {
      if (t.date !== todayKey) continue
      const m = /^(\d{2}):(\d{2})$/.exec(t.time || "")
      if (!m) continue
      if (nowMin - (Number(m[1]) * 60 + Number(m[2])) < 20) hit.add(t.plaza)
    }
    let prevFix = lastTollFix.current
    if (!prevFix) { try { prevFix = JSON.parse(localStorage.getItem("claris_last_toll_fix_v1") || "null") } catch {} }
    const fresh = detectCrossedTollsDetailed(prevFix, fix, hit, now)
    lastTollFix.current = { lat: fix.lat, lng: fix.lng, heading: fix.heading ?? null }
    try { localStorage.setItem("claris_last_toll_fix_v1", JSON.stringify(lastTollFix.current)) } catch {}
    if (fresh.length === 0) return
    fresh.forEach((c) => shiftTollCooldown.current.set(c.plaza.name, nowMs))
    addShiftTolls(
      fresh.map((c) => ({
        id: `st-${nowMs}-${c.plaza.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`,
        date: todayKey,
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
        plaza: c.plaza.name,
        amount: c.free ? 0 : rateForMode(c.plaza, now, loadTollPaymentMode()),
        mode: loadTollPaymentMode(),
        direction: c.free ? "free direction ($0)" : undefined,
      }))
    )
  }, [shift.gps])
  // El bill del viernes también se actualiza cuando entra una pasada al diario.
  useEffect(() => {
    if (!hydrated) return
    const onDiary = () => {
      try {
        syncEzpassWeekly(tripsRef.current || [])
      } catch {}
    }
    window.addEventListener(SHIFT_TOLLS_EVENT, onDiary)
    return () => window.removeEventListener(SHIFT_TOLLS_EVENT, onDiary)
  }, [hydrated])

  useEffect(() => {
    if (!hydrated) return
    flushDualSyncQueue((id) => tripsRef.current.find((t) => t.id === id))
  }, [hydrated])

  useEffect(() => {
    if (!hydrated) return
    const timer = window.setTimeout(() => persist(trips, expenses), 250)
    return () => window.clearTimeout(timer)
  }, [trips, expenses, hydrated, persist])

  // ADOPCIÓN DE GASTOS DESDE LA NUBE (arreglo de raíz, Miguel 2026-11-03):
  // finance-cloud fusiona la nube en el localStorage y avisa con
  // FINANCE_SYNCED_EVENT, pero esta raíz seguía mostrando — y volviendo a
  // guardar — su estado en memoria, que podía ser la copia vieja: el pago
  // del carro aparecía al abrir (llegaba la nube) y desaparecía al minuto
  // (esta raíz republicaba su lista vieja y la fusión la ratificaba).
  // Ahora, con cada aviso, el estado adopta lo guardado SOLO donde lo
  // guardado es igual o más nuevo (updatedAt manda; más pagos con la
  // misma fecha también): un editado local recién hecho nunca se pisa
  // (su updatedAt es el más nuevo), y lo que la nube corrigió entra.
  // Los borrados en sesión no se fuerzan aquí: siguen el curso normal
  // de la fusión entre aperturas.
  useEffect(() => {
    if (!hydrated) return
    const adopt = () => {
      const stored = loadExpenses() ?? []
      const cur = expensesRef.current
      if (!stored.length) return
      const curById = new Map(cur.map((e) => [e.id, e]))
      let changed = false
      const seen = new Set<string>()
      const next: Expense[] = []
      for (const s of stored) {
        seen.add(s.id)
        const c = curById.get(s.id)
        if (!c) {
          next.push(s)
          changed = true
          continue
        }
        const sAt = String(s.updatedAt || "")
        const cAt = String(c.updatedAt || "")
        const sMorePays = (s.payments?.length || 0) > (c.payments?.length || 0)
        if ((sAt > cAt || (sMorePays && sAt >= cAt)) && JSON.stringify(s) !== JSON.stringify(c)) {
          next.push(s)
          changed = true
        } else {
          next.push(c)
        }
      }
      for (const c of cur) if (!seen.has(c.id)) next.push(c)
      if (changed) {
        expensesRef.current = next
        setExpenses(next)
      }
    }
    window.addEventListener(FINANCE_SYNCED_EVENT, adopt)
    return () => window.removeEventListener(FINANCE_SYNCED_EVENT, adopt)
  }, [hydrated])

  useEffect(() => {
    if (!hydrated) return
    const flush = () => persist(tripsRef.current, expensesRef.current)
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush()
    }
    window.addEventListener("pagehide", flush)
    window.addEventListener("beforeunload", flush)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("pagehide", flush)
      window.removeEventListener("beforeunload", flush)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [hydrated, persist])

  function saveNewFromEntry(t: Trip) {
    const stamped = stampTrip(normalizeTripStatus(t))
    setTrips((prev) => [stamped, ...prev])
    setTab("REGISTER")
    queueDualSync(stamped)
    // Registro de millas IRS: recogida → dejada con su plataforma
    try {
      recordTrip(
        { pickup: stamped.pickup, dropoff: stamped.dropoff, platform: String(stamped.platform ?? ""), time: stamped.time },
        tripDateOf(stamped),
      )
    } catch {}
  }

  function saveEdit(t: Trip) {
    const stamped = stampTrip(normalizeTripStatus(t))
    setTrips((prev) => {
      const exists = prev.some((p) => p.id === stamped.id)
      return exists ? prev.map((p) => (p.id === stamped.id ? stamped : p)) : [stamped, ...prev]
    })
    setEditing(null)
    queueDualSync(stamped)
  }

  function applyReconciliation(t: Trip) {
    const fixed = normalizeTripStatus(applyDifferenceToTrip(t))
    if (fixed === t) return
    setTrips((prev) => prev.map((p) => (p.id === fixed.id ? stampTrip(fixed) : p)))
  }

  function applyBankMatches(matches: { tripId: string; amount: number }[]): number {
    const result = applyBankMatchesToTrips(tripsRef.current, matches)
    if (result.applied === 0) return 0
    tripsRef.current = result.trips
    setTrips(result.trips.map((t) => stampTrip(t)))
    return result.applied
  }

  function applyExpenseUpdates(
    updates: { expenseId: string; category?: string; classification?: "business" | "personal" }[],
  ): number {
    const knownIds = new Set(expensesRef.current.map((e) => e.id))
    const applied = new Set(updates.filter((u) => knownIds.has(u.expenseId)).map((u) => u.expenseId)).size
    if (applied === 0) return 0
    const result = applyExpenseUpdatesToExpenses(
      expensesRef.current,
      updates.map((u) => ({
        id: u.expenseId,
        ...(u.category !== undefined ? { category: u.category } : {}),
        ...(u.classification !== undefined ? { classification: u.classification } : {}),
      })),
    )
    expensesRef.current = result.expenses
    setExpenses(result.expenses.map((e) => stampExpense(e)))
    return applied
  }

  function applySchedules(entries: ScheduledEntry[]): number {
    const valid = entries
      .filter((entry) => entry && entry.description && Number(entry.amount) > 0)
      .map((entry) => ({ ...entry, id: crypto.randomUUID(), amount: Number(entry.amount), active: true }))
    if (valid.length === 0) return 0
    try {
      const current = JSON.parse(localStorage.getItem("claris_scheduled_entries") || "[]")
      localStorage.setItem(
        "claris_scheduled_entries",
        JSON.stringify([...valid, ...(Array.isArray(current) ? current : [])]),
      )
    } catch {
      return 0
    }
    setTab("FINANCE")
    return valid.length
  }

  /* §95: ejecutor de reservaciones del panel — la orden de Miguel en
   * el chat de Copiloto AI crea la reservación en el CRM en el mismo
   * turno: se resuelve contra las MISMAS llaves locales del CRM
   * (clientes y reservaciones), la tarifa acordada de la ficha manda
   * y el duplicado se bloquea con la regla del CRM. La pantalla del
   * CRM hidrata de esta llave al abrir y su sincronización la sube a
   * la nube, igual que una reservación creada en el formulario. */
  function applyPanelReservations(drafts: PanelReservationDraft[]): PanelReservationOutcome[] {
    let clients: PanelClientLike[] = []
    let reservations: Array<Record<string, unknown>> = []
    try {
      const c = JSON.parse(localStorage.getItem("claris_crm_clients_v1") || "[]")
      if (Array.isArray(c)) clients = c as PanelClientLike[]
      const r = JSON.parse(localStorage.getItem("claris_crm_reservations_v1") || "[]")
      if (Array.isArray(r)) reservations = r as Array<Record<string, unknown>>
    } catch {
      return drafts.map(() => ({ kind: "invalid", ref: "", label: "", reason: "The CRM data on this device could not be read — nothing was created." }) as PanelReservationOutcome)
    }
    const outcomes: PanelReservationOutcome[] = []
    const created: Array<Record<string, unknown>> = []
    for (const draft of drafts) {
      const outcome = resolvePanelReservation(clients, [...reservations, ...created], draft)
      outcomes.push(outcome)
      if (outcome.kind === "created") created.push(outcome.reservation)
    }
    if (created.length > 0) {
      try {
        localStorage.setItem("claris_crm_reservations_v1", JSON.stringify([...created, ...reservations]))
      } catch {
        return outcomes.map((o) =>
          o.kind === "created"
            ? ({ kind: "invalid", ref: "", label: "", reason: "The reservation could not be written on this device — nothing was created." } as PanelReservationOutcome)
            : o,
        )
      }
    }
    return outcomes
  }

  function deleteTrip(id: string) {
    const trip = tripsRef.current.find((t) => t.id === id)
    tombstonesRef.current = addTombstone(id)
    // §286: borrar es borrar — la migración nunca resucita el viaje.
    // La evidencia del escaneo queda en archivo interno marcado como
    // viaje borrado (recuperable, fuera de Earnings, sin contar dinero);
    // solo un re-escaneo intencional de Miguel lo vuelve a crear.
    try {
      const raw = (trip?.raw ?? {}) as Record<string, unknown>
      const draft = raw.platformIncome as PlatformIncomeDraft | undefined
      const entryIds = Array.isArray(raw.platformIncomeEntryIds)
        ? raw.platformIncomeEntryIds.filter((x): x is string => typeof x === "string" && Boolean(x))
        : typeof raw.platformIncomeId === "string" && raw.platformIncomeId
          ? [raw.platformIncomeId]
          : []
      if (trip && draft) {
        const archive = readPlatformIncomeRecords(PLATFORM_INCOME_ARCHIVE_KEY) ?? []
        const entryId = entryIds[0] ?? trip.id
        const record: PlatformIncomeRecord = {
          id: entryId,
          status: "archived",
          description: `${trip.platform} scanned income`,
          category: draft.incomeCategory || "Other Income",
          amount: draft.displayedTotal ?? draft.netAmount ?? draft.grossAmount ?? trip.earnings,
          date: tripDateOf(trip),
          notes: trip.notes,
          platformIncome: draft,
          capturedAt: trip.createdAt || new Date().toISOString(),
          archiveReason: "deleted_trip",
          archivedAt: new Date().toISOString(),
          deletedTripId: id,
        }
        const nextArchive = [record, ...archive.filter((item) => item.id !== entryId)]
        writePlatformIncomeRecords(PLATFORM_INCOME_ARCHIVE_KEY, nextArchive)
      }
      const legacy = readPlatformIncomeRecords(PLATFORM_INCOME_LEGACY_KEY)
      if (legacy?.length && entryIds.length) {
        writePlatformIncomeRecords(
          PLATFORM_INCOME_LEGACY_KEY,
          legacy.filter((item) => !entryIds.includes(item.id)),
        )
      }
    } catch {}
    tripsRef.current = tripsRef.current.filter((t) => t.id !== id)
    setTrips((prev) => prev.filter((p) => p.id !== id))
    setEditing(null)
  }

  function saveExpense(e: Expense) {
    const stamped = stampExpense(e)
    setExpenses((prev) => {
      const exists = prev.some((p) => p.id === stamped.id)
      return exists ? prev.map((p) => (p.id === stamped.id ? stamped : p)) : [stamped, ...prev]
    })
    guardarMovimiento(movimientoDeGasto(stamped))
  }

  function deleteExpense(id: string) {
    expenseTombstonesRef.current = addExpenseTombstone(id)
    setExpenses((prev) => prev.filter((p) => p.id !== id))
  }

  function saveScannedIncome(e: {
    description: string
    category: string
    amount: number
    date: string
    notes?: string
    platformIncome?: import("./platform-income").PlatformIncomeDraft
    id?: string
  }) {
    // §286 (Miguel, 2026-12-19): al guardar, el escaneo válido ES la
    // transacción de arriba en Earnings. No se crea Pending review ni
    // cuadro inferior. Documento de período o dato esencial ausente va
    // a archivo interno recuperable, fuera de Earnings, sin inventar
    // dinero. La evidencia temporal sigue su retención §262.
    void runIncomeEvidenceFlush().catch(() => {})
    const entryId = e.id || (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `income-${Date.now()}`)
    const amount = Number(e.amount) || 0
    const date = /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") ? e.date : e.platformIncome?.date || ""
    const record: PlatformIncomeRecord = {
      id: entryId,
      description: e.description || "Platform income",
      category: e.category || "Other Income",
      amount,
      date,
      notes: e.notes,
      platformIncome: e.platformIncome,
      capturedAt: new Date().toISOString(),
    }
    const archiveOnly = (reason: string, draft = e.platformIncome) => {
      const archive = readPlatformIncomeRecords(PLATFORM_INCOME_ARCHIVE_KEY)
      if (!archive) {
        return { ok: false, error: "The internal income archive on this phone is unreadable and was backed up. Nothing was changed — free some space and tap Save again; this scan stays on screen." }
      }
      const next = [
        { ...record, status: "archived", archiveReason: reason, archivedAt: new Date().toISOString(), platformIncome: draft },
        ...archive.filter((item) => {
          if (item.id === entryId) return false
          if (!draft || !item.platformIncome) return true
          if (draft.duplicateKey && item.platformIncome.duplicateKey === draft.duplicateKey) return false
          return !incomeDraftsSameTrip(item.platformIncome, draft)
        }),
      ]
      return writePlatformIncomeRecords(PLATFORM_INCOME_ARCHIVE_KEY, next)
        ? true
        : { ok: false, error: "Income evidence could not be saved on this device (storage full). Existing records were left unchanged. Keep this screen open and tap Save again — retrying does not duplicate the trip." }
    }

    try {
      // Primero se resuelve cualquier legacy pendiente: el escaneo nuevo
      // se compara contra viajes/archivo ya migrados, nunca duplica.
      migratePlatformIncomeLegacy()
      const draft = e.platformIncome

      if (!draft) {
        if (amount > 0 && date) {
          const existing = tripsRef.current.find((t) => t.id === `platform-income-${entryId}`)
          if (!existing) {
            const trip: Trip = {
              id: `platform-income-${entryId}`,
              platform: "Other",
              isVoucher: false,
              earnings: amount,
              extraCash: 0,
              tips: 0,
              toll: 0,
              platformFee: 0,
              pickup: "",
              dropoff: "",
              time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
              ref: e.description || "",
              notes: e.notes,
              status: "pending",
              createdAt: new Date().toISOString(),
              raw: {
                source: "platform-income-scan",
                platformIncomeId: entryId,
                platformIncomeEntryIds: [entryId],
                datetime: `${date}T${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })}`,
              },
            }
            const stamped = stampTrip(normalizeTripStatus(trip))
            tripsRef.current = [stamped, ...tripsRef.current]
            setTrips((prev) => (prev.some((t) => t.id === stamped.id) ? prev : [stamped, ...prev]))
            queueDualSync(stamped)
          }
          return true
        }
        return archiveOnly(!date ? "missing_date" : "missing_amount")
      }

      // Mismo viaje por otra foto (despacho/lista/detalle): se enriquece
      // el viaje existente y el ingreso se cuenta UNA vez (§131/§286).
      const existingTrip = findTripForPlatformIncome(tripsRef.current, entryId, draft)
      if (existingTrip) {
        const existingDraft = (existingTrip.raw as Record<string, unknown> | undefined)?.platformIncome as PlatformIncomeDraft | undefined
        const merged = existingDraft ? mergeIncomeDraftEnrichment(existingDraft, draft) : draft
        const mergedAmount = merged.displayedTotal ?? merged.netAmount ?? merged.grossAmount ?? amount
        replaceTripFromIncome(
          attachPlatformIncomeEvidence(existingTrip, entryId, merged, {
            updateMoneyAmount: mergedAmount > 0 ? mergedAmount : undefined,
          }),
        )
        removePlatformIncomeRecordEverywhere(entryId, merged)
        return true
      }

      // Archivo interno del mismo documento: si ahora sí es viaje con
      // fecha y monto, nace el viaje; si sigue siendo período, se
      // enriquece el archivo sin contar dinero dos veces.
      const archive = readPlatformIncomeRecords(PLATFORM_INCOME_ARCHIVE_KEY)
      if (!archive) {
        return { ok: false, error: "The internal income archive on this phone is unreadable and was backed up. Nothing was changed — free some space and tap Save again; this scan stays on screen." }
      }
      const archivedIndex = archive.findIndex(
        (item) =>
          item.id === entryId ||
          (draft.duplicateKey && item.platformIncome?.duplicateKey === draft.duplicateKey) ||
          (item.platformIncome && incomeDraftsSameTrip(item.platformIncome, draft)),
      )
      const archived = archivedIndex >= 0 ? archive[archivedIndex] : undefined
      const effectiveDraft = archived?.platformIncome
        ? mergeIncomeDraftEnrichment(archived.platformIncome, draft)
        : draft
      const effectiveAmount =
        amount > 0
          ? amount
          : effectiveDraft.displayedTotal ?? effectiveDraft.netAmount ?? effectiveDraft.grossAmount ?? Number(archived?.amount) ?? 0
      const effectiveDate = date || effectiveDraft.date || archived?.date || ""

      if (!isTripLikeIncomeDraft(effectiveDraft)) {
        return archiveOnly(
          effectiveDraft.documentType === "trip_list" ? "collapsed_group" : "period_document",
          effectiveDraft,
        )
      }
      if (!effectiveDate || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
        return archiveOnly("missing_date", effectiveDraft)
      }
      if (!(effectiveAmount > 0)) {
        return archiveOnly("missing_amount", effectiveDraft)
      }

      // §128: con viaje abierto en TODAY, el escaneo se funde en ese
      // mismo viaje; sin viaje abierto, nace arriba en Earnings ya.
      if (tab === "ENTRY" && entryOpenTripRef.current) {
        setIncomeFill({ entryId, amount: effectiveAmount, date: effectiveDate, draft: effectiveDraft, n: Date.now() })
        return true
      }
      createTripFromScannedIncome(entryId, effectiveAmount, effectiveDate, effectiveDraft)
      removePlatformIncomeRecordEverywhere(entryId, effectiveDraft)
      return true
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : ""
      return { ok: false, error: `Income could not be saved on this device${detail}. Existing records were left unchanged. Keep this screen open and tap Save again — retrying does not duplicate the trip.` }
    }
  }

  const escanerTotales = useMemo(() => {
    const mes = localDateKey(new Date()).slice(0, 7)
    const ingresos = trips
      .filter((t) => tripDateOf(t).slice(0, 7) === mes)
      .reduce((s, t) => s + netOf(t), 0)
    const gastos = expenses
      .filter((e) => String(e.date || "").slice(0, 7) === mes)
      .reduce((s, e) => s + (Number(e.amount) || 0), 0)
    let presupuesto = 0
    try {
      const guardado = Number(localStorage.getItem("claris_monthly_budget"))
      if (Number.isFinite(guardado) && guardado > 0) presupuesto = guardado
    } catch {}
    return {
      ingresos: Math.round(ingresos * 100) / 100,
      gastos: Math.round(gastos * 100) / 100,
      presupuesto,
    }
  }, [trips, expenses])

  const refreshInfo = useCallback(() => {
    storageInfo(tripsRef.current.length, expensesRef.current.length)
      .then(setInfo)
      .catch(() => {})
  }, [])

  const runSync = useCallback(
    // R12 (2026-11-15): includeFinance=false en la sincronización
    // AUTOMÁTICA (al cargar y al volver a primer plano). Las finanzas
    // viven en el teléfono (local-first, 2026-11-13): el sync automático
    // NO manda el DINERO local ni aplica el resultado localmente — el
    // servidor conserva su copia tal cual. Fusionar el blob entero por
    // "último que escribe gana" desde una copia vieja es lo que borró las
    // proyecciones el 2026-11-01 y el 2026-11-09. Solo el sync EXPLÍCITO
    // (botón Sync Now / conectar código) incluye finanzas. Los viajes y
    // los gastos sí siguen sincronizándose en ambas rutas.
    async (code: string, silent = false, includeFinance = true) => {
      if (syncInFlight.current) return
      syncInFlight.current = true
      setSyncing(true)
      if (!silent) setSyncMessage(null)
      const result = await syncWithCloud<Trip>(
        code,
        tripsRef.current,
        tombstonesRef.current,
        expensesRef.current,
        expenseTombstonesRef.current,
        // DINERO (libro, recurrentes, cuentas) en el mismo documento cifrado.
        includeFinance ? collectLocalFinance() : undefined,
      )
      if (result.ok && Array.isArray(result.trips)) {
        if (includeFinance) applyMergedFinance(result.finance)
        const fin = financeCounts(result.finance)
        const next = result.trips as Trip[]
        const nextExp = (result.expenses ?? []) as Expense[]
        tombstonesRef.current = (result.deleted as Tombstones) ?? {}
        saveTombstones(tombstonesRef.current)
        expenseTombstonesRef.current = (result.deletedExpenses as Tombstones) ?? {}
        saveExpenseTombstones(expenseTombstonesRef.current)
        tripsRef.current = next
        setTrips(next)
        expensesRef.current = nextExp
        setExpenses(nextExp)
        persist(next, nextExp)
        // §133: la sincronía acaba de reemplazar los viajes — si un
        // ítem del inbox quedó sin el suyo en el reemplazo, baja ahora.
        try { migratePlatformIncomeLegacy() } catch {}
        setSyncTone("ok")
        setSyncMessage(
          result.financeSkipped
            ? `Synced · ${next.length} trips and ${nextExp.length} expenses. MONEY was not uploaded: the document exceeds the server limit.`
            : includeFinance
              ? `Synced · ${next.length} trips, ${nextExp.length} expenses, ${fin.ledger} movements and ${fin.schedules} recurring`
              : `Synced · ${next.length} trips and ${nextExp.length} expenses.`,
        )
      } else if (result.reason === "not_configured") {
        setSyncTone("info")
        setSyncMessage(
          "The sync database still needs activating in Vercel (Storage → KV). Meanwhile you can use EXPORT/IMPORT JSON.",
        )
      } else {
        setSyncTone("error")
        setSyncMessage(`${txApp("Sync failed")}: ${txAppText(result.message)}`)
      }
      setSyncing(false)
      syncInFlight.current = false
      refreshInfo()
    },
    [persist, refreshInfo],
  )

  useEffect(() => {
    if (!hydrated || !syncCode || autoSynced.current) return
    autoSynced.current = true
    runSync(syncCode, true, false)
  }, [hydrated, syncCode, runSync])

  // Una pestaña instalada y el navegador pueden tener almacenes separados.
  // Al volver al primer plano se sincronizan solo viajes y gastos; las
  // finanzas NO se fusionan automáticamente (R12) — el sync explícito
  // (botón Sync Now / conectar código) es el único que las incluye.
  // El mutex evita dos pushes en paralelo que se pisen entre sí.
  useEffect(() => {
    if (!hydrated || !syncCode) return
    const reconcile = () => {
      if (document.visibilityState === "visible") runSync(syncCode, true, false)
    }
    window.addEventListener("focus", reconcile)
    document.addEventListener("visibilitychange", reconcile)
    return () => {
      window.removeEventListener("focus", reconcile)
      document.removeEventListener("visibilitychange", reconcile)
    }
  }, [hydrated, syncCode, runSync])

  // Sync AUTOMÁTICO entre teléfonos (2026-11-19): mismo ciclo que
  // runSync (baja → mezcla por ítem → sube) pero por /api/data/* con la
  // llave de publicación, sin código, e incluyendo DINERO siempre — la
  // mezcla de finanzas es por ítem con lápidas (mergeFinance), nunca el
  // documento entero. Totalmente silencioso: si no hay llave o el
  // servidor no está configurado, la app se comporta como hoy.
  const runDataSync = useCallback(
    async (key: string) => {
      if (dataSyncInFlight.current || syncInFlight.current) return
      dataSyncInFlight.current = true
      try {
        const result = await syncDataWithServer<Trip>(
          key,
          tripsRef.current,
          tombstonesRef.current,
          expensesRef.current,
          expenseTombstonesRef.current,
          collectLocalFinance(),
        )
        setDataSyncNote(
          dataSyncNoteText({ ok: result.ok, status: result.status, reason: result.reason, at: new Date().toISOString() }),
        )
        if (result.ok && Array.isArray(result.trips)) {
          applyMergedFinance(result.finance)
          const next = result.trips as Trip[]
          const nextExp = (result.expenses ?? []) as Expense[]
          tombstonesRef.current = (result.deleted as Tombstones) ?? {}
          saveTombstones(tombstonesRef.current)
          expenseTombstonesRef.current = (result.deletedExpenses as Tombstones) ?? {}
          saveExpenseTombstones(expenseTombstonesRef.current)
          tripsRef.current = next
          setTrips(next)
          expensesRef.current = nextExp
          setExpenses(nextExp)
          persist(next, nextExp)
          // §133: idem — tras el reemplazo de la sincronía, la bajada
          // del inbox vuelve a mirar si algún ítem quedó sin su viaje.
          try { migratePlatformIncomeLegacy() } catch {}
          lastDataSig.current = dataSigOf(next, nextExp)
          lastFinanceSig.current = financeRawSig()
        }
      } catch {}
      dataSyncInFlight.current = false
    },
    [persist],
  )

  // Al abrir la app: un ciclo completo (trae lo del otro teléfono y
  // publica lo de este, ya mezclado).
  useEffect(() => {
    if (!hydrated || !dataSyncKey || dataAutoSynced.current) return
    dataAutoSynced.current = true
    runDataSync(dataSyncKey)
  }, [hydrated, dataSyncKey, runDataSync])

  // Al volver a primer plano: otro ciclo, igual que el sync con código.
  useEffect(() => {
    if (!hydrated || !dataSyncKey) return
    const reconcile = () => {
      if (document.visibilityState === "visible") runDataSync(dataSyncKey)
    }
    window.addEventListener("focus", reconcile)
    document.addEventListener("visibilitychange", reconcile)
    return () => {
      window.removeEventListener("focus", reconcile)
      document.removeEventListener("visibilitychange", reconcile)
    }
  }, [hydrated, dataSyncKey, runDataSync])

  // Publicar al guardar: viajes y gastos viven en el estado de React —
  // cualquier guardado cambia su firma y dispara un ciclo con debounce.
  // Si la firma no cambió (el cambio vino del propio ciclo), no se hace
  // nada: nada de bucles.
  useEffect(() => {
    if (!hydrated || !dataSyncKey || !dataAutoSynced.current) return
    if (dataSigOf(trips, expenses) === lastDataSig.current) return
    if (dataDebounce.current) window.clearTimeout(dataDebounce.current)
    dataDebounce.current = window.setTimeout(() => {
      if (dataSigOf(tripsRef.current, expensesRef.current) !== lastDataSig.current) {
        runDataSync(dataSyncKey)
      }
    }, 2500)
    return () => {
      if (dataDebounce.current) window.clearTimeout(dataDebounce.current)
    }
  }, [trips, expenses, hydrated, dataSyncKey, runDataSync])

  // Las finanzas se escriben directo a localStorage (sin pasar por el
  // estado de React): un chequeo cada 30s con la app visible detecta el
  // cambio por la firma del contenido y dispara el ciclo.
  useEffect(() => {
    if (!hydrated || !dataSyncKey) return
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      if (financeRawSig() !== lastFinanceSig.current) runDataSync(dataSyncKey)
    }, 30000)
    return () => window.clearInterval(id)
  }, [hydrated, dataSyncKey, runDataSync])

  function exportJson() {
    persist(tripsRef.current, expensesRef.current)
    const json = buildExport(trips)
    const blob = new Blob([json], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    const stamp = localDateKey(new Date())
    a.href = url
    a.download = `islandcity-tip-tracker-${stamp}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function importJson(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      const result = importExport(String(reader.result))
      if (result) {
        const next = result.map((t) => (t.raw?.savedAt ? t : stampTrip(t)))
        tripsRef.current = next
        setTrips(next)
        const exp = loadExpenses() ?? []
        expensesRef.current = exp
        setExpenses(exp)
        setTab("REGISTER")
      } else {
        alert("Couldn't read the file. Make sure it's a valid export.")
      }
    }
    reader.readAsText(file)
  }

  function exportFullBackup() {
    persist(tripsRef.current, expensesRef.current)
    const input = {
      date: localDateKey(new Date()),
      trips: tripsRef.current.map((t) => ({
        date: tripDateOf(t),
        platform: t.platform,
        gross: grossOf(t),
        net: netOf(t),
      })),
      expenses: expensesRef.current.map((e) => ({
        date: e.date,
        vendor: e.vendor,
        category: e.category,
        amount: e.amount,
        classification: e.classification,
      })),
      keys: collectAppKeys(localStorage),
    }
    const html = buildBackupHtml(input, getAppLang())
    const blob = new Blob([html], { type: "text/html" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `claris-backup-${localDateKey(new Date())}.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  function loadDemo() {
    const demo = SEED_TRIPS.length ? SEED_TRIPS : []
    if (demo.length === 0) {
      alert("No demo data in this build.")
      return
    }
    const stamped = demo.map((t) => stampTrip(t))
    tripsRef.current = stamped
    setTrips(stamped)
    setTab("REGISTER")
  }

  async function resetAll() {
    // RESET TOTAL (orden de Miguel, 2026-12-08 00:15 EST): cero en la
    // NUBE y cero en el TELÉFONO, con UNA excepción — Mr. Shah
    // (ACT-0-100): su ficha, sus reservaciones y sus mensajes se
    // quedan. El orden importa (anti-resurrección):
    //  1. CRM: el plan se lee del teléfono ANTES del barrido y los
    //     borrados se ejecutan contra la nube por /api/crm/state
    //     (la vía §94, con confirmación por id). Lo que la nube no
    //     confirme queda como tombstone persistido: la fusión del
    //     pull lo excluye y el push lo reintenta — no resucita.
    const crmStorage = window.localStorage
    const crmPlan = planCrmReset(crmStorage)
    const crmRegistries = readCrmRegistries(crmStorage)
    const crmCloud = await executeCrmCloudReset(crmPlan, (url, init) => fetch(url, init))
    //  2. Se borra el documento CIFRADO de la nube (Supabase
    //     sync_docs) con el código de sync activo — así al probar la
    //     sync (y el feed de Plaid) todo arranca con datos frescos.
    const code = loadSyncCode()
    if (code) await deleteCloudDoc(code)
    //  3. Barrido total del teléfono (quita TODAS las claves
    //     claris_*, incluidas las del CRM).
    await clearAllData()
    //  4. El resto del CRM se escribe DESPUÉS del barrido: solo Shah
    //     + los tombstones del paso 1.
    writeCrmResetRemainder(crmStorage, crmPlan, crmCloud, crmRegistries.pending, crmRegistries.synced)
    //  5. Finanzas/Proyecciones: intento de cero en la nube del
    //     documento finance; si no responde (502 del proyecto viejo),
    //     queda la marca de purga y el cero se impone al primer
    //     contacto bueno (ver finance-cloud).
    const financeCloudZeroed = await purgeFinanceCloud()
    const crmPendingCount =
      crmCloud.unconfirmed.clients.length +
      crmCloud.unconfirmed.reservations.length +
      crmCloud.unconfirmed.messages.length +
      crmPlan.protectedMessageIds.length
    setSyncTone(crmPendingCount || !financeCloudZeroed ? "info" : "ok")
    setSyncMessage(
      `Reset done: cloud and phone at zero except Mr. Shah (ACT-0-100).` +
        (crmPendingCount
          ? ` ${crmPendingCount} CRM record(s) are still marked for cloud deletion and will finish on the next CRM sync — they will not come back on this phone.`
          : "") +
        (!financeCloudZeroed
          ? " The finance cloud did not respond; the purge is marked and zero will be imposed the moment it answers."
          : ""),
    )
    tripsRef.current = []
    expensesRef.current = []
    setTrips([])
    setExpenses([])
    tombstonesRef.current = {}
    expenseTombstonesRef.current = {}
    setSyncCode(null)
    saveSyncCode(null)
    // Sync automático: fuera la llave local, o al reabrir la app adoptaría
    // el documento de la nube y el reset no sería total.
    try {
      localStorage.removeItem(DATA_SYNC_KEY_STORAGE)
    } catch {}
    setDataSyncKey(null)
    setSaveState("idle")
    setSaveError(null)
    refreshInfo()
  }

  function resetCache() {
    try {
      if ("caches" in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)))
      }
    } catch {}
    window.location.reload()
  }

  function connectSync(code: string) {
    if (!isValidSyncCode(code)) {
      setSyncTone("error")
      setSyncMessage(`Invalid code (min. ${MIN_SYNC_CODE_LENGTH} characters).`)
      return
    }
    saveSyncCode(code)
    setSyncCode(code)
    runSync(code)
  }

  function disconnectSync() {
    saveSyncCode(null)
    setSyncCode(null)
    setSyncMessage(txApp("Sync disconnected"))
    setSyncTone("info")
  }

  if (!hydrated) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-[var(--bg-app)] text-[var(--ink)]/60">
        Loading…
      </div>
    )
  }

  // MARGEN SUPERIOR DE TODA LA APP — UN SOLO DUEÑO (Puntos 3+34 del
  // inventario, Miguel 2026-11-28 ~19:05 EST: "bájalo la página un poco
  // más… el banner de arriba, que no se meta debajo de la sombra"): esta
  // raíz es la ÚNICA que conoce el safe-area — env(safe-area-inset-top)
  // más 10px fijos de respiro para que ningún encabezado quede debajo
  // de la isla/notch. Ninguna pantalla suma su propio env() encima: el
  // header de TODAY bajó su pt fijo de compensación a relleno de diseño
  // (14px, igual que el header del CRM) y el CRM, que se monta DENTRO
  // de esta raíz, no declara inset propio. Total arriba en TODAY y en
  // el CRM: inset + 10 + 14.
  return (
    <div
      key={appLang}
      className="flex h-[100dvh] flex-col overflow-x-clip bg-[var(--bg-app)] text-white"
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 10px)" }}
    >
      {copiaVieja && !avisoCerrado && (
        <div className="flex items-center gap-2 border-b border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2 text-[11px] text-[var(--ink)]">
          <AlertTriangle className="size-3.5 shrink-0 text-[var(--yellow)]" />
          <span className="flex-1">
            {L("Update available", "Actualización disponible")} (prod {copiaVieja}).{" "}
            <button
              type="button"
              className="font-bold underline"
              onClick={() => {
                try { if (updateSha) sessionStorage.setItem("claris_app_reloaded_for_" + updateSha, "1") } catch {}
                const u = new URL(window.location.href)
                u.searchParams.set("v", (updateSha || copiaVieja || "").slice(0, 7))
                window.location.replace(u.toString())
              }}
            >
              {L("Tap to update", "Toca para actualizar")}
            </button>
          </span>
          <button type="button" onClick={() => setAvisoCerrado(true)} className="text-[var(--ink)]/60">
            ✕
          </button>
        </div>
      )}
      {versionPrueba && !avisoCerrado && (
        <div className="flex items-center gap-2 border-b border-[var(--n1-border)] bg-[var(--s1)] px-3 py-1.5 text-[11px] text-[var(--ink)]">
          <span className="flex-1">
            Test build {(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7)} · newer than
            production ({versionPrueba}).
          </span>
          <button type="button" onClick={() => setAvisoCerrado(true)} className="text-[var(--ink)]/60">
            ✕
          </button>
        </div>
      )}
      {saveState === "saved" && (
        <div className="flex items-center gap-1.5 border-b border-[var(--n1-border)] px-3 py-1 text-[10px] text-[var(--n1-pos)]">
          <Check className="size-3" /> {L("Saved", "Guardado")}
        </div>
      )}
      {saveState === "backup" && (
        <div className="border-b border-[var(--n1-border)] px-3 py-1 text-[10px] text-[var(--n1-pos)]">
          {L(
            "Saved on this phone (backup copy) — browser storage is full or blocked. Nothing was lost.",
            "Guardado en este teléfono (copia de respaldo) — el almacenamiento del navegador está lleno o bloqueado. No se perdió nada.",
          )}
        </div>
      )}
      {saveState === "error" && (
        <div className="border-b border-[var(--n1-border)] px-3 py-1 text-[10px] text-[var(--n1-neg)]">
          Error saving: {saveError} — {L("kept on screen, retrying automatically. Do not close yet.", "se mantiene en pantalla y se reintenta solo. No cierres todavía.")}
        </div>
      )}

      <main className="min-h-0 flex-1 overflow-hidden">
        <div className={tab === "AI" ? "h-full min-h-0 overflow-hidden overflow-x-clip" : "h-full overflow-y-auto overflow-x-clip"}>
          {tab === "ENTRY" && (
            <EntryScreen onSave={saveNewFromEntry} trips={trips} shift={shift} onScanIncome={() => {
              setScannerHint("")
              setScannerIncome(true)
              setScannerOpen(true)
            }} onGoMessages={() => { setCrmMessagesNonce((n) => n + 1); setTab("CRM") }} dispatchFill={dispatchFill} onDispatchConsumed={() => setDispatchFill(null)} incomeFill={incomeFill} onIncomeFillSettled={settleIncomeFill} onOpenTripChange={(open) => { entryOpenTripRef.current = open }} />
          )}
          {tab === "REGISTER" && (
            <RegisterScreen
              trips={trips}
              onEdit={setEditing}
              onAdd={() => setEditing(newTrip())}
              onCloseDay={() => setDayClosed(true)}
              dayClosed={dayClosed}
              onExport={exportJson}
              onImport={importJson}
              onResetStorage={resetAll}
              onApplyReconciliation={applyReconciliation}
              onIncomeMigration={migratePlatformIncomeLegacy}
            />
          )}
          {tab === "EXPENSES" && (
            <ExpensesScreen
              expenses={expenses}
              onSave={saveExpense}
              onDelete={deleteExpense}
              onScanReceipt={() => {
              setScannerHint("")
              setScannerIncome(false)
              setScannerOpen(true)
            }}
            />
          )}
          {tab === "FINANCE" && (
            <FinanceScreen
              trips={trips}
              expenses={expenses}
              onSave={saveExpense}
              onOpenScanner={(t) => {
                setScannerHint(((t === "factura" ? "factura" : t === "recibo" ? "recibo" : "") as ExpenseDocType | ""))
                setScannerIncome(false)
                setScannerOpen(true)
              }}
            />
          )}
          {tab === "AI" && (
            <AIScreen
              trips={trips}
              expenses={expenses}
              onApplyBankMatches={applyBankMatches}
              onApplyExpenseUpdates={applyExpenseUpdates}
              onApplySchedules={applySchedules}
              onApplyReservations={applyPanelReservations}
              onSaveExpense={saveExpense}
              onBack={() => setTab("ENTRY")}
            />
          )}
          {tab === "DATA" && (
            <DataScreen
              trips={trips}
              info={info}
              saveError={saveError}
              syncCode={syncCode}
              dataSyncNote={dataSyncNote}
              syncMessage={syncMessage}
              syncTone={syncTone}
              syncing={syncing}
              onRefreshInfo={refreshInfo}
              onExport={exportJson}
              onExportFull={exportFullBackup}
              onImport={importJson}
              onLoadDemo={loadDemo}
              onResetAll={resetAll}
              onResetCache={resetCache}
              onConnectSync={connectSync}
              onSyncNow={() => syncCode && runSync(syncCode)}
              onDisconnectSync={disconnectSync}
              onOpenAccountRegister={(id) => {
                requestOpenAccount(id)
                setTab("FINANCE")
              }}
            />
          )}
          {tab === "DASH" && <DashScreen trips={trips} expenses={expenses} />}
          {tab === "V1DASH" && (
            <V1DashScreen trips={trips} expenses={expenses} shift={shift} onGoData={() => setTab("DATA")} />
          )}
          {tab === "REPORTS" && <ReportsScreen trips={trips} expenses={expenses} />}
          {tab === "SOBRES" && <SobresScreen />}
          {tab === "TOLLAUDIT" && <TollAuditScreen trips={trips} />}
          {tab === "CREDIT" && <CreditScreen />}
          {tab === "CRM" && <CRMScreen openMessagesNonce={crmMessagesNonce} />}
          {tab === "TAX2026" && <Tax2026Screen trips={trips} expenses={expenses} onBack={() => setMas(true)} />}
          {tab === "LIBRO" && <LibroApp onExit={() => setTab("ENTRY")} />}
          {tab === "HELP" && <HowItWorksScreen />}
          {tab !== "ENTRY" &&
            tab !== "REGISTER" &&
            tab !== "EXPENSES" &&
            tab !== "FINANCE" &&
            tab !== "REPORTS" &&
            tab !== "AI" &&
            tab !== "DATA" &&
            tab !== "DASH" &&
            tab !== "V1DASH" &&
            tab !== "CREDIT" &&
            tab !== "CRM" &&
            tab !== "HELP" && <Placeholder label={tab} />}
        </div>
      </main>

      {editing && (
        <TripEditSheet trip={editing} onSave={saveEdit} onDelete={deleteTrip} onClose={() => setEditing(null)} />
      )}

      {scannerOpen && (
        <ReceiptScanner
          initialDocTipo={scannerHint}
          initialFile={inboxFile}
          initialDireccion={scannerIncome ? "ingreso" : undefined}
          onClose={() => {
            setScannerOpen(false)
            setScannerIncome(false)
            setInboxFile(null)
            refreshScanInbox()
          }}
          onSaveExpense={(e) => {
            saveExpense(e)
            // §223 C8: scanned receipt also lands PENDING in the Libro
            // Bandeja (approval there posts it; income scans stay on
            // the trip/day-close route — never double-counted).
            pushScannedExpenseToLibroInbox(e)
            // ¿Este recibo escaneado es pago de una factura abierta? Se ofrece
            // una sola vez; si Miguel acepta, el pago se amarra a la factura.
            if (e.docType === "recibo") {
              const hit = offerReceiptBillMatch(expensesRef.current, {
                vendor: e.vendor,
                amount: e.amount,
                date: e.date,
                accountId: e.accountId,
                id: e.id,
                invoiceRefs: e.invoiceRefs,
              })
              if (hit) {
                const withPay = addBillPayment(hit.bill, hit.payment)
                saveExpense(withPay)
                syncBillToProjections(withPay)
                learnConfirm(ruleKeyFor(e.vendor), hit.bill, e.accountId)
              }
            }
          }}
          onSaveIncome={saveScannedIncome}
          totales={escanerTotales}
        />
      )}

      {mas && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={() => setMas(false)}>
          <div
            className="flex max-h-full w-full flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[var(--s1)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Hoja More CENTRADA (Miguel, 2026-12-01 ~02:19 EST, en
                llamada, con foto): la hoja se veía PARA ABAJO — primero
                como bottom sheet (justify-end + max-h-[78vh]: banda
                muerta arriba y contenido cortado abajo) y en producción
                seguía baja. Orden de Miguel: CENTRALIZARLA. Ahora el
                overlay es flex centrado (items-center justify-center)
                con un margen parejo p-3 y la hoja ocupa como máximo
                ese marco (max-h-full, w-full, esquinas redondeadas):
                queda centrada verticalmente, sin hueco negro grande
                arriba ni banda negra abajo. La cabecera sigue FIJA
                fuera del scroll — la ✕ siempre visible — y solo se
                desplaza el contenido, que ya no se corta: el último
                ítem y el Close del final se alcanzan dentro de la hoja.
                Nada del contenido de More cambia: ni orden, ni textos,
                ni colores, ni el comportamiento de los ítems. */}
            <div className="flex-none pt-2">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-700" />
            {/* Cierre desde ARRIBA (Miguel, 2026-11-28 ~20:04 EST):
                para cerrar esta hoja había que bajar hasta el final;
                la ✕ queda junto al título y el botón Close de abajo
                se conserva. El contenido de More no cambia. */}
            <div className="flex items-start justify-between px-4 pb-1">
              <div>
                <p className="font-barlow-condensed text-[15px] font-extrabold text-white">{txApp("MORE") === "MORE" ? "More" : txApp("MORE")}</p>
                <p className="text-[11px] text-neutral-500">{L("Tools, data and system guide", "Herramientas, datos y guía del sistema")}</p>
              </div>
              <button
                type="button"
                onClick={() => setMas(false)}
                aria-label="Close More"
                title="Close"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900 text-sm font-bold text-neutral-300"
              >
                ✕
              </button>
            </div>
            </div>
            <div className="flex-1 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="mt-3 grid grid-cols-2 gap-2 px-4">
              <button
                type="button"
                onClick={() => {
                  setTab("REPORTS")
                  setMas(false)
                }}
                className="flex flex-col items-start gap-1 rounded-2xl border border-[var(--n1-border)] bg-white/5 px-3 py-3 text-left"
              >
                <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/60">PDF</span>
                <span className="font-barlow-condensed text-[13px] font-extrabold text-white">Statement</span>
                <span className="text-[10px] leading-snug text-neutral-400">{L("Financial report · Print / Save PDF", "Reporte financiero · Imprimir / Guardar PDF")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("HELP")
                  setMas(false)
                }}
                className="flex flex-col items-start gap-1 rounded-2xl border border-[var(--n1-border)] bg-white/5 px-3 py-3 text-left"
              >
                <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/60">Guide</span>
                <span className="text-[13px] font-extrabold text-white">{L("How it works", "Cómo funciona")}</span>
                <span className="text-[10px] leading-snug text-neutral-400">Dual register · Reconcile · Bill/Receipt</span>
              </button>
            </div>
            {/* Interruptor del botón flotante de cámara (foto → TODAY):
                encendido manual de Miguel; el botón se cierra también
                desde su propia ✕ y el estado se recuerda. */}
            <div className="mt-2 px-4">
              <button
                type="button"
                onClick={() => setFabOn((v) => !v)}
                aria-pressed={fabOn}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--n1-border)] bg-neutral-900/60 px-3 py-3 text-left"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-[var(--yellow)]">
                  <Camera className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-white">{txApp("Photo button")}</span>
                  <span className="block text-[11px] leading-snug text-neutral-500">{txApp("Floating camera that fills TODAY from a dispatch photo. Drag it to any corner; close it from its ✕.")}</span>
                </span>
                <span
                  className={
                    "shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold " +
                    (fabOn ? "bg-[var(--ink)] text-black" : "bg-neutral-800 text-neutral-400")
                  }
                >
                  {txApp(fabOn ? "ON" : "OFF")}
                </span>
              </button>
            </div>
            {/* Cámara de grabación (Miguel, 2026-12-14): fuera de
                arriba a la derecha; vive aquí en MORE, junto al otro
                switch de cámara (Photo button). */}
            <CameraRecordingSwitch />
            {/* SWITCH ÚNICO DE IDIOMA (Miguel, 2026-12-01): un solo
                interruptor gobierna TODA la aplicación — English o
                Spanish, sin excepciones. Vive aquí, en la hoja MORE
                (el Settings de esta app, donde ya vive el interruptor
                del botón de foto), y es el mismo que el selector de
                Ajustes del CRM: ambos escriben la misma llave. */}
            <div className="mt-2 px-4">
              <div className="flex w-full items-center gap-3 rounded-2xl border border-[var(--n1-border)] bg-neutral-900/60 px-3 py-3 text-left">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-[var(--yellow)]">
                  <Languages className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-white">{txApp("Language")}</span>
                  <span className="block text-[11px] leading-snug text-neutral-500">{txApp("The whole app changes at once: every screen, button and report.")}</span>
                </span>
                <span className="flex shrink-0 overflow-hidden rounded-full border border-neutral-700">
                  <button
                    type="button"
                    aria-pressed={appLang === "en"}
                    onClick={() => setAppLang("en")}
                    className={"px-2.5 py-1 text-[10px] font-extrabold " + (appLang === "en" ? "bg-[var(--ink)] text-black" : "bg-neutral-800 text-neutral-400")}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    aria-pressed={appLang === "es"}
                    onClick={() => setAppLang("es")}
                    className={"px-2.5 py-1 text-[10px] font-extrabold " + (appLang === "es" ? "bg-[var(--ink)] text-black" : "bg-neutral-800 text-neutral-400")}
                  >
                    ES
                  </button>
                </span>
              </div>
            </div>
            <div className="mt-4 space-y-4 px-4">
              {(
                [
                  { title: txApp("Operations"), keys: ["EXPENSES", "CREDIT", "V1DASH", "TOLLAUDIT", "TAX2026", "LIBRO"] as const },
                  { title: txApp("Intelligence & data"), keys: ["AI", "DATA"] as const },
                  { title: txApp("Help"), keys: ["HELP"] as const },
                ] as const
              ).map((group) => {
                const items = TABS_EN_MAS.filter((t) => (group.keys as readonly string[]).includes(t.key))
                if (items.length === 0) return null
                return (
                  <div key={group.title}>
                    <p className="mb-1.5 px-0.5 font-barlow-condensed text-[10px] font-bold uppercase tracking-wider text-[var(--ink)]">{group.title}</p>
                    <div className="flex flex-col gap-1.5">
                      {items.map(({ key, label, hint, icon: Icon }) => {
                        const isActive = tab === key
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              setTab(key)
                              setMas(false)
                            }}
                            className={
                              "flex items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors " +
                              (isActive ? "border-[var(--ink)]/40 bg-white/5" : "border-[var(--n1-border)] bg-neutral-900/60")
                            }
                          >
                            <span
                              className={
                                "flex size-10 shrink-0 items-center justify-center rounded-xl " +
                                (isActive ? "bg-white/10 text-[var(--ink)]" : "bg-neutral-800 text-neutral-300")
                              }
                            >
                              <Icon className="size-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-bold text-white">{txApp(label)}</span>
                              <span className="block text-[11px] leading-snug text-neutral-500">{txApp(hint)}</span>
                            </span>
                            {isActive && (
                              <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[var(--ink)]">{txApp("HERE")}</span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
            {/* El Cajón (Miguel, Lista Única A2 + precisión de Grok,
                2026-11-29): sección colapsable AL FINAL de la hoja
                More — no es página nueva ni nivel extra de
                navegación. SUMMARY y ENVELOPES quedan guardadas en
                espera y se abren con un toque; nada se borra aquí.
                Quemarlas es paso posterior y depende de las
                decisiones D-4/D-5 de Miguel, aún no tomadas.
                TAX 2026 NO está aquí: volvió a More activo por
                decisión final de Miguel (2026-11-29 20:52 EST,
                tras el veredicto de diseño de Claude). */}
            <div className="mt-4 px-4">
              <button
                type="button"
                onClick={() => setCajonOpen((v) => !v)}
                aria-expanded={cajonOpen}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--n1-border)] bg-neutral-900/60 px-3 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-barlow-condensed text-[13px] font-extrabold uppercase tracking-wider text-white">{txApp("On Hold · Drawer")}</span>
                  <span className="block text-[11px] leading-snug text-neutral-500">{txApp("Saved pages — open one when you need it")}</span>
                </span>
                <ChevronDown className={"size-5 shrink-0 text-neutral-400 transition-transform " + (cajonOpen ? "rotate-180" : "")} />
              </button>
              {cajonOpen && (
                <div className="mt-1.5 flex flex-col gap-1.5">
                  {TABS_EN_CAJON.map(({ key, label, hint, icon: Icon }) => {
                    const isActive = tab === key
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setTab(key)
                          setMas(false)
                        }}
                        className={
                          "flex items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors " +
                          (isActive ? "border-[var(--ink)]/40 bg-white/5" : "border-[var(--n1-border)] bg-neutral-900/60")
                        }
                      >
                        <span
                          className={
                            "flex size-10 shrink-0 items-center justify-center rounded-xl " +
                            (isActive ? "bg-white/10 text-[var(--ink)]" : "bg-neutral-800 text-neutral-300")
                          }
                        >
                          <Icon className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-white">{txApp(label)}</span>
                          <span className="block text-[11px] leading-snug text-neutral-500">{txApp(hint)}</span>
                        </span>
                        {isActive && (
                          <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[var(--ink)]">{txApp("HERE")}</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="mt-4 px-4">
              <button type="button" onClick={() => setMas(false)} className="w-full rounded-2xl border border-[var(--n1-border)] py-3 text-xs font-bold text-[var(--ink)]">
                Close
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {scanInboxError && !scannerOpen && (
        <div role="status" className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 rounded-xl border border-red-400/40 bg-[var(--s1)] px-4 py-3 text-xs text-[var(--ink)] shadow-lg">
          Screenshot inbox unavailable: {scanInboxError}. Sign in to the CRM owner account and check the inbox configuration.
        </div>
      )}

      {inboxIds.length > 0 && !scannerOpen && !inboxDismissed && (
        <div className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                // §298c (Miguel re-probó 2026-12-25 22:44: «esto no
                // funciona… parece un parche»): una copia vieja de la
                // app recogía la foto con código viejo (el escáner en
                // gasto de antes de §298b) porque la recarga de
                // actualización espera a que Miguel no esté tocando.
                // Antes de recoger, si esta copia es más vieja que
                // producción, se recarga SIN recoger: la foto sigue
                // en el buzón y el botón reaparece ya actualizado.
                // Nunca se procesa una foto recibida con código viejo.
                const propio = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA
                if (!propio) throw new Error("This app build has no verifiable commit SHA.")
                const vr = await fetch(`${PRODUCCION_URL}/api/version`, { cache: "no-store" })
                if (!vr.ok) throw new Error(`Production version check failed (HTTP ${vr.status}).`)
                const vd = (await vr.json()) as { sha?: string; builtAt?: string | null; env?: string }
                if (!vd.sha || vd.env !== "production") throw new Error("Production did not return a verifiable production build.")
                const estado = compareVersion(
                  { sha: propio, builtAt: process.env.NEXT_PUBLIC_BUILD_TIME },
                  { sha: vd.sha, builtAt: vd.builtAt },
                )
                // Exact build match only. Unknown, older, or preview-newer
                // builds must not consume the one-time inbox item.
                if (estado !== "same") {
                  const target = new URL(PRODUCCION_URL)
                  target.searchParams.set("v", vd.sha.slice(0, 7))
                  window.location.replace(target.toString())
                  return
                }
                const file = await pickupScanInboxFile(inboxIds[0])
                setInboxFile(file)
                // §298b (Miguel probó 2026-12-25 22:33: «no distingue
                // la fecha ni nada»): la foto del buzón es un screenshot
                // de TRABAJO (reserva/plataforma) y abre en INGRESO.
                // Abría en gasto: el lector de recibos no conoce fecha
                // relativa ni recogida y nunca producía la reservación.
                setScannerIncome(true)
                setScannerOpen(true)
              } catch (error) {
                const reason = error instanceof Error ? error.message : "Unknown error"
                window.alert(`Screenshot was NOT picked up. ${reason} The photo remains in the inbox; verify the production app and try again.`)
                refreshScanInbox()
              }
            }}
            className="flex-1 rounded-2xl bg-yellow-400 px-4 py-3 text-left text-[14px] font-extrabold text-black shadow-lg active:scale-[0.98]"
          >
            {L("📥 Photo received — Scan", "📥 Foto recibida — Escanear")}{inboxIds.length > 1 ? ` (${inboxIds.length})` : ""}{(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "") ? ` · build ${(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7)}` : ""}
          </button>
          <button
            type="button"
            aria-label={txApp("Dismiss received-photo notice")}
            onClick={() => setInboxDismissed(true)}
            className="rounded-2xl bg-neutral-800 px-3 py-3 text-[14px] font-bold text-neutral-300 shadow-lg active:scale-[0.98]"
          >
            ✕
          </button>
        </div>
      )}

      {fabOn && tab !== "CRM" && tab !== "LIBRO" && <DispatchFab onDispatch={handleDispatchFill} onClose={() => setFabOn(false)} />}

      {/* P3-01 (lote CRM 2026-11-28): con el CRM abierto se oculta la
          barra inferior del shell — la del CRM es fixed y se montaba
          ENCIMA de esta, cortándola a la mitad. */}
      {tab !== "CRM" && tab !== "LIBRO" && <BottomNav active={tab} onChange={setTab} onOpenMore={() => setMas(true)} />}
    </div>
  )
}
