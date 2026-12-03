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
import { clientByExactName, clientForMessage, namesClearlyDifferent } from "@/lib/crm/message-info"
import { messageToRow } from "@/lib/crm/crm-cloud"
import { queueApproval, resolveSendPhone } from "@/lib/crm/outbox"
import { confirmationSnapshot, confirmationStillValid, type ConfirmationBindingSnapshot } from "@/lib/crm/message-flow"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { isClosedTrip } from "@/lib/crm/stage"
import { planHistoryMerge } from "@/lib/crm/account-merge"
import { appendStageProofs, patchReopensTrip, proofStagesForPatch, removeStageProof } from "@/lib/crm/stage-proof"
import { crmCloudConfigured, crmSupabaseBrowser } from "@/lib/crm/supabase-browser"
import { loadHeaderPlace, refreshHeaderPlace, type HeaderPlace } from "@/components/copiloto/geo"
import { appendNote, detectNewTolls, formatTollNote } from "@/components/copiloto/toll-detect"
import { AgendaTab, BlockFormSheet } from "./crm/agenda"
import { SettingsSheet } from "./crm/ajustes"
import { AmaniFloat } from "./crm/amani"
import { ClientDetail, ClientFormSheet, ClientesTab } from "./crm/clientes"
import { CobrosTab } from "./crm/cobros"
import type { CrmCtx, CrmTab, GpsState, UiState } from "./crm/ctx"
import { initialUi } from "./crm/ctx"
import { CRM_CSS } from "./crm/crm-styles"
import { commitActFloor, digitsOf, nextActNumber, normalizeAccount, parseTimeParts, phoneKey, todayKey } from "./crm/helpers"
import { HoyTab, CarView, locLineText } from "./crm/hoy"
import { getLang, setLang as setLangStore, tx, type CrmLang } from "./crm/i18n"
import { BroadcastSheet, IntakeSheet, LaneSheet, MessageDetailSheet, MensajesTab, totalPending } from "./crm/mensajes"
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
const GROUPS_KEY = "claris_crm_groups_v1"
const BLOCKS_KEY = "claris_crm_blocks_v1"
const VEHICLE_KEY = "claris_crm_vehicle_v1"
const MSGLIGHT_KEY = "claris_crm_msglight_v1"
const APPROVAL_FAILURES_KEY = "claris_crm_approval_failures_v1"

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
  error?: string
}

export function CRMScreen({ openMessagesNonce = 0 }: { openMessagesNonce?: number }) {
  const [tab, setTab] = useState<CrmTab>("today")
  const [ui, setUi] = useState<UiState>(() => ({ ...initialUi(), calSel: todayKey() }))
  const [clients, setClients] = useState<Client[]>([])
  const [reservations, setReservations] = useState<CRMReservation[]>([])
  const [messages, setMessages] = useState<CRMMessage[]>([])
  // Confirmation resumes after an await; keep the authoritative in-memory
  // records available so it can reject edits made while the dialog is open.
  const clientsRef = useRef(clients)
  clientsRef.current = clients
  const messagesRef = useRef(messages)
  messagesRef.current = messages
  const [groups, setGroups] = useState<CrmGroup[]>([])
  const [blocks, setBlocks] = useState<CrmBlock[]>([])
  const [vehicle, setVehicle] = useState<Vehicle>(VEHICLE_DEFAULTS)
  const [ignoredMsgIds, setIgnoredMsgIds] = useState<Set<string>>(new Set())
  const [lang, setLangState] = useState<CrmLang>(() => getLang())
  const [session, setSession] = useState<Session | null>(null)
  const [cloudBusy, setCloudBusy] = useState(false)
  const [cloudError, setCloudError] = useState("")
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
  const [messageConfirmation, setMessageConfirmation] = useState<{ recipient: string; body: string } | null>(null)
  const messageConfirmationResolver = useRef<((confirmed: boolean) => void) | null>(null)
  const messageConfirmationBinding = useRef<ConfirmationBindingSnapshot | null>(null)
  /* Fallos de aprobación/encolado pendientes de revisión (PR #107,
     sección C): viven FUERA del registro sincronizado del mensaje,
     en su propia llave local, porque la revalidación contra la nube
     sobrescribe el mensaje local con la fila de la nube (que sigue
     "pending") y borraba el motivo del fallo en silencio — el síntoma
     exacto del QA autenticado del 2026-12-03. Este registro local no
     viaja a la nube y solo se apaga con una aprobación/encolado
     confirmado por el servidor o al borrar el mensaje. */
  const [approvalFailures, setApprovalFailures] = useState<Record<string, { reason: string; at: string; stage: "approval" | "queue" }>>(() =>
    readJSON<Record<string, { reason: string; at: string; stage: "approval" | "queue" }>>(APPROVAL_FAILURES_KEY, {}),
  )
  const noteApprovalFailure = useCallback((id: string, reason: string, stage: "approval" | "queue") => {
    setApprovalFailures((prev) => ({ ...prev, [id]: { reason, at: new Date().toISOString(), stage } }))
  }, [])
  const clearApprovalFailure = useCallback((id: string) => {
    setApprovalFailures((prev) => {
      if (!prev[id]) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])
  const approvalFailureFor = useCallback(
    (id: string) => approvalFailures[id] || null,
    [approvalFailures],
  )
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
  const pulledOk = useRef({ clients: false, reservations: false, messages: false })
  const emptyStreak = useRef({ clients: 0, reservations: 0, messages: 0 })
  // P0-04: ids con edición local aún no confirmada por la nube.
  const dirty = useRef({ clients: new Set<string>(), reservations: new Set<string>(), messages: new Set<string>() })
  // P1-04: claves de grupos/bloques tal como la nube los conoce.
  const cloudGroupKeys = useRef<Set<string> | null>(null)
  const cloudBlockKeys = useRef<Set<string> | null>(null)
  const extrasHydrated = useRef(false)
  const pullInFlight = useRef(false)
  const lastPullAt = useRef(0)
  const ownerId = session?.user?.id || ""

  const patchUi = useCallback((p: Partial<UiState>) => setUi((u) => ({ ...u, ...p })), [])
  const toast = useCallback((msg: string) => setToastState({ id: Date.now(), msg }), [])
  const confirmMessage = useCallback((recipient: string, body: string, binding?: { messageId: string }): Promise<boolean> => {
    const to = recipient.trim()
    const text = body.trim()
    if (!to || !text) { toast(tx("A recipient and complete message are required. Nothing was queued.")); return Promise.resolve(false) }
    if (messageConfirmationResolver.current) { toast(tx("Finish or cancel the open message confirmation first.")); return Promise.resolve(false) }
    // Sección D (PR #107): cuando la confirmación nace de un mensaje
    // existente, queda ligada a su ID + destinatario + texto exactos
    // con una foto del registro al abrir; el vigilante de abajo la
    // invalida si algo de eso cambia con el diálogo abierto.
    const bound = binding?.messageId ? messagesRef.current.find((x) => x.id === binding.messageId) : undefined
    messageConfirmationBinding.current = bound
      ? confirmationSnapshot({ messageId: bound.id, recipient: to, text, message: bound })
      : null
    return new Promise<boolean>((resolve) => { messageConfirmationResolver.current = resolve; setMessageConfirmation({ recipient: to, body: text }) })
  }, [toast])
  const resolveMessageConfirmation = useCallback((confirmed: boolean) => {
    const resolve = messageConfirmationResolver.current
    messageConfirmationResolver.current = null
    setMessageConfirmation(null)
    resolve?.(confirmed)
  }, [])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && messageConfirmationResolver.current) {
        event.preventDefault()
        resolveMessageConfirmation(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      const resolve = messageConfirmationResolver.current
      messageConfirmationResolver.current = null
      resolve?.(false)
    }
  }, [resolveMessageConfirmation])
  /* Vigilante de la confirmación ligada (sección D): mientras el
     diálogo está abierto, cualquier cambio del mensaje ligado — o del
     destinatario que se resuelve de su ficha — cancela la
     confirmación con el mismo aviso en móvil y en escritorio. Antes
     el diálogo era una foto fija: en escritorio se podía editar el
     borrador detrás y el CONFIRM seguía vivo con el texto viejo. */
  useEffect(() => {
    const snap = messageConfirmationBinding.current
    if (!snap || !messageConfirmation) return
    const current = messages.find((x) => x.id === snap.messageId)
    const currentRecipient = current ? resolveSendPhone(current, clients) : ""
    if (!confirmationStillValid(snap, current, currentRecipient)) {
      toast(tx("The message or recipient changed while confirmation was open. Nothing was queued; review and confirm again."))
      resolveMessageConfirmation(false)
    }
  }, [messages, clients, messageConfirmation, resolveMessageConfirmation, toast])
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
    setGroups(readJSON<CrmGroup[]>(GROUPS_KEY, []))
    setBlocks(readJSON<CrmBlock[]>(BLOCKS_KEY, []))
    setVehicle(vehicleWithDefaults(readJSON<Partial<Vehicle>>(VEHICLE_KEY, {})))
    setIgnoredMsgIds(new Set(readJSON<string[]>(MSGLIGHT_KEY, [])))
  }, [])


  /* ── Escritura local (solo tras hidratar) ────────────────────── */
  useEffect(() => { if (hydrated.current.clients) writeJSON(CLIENTS_KEY, clients) }, [clients])
  useEffect(() => { if (hydrated.current.reservations) writeJSON(RESERVATIONS_KEY, reservations) }, [reservations])
  useEffect(() => { if (hydrated.current.messages) writeJSON(MESSAGES_KEY, messages) }, [messages])
  useEffect(() => { writeJSON(APPROVAL_FAILURES_KEY, approvalFailures) }, [approvalFailures])
  useEffect(() => { writeJSON(GROUPS_KEY, groups) }, [groups])
  useEffect(() => { writeJSON(BLOCKS_KEY, blocks) }, [blocks])
  useEffect(() => { writeJSON(VEHICLE_KEY, vehicle) }, [vehicle])
  useEffect(() => { writeJSON(MSGLIGHT_KEY, [...ignoredMsgIds]) }, [ignoredMsgIds])

  /* ── Sesión ──────────────────────────────────────────────────── */
  useEffect(() => {
    const sb = crmSupabaseBrowser()
    if (!sb) return
    sb.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => {})
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => {
      setSession(s)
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
      const res = await fetch("/api/crm/state", { cache: "no-store" })
      const data = (await res.json().catch(() => ({}))) as CloudStateResponse
      if (!res.ok || !data.ok) throw new Error(data.error || "cloud read failed")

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
        setVehicle(vehicleWithDefaults(ext.vehicle as Partial<Vehicle>))
      }
      extrasHydrated.current = true
      setCloudError("")
    } catch {
      setCloudError(tx("Cloud sync problem — your records are safe on this device."))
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
      const snapshot = kind === "clients" ? clients : kind === "reservations" ? reservations : messages
      const snapshotJson = new Map(snapshot.map((x) => [x.id, JSON.stringify(x)]))
      const body: Record<string, unknown> = {}
      if (kind === "clients") {
        body.upsertClients = clients
        if (deletes.length) body.deleteClientIds = deletes
      } else if (kind === "reservations") {
        body.upsertReservations = reservations
        if (deletes.length) body.deleteReservationIds = deletes
      } else {
        body.upsertMessages = messages
        if (deletes.length) body.deleteMessageIds = deletes
      }
      try {
        const res = await fetch("/api/crm/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean
          written?: Record<string, string[]>
          deleted?: Record<string, string[]>
          tipPending?: boolean
          messagesPending?: boolean
        }
        if (!res.ok || !data.ok || (kind === "messages" && data.messagesPending)) throw new Error("push failed")
        const writtenIds = data.written?.[kind]
        const deletedIds = data.deleted?.[kind]
        // Sin confirmación por ids (ruta vieja) NO se marca nada: la
        // próxima lectura de la nube manda.
        if (Array.isArray(writtenIds)) {
          for (const id of writtenIds) {
            synced.current[kind].add(id)
            // P0-04: el id deja de estar sucio solo si el récord no
            // cambió desde la foto que se subió.
            const current = (kind === "clients" ? clients : kind === "reservations" ? reservations : messages).find((x) => x.id === id)
            if (current && JSON.stringify(current) === snapshotJson.get(id)) dirty.current[kind].delete(id)
          }
          writeJSON(kind === "clients" ? SYNCED_CLIENTS_KEY : kind === "reservations" ? SYNCED_RESERVATIONS_KEY : SYNCED_MESSAGES_KEY, [...synced.current[kind]])
        }
        if (Array.isArray(deletedIds)) {
          for (const id of deletedIds) pendingDeletes.current[kind].delete(id)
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
        setCloudError(tx("Cloud sync problem — your records are safe on this device."))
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
  // plaza entra UNA vez, en su propia línea de las notas (appendNote
  // de producción) y sumando a los peajes de esa reserva.
  const reservationsRef = useRef(reservations)
  reservationsRef.current = reservations
  useEffect(() => {
    if (gps.status !== "ready" || gps.lat == null || gps.lng == null) return
    const trip = reservationsRef.current.find(
      (r) => (r.stage === "enroute" || r.stage === "arrived" || r.stage === "onboard") && r.status !== "Completed" && r.status !== "Cancelled",
    )
    if (!trip) return
    const hits = detectNewTolls(gps.lat, gps.lng, gps.heading, new Set(trip.tollHits || []), new Date())
    if (!hits.length) return
    let notes = trip.notes || ""
    let tolls = Number(trip.tolls) || 0
    const hitIds = [...(trip.tollHits || [])]
    for (const plaza of hits) {
      const note = formatTollNote(plaza, new Date())
      notes = appendNote(notes, note.text)
      if (note.amount != null) tolls += note.amount
      hitIds.push(plaza.name)
      toast(`🧾 ${plaza.name}${note.amount != null ? " — $" + note.amount.toFixed(2) : ""}`)
    }
    setReservations((prev) => prev.map((r) => (r.id === trip.id ? { ...r, notes, tolls: Math.round(tolls * 100) / 100, tollHits: hitIds, updatedAt: new Date().toISOString() } : r)))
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

  const dueReminders = useMemo(() => {
    const out: { reservation: CRMReservation; kind: "day-before" | "two-hours" }[] = []
    const now = new Date()
    const today = todayKey(now)
    const tomorrow = todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
    for (const r of reservations) {
      if (r.status !== "Requested" && r.status !== "Confirmed") continue
      if (r.serviceDate === tomorrow) out.push({ reservation: r, kind: "day-before" })
      if (r.serviceDate === today && r.pickupTime) {
        const t = parseTimeParts(r.pickupTime)
        if (t) {
          const pickup = new Date(now.getFullYear(), now.getMonth(), now.getDate(), t.h, t.m)
          const diff = pickup.getTime() - now.getTime()
          if (diff > 0 && diff <= 2 * 3600e3) out.push({ reservation: r, kind: "two-hours" })
        }
      }
    }
    return out
  }, [reservations])

  useEffect(() => {
    if (!ready || !dueReminders.length || !("Notification" in window) || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return
    const KEY = "claris_crm_reminder_notices_v1"
    let seen: string[] = []
    try { seen = JSON.parse(localStorage.getItem(KEY) || "[]") } catch {}
    const fresh = dueReminders.filter((d) => !seen.includes(`${d.reservation.id}|${d.kind}|${d.reservation.serviceDate}`))
    if (!fresh.length) return
    navigator.serviceWorker.ready
      .then(async (registration) => {
        for (const d of fresh.slice(0, 3)) {
          await registration.showNotification(d.kind === "day-before" ? appL("CRM reminder — pickup tomorrow", "Recordatorio CRM — recogida mañana") : appL("CRM reminder — pickup in under 2 hours", "Recordatorio CRM — recogida en menos de 2 horas"), {
            body: `${d.reservation.passengerName} · ${d.reservation.serviceDate}${d.reservation.pickupTime ? " " + d.reservation.pickupTime : ""} · ${d.reservation.pickupAddress} → ${d.reservation.dropoffAddress}`,
            icon: "/icon.svg",
            badge: "/icon.svg",
            tag: `crm-reminder-${d.reservation.id}-${d.kind}`,
            data: { url: "/" },
          })
        }
        try { localStorage.setItem(KEY, JSON.stringify([...seen, ...fresh.map((d) => `${d.reservation.id}|${d.kind}|${d.reservation.serviceDate}`)])) } catch {}
      })
      .catch(() => {})
  }, [dueReminders, ready])

  /* ── Mutaciones ──────────────────────────────────────────────── */
  const saveClient = useCallback((c: Client) => {
    dirty.current.clients.add(c.id)
    setClients((prev) => (prev.some((x) => x.id === c.id) ? prev.map((x) => (x.id === c.id ? c : x)) : [...prev, c]))
  }, [])
  const saveReservation = useCallback((r: CRMReservation) => {
    dirty.current.reservations.add(r.id)
    setReservations((prev) => (prev.some((x) => x.id === r.id) ? prev.map((x) => (x.id === r.id ? r : x)) : [...prev, r]))
  }, [])
  const saveMessage = useCallback((m: CRMMessage) => {
    dirty.current.messages.add(m.id)
    setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? m : x)) : [...prev, m]))
  }, [])
  const updateReservation = useCallback((id: string, patch: Partial<CRMReservation>) => {
    dirty.current.reservations.add(id)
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
      for (const rid of plan.reservationIds) dirty.current.reservations.add(rid)
      for (const mid of plan.messageIds) dirty.current.messages.add(mid)
      setReservations((prev) => prev.map((r) => (resSet.has(r.id) ? { ...r, clientId: client.id, updatedAt: nowIso } : r)))
      setMessages((prev) => prev.map((m) => (msgSet.has(m.id) ? { ...m, clientId: client.id, updatedAt: nowIso } : m)))
      toast(`${tx("History linked to this account:")} ${plan.reservationIds.length} ${tx("trips")} · ${plan.messageIds.length} ${tx("messages")}`)
    },
    [reservations, messages, toast],
  )
  const removeClient = useCallback((id: string) => {
    if (synced.current.clients.has(id)) pendingDeletes.current.clients.add(id)
    dirty.current.clients.delete(id)
    setClients((prev) => prev.filter((c) => c.id !== id))
    // P2-20a: el confirm promete dejar reservas/mensajes "unlinked":
    // se limpia el clientId de verdad, no solo la ficha.
    setReservations((prev) => prev.map((r) => (r.clientId === id ? { ...r, clientId: "" } : r)))
    setMessages((prev) => prev.map((m) => (m.clientId === id ? { ...m, clientId: "" } : m)))
  }, [])
  const removeReservation = useCallback((id: string) => {
    dirty.current.reservations.delete(id)
    if (synced.current.reservations.has(id)) pendingDeletes.current.reservations.add(id)
    setReservations((prev) => prev.filter((r) => r.id !== id))
  }, [])
  const removeMessage = useCallback((id: string) => {
    const existing = messages.find((m) => m.id === id)
    const sendState = String(existing?.sendState || "").trim().toLowerCase()
    const messageStatus = String(existing?.status || "").trim().toLowerCase()
    if (sendState || messageStatus === "approved" || messageStatus === "sent") {
      toast("Approved or dispatched SMS records cannot be deleted.")
      return
    }
    dirty.current.messages.delete(id)
    if (synced.current.messages.has(id)) pendingDeletes.current.messages.add(id)
    clearApprovalFailure(id)
    setMessages((prev) => prev.filter((m) => m.id !== id))
  }, [messages, toast, clearApprovalFailure])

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
      const c = normalizeClient({ ...emptyClient(), name: name.trim() || phone.trim(), phone: phone.trim(), status: "Lead" })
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
      const recipient = resolveSendPhone(m, clients)
      const confirmedBody = reply.trim()
      if (["sms_transport", "wa_business_transport"].includes(m.lane)) {
        if (!recipient) {
          toast(tx("No valid recipient could be resolved. Nothing was queued."))
          return false
        }
        if (!confirmedBody || !await confirmMessage(recipient, confirmedBody, { messageId: m.id })) return false
        const latestMessage = messagesRef.current.find((candidate) => candidate.id === m.id)
        const latestRecipient = latestMessage
          ? resolveSendPhone(latestMessage, clientsRef.current)
          : ""
        if (
          !latestMessage ||
          latestMessage.status !== m.status ||
          latestMessage.sendState !== m.sendState ||
          latestMessage.fromPhone !== m.fromPhone ||
          latestMessage.body !== m.body ||
          latestMessage.clientId !== m.clientId ||
          latestRecipient !== recipient
        ) {
          toast(tx("The message or recipient changed while confirmation was open. Nothing was queued; review and confirm again."))
          return false
        }
        // La misma ligadura cubre el borrador: si el texto guardado
        // como borrador cambió mientras el diálogo estaba abierto (y
        // no es el propio texto confirmado aterrizando), la
        // confirmación ya no corresponde a lo que Miguel está viendo.
        const bindingSnap = messageConfirmationBinding.current
        if (bindingSnap && bindingSnap.messageId === m.id) {
          const draftNow = String(latestMessage.draftReply || "")
          if (draftNow !== bindingSnap.draftReply && draftNow.trim() !== confirmedBody) {
            toast(tx("The message or recipient changed while confirmation was open. Nothing was queued; review and confirm again."))
            return false
          }
        }
        m = latestMessage
      }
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
      const approved: CRMMessage = { ...m, draftReply: confirmedBody || reply, approvedReply: confirmedBody || reply, status: "approved", approvedAt: nowIso, sendState: "", sendError: "", updatedAt: nowIso }
      // Sección C (PR #107): la aprobación NO se pinta en local hasta
      // que el servidor la confirma (antes se guardaba "approved" de
      // forma optimista y la siguiente revalidación la revertía a
      // "pending" en silencio, borrando también el motivo del fallo).
      // El guardado local de `approved` ocurre más abajo, SOLO tras
      // el OK de la nube y de la ruta de aprobación.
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
        noteApprovalFailure(m.id, why, "approval")
        saveMessage({ ...m, draftReply: confirmedBody || reply, sendError: why, updatedAt: new Date().toISOString() })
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
          body: JSON.stringify({ messageId: m.id, reply: confirmedBody }),
        })
        const approvalData = (await approvalRes.json().catch(() => ({}))) as { ok?: boolean; approved?: boolean; error?: string; pgCode?: string }
        approvalSaved = !!approvalRes.ok && !!approvalData.ok && !!approvalData.approved
        if (!approvalSaved) {
          const detail = [approvalData.error, approvalData.pgCode].filter(Boolean).join(" · ")
          const why = detail
            ? tx("The reply could not be saved as an approval. No SMS was queued.") + " (" + detail + ")"
            : tx("The reply could not be saved as an approval. No SMS was queued; try again.")
          noteApprovalFailure(m.id, why, "approval")
          saveMessage({ ...m, draftReply: confirmedBody || reply, sendError: why, updatedAt: new Date().toISOString() })
          toast(why)
          return false
        }
      } catch {
        const why = tx("The reply could not be saved as an approval. No SMS was queued; try again.")
        noteApprovalFailure(m.id, why, "approval")
        saveMessage({ ...m, draftReply: confirmedBody || reply, sendError: why, updatedAt: new Date().toISOString() })
        toast(why)
        return false
      }
      // Recién aquí — nube y ruta de aprobación confirmaron — la
      // aprobación se pinta en local y se limpia el fallo registrado.
      clearApprovalFailure(m.id)
      saveMessage(approved)
      const { outcome, phone } = await queueApproval({
        message: m,
        clients,
        reply: confirmedBody,
        confirmedRecipient: recipient,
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
            body: JSON.stringify({ messageId: stamped.id, to: phone, text: confirmedBody }),
          })
          const queueData = (await queueRes.json().catch(() => ({}))) as { ok?: boolean }
          if (!queueRes.ok || !queueData.ok) throw new Error("queue transition failed")

          saveMessage({ ...stamped, sendState: "queued", sendError: "" })
          toast(tx("Approved — in the outbox. It sends from your phone; SMS does not confirm delivery."))
          return true
        } catch {
          const why = tx("Approval saved on this device, but the cloud did not confirm the outbox. Refresh and retry.")
          noteApprovalFailure(m.id, why, "queue")
          saveMessage({ ...stamped, sendState: "", sendError: why })
          toast(why)
          return false
        }
      }
      const why =
        outcome.kind === "no_phone"
          ? tx("No phone number for this message — the approval is saved, but the send can't be queued until the client has a phone on file.")
          : outcome.kind === "recipient_mismatch"
            ? tx("The recipient changed after confirmation. Nothing was queued; review and confirm again.")
            : outcome.kind === "empty_text"
              ? tx("The message text is empty. Nothing was queued.")
              : outcome.reason === "too_long"
            ? tx("The reply is too long to queue (1,600 characters max). The approval is saved; shorten it and approve again.")
            : outcome.reason === "bad_phone"
              ? tx("That phone number can't be dialed — the approval is saved. Fix the client's phone and approve again.")
              : tx("Could not queue the send. The approval is saved; try again.")
      noteApprovalFailure(m.id, why, "queue")
      saveMessage({ ...stamped, sendError: why })
      toast(why)
      return false
    },
    [saveMessage, toast, clients, confirmMessage, noteApprovalFailure, clearApprovalFailure],
  )

  const queueOutgoing = useCallback(
    (partial: Partial<CRMMessage>): CRMMessage => {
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
        void (async () => {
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
            const data = (await res.json().catch(() => ({}))) as { ok?: boolean }
            if (!res.ok || !data.ok) throw new Error("queue failed")
            clearApprovalFailure(m.id)
            saveMessage({ ...m, sendState: "queued", sendError: "", updatedAt: new Date().toISOString() })
          } catch {
            const why = tx("Could not enter the outbox — tap to retry from Messages.")
            noteApprovalFailure(m.id, why, "queue")
            saveMessage({ ...m, sendState: "failed", sendError: why, updatedAt: new Date().toISOString() })
          }
        })()
      } else {
        const why = tx(!to ? "No valid recipient phone number." : "Message text is empty.")
        noteApprovalFailure(m.id, why, "queue")
        saveMessage({
          ...m,
          sendState: "failed",
          sendError: why,
          updatedAt: new Date().toISOString(),
        })
      }
      return m
    },
    [saveMessage, noteApprovalFailure, clearApprovalFailure],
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
  // CANDADO DEL VIAJE TERMINADO (regla de Miguel, 2026-12-01
  // ~18:16 EST): una reserva Completed/Cancelled NO se abre por
  // ningún camino — ni desde Reservas, Hoy, Agenda, Clientes,
  // Cobros o Mensajes. Sin abrirla no hay navegación del viaje ni
  // mensajes desde él; las correcciones se hacen desde la cuenta
  // del cliente. Este es el ÚNICO sitio que fija ui.resSel, así que
  // el candado aquí cubre todas las entradas; TripDetailScreen
  // trae además su propia guarda para el viaje que se termina con
  // el detalle ya abierto.
  const openReservation = useCallback(
    (id: string, from: CrmTab) => {
      const r = reservations.find((x) => x.id === id)
      if (r && isClosedTrip(r.status)) {
        toast(tx("Trip closed — a finished trip can't be opened or messaged. Corrections are made from the client's account."))
        return
      }
      patchUi({ resSel: id, retTab: from, msgSel: null })
    },
    [patchUi, reservations, toast],
  )
  const openMessage = useCallback((id: string) => patchUi({ msgSel: id }), [patchUi])
  const openReservationForm = useCallback(
    (opts: { id?: string; clientId?: string; prefill?: Partial<CRMReservation> }) => {
      patchUi({
        resForm: opts.id || "new",
        resFormClientId: opts.clientId || "",
        resPrefill: opts.prefill || null,
        resFromMessage: "",
      })
    },
    [patchUi],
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
    cloudBusy, cloudError, messagesPending: messagesPendingFlag,
    signIn, signOut,
    refreshCloud: () => { lastPullAt.current = 0; void pullFromCloud() },
    gps, place,
    tab, goTab, ui, patchUi, toast,
    saveClient, removeClient, assignAccountNumber, mergeClientHistory,
    findClient: (id) => clients.find((c) => c.id === id),
    findOrCreateClient,
    saveReservation, removeReservation, updateReservation,
    saveMessage, removeMessage, approveMessage, confirmMessage, queueOutgoing, approvalFailureFor,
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
              {navBtn("today", tx("TODAY"))}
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
      {ui.laneSheet && <LaneSheet ctx={ctx} go={(v) => { patchUi({ laneView: v }); goTab("messages") }} />}
      {ui.intake && <IntakeSheet ctx={ctx} />}
      {ui.broadcast && <BroadcastSheet ctx={ctx} />}
      {ui.blockForm && <BlockFormSheet ctx={ctx} />}
      {ui.clientForm && <ClientFormSheet ctx={ctx} />}
      {ui.resForm && <ReservationFormSheet ctx={ctx} />}
      {ui.settings && <SettingsSheet ctx={ctx} />}
      {ui.paySel && <PaySheet ctx={ctx} />}
      {messageConfirmation && (
        <div className="sheetwrap" role="dialog" aria-modal="true" aria-label={tx("Confirm customer message")} style={{ zIndex: 10000 }} onClick={(event) => { if (event.target === event.currentTarget) resolveMessageConfirmation(false) }}>
          <div className="sheet" style={{ maxWidth: 560, width: "min(560px, calc(100% - 24px))", maxHeight: "85vh", overflow: "auto" }}>
            <div className="sheet-h"><b>{tx("CONFIRM CUSTOMER MESSAGE")}</b><button type="button" className="x" aria-label={tx("Close")} onClick={() => resolveMessageConfirmation(false)}>✕</button></div>
            <div className="fld"><label>{tx("Recipient")}</label><div style={{ fontWeight: 800, overflowWrap: "anywhere" }}>{messageConfirmation.recipient}</div></div>
            <div className="fld"><label>{tx("Complete message")}</label><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", lineHeight: 1.45, maxHeight: "42vh", overflow: "auto", margin: 0, padding: 12, border: "1px solid var(--line)", borderRadius: 10 }}>{messageConfirmation.body}</pre></div>
            <p className="notebox">{tx("Nothing is queued or sent unless you press Confirm. Cancel or close this screen to send nothing.")}</p>
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => resolveMessageConfirmation(false)}>{tx("CANCEL — SEND NOTHING")}</button>
              <button type="button" className="btn primary" onClick={() => resolveMessageConfirmation(true)}>{tx("CONFIRM MESSAGE")}</button>
            </div>
          </div>
        </div>
      )}
      {toastState && (
        <div className="crmxtoast show" role="status">
          {toastState.msg}
        </div>
      )}
    </div>
  )
}

export default CRMScreen
