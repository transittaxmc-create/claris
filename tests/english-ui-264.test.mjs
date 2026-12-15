import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"

// §264 (Miguel, 2026-12-14 12:28 EST): "para la próxima deployment
// tiene que estar todo traducido en inglés. Nada ni a mitad de
// inglés, mitad en español." English mode must not leak hardcoded
// Spanish app text. This suite pins the translated labels and bans
// the exact leak phrases found in the inventory. Intentionally NOT
// covered (documented in previo-264-todo-ingles-inventario.md):
// the Spanish side of the language dictionaries (lib/app-lang.ts,
// components/copiloto/crm/i18n.ts) and bilingual L(en, es) calls,
// client-facing Spanish message templates, internal AI prompts,
// parsing keyword lists/regexes, saved-data values (display
// translation instead), and the How-it-works history manual.
const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8")

const COVERED = [
  "components/copiloto/register-screen.tsx",
  "components/copiloto/trip-edit-sheet.tsx",
  "components/copiloto/reports-screen.tsx",
  "components/copiloto/bottom-nav.tsx",
  "components/copiloto/expenses-screen.tsx",
  "components/copiloto/reconciliation-view.tsx",
  "components/copiloto/reconciliation-check.ts",
  "components/copiloto/agent-workspace.tsx",
  "components/copiloto/platform-income.ts",
  "components/copiloto/data-screen.tsx",
  "components/copiloto/crm/agenda.tsx",
  "components/copiloto/crm/receipt-png.ts",
  "components/copiloto/crm/sheets.tsx",
  "app/portal/[token]/page.tsx",
  "app/api/ai-chat/route.ts",
  "app/api/agents/health/route.ts",
  "lib/crm/agent-full-tools.ts",
  "lib/crm/sala-context.ts",
  "lib/crm/classify-inbound.ts",
]

const BANNED_LEAKS = [
  "Bruto $",
  "· neto",
  "(plaza not shown",
  "FINALIZAR PROYECTO",
  "CREAR SALA",
  "INICIAR DEBATE",
  "Sala de Agentes",
  "RESUMEN AUTOMÁTICO",
  "Turnos por agente",
  "No disponible — no probado",
  "cuentas cuadradas",
  "Aprobar todo",
  "Conectar banco (Plaid)",
  "Gracias por viajar",
  "Pago seguro con Stripe",
  "Propina rápida",
  "sent a clientes",
  "todos los switches",
  "Volver al CRM",
  "en el tema</div>",
  "Mapa de Archivos",
  "Check puesto",
  "Marcar check",
  "AUDITORÍA INCOMPLETA",
  "BLOQUEO EXACTO",
  "INVENTARIO SERVIDOR",
  "precargado COMPLETO",
]

test("§264 no known Spanish leak remains in covered screens", () => {
  for (const file of COVERED) {
    const src = read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
    for (const leak of BANNED_LEAKS) {
      assert.ok(!src.includes(leak), `${file} still contains leak: ${leak}`)
    }
  }
})

test("§264 English labels are in place by screen", () => {
  const register = read("components/copiloto/register-screen.tsx")
  assert.ok(register.includes("Gross ") && register.includes("· net"), "Earnings group Gross/net")
  assert.ok(register.includes("EXPECTED"), "Earnings EXPECTED")
  const nav = read("components/copiloto/bottom-nav.tsx")
  assert.ok(nav.includes('label: "BOOK"'), "More sheet BOOK")
  const sala = read("components/copiloto/agent-workspace.tsx")
  for (const label of ["Agent Room", "START AGENT ROOM", "CREATE ROOM", "START DEBATE", "FINALIZE PROJECT", "AUTOMATIC SUMMARY — key points", "Turns per agent:", "Turn all off", "Turn all on", "File Map", "Nobody working — waiting for your message"]) {
    assert.ok(sala.includes(label), `Sala label: ${label}`)
  }
  const income = read("components/copiloto/platform-income.ts")
  assert.ok(income.includes("toll plaza not shown in screenshot"), "toll note fully English")
  const health = read("app/api/agents/health/route.ts")
  assert.ok(health.includes("Not available — not tested"), "health notice English")
  const agenda = read("components/copiloto/crm/agenda.tsx")
  assert.ok(agenda.includes("OUT OF SERVICE"), "agenda block kind displayed in English")
})

test("§264 saved-data values keep their stored form, display translates", () => {
  const agenda = read("components/copiloto/crm/agenda.tsx")
  assert.ok(agenda.includes("Fuera de servicio"), "stored agenda kind unchanged")
  const lang = read("lib/app-lang.ts")
  assert.ok(lang.includes("DATA_VALUE_EN"), "display translation map exists")
  assert.ok(lang.includes('"Combustible"') || lang.includes("Combustible"), "expense category display mapping")
})
