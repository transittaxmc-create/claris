import { test } from "node:test"
import assert from "node:assert/strict"
import {
  isExplicitFullToolInstruction,
  isGenericNoResultReply,
  isWorkInstruction,
  pickRepoReadPath,
} from "../lib/crm/agent-full-tools.ts"
import { readFileSync } from "node:fs"

const MIGUEL_INSTRUCTION =
  "Con FULL abierto, localiza tú mismo el componente del Chat de CRM en el repo con repo_search, léelo con repo_read y dime la ruta real y las primeras líneas. No me pidas la ruta."
const DEEPSEEK_GENERIC =
  "Hi Miguel. Aquí estoy.\n\nDime qué necesitas ahora — Inventory, el Chat de CRM, o cualquier otra cosa — y lo resuelvo en un pase."

test("§252 la instrucción de prueba de Miguel es explícita y de trabajo", () => {
  assert.equal(isExplicitFullToolInstruction(MIGUEL_INSTRUCTION), true)
  assert.equal(isWorkInstruction(MIGUEL_INSTRUCTION), true)
  assert.equal(isExplicitFullToolInstruction("Con FULL abierto, localiza el Chat de CRM y dime la ruta real"), true)
  assert.equal(isExplicitFullToolInstruction("Hi"), false)
  assert.equal(isExplicitFullToolInstruction("¿qué opinas del diseño?"), false)
})

test("§252 la respuesta genérica de la foto 21:53 no es resultado", () => {
  assert.equal(isGenericNoResultReply(DEEPSEEK_GENERIC), true)
  assert.equal(isGenericNoResultReply(""), true)
  assert.equal(
    isGenericNoResultReply("Ruta real: components/copiloto/crm-chat.tsx\nOK repo_read (live):\n--- components/copiloto/crm-chat.tsx ---"),
    false,
  )
  assert.equal(isGenericNoResultReply("DENIED FULL: PERMISSIONS FULL is OFF for deepseek in this topic."), false)
})

test("§252 pickRepoReadPath elige el componente chat/crm, no tests", () => {
  const search =
    'OK repo_search "crm chat" (4 hits): ["tests/crm-chat.test.ts","lib/crm/chat-types.ts","components/copiloto/crm-chat.tsx","app/crm/page.tsx"]'
  assert.equal(pickRepoReadPath(search, MIGUEL_INSTRUCTION), "components/copiloto/crm-chat.tsx")
  assert.equal(pickRepoReadPath('OK repo_search "x" (0 hits): []', MIGUEL_INSTRUCTION), null)
  assert.equal(pickRepoReadPath("DENIED repo_search: GitHub master key missing", MIGUEL_INSTRUCTION), null)
})

test("§252 la ruta ai-chat fuerza repo_search+repo_read en servidor", () => {
  const src = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.match(src, /isExplicitFullToolInstruction\(lastUserText\)/)
  assert.match(src, /explicitForced/)
  assert.match(src, /pickRepoReadPath\(searchResult, lastUserText\)/)
  assert.match(src, /isGenericNoResultReply\(finalReply\)/)
  // Switch faltante = DENIED con la causa exacta de la puerta.
  assert.match(src, /DENIED FULL: \$\{gate\.reason\}/)
})

test("§252 tarjetas compactas y switch que se queda (foto 21:55)", () => {
  const src = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  // Tarjeta en dos filas: nombre/estado a todo el ancho (truncate,
  // nunca palabra por línea) y controles en una fila abajo.
  assert.match(src, /§252 tarjetas compactas/)
  assert.match(src, /block truncate text-\[15px\] font-semibold leading-5/)
  assert.match(src, /mt-1\.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1\.5/)
  // Switch FULL: lectura tardía no revierte el toggle en curso, sin
  // hilo se nombra la causa, y al guardar se repinta desde servidor.
  assert.match(src, /pendingFullRef/)
  assert.match(src, /was not saved: this topic has no cloud thread yet/)
  assert.match(src, /repintar desde el servidor/)
  // El aviso se ve dentro del menú Agents, no tapado detrás.
  assert.match(src, /el aviso del switch se ve DENTRO del menú/)
})

import { FULL_ACCESS_TOOLS, GRANT_AGENTS, GRANT_WRITE_TOOLS, fullAccessOn } from "../lib/crm/agent-grants.ts"
import { activeRosterFromTopicMemory, agentCanToggleActivate, toggleRoster } from "../lib/crm/sala-switches.ts"

test("§252 switch por switch: ACTIVATE y FULL de CADA agente prenden, persisten y el servidor los respeta", () => {
  const agents = [...GRANT_AGENTS]
  assert.equal(agents.length, 22) // §278 Ollama
  for (const agentId of agents) {
    // ACTIVATE: tocar enciende, tocar apaga, y el roster guardado
    // en topic_memory se restaura igual al reabrir (persistencia).
    assert.equal(agentCanToggleActivate(agentId, false, false), true, agentId + " ACTIVATE sin llave")
    const on = toggleRoster([], agentId)
    assert.deepEqual(on, [agentId])
    assert.deepEqual(activeRosterFromTopicMemory({ activeAgentIds: on }, agents), [agentId])
    assert.deepEqual(toggleRoster(on, agentId), [])
    // FULL: las 11 filas que escribe el POST full.access hacen que
    // fullAccessOn (la misma función de verifyFullGate) diga ON;
    // apagar (filas más recientes enabled=false) dice OFF; el
    // grant de otro agente nunca presta acceso.
    const rowsOn = FULL_ACCESS_TOOLS.map((tool) => ({
      agent_id: agentId, tool_key: tool, enabled: true,
      access_level: GRANT_WRITE_TOOLS.has(tool) ? "write" : "read",
      approval_required: false, updated_at: "2026-12-13T21:58:00Z",
    }))
    assert.equal(fullAccessOn(rowsOn, agentId), true, agentId + " FULL ON")
    const rowsOff = rowsOn.map((r) => ({ ...r, enabled: false, updated_at: "2026-12-13T21:59:00Z" }))
    assert.equal(fullAccessOn([...rowsOn, ...rowsOff], agentId), false, agentId + " FULL OFF manda lo último")
    assert.equal(fullAccessOn(rowsOn, agentId === "meta" ? "deepseek" : "meta"), false, agentId + " no presta FULL")
  }
  // Master: la puerta nombra el switch exacto cuando falta.
  const exec = readFileSync(new URL("../lib/crm/full-tool-executor.ts", import.meta.url), "utf8")
  assert.match(exec, /master service-access switch is OFF/)
  assert.match(exec, /PERMISSIONS FULL is OFF for/)
  assert.match(exec, /is not ACTIVATE\/participant in this topic/)
})
