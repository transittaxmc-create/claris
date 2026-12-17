import { readFileSync } from "node:fs"
import { extractAgentActions } from "../lib/crm/agent-actions"
import {
  agentInventoryContext,
  extractAgentInventory,
  extractGrantAgentIds,
  isAgentAuditIntent,
} from "../lib/crm/agent-registry-inventory"

let pass = 0
const ok = (cond: boolean, label: string) => {
  if (!cond) throw new Error("FAIL " + label)
  pass++
}

// Registro real del repo: inventario con IDs reales y evidencia.
const registry = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
const rows = extractAgentInventory(registry, "components/copiloto/agent-workspace.tsx")
ok(rows.length === 22 && rows.some((r) => r.id === "meta") && rows.some((r) => r.id === "ollama"), "22 agentes en el registro real, Meta y Ollama incluidos (§242/§278)")
ok(rows.some((r) => r.id === "deepseek" && r.name === "DeepSeek"), "deepseek se llama DeepSeek, no Dixie")
ok(!rows.some((r) => r.name === "Dixie"), "ningún agente se llama Dixie en la Sala")
ok(rows.every((r) => /^components\/copiloto\/agent-workspace\.tsx:\d+$/.test(r.evidence)), "evidencia archivo:línea en cada fila")

const grants = readFileSync("lib/crm/agent-grants.ts", "utf8")
const grantIds = extractGrantAgentIds(grants)
ok(grantIds.length === 22 && grantIds.includes("deepseek") && grantIds.includes("antigravity") && grantIds.includes("meta") && grantIds.includes("ollama"), "GRANT_AGENTS reales")

const ctx = agentInventoryContext(rows, grantIds)
ok(ctx.includes("| deepseek | DeepSeek |"), "inventario puebla la tabla con ID real")
ok(/never ask Miguel for a file path/i.test(ctx), "prohibido pedir ruta a Miguel")
ok(isAgentAuditIntent("Hacer una auditoría de todas las funciones y agentes"), "intención auditoría detectada")
ok(!isAgentAuditIntent("hola, ¿cómo va el viaje?"), "sin falsa intención")

// Bloque inválido: causa visible, no conteo mudo.
const bad = extractAgentActions("```copiloto-action\n{no json}\n```")
ok(bad.rejected === 1 && /Invalid JSON/.test(bad.rejectedReasons[0]), "causa JSON visible")
const badPath = extractAgentActions(
  '```copiloto-action\n{"action":"github_write_file","path":".env","content":"x","message":"m"}\n```',
)
ok(badPath.rejected === 1 && /path not allowed/.test(badPath.rejectedReasons[0]), "causa ruta visible")

// El servidor lee el registro él mismo en intención de auditoría.
const svc = readFileSync("lib/crm/service-keys.ts", "utf8")
ok(svc.includes("AGENT_REGISTRY_PATHS.map"), "servidor lee el registro sin ruta de Miguel")
ok(svc.includes("AUDIT ACCESS DENIED — exact cause"), "denegación con causa exacta")
ok(svc.includes("Change block NOT uploaded — causa:"), "bloque inválido con causa en el hilo")

console.log(`sala-240: ${pass} pass`)

const bridge = readFileSync("app/api/agents/sala-bridge/route.ts", "utf8")
ok(bridge.includes('"deepseek"') && bridge.includes('"DeepSeek"'), "instrucción Amani→DeepSeek visible en el hilo")
const ws = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
ok(ws.includes('"Amani → "') && ws.includes("ins.text"), "texto exacto de la instrucción en el chat")
console.log(`sala-240 extra: ${pass} pass total`)
