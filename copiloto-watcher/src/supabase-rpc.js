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

    // Registra el desenlace del envío desde el teléfono.
    // outcome: 'sent' (el teléfono aceptó/envió) | 'failed'.
    // NUNCA registra entrega de carrier: eso es otro RPC
    // (crm_record_phone_delivery_receipt) que este vigilante no llama jamás
    // para SMS — un envío local del teléfono no prueba entrega del carrier.
    async recordDispatchResult({ ownerId, messageId, claimToken, deviceId, outcome, providerMessageId, error }) {
      if (!["sent", "failed"].includes(outcome)) {
        throw new RpcError(`invalid_outcome:${outcome}`, {});
      }
      return callRpc("crm_record_outbox_dispatch_result", {
        p_user_id: ownerId,
        p_message_id: messageId,
        p_dispatch_claim_token: claimToken,
        p_device_id: deviceId,
        p_outcome: outcome,
        p_provider_message_id: providerMessageId ?? null,
        p_error: error ?? null,
      });
    },
  };
}
