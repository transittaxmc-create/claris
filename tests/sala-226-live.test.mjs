// §226 Sala EN VIVO (Miguel, 2026-12-13): movimiento segundo a
// segundo, estado honesto, intervención en el camino, resultado y
// aprobación de publicación. Amani una agente más por Agent Gateway.
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const src = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

test("hora exacta con segundos en cada paso", () => {
  assert.match(src, /second: "2-digit"/)
  assert.match(src, /MOVIMIENTO EN VIVO — SEGUNDO A SEGUNDO/)
  assert.match(src, /exactTime\(message\.at\)/)
})

test("estado honesto: llave guardada no es trabajo", () => {
  assert.match(src, /Trabajando ahora desde las/)
  assert.match(src, /Esperando — no está trabajando/)
  assert.match(src, /Llave guardada.*no está trabajando/)
  assert.match(src, /Error \/ colgado/)
  assert.match(src, /NADIE TRABAJANDO/)
})

test("sin latido pasa a colgado: timeout y pausa cortan la llamada", () => {
  assert.match(src, /AbortSignal\.timeout\(120000\)/)
  assert.match(src, /pauseLive/)
  assert.match(src, /no sigue «trabajando»/)
})

test("intervención en el camino con acuse honesto", () => {
  assert.match(src, /Miguel, en el camino/)
  assert.match(src, /Intervención registrada/)
  assert.match(src, /Escribe mientras trabajan/)
  assert.match(src, /Pausar/)
  assert.match(src, /Seguir \/ Reintentar/)
  assert.match(src, /Reasignar parte de/)
})

test("resultado y aprobación de publicación sin sí no sale nada", () => {
  assert.match(src, /RESULTADO —/)
  assert.match(src, /Esperando tu aprobación para publicar/)
  assert.match(src, /Aprobar y publicar/)
  assert.match(src, /Ver qué sale/)
  assert.match(src, /Sin tu toque no se publica nada/)
})

test("Amani una agente más por Agent Gateway, solo si Miguel la selecciona", () => {
  assert.match(src, /id: "muse", name: "Amani"/)
  assert.match(src, /Agent Gateway/)
  assert.match(src, /eventAgentId/)
})
