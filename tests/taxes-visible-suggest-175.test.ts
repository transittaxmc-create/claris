import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { buildDraftReply } from "../lib/crm/draft-reply.ts"

test("§175 audio placeholder: respuesta propia al audio, no formulario genérico", () => {
  const d = buildDraftReply({ body: "[audio]", fromName: "Rafael Cabrera", lane: "wa_personal", fn: "taxes", mediaTypes: ["audio"] })
  assert.match(d, /recibí su audio/i)
  assert.doesNotMatch(d, /Dirección de recogida|Pickup address|reservación solo me faltan/i)
  assert.match(d, /Miguel$/)
})

test("§175 conversación Taxes: responde a ese contenido, cita lo escrito", () => {
  const d = buildDraftReply({ body: "Voy llamar a Chago para ver si puede pasártelo", fromName: "Rafael Cabrera", lane: "wa_personal", fn: "taxes" })
  assert.match(d, /Chago/)
  assert.doesNotMatch(d, /Thanks for reaching out|What can we help/i)
})

test("§175 lista newest-first y sin genérico guardado en zapclaw", () => {
  const mensajes = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  assert.match(mensajes, /pendientes del MÁS NUEVO al más viejo/)
  assert.doesNotMatch(mensajes, /pa === 0 \? \(a\.createdAt/)
  const zap = readFileSync(new URL("../app/api/crm/incoming/zapclaw/route.ts", import.meta.url), "utf8")
  assert.doesNotMatch(zap, /Thanks for reaching out\. What can we help you with\?/)
  const suggest = readFileSync(new URL("../app/api/crm/messages/suggest/route.ts", import.meta.url), "utf8")
  assert.match(suggest, /audio_not_transcribable/)
  assert.match(suggest, /Never a generic/)
})
