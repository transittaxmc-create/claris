// §177 (Miguel 2026-12-11 12:13 EST): «los PDF que mandé por
// WhatsApp… ese cliente debiera tener su archivo y su cuenta
// abierta en Copilot porque es un cliente de taxes. Y toda la
// información, nombre, dirección, teléfono, todo está ahí.»
// Función GENERAL: todo documento de cliente que entra o sale
// (PDF/imagen en la bóveda privada) se lee y nombre/dirección/
// teléfono REALES del documento completan la ficha. Sin inventar,
// social/SSN jamás se extrae ni se guarda, y solo se llenan
// campos vacíos o nombre-número: lo que Miguel ya escribió manda.
export type DocClientFields = { name: string; address: string; phone: string }

export function parseDocClientFields(raw: string): DocClientFields {
  try {
    const j = JSON.parse(raw.replace(/^```(?:json)?|```$/gm, "").trim()) as Record<string, unknown>
    const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max)
    const name = clean(j.name, 120)
    return {
      name: /[a-záéíóúñ]/i.test(name) ? name : "",
      address: clean(j.address, 240),
      phone: clean(j.phone, 40).replace(/[^\d+]/g, ""),
    }
  } catch {
    return { name: "", address: "", phone: "" }
  }
}

export const DOC_EXTRACT_PROMPT =
  "Read this client document (tax letter/appeal/receipt). Extract ONLY: the client's full name, their mailing address, and their phone number, exactly as printed. " +
  "Never extract or output any SSN, ITIN, tax ID, account number or date of birth. If a field is not printed, use empty string. " +
  'Output only JSON: {"name":"","address":"","phone":""}'
