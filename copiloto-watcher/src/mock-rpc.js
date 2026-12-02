// Mock EN MEMORIA de los RPC canónicos, fiel a la semántica de la migración
// 20261202060000 + la cadena de migraciones del claim-token. Sirve para las
// pruebas locales y la demostración en seco SIN tocar la base viva.
//
// Semántica reproducida (contrato CORREGIDO por orden de Miguel, 2026-12-02):
//   - claim solo toma filas status='approved', send_state='queued', canal SMS,
//     lane 'sms_transport', dirección EXACTAMENTE 'outbound' (un mensaje
//     entrante JAMÁS se reclama para despacho, ni con consentimiento,
//     allowlist y HMAC válidos — el predicado viejo 'inbound','outbound' del
//     PR #103 @ ccbb36a3 quedó invalidado), consentimiento outbound válido
//     (exige opt-in y ausencia de opt-out), contacto protegido bloqueado,
//     is_test == test_mode, y en test_mode el destino normalizado debe estar
//     en la allowlist (sin allowlist: error dispatch_test_allowlist_required).
//   - idempotencia: ledger por request_id atado a (user, device, hash,
//     test_mode, allowlist normalizada). Mismo request_id con otra atadura →
//     dispatch_request_id_conflict. Replay válido devuelve solo las filas de
//     la reclamación original que SIGUEN 'sending' con el mismo token.
//   - result: espejo fiel del RPC real (20261201171000, verificado en vivo
//     por Vera): outcomes {'sent','failed','indeterminate'}; 'sent' exige
//     provider_message_id (dispatch_provider_message_id_missing);
//     'failed'/'indeterminate' exigen error (dispatch_failure_reason_missing);
//     otro outcome → dispatch_outcome_invalid. Replay idéntico →
//     {ok, alreadyProcessed:true}; replay distinto → dispatch_result_conflict.
//     Desde 'indeterminate' se puede resolver después a 'sent'/'failed'.
//     delivered_at SIEMPRE queda nulo: el teléfono no prueba carrier.
import { randomUUID } from "node:crypto";
import { normalizePhoneForDispatch } from "./phones.js";
import { RpcError } from "./supabase-rpc.js";

export function createMockRpc({ messages = [], preferences = [], clients = [] } = {}) {
  const state = {
    messages: new Map(messages.map((m) => [m.id, { ...m }])),
    preferences: [...preferences],
    clients: [...clients],
    ledger: new Map(), // request_id -> {userId, deviceId, requestHash, testMode, allowedPhones, claimed:[{id, token}]}
  };

  function consentOk(userId, phone, direction) {
    const normalized = normalizePhoneForDispatch(phone);
    if (!normalized) return false;
    const prefs = state.preferences.filter(
      (p) => p.user_id === userId && normalizePhoneForDispatch(p.phone) === normalized,
    );
    if (direction === "inbound") {
      return !prefs.some((p) => p.sms_consent_status === "opted_out");
    }
    if (direction === "outbound") {
      return (
        prefs.some((p) => p.sms_consent_status === "opted_in") &&
        !prefs.some((p) => p.sms_consent_status === "opted_out")
      );
    }
    return false;
  }

  function isProtected(msg) {
    const normalized = normalizePhoneForDispatch(msg.to_phone);
    return state.clients.some((c) => {
      if (c.user_id !== msg.user_id) return false;
      const nameTokens = String(c.name ?? "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
      if (!nameTokens.includes("shah")) return false;
      return (
        (msg.client_id && c.id === msg.client_id) ||
        normalizePhoneForDispatch(c.phone) === normalized
      );
    });
  }

  function normalizeAllowlist(allowedPhones) {
    return [
      ...new Set(
        (allowedPhones ?? []).map((p) => (String(p).length === 10 ? "1" + String(p) : String(p))),
      ),
    ].sort();
  }

  async function claimOutbox({ ownerId, deviceId, limit, requestId, requestHash, testMode, allowedPhones }) {
    if (!ownerId || !deviceId || !requestId) {
      throw new RpcError("dispatch_owner_device_or_request_missing", { pgCode: "22023" });
    }
    if (!/^[a-f0-9]{64}$/.test(String(requestHash ?? "").toLowerCase())) {
      throw new RpcError("dispatch_request_hash_invalid", { pgCode: "22023" });
    }
    if (testMode) {
      const list = allowedPhones ?? [];
      if (list.length === 0 || list.some((p) => !/^[0-9]{8,15}$/.test(String(p)))) {
        throw new RpcError("dispatch_test_allowlist_required", { pgCode: "22023" });
      }
    }
    const normalizedAllowed = testMode ? normalizeAllowlist(allowedPhones) : [];

    const existing = state.ledger.get(requestId);
    if (existing) {
      const sameBinding =
        existing.userId === ownerId &&
        existing.deviceId === deviceId &&
        existing.requestHash === String(requestHash).toLowerCase() &&
        existing.testMode === Boolean(testMode) &&
        JSON.stringify(existing.allowedPhones) === JSON.stringify(normalizedAllowed);
      if (!sameBinding) {
        throw new RpcError("dispatch_request_id_conflict", { pgCode: "42501" });
      }
      // Replay: solo filas que siguen reclamadas con el mismo token/dispositivo.
      return existing.claimed
        .map(({ id, token }) => state.messages.get(id))
        .filter(
          (m) =>
            m &&
            m.send_state === "sending" &&
            m.dispatch_claim_token === existing.claimed.find((c) => c.id === m.id)?.token &&
            m.dispatch_device_id === deviceId &&
            m.is_test === Boolean(testMode) &&
            m.direction === "outbound" &&
            consentOk(m.user_id, m.to_phone, m.direction) &&
            !isProtected(m),
        )
        .map((m) => projectClaimRow(m));
    }

    const candidates = [...state.messages.values()]
      .filter(
        (m) =>
          m.user_id === ownerId &&
          m.is_test === Boolean(testMode) &&
          m.status === "approved" &&
          String(m.channel ?? "").toLowerCase() === "sms" &&
          m.lane === "sms_transport" &&
          m.direction === "outbound" &&
          consentOk(m.user_id, m.to_phone, m.direction) &&
          m.send_state === "queued" &&
          String(m.to_phone ?? "").trim() !== "" &&
          String(m.approved_reply ?? "").trim() !== "" &&
          (!testMode || normalizedAllowed.includes(normalizePhoneForDispatch(m.to_phone))) &&
          !isProtected(m),
      )
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)))
      .slice(0, Math.min(20, Math.max(1, limit ?? 5)));

    const claimed = [];
    for (const m of candidates) {
      m.send_state = "sending";
      m.send_via = "muse_phone";
      m.dispatch_claim_token = randomUUID();
      m.dispatch_claimed_at = new Date().toISOString();
      m.dispatch_result_at = null;
      m.dispatch_device_id = deviceId;
      m.dispatch_attempts = (m.dispatch_attempts ?? 0) + 1;
      m.send_error = "";
      claimed.push({ id: m.id, token: m.dispatch_claim_token });
    }
    state.ledger.set(requestId, {
      userId: ownerId,
      deviceId,
      requestHash: String(requestHash).toLowerCase(),
      testMode: Boolean(testMode),
      allowedPhones: normalizedAllowed,
      claimed,
    });
    return claimed.map(({ id }) => projectClaimRow(state.messages.get(id)));
  }

  function projectClaimRow(m) {
    return {
      id: m.id,
      to_phone: m.to_phone,
      approved_reply: m.approved_reply,
      dispatch_claim_token: m.dispatch_claim_token,
      dispatch_claimed_at: m.dispatch_claimed_at,
      dispatch_attempts: m.dispatch_attempts,
      created_at: m.created_at,
      send_state: m.send_state,
      dispatch_result_at: m.dispatch_result_at,
    };
  }

  async function recordDispatchResult({ ownerId, messageId, claimToken, deviceId, outcome, providerMessageId, error }) {
    const normalizedOutcome = String(outcome ?? "").trim().toLowerCase();
    const normalizedError = String(error ?? "").trim().slice(0, 500);
    const normalizedProviderId = String(providerMessageId ?? "").trim() || null;
    if (!["sent", "failed", "indeterminate"].includes(normalizedOutcome)) {
      throw new RpcError("dispatch_outcome_invalid", { pgCode: "22023" });
    }
    if (!ownerId || !messageId || !claimToken) {
      throw new RpcError("dispatch_result_fields_missing", { pgCode: "22023" });
    }
    if (["failed", "indeterminate"].includes(normalizedOutcome) && !normalizedError) {
      throw new RpcError("dispatch_failure_reason_missing", { pgCode: "22023" });
    }
    if (normalizedOutcome === "sent" && !normalizedProviderId) {
      throw new RpcError("dispatch_provider_message_id_missing", { pgCode: "22023" });
    }
    const m = state.messages.get(messageId);
    if (!m || m.user_id !== ownerId) {
      throw new RpcError("dispatch_message_not_found", { pgCode: "P0002" });
    }
    if (m.dispatch_claim_token !== claimToken) {
      throw new RpcError("dispatch_claim_mismatch", { pgCode: "40001" });
    }
    if (m.dispatch_device_id !== deviceId) {
      throw new RpcError("dispatch_device_mismatch", { pgCode: "42501" });
    }
    // Replay idempotente sobre un resultado ya registrado (espejo del SQL).
    if ((m.send_state === "sent" || m.send_state === "failed") && m.dispatch_result_at) {
      const sameSent =
        normalizedOutcome === "sent" &&
        m.send_state === "sent" &&
        String(m.provider_message_id ?? "") === String(normalizedProviderId ?? "");
      const sameFailed =
        normalizedOutcome === "failed" &&
        m.send_state === "failed" &&
        String(m.send_error ?? "") === normalizedError;
      if (sameSent || sameFailed) {
        return { ok: true, alreadyProcessed: true, sendState: m.send_state };
      }
      throw new RpcError("dispatch_result_conflict", { pgCode: "40001" });
    }
    if (m.send_state === "indeterminate" && m.dispatch_result_at) {
      const sameIndeterminate =
        normalizedOutcome === "indeterminate" &&
        String(m.send_error ?? "") === normalizedError &&
        String(m.provider_message_id ?? "") === String(normalizedProviderId ?? "");
      if (sameIndeterminate) {
        return { ok: true, alreadyProcessed: true, sendState: "indeterminate" };
      }
      if (!["sent", "failed"].includes(normalizedOutcome)) {
        throw new RpcError("dispatch_result_conflict", { pgCode: "40001" });
      }
      // Resolución posterior: 'indeterminate' → 'sent'/'failed' (cae al update).
    } else if (m.send_state !== "sending") {
      throw new RpcError("dispatch_message_not_claimed", { pgCode: "40001" });
    }
    const now = new Date().toISOString();
    m.send_state = normalizedOutcome;
    if (normalizedOutcome === "sent") m.status = "sent";
    m.send_via = "muse_phone";
    m.send_error = ["failed", "indeterminate"].includes(normalizedOutcome) ? normalizedError : "";
    m.provider_status = normalizedOutcome;
    m.provider_status_at = now;
    m.provider_error_code =
      normalizedOutcome === "failed"
        ? "PHONE_SEND_FAILED"
        : normalizedOutcome === "indeterminate"
          ? "PHONE_SEND_INDETERMINATE"
          : "";
    m.delivered_at = null; // el teléfono jamás prueba entrega de carrier
    m.read_at = null;
    m.dispatched_at = normalizedOutcome === "sent" ? (m.dispatched_at ?? now) : null;
    m.dispatch_result_at = now;
    m.provider_message_id =
      normalizedOutcome === "sent"
        ? normalizedProviderId
        : normalizedOutcome === "indeterminate"
          ? (normalizedProviderId ?? m.provider_message_id ?? null)
          : null;
    return { ok: true, alreadyProcessed: false, sendState: normalizedOutcome };
  }

  // Lectura de verificación posterior al claim (espejo de la lectura que el
  // adaptador real hace sobre crm_messages): expone los campos que la
  // respuesta del claim NO trae (direction/status/lane/is_test).
  async function verifyClaimedRow({ ownerId, messageId }) {
    const m = state.messages.get(messageId);
    if (!m || m.user_id !== ownerId) return null;
    return {
      direction: m.direction,
      send_state: m.send_state,
      is_test: m.is_test,
      status: m.status,
      lane: m.lane,
    };
  }

  return { claimOutbox, recordDispatchResult, verifyClaimedRow, _state: state };
}
