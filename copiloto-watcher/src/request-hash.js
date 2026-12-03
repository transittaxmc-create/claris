// Hash de idempotencia del claim.
//
// La migración canónica ata cada request_id a un request_hash (sha256 hex,
// 64 caracteres) junto con user_id, device_id, test_mode y la allowlist
// normalizada: si el mismo request_id reaparece con OTRO hash/modo/allowlist,
// el servidor levanta dispatch_request_id_conflict; si reaparece idéntico,
// devuelve la reclamación original (replay seguro).
//
// La migración no fija de qué es el hash; este vigilante lo define como el
// sha256 del JSON canónico de los parámetros lógicos del claim. Así, un
// reintento del mismo ciclo (mismo request_id persistido) produce el mismo
// hash y el servidor devuelve el replay en vez de reclamar dos veces.
import { createHash } from "node:crypto";

export function buildClaimRequestHash({ ownerId, deviceId, testMode, allowlistNormalized, limit }) {
  const canonical = JSON.stringify({
    rpc: "crm_claim_outbox_messages",
    v: 1,
    owner_id: String(ownerId),
    device_id: String(deviceId),
    test_mode: Boolean(testMode),
    allowed_phones: [...(allowlistNormalized ?? [])].sort(),
    limit: Number(limit),
  });
  return createHash("sha256").update(canonical).digest("hex");
}
