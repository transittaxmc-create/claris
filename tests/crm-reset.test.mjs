// CRM RESET TOTAL — orden de Miguel, 2026-12-08 00:15 EST: el botón
// «RESET EVERYTHING FROM SCRATCH (ALL)» deja el CRM en cero en la NUBE
// y en el TELÉFONO, con UNA excepción: Mr. Shah (ACT-0-100), su ficha,
// sus reservaciones y sus mensajes.
//
// Cadena que esta suite fija, con los módulos reales:
//   plan (identidad Shah por accountNumber, no por nombre) → borrados
//   por /api/crm/state con confirmación por id (fake que espeja la
//   semántica de la ruta, incluido el 409 de outbox protegido) →
//   barrido total del teléfono → resto local (solo Shah + tombstones)
//   → pull con mergeCloudList real: NADA resucita.
//
// Ejecutar: npm run test:crm-reset
import test from "node:test"
import assert from "node:assert/strict"
import {
  planCrmReset,
  executeCrmCloudReset,
  writeCrmResetRemainder,
  readCrmRegistries,
  CRM_CLIENTS_KEY,
  CRM_RESERVATIONS_KEY,
  CRM_MESSAGES_KEY,
  CRM_SYNCED_CLIENTS_KEY,
  CRM_SYNCED_RESERVATIONS_KEY,
  CRM_SYNCED_MESSAGES_KEY,
  CRM_PENDING_DELETES_CLIENTS_KEY,
  CRM_PENDING_DELETES_RESERVATIONS_KEY,
  CRM_PENDING_DELETES_MESSAGES_KEY,
  CRM_GROUPS_KEY,
  CRM_BLOCKS_KEY,
} from "../lib/crm/crm-reset.ts"
import { mergeCloudList } from "../lib/crm/merge.ts"

/* ── Storage falso (Map) ─────────────────────────────────────────── */
function fakeStorage() {
  const map = new Map()
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  }
}

/* ── Nube falsa: espeja la semántica de POST /api/crm/state ──────── */
function fakeCloud(seed) {
  const db = {
    clients: new Map(seed.clients.map((r) => [r.id, r])),
    reservations: new Map(seed.reservations.map((r) => [r.id, r])),
    messages: new Map(seed.messages.map((r) => [r.id, r])),
    groups: new Set(seed.groups || []),
    blocks: new Set(seed.blocks || []),
  }
  const fetchFn = async (_url, init) => {
    const body = JSON.parse(init.body)
    const deleted = { clients: [], reservations: [], messages: [] }
    if (body.deleteClientIds) {
      for (const id of body.deleteClientIds) db.clients.delete(id)
      deleted.clients = [...body.deleteClientIds]
    }
    if (body.deleteReservationIds) {
      for (const id of body.deleteReservationIds) db.reservations.delete(id)
      deleted.reservations = [...body.deleteReservationIds]
    }
    if (body.deleteMessageIds) {
      const ids = [...new Set(body.deleteMessageIds)]
      const protectedRows = ids
        .map((id) => db.messages.get(id))
        .filter((m) => m && String(m.send_state || "") !== "")
      if (protectedRows.length) {
        return {
          ok: false,
          json: async () => ({ ok: false, error: "outbox_messages_cannot_be_deleted", protectedMessageIds: protectedRows.map((r) => r.id) }),
        }
      }
      for (const id of ids) {
        const m = db.messages.get(id)
        if (m && String(m.send_state || "") === "" && !["approved", "sent"].includes(String(m.status || ""))) {
          db.messages.delete(id)
          deleted.messages.push(id)
        }
      }
    }
    if (body.deleteGroupKeys) for (const k of body.deleteGroupKeys) db.groups.delete(k)
    if (body.deleteBlockKeys) for (const k of body.deleteBlockKeys) db.blocks.delete(k)
    return { ok: true, json: async () => ({ ok: true, deleted, extrasPending: false }) }
  }
  return { db, fetchFn }
}

/* ── Siembra: ejemplos QA + Shah + un protegido + un local-only ──── */
const SHAH = { id: "shah1", name: "Mr. Shah", accountNumber: "ACT-0-100" }
const QA = { id: "qa1", name: "QA Fresh Client 02", accountNumber: "ACT-0-101" }
const LOCAL_ONLY = { id: "loc1", name: "Never Synced", accountNumber: "" }
const R_SHAH = { id: "r-shah", clientId: "shah1", serviceDate: "2026-12-11", status: "Confirmed" }
const R_QA = { id: "r-qa", clientId: "qa1", serviceDate: "2026-12-06", status: "Completed" }
const R_FREE = { id: "r-free", clientId: "", serviceDate: "2026-11-29", status: "Cancelled" }
const M_SHAH = { id: "m-shah", clientId: "shah1", status: "pending", sendState: "" }
const M_QA = { id: "m-qa", clientId: "qa1", status: "pending", sendState: "" }
const M_TEST = { id: "m-test", clientId: "", status: "pending", sendState: "" }
const M_SENT = { id: "m-sent", clientId: "qa1", status: "sent", sendState: "sent" }

function seedStorage(storage) {
  const put = (k, v) => storage.setItem(k, JSON.stringify(v))
  put(CRM_CLIENTS_KEY, [SHAH, QA, LOCAL_ONLY])
  put(CRM_RESERVATIONS_KEY, [R_SHAH, R_QA, R_FREE])
  put(CRM_MESSAGES_KEY, [M_SHAH, M_QA, M_TEST, M_SENT])
  put(CRM_SYNCED_CLIENTS_KEY, ["shah1", "qa1"])
  put(CRM_SYNCED_RESERVATIONS_KEY, ["r-shah", "r-qa", "r-free"])
  put(CRM_SYNCED_MESSAGES_KEY, ["m-shah", "m-qa", "m-test", "m-sent", "m-old"])
  // Tombstone previo de un récord ya fuera de la copia local: no se pierde.
  put(CRM_PENDING_DELETES_CLIENTS_KEY, [])
  put(CRM_PENDING_DELETES_RESERVATIONS_KEY, [])
  put(CRM_PENDING_DELETES_MESSAGES_KEY, ["m-old"])
  put(CRM_GROUPS_KEY, [{ groupId: "g1" }])
  put(CRM_BLOCKS_KEY, [{ id: "b1" }])
}

function seedCloud() {
  return fakeCloud({
    clients: [SHAH, QA],
    reservations: [R_SHAH, R_QA, R_FREE],
    messages: [
      { ...M_SHAH, send_state: "" },
      { ...M_QA, send_state: "" },
      { ...M_TEST, send_state: "" },
      { ...M_SENT, send_state: "sent" },
    ],
    groups: ["g1"],
    blocks: ["b1"],
  })
}

function wipeAll(storage) {
  // Espejo del barrido de clearAllData: fuera toda clave claris_*.
  for (const k of [...storage.map.keys()]) if (k.startsWith("claris_")) storage.removeItem(k)
}

function pullMerged(storage, cloudRows, kind) {
  const localKey = kind === "clients" ? CRM_CLIENTS_KEY : kind === "reservations" ? CRM_RESERVATIONS_KEY : CRM_MESSAGES_KEY
  const syncedKey = kind === "clients" ? CRM_SYNCED_CLIENTS_KEY : kind === "reservations" ? CRM_SYNCED_RESERVATIONS_KEY : CRM_SYNCED_MESSAGES_KEY
  const pendKey = kind === "clients" ? CRM_PENDING_DELETES_CLIENTS_KEY : kind === "reservations" ? CRM_PENDING_DELETES_RESERVATIONS_KEY : CRM_PENDING_DELETES_MESSAGES_KEY
  const local = JSON.parse(storage.getItem(localKey) || "[]")
  const syncedBefore = new Set(JSON.parse(storage.getItem(syncedKey) || "[]"))
  const tombstoneIds = new Set(JSON.parse(storage.getItem(pendKey) || "[]"))
  return mergeCloudList({ cloud: cloudRows, local, syncedBefore, hydrated: true, pullOk: true, tombstoneIds })
}

test("plan: Shah por identidad ACT-0-100; conteos y protegidos correctos", () => {
  const storage = fakeStorage()
  seedStorage(storage)
  const plan = planCrmReset(storage)
  assert.equal(plan.shah?.id, "shah1")
  assert.deepEqual(plan.deleteIds.clients, ["qa1"]) // loc1 nunca se sincronizó: no va a la nube
  assert.deepEqual(plan.deleteIds.reservations, ["r-qa", "r-free"])
  assert.deepEqual(plan.deleteIds.messages, ["m-qa", "m-test"])
  assert.deepEqual(plan.protectedMessageIds, ["m-sent"])
  assert.deepEqual(plan.groupKeys, ["g1"])
  assert.deepEqual(plan.blockIds, ["b1"])
  assert.equal(plan.counts.clients, 1)
  assert.equal(plan.counts.reservations, 2)
  assert.equal(plan.counts.messages, 2)
  assert.equal(plan.counts.protectedMessages, 1)
  assert.equal(plan.counts.keepReservations, 1)
  assert.equal(plan.counts.keepMessages, 1)
  assert.deepEqual(plan.keep.clients.map((c) => c.id), ["shah1"])
  assert.deepEqual(plan.keep.reservations.map((r) => r.id), ["r-shah"])
  assert.deepEqual(plan.keep.messages.map((m) => m.id), ["m-shah"])
})

test("camino entero: reset → nube y teléfono en cero, Shah intacto, nada resucita", async () => {
  const storage = fakeStorage()
  seedStorage(storage)
  const { db, fetchFn } = seedCloud()

  const plan = planCrmReset(storage)
  const registries = readCrmRegistries(storage)
  const cloud = await executeCrmCloudReset(plan, fetchFn)
  assert.deepEqual(cloud.unconfirmed, { clients: [], reservations: [], messages: [] })

  // La nube: solo Shah (+ el protegido de outbox, que la ruta no borra).
  assert.deepEqual([...db.clients.keys()], ["shah1"])
  assert.deepEqual([...db.reservations.keys()], ["r-shah"])
  assert.deepEqual([...db.messages.keys()].sort(), ["m-sent", "m-shah"])
  assert.equal(db.groups.size, 0)
  assert.equal(db.blocks.size, 0)

  wipeAll(storage)
  writeCrmResetRemainder(storage, plan, cloud, registries.pending, registries.synced)

  // El teléfono: solo Shah; tombstones = protegido + el previo.
  const localClients = JSON.parse(storage.getItem(CRM_CLIENTS_KEY))
  const localRes = JSON.parse(storage.getItem(CRM_RESERVATIONS_KEY))
  const localMsgs = JSON.parse(storage.getItem(CRM_MESSAGES_KEY))
  assert.deepEqual(localClients.map((c) => c.id), ["shah1"])
  assert.deepEqual(localRes.map((r) => r.id), ["r-shah"])
  assert.deepEqual(localMsgs.map((m) => m.id), ["m-shah"])
  assert.deepEqual(JSON.parse(storage.getItem(CRM_SYNCED_CLIENTS_KEY)), ["shah1"])
  assert.deepEqual(JSON.parse(storage.getItem(CRM_PENDING_DELETES_MESSAGES_KEY)).sort(), ["m-old", "m-sent"])
  assert.deepEqual(JSON.parse(storage.getItem(CRM_GROUPS_KEY)), [])
  assert.deepEqual(JSON.parse(storage.getItem(CRM_BLOCKS_KEY)), [])

  // Reabrir y sincronizar: el pull NO resucita nada (el protegido de la
  // nube queda fuera por su tombstone; el resto ya no existe en la nube).
  const mergedClients = pullMerged(storage, [...db.clients.values()], "clients")
  const mergedRes = pullMerged(storage, [...db.reservations.values()], "reservations")
  const mergedMsgs = pullMerged(storage, [...db.messages.values()].map((m) => ({ ...m, sendState: m.send_state })), "messages")
  assert.deepEqual(mergedClients.merged.map((c) => c.id), ["shah1"])
  assert.deepEqual(mergedRes.merged.map((r) => r.id), ["r-shah"])
  assert.deepEqual(mergedMsgs.merged.map((m) => m.id), ["m-shah"])
})

test("nube caída: todo queda tombstone, el teléfono en cero y nada resucita", async () => {
  const storage = fakeStorage()
  seedStorage(storage)
  const { db } = seedCloud()
  const deadFetch = async () => {
    throw new Error("network down")
  }
  const plan = planCrmReset(storage)
  const registries = readCrmRegistries(storage)
  const cloud = await executeCrmCloudReset(plan, deadFetch)
  assert.deepEqual(cloud.confirmed, { clients: [], reservations: [], messages: [] })
  assert.deepEqual(cloud.unconfirmed.clients, ["qa1"])
  assert.deepEqual(cloud.unconfirmed.reservations, ["r-qa", "r-free"])
  assert.deepEqual(cloud.unconfirmed.messages, ["m-qa", "m-test"])

  wipeAll(storage)
  writeCrmResetRemainder(storage, plan, cloud, registries.pending, registries.synced)

  // La nube sigue llena, pero el pull con tombstones deja solo a Shah.
  const mergedClients = pullMerged(storage, [...db.clients.values()], "clients")
  const mergedRes = pullMerged(storage, [...db.reservations.values()], "reservations")
  const mergedMsgs = pullMerged(storage, [...db.messages.values()].map((m) => ({ ...m, sendState: m.send_state })), "messages")
  assert.deepEqual(mergedClients.merged.map((c) => c.id), ["shah1"])
  assert.deepEqual(mergedRes.merged.map((r) => r.id), ["r-shah"])
  assert.deepEqual(mergedMsgs.merged.map((m) => m.id), ["m-shah"])
})

test("sin Shah en el teléfono: no se conserva nada y no se inventa la excepción", () => {
  const storage = fakeStorage()
  const put = (k, v) => storage.setItem(k, JSON.stringify(v))
  put(CRM_CLIENTS_KEY, [QA])
  put(CRM_RESERVATIONS_KEY, [R_QA])
  put(CRM_MESSAGES_KEY, [M_QA])
  put(CRM_SYNCED_CLIENTS_KEY, ["qa1"])
  put(CRM_SYNCED_RESERVATIONS_KEY, ["r-qa"])
  put(CRM_SYNCED_MESSAGES_KEY, ["m-qa"])
  const plan = planCrmReset(storage)
  assert.equal(plan.shah, null)
  assert.deepEqual(plan.keep.clients, [])
  assert.deepEqual(plan.deleteIds.clients, ["qa1"])
  assert.deepEqual(plan.deleteIds.reservations, ["r-qa"])
  assert.deepEqual(plan.deleteIds.messages, ["m-qa"])
})
