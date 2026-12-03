// Mapeo honesto teléfono → outcome del RPC crm_record_outbox_dispatch_result.
//
// El RPC real (migración 20261201171000, verificado en vivo por Vera contra
// la base restaurada) acepta TRES outcomes y exige:
//   'sent'          → provider_message_id OBLIGATORIO
//                     (si falta: dispatch_provider_message_id_missing)
//   'failed'        → error OBLIGATORIO (si falta: dispatch_failure_reason_missing)
//   'indeterminate' → error OBLIGATORIO (si falta: dispatch_failure_reason_missing)
//   otro valor      → dispatch_outcome_invalid
//
// El teléfono (Amani desde el S26) reporta en el lazo de archivos:
//   phone_accepted    el teléfono aceptó/ejecutó el envío; puede traer o no
//                     provider_message_id
//   phone_failed      el envío falló; trae el error
//   phone_unconfirmed el teléfono no pudo confirmar si el envío salió
//
// Mapeo (sin inventar evidencia):
//   phone_accepted + provider_message_id → 'sent' con ese id
//   phone_accepted SIN provider_message_id → 'indeterminate' con explicación:
//     la aceptación del teléfono sin identificador de proveedor NO prueba
//     'sent' ante el RPC, y jamás se inventa un id.
//   phone_unconfirmed → 'indeterminate' con el motivo
//   phone_failed → 'failed' con el error
//
// 'indeterminate' NO es terminal en el RPC: un resultado posterior 'sent' o
// 'failed' con el mismo claim lo resuelve; el replay idéntico devuelve
// alreadyProcessed. Ningún outcome de este vigilante marca delivered_at:
// la entrega del carrier vive en otro RPC (crm_record_phone_delivery_receipt)
// que este vigilante no llama para SMS del teléfono.

export const DISPATCH_OUTCOMES = ["sent", "failed", "indeterminate"];
export const PHONE_OUTCOMES = ["phone_accepted", "phone_failed", "phone_unconfirmed"];

export class DispatchOutcomeError extends Error {
  constructor(message, pgCode = "") {
    super(message);
    this.name = "DispatchOutcomeError";
    this.pgCode = pgCode;
  }
}

function cleanText(v) {
  return String(v ?? "").trim();
}

// Valida y normaliza un outcome de despacho con las MISMAS reglas y los
// MISMOS mensajes de error del RPC real. Si algo no cumple, lanza
// DispatchOutcomeError ANTES de cualquier llamada (falla local, sin red).
export function validateDispatchOutcome(input = {}) {
  const outcome = cleanText(input.outcome).toLowerCase();
  const providerMessageId = cleanText(input.providerMessageId ?? input.provider_message_id) || null;
  const error = cleanText(input.error).slice(0, 500);
  if (!DISPATCH_OUTCOMES.includes(outcome)) {
    throw new DispatchOutcomeError("dispatch_outcome_invalid", "22023");
  }
  if (outcome === "sent" && !providerMessageId) {
    throw new DispatchOutcomeError("dispatch_provider_message_id_missing", "22023");
  }
  if ((outcome === "failed" || outcome === "indeterminate") && !error) {
    throw new DispatchOutcomeError("dispatch_failure_reason_missing", "22023");
  }
  return {
    outcome,
    providerMessageId,
    // El RPC ignora el error en 'sent' (send_error queda ''); se normaliza aquí.
    error: outcome === "sent" ? null : error,
  };
}

// Traduce el desenlace que Amani reporta desde el teléfono al outcome del RPC.
export function mapPhoneResultToDispatch(result = {}) {
  const phoneOutcome = cleanText(result.outcome);
  const providerMessageId = cleanText(result.provider_message_id) || null;
  const phoneError = cleanText(result.error).slice(0, 500);

  if (phoneOutcome === "phone_accepted") {
    if (providerMessageId) {
      return validateDispatchOutcome({ outcome: "sent", providerMessageId, error: null });
    }
    return validateDispatchOutcome({
      outcome: "indeterminate",
      providerMessageId: null,
      error:
        "phone_accepted_without_provider_message_id: el teléfono aceptó el envío pero no devolvió identificador de proveedor; no se registra 'sent' sin ese identificador ni se inventa uno",
    });
  }
  if (phoneOutcome === "phone_unconfirmed") {
    return validateDispatchOutcome({
      outcome: "indeterminate",
      providerMessageId,
      error: phoneError || "phone_send_unconfirmed: el teléfono no pudo confirmar si el envío salió",
    });
  }
  if (phoneOutcome === "phone_failed") {
    return validateDispatchOutcome({
      outcome: "failed",
      providerMessageId: null,
      error: phoneError || "Phone dispatch failed",
    });
  }
  throw new DispatchOutcomeError(`invalid_phone_outcome:${phoneOutcome || "(vacío)"}`, "");
}
