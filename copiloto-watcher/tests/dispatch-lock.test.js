import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createMockRpc } from "../src/mock-rpc.js";
import { createFileQueue } from "../src/filequeue.js";
import { createWatcher } from "../src/watcher.js";

const AUTH = "00000000-0000-4000-8000-000000000d01";

async function makeLock(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "dispatch-lock-test-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return { base, lock: createDispatchLock(base) };
}

// Simula el paso de envío físico de un ejecutor: SOLO "envía" si adquirió.
async function executorSend(lock, authorizationId, executorId, sends) {
  const r = await lock.acquire({ authorizationId, executorId });
  if (!r.acquired) return r;
  sends.push({ executorId, attemptId: r.attemptId });
  return r;
}

test("candado: el primer acquire crea el candado con autorización, ejecutor e intento", async (t) => {
  const { lock } = await makeLock(t);
  const r = await lock.acquire({ authorizationId: AUTH, executorId: "bruno" });
  assert.equal(r.acquired, true);
  const stored = await lock.inspect(AUTH);
  assert.equal(stored.authorization_id, AUTH);
  assert.equal(stored.executor_id, "bruno");
  assert.equal(stored.attempt_id, r.attemptId);
  assert.equal(stored.state, "acquired");
  const entries = await lock.ledger(AUTH);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].event, "acquired");
  assert.equal(entries[0].executor_id, "bruno");
});

test("candado: un segundo ejecutor se abstiene y deja constancia escrita", async (t) => {
  const { lock } = await makeLock(t);
  await lock.acquire({ authorizationId: AUTH, executorId: "bruno" });
  const r = await lock.acquire({ authorizationId: AUTH, executorId: "hook-worker" });
  assert.equal(r.acquired, false);
  assert.equal(r.reason, "lock_held_by_other");
  assert.equal(r.owner.executor_id, "bruno");
  // Constancia: archivo de abstención + línea en el ledger.
  const abstention = JSON.parse(await fs.readFile(r.abstentionFile, "utf8"));
  assert.equal(abstention.event, "abstained");
  assert.equal(abstention.executor_id, "hook-worker");
  assert.equal(abstention.authorization_id, AUTH);
  const entries = await lock.ledger(AUTH);
  assert.deepEqual(entries.map((e) => e.event), ["acquired", "abstained"]);
  // El dueño sigue siendo el primero.
  assert.equal((await lock.inspect(AUTH)).executor_id, "bruno");
});

test("candado: el mismo ejecutor que reintenta acquire también se abstiene (un solo intento)", async (t) => {
  const { lock } = await makeLock(t);
  const first = await lock.acquire({ authorizationId: AUTH, executorId: "bruno" });
  const retry = await lock.acquire({ authorizationId: AUTH, executorId: "bruno" });
  assert.equal(retry.acquired, false);
  assert.equal(retry.reason, "already_acquired_same_executor");
  assert.equal((await lock.inspect(AUTH)).attempt_id, first.attemptId);
});

test("CONCURRENCIA: 8 ejecutores en carrera sobre la misma autorización → exactamente 1 envío, 0 duplicados", async (t) => {
  const { base, lock } = await makeLock(t);
  const sends = [];
  const executors = ["bruno", "hook-worker", "amani", "worker-4", "worker-5", "worker-6", "worker-7", "worker-8"];
  // Carrera real: los 8 adquieren a la vez contra el mismo directorio.
  const results = await Promise.all(executors.map((e) => executorSend(lock, AUTH, e, sends)));
  assert.equal(results.filter((r) => r.acquired).length, 1);
  assert.equal(results.filter((r) => !r.acquired).length, 7);
  assert.equal(sends.length, 1); // ← CERO mensajes duplicados
  // Un solo archivo de candado y un ledger íntegro: 1 acquired + 7 abstained.
  const lockFiles = (await fs.readdir(path.join(base, "locks"))).filter((n) => n.endsWith(".json"));
  assert.deepEqual(lockFiles, [`${AUTH}.json`]);
  const entries = await lock.ledger(AUTH);
  assert.equal(entries.filter((e) => e.event === "acquired").length, 1);
  assert.equal(entries.filter((e) => e.event === "abstained").length, 7);
  const abstentionFiles = await fs.readdir(path.join(base, "locks", "abstentions"));
  assert.equal(abstentionFiles.filter((n) => n.endsWith(".json")).length, 7);
});

test("candado: complete del dueño cierra con resultado; después NADIE vuelve a enviar (ni reintentos)", async (t) => {
  const { lock } = await makeLock(t);
  const sends = [];
  const r = await executorSend(lock, AUTH, "bruno", sends);
  const closed = await lock.complete({
    authorizationId: AUTH,
    attemptId: r.attemptId,
    outcome: "indeterminate",
    detail: "phone_accepted_without_provider_message_id",
  });
  assert.equal(closed.state, "completed");
  assert.equal(closed.result.outcome, "indeterminate");
  // Tormenta de reintentos post-cierre, de varios ejecutores a la vez:
  const late = await Promise.all(
    ["bruno", "hook-worker", "amani", "otro"].map((e) => executorSend(lock, AUTH, e, sends)),
  );
  assert.ok(late.every((x) => !x.acquired && x.reason === "already_completed"));
  assert.equal(sends.length, 1); // el envío total de la autorización sigue siendo UNO
  const entries = await lock.ledger(AUTH);
  assert.deepEqual(entries.filter((e) => e.event === "completed").length, 1);
});

test("candado: complete con intento ajeno es rechazado y el candado no se mueve", async (t) => {
  const { lock } = await makeLock(t);
  await lock.acquire({ authorizationId: AUTH, executorId: "bruno" });
  await assert.rejects(
    () => lock.complete({ authorizationId: AUTH, attemptId: "intento-ajeno", outcome: "sent" }),
    /dispatch_lock_attempt_mismatch/,
  );
  assert.equal((await lock.inspect(AUTH)).state, "acquired");
  await assert.rejects(
    () => lock.complete({ authorizationId: "00000000-0000-4000-8000-000000000999", attemptId: "x", outcome: "sent" }),
    /dispatch_lock_not_found/,
  );
});

test("candado: complete es idempotente para el mismo intento y desenlace (registrar sí se reintenta; enviar, no)", async (t) => {
  const { lock } = await makeLock(t);
  const r = await lock.acquire({ authorizationId: AUTH, executorId: "bruno" });
  await lock.complete({ authorizationId: AUTH, attemptId: r.attemptId, outcome: "failed", detail: "sin señal" });
  const again = await lock.complete({ authorizationId: AUTH, attemptId: r.attemptId, outcome: "failed", detail: "sin señal" });
  assert.equal(again.state, "completed");
  const entries = await lock.ledger(AUTH);
  assert.equal(entries.filter((e) => e.event === "completed").length, 1);
  await assert.rejects(
    () => lock.complete({ authorizationId: AUTH, attemptId: r.attemptId, outcome: "sent" }),
    /dispatch_lock_already_completed_conflict/,
  );
});

test("candado: dueño caído a mitad (candado abierto, sin cerrar) → nadie toma el relevo; queda para revisión humana", async (t) => {
  const { lock } = await makeLock(t);
  const sends = [];
  await executorSend(lock, AUTH, "ejecutor-caido", sends);
  // El ejecutor "muere" sin completar: el envío pudo o no ocurrir (ambiguo).
  const rescue = await executorSend(lock, AUTH, "bruno", sends);
  assert.equal(rescue.acquired, false);
  assert.equal(rescue.reason, "lock_held_by_other");
  assert.equal(sends.length, 1); // jamás un segundo disparo "por si acaso"
  assert.equal((await lock.inspect(AUTH)).state, "acquired"); // sigue abierto: revisión humana
});

// --- Integración con el vigilante: el resultado cierra el candado y un
// resultado de un intento ajeno NO se registra. ---

const OWNER = "00000000-0000-4000-8000-000000000001";
const CFG = {
  rpcMode: "mock",
  testMode: true,
  liveEnabled: false,
  allowlistEntries: ["5550002222"],
  allowlistNormalized: ["15550002222"],
  protectedNormalized: new Set(),
  ownerId: OWNER,
  deviceId: "samsung-test-device",
  claimLimit: 5,
  pollMs: 1000,
  supabaseUrl: "",
  serviceKey: "",
  dispatchSecret: "",
};
const MSG_ID = "00000000-0000-4000-8000-000000000201";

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
        created_at: "2026-12-02T00:00:00.000Z",
      },
    ],
    preferences: [{ user_id: OWNER, phone: "15550002222", sms_consent_status: "opted_in" }],
    clients: [],
  };
}

async function makeWatcherWithLock(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-lock-test-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const dispatchLock = createDispatchLock(base);
  const rpc = createMockRpc(fixtures());
  const watcher = createWatcher({
    cfg: CFG,
    rpc,
    queue,
    log: () => {},
    stateFile: path.join(base, "watcher-state.json"),
    dispatchLock,
  });
  return { base, queue, dispatchLock, rpc, watcher };
}

// Desde la corrección de los bloqueantes de ChatGPT (2026-12-02), el
// intento NO lo adquiere un ejecutor externo después: lo adquiere el
// propio vigilante en su camino real de despacho, antes de crear el send
// job, y el trabajo nace con ese attempt_id. El ejecutor físico envía EL
// trabajo y su resultado declara ESE intento.
async function claimAndAcquire(t) {
  const ctx = await makeWatcherWithLock(t);
  await ctx.watcher.cycle();
  const job = await ctx.queue.readJob(MSG_ID);
  assert.equal(job.state, "awaiting_phone_send");
  assert.ok(job.dispatch_attempt_id, "el trabajo nace con el attempt_id de la puerta");
  const stored = await ctx.dispatchLock.inspect(MSG_ID);
  assert.equal(stored.state, "acquired");
  assert.equal(stored.attempt_id, job.dispatch_attempt_id);
  assert.equal(stored.executor_id, "watcher:samsung-test-device");
  return { ...ctx, job, attemptId: job.dispatch_attempt_id };
}

test("integración: el resultado del intento dueño se registra y CIERRA el candado con su outcome", async (t) => {
  const { queue, dispatchLock, rpc, watcher, job, attemptId } = await claimAndAcquire(t);
  await fs.writeFile(
    path.join(queue.dirs.inbox, `${MSG_ID}.result.json`),
    JSON.stringify({
      message_id: MSG_ID,
      claim_token: job.claim_token,
      attempt_id: attemptId,
      executor_id: job.dispatch_executor_id,
      outcome: "phone_accepted",
      provider_message_id: "android-sms-qa-0002",
      reported_at: new Date().toISOString(),
    }),
  );
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sent");
  const stored = await dispatchLock.inspect(MSG_ID);
  assert.equal(stored.state, "completed");
  assert.equal(stored.result.outcome, "sent");
  assert.equal(stored.attempt_id, attemptId);
});

test("integración: un resultado con attempt_id AJENO se rechaza y el RPC no registra nada", async (t) => {
  const { queue, dispatchLock, rpc, watcher, job } = await claimAndAcquire(t);
  await fs.writeFile(
    path.join(queue.dirs.inbox, `${MSG_ID}.result.json`),
    JSON.stringify({
      message_id: MSG_ID,
      claim_token: job.claim_token,
      attempt_id: "intento-de-otro-ejecutor",
      executor_id: job.dispatch_executor_id,
      outcome: "phone_accepted",
      provider_message_id: "android-sms-qa-9999",
      reported_at: new Date().toISOString(),
    }),
  );
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sending"); // intacto
  const rejected = await fs.readdir(queue.dirs.rejected);
  assert.deepEqual(rejected, [`${MSG_ID}.result.json`]);
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "acquired"); // candado sigue abierto
});
