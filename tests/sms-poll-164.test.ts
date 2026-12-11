// §164 — SMS: Copiloto baja el historial de InfiniReach y lo pasa por
// el mismo adaptador firmado; sin llave responde el bloqueo exacto.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/crm/incoming/infinireach/poll/route.ts", import.meta.url), "utf8")

test("§164 exige firma del despachador y nombra la llave que falta", () => {
  assert.match(route, /verifyPhoneDispatchSignature/)
  assert.match(route, /infinireach_api_key_not_configured/)
  assert.match(route, /INFINIREACH_API_KEY/)
})

test("§164 lee historial SMS y replay firmado por el adaptador", () => {
  assert.match(route, /\/api\/v1\/messages/)
  assert.match(route, /"channel", "sms"/)
  assert.match(route, /x-webhook-signature/)
  assert.match(route, /\/api\/crm\/incoming\/infinireach"/)
  assert.match(route, /message\.sent/)
  assert.match(route, /message\.inbound/)
})
