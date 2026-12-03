// Prueba del encolado al aprobar (lib/crm/outbox.ts) con el servidor
// simulado en el estado ACTUAL de producción: la ruta
// /api/crm/send valida sesión, messageId, teléfono (normalizeTo),
// texto y existencia de la fila en la nube, y NO escribe nada — el
// estado de cola vive en la fila (send_state) y sube por la sync.
//
// El caso central es el fallo en vivo del 2026-11-28 19:31 EST: Miguel
// aprobó la respuesta al mensaje de Laura Bennett y la app dijo
// "Could not queue the send" dos veces. La fila de Laura llegó por la
// puerta de la nube con from_phone VACÍO (nombre y teléfono viven
// solo en el cuerpo — "fallo B") y el approve viejo mandaba ese campo
// vacío tal cual: la ruta respondía 400 invalid_phone siempre.
//
// Ejecutar: node scripts/_test-crm-outbox.mjs
import { execFileSync } from "node:child_process"
import { mkdtempSync, renameSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const ROOT = resolve(import.meta.dirname, "..")
const tmp = mkdtempSync(join(tmpdir(), "crm-outbox-test-"))

execFileSync(
  process.execPath,
  [
    join(ROOT, "node_modules", "typescript", "bin", "tsc"),
    join(ROOT, "lib", "crm", "outbox.ts"),
    join(ROOT, "lib", "crm", "parse-message.ts"),
    "--outDir", tmp,
    "--module", "esnext",
    "--target", "es2022",
    "--lib", "es2022,dom",
    "--moduleResolution", "bundler",
    "--skipLibCheck",
  ],
  { stdio: "inherit" },
)
renameSync(join(tmp, "outbox.js"), join(tmp, "outbox.mjs"))
renameSync(join(tmp, "parse-message.js"), join(tmp, "parse-message.mjs"))
// El tsc con resolución bundler deja el import como "./parse-message"
// (sin extensión); en el tmp de la prueba se apunta al .mjs renombrado.
{
  const { readFileSync, writeFileSync } = await import("node:fs")
  const p = join(tmp, "outbox.mjs")
  writeFileSync(p, readFileSync(p, "utf8").replace('from "./parse-message"', 'from "./parse-message.mjs"'))
}

const { dialablePhone, resolveSendPhone, queueApproval } = await import(pathToFileURL(join(tmp, "outbox.mjs")).href)

// Model the UI contract: resolve the destination first, show that exact
// value to the operator, then pass the same value into queueApproval.
async function queueApproved(args) {
  return queueApproval({
    ...args,
    confirmedRecipient: resolveSendPhone(args.message, args.clients),
  })
}

let passed = 0
let failed = 0
function check(nombre, actual, esperado) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(esperado)
  if (a === e) { passed++; console.log(`  ok   ${nombre}`) }
  else { failed++; console.log(`  FAIL ${nombre}\n       esperado ${e}\n       obtenido ${a}`) }
}

/** Servidor simulado: las reglas EXACTAS de app/api/crm/send/route.ts
 *  con la sesión válida y el conjunto de filas que la nube tiene hoy.
 *  dialablePhone("") === "" equivale a normalizeTo(...) === null. */
function fakeServer(cloudIds) {
  const calls = []
  const fetchFn = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    const b = JSON.parse(init.body)
    const respond = (status, obj) => ({ ok: status < 300, status, json: async () => obj })
    if (!b.messageId) return respond(400, { ok: false, error: "missing_message" })
    if (!dialablePhone(String(b.to || ""))) return respond(400, { ok: false, error: "invalid_phone" })
    if (!String(b.text || "").trim()) return respond(400, { ok: false, error: "empty_text" })
    if (String(b.text).length > 1600) return respond(400, { ok: false, error: "text_too_long" })
    if (!cloudIds.has(b.messageId)) return respond(409, { ok: false, error: "message_not_in_cloud" })
    return respond(200, { ok: true, queued: true, to: dialablePhone(String(b.to)) })
  }
  return { fetchFn, calls }
}

const LAURA_BODY =
  "Hi, this is Laura Bennett. I need a ride today at 2:30 PM from 214 Division Avenue, Massapequa, NY 11747 to Penn Station in Manhattan. Just me, one passenger. Please confirm, thank you."

console.log("— dialablePhone (las reglas de la ruta) —")
check("vacío no marca", dialablePhone(""), "")
check("texto no marca", dialablePhone("call me"), "")
check("7 dígitos no marca", dialablePhone("5550134"), "")
check("10 dígitos ganan prefijo 1", dialablePhone("5165550134"), "15165550134")
check("formato con paréntesis marca", dialablePhone("+1 (516) 555-0134"), "15165550134")

console.log("— REPRODUCCIÓN del fallo de producción (el approve VIEJO) —")
{
  // El approve viejo mandaba to: m.fromPhone tal cual. Para la fila
  // de Laura ese campo es "" → la ruta responde 400 invalid_phone.
  const { fetchFn, calls } = fakeServer(new Set(["laura-1"]))
  const res = await fetchFn("/api/crm/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messageId: "laura-1", to: "", text: "Hola" }),
  })
  const data = await res.json()
  check("approve viejo con from_phone vacío → 400 invalid_phone (el fallo de la foto)", [res.ok, data.error], [false, "invalid_phone"])
  check("la ruta recibió exactamente 1 llamada", calls.length, 1)
}

console.log("— El approve NUEVO con la fila exacta de Laura —")
{
  const { fetchFn, calls } = fakeServer(new Set(["laura-1"]))
  const laura = { id: "laura-1", fromPhone: "", body: LAURA_BODY, clientId: "" }
  const r = await queueApproved({ message: laura, clients: [], reply: "Hola", isSynced: true, fetchFn })
  check("sin teléfono en ningún sitio → no_phone (motivo exacto, sin 'try again' ciego)", r.outcome, { kind: "no_phone" })
  check("sin destino NO se llama a la ruta", calls.length, 0)
  check("resolveSendPhone de Laura = ''", resolveSendPhone(laura, []), "")
}

console.log("— El destino se resuelve: texto, ficha, campo —")
{
  const cloud = new Set(["m-body", "m-client", "m-own"])
  const { fetchFn, calls } = fakeServer(cloud)
  const bodyMsg = { id: "m-body", fromPhone: "", body: "Hi, this is Kevin. I need a car tomorrow at 5:30 AM to Newark Airport. My number is 516-555-0134.", clientId: "" }
  const r1 = await queueApproved({ message: bodyMsg, clients: [], reply: "Confirmed.", isSynced: true, fetchFn })
  check("teléfono dentro del texto → queued", r1.outcome, { kind: "queued" })
  check("la ruta recibió el número del texto, normalizado", calls[0].body.to, "15165550134")

  const clientMsg = { id: "m-client", fromPhone: "", body: LAURA_BODY, clientId: "c-laura" }
  const clients = [{ id: "c-laura", phone: "(516) 555-0134" }]
  const r2 = await queueApproved({ message: clientMsg, clients, reply: "Confirmed.", isSynced: true, fetchFn })
  check("teléfono en la ficha del cliente → queued", r2.outcome, { kind: "queued" })
  check("phone devuelto = el de la ficha (la pantalla lo estampa en la fila)", r2.phone, "15165550134")

  const ownMsg = { id: "m-own", fromPhone: "934-200-8109", body: "Buenas, soy Roberto Delgado.", clientId: "" }
  const r3 = await queueApproved({ message: ownMsg, clients: [], reply: "Claro que sí.", isSynced: true, fetchFn })
  check("el camino de Roberto (26-nov, from_phone válido) sigue → queued", r3.outcome, { kind: "queued" })
  check("la ruta recibió su número tal cual", calls[2].body.to, "19342008109")
}

console.log("— La confirmación y la cola deben compartir el mismo destinatario —")
{
  const message = {
    id: "m-mismatch",
    fromPhone: "516-555-0134",
    toPhone: "934-200-8109",
    body: "Hi, this is Kevin.",
    clientId: "c-kevin",
  }
  const clients = [{ id: "c-kevin", phone: "718-555-0199" }]
  const { fetchFn, calls } = fakeServer(new Set(["m-mismatch"]))
  const resolved = resolveSendPhone(message, clients)
  check("el destinatario mostrado usa el número del remitente del mensaje, no toPhone propio", resolved, "15165550134")
  const mismatch = await queueApproval({
    message, clients, reply: "Confirmed.", confirmedRecipient: "19342008109",
    isSynced: true, fetchFn,
  })
  check("si el destinatario confirmado difiere del resuelto → bloqueado", mismatch.outcome, { kind: "recipient_mismatch" })
  check("el desajuste no llama al endpoint de cola", calls.length, 0)
  const matched = await queueApproval({
    message, clients, reply: "  Confirmed.  ", confirmedRecipient: resolved,
    isSynced: true, fetchFn,
  })
  check("si coincide el destinatario confirmado → queued", matched.outcome, { kind: "queued" })
  check("el endpoint recibió exactamente el destinatario mostrado", calls[0]?.body.to, resolved)
  check("el endpoint recibió el texto normalizado que vio el operador", calls[0]?.body.text, "Confirmed.")
  const empty = await queueApproval({
    message, clients, reply: "   ", confirmedRecipient: resolved,
    isSynced: true, fetchFn,
  })
  check("texto vacío → bloqueado", empty.outcome, { kind: "empty_text" })
  check("texto vacío no genera una segunda llamada", calls.length, 1)
}

console.log("— Idempotencia del reintento —")
{
  const cloud = new Set()
  const { fetchFn, calls } = fakeServer(cloud)
  const local = { id: "m-new", fromPhone: "5165550134", body: "Hi, this is Grace.", clientId: "" }
  // La fila aún no subió: la ruta dice message_not_in_cloud y la
  // aprobación entra a la cola con la sync.
  const r1 = await queueApproved({ message: local, clients: [], reply: "Confirmed.", isSynced: false, fetchFn })
  check("fila aún no en la nube → queued_on_sync", r1.outcome, { kind: "queued_on_sync" })
  // La sync la sube (upsert por id, con su send_state) y Miguel
  // re-aprueba: la fila queda "queued" UNA vez — el estado es uno
  // solo por fila, no una entrada por intento.
  cloud.add("m-new")
  const r2 = await queueApproved({ message: { ...local }, clients: [], reply: "Confirmed.", isSynced: true, fetchFn })
  check("re-aprobar tras la sync → queued (el mismo estado, sin duplicar)", r2.outcome, { kind: "queued" })
  check("la ruta se llamó 2 veces y ninguna creó una segunda cola: la cola es el estado de LA fila", calls.length, 2)

  // Reintento tras el fallo de Laura: se crea la ficha con teléfono,
  // se enlaza y se aprueba de nuevo → queued, una sola vez.
  const { fetchFn: f2 } = fakeServer(new Set(["laura-1"]))
  const laura = { id: "laura-1", fromPhone: "", body: LAURA_BODY, clientId: "" }
  const fail = await queueApproved({ message: laura, clients: [], reply: "Hola", isSynced: true, fetchFn: f2 })
  const fixed = await queueApproved({ message: { ...laura, clientId: "c-laura" }, clients: [{ id: "c-laura", phone: "5165550134" }], reply: "Hola, confirmed for 2:30 PM.", isSynced: true, fetchFn: f2 })
  check("Laura: 1er intento no_phone → tras poner teléfono, queued", [fail.outcome.kind, fixed.outcome.kind], ["no_phone", "queued"])
}

console.log("— Motivos exactos y red caída —")
{
  const { fetchFn } = fakeServer(new Set(["m-1"]))
  const m = { id: "m-1", fromPhone: "5165550134", body: "Hi.", clientId: "" }
  const long = await queueApproved({ message: m, clients: [], reply: "x".repeat(1601), isSynced: true, fetchFn })
  check("texto de 1601 → failed/too_long (no el aviso genérico)", long.outcome, { kind: "failed", reason: "too_long" })

  const down = async () => { throw new Error("network down") }
  const notSynced = await queueApproved({ message: m, clients: [], reply: "Hi.", isSynced: false, fetchFn: down })
  check("sin red y fila sin subir → queued_on_sync", notSynced.outcome, { kind: "queued_on_sync" })
  const synced = await queueApproved({ message: m, clients: [], reply: "Hi.", isSynced: true, fetchFn: down })
  check("sin red y fila en la nube → failed/generic (la aprobación queda guardada)", synced.outcome, { kind: "failed", reason: "generic" })
}

rmSync(tmp, { recursive: true, force: true })
console.log(`\n${passed} pasadas / ${failed} falladas`)
process.exit(failed ? 1 : 0)
