import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  cleanExtractedContact,
  parseContactsCsv,
  planContactImport,
  scrubSsnFromText,
  type ExtractedContact,
} from "../lib/crm/contact-import.ts"
import { parseContactsXlsx } from "../lib/crm/contact-import-xlsx.ts"
import { parseContactDocResponse } from "../lib/crm/contact-doc.ts"

// §125 — Importación de contactos para completar las fichas de la
// lista de clientes actuales (orden de Miguel, 2026-12-08 ~12:47
// EST) + su precisión de las 12:48: la ficha TIENE campo de Social
// pero el DATO no se pone — la importación NUNCA extrae ni guarda un
// Social aunque el documento lo trajera. Camino completo probado:
// documento → extracción → cruce por número → plan de la vista
// previa (completar ficha / ficha nueva propuesta / omitido).

/* ---------- extracción: CSV ---------- */

const CSV = [
  "Name,Phone,Email,Company,Address,SSN,Notes",
  'Margaret Sullivan,516-555-0142,margaret@example.com,,"12 Oak St, Massapequa NY",123-45-6789,Prefers mornings',
  "Tomás Herrera,(631) 555-8810,,,,987-65-4321,",
  "New Client One,3474089770,new@example.com,ABC LLC,5 Pine Ave,,Call after 5pm - SSN 111-22-3333 on file",
  "No Phone Person,,,,,,",
  "Dup Entry,1 (516) 555-0142,,,,,duplicate row",
].join("\n")

test("csv: lee la lista, deduplica por número y JAMÁS deja pasar un Social", () => {
  const contacts = parseContactsCsv(CSV)
  assert.equal(contacts.length, 4) // Margaret (fusionada con su duplicado), Tomás, New Client One, No Phone
  const all = JSON.stringify(contacts)
  assert.ok(!all.includes("123-45-6789"), "el Social de la columna SSN no entra")
  assert.ok(!all.includes("987-65-4321"), "el Social de Tomás no entra")
  assert.ok(!all.includes("111-22-3333"), "el Social escrito en notas se redacta")
  const margaret = contacts.find((c) => c.name === "Margaret Sullivan")!
  assert.equal(margaret.email, "margaret@example.com")
  assert.equal(margaret.address, "12 Oak St, Massapequa NY")
  assert.equal(margaret.notes, "Prefers mornings")
  const nco = contacts.find((c) => c.name === "New Client One")!
  assert.equal(nco.company, "ABC LLC")
  assert.ok(nco.notes.includes("[removed]"))
})

test("csv: encabezados en español (Nombre/Teléfono/Dirección/Correo/Seguro Social)", () => {
  const csv = "Nombre,Teléfono,Correo,Dirección,Seguro Social\nAna Pérez,516 555 9000,ana@example.com,1 Main St,222-33-4444"
  const contacts = parseContactsCsv(csv)
  assert.equal(contacts.length, 1)
  assert.equal(contacts[0].name, "Ana Pérez")
  assert.equal(contacts[0].email, "ana@example.com")
  assert.equal(contacts[0].address, "1 Main St")
  assert.ok(!JSON.stringify(contacts).includes("222-33-4444"))
})

test("csv sin encabezados: detecta el teléfono por su forma", () => {
  const contacts = parseContactsCsv("John Doe,5165550133\nJane Roe,(516) 555-0134")
  assert.equal(contacts.length, 2)
  assert.equal(contacts[0].name, "John Doe")
  assert.equal(contacts[1].phone, "(516) 555-0134")
})

test("limpieza: una llave ssn/social en la fuente se descarta sin leerse", () => {
  const c = cleanExtractedContact({ name: "Eva", phone: "5165550100", ssn: "999-88-7777", socialSecurityNumber: "999-88-7777", notes: "ok" })
  assert.ok(c)
  assert.ok(!("ssn" in c))
  assert.ok(!JSON.stringify(c).includes("999-88-7777"))
  assert.equal(scrubSsnFromText("call 123 45 6789 back"), "call [removed] back")
})

/* ---------- extracción: XLSX (zip construido en la prueba) ---------- */

const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()
function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function buildXlsx(files: Record<string, string>): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, "utf8")
    const nameBuf = Buffer.from(name, "utf8")
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8); local.writeUInt16LE(0, 10); local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28)
    locals.push(local, nameBuf, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8); central.writeUInt16LE(0, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28); central.writeUInt16LE(0, 30); central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34); central.writeUInt16LE(0, 36); central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const centralBuf = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(Object.keys(files).length, 8); eocd.writeUInt16LE(Object.keys(files).length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12); eocd.writeUInt32LE(offset, 16); eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, centralBuf, eocd])
}

test("xlsx: lee la primera hoja con sharedStrings y mapea los encabezados", () => {
  const shared = ["Name", "Phone", "Address", "SSN", "Rosa Jiménez", "22 River Rd", "Luis Vega", "9 Hill St"]
  const sharedXml = `<?xml version="1.0"?><sst>${shared.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`
  const row = (r: number, cells: string) => `<row r="${r}">${cells}</row>`
  const sc = (ref: string, idx: number) => `<c r="${ref}" t="s"><v>${idx}</v></c>`
  const sheetXml = `<?xml version="1.0"?><worksheet><sheetData>${
    row(1, sc("A1", 0) + sc("B1", 1) + sc("C1", 2) + sc("D1", 3))
  }${row(2, sc("A2", 4) + `<c r="B2"><v>8453909343</v></c>` + sc("C2", 5) + `<c r="D2"><v>321-54-9876</v></c>`)
  }${row(3, sc("A3", 6) + `<c r="B3"><v>5165550142</v></c>` + sc("C3", 7) + `<c r="D3"><v>111-22-3333</v></c>`)
  }</sheetData></worksheet>`
  const xlsx = buildXlsx({ "xl/sharedStrings.xml": sharedXml, "xl/worksheets/sheet1.xml": sheetXml })
  const contacts = parseContactsXlsx(new Uint8Array(xlsx))
  assert.equal(contacts.length, 2)
  assert.equal(contacts[0].name, "Rosa Jiménez")
  assert.equal(contacts[0].phone, "8453909343")
  assert.equal(contacts[0].address, "22 River Rd")
  assert.equal(contacts[1].name, "Luis Vega")
  const all = JSON.stringify(contacts)
  assert.ok(!all.includes("321-54-9876") && !all.includes("111-22-3333"), "la columna Social del Excel tampoco entra")
})

/* ---------- extracción: respuesta del lector de documentos ---------- */

test("documento (PDF/foto): el parser aplica la lista blanca y bota el Social", () => {
  const raw = "```json\n" + JSON.stringify({
    contacts: [
      { name: "Rosa Jiménez", phone: "845-390-9343", email: null, company: null, address: "22 River Rd", notes: null, ssn: "321-54-9876" },
      { name: "Sin Telefono", phone: null, email: null, company: null, address: null, notes: "SSN 444-55-6666" },
    ],
  }) + "\n```"
  const contacts = parseContactDocResponse(raw)
  assert.equal(contacts.length, 2)
  assert.ok(!JSON.stringify(contacts).includes("321-54-9876"))
  assert.ok(!JSON.stringify(contacts).includes("444-55-6666"))
  assert.equal(contacts[0].address, "22 River Rd")
})

/* ---------- el cruce: el plan de la vista previa ---------- */

const CLIENTS = [
  // El caso real de hoy: la ficha nació de los mensajes del 8109 y
  // quedó con el PURO NÚMERO por nombre, sin más datos.
  { id: "c1", name: "18453909343", phone: "+1 (845) 390-9343", email: "", company: "", address: "", notes: "" },
  { id: "c2", name: "Margaret Sullivan", phone: "5165550142", email: "margaret@example.com", company: "", address: "12 Oak St, Massapequa NY", notes: "Prefers mornings" },
]
const MESSAGES = [
  { fromPhone: "13474089770", clientId: "", lane: "wa_personal", fn: "taxes" },
  { fromPhone: "+1 347-408-9770", clientId: "", lane: "wa_personal", fn: "taxes" },
  { fromPhone: "19342081400", clientId: "c9", lane: "sms", fn: "" }, // ya tiene dueño: no cuenta
]

test("plan: número con ficha de puro número → UPDATE que pone el nombre y los datos vacíos", () => {
  const contacts: ExtractedContact[] = [
    { name: "Rosa Jiménez", phone: "845-390-9343", email: "rosa@example.com", company: "", address: "22 River Rd", notes: "" },
  ]
  const plan = planContactImport(contacts, CLIENTS, MESSAGES)
  assert.equal(plan.length, 1)
  assert.equal(plan[0].action, "update")
  assert.equal(plan[0].clientId, "c1")
  assert.deepEqual(plan[0].fills.map((f) => f.field), ["name", "email", "address"])
  assert.equal(plan[0].fills[0].value, "Rosa Jiménez")
})

test("plan: ficha ya completa con esos datos → SKIP already_complete (no se toca)", () => {
  const contacts: ExtractedContact[] = [
    { name: "Margaret Sullivan", phone: "516-555-0142", email: "margaret@example.com", company: "", address: "12 Oak St, Massapequa NY", notes: "Prefers mornings" },
  ]
  const plan = planContactImport(contacts, CLIENTS, MESSAGES)
  assert.equal(plan[0].action, "skip")
  assert.equal(plan[0].reason, "already_complete")
})

test("plan: número con mensajes sin ficha → CREATE-LINKED con su carril (impuestos)", () => {
  const contacts: ExtractedContact[] = [
    { name: "New Client One", phone: "3474089770", email: "new@example.com", company: "ABC LLC", address: "5 Pine Ave", notes: "" },
  ]
  const plan = planContactImport(contacts, CLIENTS, MESSAGES)
  assert.equal(plan[0].action, "create-linked")
  assert.equal(plan[0].messageCount, 2)
  assert.equal(plan[0].laneHint, "taxes")
})

test("plan: número desconocido → CREATE-NEW; sin teléfono → SKIP no_phone", () => {
  const contacts: ExtractedContact[] = [
    { name: "Tomás Herrera", phone: "(631) 555-8810", email: "", company: "", address: "", notes: "" },
    { name: "No Phone Person", phone: "", email: "", company: "", address: "", notes: "" },
  ]
  const plan = planContactImport(contacts, CLIENTS, MESSAGES)
  assert.equal(plan[0].action, "create-new")
  assert.equal(plan[1].action, "skip")
  assert.equal(plan[1].reason, "no_phone")
})

test("plan completo del CSV de ejemplo: 1 update/create por categoría, sin duplicar fichas", () => {
  const plan = planContactImport(parseContactsCsv(CSV), CLIENTS, MESSAGES)
  const byName = new Map(plan.map((p) => [p.contact.name, p.action]))
  assert.equal(byName.get("Margaret Sullivan"), "skip") // su ficha ya tiene todo
  assert.equal(byName.get("New Client One"), "create-linked")
  assert.equal(byName.get("Tomás Herrera"), "create-new")
  assert.equal(byName.get("No Phone Person"), "skip")
})

/* ---------- el indicador de lista (orden 12:51 EST) ---------- */

test("plan: el indicador elegido viaja en cada ítem y manda sobre la ficha", () => {
  const contacts: ExtractedContact[] = [
    { name: "New Client One", phone: "3474089770", email: "new@example.com", company: "ABC LLC", address: "5 Pine Ave", notes: "" },
  ]
  const plan = planContactImport(contacts, CLIENTS, MESSAGES, "Island City Transit")
  assert.equal(plan[0].action, "create-linked")
  assert.equal(plan[0].listTag, "Island City Transit")
  assert.equal(plan[0].appliesTag, true)
})

test("plan: ficha completa pero de OTRA lista (o sin lista) → UPDATE solo por el indicador", () => {
  const contacts: ExtractedContact[] = [
    { name: "Margaret Sullivan", phone: "516-555-0142", email: "margaret@example.com", company: "", address: "12 Oak St, Massapequa NY", notes: "Prefers mornings" },
  ]
  const tagged = planContactImport(contacts, CLIENTS, MESSAGES, "Ground Transportation")
  assert.equal(tagged[0].action, "update")
  assert.equal(tagged[0].fills.length, 0)
  assert.equal(tagged[0].appliesTag, true)
  const already = planContactImport(contacts, [{ ...CLIENTS[1], listTag: "Ground Transportation" }], MESSAGES, "Ground Transportation")
  assert.equal(already[0].action, "skip")
  assert.equal(already[0].reason, "already_complete")
  const untaggedArg = planContactImport(contacts, CLIENTS, MESSAGES)
  assert.equal(untaggedArg[0].action, "skip", "sin indicador elegido el comportamiento anterior no cambia")
})

test("plan §139: la cuarta lista — Brakha Group Tax Services — se acepta y se guarda igual que las demás", () => {
  const contacts: ExtractedContact[] = [
    { name: "New Client One", phone: "3474089770", email: "new@example.com", company: "ABC LLC", address: "5 Pine Ave", notes: "" },
  ]
  const plan = planContactImport(contacts, CLIENTS, MESSAGES, "Brakha Group Tax Services")
  assert.equal(plan[0].action, "create-linked")
  assert.equal(plan[0].listTag, "Brakha Group Tax Services")
  assert.equal(plan[0].appliesTag, true)
  // Ficha completa de otra lista → UPDATE solo por el indicador, igual que con las de transporte.
  const done: ExtractedContact[] = [
    { name: "Margaret Sullivan", phone: "516-555-0142", email: "margaret@example.com", company: "", address: "12 Oak St, Massapequa NY", notes: "Prefers mornings" },
  ]
  const tagged = planContactImport(done, CLIENTS, MESSAGES, "Brakha Group Tax Services")
  assert.equal(tagged[0].action, "update")
  assert.equal(tagged[0].listTag, "Brakha Group Tax Services")
  assert.equal(tagged[0].appliesTag, true)
  // Y una ficha que ya lleva esa etiqueta no se vuelve a tocar por el indicador.
  const already = planContactImport(done, [{ ...CLIENTS[1], listTag: "Brakha Group Tax Services" }], MESSAGES, "Brakha Group Tax Services")
  assert.equal(already[0].action, "skip")
  assert.equal(already[0].reason, "already_complete")
})

/* ---------- pines de fuente: el campo Social y la hoja ---------- */

test("fuente: la ficha tiene campo ssn EXTRA y la hoja de importación está montada en CLIENTES", () => {
  const types = readFileSync(new URL("../components/copiloto/crm/types.ts", import.meta.url), "utf8")
  assert.ok(types.includes('"ssn"'), "ssn está en CLIENT_EXTRA_FIELDS (solo dispositivo, no viaja a la nube)")
  assert.ok(types.includes("ssn: string"))
  const clientes = readFileSync(new URL("../components/copiloto/crm/clientes.tsx", import.meta.url), "utf8")
  assert.ok(clientes.includes("ContactImportSheet"), "la hoja de importación se monta desde la pestaña de clientes")
  assert.ok(clientes.includes("Social Security"), "la ficha muestra el campo Social")
  const route = readFileSync(new URL("../app/api/crm/contact-import/route.ts", import.meta.url), "utf8")
  assert.ok(route.includes('body.kind === "xlsx"') && route.includes('body.kind === "doc"'))
  const doc = readFileSync(new URL("../lib/crm/contact-doc.ts", import.meta.url), "utf8")
  assert.ok(doc.includes("NEVER extract Social Security"), "el prompt del lector prohíbe el Social expresamente")
  // Las tres etiquetas EXACTAS del ajuste final (12:51 EST) + la cuarta de §139 (2026-12-09).
  for (const tag of ["Ground Transportation", "Island City Transportation", "Island City Transit", "Brakha Group Tax Services"]) {
    assert.ok(types.includes(`"${tag}"`), `CLIENT_LIST_TAGS lleva «${tag}» tal cual`)
  }
  assert.ok(types.includes('"listTag"'), "listTag es EXTRA de dispositivo como ssn")
  const sheet = readFileSync(new URL("../components/copiloto/crm/contact-import.tsx", import.meta.url), "utf8")
  assert.ok(sheet.includes("This list belongs to") && sheet.includes("CLIENT_LIST_TAGS"), "la hoja pide elegir la lista")
  assert.ok(sheet.includes("disabled={!listTag}"), "sin elección no se lee el documento")
})
