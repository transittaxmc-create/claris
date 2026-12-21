import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { formalGreeting, formalName } from "../lib/crm/formal-address.ts"
import {
  parseEditedDrafts,
  resolveReplyDraft,
  shouldApplySuggestion,
  withEditedDraft,
  withoutEditedDraft,
} from "../lib/crm/edited-draft.ts"
import { buildDraftReply } from "../lib/crm/draft-reply.ts"
import { statusMessageText } from "../lib/crm/status-switch.ts"
import { autoReplyText } from "../lib/crm/auto-replies.ts"

/**
 * §288 — Miguel 2026-12-21 09:01 EST: mensajes a clientes formales
 * (Mr. Shah / Mrs. Shah) y editables antes de enviar.
 * Solo fixtures; ningún mensaje a clientes reales.
 */
const MORNING = new Date(2026, 11, 21, 9, 5)
const EVENING = new Date(2026, 11, 21, 19, 30)
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")

test("§288 dirección formal: título guardado manda, nada inventado", () => {
  assert.equal(formalName("Mr. Shah"), "Mr. Shah")
  assert.equal(formalName("Mrs Shah"), "Mrs. Shah")
  assert.equal(formalName("Mr. John Shah"), "Mr. Shah")
  assert.equal(formalName("Laura Bennett"), "Laura Bennett")
  assert.equal(formalName(""), "")
  assert.equal(formalName("+1 516-852-6314"), "")
  assert.equal(formalGreeting("en", "Mr. Shah", MORNING), "Good morning, Mr. Shah")
  assert.equal(formalGreeting("en", "Mrs. Shah", EVENING), "Good evening, Mrs. Shah")
  assert.equal(formalGreeting("es", "Mrs. Shah", MORNING), "Buenos días, Mrs. Shah")
  assert.equal(formalGreeting("en", "", MORNING), "Good morning")
})

test("§288 Mr. Shah formal en sugerencia, status y quick reply", () => {
  const draft = buildDraftReply({
    body: "Please confirm my pickup tomorrow at 6:00 am. Thanks Mr Shah",
    client: { name: "Mr. Shah" },
    now: MORNING,
  })
  assert.match(draft, /^Good morning, Mr\. Shah\. Thank you for your message\./)
  assert.match(draft, /\nMiguel$/)
  assert.equal(
    statusMessageText({ kind: "onmyway", lang: "en", name: "Mr. Shah", pickupTime: "6:00 AM", now: MORNING }),
    "Good morning, Mr. Shah. I am on my way to pick you up. Please let me know if you need anything. Thank you.\nPickup time: 6:00 AM.\n— Miguel",
  )
  assert.equal(
    autoReplyText(undefined, "arrived", "en", { name: "Mr. Shah", now: MORNING }),
    "Good morning, Mr. Shah. I have arrived and I am waiting outside. Please come out when you are ready. Thank you. — Miguel",
  )
})

test("§288 Mrs. Shah formal", () => {
  const draft = buildDraftReply({
    body: "Hello this is Mrs Shah, please confirm tomorrow at 6:00 am",
    client: { name: "Mrs. Shah" },
    now: MORNING,
  })
  assert.match(draft, /^Good morning, Mrs\. Shah\./)
  assert.match(
    statusMessageText({ kind: "arrived", lang: "en", name: "Mrs. Shah", now: MORNING }),
    /^Good morning, Mrs\. Shah\. I have arrived/,
  )
})

test("§288 sin título conocido: nombre completo, sin inventar género/título/apellido", () => {
  const draft = buildDraftReply({
    body: "Hi, I need a ride tomorrow at 6:00 am, 2 passengers",
    client: { name: "Laura Bennett" },
    now: MORNING,
  })
  assert.match(draft, /^Good morning, Laura Bennett\. Thank you for your message\./)
  assert.doesNotMatch(draft, /\b(Mr|Mrs|Ms|Miss)\./)
  assert.doesNotMatch(draft, /^Hi Laura,/m)
  const anon = buildDraftReply({ body: "Hi, I need a ride tomorrow at 6:00 am", now: MORNING })
  assert.match(anon, /^Good morning\. Thank you for your message\./)
  assert.doesNotMatch(anon, /there|Mr\.|Mrs\./)
  const es = statusMessageText({ kind: "arrived", lang: "es", name: "Cliente Ejemplo", now: MORNING })
  assert.match(es, /^Buenos días, Cliente Ejemplo\. Ya llegué/)
  assert.doesNotMatch(es, /esperándolo|recogerlo/)
})

test("§288 editar→guardar→cerrar/reabrir: el texto editado queda intacto", () => {
  let map = parseEditedDrafts(null)
  map = withEditedDraft(map, "msg:fixture-1", "Good morning, Mr. Shah. I will be there at 6:00 AM sharp. Thank you.\nMiguel")
  // cerrar/reabrir = serializar y volver a leer
  const reopened = parseEditedDrafts(JSON.stringify(map))
  assert.equal(
    resolveReplyDraft({ savedEdit: reopened["msg:fixture-1"], cloudDraft: "sugerencia nube", generated: "sugerencia nueva" }),
    "Good morning, Mr. Shah. I will be there at 6:00 AM sharp. Thank you.\nMiguel",
  )
})

test("§288 mensaje/sugerencia nueva no pisa la edición guardada", () => {
  assert.equal(shouldApplySuggestion({ savedEdit: "texto de Miguel", editedInSession: false }), false)
  assert.equal(shouldApplySuggestion({ savedEdit: "", editedInSession: true }), false)
  assert.equal(shouldApplySuggestion({ savedEdit: "", editedInSession: false }), true)
  assert.equal(
    resolveReplyDraft({ savedEdit: "texto de Miguel", cloudDraft: "draft nuevo", generated: "IA nueva" }),
    "texto de Miguel",
  )
})

test("§288 cancelar edición no envía y conserva el original; confirmar encola solo lo editado una vez", () => {
  const mensajes = read("components/copiloto/crm/mensajes.tsx")
  const statusUi = read("components/copiloto/crm/status-switch-ui.tsx")
  const trip = read("components/copiloto/crm/trip-detail.tsx")
  for (const ui of [mensajes, statusUi, trip]) {
    assert.match(ui, /✎ \{tx\("EDIT"\)\}/, "botón EDIT grande visible")
    assert.match(ui, /tx\("SAVE EDIT"\)/, "SAVE EDIT")
    assert.match(ui, /tx\("CANCEL EDIT"\)/, "CANCEL EDIT")
    assert.match(ui, /saveEditedDraft\(/, "la edición guardada persiste")
    assert.match(ui, /loadEditedDraft\(/, "al reabrir manda la edición guardada")
  }
  // CANCEL EDIT solo restaura el snapshot: no encola ni aprueba.
  assert.match(mensajes, /onClick=\{\(\) => \{ setDraft\(editSnapshotRef\.current\); setEditing288\(false\) \}\}/)
  assert.match(statusUi, /onClick=\{\(\) => \{ setBody\(snapshotRef\.current\); setEditing288\(false\) \}\}/)
  assert.match(trip, /onClick=\{\(\) => \{ setMsgText\(msgSnapshotRef\.current\); setMsgEditing288\(false\) \}\}/)
  // Confirmar con edición sin guardar no envía: exige SAVE EDIT.
  assert.match(mensajes, /Tap SAVE EDIT first/)
  assert.match(trip, /Tap SAVE EDIT first/)
  assert.match(statusUi, /disabled=\{sending \|\| editing288/)
  // El texto confirmado es el editado, y la edición se limpia al encolar.
  assert.match(statusUi, /onConfirm\(body\.trim\(\)\)/)
  assert.match(statusUi, /clearEditedDraft\(prepared\.editKey\)/)
  assert.match(mensajes, /clearEditedDraft\(`msg:\$\{m\.id\}`\)/)
  assert.match(trip, /clearEditedDraft\(msgEditKey\)/)
  // Popup de recogida: EDIT REPLY visible.
  assert.match(mensajes, /tx\("EDIT REPLY"\)/)
  // Inbox: SAVE EDIT también guarda en draft_reply (nube).
  assert.match(mensajes, /ctx\.saveMessage\(\{ \.\.\.m, draftReply: text/)
  // Sin edición guardada, la limpieza no rompe el mapa.
  assert.deepEqual(withoutEditedDraft({ a: "x" }, "a"), {})
})

test("§288 vecinos: §287 draft del servidor nace formal; IA formal; How It Works §288", () => {
  const handler = read("lib/crm/incoming-webhook-handler.ts")
  assert.match(handler, /buildDraftReply\(/, "§287 sigue componiendo el draft en el servidor")
  const suggest = read("app/api/crm/messages/suggest/route.ts")
  assert.match(suggest, /Formal and professional/)
  assert.match(suggest, /never invent a title, gender or surname/)
  const hiw = read("components/copiloto/how-it-works-screen.tsx")
  assert.match(hiw, /§288 FORMAL, EDITABLE CLIENT MESSAGES/)
  assert.match(hiw, /288\. FORMAL, EDITABLE CLIENT MESSAGES/)
})
