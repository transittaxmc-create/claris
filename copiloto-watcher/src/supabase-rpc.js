import { createHash, randomUUID } from "node:crypto";
// Cliente RPC canónico contra Supabase REST (PostgREST), con service_role.
//   POST {SUPABASE_CRM_URL}/rest/v1/rpc/crm_claim_outbox_messages
//   POST {SUPABASE_CRM_URL}/rest/v1/rpc/crm_record_outbox_dispatch_result
// La service key viaja en apikey + Authorization; jamás se loguea.
// Los errores de Postgres llegan con el mensaje de la excepción del RPC
// (p. ej. dispatch_request_id_conflict, dispatch_test_allowlist_required)
// y se propagan con su código para que el vigilante reaccione sin adivinar.
export class RpcError extends Error {
  constructor(message, { status = 0, pgCode = "", details = "" } = {}) {
    super(message);
    this.name = "RpcError";
    this.status = status;
    this.pgCode = pgCode;
    this.details = details;
  }
}

import { validateDispatchOutcome, DispatchOutcomeError } from "./outcomes.js";

export function createSupabaseRpcClient(cfg, fetchImpl = fetch) {
  async function callRpc(fnName, args) {
    const url = `${cfg.supabaseUrl}/rest/v1/rpc/${fnName}`;
    let res;
    try {
      res = await fetchImpl(url, {
        method: "POST",
        headers: {
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
      });
    } catch (err) {
      throw new RpcError(`rpc_network_error:${fnName}:${err?.message ?? err}`, {});
    }
    const text = await res.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }
    if (!res.ok) {
      const message = String(payload?.message ?? text ?? `http_${res.status}`);
      throw new RpcError(message, {
        status: res.status,
        pgCode: String(payload?.code ?? ""),
        details: String(payload?.details ?? ""),
      });
    }
    return payload;
  }

  return {
    // Devuelve las filas reclamadas (array). Con el mismo request_id + hash
    // el servidor hace replay de la reclamación original.
    async claimOutbox({ ownerId, deviceId, limit, requestId, requestHash, testMode, allowedPhones }) {
      const rows = await callRpc("crm_claim_outbox_messages", {
        p_user_id: ownerId,
        p_device_id: deviceId,
        p_limit: limit,
        p_request_id: requestId,
        p_request_hash: requestHash,
        p_test_mode: testMode,
        p_allowed_phones: allowedPhones,
      });
      return Array.isArray(rows) ? rows : [];
    },

    // Verificación posterior al claim (SOLO LECTURA): la respuesta del RPC
    // de claim no expone direction/status/lane/is_test, y el vigilante se
    // niega a despachar una fila cuya dirección no pueda confirmar como
    // 'outbound'. El claim mismo sigue siendo exclusivamente el RPC
    // canónico; esto no reclama nada por REST, solo lee la fila reclamada.
    async verifyClaimedRow({ ownerId, messageId }) {
      const url =
        `${cfg.supabaseUrl}/rest/v1/crm_messages?id=eq.${encodeURIComponent(messageId)}` +
        `&user_id=eq.${encodeURIComponent(ownerId)}&select=direction,send_state,is_test,status,lane`;
      let res;
      try {
        res = await fetchImpl(url, {
          headers: { apikey: cfg.serviceKey, Authorization: `Bearer ${cfg.serviceKey}` },
        });
      } catch {
        return null;
      }
      if (!res.ok) return null;
      const rows = await res.json().catch(() => null);
      return Array.isArray(rows) && rows.length ? rows[0] : null;
    },

    // Consume la autorización central del dueño inmediatamente antes del
    // message.send físico. El RPC resuelve una autorización pendiente única
    // por message_id y vuelve a validar hash/destino/línea/canal/proveedor.
    async consumePhoneAuthorization({ ownerId, messageId, recipientPhone, senderPhone, text, executorId }) {
      const recipient = String(recipientPhone ?? "").replace(/[^0-9]/g, "");
      const contentSha256 = createHash("sha256").update(String(text ?? "").trim(), "utf8").digest("hex");
      const rows = await callRpc("crm_consume_message_send_authorization", {
        p_authorization_id: null,
        p_message_id: messageId,
        p_user_id: ownerId,
        p_actor_id: ownerId,
        p_recipient_phone: recipient,
        p_sender_phone: senderPhone,
        p_channel: "sms",
        p_provider: "samsung_phone_sms",
        p_content_sha256: contentSha256,
        p_executor_id: executorId,
        p_consume_request_id: randomUUID(),
      });
      const result = Array.isArray(rows) ? rows[0] : rows;
      if (!result?.consumed) throw new RpcError("owner_phone_authorization_consume_denied");
      return result;
    },

    // Registra el desenlace del envío desde el teléfono.
    // Outcomes del RPC real (verificado por Vera): 'sent' | 'failed' |
    // 'indeterminate', con sus exigencias — 'sent' requiere
    // provider_message_id; 'failed'/'indeterminate' requieren error.
    // La validación es LOCAL y previa a la llamada (mismos mensajes de
    // error que el servidor: dispatch_outcome_invalid,
    // dispatch_provider_message_id_missing, dispatch_failure_reason_missing).
    // NUNCA registra entrega de carrier: eso es otro RPC
    // (crm_record_phone_delivery_receipt) que este vigilante no llama jamás
    // para SMS — un envío local del teléfono no prueba entrega del carrier.
    async recordDispatchResult({ ownerId, messageId, claimToken, deviceId, outcome, providerMessageId, error }) {
      let valid;
      try {
        valid = validateDispatchOutcome({ outcome, providerMessageId, error });
      } catch (err) {
        if (err instanceof DispatchOutcomeError) {
          throw new RpcError(err.message, { pgCode: err.pgCode });
        }
        throw err;
      }
      return callRpc("crm_record_outbox_dispatch_result", {
        p_user_id: ownerId,
        p_message_id: messageId,
        p_dispatch_claim_token: claimToken,
        p_device_id: deviceId,
        p_outcome: valid.outcome,
        p_provider_message_id: valid.providerMessageId,
        p_error: valid.error,
      });
    },
  };
}
