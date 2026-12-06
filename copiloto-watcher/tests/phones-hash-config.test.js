import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhoneForDispatch, parseAllowlist } from "../src/phones.js";
import { buildClaimRequestHash } from "../src/request-hash.js";
import { loadConfig } from "../src/config.js";

test("normalizePhoneForDispatch espeja la función SQL", () => {
  assert.equal(normalizePhoneForDispatch("5550002222"), "15550002222"); // 10 → prefijo 1
  assert.equal(normalizePhoneForDispatch("15550002222"), "15550002222");
  assert.equal(normalizePhoneForDispatch("+1 (555) 000-2222"), "15550002222");
  assert.equal(normalizePhoneForDispatch("1234567"), ""); // <8 inválido
  assert.equal(normalizePhoneForDispatch("1234567890123456"), ""); // >15 inválido
  assert.equal(normalizePhoneForDispatch(""), "");
  assert.equal(normalizePhoneForDispatch(null), "");
});

test("parseAllowlist valida dígitos crudos y normaliza", () => {
  const { entries, normalized } = parseAllowlist(["5550002222", "15550003333"]);
  assert.deepEqual(entries, ["5550002222", "15550003333"]);
  assert.deepEqual(normalized, ["15550002222", "15550003333"]);
  assert.throws(() => parseAllowlist(["+15550002222"]), /allowlist_entry_invalid/);
  assert.throws(() => parseAllowlist(["123"]), /allowlist_entry_invalid/);
});

test("el hash del claim es estable, 64 hex, y cambia si cambia la atadura", () => {
  const base = {
    ownerId: "00000000-0000-4000-8000-000000000001",
    deviceId: "samsung-test-device",
    testMode: true,
    allowlistNormalized: ["15550002222"],
    limit: 5,
  };
  const h1 = buildClaimRequestHash(base);
  assert.match(h1, /^[a-f0-9]{64}$/);
  assert.equal(buildClaimRequestHash(base), h1); // estable
  assert.notEqual(buildClaimRequestHash({ ...base, testMode: false }), h1);
  assert.notEqual(buildClaimRequestHash({ ...base, allowlistNormalized: ["15550009999"] }), h1);
  assert.notEqual(buildClaimRequestHash({ ...base, deviceId: "otro" }), h1);
});

const BASE_ENV = {
  CRM_PHONE_DISPATCH_API_URL: "https://claris.example.test/api/crm/send/dispatch",
  CRM_PHONE_DISPATCH_SECRET: "synthetic-dispatch-secret-with-more-than-32-characters",
  CRM_PHONE_DISPATCH_OWNER_ID: "00000000-0000-4000-8000-000000000001",
  WATCHER_DEVICE_ID: "samsung-test-device",
  WATCHER_ALLOWLIST: "5550002222",
  CRM_PHONE_SENDER_E164: "+15550001111",
  WATCHER_RPC_MODE: "supabase",
};

test("loadConfig falla cerrado sin variables y bloquea live por defecto", () => {
  assert.throws(() => loadConfig({}), /config_missing/);
  assert.throws(() => loadConfig({ ...BASE_ENV, WATCHER_ALLOWLIST: "" }), /allowlist es obligatoria/);
  assert.throws(
    () => loadConfig({ ...BASE_ENV, WATCHER_TEST_MODE: "false" }),
    /modo LIVE está bloqueado/,
  );
  assert.throws(
    () => loadConfig({ ...BASE_ENV, WATCHER_TEST_MODE: "false", WATCHER_LIVE_ENABLED: "true", CRM_PHONE_SENDER_E164: "" }),
    /CRM_PHONE_SENDER_E164/,
  );
  const live = loadConfig({ ...BASE_ENV, WATCHER_TEST_MODE: "false", WATCHER_LIVE_ENABLED: "true" });
  assert.equal(live.testMode, false);
  assert.equal(live.senderPhone, "+15550001111");
  const cfg = loadConfig(BASE_ENV);
  assert.equal(cfg.testMode, true);
  assert.deepEqual(cfg.allowlistNormalized, ["15550002222"]);
});
