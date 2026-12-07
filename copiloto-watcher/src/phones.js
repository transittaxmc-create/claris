// Normalización de teléfonos — espejo exacto de
// public.crm_normalize_phone_for_dispatch(text) de la migración canónica:
//   - quita todo lo que no sea dígito
//   - si quedan 10 dígitos, prefija '1'
//   - válido solo si el total queda entre 8 y 15 dígitos; si no, ''
export function normalizePhoneForDispatch(phone) {
  const digits = String(phone ?? "").replace(/[^0-9]/g, "");
  if (digits.length < 8 || digits.length > 15) return "";
  return digits.length === 10 ? "1" + digits : digits;
}

// La allowlist del claim (modo test) viaja como dígitos crudos: la migración
// exige que cada entrada cumpla ^[0-9]{8,15}$ y luego normaliza 10→'1'+dígitos.
// Aquí validamos igual y devolvemos también la forma normalizada para comparar
// localmente contra los destinos reclamados.
export function parseAllowlist(rawList) {
  const entries = [];
  const normalized = [];
  for (const raw of rawList ?? []) {
    const entry = String(raw ?? "").trim();
    if (!/^[0-9]{8,15}$/.test(entry)) {
      throw new Error(
        `allowlist_entry_invalid: "${entry}" (se exigen solo dígitos, 8-15, sin '+' ni espacios)`,
      );
    }
    entries.push(entry);
    normalized.push(entry.length === 10 ? "1" + entry : entry);
  }
  return { entries, normalized: [...new Set(normalized)].sort() };
}

export function parsePhoneListEnv(value) {
  if (!value) return [];
  return String(value)
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
