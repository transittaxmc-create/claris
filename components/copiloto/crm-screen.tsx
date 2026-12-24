"use client"

/**
 * CRM — pantalla raíz del diseño nuevo (prototipo de Claude) dentro
 * de Claris producción, sobre el MISMO servidor y los MISMOS datos.
 *
 * Esta raíz es la ÚNICA dueña de los datos: sesión, pull/push a
 * /api/crm/state, GPS y detección de peajes. Las pestañas
 * (components/copiloto/crm/*) son vistas puras que reciben el
 * contexto (ctx.ts). Se reutilizan sin tocar: lib/crm/crm-cloud.ts
 * (mapeos), supabase-browser, parse-message.ts, crm-photos.ts,
 * geo.ts, toll-detect.ts / toll-plazas-2026.ts y el componente de
 * notificaciones de producción (vive en Settings, junto a la nube).
 *
 * ═══ FUSIÓN NUBE↔DISPOSITIVO — LA REGLA QUE NO SE ROMPE ═══
 * El 2026-11-28 Miguel vio sus 12 mensajes, cerró la app, la reabrió
 * y la bandeja estaba vacía: el mecanismo anterior (deletedHere)
 * clasificaba la semilla de la nube como "borrada aquí" cuando la
 * lista local corría vacía en el remonte y EMPUJABA el borrado a la
 * nube. La fusión nueva (lib/crm/merge.ts) hace eso imposible:
 *  (a) un registro de la nube NUNCA desaparece por un remonte con la
 *      lista local vacía o a medio hidratar — sin hidratación o sin
 *      lectura íntegra, la fusión no se aplica y lo local queda
 *      intacto; una nube vacía se trata como sospechosa hasta que
 *      una segunda lectura seguida la confirma;
 *  (b) NINGÚN borrado se empuja a la nube por inferencia de la
 *      fusión — el resultado de mergeCloudList ni siquiera tiene un
 *      campo donde un borrado pudiera viajar. Borrar en la nube
 *      ocurre SOLO desde los botones Delete explícitos (que llenan
 *      pendingDeletes), la vía que Miguel ya confirmó en su teléfono;
 *  (c) la prueba nombrada del ciclo vive en
 *      scripts/_test-crm-merge.mjs:
 *      "remount-with-empty-local-keeps-cloud-messages-and-emits-no-delete".
 *
 * Los campos EXTRA del prototipo (carriles, tarifa, cobro…) viven en
 * los objetos locales y preserveExtras los re-engancha tras cada
 * pull; la migración que les da casa en la nube es aditiva y la pega
 * Miguel (supabase/migrations/20261128143000_crm_lanes_and_payments.sql)
 * — la app funciona sin ella.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { L as appL } from "@/lib/app-lang"
import type { Session } from "@supabase/supabase-js"
import { isConversationMsg } from "@/lib/crm/classify-inbound"
import { mergeCloudList, nextSyncedIds, preserveExtras } from "@/lib/crm/merge"
import { cloudPullErrorText, crmSyncBanner } from "@/lib/crm/sync-state"
import { clientByExactName, clientForMessage, namesClearlyDifferent } from "@/lib/crm/message-info"
import { messageToRow } from "@/lib/crm/crm-cloud"
import { queueApproval } from "@/lib/crm/outbox"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { canEditOrDeleteReservation, isPostedReservation } from "@/lib/crm/stage"
import { dueTripReminders, reminderTitle } from "@/lib/crm/trip-reminders"
import { planHistoryMerge } from "@/lib/crm/account-merge"
import { appendStageProofs, patchReopensTrip, proofStagesForPatch, removeStageProof } from "@/lib/crm/stage-proof"
import { crmCloudConfigured, crmSupabaseBrowser } from "@/lib/crm/supabase-browser"
import { loadHeaderPlace, refreshHeaderPlace, type HeaderPlace } from "@/components/copiloto/geo"
import { appendNote, detectCrossedTollsDetailed, formatTollNote, tollHitEntry, tollHitNamesRecent } from "@/components/copiloto/toll-detect"
import { AgendaTab, BlockFormSheet } from "./crm/agenda"
import { SettingsSheet } from "./crm/ajustes"
import { AmaniFloat } from "./crm/amani"
import { ClientDetail, ClientFormSheet, ClientesTab } from "./crm/clientes"
import { CobrosTab } from "./crm/cobros"
import type { CrmCtx, CrmTab, GpsState, UiState } from "./crm/ctx"
import { initialUi } from "./crm/ctx"
import { CRM_CSS } from "./crm/crm-styles"
import { commitActFloor, digitsOf, nextActNumber, normalizeAccount, parseTimeParts, phoneKey, sanitizeVehiclePayments, todayKey } from "./crm/helpers"
import { HoyTab, CarView, locLineText } from "./crm/hoy"
import { getLang, setLang as setLangStore, tx, type CrmLang } from "./crm/i18n"
import { BroadcastSheet, IntakeSheet, LaneSheet, MessageDetailSheet, MensajesTab, PickupPop, totalPending } from "./crm/mensajes"
import { ReservationDetail, ReservationFormSheet, ReservasTab } from "./crm/reservas"
import { TripReceiptScreen } from "./crm/trip-receipt"
import { PaySheet } from "./crm/sheets"
import {
  CLIENT_EXTRA_FIELDS,
  MESSAGE_EXTRA_FIELDS,
  RESERVATION_EXTRA_FIELDS,
  VEHICLE_DEFAULTS,
  vehicleWithDefaults,
  emptyClient,
  emptyMessage,
  normalizeClient,
  normalizeMessage,
  normalizeReservation,
  type CRMMessage,
  type CRMReservation,
  type Client,
  type CrmBlock,
  type CrmGroup,
  type Vehicle,
} from "./crm/types"

const CLIENTS_KEY = "claris_crm_clients_v1"
const RESERVATIONS_KEY = "claris_crm_reservations_v1"
const MESSAGES_KEY = "claris_crm_messages_v1"
const SYNCED_CLIENTS_KEY = "claris_crm_synced_clients_v1"
const SYNCED_RESERVATIONS_KEY = "claris_crm_synced_reservations_v1"
const SYNCED_MESSAGES_KEY = "claris_crm_synced_messages_v1"
const PENDING_DELETES_CLIENTS_KEY = "claris_crm_pending_deletes_clients_v1"
const PENDING_DELETES_RESERVATIONS_KEY = "claris_crm_pending_deletes_reservations_v1"
const PENDING_DELETES_MESSAGES_KEY = "claris_crm_pending_deletes_messages_v1"
const DIRTY_CLIENTS_KEY = "claris_crm_dirty_clients_v1"
const DIRTY_RESERVATIONS_KEY = "claris_crm_dirty_reservations_v1"
const DIRTY_MESSAGES_KEY = "claris_crm_dirty_messages_v1"
const GROUPS_KEY = "claris_crm_groups_v1"
const BLOCKS_KEY = "claris_crm_blocks_v1"
const VEHICLE_KEY = "claris_crm_vehicle_v1"
const MSGLIGHT_KEY = "claris_crm_msglight_v1"

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T
  } catch {}
  return fallback
}
function writeJSON(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}
function readSynced(key: string): Set<string> {
  const arr = readJSON<unknown>(key, [])
  return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [])
}
const genRef = (): string =>
  "Ref-" + Array.from({ length: 4 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("")

type CloudStateResponse = {
  ok?: boolean
  clients?: Client[]
  reservations?: CRMReservation[]
  messages?: CRMMessage[]
  messagesPending?: boolean
  messageTombstones?: { id: string; extId: string; at: string }[]
  error?: string
}

export function CRMScreen({ openMessagesNonce = 0 }: { openMessagesNonce?: number }) {
  const [tab, setTab] = useState<CrmTab>("today")
  const [ui, setUi] = useState<UiState>(() => ({ ...initialUi(), calSel: todayKey() }))
  const [clients, setClients] = useState<Client[]>([])
  const [reservations, setReservations] = useState<CRMReservation[]>([])
  const [messages, setMessages] = useState<CRMMessage[]>([])
  const [groups, setGroups] = useState<CrmGroup[]>([])
  const [blocks, setBlocks] = useState<CrmBlock[]>([])
  const [vehicle, setVehicle] = useState<Vehicle>(VEHICLE_DEFAULTS)
  const [ignoredMsgIds, setIgnoredMsgIds] = useState<Set<string>>(new Set())
  const [lang, setLangState] = useState<CrmLang>(() => getLang())
  const [session, setSession] = useState<Session | null>(null)
  // §157: hasta que getSession responde no se sabe si este teléfono
  // tiene sesión; el aviso de "no actualiza" espera a saberlo.
  const [sessionResolved, setSessionResolved] = useState(false)
  const [cloudBusy, setCloudBusy] = useState(false)
  const [cloudError, setCloudError] = useState("")
  // §279: código exacto del último fallo (unauthorized/timeout/…)
  const [cloudErrorKind, setCloudErrorKind] = useState("")
  const [messagesPendingFlag, setMessagesPendingFlag] = useState(false)
  const [gps, setGps] = useState<GpsState>({ status: "searching", lat: null, lng: null, heading: null, accuracy: null })
  const [place, setPlace] = useState<HeaderPlace | null>(() => loadHeaderPlace())
  /* Espejos en ref para las mutaciones con deps []: la estampa GPS
     de etapa (updateReservation) lee la posición vigente sin
     re-crear el callback en cada fix del GPS. */
  const gpsRef = useRef(gps)
  gpsRef.current = gps
  const placeRef = useRef(place)
  placeRef.current = place
  const [toastState, setToastState] = useState<{ id: number; msg: string } | null>(null)
  const [recHideFor, setRecHideFor] = useState("")
  const [headerLogo] = useState<"gold" | "blue">(() => {
    // Decisión final de Miguel (2026-11-28 ~18:13): el logo del
    // encabezado es el AZUL (ya hay mucho amarillo en la app). El
    // dorado queda guardado como alternativa: solo se usa si la
    // clave local dice explícitamente "gold".
    try { return localStorage.getItem("claris_crm_header_logo_v1") === "gold" ? "gold" : "blue" } catch { return "blue" }
  })

  const hydrated = useRef({ clients: false, reservations: false, messages: false })
  const synced = useRef({ clients: new Set<string>(), reservations: new Set<string>(), messages: new Set<string>() })
  const pendingDeletes = useRef({ clients: new Set<string>(), reservations: new Set<string>(), messages: new Set<string>() })
  const persistPendingDeletes = useCallback((kind: "clients" | "reservations" | "messages") => {
    writeJSON(
      kind === "clients" ? PENDING_DELETES_CLIENTS_KEY : kind === "reservations" ? PENDING_DELETES_RESERVATIONS_KEY : PENDING_DELETES_MESSAGES_KEY,
      [...pendingDeletes.current[kind]],
    )
  }, [])
  const pulledOk = useRef({ clients: false, reservations: false, messages: false })
  const emptyStreak = useRef({ clients: 0, reservations: 0, messages: 0 })
  // P0-04: ids con edición local aún no confirmada por la nube.
  // §168: persistidos (cerrar la app no pierde la edición pendiente)
  // y el push sube SOLO esos ids + los nunca sincronizados. Antes
  // subía la colección COMPLETA tras cada pull: la copia local de
  // Shah (stage=arrived) re-subió encima del reset de la nube
  // (stage=null) porque preserveExtras la había rellenado y el
  // updatedAt fusionado igualaba al de la nube — el reset resucitó
  // como arrived dos veces el 2026-12-11.
  const dirty = useRef({ clients: new Set<string>(), reservations: new Set<string>(), messages: new Set<string>() })
  const persistDirty = useCallback((kind: "clients" | "reservations" | "messages") => {
    writeJSON(kind === "clients" ? DIRTY_CLIENTS_KEY : kind === "reservations" ? DIRTY_RESERVATIONS_KEY : DIRTY_MESSAGES_KEY, [...dirty.current[kind]])
  }, [])
  const markDirty = useCallback((kind: "clients" | "reservations" | "messages", id: string) => {
    dirty.current[kind].add(id)
    persistDirty(kind)
  }, [persistDirty])
  // P1-04: claves de grupos/bloques tal como la nube los conoce.
  const cloudGroupKeys = useRef<Set<string> | null>(null)
  // §191: tumbas de la nube (mensajes borrados por Miguel en
  // cualquier teléfono): esta copia local jamás los resucita.
  const cloudTombstones = useRef<{ ids: Set<string>; extIds: Set<string> }>({ ids: new Set(), extIds: new Set() })
  const cloudBlockKeys = useRef<Set<string> | null>(null)
  const extrasHydrated = useRef(false)
  const pullInFlight = useRef(false)
  const lastPullAt = useRef(0)
  const ownerId = session?.user?.id || ""

  const patchUi = useCallback((p: Partial<UiState>) => setUi((u) => ({ ...u, ...p })), [])
  /* §288B: BACK/RETRY de la pantalla de error vuelven con
     /?trip=<id> — ese viaje se reabre aquí, nunca TODAY pelado. */
  useEffect(() => {
    try {
      const messageId = new URLSearchParams(window.location.search).get("message")
      if (messageId) {
        /* §290: tocar el push abre ESE mensaje para responder. */
        patchUi({ msgSel: messageId })
        const u = new URL(window.location.href)
        u.searchParams.delete("message")
        window.history.replaceState(null, "", u.toString())
      }
      const tripId = new URLSearchParams(window.location.search).get("trip")
      if (tripId) {
        patchUi({ resSel: tripId })
        const u = new URL(window.location.href)
        u.searchParams.delete("trip")
        window.history.replaceState(null, "", u.toString())
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // §102 (2026-12-05): exclusión mutua de capas con el panel de Amani
  // (amani.tsx) — si el panel se abre, se cierra cualquier hoja; si una
  // hoja se abre, se le avisa al panel que se cierre. Una sola capa a
  // la vez: nada se pinta encima de otra cosa en la misma pantalla.
  useEffect(() => {
    const onPanelOpen = () =>
      patchUi({ settings: false, clientSel: null, clientForm: null, resSel: null, receiptSel: null, resForm: null, msgSel: null, laneSheet: false, intake: false, broadcast: false, blockForm: false, paySel: null })
    window.addEventListener("copiloto:amani-panel-open", onPanelOpen)
    return () => window.removeEventListener("copiloto:amani-panel-open", onPanelOpen)
  }, [patchUi])
  useEffect(() => {
    if (ui.settings || ui.clientSel || ui.clientForm || ui.resSel || ui.receiptSel || ui.resForm || ui.msgSel || ui.laneSheet || ui.intake || ui.broadcast || ui.blockForm || ui.paySel) {
      try { window.dispatchEvent(new CustomEvent("copiloto:close-amani-panel")) } catch {}
    }
  }, [ui])
  const toast = useCallback((msg: string) => setToastState({ id: Date.now(), msg }), [])
  useEffect(() => {
    if (!toastState) return
    const t = setTimeout(() => setToastState((s) => (s?.id === toastState.id ? null : s)), 2600)
    return () => clearTimeout(t)
  }, [toastState])

  /* ── Carga local (una vez) ───────────────────────────────────── */
  useEffect(() => {
    const rawClients = readJSON<unknown[]>(CLIENTS_KEY, [])
    if (Array.isArray(rawClients)) setClients(rawClients.map((c) => normalizeClient(c as Client)))
    hydrated.current.clients = true
    const rawRes = readJSON<unknown[]>(RESERVATIONS_KEY, [])
    if (Array.isArray(rawRes)) setReservations(rawRes.map((r) => normalizeReservation(r as CRMReservation)))
    hydrated.current.reservations = true
    const rawMsg = readJSON<unknown[]>(MESSAGES_KEY, [])
    if (Array.isArray(rawMsg)) setMessages(rawMsg.map((m) => normalizeMessage(m as CRMMessage)))
    hydrated.current.messages = true
    synced.current.clients = readSynced(SYNCED_CLIENTS_KEY)
    synced.current.reservations = readSynced(SYNCED_RESERVATIONS_KEY)
    synced.current.messages = readSynced(SYNCED_MESSAGES_KEY)
    // Borrados pendientes PERSISTIDOS (2026-12-05): antes vivían solo en
    // memoria — si la app se cerraba antes de que la nube confirmara un
    // borrado, el pendiente se perdía y el pull resucitaba el récord
    // como si nunca se hubiera ordenado borrarlo.
    pendingDeletes.current.clients = readSynced(PENDING_DELETES_CLIENTS_KEY)
    pendingDeletes.current.reservations = readSynced(PENDING_DELETES_RESERVATIONS_KEY)
    pendingDeletes.current.messages = readSynced(PENDING_DELETES_MESSAGES_KEY)
    dirty.current.clients = readSynced(DIRTY_CLIENTS_KEY)
    dirty.current.reservations = readSynced(DIRTY_RESERVATIONS_KEY)
    dirty.current.messages = readSynced(DIRTY_MESSAGES_KEY)
    setGroups(readJSON<CrmGroup[]>(GROUPS_KEY, []))
    setBlocks(readJSON<CrmBlock[]>(BLOCKS_KEY, []))
    setVehicle(sanitizeVehiclePayments(vehicleWithDefaults(readJSON<Partial<Vehicle>>(VEHICLE_KEY, {}))))
    setIgnoredMsgIds(new Set(readJSON<string[]>(MSGLIGHT_KEY, [])))
  }, [])


  /* ── Escritura local (solo tras hidratar) ────────────────────── */
  useEffect(() => { if (hydrated.current.clients) writeJSON(CLIENTS_KEY, clients) }, [clients])
  useEffect(() => { if (hydrated.current.reservations) writeJSON(RESERVATIONS_KEY, reservations) }, [reservations])
  useEffect(() => { if (hydrated.current.messages) writeJSON(MESSAGES_KEY, messages) }, [messages])
  useEffect(() => { writeJSON(GROUPS_KEY, groups) }, [groups])
  useEffect(() => { writeJSON(BLOCKS_KEY, blocks) }, [blocks])
  useEffect(() => { writeJSON(VEHICLE_KEY, vehicle) }, [vehicle])
  useEffect(() => { writeJSON(MSGLIGHT_KEY, [...ignoredMsgIds]) }, [ignoredMsgIds])

  /* ── Sesión ──────────────────────────────────────────────────── */
  useEffect(() => {
    const sb = crmSupabaseBrowser()
    if (!sb) return
    sb.auth.getSession()
      .then(({ data }) => { setSession(data.session); setSessionResolved(true) })
      .catch(() => setSessionResolved(true))
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      setSessionResolved(true)
      if (!s) {
        // OJO (de producción): los conjuntos sincronizados persistidos
        // NO se limpian al cerrar sesión — son memoria del dispositivo.
        pulledOk.current = { clients: false, reservations: false, messages: false }
        setMessagesPendingFlag(false)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  /* ── Pull seguro ─────────────────────────────────────────────── */
  const pullFromCloud = useCallback(async () => {
    if (!ownerId || pullInFlight.current) return
    if (Date.now() - lastPullAt.current < 1200) return
    pullInFlight.current = true
    lastPullAt.current = Date.now()
    setCloudBusy(true)
    try {
      // §279: la lectura de nube tiene timeout de 12 s. Sin él, una
      // petición colgada dejaba cloudBusy/pullInFlight pegados y el
      // botón Refresh muerto sin causa (foto 2026-12-16 08:10 EST).
      const res = await fetch("/api/crm/state", { cache: "no-store", signal: AbortSignal.timeout(12000) })
      const data = (await res.json().catch(() => ({}))) as CloudStateResponse
      if (!res.ok || !data.ok) {
        const code = typeof data.error === "string" && data.error ? data.error : "cloud_read_failed"
        setCloudErrorKind(code)
        throw new Error(cloudPullErrorText({ status: res.status, code, timedOut: false }))
      }

      const applyCollection = <T extends { id: string }>(
        kind: "clients" | "reservations" | "messages",
        cloudRaw: T[] | undefined,
        pullOkFlag: boolean,
        normalize: (x: T) => T,
        setState: (updater: (prev: T[]) => T[]) => void,
        extraFields: readonly string[],
      ) => {
        if (!pullOkFlag || !Array.isArray(cloudRaw)) return
        const cloud = cloudRaw.map(normalize)
        setState((prev) => {
          const honor = emptyStreak.current[kind] >= 1
          const r = mergeCloudList({
            cloud,
            local: prev,
            syncedBefore: synced.current[kind],
            hydrated: hydrated.current[kind],
            pullOk: true,
            honorEmptyCloud: honor,
            dirtyIds: dirty.current[kind],
            // Tumbas: lo que el usuario ya borró en este dispositivo y
            // la nube aún no confirma NO resucita con este pull.
            tombstoneIds: pendingDeletes.current[kind],
          })
          if (!r.applied) {
            if (cloud.length === 0 && prev.length > 0) emptyStreak.current[kind] += 1
            return prev
          }
          emptyStreak.current[kind] = 0
          pulledOk.current[kind] = true
          synced.current[kind] = nextSyncedIds(cloud, [])
          writeJSON(kind === "clients" ? SYNCED_CLIENTS_KEY : kind === "reservations" ? SYNCED_RESERVATIONS_KEY : SYNCED_MESSAGES_KEY, [...synced.current[kind]])
          return preserveExtras(r.merged, prev, extraFields)
        })
      }

      applyCollection("clients", data.clients, true, (c) => normalizeClient(c), setClients, CLIENT_EXTRA_FIELDS)
      applyCollection("reservations", data.reservations, true, (r) => normalizeReservation(r), setReservations, RESERVATION_EXTRA_FIELDS)
      const msgOk = !data.messagesPending
      setMessagesPendingFlag(!msgOk)
      // §191: tumbas primero — fuera de la nube que entra y fuera
      // de la copia local vieja de este teléfono.
      const tombs = Array.isArray(data.messageTombstones) ? data.messageTombstones : []
      if (tombs.length) {
        cloudTombstones.current = {
          ids: new Set(tombs.map((t) => t.id).filter(Boolean)),
          extIds: new Set(tombs.map((t) => t.extId).filter(Boolean)),
        }
        const dead = (m: CRMMessage) =>
          cloudTombstones.current.ids.has(m.id) ||
          (!!m.extId && cloudTombstones.current.extIds.has(m.extId)) ||
          (!!m.providerMessageId && cloudTombstones.current.extIds.has(m.providerMessageId))
        if (msgOk && Array.isArray(data.messages)) data.messages = data.messages.filter((m) => !dead(m))
        setMessages((prev) => prev.filter((m) => !dead(m)))
        for (const id of cloudTombstones.current.ids) {
          dirty.current.messages.delete(id)
          synced.current.messages.delete(id)
        }
      }
      if (msgOk) applyCollection("messages", data.messages, true, (m) => normalizeMessage(m), setMessages, MESSAGE_EXTRA_FIELDS)
      // P1-04: grupos/bloques/settings bajan con la forma de la app;
      // null = la nube aún no tiene las tablas (siguen locales).
      const ext = data as unknown as { groups?: unknown[] | null; blocks?: unknown[] | null; vehicle?: Record<string, unknown> | null }
      if (Array.isArray(ext.groups)) {
        cloudGroupKeys.current = new Set((ext.groups as { groupId: string }[]).map((g) => g.groupId))
        setGroups(ext.groups as CrmGroup[])
      }
      if (Array.isArray(ext.blocks)) {
        cloudBlockKeys.current = new Set((ext.blocks as CrmBlock[]).map((b) => b.id))
        setBlocks(ext.blocks as CrmBlock[])
      }
      if (ext.vehicle && typeof ext.vehicle === "object") {
        setVehicle(sanitizeVehiclePayments(vehicleWithDefaults(ext.vehicle as Partial<Vehicle>)))
      }
      extrasHydrated.current = true
      setCloudError("")
      setCloudErrorKind("")
    } catch (err) {
      // §279: causa exacta, nunca el genérico. El mensaje ya viene
      // exacto del throw de arriba; timeout/red se nombran aquí.
      const name = err instanceof Error ? err.name : ""
      if (name === "TimeoutError" || name === "AbortError") {
        setCloudErrorKind("timeout")
        setCloudError(cloudPullErrorText({ status: 0, code: "timeout", timedOut: true }))
      } else if (err instanceof Error && err.message && !/fetch|network|load failed/i.test(err.message)) {
        setCloudError(err.message)
      } else {
        setCloudErrorKind("network")
        setCloudError(cloudPullErrorText({ status: 0, code: "network", timedOut: false }))
      }
    } finally {
      pullInFlight.current = false
      setCloudBusy(false)
    }
  }, [ownerId])

  useEffect(() => {
    if (ownerId) void pullFromCloud()
  }, [ownerId, pullFromCloud])

  /* pollInbox (PC-8): con la app al frente se re-lee la bandeja —
     15 s visible / 60 s oculta, más al volver el foco. Los editores
     abiertos guardan su borrador aparte: un pull nunca pisa una
     edición en curso. */
  useEffect(() => {
    if (!ownerId) return
    const tick = () => void pullFromCloud()
    // P2-11: el intervalo se RECREA al cambiar la visibilidad — antes
    // quedaba fijo con el ritmo del instante de montar para siempre.
    let iv = 0
    const arm = () => {
      window.clearInterval(iv)
      iv = window.setInterval(tick, document.visibilityState === "visible" ? 15000 : 60000)
    }
    arm()
    const onVis = () => { arm(); if (document.visibilityState === "visible") tick() }
    const onFocus = () => tick()
    document.addEventListener("visibilitychange", onVis)
    window.addEventListener("focus", onFocus)
    return () => {
      window.clearInterval(iv)
      document.removeEventListener("visibilitychange", onVis)
      window.removeEventListener("focus", onFocus)
    }
  }, [ownerId, pullFromCloud])

  /* ── Push (subidas + SOLO borrados explícitos) ───────────────── */
  // P0-01/P0-03 (lote 2026-11-28): el cuerpo usa las claves REALES de
  // la ruta (upsertClients/deleteClientIds/…) — antes el cliente
  // enviaba clients/deletedClientIds y la ruta no leía NINGUNA, pero
  // respondía ok:true: la sync no escribía nada y todo se marcaba
  // sincronizado por fe. Ahora la ruta confirma por ids (written /
  // deleted) y SOLO esos ids se marcan sincronizados; los borrados
  // pendientes se limpian únicamente con su confirmación.
  const pushCollection = useCallback(
    async (kind: "clients" | "reservations" | "messages") => {
      if (!ownerId || !pulledOk.current[kind]) return
      const deletes = [...pendingDeletes.current[kind]]
      const all = kind === "clients" ? clients : kind === "reservations" ? reservations : messages
      // §168: solo lo editado aquí (dirty) o nunca sincronizado sube.
      // Una copia local vieja sin editar jamás pisa la nube.
      const snapshot = all.filter((x) => dirty.current[kind].has(x.id) || !synced.current[kind].has(x.id))
        // §191: una tumba de la nube jamás se vuelve a subir.
        .filter((x) => kind !== "messages" || !cloudTombstones.current.ids.has(x.id))
      if (!snapshot.length && !deletes.length) return
      const snapshotJson = new Map(snapshot.map((x) => [x.id, JSON.stringify(x)]))
      const body: Record<string, unknown> = {}
      if (kind === "clients") {
        body.upsertClients = snapshot
        if (deletes.length) body.deleteClientIds = deletes
      } else if (kind === "reservations") {
        body.upsertReservations = snapshot
        if (deletes.length) body.deleteReservationIds = deletes
      } else {
        body.upsertMessages = snapshot
        if (deletes.length) body.deleteMessageIds = deletes
      }
      try {
        const res = await fetch("/api/crm/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          /* §171: si Miguel cambia de teléfono/app justo tras tocar
             la etapa, la subida sobrevive al cierre. */
          keepalive: true,
        })
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean
          written?: Record<string, string[]>
          deleted?: Record<string, string[]>
          tipPending?: boolean
          messagesPending?: boolean
        }
        if (!res.ok || !data.ok) throw new Error("push failed")
        const writtenIds = data.written?.[kind]
        const deletedIds = data.deleted?.[kind]
        // Borrados confirmados: se retiran de los pendientes SIEMPRE,
        // incluso si las subidas de mensajes quedaron pendientes
        // (messagesPending) — un borrado que la ruta SÍ ejecutó y
        // confirmó por id es final; descartarlo junto con el resto de
        // la respuesta era la otra mitad del defecto del 2026-12-05
        // (la pantalla lanzaba "push failed" antes de mirar deleted).
        if (Array.isArray(deletedIds)) {
          for (const id of deletedIds) pendingDeletes.current[kind].delete(id)
          if (deletedIds.length) persistPendingDeletes(kind)
        }
        if (kind === "messages" && data.messagesPending) throw new Error("push failed")
        // Sin confirmación por ids (ruta vieja) NO se marca nada: la
        // próxima lectura de la nube manda.
        if (Array.isArray(writtenIds)) {
          for (const id of writtenIds) {
            synced.current[kind].add(id)
            // P0-04: el id deja de estar sucio solo si el récord no
            // cambió desde la foto que se subió.
            const current = (kind === "clients" ? clients : kind === "reservations" ? reservations : messages).find((x) => x.id === id)
            if (current && JSON.stringify(current) === snapshotJson.get(id)) { dirty.current[kind].delete(id); persistDirty(kind) }
          }
          writeJSON(kind === "clients" ? SYNCED_CLIENTS_KEY : kind === "reservations" ? SYNCED_RESERVATIONS_KEY : SYNCED_MESSAGES_KEY, [...synced.current[kind]])
        }
        const missingWrites = snapshot.some((item) => !writtenIds?.includes(item.id))
        const missingDeletes = deletes.some((id) => !deletedIds?.includes(id))
        if (kind === "reservations" && data.tipPending) {
          setCloudError("Trip tips are still stored on this device. Cloud persistence is waiting for the approved CRM migration.")
        } else if (kind === "messages" && data.messagesPending) {
          setCloudError("Messages could not be saved to the cloud. They remain on this device.")
        } else if (missingWrites || missingDeletes) {
          setCloudError("Some CRM records are still waiting for cloud confirmation. They remain on this device.")
        } else {
          setCloudError("")
        }
      } catch {
        setCloudErrorKind("push")
        setCloudError("Your changes could not be saved to the cloud yet. They remain safe on this device and retry by themselves.")
      }
    },
    [ownerId, clients, reservations, messages],
  )

  useEffect(() => {
    if (!ownerId) return
    const t = setTimeout(() => void pushCollection("clients"), 800)
    return () => clearTimeout(t)
  }, [clients, ownerId, pushCollection])

  // Foreign-key order: a reservation's client must exist in the cloud first.
  useEffect(() => {
    if (!ownerId) return
    const t = setTimeout(() => {
      void (async () => {
        const clientIds = [...new Set(reservations.map((r) => r.clientId).filter(Boolean))]
        const needsClients = clientIds.some((id) => !synced.current.clients.has(id))
        if (needsClients) {
          if (!pulledOk.current.clients) return
          await pushCollection("clients")
          if (clientIds.some((id) => !synced.current.clients.has(id))) return
        }
        await pushCollection("reservations")
      })()
    }, 800)
    return () => clearTimeout(t)
  }, [reservations, clients, ownerId, pushCollection, cloudError])

  // A linked scanner message has two owner-scoped foreign keys. Do not
  // attempt its upsert until both parent rows are confirmed in the cloud.
  useEffect(() => {
    if (!ownerId) return
    const t = setTimeout(() => {
      void (async () => {
        const linkedScannerMessages = messages.filter((m) => m.sourceType === "reservation_scan" && m.reservationId)
        const clientIds = new Set(linkedScannerMessages.map((m) => m.clientId).filter(Boolean))
        const reservationIds = new Set(linkedScannerMessages.map((m) => m.reservationId).filter(Boolean))
        const linkedReservations = reservations.filter((r) => reservationIds.has(r.id))
        for (const reservation of linkedReservations) {
          if (reservation.clientId) clientIds.add(reservation.clientId)
        }
        const needsClients = [...clientIds].some((id) => !synced.current.clients.has(id))
        if (needsClients) {
          if (!pulledOk.current.clients) return
          await pushCollection("clients")
          if ([...clientIds].some((id) => !synced.current.clients.has(id))) return
        }
        const needsReservations = [...reservationIds].some((id) => !synced.current.reservations.has(id))
        if (needsReservations) {
          if (!pulledOk.current.reservations) return
          await pushCollection("reservations")
          if ([...reservationIds].some((id) => !synced.current.reservations.has(id))) return
        }
        await pushCollection("messages")
      })()
    }, 800)
    return () => clearTimeout(t)
  }, [messages, reservations, clients, ownerId, pushCollection, cloudError])

  /* §171 — LA ETAPA SUBE YA: tocar On My Way/Arrived/etc. no espera
     el debounce de 800 ms ni a que la app siga abierta; y al ocultar
     o cerrar la app se vacía lo dirty. Así el otro teléfono lo ve
     igual al abrir (pull al foco/15 s), sin que Miguel avise. */
  useEffect(() => {
    if (!ownerId) return
    const flush = () => { void pushCollection("reservations") }
    const onHide = () => { if (document.visibilityState === "hidden") flush() }
    window.addEventListener("copiloto:flush-reservations", flush)
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", onHide)
    return () => {
      window.removeEventListener("copiloto:flush-reservations", flush)
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", onHide)
    }
  }, [ownerId, pushCollection])

  /* ── Push de extras (P1-04): grupos, bloques y settings ─────── */
  const pushExtras = useCallback(async () => {
    if (!ownerId || !extrasHydrated.current) return
    const body: Record<string, unknown> = {
      upsertGroups: groups,
      upsertBlocks: blocks,
      vehicle,
    }
    if (cloudGroupKeys.current) {
      const localKeys = new Set(groups.map((g) => g.groupId))
      const gone = [...cloudGroupKeys.current].filter((k) => !localKeys.has(k))
      if (gone.length) body.deleteGroupKeys = gone
    }
    if (cloudBlockKeys.current) {
      const localKeys = new Set(blocks.map((b) => b.id))
      const gone = [...cloudBlockKeys.current].filter((k) => !localKeys.has(k))
      if (gone.length) body.deleteBlockKeys = gone
    }
    try {
      const res = await fetch("/api/crm/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; extrasPending?: boolean }
      if (!res.ok || !data.ok || data.extrasPending) return
      cloudGroupKeys.current = new Set(groups.map((g) => g.groupId))
      cloudBlockKeys.current = new Set(blocks.map((b) => b.id))
    } catch { /* queda local; el próximo cambio reintenta */ }
  }, [ownerId, groups, blocks, vehicle])
  useEffect(() => {
    if (!ownerId || !extrasHydrated.current) return
    const t = setTimeout(() => void pushExtras(), 900)
    return () => clearTimeout(t)
  }, [groups, blocks, vehicle, ownerId, pushExtras])

  /* ── GPS en vivo + peajes ────────────────────────────────────── */
  const lastFixAt = useRef(0)
  const lastPlaceFix = useRef<{ lat: number; lng: number } | null>(null)
  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setGps((g) => ({ ...g, status: "off" }))
      return
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        lastFixAt.current = Date.now()
        const { latitude: lat, longitude: lng, heading, accuracy } = pos.coords
        setGps({ status: "ready", lat, lng, heading: heading ?? null, accuracy: accuracy ?? null })
        const lp = lastPlaceFix.current
        if (!lp || Math.hypot(lat - lp.lat, lng - lp.lng) > 0.0015) {
          lastPlaceFix.current = { lat, lng }
          void refreshHeaderPlace().then((p) => { if (p) setPlace(p) }).catch(() => {})
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setGps((g) => ({ ...g, status: "off" }))
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    )
    const stale = window.setInterval(() => {
      if (lastFixAt.current && Date.now() - lastFixAt.current > 45000) setGps((g) => (g.status === "ready" ? { ...g, status: "searching" } : g))
    }, 5000)
    return () => {
      navigator.geolocation.clearWatch(watchId)
      window.clearInterval(stale)
    }
  }, [])

  // Detección de peajes: armada con un viaje en etapa de ruta; cada
  // plaza entra UNA vez por pasada, en su propia línea de las notas
  // y sumando a los peajes de esa reserva.
  // §288C (Miguel 2026-12-21 10:35 EST: «los tolls no se están
  // detectando ni añadiendo los comentarios en las Notas aunque
  // tengo la aplicación abierta»): este detector pasaba prev=null
  // — solo círculo de 400 m sobre el fix actual, sin el segmento
  // prev→actual de §280 — y a velocidad de autopista los fixes
  // saltan la plaza sin caer dentro del círculo. Además tomaba el
  // PRIMER viaje en etapa de la lista (uno viejo tapaba el vivo),
  // la misma plaza no contaba en el regreso, y el guardado no
  // marcaba dirty: la nube podía pisar Notes/tolls. Ahora:
  // segmento con fix anterior persistido (catch-up al reabrir),
  // viaje activo más reciente, cooldown 20 min por plaza (ida y
  // regreso cuentan), cruce gratis registrado $0, y guardado por
  // updateReservation (dirty + flush a la nube).
  const reservationsRef = useRef(reservations)
  reservationsRef.current = reservations
  const lastCrmTollFix = useRef<{ lat: number; lng: number; heading?: number | null } | null>(null)
  useEffect(() => {
    if (gps.status !== "ready" || gps.lat == null || gps.lng == null) return
    const curr = { lat: gps.lat, lng: gps.lng, heading: gps.heading }
    let prev = lastCrmTollFix.current
    if (!prev) { try { prev = JSON.parse(localStorage.getItem("claris_last_crm_toll_fix_v1") || "null") } catch {} }
    lastCrmTollFix.current = curr
    try { localStorage.setItem("claris_last_crm_toll_fix_v1", JSON.stringify(curr)) } catch {}
    const trip = reservationsRef.current
      .filter((r) => (r.stage === "enroute" || r.stage === "arrived" || r.stage === "onboard") && r.status !== "Completed" && r.status !== "Cancelled")
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))[0]
    if (!trip) return
    const now = new Date()
    const hits = detectCrossedTollsDetailed(prev, curr, tollHitNamesRecent(trip.tollHits, now.getTime()), now)
    if (!hits.length) return
    let notes = trip.notes || ""
    let tolls = Number(trip.tolls) || 0
    const hitIds = [...(trip.tollHits || [])]
    for (const c of hits) {
      const note = c.free
        ? { text: formatTollNote(c.plaza, now).text.replace(/- \$[\d.]+$/, "- $0.00 (free direction)"), amount: 0 }
        : formatTollNote(c.plaza, now)
      notes = appendNote(notes, note.text)
      if (note.amount != null) tolls += note.amount
      hitIds.push(tollHitEntry(c.plaza.name, now.getTime()))
      toast(`🧾 ${c.plaza.name}${note.amount != null ? " — $" + note.amount.toFixed(2) : ""}`)
    }
    updateReservation(trip.id, { notes, tolls: Math.round(tolls * 100) / 100, tollHits: hitIds, updatedAt: now.toISOString() })
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("copiloto:flush-reservations")), 50)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gps, toast])

  /* ── Notificaciones locales de producción (mismos textos/llaves) ─ */
  const ready = hydrated.current.clients && hydrated.current.messages
  useEffect(() => {
    if (!ready || !clients.length || !("Notification" in window) || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return
    const now = new Date()
    const today = todayKey(now)
    const due = clients.filter((client) => client.nextContact && client.nextContact <= today && client.status !== "Inactive")
    if (!due.length) return
    const key = "claris_crm_followup_notice_v1"
    try { if (localStorage.getItem(key) === today) return } catch {}
    navigator.serviceWorker.ready
      .then(async (registration) => {
        await registration.showNotification("CRM follow-ups due", {
          body: due.length === 1 ? "You have 1 client follow-up due today or overdue." : `You have ${due.length} client follow-ups due today or overdue.`,
          icon: "/icon.svg",
          badge: "/icon.svg",
          tag: `crm-followups-${today}`,
          data: { url: "/" },
        })
        try { localStorage.setItem(key, today) } catch {}
      })
      .catch(() => {})
  }, [clients, ready])

  // §174 recordatorios a Miguel (12:01 EST, corregido): SOLO 1 día
  // antes, 2 horas antes y 30 minutos antes — viaje y retorno round
  // trip por separado. Nada continuo. Revisión cada minuto con la
  // app abierta; push con app cerrada usa la suscripción existente
  // (permiso de notificaciones del teléfono, Settings → Notifications).
  const [reminderTick, setReminderTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setReminderTick((t) => t + 1), 60000)
    return () => window.clearInterval(id)
  }, [])
  const dueReminders = useMemo(
    () => dueTripReminders(reservations, new Date()).map((d) => ({ ...d, reservation: reservations.find((r) => r.id === d.id)! })).filter((d) => d.reservation),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reservations, reminderTick],
  )

  useEffect(() => {
    if (!ready || !dueReminders.length || !("Notification" in window) || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return
    const KEY = "claris_crm_reminder_notices_v2"
    let seen: string[] = []
    try { seen = JSON.parse(localStorage.getItem(KEY) || "[]") } catch {}
    const fresh = dueReminders.filter((d) => !seen.includes(d.key))
    if (!fresh.length) return
    navigator.serviceWorker.ready
      .then(async (registration) => {
        for (const d of fresh.slice(0, 3)) {
          const r = d.reservation
          const time = d.leg === "return" ? r.returnTime || r.pickupTime : r.pickupTime
          await registration.showNotification("📌 " + reminderTitle(d.kind, d.leg), {
            body: `${r.passengerName} · ${r.serviceDate}${time ? " " + time : ""} · ${r.pickupAddress} → ${r.dropoffAddress}`,
            icon: "/icon.svg",
            badge: "/icon.svg",
            tag: `crm-reminder-${d.key}`,
            renotify: true,
            vibrate: [120, 60, 120],
            data: { url: "/" },
          } as NotificationOptions)
        }
        // Tono doble de viaje con la app abierta.
        try {
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          if (AC) {
            const ac = new AC(); void ac.resume()
            ;[0, 0.35].forEach((off) => {
              const o = ac.createOscillator(); const g = ac.createGain()
              o.frequency.value = 880; g.gain.value = 0.08
              o.connect(g); g.connect(ac.destination)
              o.start(ac.currentTime + off); o.stop(ac.currentTime + off + 0.22)
            })
          }
        } catch {}
        try { localStorage.setItem(KEY, JSON.stringify([...seen, ...fresh.map((d) => d.key)].slice(-200))) } catch {}
      })
      .catch(() => {})
  }, [dueReminders, ready])

  /* ── Mutaciones ──────────────────────────────────────────────── */
  const saveClient = useCallback((c: Client) => {
    // §157: la ficha lleva su hora de edición como reservas y
    // mensajes — la guarda del servidor la usa para que una copia
    // vieja de otro teléfono no pise esta edición.
    const stamped = { ...c, updatedAt: new Date().toISOString() }
    markDirty("clients", stamped.id)
    setClients((prev) => (prev.some((x) => x.id === stamped.id) ? prev.map((x) => (x.id === stamped.id ? stamped : x)) : [...prev, stamped]))
  }, [markDirty])
  const saveReservation = useCallback((r: CRMReservation) => {
    markDirty("reservations", r.id)
    setReservations((prev) => (prev.some((x) => x.id === r.id) ? prev.map((x) => (x.id === r.id ? r : x)) : [...prev, r]))
  }, [markDirty])
  const saveMessage = useCallback((m: CRMMessage) => {
    markDirty("messages", m.id)
    setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? m : x)) : [...prev, m]))
  }, [markDirty])
  const updateReservation = useCallback((id: string, patch: Partial<CRMReservation>) => {
    markDirty("reservations", id)
    /* §171: etapa/status suben de inmediato a la nube. */
    if (patch.stage !== undefined || patch.status !== undefined || patch.paid !== undefined) { /* §198: PAID sube ya */
      window.setTimeout(() => window.dispatchEvent(new CustomEvent("copiloto:flush-reservations")), 400)
    }
    // §168: toda edición lleva su hora — sin sello, una copia vieja
    // igualaba el updated_at de la nube y la pisaba.
    if (!patch.updatedAt) patch = { ...patch, updatedAt: new Date().toISOString() }
    setReservations((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        /* PRUEBA GPS DE CADA ETAPA (decisión de Miguel, 2026-12-01
           ~20:29 EST): TODAS las pulsaciones de etapa y todos los
           cierres pasan por aquí (hero de TODAY, CAR MODE, tarjetas
           del Trip Detail, hoja de cobro), así que la estampa se
           escribe en este único punto: al cambiar la etapa o al
           completarse el viaje, el GPS vigente sella lugar y hora
           en stageProofs. La lógica de qué se estampa vive en
           lib/crm/stage-proof.ts (probada por harness). */
        let finalPatch = patch
        const stages = proofStagesForPatch(r, patch)
        if (stages.length) {
          const g = gpsRef.current
          const at = patch.updatedAt || new Date().toISOString()
          const p = placeRef.current
          const placeLabel = p ? p.address || [p.street, p.city].filter(Boolean).join(", ") : ""
          const next = appendStageProofs(
            r.stageProofs,
            stages.map((stage) => ({ stage, at, lat: g.lat, lng: g.lng, place: placeLabel })),
          )
          if (next !== r.stageProofs) finalPatch = { ...finalPatch, stageProofs: next }
        }
        if (patchReopensTrip(r, patch) && (r.stageProofs || []).some((x) => x.stage === "dropoff")) {
          finalPatch = { ...finalPatch, stageProofs: removeStageProof(r.stageProofs, "dropoff") }
        }
        return { ...r, ...finalPatch }
      }),
    )
  }, [])

  /* MERGE AL ABRIR LA CUENTA (decisión de Miguel, 2026-12-01
     ~20:28 EST): cuando una cuenta nace — ficha nueva o asignación
     del ACT — se juntan por nombre + teléfono TODOS los viajes y
     mensajes anteriores de esa persona que aún no tienen dueño, y
     entran al historial de la cuenta. El plan es puro
     (lib/crm/account-merge.ts, probado por harness); aquí solo se
     aplica. Lo que ya pertenece a otra ficha jamás se toca. */
  const mergeClientHistory = useCallback(
    (client: Client) => {
      const plan = planHistoryMerge(client, reservations, messages)
      if (!plan.reservationIds.length && !plan.messageIds.length) return
      const nowIso = new Date().toISOString()
      const resSet = new Set(plan.reservationIds)
      const msgSet = new Set(plan.messageIds)
      for (const rid of plan.reservationIds) markDirty("reservations", rid)
      for (const mid of plan.messageIds) markDirty("messages", mid)
      setReservations((prev) => prev.map((r) => (resSet.has(r.id) ? { ...r, clientId: client.id, updatedAt: nowIso } : r)))
      setMessages((prev) => prev.map((m) => (msgSet.has(m.id) ? { ...m, clientId: client.id, updatedAt: nowIso } : m)))
      toast(`${tx("History linked to this account:")} ${plan.reservationIds.length} ${tx("trips")} · ${plan.messageIds.length} ${tx("messages")}`)
    },
    [reservations, messages, toast],
  )
  const removeClient = useCallback((id: string) => {
    if (synced.current.clients.has(id)) { pendingDeletes.current.clients.add(id); persistPendingDeletes("clients") }
    dirty.current.clients.delete(id)
    setClients((prev) => prev.filter((c) => c.id !== id))
    // P2-20a: el confirm promete dejar reservas/mensajes "unlinked":
    // se limpia el clientId de verdad, no solo la ficha.
    setReservations((prev) => prev.map((r) => (r.clientId === id ? { ...r, clientId: "" } : r)))
    setMessages((prev) => prev.map((m) => (m.clientId === id ? { ...m, clientId: "" } : m)))
  }, [])
  const removeReservation = useCallback((id: string) => {
    // §159 (Miguel, 2026-12-11 06:05 EST, foto BOOKINGS): tres
    // trabajos Completed de prueba que no podía borrar. El dueño
    // borra el booking que elija — también Completed y marcado
    // paid (misma disciplina que §156 en mensajes). EDITAR una
    // reserva paid sigue cerrado por el candado financiero; borrar
    // es su decisión, con confirmación que avisa si está en el
    // Libro. La tumba va SIEMPRE: el pull la honra y la nube borra
    // la fila, así no resucita al reabrir ni al sincronizar.
    dirty.current.reservations.delete(id)
    pendingDeletes.current.reservations.add(id); persistPendingDeletes("reservations")
    setReservations((prev) => prev.filter((r) => r.id !== id))
  }, [persistPendingDeletes])
  const removeMessage = useCallback((id: string) => {
    // §156 (Miguel, 2026-12-10 14:13: «Delete not working»): el
    // dueño borra el registro que elija — también una prueba
    // APPROVED que nunca entró al outbox. Nada de «cannot be
    // deleted». La tumba va SIEMPRE (aunque este aparato no lo
    // tenga marcado sincronizado): el pull la honra y la nube
    // borra la fila, así no resucita al sincronizar ni reabrir.
    dirty.current.messages.delete(id)
    pendingDeletes.current.messages.add(id); persistPendingDeletes("messages")
    setMessages((prev) => prev.filter((m) => m.id !== id))
  }, [persistPendingDeletes])

  const findOrCreateClient = useCallback(
    (name: string, phone: string): Client | null => {
      const key = phoneKey(phone)
      if (key) {
        const found = clients.find((c) => phoneKey(c.phone) === key)
        // Guarda de identidad (Miguel, 2026-11-30, en vivo): si el
        // nombre es CLARAMENTE otra persona que el dueño de la
        // ficha con ese teléfono (caso real: la ficha de Mr. Shah
        // lleva el número de prueba y el mensaje de Margaret
        // Sullivan abría SU reserva bajo Shah), NO se hereda la
        // ficha ajena — se cae a crear la suya, con su nombre y su
        // teléfono, sin número de cuenta (nace con su primera
        // reserva). Dos fichas pueden compartir teléfono: lo que no
        // puede pasar es que una persona quede archivada bajo otra.
        if (found && !namesClearlyDifferent(name, found.name)) return found
      }
      // Ítem 6 (2026-11-30): sin match por teléfono, la MISMA
      // resolución por nombre exacto que usa la hoja al abrir
      // (clientByExactName): si la ficha ya existe — p. ej. la de
      // Tomás Herrera, sin teléfono en la ficha ni en el mensaje —
      // se devuelve ESA, jamás una duplicada nueva.
      if (!key) {
        const byName = clientByExactName(name, clients)
        if (byName) {
          const full = clients.find((c) => c.id === byName.id)
          if (full) return full
        }
      }
      if (!name.trim() && !key) return null
      // Regla de Miguel (2026-11-30): la ficha nace SIN número de
      // cuenta; el ACT se asigna AUTOMÁTICAMENTE al guardar la
      // primera reserva del cliente (reservas.tsx -> save() llama
      // assignAccountNumber si la ficha aún no tiene número). El
      // botón de la ficha sigue existiendo como vía manual.
      const c = normalizeClient({ ...emptyClient(), name: name.trim() || phone.trim(), phone: phone.trim(), status: "Lead", personCategory: "unclassified", notes: "[Copiloto category: unclassified]" })
      saveClient(c)
      // La cuenta nace: su historial anterior (viajes y mensajes
      // sin dueño de esta misma persona) entra a su récord ahora
      // (decisión de Miguel, 2026-12-01 ~20:28 EST).
      mergeClientHistory(c)
      return c
    },
    [clients, saveClient, mergeClientHistory],
  )

  const assignAccountNumber = useCallback(
    (clientId: string) => {
      const c = clients.find((x) => x.id === clientId)
      if (!c) return
      if (c.accountNumber) return
      if (!digitsOf(c.phone)) {
        toast(tx("Add the client's phone first — the account number needs a phone on file."))
        return
      }
      const acct = nextActNumber(clients)
      if (clients.some((x) => x.id !== c.id && normalizeAccount(x.accountNumber) === normalizeAccount(acct))) {
        toast(tx("That account number is already used by another client."))
        return
      }
      saveClient({ ...c, accountNumber: acct })
      commitActFloor(acct) // P2-20b: el suelo avanza solo tras guardar
      toast(`${tx("Account number assigned:")} ${acct}`)
      // La cuenta (ACT) se abre: todo el historial anterior de esta
      // persona que seguía sin dueño entra a su récord en este acto
      // (decisión de Miguel, 2026-12-01 ~20:28 EST).
      mergeClientHistory(c)
    },
    [clients, saveClient, toast, mergeClientHistory],
  )

  const approveMessage = useCallback(
    async (m: CRMMessage, reply: string): Promise<boolean> => {
      // Re-aprobar un mensaje que estaba ignorado lo devuelve al
      // trabajo activo: deja de contar como ignorado a propósito
      // (la luz de mensajes vuelve a mandar) — diseño de Miguel,
      // 2026-11-28 ~20:13 EST.
      setIgnoredMsgIds((prev) => {
        if (!prev.has(m.id)) return prev
        const next = new Set(prev)
        next.delete(m.id)
        return next
      })
      const nowIso = new Date().toISOString()
      const approved: CRMMessage = { ...m, draftReply: reply, approvedReply: reply, status: "approved", approvedAt: nowIso, sendState: "", sendError: "", updatedAt: nowIso }
      saveMessage(approved)
      if (!["sms_transport", "wa_business_transport"].includes(m.lane)) {
        const draftOnly = {
          ...approved,
          sendError: tx("Personal WhatsApp is not connected to the business provider. This reply is saved as a draft; send it manually from the personal WhatsApp app."),
          updatedAt: new Date().toISOString(),
        }
        saveMessage(draftOnly)
        toast(tx("Draft saved. Personal WhatsApp is kept separate and was not sent."))
        return true
      }
      // La decisión de encolado vive en lib/crm/outbox.ts (probada
      // por scripts/_test-crm-outbox.mjs). Fallo 2026-11-28: aquí se
      // mandaba m.fromPhone tal cual y los mensajes de la nube llegan
      // con ese campo VACÍO — la ruta respondía 400 invalid_phone
      // siempre y el aviso genérico invitaba a reintentar lo
      // imposible. Ahora el destino se resuelve (mensaje → ficha →
      // texto), el motivo exacto queda ESCRITO en sendError y el
      // chip solo dice "IN OUTBOX" cuando la cola confirmó.
      // Persist the approved message first. The state route maps the
      // camelCase CRM model to one database row; it deliberately omits
      // server-owned send_state/to_phone fields.
      let cloudAccepted = false
      try {
        const syncRes = await fetch("/api/crm/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ upsertMessages: [approved] }),
        })
        const syncData = (await syncRes.json().catch(() => ({}))) as {
          ok?: boolean
          messagesPending?: boolean
          written?: { messages?: string[] }
        }
        cloudAccepted = !!syncRes.ok && !!syncData.ok && !syncData.messagesPending && !!syncData.written?.messages?.includes(m.id)
      } catch {
        cloudAccepted = false
      }
      if (!cloudAccepted) {
        const why = tx("Approval could not be saved to the cloud. No SMS was queued; check the connection and approve again.")
        saveMessage({ ...approved, sendError: why, updatedAt: new Date().toISOString() })
        toast(why)
        return false
      }
      // Approval/reply is a server-owned field. Persist it explicitly even
      // when no dialable phone exists, then attempt the separate queue action.
      let approvalSaved = false
      try {
        const approvalRes = await fetch("/api/crm/messages/approve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId: m.id, reply }),
        })
        const approvalData = (await approvalRes.json().catch(() => ({}))) as { ok?: boolean; approved?: boolean; error?: string }
        approvalSaved = !!approvalRes.ok && !!approvalData.ok && !!approvalData.approved
        if (!approvalSaved) {
          const why = approvalData.error
            ? tx("The reply could not be saved as an approval. No SMS was queued.") + " (" + approvalData.error + ")"
            : tx("The reply could not be saved as an approval. No SMS was queued; try again.")
          saveMessage({ ...approved, sendError: why, updatedAt: new Date().toISOString() })
          toast(why)
          return false
        }
      } catch {
        const why = tx("The reply could not be saved as an approval. No SMS was queued; try again.")
        saveMessage({ ...approved, sendError: why, updatedAt: new Date().toISOString() })
        toast(why)
        return false
      }
      const { outcome, phone } = await queueApproval({
        message: m,
        clients,
        reply,
        isSynced: synced.current.messages.has(m.id),
        fetchFn: (url, init) => fetch(url, init),
      })
      const stamped: CRMMessage = { ...approved, ...(phone && phone !== m.fromPhone ? { fromPhone: phone } : {}), updatedAt: new Date().toISOString() }
      if (outcome.kind === "queued") {
        saveMessage({ ...stamped, sendState: "queued" })
        toast(tx("Approved — in the outbox. It sends from your phone; SMS does not confirm delivery."))
        return true
      }
      if (outcome.kind === "queued_on_sync") {
        // First persist the message row without trusting its client-supplied
        // dispatch fields; then ask the server to make the durable queue
        // transition. Never show IN OUTBOX based only on local state.
        try {
          const syncRes = await fetch("/api/crm/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ upsertMessages: [messageToRow(stamped)] }),
          })
          const syncData = (await syncRes.json().catch(() => ({}))) as { ok?: boolean; messagesPending?: boolean }
          if (!syncRes.ok || !syncData.ok || syncData.messagesPending) throw new Error("message sync failed")

          const queueRes = await fetch("/api/crm/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messageId: stamped.id, to: phone, text: reply }),
          })
          const queueData = (await queueRes.json().catch(() => ({}))) as { ok?: boolean }
          if (!queueRes.ok || !queueData.ok) throw new Error("queue transition failed")

          saveMessage({ ...stamped, sendState: "queued", sendError: "" })
          toast(tx("Approved — in the outbox. It sends from your phone; SMS does not confirm delivery."))
          return true
        } catch {
          const why = tx("Approval saved on this device, but the cloud did not confirm the outbox. Refresh and retry.")
          saveMessage({ ...stamped, sendState: "", sendError: why })
          toast(why)
          return false
        }
      }
      // §297: say the REAL reason queueing failed, with its code, so a
      // retry is never invited blind (2026-12-23: an MFA guard on the
      // queue route hid behind this generic line).
      const queueError = outcome.kind === "failed" ? outcome.error : ""
      const why =
        outcome.kind === "no_phone"
          ? tx("No phone number for this message — the approval is saved, but the send can't be queued until the client has a phone on file.")
          : outcome.reason === "too_long"
            ? tx("The reply is too long to queue (1,600 characters max). The approval is saved; shorten it and approve again.")
            : outcome.reason === "bad_phone"
              ? tx("That phone number can't be dialed — the approval is saved. Fix the client's phone and approve again.")
              : queueError === "unauthorized"
                ? tx("Your sign-in session expired, so the send could not be queued. Sign in again, then tap APPROVE & QUEUE. The approval and exact text are saved; nothing was sent.")
                : queueError === "message_already_queued"
                  ? tx("This message is already in the outbox with a different text. Nothing new was queued; check the outbox before approving again.")
                  : queueError === "message_already_dispatched"
                    ? tx("This message was already dispatched. Nothing was queued again.")
                    : queueError === "protected_recipient_requires_specific_approval"
                      ? tx("This recipient needs your specific approval before queueing. Nothing was queued.")
                      : queueError === "network_unreachable"
                        ? tx("No connection to the cloud, so the send could not be queued. The approval and exact text are saved; tap APPROVE & QUEUE when the connection returns.")
                        : tx("Could not queue the send. The approval is saved; try again.") + (queueError ? " (" + queueError + ")" : "")
      saveMessage({ ...stamped, sendError: why })
      toast(why)
      return false
    },
    [saveMessage, toast, clients],
  )

  const queueOutgoingConfirmed = useCallback(
    async (partial: Partial<CRMMessage>, onCreated?: (m: CRMMessage) => void): Promise<CRMMessage> => {
      const nowIso = new Date().toISOString()
      const m = normalizeMessage({
        ...emptyMessage(),
        ...partial,
        direction: "outbound",
        status: "approved",
        // Do not present the message as queued until the authenticated
        // server endpoint confirms the durable outbox transition.
        sendState: "",
        approvedAt: nowIso,
        refCode: partial.refCode || genRef(),
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      saveMessage(m)
      onCreated?.(m)
      if (!["sms_transport", "wa_business_transport"].includes(m.lane)) {
        const draftOnly = {
          ...m,
          sendError: tx("Personal WhatsApp is not connected to the business provider. This message is saved as a draft; send it manually from the personal WhatsApp app."),
          updatedAt: new Date().toISOString(),
        }
        saveMessage(draftOnly)
        return draftOnly
      }
      const text = (partial.approvedReply || partial.draftReply || partial.body || "").trim()
      const to = partial.fromPhone || ""
      if (to && text) {
          try {
            // Persist this exact new row first. The state endpoint ignores
            // client-supplied dispatch fields; /api/crm/send then records
            // the authoritative queue transition on the server.
            const syncRes = await fetch("/api/crm/state", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ upsertMessages: [messageToRow(m)] }),
            })
            const syncData = (await syncRes.json().catch(() => ({}))) as { ok?: boolean; messagesPending?: boolean }
            if (!syncRes.ok || !syncData.ok || syncData.messagesPending) throw new Error("message sync failed")
            const res = await fetch("/api/crm/send", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ messageId: m.id, to, text }),
            })
            const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
            if (!res.ok || !data.ok) throw new Error(data.error || "queue failed")
            const queued = { ...m, sendState: "queued", sendError: "", updatedAt: new Date().toISOString() }
            saveMessage(queued)
            return queued
          } catch (e) {
            const code = e instanceof Error && e.message ? e.message : "queue failed"
            const failed = { ...m, sendState: "failed", sendError: tx("Could not enter the outbox — tap to retry from Messages.") + " (" + code + ")", updatedAt: new Date().toISOString() }
            saveMessage(failed)
            return failed
          }
      }
      const failed = {
        ...m,
        sendState: "failed",
        sendError: tx(!to ? "No valid recipient phone number." : "Message text is empty."),
        updatedAt: new Date().toISOString(),
      }
      saveMessage(failed)
      return failed
    },
    [saveMessage],
  )
  const queueOutgoing = useCallback(
    (partial: Partial<CRMMessage>): CRMMessage => {
      /* Disparo sin esperar (comportamiento de siempre); quien necesite
         la confirmación del outbox usa queueOutgoingConfirmed. */
      let created: CRMMessage | null = null
      void queueOutgoingConfirmed(partial, (m) => { created = m })
      return created as unknown as CRMMessage
    },
    [queueOutgoingConfirmed],
  )

  /* ── Enlace automático al cliente conocido (D) ──────────────────
     Diseño de Miguel, 2026-11-28 ~20:22 EST: un mensaje real trae
     su número de origen; si ese número — o el que el cuerpo trae —
     coincide con el teléfono de una ficha existente, el mensaje se
     enlaza SOLO a ese cliente y su archivo alimenta el borrador,
     el banner y el formulario. El teléfono leído del cuerpo queda
     ESTAMPADO en la fila como su teléfono (es el número de origen
     a todos los efectos). Solo actúa sobre filas entrantes sin
     enlazar; una fila ya enlazada no se toca, y enlazar nunca crea
     fichas (eso lo hace Miguel o el botón de la hoja). */
  useEffect(() => {
    if (!hydrated.current.messages || !clients.length || !messages.length) return
    for (const m of messages) {
      if (m.clientId || m.direction === "outbound") continue
      const c = clientForMessage(m, clients)
      if (!c) continue
      const bodyPhone = parseMessageForReservation(m.body || "").senderPhone || ""
      saveMessage({
        ...m,
        clientId: c.id,
        ...(!m.fromPhone && bodyPhone ? { fromPhone: bodyPhone } : {}),
        updatedAt: new Date().toISOString(),
      })
    }
  }, [messages, clients, saveMessage])

  /* ── Cuenta ──────────────────────────────────────────────────── */
  const signIn = useCallback(async (email: string, password: string) => {
    const sb = crmSupabaseBrowser()
    if (!sb) throw new Error("not configured")
    const { error } = await sb.auth.signInWithPassword({ email, password })
    if (error) throw error
  }, [])
  const signOut = useCallback(async () => {
    const sb = crmSupabaseBrowser()
    if (sb) await sb.auth.signOut()
  }, [])

  /* ── Navegación interna ──────────────────────────────────────── */
  const goTab = useCallback((t: CrmTab) => {
    setTab(t)
    setUi((u) => ({ ...u, clientSel: null, resSel: null, msgSel: null }))
  }, [])
  // Ítem 6 (Miguel, 2026-11-30, en vivo): "Open client" NO abría la
  // ficha — openClient fijaba clientSel pero NO limpiaba msgSel, y
  // en la pila de hojas la de mensaje se pinta DESPUÉS (encima): el
  // perfil abría DEBAJO de la hoja de mensaje, invisible. Abrir una
  // ficha o una reserva desde cualquier sitio CIERRA la hoja de
  // mensaje: la vista pedida queda arriba y visible, siempre.
  const openClient = useCallback((id: string, from: CrmTab) => patchUi({ clientSel: id, retTab: from, msgSel: null }), [patchUi])
  // REGLA DEL LIBRO (Miguel, 2026-12-08 06:36–06:38 EST, en vivo —
  // sustituye al candado del viaje terminado del 2026-12-01 y a la
  // excepción de la cuenta del cliente de esta madrugada): TODA
  // reserva que NO ha llegado al Libro se puede abrir, editar y
  // borrar desde donde se vea — cualquier pestaña, esté cerrada o
  // no, tenga ficha de cliente o sea huérfana (client_id null; el
  // caso real: "QA Fresh Client 02", Completed con saldo de
  // $3,932, sin ficha en ningún lado — la lista CLIENTS salía vacía
  // y el viaje era inborrable). La marca de "llegó al Libro" es la
  // que el sistema ya impone: `paid` (candado financiero de la
  // migración 20261201172000 — ver isPostedReservation en
  // lib/crm/stage.ts). Si ya está en el Libro, el detalle abre en
  // su vista cerrada INERTE (sin Edit/Delete): el original queda
  // intacto y la corrección va por contra-asiento. Abrir nunca
  // habilita navegación ni mensajes de un viaje cerrado: eso lo
  // sigue pintando la vista cerrada de TripDetailScreen.
  const openReservation = useCallback(
    (id: string, from: CrmTab) => {
      patchUi({ resSel: id, retTab: from, msgSel: null })
    },
    [patchUi],
  )
  const openMessage = useCallback((id: string) => patchUi({ msgSel: id }), [patchUi])
  const openReservationForm = useCallback(
    (opts: { id?: string; clientId?: string; prefill?: Partial<CRMReservation> }) => {
      // REGLA DEL LIBRO: una reserva ya asentada (paid) NO se edita
      // por ningún camino — ni desde Trip Detail ni desde el chip de
      // Hoy. El original queda intacto; la corrección va por
      // contra-asiento en el camino auditado.
      if (opts.id) {
        const r = reservations.find((x) => x.id === opts.id)
        if (r && isPostedReservation(r)) {
          toast(tx("Already in the books — a paid trip can't be edited. Corrections are made with a compensating entry."))
          return
        }
      }
      patchUi({
        resForm: opts.id || "new",
        resFormClientId: opts.clientId || "",
        resPrefill: opts.prefill || null,
        resFromMessage: "",
      })
    },
    [patchUi, reservations, toast],
  )

  // El shell (HOY de Copiloto) pide abrir la bandeja: nonce nuevo =
  // ir a Mensajes y re-leer la nube.
  const nonceRef = useRef(openMessagesNonce)
  useEffect(() => {
    if (openMessagesNonce !== nonceRef.current) {
      nonceRef.current = openMessagesNonce
      goTab("messages")
      void pullFromCloud()
    }
  }, [openMessagesNonce, goTab, pullFromCloud])

  const setLang = useCallback((l: CrmLang) => {
    setLangStore(l)
    setLangState(l)
  }, [])

  const ctx: CrmCtx = {
    clients, reservations, messages, groups, blocks, vehicle,
    lang, setLang,
    signedIn: !!session,
    ownerId,
    userEmail: session?.user?.email || "",
    cloudBusy, cloudError, messagesPending: messagesPendingFlag,
    signIn, signOut,
    refreshCloud: () => { lastPullAt.current = 0; void pullFromCloud() },
    gps, place,
    tab, goTab, ui, patchUi, toast,
    saveClient, removeClient, assignAccountNumber, mergeClientHistory,
    findClient: (id) => clients.find((c) => c.id === id),
    findOrCreateClient,
    saveReservation, removeReservation, updateReservation,
    saveMessage, removeMessage, approveMessage, queueOutgoing, queueOutgoingConfirmed,
    ignoredMsgIds,
    setMsgIgnored: (id, ignored) =>
      setIgnoredMsgIds((prev) => {
        const next = new Set(prev)
        if (ignored) next.add(id)
        else next.delete(id)
        return next
      }),
    saveGroups: setGroups,
    saveBlocks: setBlocks,
    saveVehicle: setVehicle,
    openClient, openReservation, openMessage, openReservationForm,
  }

  /* ── Derivados del encabezado ────────────────────────────────── */
  const pendings = useMemo(
    () => messages.filter((m) => m.status === "pending" && isConversationMsg(m)),
    [messages],
  )
  const pendingCount = useMemo(() => totalPending(ctx), [ctx])
  const anyLate = pendings.some((m) => Date.now() - new Date(m.createdAt).getTime() > 2 * 3600e3)
  const allIgnored = pendings.length > 0 && pendings.every((m) => ignoredMsgIds.has(m.id))
  const dotState =
    pendings.length === 0 ? "st-ok" : anyLate ? "st-late" : allIgnored ? "st-pend still" : "st-pend"
  const activeTrip = useMemo(
    () =>
      reservations.find(
        (r) => (r.stage === "enroute" || r.stage === "arrived" || r.stage === "onboard") && r.status !== "Completed" && r.status !== "Cancelled",
      ),
    [reservations],
  )
  const recording = !!activeTrip && gps.status === "ready" && recHideFor !== activeTrip.id
  // Reporte Meta #1, punto 5: UN solo formato de fecha en el
  // encabezado — "Monday, Nov 30" (mes corto).
  const todayLabel = new Date().toLocaleDateString(lang === "es" ? "es-ES" : "en-US", { weekday: "long", month: "short", day: "numeric" })

  const NAV_ICONS: Record<CrmTab, ReactNode> = {
    today: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>),
    clients: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>),
    reservations: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>),
    agenda: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18M8 14h2M14 14h2M8 18h2" /></svg>),
    messages: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>),
    charges: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>),
  }
  const navBtn = (t: CrmTab, label: string, badge?: number) => (
    <button key={t} type="button" aria-current={tab === t} onClick={() => goTab(t)}>
      <span className="navic">{NAV_ICONS[t]}</span>
      {label}
      {badge ? <span className="badge">{badge}</span> : null}
    </button>
  )

  return (
    <div className="crmx">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <style>{CRM_CSS}</style>
      <div className="crmx-app">
        {ui.car ? (
          <main>
            <CarView ctx={ctx} />
          </main>
        ) : (
          <>
            <header className="top">
              <div className="brand">
                <button
                  type="button"
                  className="logo"
                  aria-label={tx("Back to Copiloto")}
                  title={tx("Back to Copiloto")}
                  onClick={() => window.dispatchEvent(new CustomEvent("copiloto:exit-crm"))}
                >
                  {/* Orden de Miguel (2026-11-28 ~17:53): el encabezado
                      lleva el LOGO DE LA COMPAÑÍA (Island City =
                      transporte), integrado con blend, NO una "C" de
                      calcomanía. Intercambiable: la clave local
                      claris_crm_header_logo_v1 ("gold" | "blue") elige
                      la variante. DECISIÓN FINAL de Miguel
                      (2026-11-28): el AZUL es el logo del encabezado
                      (por defecto; el dorado quedó descartado por
                      exceso de amarillo y se guarda como alternativa).
                      Brakha Group es SOLO del carril de impuestos y
                      NUNCA va en este encabezado. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={headerLogo === "blue" ? "/crm-logo-blue.svg" : "/crm-logo-gold.svg"} alt="Island City" />
                </button>
                <div>
                  <b>Copiloto V7</b>
                  <small>{todayLabel}</small>
                  <span className="hrow">
                    {recording && (
                      <span
                        className="recind"
                        role="button"
                        aria-label={tx("Recording — tap to hide")}
                        title={tx("Recording — tap to hide")}
                        onClick={() => setRecHideFor(activeTrip!.id)}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M23 7l-7 5 7 5V7z" />
                          <rect x="1" y="5" width="15" height="14" rx="2" />
                        </svg>
                        <span className="recdot" />
                        RECORDING
                      </span>
                    )}
                  </span>
                </div>
              </div>
              <div className="top-actions">
                {/* Decisión de Miguel (2026-11-28 ~18:05 EST) que REEMPLAZA
                    la anterior: el encabezado va COMO DICE CLAUDE — fila de
                    TRES iconos redondos de 40px arriba a la derecha:
                    (1) AI/Amani, (2) INBOX como icono con la insignia del
                    conteo (fuera el banner "MESSAGE"), (3) ⋯. El conteo
                    vive SOLO en la insignia de este icono: la pestaña
                    MESSAGES de abajo ya no lleva insignia, para no
                    duplicarlo. El punto de estado (verde lima parpadeante
                    = pendiente, rojo = tarde) queda como punto pequeño en
                    la esquina del icono de inbox. */}
                <AmaniFloat ctx={ctx} />
                <button type="button" className="inboxbtn" aria-label={tx("Messages — go to inbox")} title={tx("Messages")} onClick={() => goTab("messages")}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="m22 7-10 6L2 7" />
                  </svg>
                  {pendingCount ? <span className="ib-badge">{pendingCount}</span> : null}
                  <span className={"blinkdot " + dotState + " ib-dot"} />
                </button>
                {/* Miguel (2026-11-30 ~18:12 EST): los tres puntitos no
                    decían qué hay adentro — el botón ahora lleva engranaje
                    + la palabra Settings apilados, el mismo patrón
                    icono-sobre-rótulo del menú inferior de la app, para
                    que se sepa sin adivinar que ahí viven el vehículo y
                    los métodos de pago. Apilado y no en pastilla ancha
                    porque la pastilla, medida a 390–412px, aplastaba el
                    título Copiloto V7 y cortaba la fecha. Mismo onClick y
                    mismo lugar (el tercero de la fila); los otros dos
                    botones no se tocaron. */}
                <button type="button" className="dotsbtn" aria-label={tx("Settings")} title={tx("Settings")} onClick={() => patchUi({ settings: true })}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span>{tx("Settings")}</span>
                </button>
              </div>
            </header>
            {/* Conector de regreso al programa principal (Miguel,
                2026-11-29 ~19:27 EST): dentro del CRM la barra inferior
                de Copiloto está oculta por diseño y la ÚNICA salida era
                tocar el logo del encabezado — funciona, pero es
                invisible como control y el CRM se sentía una trampa.
                Esta pastilla con etiqueta vive bajo el encabezado en
                las SEIS pestañas del CRM y dispara el MISMO evento de
                salida que el logo (copiloto:exit-crm → el shell vuelve
                a TODAY con su barra principal visible). Estilo neutro
                del sistema a propósito: NO es un segundo amarillo de
                acción. La vista de carro (CURRENT TRIP) no pinta
                encabezado y conserva su propio botón EXIT. */}
            <div className="crmback">
              <button
                type="button"
                className="backbtn"
                aria-label={tx("Back to Copiloto")}
                title={tx("Back to Copiloto")}
                onClick={() => window.dispatchEvent(new CustomEvent("copiloto:exit-crm"))}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
                {tx("Copiloto")}
              </button>
            </div>
            <main>
              {/* §157 (Miguel, 2026-12-11: «en el Samsung no se
                  actualiza… mismo link»): si ESTE teléfono no está
                  trayendo la nube — sin sesión en este almacén, error
                  de lectura, o mensajes pendientes — se dice ARRIBA,
                  en todas las pestañas, con el botón que lo arregla.
                  Antes la copia local vieja se enseñaba en silencio y
                  el único aviso vivía escondido en Settings. */}
              {(() => {
                const banner = crmSyncBanner({
                  sessionResolved,
                  signedIn: !!session,
                  cloudError,
                  messagesPending: messagesPendingFlag,
                  cloudErrorKind,
                })
                if (!banner) return null
                return (
                  <div className="notebox syncbanner" role="alert" style={{ margin: "0 0 10px", border: "1.5px solid var(--due)" }}>
                    <b>{tx("This phone is not updating from the cloud.")}</b>
                    <div style={{ marginTop: 4 }}>{tx(banner.text)}</div>
                    {banner.kind === "signed-out" ? (
                      <button type="button" className="btn primary" style={{ marginTop: 8 }} onClick={() => patchUi({ settings: true, settingsCloud: true })}>
                        {tx("Sign in on this phone")}
                      </button>
                    ) : (
                      <button type="button" className="btn" style={{ marginTop: 8 }} disabled={cloudBusy} onClick={() => ctx.refreshCloud()}>
                        {cloudBusy ? tx("Refreshing…") : tx("Refresh from cloud")}
                      </button>
                    )}
                  </div>
                )
              })()}
              {tab === "today" && <HoyTab ctx={ctx} />}
              {tab === "clients" && <ClientesTab ctx={ctx} />}
              {tab === "reservations" && <ReservasTab ctx={ctx} />}
              {tab === "agenda" && <AgendaTab ctx={ctx} />}
              {tab === "messages" && <MensajesTab ctx={ctx} />}
              {tab === "charges" && <CobrosTab ctx={ctx} />}
              {!crmCloudConfigured() && (
                <p className="notebox" style={{ margin: "10px 0 0" }}>
                  {tx("CRM cloud: not configured in this build — records stay on this device.")}
                </p>
              )}
              <p className="foot">{locLineText(ctx)}</p>
            </main>
            <nav className="bottom" aria-label={tx("Sections")}>
              {/* §221: TODAY verdadero es el de finanzas junto a EARNINGS; esta pestaña CRM (viaje actual/próximos) se llama TRIPS — dos TODAY confundían a Miguel */}
              {navBtn("today", tx("TRIPS"))}
              {navBtn("clients", tx("CLIENTS"))}
              {navBtn("reservations", tx("BOOKINGS"))}
              {navBtn("agenda", tx("AGENDA"))}
              {navBtn("messages", tx("MESSAGES"))}
              {navBtn("charges", tx("CHARGES"))}
            </nav>
          </>
        )}
      </div>

      {/* Hojas — prioridad del prototipo: el cobro va encima de todo */}
      {ui.clientSel && (
        <div className="sheetwrap">
          <div className="sheet">
            <ClientDetail ctx={ctx} id={ui.clientSel} />
          </div>
        </div>
      )}
      {ui.resSel && (
        <div className="sheetwrap">
          <div className="sheet">
            <ReservationDetail ctx={ctx} id={ui.resSel} />
          </div>
        </div>
      )}
      {ui.receiptSel && <TripReceiptScreen ctx={ctx} id={ui.receiptSel} />}
      {ui.msgSel && <MessageDetailSheet ctx={ctx} />}
      <PickupPop ctx={ctx} />
      {ui.laneSheet && <LaneSheet ctx={ctx} go={(v) => { patchUi({ laneView: v }); goTab("messages") }} />}
      {ui.intake && <IntakeSheet ctx={ctx} />}
      {ui.broadcast && <BroadcastSheet ctx={ctx} />}
      {ui.blockForm && <BlockFormSheet ctx={ctx} />}
      {ui.clientForm && <ClientFormSheet ctx={ctx} />}
      {ui.resForm && <ReservationFormSheet ctx={ctx} />}
      {ui.settings && <SettingsSheet ctx={ctx} />}
      {ui.paySel && <PaySheet ctx={ctx} />}
      {toastState && (
        <div className="crmxtoast show" role="status">
          {toastState.msg}
        </div>
      )}
    </div>
  )
}

export default CRMScreen
