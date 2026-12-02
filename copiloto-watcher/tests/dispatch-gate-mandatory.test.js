// Pruebas de los dos bloqueantes de la auditoría de ChatGPT (PR #105,
// head fb81d470, comentarios 7359902912 / 7359903647):
//
//   Bloqueante 1 — la puerta NO era obligatoria: watcher.js creaba el
//   send job sin adquirir el candado. Estas pruebas ejercen el CAMINO
//   REAL del vigilante (createWatcher + cycle/processClaims), no solo el
//   CLI ni el candado aislado: sin adquisición no hay send job, y un
//   ejecutor que intente despachar por fuera de la puerta queda
//   bloqueado con cero envíos.
//
//   Bloqueante 2 — se aceptaba un resultado sin attempt_id y el candado
//   se cerraba con el attempt_id leído del propio candado. Ahora: sin
//   attempt_id válido el resultado se RECHAZA (falla cerrado), la
//   coincidencia autorización/ejecutor/intento es exacta, y el cierre
//   usa solo el intento validado del trabajo.
import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createMockRpc } from "../src/mock-rpc.js";
import { createFileQueue, newJobFromClaim } from "../src/filequeue.js";
import { createWatcher } from "../src/watcher.js";

const OWNER = "00000000-0000-4000-8000-000000000001";
const DEVICE = "samsung-test-device";
const WATCHER_EXECUTOR = `watcher:${DEVICE}`;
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
        created_at: "2026-12-02T00:00:00.000Z",
      },
    ],
    preferences: [{ user_id: OWNER, phone: "15550002222", sms_consent_status: "opted_in" }],
    clients: [],
  };
}

async function makeCtx(t, rpc = createMockRpc(fixtures())) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-gate-test-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const dispatchLock = createDispatchLock(base);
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

async function dropResult(queue, job, result) {
  await fs.writeFile(
    path.join(queue.dirs.inbox, `${job.message_id}.result.json`),
    JSON.stringify({
      message_id: job.message_id,
      claim_token: job.claim_token,
      reported_at: new Date().toISOString(),
      ...result,
    }),
  );
}

// Un ejecutor físico modelo: SOLO "envía" si la puerta le da el candado.
async function executorSend(lock, authorizationId, executorId, sends) {
  const r = await lock.acquire({ authorizationId, executorId });
  if (!r.acquired) return r;
  sends.push({ executorId, attemptId: r.attemptId });
  return r;
}

test("SENDER REAL: el camino real de watcher.js adquiere el candado ANTES de crear el send job", async (t) => {
  const { queue, dispatchLock, watcher } = await makeCtx(t);
  const r = await watcher.processClaims();
  assert.equal(r.created, 1);
  assert.equal(r.abstained, 0);
  const job = await queue.readJob(MSG_ID);
  const lock = await dispatchLock.inspect(MSG_ID);
  assert.ok(lock, "existe candado para la autorización");
  assert.equal(lock.state, "acquired");
  assert.equal(lock.executor_id, WATCHER_EXECUTOR);
  assert.equal(job.dispatch_attempt_id, lock.attempt_id);
  assert.equal(job.dispatch_executor_id, WATCHER_EXECUTOR);
  const entries = await dispatchLock.ledger(MSG_ID);
  assert.deepEqual(entries.map((e) => e.event), ["acquired"]);
  assert.equal(entries[0].executor_id, WATCHER_EXECUTOR);
});

test("BYPASS: un ejecutor que intenta enviar por fuera de la puerta queda bloqueado — cero envíos", async (t) => {
  const { queue, dispatchLock, watcher } = await makeCtx(t);
  await watcher.cycle(); // el vigilante ya despachó por la puerta
  const job = await queue.readJob(MSG_ID);
  const sends = [];
  // El escenario del incidente: un segundo ejecutor (el worker del hook)
  // intenta disparar la MISMA autorización ya despachada.
  const rogue = await executorSend(dispatchLock, MSG_ID, "hook-worker", sends);
  assert.equal(rogue.acquired, false);
  assert.equal(rogue.reason, "lock_held_by_other");
  assert.equal(rogue.owner.executor_id, WATCHER_EXECUTOR);
  assert.equal(sends.length, 0); // CERO envíos del ejecutor sin puerta
  // Y tras el cierre legítimo, el bypass sigue imposible:
  await dropResult(queue, job, {
    attempt_id: job.dispatch_attempt_id,
    executor_id: job.dispatch_executor_id,
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-1001",
  });
  await watcher.cycle();
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "completed");
  const late = await executorSend(dispatchLock, MSG_ID, "hook-worker", sends);
  assert.equal(late.acquired, false);
  assert.equal(late.reason, "already_completed");
  assert.equal(sends.length, 0);
});

test("PUERTA OCUPADA: si otro despachador posee el candado, el vigilante NO crea send job y la abstención consta", async (t) => {
  const { queue, dispatchLock, rpc, watcher } = await makeCtx(t);
  await dispatchLock.acquire({ authorizationId: MSG_ID, executorId: "otro-despachador" });
  const r = await watcher.processClaims();
  assert.equal(r.claimed, 1);
  assert.equal(r.created, 0);
  assert.equal(r.abstained, 1);
  assert.equal(await queue.readJob(MSG_ID), null); // ningún send job
  // La fila quedó reclamada en el servidor pero SIN registrar resultado:
  // nadie la despachó ni la cerró por esta vía.
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sending");
  assert.equal(rpc._state.messages.get(MSG_ID).dispatch_result_at ?? null, null);
  // Constancia: abstención del vigilante en el ledger, dueño intacto.
  const entries = await dispatchLock.ledger(MSG_ID);
  const abstention = entries.find((e) => e.event === "abstained");
  assert.ok(abstention);
  assert.equal(abstention.executor_id, WATCHER_EXECUTOR);
  assert.equal(abstention.reason, "lock_held_by_other");
  assert.equal((await dispatchLock.inspect(MSG_ID)).executor_id, "otro-despachador");
});

test("PUERTA CERRADA: una autorización ya completada no vuelve a despacharse jamás", async (t) => {
  const { queue, dispatchLock, watcher } = await makeCtx(t);
  const acq = await dispatchLock.acquire({ authorizationId: MSG_ID, executorId: WATCHER_EXECUTOR });
  await dispatchLock.complete({
    authorizationId: MSG_ID,
    attemptId: acq.attemptId,
    outcome: "indeterminate",
    detail: "cierre previo",
  });
  const r = await watcher.processClaims();
  assert.equal(r.created, 0);
  assert.equal(r.abstained, 1);
  assert.equal(await queue.readJob(MSG_ID), null);
});

test("RESULTADO SIN attempt_id: rechazado (falla cerrado), el RPC no registra y el candado NO se cierra", async (t) => {
  const { queue, dispatchLock, rpc, watcher } = await makeCtx(t);
  await watcher.cycle();
  const job = await queue.readJob(MSG_ID);
  await dropResult(queue, job, {
    // sin attempt_id: el defecto exacto del bloqueante 2
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-2001",
  });
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sending"); // intacto
  assert.equal(rpc._state.messages.get(MSG_ID).dispatch_result_at ?? null, null);
  assert.deepEqual(await fs.readdir(queue.dirs.rejected), [`${MSG_ID}.result.json`]);
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "acquired"); // NO cerrado
  assert.ok(await queue.readJob(MSG_ID), "el trabajo sigue activo: el resultado válido aún puede llegar");
});

test("RESULTADO CON INTENTO CORRECTO PERO EJECUTOR AJENO DECLARADO: rechazado", async (t) => {
  const { queue, dispatchLock, rpc, watcher } = await makeCtx(t);
  await watcher.cycle();
  const job = await queue.readJob(MSG_ID);
  await dropResult(queue, job, {
    attempt_id: job.dispatch_attempt_id, // intento correcto…
    executor_id: "hook-worker", // …pero el ejecutor declarado no es el dueño
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-2002",
  });
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sending");
  assert.deepEqual(await fs.readdir(queue.dirs.rejected), [`${MSG_ID}.result.json`]);
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "acquired");
});

test("RESULTADO SIN CANDADO (trabajo creado por fuera de la puerta): rechazado, nada se registra", async (t) => {
  const { queue, rpc, watcher } = await makeCtx(t);
  // Un trabajo escrito a mano en outbox/, SIN pasar por processClaims:
  // nunca hubo adquisición. Su "resultado" no puede registrarse.
  const fakeJob = newJobFromClaim(
    {
      id: MSG_ID,
      to_phone: "15550002222",
      approved_reply: "QA outbound ok",
      dispatch_claim_token: "00000000-0000-4000-8000-000000000909",
      dispatch_attempts: 1,
      dispatch_claimed_at: new Date().toISOString(),
    },
    CFG,
    "00000000-0000-4000-8000-000000000401",
  );
  await queue.writeJob(fakeJob);
  await dropResult(queue, fakeJob, {
    attempt_id: "intento-inventado",
    executor_id: WATCHER_EXECUTOR,
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-2003",
  });
  await watcher.processResults();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "queued"); // el RPC jamás fue llamado
  assert.deepEqual(await fs.readdir(queue.dirs.rejected), [`${MSG_ID}.result.json`]);
});

test("RESULTADO SIN executor_id: rechazado (falla cerrado), el RPC no registra y el candado NO se cierra", async (t) => {
  const { queue, dispatchLock, rpc, watcher } = await makeCtx(t);
  await watcher.cycle();
  const job = await queue.readJob(MSG_ID);
  await dropResult(queue, job, {
    attempt_id: job.dispatch_attempt_id, // intento CORRECTO…
    // …pero SIN executor_id: el defecto exacto de la ronda 2 de la
    // auditoría (antes pasaba: la identidad del ejecutor debe
    // demostrarse siempre, omitir el campo no equivale a coincidir).
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-2005",
  });
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sending"); // intacto
  assert.equal(rpc._state.messages.get(MSG_ID).dispatch_result_at ?? null, null);
  assert.deepEqual(await fs.readdir(queue.dirs.rejected), [`${MSG_ID}.result.json`]);
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "acquired"); // NO cerrado
  assert.ok(await queue.readJob(MSG_ID), "el trabajo sigue activo: el resultado válido aún puede llegar");
  // Y el resultado completo (con executor_id) sí se acepta después:
  await dropResult(queue, job, {
    attempt_id: job.dispatch_attempt_id,
    executor_id: job.dispatch_executor_id,
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-2006",
  });
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sent");
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "completed");
});

test("RESULTADO CON executor_id VACÍO: rechazado igual que si faltara", async (t) => {
  const { queue, dispatchLock, rpc, watcher } = await makeCtx(t);
  await watcher.cycle();
  const job = await queue.readJob(MSG_ID);
  await dropResult(queue, job, {
    attempt_id: job.dispatch_attempt_id,
    executor_id: "",
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-2007",
  });
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sending");
  assert.deepEqual(await fs.readdir(queue.dirs.rejected), [`${MSG_ID}.result.json`]);
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "acquired");
});

test("RECUPERACIÓN: caída entre adquirir y escribir el trabajo → el vigilante adopta SU intento, un solo candado", async (t) => {
  const { queue, dispatchLock, rpc, watcher } = await makeCtx(t);
  // Simula la caída: el vigilante adquirió (su executor_id) y murió antes
  // de escribir el send job. Ningún envío pudo ocurrir: no existía trabajo.
  const pre = await dispatchLock.acquire({ authorizationId: MSG_ID, executorId: WATCHER_EXECUTOR });
  assert.equal(pre.acquired, true);
  const r = await watcher.processClaims();
  assert.equal(r.created, 1);
  assert.equal(r.abstained, 0);
  const job = await queue.readJob(MSG_ID);
  assert.equal(job.dispatch_attempt_id, pre.attemptId); // adoptado, no uno nuevo
  const lockFiles = (await fs.readdir(path.join(queue.dirs.outbox, "..", "locks"))).filter((n) =>
    n.endsWith(".json"),
  );
  assert.deepEqual(lockFiles, [`${MSG_ID}.json`]); // un solo candado
  // Y el flujo cierra normal con un resultado de ese intento:
  await dropResult(queue, job, {
    attempt_id: pre.attemptId,
    executor_id: job.dispatch_executor_id,
    outcome: "phone_accepted",
    provider_message_id: "android-sms-qa-2004",
  });
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sent");
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "completed");
});
