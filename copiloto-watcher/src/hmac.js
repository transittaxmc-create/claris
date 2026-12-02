// Firmante HMAC del despacho telefónico — espejo del verificador de
// lib/crm/phone-dispatch-security.ts (main@3435f62, blob 8c1f9853):
//
//   signature = HMAC-SHA256(secret, timestamp + "." + requestId + "." + raw)
//   - timestamp: segundos Unix (texto)
//   - requestId: UUID (versión 1-8, variante 8/9/a/b) — el verificador lo exige
//   - ventana de validez: |now - timestamp| <= 300 s
//   - secreto: mínimo 32 caracteres
//   - la firma viaja en hex; el verificador acepta prefijo "sha256=" opcional
//   - comparación en tiempo constante (timingSafeEqual)
//
// verifyPhoneDispatchSignature es un puerto línea por línea del TS para poder
// probar el firmante contra el contrato real en ambos sentidos.
import { createHmac, timingSafeEqual } from "node:crypto";

const REQUEST_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function signPhoneDispatchRequest(raw, timestamp, requestId, secret) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("dispatch_secret_too_short: el secreto HMAC exige mínimo 32 caracteres");
  }
  if (!REQUEST_ID_RE.test(String(requestId ?? ""))) {
    throw new Error("dispatch_request_id_invalid: requestId debe ser un UUID válido");
  }
  const ts = String(timestamp ?? "");
  if (!/^[0-9]+$/.test(ts)) {
    throw new Error("dispatch_timestamp_invalid: timestamp debe ser segundos Unix");
  }
  return createHmac("sha256", secret)
    .update(ts + "." + requestId + "." + String(raw ?? ""))
    .digest("hex");
}

export function buildDispatchHeaders(rawBody, requestId, secret, nowMs = Date.now()) {
  const timestamp = String(Math.floor(nowMs / 1000));
  const signature = signPhoneDispatchRequest(rawBody, timestamp, requestId, secret);
  return {
    "x-crm-dispatch-timestamp": timestamp,
    "x-crm-dispatch-request-id": requestId,
    "x-crm-dispatch-signature": signature,
  };
}

// Puerto fiel de verifyPhoneDispatchSignature (TS) — solo para pruebas.
export function verifyPhoneDispatchSignature(
  raw,
  timestamp,
  requestId,
  signature,
  secret,
  nowMs = Date.now(),
) {
  if (typeof secret !== "string" || secret.length < 32 || !REQUEST_ID_RE.test(String(requestId ?? "")))
    return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(nowMs / 1000 - seconds) > 300) return false;
  const expected = createHmac("sha256", secret)
    .update(timestamp + "." + requestId + "." + raw)
    .digest();
  const suppliedHex = String(signature ?? "").replace(/^sha256=/i, "");
  if (!/^[a-f0-9]{64}$/i.test(suppliedHex)) return false;
  const supplied = Buffer.from(suppliedHex, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
