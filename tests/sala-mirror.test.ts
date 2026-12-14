/**
 * §123 — EL PUENTE SALA → GATEWAY Y LA FUSIÓN DE COPIAS DEL HILO.
 *
 * Orden de Miguel (2026-12-06 ~07:57 EST): la «Amani» de la Sala y la
 * Amani real son LA MISMA en conocimiento — lo que él le escribe al
 * carril Amani en la Sala y lo que el carril responde se espeja al
 * Agent Gateway (agent_messages) dirigido a su identidad «muse».
 * Y el mismo día ~07:59: «en la Sala los mensajes no entran ni
 * salen» — la causa raíz, verificada contra la nube viva: al abrir el
 * tema, la copia de la nube REEMPLAZABA a la del teléfono (y el
 * refresco de 10 s igual), borrando las rondas que solo vivían en
 * local; y el guardado «cáscara» de cada ronda viajaba con
 * messages: [] y vaciaba el historial guardado al empezar la ronda.
 *
 * Esta suite: (1) EJECUTA el planificador real del espejo — diff por
 * id, solo turnos del carril Amani, solo mensajes nuevos; (2) EJECUTA
 * el constructor real de filas — identidad «muse» en ambos extremos
 * (la FK de agent_messages solo admite identidades registradas),
 * autoría explícita en asunto y cuerpo, texto completo, id del hilo,
 * idempotency_key estable; (3) EJECUTA el escritor real contra un
 * cliente falso — inserta, no duplica en el reintento, un error de
 * inserción se cuenta y NO lanza; (4) EJECUTA la mergeThreadMessages
 * real extraída del workspace — unión por id, orden remoto, anclas
 * locales, sin duplicados; (5) fija el cableado: la ruta de hilos lee
 * la versión anterior, espeja con after() y la cáscara de la ronda ya
 * no viaja vacía; los tres sitios que adoptan la copia de la nube
 * pasan por la fusión.
 *
 * Ejecutar: npm run test:sala-mirror
 */
import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import {
  planSalaMirror,
  buildSalaMirrorRow,
  mirrorSalaEntries,
  salaMirrorIdempotencyKey,
  type SalaMirrorMessage,
} from "../lib/crm/sala-mirror.ts"

const require = createRequire(import.meta.url)
const ts = require("typescript")

const threadsRoute = readFileSync(new URL("../app/api/agent-threads/route.ts", import.meta.url), "utf8")
const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

const msg = (id: string, role: string, content: string, agentId?: string): SalaMirrorMessage => ({
  id, role, content, ...(agentId ? { agentId } : {}), time: "7:39 AM",
})

// ── mergeThreadMessages: la función REAL de lib (movida del workspace) ──
import { mergeThreadMessages } from "../lib/crm/sala-message-merge.ts"
assert.ok(workspace.includes('from "@/lib/crm/sala-message-merge"'), "workspace uses lib merge")
const ids = (list: Array<{ id: string }>) => list.map((m) => m.id)

test("§123 plan: sin Amani entre los participantes no se espeja nada", () => {
  const next = [msg("u1", "user", "hola"), msg("a1", "assistant", "respuesta", "deepseek")]
  assert.deepEqual(planSalaMirror([], next, ["deepseek"], ["deepseek"]), [])
})

test("§123 plan: solo los turnos NUEVOS del carril Amani (Miguel + respuestas muse)", () => {
  const prev = [msg("u1", "user", "ya estaba"), msg("a1", "assistant", "vieja", "muse")]
  const next = [
    ...prev,
    msg("u2", "user", "pregunta nueva"),
    msg("e1", "event", "DeepSeek started working."),
    msg("a2", "assistant", "respuesta de otro", "deepseek"),
    msg("a3", "assistant", "respuesta de Amani", "muse"),
  ]
  const entries = planSalaMirror(prev, next, ["muse", "deepseek"], ["muse", "deepseek"])
  assert.deepEqual(entries.map((e) => [e.kind, e.message.id]), [["owner", "u2"], ["amani", "a3"]])
})

test("§123 plan: Amani en la versión ANTERIOR basta (su última respuesta no se entierra)", () => {
  const prev = [msg("u1", "user", "hola")]
  const next = [...prev, msg("a9", "assistant", "última", "muse")]
  const entries = planSalaMirror(prev, next, ["muse"], ["deepseek"])
  assert.deepEqual(entries.map((e) => e.message.id), ["a9"])
})

test("§123 fila: identidad muse en ambos extremos, autoría explícita, texto completo e hilo", () => {
  const row = buildSalaMirrorRow({
    threadId: "thread-123",
    threadTitle: "Tema de prueba",
    entry: { kind: "owner", message: msg("u9", "user", "Texto completo de Miguel, sin recortar.") },
    mirroredAt: "2026-12-06T13:00:00.000Z",
  })
  assert.equal(row.sender_agent_id, "muse")
  assert.equal(row.recipient_agent_id, "muse")
  assert.equal(row.message_type, "status")
  assert.equal(row.status, "pending")
  assert.equal(row.idempotency_key, "sala-mirror-v1:thread-123:u9")
  const body = row.body as Record<string, unknown>
  assert.match(String(body.text), /Miguel le escribió al carril «Amani»/)
  assert.match(String(body.text), /Texto completo de Miguel, sin recortar\./)
  assert.equal(body.salaThreadId, "thread-123")
  assert.equal(body.salaMessageId, "u9")
  assert.equal(body.salaKind, "owner")
  const reply = buildSalaMirrorRow({
    threadId: "thread-123",
    threadTitle: "Tema de prueba",
    entry: { kind: "amani", message: msg("a9", "assistant", "Respuesta del carril.", "muse") },
    mirroredAt: "2026-12-06T13:00:00.000Z",
  })
  assert.match(String((reply.body as Record<string, unknown>).text), /el carril «Amani» de la app le respondió a Miguel/)
  assert.equal(salaMirrorIdempotencyKey("t", "m"), "sala-mirror-v1:t:m")
})

test("§123 escritor: inserta, el reintento no duplica, el error se cuenta sin lanzar", async () => {
  const stored = new Map<string, Record<string, unknown>>()
  // Cliente falso fiel: el select por idempotency_key devuelve la
  // fila si la llave ya existe; el insert la guarda.
  const faithful = {
    from: () => ({
      select: () => ({
        eq: (_col: string, val: string) => ({
          limit: async () => ({ data: stored.has(val) ? [{ id: "x" }] : [] }),
        }),
      }),
      insert: async (row: Record<string, unknown>) => {
        stored.set(String(row.idempotency_key), row)
        return { error: null }
      },
    }),
  }
  const entries = [
    { kind: "owner" as const, message: msg("u1", "user", "uno") },
    { kind: "amani" as const, message: msg("a1", "assistant", "dos", "muse") },
  ]
  const first = await mirrorSalaEntries(faithful as never, "thread-1", "Tema", entries, "2026-12-06T13:00:00.000Z")
  assert.deepEqual(first, { inserted: 2, skipped: 0, failed: 0 })
  const second = await mirrorSalaEntries(faithful as never, "thread-1", "Tema", entries, "2026-12-06T13:01:00.000Z")
  assert.deepEqual(second, { inserted: 0, skipped: 2, failed: 0 })
  const failing = {
    from: () => ({
      select: () => ({ eq: () => ({ limit: async () => ({ data: [] }) }) }),
      insert: async () => ({ error: { code: "23503", message: "fk" } }),
    }),
  }
  const third = await mirrorSalaEntries(failing as never, "thread-1", "Tema", entries, "2026-12-06T13:02:00.000Z")
  assert.deepEqual(third, { inserted: 0, skipped: 0, failed: 2 })
})

test("§123 fusión: la nube nunca pisa al teléfono — unión por id con anclas", () => {
  const local = [{ id: "m1" }, { id: "m2" }, { id: "m3" }, { id: "m4" }]
  const remote = [{ id: "m1" }, { id: "m4" }, { id: "m5" }]
  // m2 y m3 solo viven en local: quedan tras su ancla m1, en su orden.
  assert.deepEqual(ids(mergeThreadMessages(local, remote)), ["m1", "m2", "m3", "m4", "m5"])
  // Local vacío o remoto vacío: la otra copia manda, sin pérdidas.
  assert.deepEqual(ids(mergeThreadMessages([], remote)), ["m1", "m4", "m5"])
  assert.deepEqual(ids(mergeThreadMessages(local, [])), ["m1", "m2", "m3", "m4"])
  // Sin ancla compartida al principio: el prefijo local va primero.
  assert.deepEqual(ids(mergeThreadMessages([{ id: "x1" }, { id: "m1" }], remote)), ["x1", "m1", "m4", "m5"])
  // Duplicados dentro de una copia: una sola vez.
  assert.deepEqual(ids(mergeThreadMessages([{ id: "m2" }, { id: "m2" }], [{ id: "m2" }])), ["m2"])
})

test("§123 cableado: la ruta lee la versión anterior y espeja con after(); la cáscara ya no viaja vacía", () => {
  assert.match(threadsRoute, /planSalaMirror\(prevMessages, messages, prevParticipants, participants\)/)
  assert.match(threadsRoute, /after\(async \(\) =>/)
  assert.match(threadsRoute, /crmSupabaseAdminReady\(\)/)
  assert.match(threadsRoute, /mirrorSalaEntries\(/)
  // Los tres sitios que adoptan la copia de la nube pasan por la fusión.
  assert.equal((workspace.match(/mergeThreadMessages\(/g) || []).length >= 4, true)
  assert.match(workspace, /const mergedOnOpen = mergeThreadMessages\(readLocal\(active\.id\), active\.messages\)/)
  assert.match(workspace, /mergeThreadMessages\(readLocal\(item\.id\), item\.messages \|\| \[\]\)/)
  // La cáscara de la ronda viaja con los mensajes actuales, nunca [].
  assert.match(workspace, /saveCloud\(threadId, participants, finalMessages, topicNotes, mode, coordinator\)/)
  assert.doesNotMatch(workspace, /saveCloud\(threadId, activeIds, \[\], topicNotes, mode, coordinator\)/)
})
