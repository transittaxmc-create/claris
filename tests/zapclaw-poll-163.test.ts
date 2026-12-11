// §163 — llegada WhatsApp sin panel: Copiloto baja el historial de
// ZapClaw con la llave del servidor y lo pasa por el mismo webhook.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/crm/incoming/zapclaw/poll/route.ts", import.meta.url), "utf8")

test("§163 la bajada exige la firma del despachador, nunca abierta", () => {
  assert.match(route, /verifyPhoneDispatchSignature/)
  assert.match(route, /invalid_dispatch_signature/)
})

test("§163 lee historial de ambas cuentas y replays por el webhook firmado", () => {
  assert.match(route, /\/api\/v1\/send\/messages/)
  assert.match(route, /zapclawAccountsFromEnv/)
  assert.match(route, /x-zapclaw-signature/)
  assert.match(route, /\/api\/crm\/incoming\/zapclaw"/)
  assert.match(route, /message\.received/)
  assert.match(route, /message\.echo/)
})

test("§163 no inventa enviados: salientes fallidos/pendientes se saltan", () => {
  assert.match(route, /"failed", "indeterminate", "pending", "queued"/)
})

test("§166 el wamid con padding base64 se canoniza, no muere en 400", () => {
  assert.match(route, /replace\(\/=\+\$\/, ""\)/)
  const webhook = readFileSync(new URL("../app/api/crm/incoming/zapclaw/route.ts", import.meta.url), "utf8")
  assert.match(webhook, /message_id \|\| ""\)\.replace\(\/=\+\$\/, ""\)/)
})

test("§166 el poll nombra el motivo de error y nunca pierde el record vacío", () => {
  assert.match(route, /errorReasons/)
  assert.match(route, /\[WhatsApp " \+ type \+ " message\]/)
  assert.match(route, /contactUserId/)
})
