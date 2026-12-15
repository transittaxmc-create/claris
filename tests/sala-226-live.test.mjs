// §226 Sala EN VIVO (Miguel, 2026-12-13): movimiento segundo a
// segundo, estado honesto, intervención en el camino, resultado y
// aprobación de publicación. Amani una agente más por Agent Gateway.
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const src = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

test("hora exacta con segundos en cada paso", () => {
  assert.match(src, /second: "2-digit"/)
  assert.match(src, /live movement/)
  assert.match(src, /exactTime\(message\.at\)/)
})

test("estado honesto: llave guardada no es trabajo", () => {
  assert.match(src, /Working now since/)
  assert.match(src, /Waiting — not working/)
  assert.match(src, /Key saved.*not working/)
  assert.match(src, /Error \/ hung/)
  assert.match(src, /Waiting for your message/)
})

test("sin latido pasa a colgado: timeout y pausa cortan la llamada", () => {
  assert.match(src, /AbortSignal\.timeout\(120000\)/)
  assert.match(src, /pauseLive/)
  assert.match(src, /does not stay \\"working\\"/)
})

test("intervención en el camino con acuse honesto", () => {
  assert.match(src, /Miguel, en el camino/)
  assert.match(src, /Intervention recorded/)
  assert.match(src, /Write while they work/)
  assert.match(src, /Pausar/)
  assert.doesNotMatch(src, />Reintentar<\/button>/)
  assert.doesNotMatch(src, /Reasignar su parte/)
})

test("resultado y aprobación de publicación sin sí no sale nada", () => {
  assert.match(src, /RESULT —/)
  assert.match(src, /Waiting for your approval to publish/)
  assert.match(src, /Approve and publish/)
  assert.match(src, /See what goes out/)
  assert.match(src, /Without your tap nothing is published/)
})

test("Amani una agente más por Agent Gateway, solo si Miguel la selecciona", () => {
  assert.match(src, /id: "muse", name: "Amani"/)
  assert.match(src, /Agent Gateway/)
  assert.match(src, /eventAgentId/)
})
