// Pruebas de los TRES outcomes del RPC crm_record_outbox_dispatch_result
// (sent / failed / indeterminate) contra la semántica real verificada por
// Vera en la base restaurada (migración 20261201171000):
//   - 'sent' exige provider_message_id; 'failed'/'indeterminate' exigen error
//   - replay idéntico → alreadyProcessed; replay distinto → conflicto
//   - 'indeterminate' se puede resolver después a 'sent'/'failed'
//   - delivered_at jamás se marca desde el teléfono
// Y del mapeo honesto teléfono→RPC (src/outcomes.js): la aceptación del
// teléfono SIN identificador de proveedor NO se registra como 'sent'.
import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMockRpc } from "../src/mock-rpc.js";
import { createFileQueue } from "../src/filequeue.js";
import { createWatcher } from "../src/watcher.js";
import { createSupabaseRpcClient } from "../src/supabase-rpc.js";
import { mapPhoneResultToDispatch, validateDispatchOutcome } from "../src/outcomes.js";

const OWNER = "00000000-0000-4000-8000-000000000001";
const DEVICE = "samsung-test-device";
const MSG_ID = "00000000-0000-4000-8000-000000000201";

const CFG = {
  rpcMode: "mock",
  testMode: true,
  liveEnabled: false,
  allowlistEntries: ["5550002222"],
  allowlistNormalized: ["15550002222"],
  protectedNormalized: new Set(),
  ownerId: OWNER,
  deviceId: DEVICE,
  claimLimit: 5,
  pollMs: 1000,
  supabaseUrl: "",
  serviceKey: "",
  dispatchSecret: "",
};

function fixtures() {
  return {
    messages: [
      {
        id: MSG_ID,
        user_id: OWNER,
        client_id: null,
        channel: "SMS",
        lane: "sms_transport",
        direction: "outbound",
        status: "approved",
        send_state: "queued",
        is_test: true,
        to_phone: "15550002222",
        approved_reply: "QA outbound ok",
        dispatch_attempts: 0,
        dispatch_claim_token: null,
        dispatch_device_id: null,
        dispatched_at: null,
        delivered_at: null,
        created_at: "2026-12-02T00:00:00.000Z",
      },
    ],
    preferences: [{ user_id: OWNER, phone: "15550002222", sms_consent_status: "opted_in" }],
    clients: [],
  };
}

async function claimOne(rpc) {
  const rows = await rpc.claimOutbox({
    ownerId: OWNER,
    deviceId: DEVICE,
    limit: 5,
    requestId: "00000000-0000-4000-8000-000000000401",
    requestHash: "a".repeat(64),
    testMode: true,
    allowedPhones: ["5550002222"],
  });
  assert.equal(rows.length, 1);
  return rows[0];
}

function resultArgs(row, over = {}) {
  return {
    ownerId: OWNER,
    messageId: row.id,
    claimToken: row.dispatch_claim_token,
    deviceId: DEVICE,
    ...over,
  };
}

// ---------- mapeo teléfono → RPC (unidades puras) ----------

test("mapeo: phone_accepted CON identificador → sent con ese id", () => {
  const m = mapPhoneResultToDispatch({ outcome: "phone_accepted", provider_message_id: "pid-1" });
  assert.deepEqual(m, { outcome: "sent", providerMessageId: "pid-1", error: null });
});

test("mapeo: phone_accepted SIN identificador → indeterminate con explicación (no se inventa id)", () => {
  const m = mapPhoneResultToDispatch({ outcome: "phone_accepted", provider_message_id: null });
  assert.equal(m.outcome, "indeterminate");
  assert.equal(m.providerMessageId, null);
  assert.match(m.error, /phone_accepted_without_provider_message_id/);
});

test("mapeo: phone_unconfirmed → indeterminate; phone_failed → failed con su error", () => {
  const u = mapPhoneResultToDispatch({ outcome: "phone_unconfirmed", error: "Sin confirmación del teléfono" });
  assert.equal(u.outcome, "indeterminate");
  assert.equal(u.error, "Sin confirmación del teléfono");
  const f = mapPhoneResultToDispatch({ outcome: "phone_failed", error: "Sin señal" });
  assert.deepEqual(f, { outcome: "failed", providerMessageId: null, error: "Sin señal" });
  assert.throws(() => mapPhoneResultToDispatch({ outcome: "delivered" }), /invalid_phone_outcome/);
});

test("validación local: las reglas del RPC se aplican ANTES de llamar (sin red)", async () => {
  let calls = 0;
  const fetchStub = async () => {
    calls++;
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) };
  };
  const client = createSupabaseRpcClient(
    { supabaseUrl: "http://invalid.local", serviceKey: "x".repeat(40), dispatchApiUrl: "https://example.invalid/api/crm/send/dispatch", dispatchSecret: "d".repeat(40) },
    fetchStub,
  );
  const base = { ownerId: OWNER, messageId: MSG_ID, claimToken: "t", deviceId: DEVICE };
  await assert.rejects(() => client.recordDispatchResult({ ...base, outcome: "delivered" }), /dispatch_outcome_invalid/);
  await assert.rejects(() => client.recordDispatchResult({ ...base, outcome: "sent" }), /dispatch_provider_message_id_missing/);
  await assert.rejects(() => client.recordDispatchResult({ ...base, outcome: "failed" }), /dispatch_failure_reason_missing/);
  await assert.rejects(() => client.recordDispatchResult({ ...base, outcome: "indeterminate" }), /dispatch_failure_reason_missing/);
  assert.equal(calls, 0); // todo se rechazó en local, sin tocar la red
  await client.recordDispatchResult({ ...base, outcome: "indeterminate", error: "no confirmado" });
  assert.equal(calls, 1); // un outcome válido sí pasa a la llamada
});

// ---------- reglas del RPC (mock fiel) ----------

test("rpc: valida outcomes y exigencias con los errores del servidor", async () => {
  const rpc = createMockRpc(fixtures());
  const row = await claimOne(rpc);
  await assert.rejects(() => rpc.recordDispatchResult(resultArgs(row, { outcome: "delivered" })), /dispatch_outcome_invalid/);
  await assert.rejects(() => rpc.recordDispatchResult(resultArgs(row, { outcome: "sent" })), /dispatch_provider_message_id_missing/);
  await assert.rejects(() => rpc.recordDispatchResult(resultArgs(row, { outcome: "failed" })), /dispatch_failure_reason_missing/);
  await assert.rejects(() => rpc.recordDispatchResult(resultArgs(row, { outcome: "indeterminate" })), /dispatch_failure_reason_missing/);
  await assert.rejects(
    () => rpc.recordDispatchResult(resultArgs(row, { outcome: "failed", error: "x", claimToken: "00000000-0000-4000-8000-000000000999" })),
    /dispatch_claim_mismatch/,
  );
  const stored = rpc._state.messages.get(MSG_ID);
  assert.equal(stored.send_state, "sending"); // ningún rechazo movió la fila
});

test("rpc: idempotencia — registrar dos veces el mismo resultado no duplica ni corrompe", async () => {
  const rpc = createMockRpc(fixtures());
  const row = await claimOne(rpc);
  const args = resultArgs(row, { outcome: "sent", providerMessageId: "pid-77" });
  const first = await rpc.recordDispatchResult(args);
  assert.deepEqual(first, { ok: true, alreadyProcessed: false, sendState: "sent" });
  const afterFirst = { ...rpc._state.messages.get(MSG_ID) };
  const second = await rpc.recordDispatchResult(args);
  assert.deepEqual(second, { ok: true, alreadyProcessed: true, sendState: "sent" });
  assert.deepEqual(rpc._state.messages.get(MSG_ID), afterFirst); // estado intacto tras el replay
  await assert.rejects(
    () => rpc.recordDispatchResult(resultArgs(row, { outcome: "sent", providerMessageId: "pid-DISTINTO" })),
    /dispatch_result_conflict/,
  );
  await assert.rejects(
    () => rpc.recordDispatchResult(resultArgs(row, { outcome: "failed", error: "tarde" })),
    /dispatch_result_conflict/,
  );
});

test("rpc: indeterminate NO es terminal — se resuelve a sent y el replay de indeterminate es idempotente", async () => {
  const rpc = createMockRpc(fixtures());
  const row = await claimOne(rpc);
  const ind = resultArgs(row, { outcome: "indeterminate", error: "teléfono sin confirmación" });
  const r1 = await rpc.recordDispatchResult(ind);
  assert.equal(r1.sendState, "indeterminate");
  let stored = rpc._state.messages.get(MSG_ID);
  assert.equal(stored.send_state, "indeterminate");
  assert.equal(stored.provider_error_code, "PHONE_SEND_INDETERMINATE");
  assert.equal(stored.delivered_at, null);
  const r2 = await rpc.recordDispatchResult(ind);
  assert.deepEqual(r2, { ok: true, alreadyProcessed: true, sendState: "indeterminate" });
  const r3 = await rpc.recordDispatchResult(resultArgs(row, { outcome: "sent", providerMessageId: "pid-99" }));
  assert.equal(r3.sendState, "sent");
  stored = rpc._state.messages.get(MSG_ID);
  assert.equal(stored.send_state, "sent");
  assert.equal(stored.provider_message_id, "pid-99");
  assert.equal(stored.delivered_at, null); // ni tras resolver se afirma carrier
});

test("rpc: registrar sobre una fila nunca reclamada → dispatch_message_not_claimed", async () => {
  const rpc = createMockRpc(fixtures());
  await assert.rejects(
    () =>
      rpc.recordDispatchResult({
        ownerId: OWNER,
        messageId: MSG_ID,
        claimToken: "00000000-0000-4000-8000-000000000901",
        deviceId: DEVICE,
        outcome: "failed",
        error: "x",
      }),
    /dispatch_claim_mismatch/, // la fila no tiene token: el primer control que falla es el token
  );
});

// ---------- ciclo del vigilante con los nuevos desenlaces ----------

async function makeWatcher(t, rpc) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-outcomes-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const watcher = createWatcher({
    cfg: CFG,
    rpc,
    queue,
    log: () => {},
    stateFile: path.join(base, "watcher-state.json"),
  });
  return { base, queue, watcher };
}

async function claimJob(t, rpc) {
  const ctx = await makeWatcher(t, rpc);
  await ctx.watcher.cycle();
  const job = await ctx.queue.readJob(MSG_ID);
  assert.ok(job, "debe existir el send job");
  return { ...ctx, job };
}

async function dropResult(queue, job, result) {
  await fs.writeFile(
    path.join(queue.dirs.inbox, `${job.message_id}.result.json`),
    // El resultado declara el attempt_id y el executor_id del trabajo
    // (prueba de dueño ante la puerta de despacho, ambos obligatorios);
    // un test puede sobrescribirlos vía `result`.
    JSON.stringify({ message_id: job.message_id, claim_token: job.claim_token, attempt_id: job.dispatch_attempt_id, executor_id: job.dispatch_executor_id, reported_at: new Date().toISOString(), ...result }),
  );
}

test("ciclo: phone_accepted SIN identificador se registra como indeterminate, jamás sent", async (t) => {
  const rpc = createMockRpc(fixtures());
  const { queue, watcher, job } = await claimJob(t, rpc);
  await dropResult(queue, job, { outcome: "phone_accepted", provider_message_id: null });
  await watcher.cycle();
  const stored = rpc._state.messages.get(MSG_ID);
  assert.equal(stored.send_state, "indeterminate");
  assert.match(stored.send_error, /phone_accepted_without_provider_message_id/);
  assert.equal(stored.provider_message_id, null);
  assert.equal(stored.delivered_at, null);
  const done = JSON.parse(await fs.readFile(path.join(queue.dirs.done, `${MSG_ID}.json`), "utf8"));
  assert.equal(done.recorded_outcome, "indeterminate");
});

test("ciclo: phone_unconfirmed se registra como indeterminate con su motivo", async (t) => {
  const rpc = createMockRpc(fixtures());
  const { queue, watcher, job } = await claimJob(t, rpc);
  await dropResult(queue, job, { outcome: "phone_unconfirmed", error: "El teléfono no confirmó el envío" });
  await watcher.cycle();
  const stored = rpc._state.messages.get(MSG_ID);
  assert.equal(stored.send_state, "indeterminate");
  assert.equal(stored.send_error, "El teléfono no confirmó el envío");
});

test("ciclo: un resultado duplicado tras el registro se rechaza sin tocar el estado", async (t) => {
  const rpc = createMockRpc(fixtures());
  const { queue, watcher, job } = await claimJob(t, rpc);
  await dropResult(queue, job, { outcome: "phone_accepted", provider_message_id: "pid-5" });
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sent");
  // Amani (o un reintento del lazo) deja el MISMO resultado otra vez:
  await dropResult(queue, job, { outcome: "phone_accepted", provider_message_id: "pid-5" });
  await watcher.cycle();
  const stored = rpc._state.messages.get(MSG_ID);
  assert.equal(stored.send_state, "sent");
  assert.equal(stored.provider_message_id, "pid-5");
  const rejected = await fs.readdir(queue.dirs.rejected);
  assert.deepEqual(rejected, [`${MSG_ID}.result.json`]); // sin trabajo activo: rechazado, sin re-registrar
});
