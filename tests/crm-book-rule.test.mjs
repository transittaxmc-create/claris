// REGLA DEL LIBRO (Miguel, 2026-12-08 06:36–06:38 EST): toda reserva
// que NO ha llegado al Libro se edita y se borra desde donde se vea;
// la que YA está en el Libro (marca real del sistema: paid === true,
// candado financiero de la migración 20261201172000) no se edita ni
// se borra — el original queda intacto y la corrección va por
// contra-asiento.
//
// Cadena que esta suite fija, con los módulos reales:
//   predicado (lib/crm/stage.ts) sobre el caso de aceptación #1 — el
//   viaje QA real de la nube (Completed, paid=false, client_id null,
//   saldo en cuentas por cobrar) → borrable; el de Mr. Shah
//   (Cancelled, paid=false) → borrable SOLO por la mano de Miguel;
//   cualquier reserva paid → intocable por esta vía.
//   Y el camino completo del borrado: quitar de la lista local +
//   tumba en borrados pendientes → mergeCloudList real con la nube
//   aún sirviendo la reserva → NO resucita.
//
// Ejecutar: npm run test:crm-book-rule
import test from "node:test"
import assert from "node:assert/strict"
import { isPostedReservation, canEditOrDeleteReservation, isClosedTrip } from "../lib/crm/stage.ts"
import { mergeCloudList } from "../lib/crm/merge.ts"

// La reserva QA tal como quedó verificada en la nube (2026-12-08):
// Completed, SIN cobrar, client_id NULL (huérfana), saldo OWES.
const QA_TRIP = {
  id: "c3276c8e-a749-43a3-8936-ebd210b46a21",
  clientId: "",
  passengerName: "QA Fresh Client 02",
  status: "Completed",
  paid: false,
  paidAt: "",
}
// La reserva de Mr. Shah tal como quedó verificada en la nube:
// Cancelled, SIN cobrar, client_id NULL. La regla le da el botón a
// Miguel; esta suite solo fija que el predicado no la trata como
// asentada — nadie la borra aquí.
const SHAH_TRIP = {
  id: "17559c60-d703-4722-b616-608a01e5758b",
  clientId: "",
  passengerName: "Mr. Shah",
  status: "Cancelled",
  paid: false,
  paidAt: "",
}
// Una reserva COBRADA: ya llegó al Libro (asiento asentado).
const PAID_TRIP = {
  id: "paid-0001",
  clientId: "client-1",
  passengerName: "Paid Client",
  status: "Completed",
  paid: true,
  paidAt: "2026-12-01",
}

test("aceptación #1: el viaje QA (Completed, sin cobrar, huérfano) NO está en el Libro y se puede borrar", () => {
  assert.equal(isClosedTrip(QA_TRIP.status), true)
  assert.equal(isPostedReservation(QA_TRIP), false)
  assert.equal(canEditOrDeleteReservation(QA_TRIP), true)
})

test("Mr. Shah (Cancelled, sin cobrar) tampoco está en el Libro: el botón es de Miguel", () => {
  assert.equal(isPostedReservation(SHAH_TRIP), false)
  assert.equal(canEditOrDeleteReservation(SHAH_TRIP), true)
})

test("una reserva cobrada SÍ está en el Libro: ni editar ni borrar directo", () => {
  assert.equal(isPostedReservation(PAID_TRIP), true)
  assert.equal(canEditOrDeleteReservation(PAID_TRIP), false)
})

test("abierta sin cobrar: editable/borrable; valores vacíos no cuentan como asentados", () => {
  assert.equal(canEditOrDeleteReservation({ status: "Requested", paid: false }), true)
  assert.equal(canEditOrDeleteReservation({ paid: undefined }), true)
  assert.equal(canEditOrDeleteReservation({ paid: null }), true)
  assert.equal(canEditOrDeleteReservation(undefined), true)
  assert.equal(canEditOrDeleteReservation(null), true)
  assert.equal(isPostedReservation({ paid: true }), true)
})

test("camino completo: borrar el viaje QA deja tumba y el pull NO lo resucita", () => {
  // Estado del teléfono tras el pull inicial: la reserva QA vive en
  // local y en el conjunto de sincronizados (vino de la nube).
  const localBefore = [QA_TRIP, SHAH_TRIP]
  const syncedBefore = new Set([QA_TRIP.id, SHAH_TRIP.id])

  // removeReservation (sin la guarda, porque no está asentada): sale
  // de la lista y su id entra en borrados pendientes (la tumba).
  const pendingDeletes = new Set()
  if (syncedBefore.has(QA_TRIP.id)) pendingDeletes.add(QA_TRIP.id)
  const localAfterDelete = localBefore.filter((r) => r.id !== QA_TRIP.id)
  assert.deepEqual(localAfterDelete.map((r) => r.id), [SHAH_TRIP.id])

  // La nube AÚN sirve la reserva (el borrado no se ha confirmado):
  // la fusión real con la tumba NO la resucita y conserva a Shah.
  const r1 = mergeCloudList({
    cloud: [QA_TRIP, SHAH_TRIP],
    local: localAfterDelete,
    syncedBefore,
    hydrated: true,
    pullOk: true,
    tombstoneIds: pendingDeletes,
  })
  assert.equal(r1.applied, true)
  assert.deepEqual(r1.merged.map((r) => r.id), [SHAH_TRIP.id])

  // La nube confirma el borrado (ya no la sirve): sigue sin aparecer
  // y Shah queda intacto.
  const r2 = mergeCloudList({
    cloud: [SHAH_TRIP],
    local: r1.merged,
    syncedBefore,
    hydrated: true,
    pullOk: true,
    tombstoneIds: pendingDeletes,
  })
  assert.deepEqual(r2.merged.map((r) => r.id), [SHAH_TRIP.id])
  assert.equal(r2.merged[0].passengerName, "Mr. Shah")
})
