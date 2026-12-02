import test from "node:test";
import assert from "node:assert/strict";
import {
  signPhoneDispatchRequest,
  verifyPhoneDispatchSignature,
  buildDispatchHeaders,
} from "../src/hmac.js";

// Vector calculado INDEPENDIENTEMENTE con Python (hmac/hashlib):
//   HMAC-SHA256(secret, "1764700000." + requestId + "." + raw)
const SECRET = "vector-secret-0123456789abcdef-32+chars";
const TS = "1764700000";
const RID = "00000000-0000-4000-8000-000000000401";
const RAW = '{"action":"claim"}';
const EXPECTED = "419041280b56f5514de1f469f07b3ae627d23fd30a408faa159aed72090c899a";
const NOW_MS = Number(TS) * 1000;

test("el firmante reproduce el vector independiente exacto", () => {
  assert.equal(signPhoneDispatchRequest(RAW, TS, RID, SECRET), EXPECTED);
});

test("el verificador (puerto del TS) acepta la firma válida, con y sin prefijo sha256=", () => {
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, RID, EXPECTED, SECRET, NOW_MS), true);
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, RID, "sha256=" + EXPECTED, SECRET, NOW_MS), true);
});

test("el verificador rechaza cuerpo alterado, secreto distinto y firma alterada", () => {
  assert.equal(verifyPhoneDispatchSignature(RAW + " ", TS, RID, EXPECTED, SECRET, NOW_MS), false);
  assert.equal(
    verifyPhoneDispatchSignature(RAW, TS, RID, EXPECTED, "otro-secreto-de-mas-de-32-caracteres!!", NOW_MS),
    false,
  );
  const flipped = EXPECTED.slice(0, -1) + (EXPECTED.endsWith("0") ? "1" : "0");
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, RID, flipped, SECRET, NOW_MS), false);
});

test("ventana de ±300 s: dentro pasa, fuera no", () => {
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, RID, EXPECTED, SECRET, NOW_MS + 299_000), true);
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, RID, EXPECTED, SECRET, NOW_MS + 301_000), false);
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, RID, EXPECTED, SECRET, NOW_MS - 301_000), false);
});

test("el verificador rechaza requestId no-UUID y secreto corto; el firmante lanza", () => {
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, "no-es-uuid", EXPECTED, SECRET, NOW_MS), false);
  assert.equal(verifyPhoneDispatchSignature(RAW, TS, RID, EXPECTED, "corto", NOW_MS), false);
  assert.throws(() => signPhoneDispatchRequest(RAW, TS, RID, "corto"), /dispatch_secret_too_short/);
  assert.throws(() => signPhoneDispatchRequest(RAW, TS, "no-es-uuid", SECRET), /dispatch_request_id_invalid/);
});

test("buildDispatchHeaders produce cabeceras que el verificador acepta", () => {
  const headers = buildDispatchHeaders(RAW, RID, SECRET, NOW_MS);
  assert.equal(headers["x-crm-dispatch-timestamp"], TS);
  assert.equal(headers["x-crm-dispatch-request-id"], RID);
  assert.equal(
    verifyPhoneDispatchSignature(
      RAW,
      headers["x-crm-dispatch-timestamp"],
      headers["x-crm-dispatch-request-id"],
      headers["x-crm-dispatch-signature"],
      SECRET,
      NOW_MS,
    ),
    true,
  );
});
