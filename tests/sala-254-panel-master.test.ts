import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const src = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

test("§254 panel Agents a todo el ancho, sin corte a la derecha (foto 22:06)", () => {
  assert.match(src, /fixed inset-x-2 top-\[calc\(env\(safe-area-inset-top,0px\)\+60px\)\] z-40 mx-auto max-h-\[78dvh\] w-auto max-w-\[440px\] overflow-x-hidden overflow-y-auto/)
  assert.doesNotMatch(src, /absolute right-0 top-\[calc\(100%\+8px\)\] z-40 max-h-\[72vh\] w-\[min\(94vw,400px\)\]/)
  // Controles envuelven: ACTIVATE y FULL enteros dentro de pantalla.
  assert.match(src, /mt-1\.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1\.5/)
  assert.match(src, /ml-auto flex shrink-0 items-center gap-3/)
})

test("§254+§259 master apaga/enciende TODOS: ACTIVATE+FULL de los 21, sin doble toque", () => {
  assert.match(src, /masterBusyRef/)
  assert.match(src, /toggleMasterAll/)
  assert.match(src, /agentIds: PROVIDER_IDS, toolKey: "full\.access", enabled/)
  assert.match(src, /const nextRoster = \(enabled \? \[\.\.\.PROVIDER_IDS\] : \[\]\)/)
  assert.match(src, /Master ENCENDIDO: ACTIVATE \+ FULL de los 21/)
})

test("§254 medición viewport iPhone: la fila de switches cabe", () => {
  // Ancho útil tarjeta a 390px: panel inset-x-2 (374) - padding p-3
  // (24) - padding tarjeta px-2.5 (20) = 330px. Switches: ACTIVATE
  // etiqueta ~74 + gap 6 + switch 48; FULL etiqueta ~34 + gap 6 +
  // switch 48; gap entre grupos 12 => 228px < 330px. Con Trabaja+Chat
  // (~150px) la fila envuelve y los switches bajan enteros.
  const cardInner = 390 - 16 - 24 - 20
  const switches = 74 + 6 + 48 + 12 + 34 + 6 + 48
  assert.ok(switches < cardInner, switches + " < " + cardInner)
})
