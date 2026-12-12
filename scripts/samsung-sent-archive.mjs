#!/usr/bin/env node
// §200 punto 4 — convierte la lectura de enviados del Samsung
// (message.search, JSON por stdin) en payloads de archivo para la
// puerta CRM. SOLO imprime: no hace red, no envía nada a clientes.
// Uso: node --experimental-strip-types scripts/samsung-sent-archive.mjs < lectura.json
import { samsungSentPayloads } from "../lib/crm/samsung-sent-archive.ts"

const raw = await new Promise((resolve) => {
  let buf = ""
  process.stdin.on("data", (c) => { buf += c })
  process.stdin.on("end", () => resolve(buf))
})
let parsed
try { parsed = JSON.parse(raw || "[]") } catch {
  console.error(JSON.stringify({ ok: false, error: "invalid_json" }))
  process.exit(2)
}
const messages = Array.isArray(parsed) ? parsed : parsed.messages || []
const payloads = samsungSentPayloads(messages, process.env.BUSINESS_LINE || "19342081400")
console.log(JSON.stringify({ ok: true, count: payloads.length, payloads }, null, 2))
