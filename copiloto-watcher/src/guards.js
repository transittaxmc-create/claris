// Guardas defensivas del vigilante — defensa en profundidad SOBRE las del
// servidor. El RPC de claim ya impone: status='approved', send_state='queued',
// canal SMS, lane='sms_transport', dirección con consentimiento válido,
// contacto protegido (Shah) bloqueado, separación is_test y allowlist.
//
// El RPC NO devuelve direction/status/lane/is_test en su resultado, así que el
// vigilante verifica todo lo que la fila reclamada SÍ expone, y se niega a
// procesar cualquier cosa fuera de lo esperado:
//   - send_state debe venir 'sending' (recién reclamada, con token)
//   - si la fila expone direction, DEBE ser 'outbound': por corrección
//     vinculante de Miguel (2026-12-02) ningún mensaje entrante se despacha,
//     aunque traiga consentimiento, allowlist y firma válidos
//   - token de claim presente (UUID)
//   - destino y texto aprobado no vacíos
//   - en modo test: el destino normalizado DEBE estar en la allowlist local
//   - el destino normalizado NUNCA puede estar en la lista de protegidos del
//     entorno, aunque el claim lo hubiera devuelto (p. ej. Mr. Shah)
import { normalizePhoneForDispatch } from "./phones.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function evaluateClaimedRow(row, cfg) {
  const reasons = [];
  if (!row || typeof row !== "object") reasons.push("row_not_an_object");
  const r = row ?? {};
  if (!UUID_RE.test(String(r.id ?? ""))) reasons.push("message_id_missing_or_invalid");
  if (String(r.send_state ?? "") !== "sending") {
    reasons.push(`send_state_not_sending:${String(r.send_state ?? "")}`);
  }
  if (!UUID_RE.test(String(r.dispatch_claim_token ?? ""))) {
    reasons.push("claim_token_missing_or_invalid");
  }
  if (r.direction !== undefined && r.direction !== null && String(r.direction) !== "outbound") {
    reasons.push(`direction_not_outbound:${String(r.direction)}`);
  }
  const toPhone = String(r.to_phone ?? "").trim();
  const text = String(r.approved_reply ?? "");
  if (!toPhone) reasons.push("to_phone_empty");
  if (!text.trim()) reasons.push("approved_reply_empty");

  const normalized = normalizePhoneForDispatch(toPhone);
  if (toPhone && !normalized) reasons.push("to_phone_not_normalizable");

  if (normalized && cfg.protectedNormalized?.has(normalized)) {
    reasons.push("protected_recipient_blocked");
  }
  if (cfg.testMode) {
    const allow = new Set(cfg.allowlistNormalized ?? []);
    if (normalized && !allow.has(normalized)) {
      reasons.push("test_mode_destination_not_in_allowlist");
    }
  }
  return { ok: reasons.length === 0, reasons, normalizedPhone: normalized };
}
