// §249 Diseño amplio sin bolita (Miguel 2026-12-13 ~19:13 EST + auditoría Claude).
// Ejecutar: node --experimental-strip-types --test tests/sala-249-diseno-amplio.test.ts
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const src = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

test("§249 líneas de evento sin bolita ni columna de hora; hora al final, ancho completo", () => {
  assert.ok(!src.includes('w-[58px]'), "columna hora 58px fuera")
  const eventBlock = src.slice(src.indexOf('if (message.role === "event") return ('), src.indexOf('const userOrigin'))
  assert.ok(!eventBlock.includes("rounded-full"), "sin bolita en evento")
  assert.ok(eventBlock.includes('className="w-full px-2"'), "texto todo el ancho (§275)")
  assert.ok(eventBlock.indexOf("message.content") < eventBlock.indexOf("exactTime(message.at)"), "hora al final")
  assert.ok(eventBlock.includes("text-[14px]"), "evento una línea pequeña 14px (§275)")
})

test("§249 letra mínima: nada de 9/13px ni text-xs; firma 12px pequeñita §275", () => {
  assert.ok(!src.includes("text-[9px]"))
  assert.ok(src.includes("text-[12px]"), "firma mínima pequeñita que pidió Miguel §275")
  assert.ok(!src.includes("text-[13px]"))
  assert.ok(!src.includes("text-xs"))
  assert.ok(src.includes("text-[11px]"), "badges 11px")
})

test("§249 brief colapsado por defecto y tope 25dvh (conversación ≥65%)", () => {
  assert.ok(src.includes("const [panelsOpen, setPanelsOpen] = useState(false)"))
  assert.ok(src.includes("max-h-[18dvh]"))
  assert.ok(!src.includes("max-h-[42dvh]"))
})

test("§249 A−/A+ letra ajustable y cuadrito agente 15px", () => {
  assert.ok(src.includes("A−") && src.includes("A+"))
  assert.ok(src.includes("fontScale"))
  assert.ok(src.includes('truncate text-[17px] font-bold'))
})
