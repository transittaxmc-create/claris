import { test } from "node:test"
import assert from "node:assert/strict"
import { parseDocClientFields, DOC_EXTRACT_PROMPT } from "../lib/crm/document-client.ts"
test("§177 extrae nombre/dirección/teléfono, social jamás", () => {
  const f = parseDocClientFields('{"name":"Juan Pérez","address":"10 Main St, Springfield MA","phone":"(413) 555-0100"}')
  assert.equal(f.name, "Juan Pérez"); assert.match(f.address, /Springfield/); assert.equal(f.phone, "4135550100")
  assert.match(DOC_EXTRACT_PROMPT, /Never extract.*SSN/)
  assert.deepEqual(parseDocClientFields("basura"), { name: "", address: "", phone: "" })
})
