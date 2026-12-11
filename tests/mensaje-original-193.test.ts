import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { buildDraftReply } from "../lib/crm/draft-reply.ts"

const sheet = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
const suggest = readFileSync(new URL("../app/api/crm/messages/suggest/route.ts", import.meta.url), "utf8")

test("§193 al abrir, el scroll ancla en el mensaje ORIGINAL, no en el compositor", () => {
  assert.match(sheet, /originalRef\.current\.scrollIntoView\(\{ block: "start" \}\)/)
  assert.doesNotMatch(sheet, /composerRef\.current\.scrollIntoView/)
})

test("§193 bloque THEIR MESSAGE con cuerpo completo va ANTES de la sugerencia", () => {
  const original = sheet.indexOf('"THEIR MESSAGE"')
  const suggested = sheet.indexOf('"SUGGESTED REPLY')
  assert.ok(original > -1 && suggested > -1 && original < suggested)
  assert.match(sheet, /whiteSpace: "pre-wrap"[^>]*>\{m\.body\}/)
})

test("§193 sin cuerpo: aviso honesto, nada escondido", () => {
  assert.match(sheet, /The message body did not arrive in Copiloto — open it in WhatsApp to read it/)
})

test("§193 el número siempre visible en el encabezado (caso IR)", () => {
  assert.match(sheet, /el número SIEMPRE visible/)
  assert.match(sheet, /m\.direction === "outbound" \? m\.toPhone : m\.fromPhone/)
})

test("§193 sin cuerpo no se inventa sugerencia (local ni IA)", () => {
  assert.equal(buildDraftReply({ body: "", lane: "wa_personal", fn: "taxes" }), "")
  assert.equal(buildDraftReply({ body: "[audio]", lane: "wa_personal", fn: "taxes" }), "")
  assert.match(suggest, /!String\(content\)\.trim\(\)/)
})

test("§193 con cuerpo la sugerencia sigue tailored a ese mensaje", () => {
  const d = buildDraftReply({ body: "Hola, le mando los documentos de taxes esta semana", lane: "wa_personal", fn: "taxes" })
  assert.match(d, /documentos de taxes/)
  const d2 = buildDraftReply({ body: "You can pick us up by 2.15 pm mrs Shah", lane: "sms_transport" })
  assert.match(d2, /2:15 PM/)
})

test("§193 REPLY FROM origen y APPROVE con número exacto intactos", () => {
  assert.match(sheet, /defaultReplyFrom\(m\.lane\)/)
  assert.match(sheet, /APPROVE & QUEUE/)
  assert.match(sheet, /replyFromOption\(replyFrom\)\.number/)
})
