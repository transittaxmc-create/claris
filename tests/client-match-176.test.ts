import { test } from "node:test"
import assert from "node:assert/strict"
import { contactRealName, planClientFile, whatsappThreadUrl } from "../lib/crm/client-match.ts"

const clients = [
  { id: "a", phone: "+1 516-852-6314", name: "Mr. Shah", lane_label: "transport" },
  { id: "b", phone: "3475550100", name: "3475550100", lane_label: "transport" },
]

test("§176 contacto conocido: match por número, nombre en bandeja, sin duplicar", () => {
  const p = planClientFile({ clients, phone: "15168526314", realName: "Mr. Shah", lane: "transport" })
  assert.deepEqual(p, { action: "link", clientId: "a" })
})

test("§176 taxes nuevo: crea archivo taxes con nombre real del contacto", () => {
  const p = planClientFile({ clients, phone: "+13475550199", realName: contactRealName("Rafael Cabrera", "Rafa"), lane: "taxes" })
  assert.deepEqual(p, { action: "create", name: "Rafael Cabrera", phone: "+13475550199", laneLabel: "taxes" })
})

test("§176 sin nombre real: ficha nace con número, no inventa", () => {
  const p = planClientFile({ clients, phone: "9295550111", realName: contactRealName("9295550111", ""), lane: "transport" })
  assert.equal(p.action, "create")
  if (p.action === "create") assert.equal(p.name, "9295550111")
})

test("§176 ficha nombre-número se actualiza al llegar nombre real; carril sube a both", () => {
  const p = planClientFile({ clients, phone: "13475550100", realName: "Sandra López", lane: "taxes" })
  assert.deepEqual(p, { action: "link", clientId: "b", updateName: "Sandra López", updateLane: "both" })
})

test("§176 identidad: nombre claramente otra persona no hereda ficha ajena", () => {
  const p = planClientFile({ clients, phone: "5168526314", realName: "Margaret Sullivan", lane: "transport" })
  assert.equal(p.action, "create")
})

test("§176 tap WhatsApp: deep link al hilo del cliente", () => {
  assert.equal(whatsappThreadUrl("+1 (516) 852-6314"), "https://wa.me/15168526314")
  assert.equal(whatsappThreadUrl("5168526314"), "https://wa.me/15168526314")
  assert.equal(whatsappThreadUrl("123"), "")
})
