/**
 * §125 — Extracción de contactos desde un DOCUMENTO (PDF o
 * foto/screenshot de una lista de clientes) para la importación de
 * §125. La lectura la hace el mismo proveedor de visión que ya usa
 * el escáner de reservas (Gemini, GEMINI_API_KEY, ruta
 * /api/crm/reservation-scan): este módulo trae el prompt y el
 * parser puro de su respuesta, y TODO contacto que sale pasa por
 * cleanExtractedContact — la lista blanca sin Social de
 * contact-import.ts — así que ni el prompt ni el modelo pueden
 * colar un campo fuera de la lista ni un número de Social.
 */
import { cleanExtractedContact, dedupeExtracted, type ExtractedContact } from "./contact-import.ts"

export const CONTACT_DOC_PROMPT = `Extract the client contacts listed in this document (a client list: spreadsheet printout, PDF or photo). Return JSON only: { "contacts": [ { "name": string|null, "phone": string|null, "email": string|null, "company": string|null, "address": string|null, "notes": string|null } ] }. One contact per row/person. Preserve phone digits exactly as written. Do not invent values: a field that is not in the document is null. NEVER extract Social Security numbers or tax ids: if a column or field holds one, omit that value entirely — do not copy it into any field, not even notes.`

export function parseContactDocResponse(raw: string, max = 500): ExtractedContact[] {
  const text = String(raw ?? "").replace(/```(?:json)?/gi, "").trim()
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start < 0 || end <= start) throw new Error("invalid_extraction_response")
  const parsed = JSON.parse(text.slice(start, end + 1)) as { contacts?: unknown }
  if (!Array.isArray(parsed.contacts)) throw new Error("invalid_extraction_response")
  const out: ExtractedContact[] = []
  for (const item of parsed.contacts.slice(0, max)) {
    if (!item || typeof item !== "object") continue
    const c = cleanExtractedContact(item as Record<string, unknown>)
    if (c) out.push(c)
  }
  return dedupeExtracted(out)
}
