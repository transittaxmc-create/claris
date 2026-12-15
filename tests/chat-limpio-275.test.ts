import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { isSalaConversationMessage } from "../lib/crm/sala-message-visibility.ts"

// §275 (Miguel, 2026-12-15 12:02 EST): chat limpio como la foto —
// solo lo que dice Miguel y lo que dice cada agente. Firma mínima
// pequeñita debajo: nombre · hora. Nada de dos páginas de firmas.
test("solo conversación: eventos de estado fuera del hilo", () => {
  assert.equal(isSalaConversationMessage({ role: "user" }), true)
  assert.equal(isSalaConversationMessage({ role: "assistant" }), true)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "DeepSeek", eventStatus: "started" }), false)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "DeepSeek", eventStatus: "completed" }), false)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "Live room", eventStatus: "completed" }), false)
  // El error exacto sí se ve, en una línea pequeña: nunca silencio.
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "DeepSeek", eventStatus: "failed" }), true)
  // Resumen de cierre pedido por Miguel sigue en el hilo.
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "closing summary" }), true)
})

test("burbuja limpia: una sola línea pequeña de firma, sin fila de botones", () => {
  const sala = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.ok(sala.includes("§275"), "marca §275")
  assert.ok(!sala.includes('aria-label={"React "'), "sin fila de reacciones en cada mensaje")
  assert.ok(!sala.includes(">Re-apply</button>"), "sin botón Re-apply en cada mensaje")
  assert.ok(!sala.includes("Legacy · unverified"), "sin badge adicional")
  assert.ok(sala.includes("text-[12px]"), "firma pequeñita 12px")
  // La cajita de quién trabaja sigue pequeña y fija fuera de las burbujas.
  assert.ok(sala.includes('aria-label="Who is working, by name"'), "cajita quién trabaja intacta")
  assert.ok(sala.includes("min-h-[54px]"), "caja fija 54px intacta")
})
