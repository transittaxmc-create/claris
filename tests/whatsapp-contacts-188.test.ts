import { test } from "node:test"
import assert from "node:assert/strict"
import { whatsappAppLabel, whatsappThreadUrl } from "../lib/crm/client-match.ts"
import { parseVCardContacts, pickerContactsToExtracted, planContactImport } from "../lib/crm/contact-import.ts"

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"
const SAMSUNG = "Mozilla/5.0 (Linux; Android 15; SM-S948U) AppleWebKit/537.36 Chrome/130 Mobile"

test("§188 iPhone taxes 8109: abre WhatsApp normal, NO Business", () => {
  assert.equal(whatsappThreadUrl("+1 516-852-6314", "wa_personal", IPHONE), "whatsapp://send?phone=15168526314")
  assert.equal(whatsappAppLabel("wa_personal"), "Open in WhatsApp (8109)")
})

test("§188 iPhone transporte 1400: abre WhatsApp Business", () => {
  assert.equal(whatsappThreadUrl("5168526314", "wa_business_transport", IPHONE), "whatsapp-business://send?phone=15168526314")
  assert.equal(whatsappAppLabel("wa_business_transport"), "Open in WhatsApp Business (1400)")
})

test("§188 Samsung: intent con package exacto por línea + fallback wa.me", () => {
  const personal = whatsappThreadUrl("5168526314", "wa_personal", SAMSUNG)
  assert.ok(personal.includes("package=com.whatsapp;"), personal)
  assert.ok(!personal.includes("com.whatsapp.w4b"), personal)
  const business = whatsappThreadUrl("5168526314", "wa_business_transport", SAMSUNG)
  assert.ok(business.includes("package=com.whatsapp.w4b;"), business)
  assert.ok(business.includes(encodeURIComponent("https://wa.me/15168526314")), business)
})

test("§188 sin línea conocida o computadora: wa.me; número corto: nada", () => {
  assert.equal(whatsappThreadUrl("5168526314", undefined, IPHONE), "https://wa.me/15168526314")
  assert.equal(whatsappThreadUrl("5168526314", "wa_personal", "Mozilla/5.0 (Macintosh)"), "https://wa.me/15168526314")
  assert.equal(whatsappThreadUrl("123", "wa_personal", IPHONE), "")
})

const VCF = [
  "BEGIN:VCARD", "VERSION:3.0", "FN:Mr. Shah", "TEL;type=CELL:+1 516-852-6314", "END:VCARD",
  "BEGIN:VCARD", "VERSION:3.0", "N:López;Sandra;;;", "TEL:3475550100", "EMAIL:sandra@example.com", "END:VCARD",
  "BEGIN:VCARD", "VERSION:3.0", "FN:Sin Telefono", "END:VCARD",
].join("\r\n")

test("§188 .vcf del iPhone: nombre/teléfono/email leídos, sin inventar", () => {
  const contacts = parseVCardContacts(VCF)
  assert.equal(contacts.length, 3)
  assert.equal(contacts[0].name, "Mr. Shah")
  assert.equal(contacts[1].name, "Sandra López")
  assert.equal(contacts[1].email, "sandra@example.com")
})

test("§188 contactos del teléfono cruzan: completa ficha-número, no duplica, carril del mensaje", () => {
  const clients = [{ id: "b", phone: "3475550100", name: "3475550100", lane_label: "transport", listTag: "" }]
  const messages = [{ clientId: "", fromPhone: "15168526314", lane: "wa_personal", fn: "taxes" }]
  const plan = planContactImport(parseVCardContacts(VCF), clients as never, messages as never, "")
  const sandra = plan.find((i) => i.contact.name === "Sandra López")
  assert.equal(sandra?.action, "update")
  assert.ok(sandra?.fills.some((f) => f.field === "name" && f.value === "Sandra López"))
  const shah = plan.find((i) => i.contact.name === "Mr. Shah")
  assert.equal(shah?.action, "create-linked")
  assert.equal(shah?.laneHint, "taxes")
  const sinTel = plan.find((i) => i.contact.name === "Sin Telefono")
  assert.equal(sinTel?.action, "skip")
})

test("§188 selector Samsung: contactos elegidos → limpios y sin duplicar por número", () => {
  const contacts = pickerContactsToExtracted([
    { name: ["Mr. Shah"], tel: ["+1 (516) 852-6314", "5168526314"], email: [] },
    { name: [], tel: ["9295550111"] },
  ])
  assert.equal(contacts.length, 2)
  assert.equal(contacts[0].name, "Mr. Shah")
})

import { REPLY_FROM_OPTIONS, defaultReplyFrom, replyFromOption } from "../lib/crm/reply-from.ts"

test("§189 responder desde: origen preseleccionado por línea", () => {
  assert.equal(defaultReplyFrom("wa_personal"), "wa_personal")
  assert.equal(defaultReplyFrom("wa_business_transport"), "wa_business_transport")
  assert.equal(defaultReplyFrom("sms_transport"), "sms_transport")
  assert.equal(replyFromOption("wa_personal").number, "(934) 200-8109")
  assert.equal(replyFromOption("wa_business_transport").number, "(934) 208-1400")
})

test("§189 número de Google: opción honesta, no conectado, nunca defecto", () => {
  const g = REPLY_FROM_OPTIONS.find((o) => o.id === "google_voice")
  assert.equal(g?.mode, "not-connected")
  assert.notEqual(defaultReplyFrom("google_voice"), "google_voice")
})

test("§189 WhatsApp 8109 con texto listo para que Miguel toque enviar", () => {
  assert.equal(
    whatsappThreadUrl("5168526314", "wa_personal", IPHONE, "Hola, gracias"),
    "whatsapp://send?phone=15168526314&text=Hola%2C%20gracias",
  )
})
