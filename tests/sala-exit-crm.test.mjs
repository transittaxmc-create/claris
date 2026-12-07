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

// ── §119 (2026-12-06): «no se puede salir del chat» DESPUÉS del
// despliegue §115–§118. El HTML fresco de producción SÍ traía la
// pastilla «← CRM», pero el teléfono de Miguel corría la copia
// ANTERIOR de la Sala (header con solo la flecha de 40px): la raíz
// de la app se cura sola de copias viejas desde noviembre, pero la
// ruta /agents nunca tuvo ese chequeo. §119 trae el remedio a la
// Sala, despeja la isla en su header y le da al panel de Amani una
// salida grande y con nombre.
const amani = readFileSync(new URL("../components/copiloto/crm/amani.tsx", import.meta.url), "utf8")
const crmStyles = readFileSync(new URL("../components/copiloto/crm/crm-styles.ts", import.meta.url), "utf8")
const versionCheck = readFileSync(new URL("../lib/version-check.ts", import.meta.url), "utf8")

test("§119 la Sala corre el chequeo de versión contra producción, sin caché", () => {
  assert.ok(workspace.includes('from "@/lib/version-check"'), "la Sala usa el compareVersion compartido con la raíz")
  assert.ok(workspace.includes("https://claris-lime.vercel.app/api/version"), "consulta la versión que producción está sirviendo")
  assert.ok(workspace.includes('fetch("https://claris-lime.vercel.app/api/version", { cache: "no-store" })'), "la consulta nunca sale de una copia cacheada")
  assert.ok(versionCheck.includes("export function compareVersion"), "el comparador compartido existe")
})

test("§119 copia vieja confirmada → recarga UNA vez por versión, nunca en bucle", () => {
  assert.ok(workspace.includes("claris_sala_reloaded_for_"), "la recarga se marca por sha de producción")
  assert.ok(workspace.includes("sessionStorage.getItem(key)"), "la marca se lee de sessionStorage")
  assert.ok(workspace.includes("sessionStorage.setItem(key"), "y se escribe antes de recargar")
  assert.ok(workspace.includes("setStaleSha"), "si tras la recarga sigue vieja, banner con el enlace — no otro bucle")
  assert.ok(workspace.includes("https://claris-lime.vercel.app/agents"), "el banner enlaza a la Sala buena de producción")
})

test("§119 el chequeo corre al abrir, al restaurar la página y al volver al frente", () => {
  assert.ok(workspace.includes('"pageshow"'), "pageshow: la pestaña restaurada de la memoria del teléfono se revisa")
  assert.ok(workspace.includes('"visibilitychange"'), "visibilitychange: al volver al frente se revisa")
})

test("§119 el header de la Sala despeja la isla: padding superior con safe-area", () => {
  const header = workspace.slice(workspace.indexOf("<header"), workspace.indexOf("<header") + 500)
  assert.ok(header.includes("env(safe-area-inset-top"), "el header suma el inset superior — la pastilla «← CRM» nunca queda bajo la isla ni la barra de estado")
})

test("§119 el panel de Amani tiene salida grande y con nombre: «← Back»", () => {
  assert.ok(amani.includes('className="am-back"'), "el panel lleva el botón con nombre junto a la ✕")
  assert.ok(amani.includes('tx("Back")'), "el botón dice Back — algo que te lleve para atrás")
  const backRule = crmStyles.slice(crmStyles.indexOf(".crmx .am-back{"), crmStyles.indexOf(".crmx .am-back{") + 240)
  assert.ok(backRule.length > 0 && backRule.startsWith(".crmx .am-back{"), "su estilo vive en crm-styles junto al de la ✕")
  assert.ok(backRule.includes("height:40px"), "y mide 40px de alto, tocable")
})
