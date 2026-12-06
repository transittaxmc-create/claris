// SALA DE AGENTES — §116 (orden de Miguel, 2026-12-05 ~23:15 EST):
// dos añadidos al paquete §115 antes de subirlo.
//
//  1) BOTÓN PARA REGRESAR AL CRM DESDE EL CHAT: dentro de la Sala
//     solo había una flecha de 40px sin texto que volvía a la
//     portada ("/" abre en TODAY, no en el CRM) y la Actividad en
//     Vivo — pantalla completa que tapa el header — solo volvía a
//     la Sala. Ahora el header lleva una pastilla dorada grande y
//     con nombre «← CRM» (h-11, texto visible) y la Actividad en
//     Vivo lleva su propia salida «CRM»; ambas enlazan a /?go=crm
//     y la raíz de la app (copiloto-app) abre directo en la
//     pestaña CRM y limpia el parámetro.
//
//  2) LA LLAVE DE CHATGPT NO APARECE ACTIVADA: verificado EN VIVO
//     contra crm_settings (solo existencia, jamás el valor) —
//     agentConfig.keys trae deepseek, gemini y openrouter, y
//     openai está VACÍO: la llave de ChatGPT nunca quedó guardada
//     en Copiloto. Esta suite fija que el cableado de estado de
//     openai es correcto de punta a punta (Settings guarda con
//     provider "openai" → sanitize lo conserva en agentConfig →
//     getAgentsStatus lo reporta → la Sala lo lee de data.agents):
//     con la llave en su campo, ChatGPT se enciende solo; el
//     defecto es la llave ausente, no el código.
//
// Ejecutar: npm run test:sala-exit
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
const copilotoApp = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
const agentKeys = readFileSync(new URL("../lib/crm/agent-keys.ts", import.meta.url), "utf8")
const settingsRoute = readFileSync(new URL("../app/api/crm/settings/agents/route.ts", import.meta.url), "utf8")
const ajustes = readFileSync(new URL("../components/copiloto/crm/ajustes.tsx", import.meta.url), "utf8")

// ── 1) El botón de salida al CRM ─────────────────────────────────
test("§116 el header de la Sala lleva el botón grande «← CRM» a /?go=crm", () => {
  assert.ok(workspace.includes('href="/?go=crm"'), "enlace /?go=crm presente")
  assert.ok(workspace.includes('aria-label="Volver al CRM"'), "el botón se llama Volver al CRM")
  const btn = workspace.slice(workspace.indexOf('aria-label="Volver al CRM"') - 400, workspace.indexOf('aria-label="Volver al CRM"'))
  assert.ok(btn.includes("h-11"), "el botón mide 44px de alto (h-11), tocable")
  assert.ok(btn.includes("#F5C518"), "el botón es dorado #F5C518, el color de acción de la Sala")
})

test("§116 la flecha sola sin texto que volvía a la portada ya no existe", () => {
  assert.ok(!workspace.includes('aria-label="Back to Copiloto"'), "la flecha icon-only de 40px fue reemplazada")
  assert.ok(!workspace.includes('href="/" ') && !workspace.includes('href="/">'), "ningún enlace de la Sala vuelve a la portada a secas")
})

test("§116 la Actividad en Vivo (pantalla completa) también sale directo al CRM", () => {
  assert.ok(workspace.includes('aria-label="Salir al CRM"'), "la vista de actividad tiene su salida al CRM")
  const exits = workspace.split('href="/?go=crm"').length - 1
  assert.ok(exits >= 2, "hay al menos dos salidas /?go=crm: header y Actividad en Vivo")
})

test("§116 la raíz de la app abre en la pestaña CRM con ?go=crm y limpia el parámetro", () => {
  assert.ok(copilotoApp.includes('params.get("go") === "crm"'), "copiloto-app lee el parámetro go=crm")
  assert.ok(copilotoApp.includes('setTab("CRM")'), "y abre la pestaña CRM")
  assert.ok(copilotoApp.includes('params.delete("go")'), "y limpia el parámetro tras leerlo")
  assert.ok(copilotoApp.includes("history.replaceState"), "la limpieza no recarga la página")
})

// ── 2) El cableado de estado de ChatGPT (openai) ─────────────────
test("§116 openai es un agente integrado en la lista que sanitize conserva", () => {
  assert.ok(agentKeys.includes('"openai"'), "openai está en BUILT_IN_AGENT_IDS")
  assert.ok(agentKeys.includes('keys[id] = v.trim()'), "sanitize conserva la llave guardada de cada integrado")
})

test("§116 getAgentsStatus reporta openai desde agentConfig y la Sala lo lee de data.agents", () => {
  assert.ok(agentKeys.includes('openai: st("openai")'), "el estado público trae openai")
  assert.ok(workspace.includes("data.agents"), "la Sala lee los estados de data.agents")
  assert.ok(workspace.includes('statuses[agent.id]?.configured'), "y pinta cada agente por su configured")
})

test("§116 Settings guarda la llave de ChatGPT con provider openai y la ruta la valida antes de guardar", () => {
  assert.ok(ajustes.includes('saveBuiltIn("openai")'), "el campo OpenAI — ChatGPT guarda con provider openai")
  assert.ok(ajustes.includes('value="openai"'), "el selector de Settings ofrece OpenAI — ChatGPT")
  assert.ok(settingsRoute.includes("key_rejected_by_"), "una llave rechazada por el proveedor NO se guarda")
  assert.ok(settingsRoute.includes('fetch("https://api.openai.com/v1/models"'), "la validación de openai consulta a OpenAI en vivo")
})
