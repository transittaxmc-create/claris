/** §157 — Miguel, 2026-12-11 ~05:53 EST: «en el Samsung no se
 *  actualiza… usando el iPhone, lo que se supone que está en
 *  Supabase, tan pronto prenda el Samsung se actualiza en el Samsung,
 *  pero parece que las cosas no se actualizaron, even estoy usando
 *  el mismo link».
 *
 *  Origen: todo lo de nube exige la sesión de Supabase EN ESE
 *  teléfono/almacén; sin sesión la app enseñaba la copia local vieja
 *  en silencio. Y el push de colección completa podía pisar la
 *  edición más nueva del otro teléfono (el servidor no comparaba
 *  updated_at). Estas pruebas fijan: aviso visible cuando no
 *  actualiza, guarda anti-pisada, y el ciclo completo — cambio
 *  guardado en la nube (iPhone) → abrir en otro teléfono con copia
 *  vieja (Samsung) → el cambio aparece y la copia vieja no pisa. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { crmSyncBanner, dataSyncNoteText, isStaleUpsert, partitionUpserts } from "../lib/crm/sync-state.ts"
import { mergeCloudList } from "../lib/crm/merge.ts"
import { mergeFinance, mergeTrips } from "../lib/sync.ts"

let n = 0
const eq = (a: unknown, b: unknown, label: string) => { assert.deepEqual(a, b, label); n++ }
const ok = (v: unknown, label: string) => { assert.ok(v, label); n++ }

// 1. Sin sesión en este teléfono: aviso visible, no silencio.
const signedOut = crmSyncBanner({ sessionResolved: true, signedIn: false, cloudError: "", messagesPending: false })
eq(signedOut?.kind, "signed-out", "sin sesión avisa")
ok(signedOut?.text.includes("does NOT update"), "dice que no actualiza")

// 2. Antes de saber si hay sesión: sin aviso (nada de parpadeo).
eq(crmSyncBanner({ sessionResolved: false, signedIn: false, cloudError: "", messagesPending: false }), null, "sin resolver, silencio")

// 3. Con sesión y sin error: ningún aviso (la pantalla de siempre).
eq(crmSyncBanner({ sessionResolved: true, signedIn: true, cloudError: "", messagesPending: false }), null, "al día, sin aviso")

// 4. Con sesión pero la lectura falló: aviso con el error.
eq(
  crmSyncBanner({ sessionResolved: true, signedIn: true, cloudError: "Cloud sync problem", messagesPending: false })?.kind,
  "error",
  "error de nube avisa",
)

// 5. Mensajes pendientes con el resto bien: aviso propio.
eq(
  crmSyncBanner({ sessionResolved: true, signedIn: true, cloudError: "", messagesPending: true })?.kind,
  "messages-pending",
  "mensajes pendientes avisa",
)

// 6. Guarda anti-pisada: la nube más nueva manda; la copia vieja no escribe.
eq(isStaleUpsert("2026-12-11T10:00:00Z", "2026-12-11T09:00:00Z"), true, "viejo no pisa")
eq(isStaleUpsert("2026-12-11T09:00:00Z", "2026-12-11T10:00:00Z"), false, "nuevo sí escribe")
eq(isStaleUpsert("2026-12-11T10:00:00Z", "2026-12-11T10:00:00Z"), false, "igual escribe (misma versión)")
eq(isStaleUpsert(null, "2026-12-11T10:00:00Z"), false, "sin fila en nube escribe")
eq(isStaleUpsert("2026-12-11T10:00:00Z", undefined), false, "copia vieja sin fecha escribe (compatibilidad)")

const part = partitionUpserts(
  [
    { id: "a", updatedAt: "2026-12-11T09:00:00Z" },
    { id: "b", updatedAt: "2026-12-11T11:00:00Z" },
    { id: "c" },
  ],
  new Map([["a", "2026-12-11T10:00:00Z"], ["b", "2026-12-11T10:00:00Z"]]),
)
eq(part.write.map((x) => x.id), ["b", "c"], "escribe lo nuevo y lo sin fecha")
eq(part.skippedStale.map((x) => x.id), ["a"], "salta lo viejo")

// 7. CICLO COMPLETO CRM: el iPhone guardó en la nube (mensaje nuevo +
//    reserva editada); el Samsung abre con su copia vieja. Al bajar,
//    el cambio aparece tal cual y lo viejo no revive.
const cloudMessages = [
  { id: "m-new", body: "See you at 10:30", updatedAt: "2026-12-11T10:30:00Z" },
  { id: "m-old", body: "Confirmed by Miguel", updatedAt: "2026-12-11T10:00:00Z" },
]
const samsungMessages = [
  { id: "m-old", body: "pending", updatedAt: "2026-12-10T15:08:00Z" },
]
const mergedMsg = mergeCloudList({
  cloud: cloudMessages,
  local: samsungMessages,
  syncedBefore: new Set(["m-old"]),
  hydrated: true,
  pullOk: true,
})
eq(mergedMsg.applied, true, "fusión aplicada")
eq(mergedMsg.merged.map((m) => m.id).sort(), ["m-new", "m-old"], "el mensaje del iPhone aparece en el Samsung")
eq(mergedMsg.merged.find((m) => m.id === "m-old")?.body, "Confirmed by Miguel", "la edición de la nube gana a la copia vieja")

// Y si el Samsung, con esa copia vieja, empujara su colección
// completa ANTES de bajar, la guarda del servidor lo frena:
const samsungPush = partitionUpserts(samsungMessages, new Map(cloudMessages.map((m) => [m.id, m.updatedAt])))
eq(samsungPush.write.length, 0, "el push viejo no escribe nada")
eq(samsungPush.skippedStale.map((m) => m.id), ["m-old"], "queda saltado por viejo")

// 8. CICLO COMPLETO viajes/DINERO (data-sync): nube con viaje nuevo y
//    línea de ledger nueva; Samsung con copia vieja del mismo viaje.
const cloudTrips = [
  { id: "t1", savedAt: "2026-12-11T10:00:00Z", raw: { savedAt: "2026-12-11T10:00:00Z", fare: 90 } },
  { id: "t2", savedAt: "2026-12-11T10:05:00Z", raw: { savedAt: "2026-12-11T10:05:00Z", fare: 55 } },
]
const samsungTrips = [
  { id: "t1", savedAt: "2026-12-10T09:00:00Z", raw: { savedAt: "2026-12-10T09:00:00Z", fare: 80 } },
]
const mergedTrips = mergeTrips(samsungTrips, cloudTrips, {})
eq(mergedTrips.trips.map((t) => t.id).sort(), ["t1", "t2"], "viaje nuevo de la nube aparece")
eq((mergedTrips.trips.find((t) => t.id === "t1")?.raw as { fare: number }).fare, 90, "versión nueva del viaje gana")

const mergedFinance = mergeFinance(
  { ledger: [{ id: "l1", savedAt: "2026-12-10T09:00:00Z", raw: { amount: 10 } }], deletedLedger: {}, schedules: [], deletedSchedules: {}, blobs: {} },
  { ledger: [{ id: "l1", savedAt: "2026-12-11T10:00:00Z", raw: { amount: 12 } }, { id: "l2", savedAt: "2026-12-11T10:01:00Z", raw: { amount: 5 } }], deletedLedger: {}, schedules: [], deletedSchedules: {}, blobs: {} },
)
eq(mergedFinance.ledger?.map((x) => x.id).sort(), ["l1", "l2"], "línea nueva del ledger aparece")
eq((mergedFinance.ledger?.find((x) => x.id === "l1")?.raw as { amount: number }).amount, 12, "ledger nuevo gana al viejo")

// 9. Nota visible del sync automático: 401 dice qué hacer en ESTE teléfono.
ok(dataSyncNoteText({ ok: false, status: 401, reason: "network", at: "2026-12-11T10:00:00Z" }).includes("sign in"), "401 explica el paso")
ok(dataSyncNoteText({ ok: true, status: 200, reason: "ok", at: "2026-12-11T10:00:00Z" }).includes("ON"), "ok se anuncia")

// 10. Cableado real: el aviso vive en la raíz del CRM (todas las
//     pestañas) y la guarda en la ruta del servidor.
const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
ok(screen.includes("crmSyncBanner({"), "banner cableado en crm-screen")
ok(screen.includes("Sign in on this phone"), "botón de entrar en el banner")
const route = readFileSync(new URL("../app/api/crm/state/route.ts", import.meta.url), "utf8")
eq((route.match(/partitionUpserts\(/g) || []).length, 3, "guarda en clientes, reservas y mensajes")
const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
ok(app.includes("dataSyncNoteText("), "nota del sync automático cableada")

// 11. SENTIDO INVERSO (Samsung → iPhone): el Samsung guardó en la
//     nube; el iPhone abre con copia vieja. Mismo resultado: aparece
//     lo nuevo y el push viejo del iPhone no pisa.
const cloudFromSamsung = [
  { id: "r1", body: "Pickup moved to 11:00", updatedAt: "2026-12-11T11:00:00Z" },
]
const iphoneStale = [
  { id: "r1", body: "Pickup 10:30", updatedAt: "2026-12-11T09:00:00Z" },
]
const mergedReverse = mergeCloudList({
  cloud: cloudFromSamsung,
  local: iphoneStale,
  syncedBefore: new Set(["r1"]),
  hydrated: true,
  pullOk: true,
})
eq(mergedReverse.merged[0]?.body, "Pickup moved to 11:00", "Samsung→iPhone: el cambio aparece al abrir")
eq(
  partitionUpserts(iphoneStale, new Map(cloudFromSamsung.map((m) => [m.id, m.updatedAt]))).write.length,
  0,
  "Samsung→iPhone: el push viejo no pisa",
)

// 12. Cuenta distinta = copias independientes: el email de la sesión
//     de ESTE teléfono se enseña en el panel de nube para comparar.
const panel = readFileSync(new URL("../components/copiloto/crm/cloud-panel.tsx", import.meta.url), "utf8")
ok(panel.includes("Signed in on this phone as"), "email de la cuenta visible")
ok(panel.includes("SAME account"), "avisa que ambos teléfonos deben mostrar la misma cuenta")

console.log(`sync-cross-device-157: ${n}/${n}`)
