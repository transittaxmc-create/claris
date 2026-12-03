import test from "node:test";
import assert from "node:assert/strict";
import { evaluateClaimedRow } from "../src/guards.js";

const CFG = {
  testMode: true,
  allowlistNormalized: ["15550002222"],
  protectedNormalized: new Set(["15550001111"]),
};
const GOOD = {
  id: "00000000-0000-4000-8000-000000000201",
  to_phone: "15550002222",
  approved_reply: "Texto aprobado",
  dispatch_claim_token: "00000000-0000-4000-8000-000000000901",
  send_state: "sending",
};

test("fila saliente válida pasa", () => {
  const v = evaluateClaimedRow(GOOD, CFG);
  assert.equal(v.ok, true);
  assert.deepEqual(v.reasons, []);
});

test("CORRECCIÓN MIGUEL: una fila entrante se rechaza aunque todo lo demás sea válido", () => {
  const v = evaluateClaimedRow({ ...GOOD, direction: "inbound" }, CFG);
  assert.equal(v.ok, false);
  assert.ok(v.reasons.some((r) => r.startsWith("direction_not_outbound")));
  const okOut = evaluateClaimedRow({ ...GOOD, direction: "outbound" }, CFG);
  assert.equal(okOut.ok, true);
});

test("destino protegido se rechaza aunque el claim lo hubiera devuelto", () => {
  const v = evaluateClaimedRow({ ...GOOD, to_phone: "5550001111" }, CFG);
  assert.equal(v.ok, false);
  assert.ok(v.reasons.includes("protected_recipient_blocked"));
});

test("en modo test, destino fuera de allowlist se rechaza", () => {
  const v = evaluateClaimedRow({ ...GOOD, to_phone: "15550009999" }, CFG);
  assert.equal(v.ok, false);
  assert.ok(v.reasons.includes("test_mode_destination_not_in_allowlist"));
});

test("estados y campos inválidos se rechazan", () => {
  assert.equal(evaluateClaimedRow({ ...GOOD, send_state: "queued" }, CFG).ok, false);
  assert.equal(evaluateClaimedRow({ ...GOOD, dispatch_claim_token: "" }, CFG).ok, false);
  assert.equal(evaluateClaimedRow({ ...GOOD, approved_reply: "  " }, CFG).ok, false);
  assert.equal(evaluateClaimedRow({ ...GOOD, to_phone: "" }, CFG).ok, false);
  assert.equal(evaluateClaimedRow(null, CFG).ok, false);
});
