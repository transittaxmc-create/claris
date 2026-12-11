import { test } from "node:test"
import assert from "node:assert/strict"
import {
  categoryCounts, effectiveCategory, notesWithCategory, notesWithoutCategory,
  peopleInCategory, withCategory,
} from "../lib/crm/person-category.ts"
import { isTombstoned, mergeTombstones, parseTombstones } from "../lib/crm/message-tombstones.ts"
import { whatsappSuggestedApp, whatsappThreadUrl } from "../lib/crm/client-match.ts"
import { clientToRow, rowToClient } from "../lib/crm/crm-cloud.ts"

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"

test("§191 categorías de Miguel: cliente/familia/amigos/hermanos/business/por clasificar", () => {
  const people = [
    { id: "1", personCategory: "client" },
    { id: "2", personCategory: "family" },
    { id: "3", personCategory: "friends" },
    { id: "4", personCategory: "siblings" },
    { id: "5", personCategory: "business" },
    { id: "6", notes: "[Copiloto category: unclassified]" },
    { id: "7" }, // ficha vieja: era cliente, no se degrada sola
  ]
  assert.deepEqual(categoryCounts(people), {
    client: 2, family: 1, friends: 1, siblings: 1, business: 1, unclassified: 1,
  })
  // No cliente fuera de la lista de clientes, en su grupo.
  assert.deepEqual(peopleInCategory(people, "client").map((p) => p.id), ["1", "7"])
  assert.deepEqual(peopleInCategory(people, "family").map((p) => p.id), ["2"])
})

test("§191 reclasificar conserva la ficha y sincroniza marcador en notes (nube)", () => {
  const c = withCategory({ id: "9", name: "Sandra", notes: "Taxes 2025" }, "family")
  assert.equal(c.personCategory, "family")
  assert.equal(notesWithoutCategory(c.notes), "Taxes 2025")
  assert.equal(effectiveCategory({ notes: c.notes }), "family")
  const back = withCategory(c, "client")
  assert.equal(effectiveCategory(back), "client")
  assert.equal(notesWithoutCategory(back.notes), "Taxes 2025")
  assert.equal(notesWithCategory("", "unclassified"), "[Copiloto category: unclassified]")
})

test("§191 la categoría viaja a la nube y vuelve (columna + marcador)", () => {
  const row = clientToRow({
    id: "9", name: "Ana", company: "", phone: "5165550100", email: "", status: "Lead",
    source: "WhatsApp", notes: "hola", nextContact: "", accountNumber: "", photos: [],
    createdAt: "2026-12-11T00:00:00Z", personCategory: "siblings",
  })
  assert.equal(row.person_category, "siblings")
  assert.match(row.notes, /\[Copiloto category: siblings\]$/)
  // Sin columna (migración sin pegar) el marcador basta.
  const { person_category: _pc, ...legacy } = row
  assert.equal(rowToClient(legacy as never).personCategory, "siblings")
  assert.equal(rowToClient(row as never).personCategory, "siblings")
})

test("§191 tumba: borrado no resucita por id ni por ext_id del poller", () => {
  const tombs = mergeTombstones(parseTombstones([{ id: "m1", extId: "", at: "t" }]),
    [{ id: "m1", extId: "wamid.123", at: "t" }, { id: "m2", extId: "wamid.9", at: "t" }])
  assert.equal(tombs.length, 2)
  assert.equal(isTombstoned(tombs, { id: "m1" }), true)
  assert.equal(isTombstoned(tombs, { id: "otro", extId: "wamid.123" }), true)
  assert.equal(isTombstoned(tombs, { id: "otro", ext_id: "wamid.9" }), true)
  assert.equal(isTombstoned(tombs, { id: "vivo", extId: "wamid.777" }), false)
})

test("§191 WhatsApp: la app se elige, no se impone (chat vacío de Miguel)", () => {
  assert.equal(whatsappSuggestedApp("wa_personal"), "normal")
  assert.equal(whatsappThreadUrl("5168526314", "wa_personal", IPHONE, undefined, "business"),
    "whatsapp-business://send?phone=15168526314")
  assert.equal(whatsappThreadUrl("5168526314", "wa_business_transport", IPHONE, undefined, "normal"),
    "whatsapp://send?phone=15168526314")
})
