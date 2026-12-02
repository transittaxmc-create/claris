// Pruebas ADVERSARIALES de la ronda 2 de la re-auditoría de ChatGPT
// (PR #105, head 976c208):
//
//   Punto 2 — la puerta debe vivir en el SENDER REAL (src/sender.js),
//   no solo en el vigilante: la comprobación del MISMO candado ocurre
//   inmediatamente antes del disparo, y el resultado que el sender
//   escribe declara attempt_id + executor_id. (Ronda 4: el conteo de
//   envíos de estas pruebas vive en la costura de invocación del
//   CONSUMIDOR REAL — src/device-consumer.js — que es quien re-verifica
//   el candado y consume el permiso firmado en el acto del disparo.)
//
//   Punto 3 — BYPASS REAL: las pruebas de la ronda 1 usaban un ejecutor
//   modelo que adquiría voluntariamente el candado. Aquí el adversario
//   NUNCA adquiere: intenta disparar directamente por el camino real
//   del sender, con trabajos ajenos, con trabajos escritos a mano sin
//   candado y con vínculos forjados. Resultado exigido: cero envíos.
//
//   Punto 4 — exclusión entre ejecutores que comparten la raíz de la
//   cola: dos instancias independientes del sender (objetos y candados
//   distintos, misma raíz) en carrera producen UN envío; y un sender
//   sobre OTRA raíz (sin el candado del trabajo) falla cerrado en vez
//   de enviar — un dispositivo que no comparte el almacén no puede
//   despachar el trabajo.
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createDeviceConsumer } from "../src/device-consumer.js";
import { createMockRpc } from "../src/mock-rpc.js";
import { createFileQueue, newJobFromClaim } from "../src/filequeue.js";
import { createSender } from "../src/sender.js";
import { createAmaniDeviceTransport, S26_BRIDGE_DEVICE_ID } from "../src/transports/amani-device.js";
import { createWatcher } from "../src/watcher.js";

// Secreto de prueba del almacén de permisos (≥32).
const TEST_PERMIT_SECRET = "test-permit-secret-adversarial-0000000000001";

const execFileP = promisify(execFile);
const TOOLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "tools");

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

function countingTransport(base, dispatchLock) {
  const calls = [];
  // Contrato ronda 4: el conteo vive EN LA COSTURA DE INVOCACIÓN del
  // consumidor real — `calls` cuenta disparos físicos alcanzados, no
  // despachos del transporte. El camino sender → transporte →
  // consumidor (re-verifica candado + consume el permiso firmado) es
  // el real; solo el dispositivo al final de la costura es un contador
  // que responde `sent`.
  const consumer = createDeviceConsumer({
    baseDir: base,
    permitSecret: TEST_PERMIT_SECRET,
    dispatchLock,
    invokeDevice: async (invocation) => {
      calls.push(invocation);
      // El doble declara un id de proveedor SINTÉTICO: sin él, el
      // vigilante registra 'indeterminate' (el contrato exige id para
      // 'sent') — el dispositivo real no devuelve id y el mapeo de
      // producción lo deja en null, sin inventarlo.
      return { status: "sent", provider_message_id: `mock-provider-${calls.length}` };
    },
    log: () => {},
  });
  const transport = createAmaniDeviceTransport({ consumer });
  transport.calls = calls;
  return transport;
}

async function makeCtx(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-adv-test-"));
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
  await watcher.processClaims(); // camino real: claim + puerta + send job
  const job = await queue.readJob(MSG_ID);
  assert.ok(job?.dispatch_attempt_id, "el trabajo nace con attempt_id de la puerta");
  return { base, queue, dispatchLock, rpc, watcher, job };
}

function makeSender(queue, dispatchLock, transport, executorId) {
  return createSender({
    queue,
    dispatchLock,
    transport,
    executorId,
    permitStore: { baseDir: path.dirname(queue.dirs.outbox), secret: TEST_PERMIT_SECRET },
    log: () => {},
  });
}

test("SENDER REAL: el sender verifica el candado y envía UNA vez; el vigilante registra y cierra", async (t) => {
  const { base, queue, dispatchLock, rpc, watcher, job } = await makeCtx(t);
  const transport = countingTransport(base, dispatchLock);
  const sender = makeSender(queue, dispatchLock, transport, WATCHER_EXECUTOR);
  const r = await sender.sendJob(MSG_ID);
  assert.equal(r.sent, true);
  assert.equal(transport.calls.length, 1);
  // El conteo vive en la costura física: la invocación exacta del S26.
  assert.deepEqual(transport.calls[0], {
    device_id: S26_BRIDGE_DEVICE_ID,
    command: "message.send",
    params: { recipients: [{ address: job.to_phone }], body: job.text },
  });
  // El resultado del sender declara attempt_id Y executor_id (obligatorios):
  const result = JSON.parse(await fs.readFile(path.join(queue.dirs.inbox, `${MSG_ID}.result.json`), "utf8"));
  assert.equal(result.attempt_id, job.dispatch_attempt_id);
  assert.equal(result.executor_id, WATCHER_EXECUTOR);
  // El vigilante lo acepta, registra 'sent' y cierra el candado:
  await watcher.cycle();
  assert.equal(rpc._state.messages.get(MSG_ID).send_state, "sent");
  assert.equal((await dispatchLock.inspect(MSG_ID)).state, "completed");
  // Un segundo intento del MISMO sender ya no encuentra trabajo activo:
  const again = await sender.sendJob(MSG_ID);
  assert.equal(again.sent, false);
  assert.equal(transport.calls.length, 1); // sigue siendo UN envío
});

test("BYPASS REAL: un ejecutor que NUNCA adquiere intenta disparar el trabajo ajeno por el sender — cero envíos", async (t) => {
  const { base, queue, dispatchLock } = await makeCtx(t);
  const transport = countingTransport(base, dispatchLock);
  // El adversario del incidente: jamás llama a acquire; va directo al
  // paso físico con su propia identidad.
  const rogue = makeSender(queue, dispatchLock, transport, "hook-worker");
  const r = await rogue.sendJob(MSG_ID);
  assert.equal(r.authorized, false);
  assert.equal(r.reason, "sender_not_designated_executor");
  assert.equal(transport.calls.length, 0); // CERO envíos
  // Tampoco puede reportar un resultado en nombre del dueño:
  const rep = await rogue.report(MSG_ID, { outcome: "phone_accepted", providerMessageId: "falso" });
  assert.equal(rep.reported, false);
  const inboxFiles = (await fs.readdir(queue.dirs.inbox)).filter((n) => n.endsWith(".result.json"));
  assert.deepEqual(inboxFiles, []); // ningún resultado falso quedó escrito
});

test("BYPASS REAL: trabajo escrito a mano en outbox/ sin pasar por la puerta — el sender no lo envía", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-adv-test-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const dispatchLock = createDispatchLock(base);
  const transport = countingTransport(base, dispatchLock);
  // (a) Trabajo sin vínculo de despacho (nunca hubo adquisición):
  const bare = newJobFromClaim(
    { id: MSG_ID, to_phone: "15550002222", approved_reply: "QA", dispatch_claim_token: "tok", dispatch_attempts: 1 },
    CFG,
    "req-1",
  );
  await queue.writeJob(bare);
  const senderA = makeSender(queue, dispatchLock, transport, WATCHER_EXECUTOR);
  const ra = await senderA.sendJob(MSG_ID);
  assert.equal(ra.authorized, false);
  assert.equal(ra.reason, "job_missing_dispatch_binding");
  // (b) Trabajo con vínculo FORJADO (attempt/executor inventados, sin
  // candado real detrás): el sender exige el candado y no lo encuentra.
  const forged = { ...bare, dispatch_attempt_id: "intento-forjado", dispatch_executor_id: "forjador" };
  await queue.writeJob(forged);
  const senderB = makeSender(queue, dispatchLock, transport, "forjador");
  const rb = await senderB.sendJob(MSG_ID);
  assert.equal(rb.authorized, false);
  assert.equal(rb.reason, "lock_missing");
  assert.equal(transport.calls.length, 0); // CERO envíos en ambos bypass
});

test("CARRERA DE SENDERS: dos instancias independientes sobre la misma raíz — exactamente UN envío", async (t) => {
  const { base, queue, job } = await makeCtx(t);
  const transport = countingTransport(base, createDispatchLock(base));
  // Dos "hosts"/procesos: objetos sender y candado DISTINTOS, misma raíz.
  const s1 = makeSender(createFileQueue(base), createDispatchLock(base), transport, WATCHER_EXECUTOR);
  const s2 = makeSender(createFileQueue(base), createDispatchLock(base), transport, WATCHER_EXECUTOR);
  const [r1, r2] = await Promise.all([s1.sendJob(MSG_ID), s2.sendJob(MSG_ID)]);
  const sent = [r1, r2].filter((r) => r.sent);
  assert.equal(sent.length, 1);
  assert.equal(transport.calls.length, 1); // UN envío físico
  const refused = [r1, r2].find((r) => !r.sent);
  assert.equal(refused.reason, "send_already_claimed");
  assert.ok(job.dispatch_attempt_id);
});

test("SENDER TRAS EL CIERRE: con el candado completado el sender no envía aunque el trabajo siga en outbox/", async (t) => {
  const { base, queue, dispatchLock, job } = await makeCtx(t);
  await dispatchLock.complete({
    authorizationId: MSG_ID,
    attemptId: job.dispatch_attempt_id,
    outcome: "indeterminate",
    detail: "cierre previo",
  });
  const transport = countingTransport(base, dispatchLock);
  const sender = makeSender(queue, dispatchLock, transport, WATCHER_EXECUTOR);
  const r = await sender.sendJob(MSG_ID);
  assert.equal(r.authorized, false);
  assert.equal(r.reason, "lock_not_acquired");
  assert.equal(transport.calls.length, 0);
});

test("OTRA RAÍZ (sin el almacén del candado): el sender falla cerrado — no envía el trabajo de otra cola", async (t) => {
  const { job } = await makeCtx(t);
  // Un dispositivo/proceso con su PROPIA raíz: recibe una copia del
  // trabajo pero NO comparte locks/. La exclusión por archivo no lo
  // cubre — y por eso el sender exige el candado y se niega.
  const otherBase = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-adv-other-"));
  t.after(() => fs.rm(otherBase, { recursive: true, force: true }));
  const otherQueue = createFileQueue(otherBase);
  await otherQueue.ensureDirs();
  await otherQueue.writeJob(job); // copia del trabajo, sin candado detrás
  const transport = countingTransport(otherBase, createDispatchLock(otherBase));
  const foreign = makeSender(otherQueue, createDispatchLock(otherBase), transport, WATCHER_EXECUTOR);
  const r = await foreign.sendJob(MSG_ID);
  assert.equal(r.authorized, false);
  assert.equal(r.reason, "lock_missing");
  assert.equal(transport.calls.length, 0); // falla cerrado, jamás envía
});

test("SENDER CLI REAL (tools/phone-sender.js): acto único send — intruso exit 3, dueño ejerce el camino y el puente de test bloquea el disparo", async (t) => {
  const { base, queue } = await makeCtx(t);
  const cli = path.join(TOOLS, "phone-sender.js");
  const run = (argv) =>
    execFileP("node", [cli, ...argv]).then(
      (r) => ({ code: 0, stdout: r.stdout }),
      (e) => ({ code: e.code, stdout: e.stdout }),
    );
  // El flujo de dos fases YA NO EXISTE: authorize/report → exit 2.
  const twoPhase = await run(["authorize", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", base]);
  assert.equal(twoPhase.code, 2);
  assert.match(twoPhase.stdout, /two_phase_flow_removed/);
  // Intruso: send con executor ajeno → exit 3, sin sendclaim, sin disparo.
  const rogue = await run(["send", "--job", MSG_ID, "--executor", "hook-worker", "--base", base]);
  assert.equal(rogue.code, 3);
  assert.match(rogue.stdout, /sender_not_designated_executor/);
  await assert.rejects(fs.access(path.join(queue.dirs.outbox, `${MSG_ID}.sendclaim`)));
  // Dueño: el acto completo corre en UN proceso; el adaptador real
  // valida la invocación del dispositivo y el puente de test BLOQUEA
  // el disparo: exit 0, blocked=true, y NO se escribe ningún resultado
  // (no hubo desenlace telefónico) ni se envió nada.
  const sent = await run(["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", base]);
  assert.equal(sent.code, 0, sent.stdout);
  const sentJson = JSON.parse(sent.stdout);
  assert.equal(sentJson.authorized, true);
  assert.equal(sentJson.dispatched, false);
  assert.equal(sentJson.blocked, true);
  assert.equal(sentJson.evidence.command, "message.send");
  assert.equal(sentJson.evidence.shot_blocked, true);
  assert.equal(sentJson.evidence.device_touched, false);
  const inboxFiles = (await fs.readdir(queue.dirs.inbox)).filter((n) => n.endsWith(".result.json"));
  assert.deepEqual(inboxFiles, []);
  // La sendclaim SÍ existe (el acto reclamó el disparo) y el historial
  // del trabajo guarda la evidencia del bloqueo:
  await fs.access(path.join(queue.dirs.outbox, `${MSG_ID}.sendclaim`));
  const jobAfter = await queue.readJob(MSG_ID);
  assert.ok(jobAfter.history.some((h) => h.event === "dispatch_blocked_test_mode"));
  // Segundo send del mismo trabajo: el disparo ya fue reclamado.
  const again = await run(["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", base]);
  assert.equal(again.code, 3);
  assert.match(again.stdout, /send_already_claimed/);
});
