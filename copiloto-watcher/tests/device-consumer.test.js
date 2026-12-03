// Pruebas de la RONDA 4 en EL PUNTO EXIGIDO: el CONSUMIDOR REAL del
// S26 (src/device-consumer.js y su herramienta tools/device-consumer.js)
// — la única pieza que invoca message.send.
//
// ChatGPT (re-auditoría sobre 1ac23369): la evidencia debe ser del
// consumidor real ejecutándose, no de un respondedor simulado que
// devuelve `sent`. Aquí el consumidor corre (a) en proceso, con el
// invocador en su costura final registrando cada invocación, y (b)
// COMO PROCESO SEPARADO, ejecutando la herramienta real que la mano
// física usa — el productor acuña el permiso en OTRO proceso (esta
// suite) y el consumidor lo valida y consume en el suyo. El puente de
// test bloquea el disparo en el último tramo: cero SMS reales.
//
// Casos en el punto físico: bypass (sin permiso / nonce inventado),
// firma forjada o secreto distinto, TTL vencido COMPROBADO EN EL
// CONSUMIDOR (el permiso nace válido y vence antes del disparo),
// replay (permiso ya consumido), candado cerrado o cambiado entre
// acuñar y disparar, y el camino feliz hasta el punto de invocación.
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { livePermitCount, mintDispatchPermit } from "../src/dispatch-permit.js";
import { createDeviceConsumer } from "../src/device-consumer.js";
import { createMockRpc } from "../src/mock-rpc.js";
import { createFileQueue } from "../src/filequeue.js";
import { S26_BRIDGE_DEVICE_ID } from "../src/transports/amani-device.js";
import { createWatcher } from "../src/watcher.js";

const execFileP = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONSUMER_CLI = path.join(ROOT, "tools", "device-consumer.js");

const OWNER = "00000000-0000-4000-8000-000000000001";
const DEVICE = "samsung-test-device";
const WATCHER_EXECUTOR = `watcher:${DEVICE}`;
const MSG_ID = "00000000-0000-4000-8000-000000000201";
const SECRET = "test-permit-secret-device-consumer-00000001";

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
        created_at: "2026-12-02T00:00:00.000Z",
      },
    ],
    preferences: [{ user_id: OWNER, phone: "15550002222", sms_consent_status: "opted_in" }],
    clients: [],
  };
}

async function makeCtx(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-consumer-test-"));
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
  await watcher.processClaims();
  const job = await queue.readJob(MSG_ID);
  assert.ok(job?.dispatch_attempt_id, "el trabajo nace con attempt_id de la puerta");
  return { base, queue, dispatchLock, rpc, watcher, job };
}

// El productor (sender) acuña en el almacén y entrega SOLO el sobre.
async function mintEnvelope(base, job, { ttlMs, secret = SECRET } = {}) {
  const permit = await mintDispatchPermit({
    baseDir: base,
    secret,
    messageId: job.message_id,
    attemptId: job.dispatch_attempt_id,
    executorId: job.dispatch_executor_id,
    ...(ttlMs ? { ttlMs } : {}),
  });
  return {
    messageId: job.message_id,
    attemptId: job.dispatch_attempt_id,
    executorId: job.dispatch_executor_id,
    to: job.to_phone,
    text: job.text,
    permitNonce: permit.nonce,
  };
}

function recordingConsumer(base, dispatchLock, { secret = SECRET } = {}) {
  const calls = [];
  const consumer = createDeviceConsumer({
    baseDir: base,
    permitSecret: secret,
    dispatchLock,
    invokeDevice: async (invocation) => {
      calls.push(invocation);
      return { status: "sent" };
    },
    log: () => {},
  });
  return { consumer, calls };
}

test("CONSUMIDOR REAL — camino feliz: re-verifica el candado, consume el permiso e invoca UNA vez con la invocación exacta", async (t) => {
  const { base, dispatchLock, job } = await makeCtx(t);
  const { consumer, calls } = recordingConsumer(base, dispatchLock);
  const envelope = await mintEnvelope(base, job);
  const r = await consumer.executeSealedSend(envelope);
  assert.equal(r.fired, true);
  assert.equal(r.result.outcome, "phone_accepted");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    device_id: S26_BRIDGE_DEVICE_ID,
    command: "message.send",
    params: { recipients: [{ address: job.to_phone }], body: job.text },
  });
  assert.equal(await livePermitCount(base), 0); // consumido en el acto
});

test("CONSUMIDOR REAL — BYPASS: sin permiso o con nonce inventado, la invocación física jamás ocurre", async (t) => {
  const { base, dispatchLock, job } = await makeCtx(t);
  const { consumer, calls } = recordingConsumer(base, dispatchLock);
  const noNonce = await consumer.executeSealedSend({
    messageId: job.message_id,
    attemptId: job.dispatch_attempt_id,
    executorId: job.dispatch_executor_id,
    to: job.to_phone,
    text: job.text,
    permitNonce: "",
  });
  assert.deepEqual(noNonce, { fired: false, reason: "envelope_incomplete" });
  const forged = await consumer.executeSealedSend({
    messageId: job.message_id,
    attemptId: job.dispatch_attempt_id,
    executorId: job.dispatch_executor_id,
    to: job.to_phone,
    text: job.text,
    permitNonce: "00000000-0000-4000-8000-000000000099",
  });
  assert.deepEqual(forged, { fired: false, reason: "permit_forged" });
  assert.equal(calls.length, 0); // el puente jamás se invocó
});

test("CONSUMIDOR REAL — EXPIRACIÓN: el TTL se comprueba EN el consumidor, al disparar (nace válido, vence antes)", async (t) => {
  const { base, dispatchLock, job } = await makeCtx(t);
  const { consumer, calls } = recordingConsumer(base, dispatchLock);
  const envelope = await mintEnvelope(base, job, { ttlMs: 30 });
  await new Promise((res) => setTimeout(res, 60)); // vence ENTRE acuñar y disparar
  const r = await consumer.executeSealedSend(envelope);
  assert.deepEqual(r, { fired: false, reason: "permit_expired" });
  assert.equal(calls.length, 0);
});

test("CONSUMIDOR REAL — REPLAY: el mismo sobre por segunda vez se rechaza; la invocación sigue siendo UNA", async (t) => {
  const { base, dispatchLock, job } = await makeCtx(t);
  const { consumer, calls } = recordingConsumer(base, dispatchLock);
  const envelope = await mintEnvelope(base, job);
  const first = await consumer.executeSealedSend(envelope);
  assert.equal(first.fired, true);
  const second = await consumer.executeSealedSend(envelope);
  assert.deepEqual(second, { fired: false, reason: "permit_already_consumed" });
  assert.equal(calls.length, 1);
});

test("CONSUMIDOR REAL — el candado manda en el instante del disparo: cerrado o cambiado entre acuñar y disparar → no hay disparo", async (t) => {
  // (a) Candado COMPLETADO entre la acuñación y el disparo:
  {
    const { base, dispatchLock, job } = await makeCtx(t);
    const { consumer, calls } = recordingConsumer(base, dispatchLock);
    const envelope = await mintEnvelope(base, job);
    await dispatchLock.complete({
      authorizationId: MSG_ID,
      attemptId: job.dispatch_attempt_id,
      outcome: "indeterminate",
      detail: "cierre entre acuñar y disparar",
    });
    const r = await consumer.executeSealedSend(envelope);
    assert.deepEqual(r, { fired: false, reason: "lock_not_acquired" });
    assert.equal(calls.length, 0);
    // El permiso NO se consumió: la negativa fue del candado, antes
    // del consumo — el registro sigue vivo como constancia.
    assert.equal(await livePermitCount(base), 1);
  }
  // (b) Sobre con attempt/ejecutor que no son los del candado:
  {
    const { base, dispatchLock, job } = await makeCtx(t);
    const { consumer, calls } = recordingConsumer(base, dispatchLock);
    const envelope = await mintEnvelope(base, job);
    const wrongAttempt = await consumer.executeSealedSend({ ...envelope, attemptId: "intento-ajeno" });
    assert.deepEqual(wrongAttempt, { fired: false, reason: "lock_attempt_mismatch" });
    const wrongExecutor = await consumer.executeSealedSend({ ...envelope, executorId: "hook-worker" });
    assert.deepEqual(wrongExecutor, { fired: false, reason: "lock_executor_mismatch" });
    assert.equal(calls.length, 0);
    assert.equal(await livePermitCount(base), 1); // tampoco se consumió
  }
});

test("CONSUMIDOR REAL — secreto distinto del productor: la firma no verifica EN el consumidor y no hay disparo", async (t) => {
  const { base, dispatchLock, job } = await makeCtx(t);
  const { consumer, calls } = recordingConsumer(base, dispatchLock, {
    secret: "secreto-del-consumidor-distinto-0000000001",
  });
  const envelope = await mintEnvelope(base, job);
  const r = await consumer.executeSealedSend(envelope);
  assert.deepEqual(r, { fired: false, reason: "permit_signature_invalid" });
  assert.equal(calls.length, 0);
});

// ——— La herramienta real, como PROCESO separado ———

async function writeEnvelopeFile(base, envelope) {
  const file = path.join(base, "sobre.json");
  await fs.writeFile(
    file,
    JSON.stringify({
      message_id: envelope.messageId,
      attempt_id: envelope.attemptId,
      executor_id: envelope.executorId,
      to: envelope.to,
      text: envelope.text,
      permit_nonce: envelope.permitNonce,
    }) + "\n",
    "utf8",
  );
  return file;
}

function runConsumerCli(base, envelopeFile, { secret = SECRET } = {}) {
  const env = { ...process.env };
  if (secret == null) delete env.WATCHER_PERMIT_SECRET;
  else env.WATCHER_PERMIT_SECRET = secret;
  return execFileP("node", [CONSUMER_CLI, "fire", "--base", base, "--envelope", envelopeFile], { env }).then(
    (r) => ({ code: 0, out: JSON.parse(r.stdout) }),
    (e) => ({ code: e.code, out: JSON.parse(e.stdout || "{}") }),
  );
}

test("CONSUMIDOR CLI (proceso separado): el productor acuña en un proceso y el consumidor valida, consume y llega al punto de invocación en el suyo", async (t) => {
  const { base, job } = await makeCtx(t);
  const envelope = await mintEnvelope(base, job);
  const file = await writeEnvelopeFile(base, envelope);
  const r = await runConsumerCli(base, file);
  assert.equal(r.code, 0);
  assert.equal(r.out.fired, true);
  assert.equal(r.out.blocked, true); // el puente de test bloqueó el disparo: nada se envió
  assert.equal(r.out.evidence.shot_blocked, true);
  assert.equal(r.out.evidence.device_touched, false);
  // El consumo ocurrió en el proceso del consumidor:
  assert.equal(await livePermitCount(base), 0);
  const consumed = await fs.readdir(path.join(base, "permits", "consumed"));
  assert.equal(consumed.filter((f) => f.endsWith(".json")).length, 1);
});

test("CONSUMIDOR CLI (proceso separado): replay, forjado, vencido y secreto erróneo — exit 3 con el motivo exacto, cero disparos", async (t) => {
  // Replay entre procesos: la primera corrida consume; la segunda no pasa.
  {
    const { base, job } = await makeCtx(t);
    const file = await writeEnvelopeFile(base, await mintEnvelope(base, job));
    const first = await runConsumerCli(base, file);
    assert.equal(first.code, 0);
    const second = await runConsumerCli(base, file);
    assert.equal(second.code, 3);
    assert.deepEqual(second.out, { fired: false, reason: "permit_already_consumed", message_id: MSG_ID });
  }
  // Nonce inventado:
  {
    const { base, job } = await makeCtx(t);
    const envelope = await mintEnvelope(base, job);
    envelope.permitNonce = "00000000-0000-4000-8000-000000000099";
    const file = await writeEnvelopeFile(base, envelope);
    const r = await runConsumerCli(base, file);
    assert.equal(r.code, 3);
    assert.equal(r.out.reason, "permit_forged");
  }
  // TTL vencido comprobado en el proceso del consumidor:
  {
    const { base, job } = await makeCtx(t);
    const file = await writeEnvelopeFile(base, await mintEnvelope(base, job, { ttlMs: 30 }));
    await new Promise((res) => setTimeout(res, 60));
    const r = await runConsumerCli(base, file);
    assert.equal(r.code, 3);
    assert.equal(r.out.reason, "permit_expired");
  }
  // Secreto erróneo en el consumidor:
  {
    const { base, job } = await makeCtx(t);
    const file = await writeEnvelopeFile(base, await mintEnvelope(base, job));
    const r = await runConsumerCli(base, file, { secret: "secreto-equivocado-del-consumidor-0000001" });
    assert.equal(r.code, 3);
    assert.equal(r.out.reason, "permit_signature_invalid");
  }
  // Sin secreto: guarda de uso, exit 2.
  {
    const { base, job } = await makeCtx(t);
    const file = await writeEnvelopeFile(base, await mintEnvelope(base, job));
    const r = await runConsumerCli(base, file, { secret: null });
    assert.equal(r.code, 2);
    assert.equal(r.out.error, "permit_secret_missing");
  }
});

test("CONSUMIDOR CLI: la raíz real del vigilante se rechaza en modo test sin tocar la cola viva", async () => {
  const before = (await fs.readdir(path.join(ROOT, "outbox"))).sort();
  const env = { ...process.env, WATCHER_PERMIT_SECRET: SECRET };
  const r = await execFileP("node", [CONSUMER_CLI, "fire", "--base", ROOT, "--envelope", "/nonexistent.json"], { env }).then(
    (x) => ({ code: 0, out: JSON.parse(x.stdout) }),
    (e) => ({ code: e.code, out: JSON.parse(e.stdout || "{}") }),
  );
  assert.equal(r.code, 2);
  assert.equal(r.out.error, "test_mode_production_base_refused");
  const after = (await fs.readdir(path.join(ROOT, "outbox"))).sort();
  assert.deepEqual(after, before); // …d01/…d02 intactos
});
