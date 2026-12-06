import { randomUUID } from "node:crypto";
import { buildDispatchHeaders } from "./hmac.js";
import { validateDispatchOutcome, DispatchOutcomeError } from "./outcomes.js";

// The Samsung device holds only a device-scoped HMAC secret. Supabase
// service_role credentials remain exclusively on the CRM server.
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
  async function callAction(action, args, requestId = randomUUID()) {
    const raw = JSON.stringify({ action, ...args });
    const headers = buildDispatchHeaders(raw, requestId, cfg.dispatchSecret);
    let res;
    try {
      res = await fetchImpl(cfg.dispatchApiUrl, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: raw,
        cache: "no-store",
      });
    } catch (err) {
      throw new RpcError(`dispatch_api_network_error:${action}:${err?.message ?? err}`);
    }
    const text = await res.text();
    let payload = null;
    try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
    if (!res.ok || payload?.ok === false) {
      throw new RpcError(String(payload?.error || `dispatch_api_http_${res.status}`), {
        status: res.status,
        pgCode: String(payload?.code || ""),
        details: String(payload?.details || ""),
      });
    }
    return payload;
  }

  return {
    async claimOutbox({ ownerId, deviceId, limit, requestId }) {
      const result = await callAction("claim", { ownerId, deviceId, limit }, requestId);
      return Array.isArray(result.messages) ? result.messages : [];
    },

    async verifyClaimedRow({ ownerId, deviceId, messageId }) {
      try {
        const result = await callAction("verify", { ownerId, deviceId, messageId });
        return result.row || null;
      } catch {
        return null;
      }
    },

    async consumePhoneAuthorization({ ownerId, deviceId, messageId, recipientPhone, text, executorId }) {
      return callAction("consume", {
        ownerId, deviceId, messageId, recipientPhone, text, executorId,
      });
    },

    async recordDispatchResult({ ownerId, messageId, claimToken, deviceId, outcome, providerMessageId, error }) {
      let valid;
      try {
        valid = validateDispatchOutcome({ outcome, providerMessageId, error });
      } catch (err) {
        if (err instanceof DispatchOutcomeError) throw new RpcError(err.message, { pgCode: err.pgCode });
        throw err;
      }
      return callAction("result", {
        ownerId, messageId, claimToken, deviceId,
        outcome: valid.outcome,
        providerMessageId: valid.providerMessageId,
        error: valid.error,
      });
    },
  };
}
