import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  auditReportMissing,
  isAuditInstruction,
  sliceRepoReadRange,
} from "../lib/crm/agent-full-tools.ts"

test("§256 mensajes.tsx completo por rangos, sin perder ni duplicar líneas", () => {
  const content = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  assert.equal(Buffer.byteLength(content), 120839)
  const chunks: string[] = []
  let start: number | undefined = 1
  let guard = 0
  while (start !== null && guard++ < 100) {
    const r = sliceRepoReadRange(content, { startLine: start })
    assert.equal(r.startLine, start)
    assert.ok(r.endLine >= r.startLine)
    chunks.push(r.text)
    start = r.nextStartLine ?? undefined
    if (r.nextStartLine === null) break
  }
  assert.equal(chunks.join("\n"), content)
})

test("§256 rango explícito y offset/limit nombran el tramo exacto", () => {
  const content = Array.from({ length: 1000 }, (_, i) => `linea ${i + 1}`).join("\n")
  const r = sliceRepoReadRange(content, { startLine: 401, endLine: 450 })
  assert.equal(r.startLine, 401)
  assert.equal(r.endLine, 450)
  assert.equal(r.totalLines, 1000)
  assert.equal(r.nextStartLine, 451)
  assert.ok(r.text.startsWith("linea 401"))
  const o = sliceRepoReadRange(content, { offset: 0, limit: 10 })
  assert.equal(o.endLine, 10)
  assert.equal(o.nextStartLine, 11)
})

test("§256 orden de auditoría y reporte incompleto de la foto 22:27", () => {
  assert.equal(isAuditInstruction("Reacer auditoria"), true)
  assert.equal(isAuditInstruction("inventario pixel por pixel del chat"), true)
  assert.equal(isAuditInstruction("Hi"), false)
  // Claude cerró buscando, sin reporte: incompleto.
  assert.ok(auditReportMissing("Let me search for the JSX patterns directly.").length > 0)
  // Repetir 3 hallazgos no es el inventario.
  assert.ok(auditReportMissing("deliveryChip: orden de condiciones. Date.now() en render. WhatsApp inconsistente.").length > 0)
  const completo = [
    "Pantalla/funciones/botones/lógica: bandeja, detalle, chips.",
    "Hecho: lectura completa por rangos líneas 1–2400 de 2400.",
    "No hecho: nada pendiente de lectura.",
    "Defectos: deliveryChip orden de condiciones.",
    "Corrección: mover el check de indeterminate antes.",
    "Verificación: suite verde y prueba en teléfono.",
    "Sugerencias: dividir mensajes.tsx en módulos.",
  ].join("\n")
  assert.deepEqual(auditReportMissing(completo), [])
})

test("§256 ejecutor y ruta traen rangos y puerta de auditoría", () => {
  const executor = readFileSync(new URL("../lib/crm/full-tool-executor.ts", import.meta.url), "utf8")
  assert.match(executor, /sliceRepoReadRange/)
  assert.match(executor, /nextStartLine/)
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.match(route, /AUDIT_REPORT_ORDER/)
  assert.match(route, /AUDITORÍA INCOMPLETA/)
})
