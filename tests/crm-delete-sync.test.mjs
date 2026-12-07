// CRM DELETE SYNC — defecto reportado por Miguel el 2026-12-05:
// en la vista de un mensaje del CRM pulsaba Delete, confirmaba
// "Delete this message here AND in the cloud?" y el mensaje NO se iba
// ni del teléfono ni de la nube.
//
// Cadena del defecto (verificada contra la nube viva ese día):
//  1. Las columnas de procedencia del escáner (source_type y cía.) solo
//     existen en una PROPUESTA de migración del 2026-11-29 nunca
//     aplicada: la tabla viva crm_messages no las tiene (la nube
//     responde 42703 / PGRST204). Un solo mensaje de escáner en la
//     lista del teléfono hacía fallar su upsert en CADA push.
//  2. En la ruta, subidas y borrados de mensajes compartían un try: el
//     fallo de la subida abortaba el bloque y el DELETE jamás corría.
//  3. En la pantalla, la respuesta con messagesPending se descartaba
//     ENTERA (throw antes de mirar `deleted`): ni un borrado confirmado
//     se retiraba de los pendientes.
//  4. Los borrados pendientes vivían solo en memoria y la fusión del
//     pull no los conocía: el pull de los 15 s RESUCITABA el mensaje
//     en pantalla mientras su borrado no se confirmaba, y si la app se
//     cerraba antes de confirmar, el pendiente se perdía para siempre.
//
// Esta suite fija las cuatro piezas del arreglo con los módulos y
// archivos reales. Ejecutar: npm run test:crm-delete
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { mergeCloudList } from "../lib/crm/merge.ts"

const stateRoute = readFileSync(new URL("../app/api/crm/state/route.ts", import.meta.url), "utf8")
const crmScreen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")

const A = { id: "msg-a" }
const B = { id: "msg-b" }

test("merge: a tombstoned cloud record is NOT resurrected by a pull", () => {
  const r = mergeCloudList({
    cloud: [A, B],
    local: [B],
    syncedBefore: new Set(["msg-a", "msg-b"]),
    hydrated: true,
    pullOk: true,
    tombstoneIds: new Set(["msg-a"]),
  })
  assert.equal(r.applied, true)
  assert.deepEqual(r.merged.map((x) => x.id), ["msg-b"])
})

test("merge: without the tombstone the same pull DOES bring the record back (the old behavior)", () => {
  const r = mergeCloudList({
    cloud: [A, B],
    local: [B],
    syncedBefore: new Set(["msg-a", "msg-b"]),
    hydrated: true,
    pullOk: true,
  })
  assert.deepEqual(r.merged.map((x) => x.id), ["msg-a", "msg-b"])
})

test("merge: deleting the only cloud record leaves an empty list, not a resurrection", () => {
  const r = mergeCloudList({
    cloud: [A],
    local: [],
    syncedBefore: new Set(["msg-a"]),
    hydrated: true,
    pullOk: true,
    tombstoneIds: new Set(["msg-a"]),
  })
  assert.deepEqual(r.merged, [])
})

test("merge: a tombstone for another id does not hide records the user kept", () => {
  const r = mergeCloudList({
    cloud: [A, B],
    local: [A, B],
    syncedBefore: new Set(["msg-a", "msg-b"]),
    hydrated: true,
    pullOk: true,
    tombstoneIds: new Set(["msg-zzz"]),
  })
  assert.deepEqual(r.merged.map((x) => x.id), ["msg-a", "msg-b"])
})

test("route: message deletes run in their OWN try, apart from the upserts", () => {
  assert.match(stateRoute, /Borrados de mensajes: try PROPIO/)
  const upsertCatch = stateRoute.indexOf("messagesPending = true")
  const deleteTry = stateRoute.indexOf("Borrados de mensajes: try PROPIO")
  const deleteBlock = stateRoute.indexOf("body.deleteMessageIds")
  assert.ok(upsertCatch > 0 && deleteTry > upsertCatch && deleteBlock > deleteTry)
})

test("route: a scanner upsert rejected for missing provenance columns is retried without them", () => {
  assert.match(stateRoute, /baseScannerRows/)
  assert.match(stateRoute, /source_type: _st/)
  assert.match(stateRoute, /scan_attempt_key: _sak/)
  assert.match(stateRoute, /upsert\(baseScannerRows, \{ onConflict: "id" \}\)/)
  // The dispatch-state stripping still applies to scanner rows first.
  assert.match(stateRoute, /safeScannerRows = scannerRows\.map\(\(row\) => withoutDispatchState\(row\)\)/)
})

test("route: the outbox protection for dispatched records is unchanged", () => {
  assert.match(stateRoute, /outbox_messages_cannot_be_deleted/)
  assert.match(stateRoute, /\.or\("send_state\.is\.null,send_state\.eq\."\)/)
  assert.match(stateRoute, /\.not\("status", "in", "\(approved,sent\)"\)/)
})

test("screen: the pull passes the pending deletes as tombstones to the merge", () => {
  assert.match(crmScreen, /tombstoneIds: pendingDeletes\.current\[kind\]/)
})

test("screen: pending deletes are persisted on the device and reloaded at startup", () => {
  assert.match(crmScreen, /PENDING_DELETES_MESSAGES_KEY = "claris_crm_pending_deletes_messages_v1"/)
  assert.match(crmScreen, /pendingDeletes\.current\.messages = readSynced\(PENDING_DELETES_MESSAGES_KEY\)/)
  assert.match(crmScreen, /persistPendingDeletes\("messages"\)/)
})

test("screen: a cloud-confirmed delete is retired even when message writes stay pending", () => {
  const confirmed = crmScreen.indexOf("Borrados confirmados: se retiran de los pendientes SIEMPRE")
  const pendingThrow = crmScreen.indexOf('data.messagesPending) throw new Error("push failed")')
  assert.ok(confirmed > 0 && pendingThrow > confirmed)
})
