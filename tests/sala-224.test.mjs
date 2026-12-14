import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
test("§224 enviar no vacía el hilo en la nube", () => {
  assert.ok(ws.includes("saveCloud(threadId, participants, finalMessages, topicNotes, mode, coordinator)"))
  assert.ok(!ws.includes("saveCloud(threadId, activeIds, [], topicNotes, mode, coordinator)"))
})
test("§224 hilo nuevo avisa y nadie encendido se ve", () => {
  assert.ok(ws.includes("Hay actividad nueva en la sala"))
  assert.ok(ws.includes("Ningún agente está encendido en esta sala — enciende uno con su switch"))
})
test("§224 al abrir, hilo local vacío no tapa el hilo con mensajes", () => {
  assert.ok(ws.includes("chooseInitialSalaThread(list, localId)"))
  assert.ok(ws.includes("mergeThreadMessages(readLocal(active.id), active.messages)"))
})
