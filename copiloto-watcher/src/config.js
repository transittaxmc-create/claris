// Configuración del vigilante — SOLO desde variables de entorno.
// Ningún valor por defecto para credenciales: si falta algo, falla cerrado
// con un mensaje claro. Ningún secreto se escribe en logs (solo su presencia).
import { parseAllowlist, parsePhoneListEnv, normalizePhoneForDispatch } from "./phones.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function required(env, name) {
  const value = String(env[name] ?? "").trim();
  if (!value) {
    throw new Error(`config_missing: falta la variable de entorno ${name} (falla cerrado)`);
  }
  return value;
}

export function loadConfig(env = process.env) {
  const rpcMode = String(env.WATCHER_RPC_MODE ?? "supabase").trim().toLowerCase();
  if (!["supabase", "mock"].includes(rpcMode)) {
    throw new Error(`config_invalid: WATCHER_RPC_MODE debe ser "supabase" o "mock" (vino "${rpcMode}")`);
  }

  const testMode = String(env.WATCHER_TEST_MODE ?? "true").trim().toLowerCase() !== "false";
  const liveEnabled = String(env.WATCHER_LIVE_ENABLED ?? "false").trim().toLowerCase() === "true";
  if (!testMode && !liveEnabled) {
    throw new Error(
      "config_blocked: el modo LIVE está bloqueado. Para salir de test hace falta WATCHER_TEST_MODE=false Y WATCHER_LIVE_ENABLED=true (bandera apagada por defecto).",
    );
  }

  const allowlist = parseAllowlist(parsePhoneListEnv(env.WATCHER_ALLOWLIST));
  if (testMode && allowlist.entries.length === 0) {
    throw new Error(
      "config_missing: en modo test la allowlist es obligatoria (WATCHER_ALLOWLIST, dígitos separados por coma). El servidor también la exige: dispatch_test_allowlist_required.",
    );
  }

  const protectedNormalized = new Set(
    parsePhoneListEnv(env.WATCHER_PROTECTED_PHONES)
      .map((p) => normalizePhoneForDispatch(p))
      .filter((p) => p !== ""),
  );

  const cfg = {
    rpcMode,
    testMode,
    liveEnabled,
    allowlistEntries: allowlist.entries,
    allowlistNormalized: allowlist.normalized,
    protectedNormalized,
    ownerId: required(env, "CRM_PHONE_DISPATCH_OWNER_ID"),
    deviceId: required(env, "WATCHER_DEVICE_ID"),
    claimLimit: Math.min(20, Math.max(1, Number(env.WATCHER_CLAIM_LIMIT ?? 5) || 5)),
    pollMs: Math.max(250, Number(env.WATCHER_POLL_MS ?? 5000) || 5000),
    dispatchApiUrl: "",

    dispatchSecret: "",
    senderPhone: "",
  };
  if (!UUID_RE.test(cfg.ownerId)) {
    throw new Error("config_invalid: CRM_PHONE_DISPATCH_OWNER_ID debe ser el UUID del dueño en el CRM");
  }
  if (rpcMode === "supabase") {
    cfg.dispatchApiUrl = required(env, "CRM_PHONE_DISPATCH_API_URL").replace(/\\/+$/, "");
    let dispatchUrl;
    try { dispatchUrl = new URL(cfg.dispatchApiUrl); } catch {
      throw new Error("config_invalid: CRM_PHONE_DISPATCH_API_URL debe ser una URL HTTPS válida");
    }
    if (dispatchUrl.protocol !== "https:") {
      throw new Error("config_invalid: CRM_PHONE_DISPATCH_API_URL debe usar HTTPS");
    }
    cfg.dispatchSecret = required(env, "CRM_PHONE_DISPATCH_SECRET");
    if (cfg.dispatchSecret.length < 32) {
      throw new Error("config_invalid: CRM_PHONE_DISPATCH_SECRET debe tener mínimo 32 caracteres");
    }
  }
  if (!testMode) {
    cfg.senderPhone = required(env, "CRM_PHONE_SENDER_E164");
    if (!/^\+[1-9][0-9]{7,14}$/.test(cfg.senderPhone)) {
      throw new Error("config_invalid: CRM_PHONE_SENDER_E164 debe estar en formato E.164");
    }
  }
  return cfg;
}

// Resumen seguro para logs: jamás incluye valores de secretos.
export function describeConfig(cfg) {
  return {
    rpcMode: cfg.rpcMode,
    testMode: cfg.testMode,
    liveEnabled: cfg.liveEnabled,
    ownerId: cfg.ownerId,
    deviceId: cfg.deviceId,
    claimLimit: cfg.claimLimit,
    allowlistCount: cfg.allowlistEntries.length,
    protectedCount: cfg.protectedNormalized.size,
    dispatchApiUrlSet: Boolean(cfg.dispatchApiUrl),
    dispatchSecretSet: Boolean(cfg.dispatchSecret),
    senderPhoneSet: Boolean(cfg.senderPhone),
  };
}
