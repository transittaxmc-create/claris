// Guardas defensivas del vigilante — defensa en profundidad SOBRE las del
// servidor. El RPC de claim ya impone: status='approved', send_state='queued',
// canal SMS, lane='sms_transport', dirección con consentimiento válido,
// contacto protegido (Shah) bloqueado, separación is_test y allowlist.
//
// El RPC NO devuelve direction/status/lane/is_test en su resultado, así que
// el vigilante VERIFICA cada fila reclamada con una lectura posterior al
// claim (verifyClaimedRow del adaptador) y funde esos campos en la fila
// antes de evaluarla; además verifica todo lo que la propia respuesta del
// claim expone. Se niega a procesar cualquier cosa fuera de lo esperado:
//   - send_state debe venir 'sending' (recién reclamada, con token)
//   - direction DEBE ser 'outbound' cuando es observable (y con la
//     verificación posterior al claim siempre lo es en los adaptadores
//     reales): por corrección vinculante de Miguel (2026-12-02) ningún
//     mensaje entrante se despacha, aunque un servidor viejo lo devuelva
//     en el claim y traiga consentimiento, allowlist y firma válidos
//   - si la verificación expone status/lane/is_test, deben ser
//     'approved' / 'sms_transport' / el modo del vigilante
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
  if (r.status !== undefined && r.status !== null && String(r.status) !== "approved") {
    reasons.push(`status_not_approved:${String(r.status)}`);
  }
  if (r.lane !== undefined && r.lane !== null && String(r.lane) !== "sms_transport") {
    reasons.push(`lane_not_sms_transport:${String(r.lane)}`);
  }
  if (typeof r.is_test === "boolean" && r.is_test !== Boolean(cfg.testMode)) {
    reasons.push(`is_test_mismatch:${r.is_test}_vs_test_mode_${Boolean(cfg.testMode)}`);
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
