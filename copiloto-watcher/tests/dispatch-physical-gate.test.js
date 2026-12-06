// Pruebas de la RONDA 4 de la re-auditoría de ChatGPT (PR #105, sobre
// el head 1ac23369): la validación y el consumo del permiso deben
// ocurrir EN EL CONSUMIDOR REAL DEL S26, inmediatamente antes de que
// ESE consumidor ejecute message.send.
//
//   El defecto de la ronda 3: el permiso se consumía en el adaptador
//   (lado VM) y después el «puente de operador» escribía un
//   `.instruction.json` con el nonce y esperaba un `.outcome.json` —
//   la autorización se consumía ANTES del disparo físico y el
//   ejecutor real no validaba nada al enviar; el TTL se comprobaba en
//   el adaptador, no al disparar.
//
//   La corrección probada aquí:
//   - El permiso vive en un ALMACÉN FIRMADO (permits/): HMAC sobre el
//     registro; consumo por rename atómico (un solo ganador); firma,
//     atadura y TTL se validan sobre el registro genuino reclamado,
//     en el instante del consumo.
//   - El CONSUMIDOR REAL (src/device-consumer.js) es la única pieza
//     que invoca el puente: re-verifica el candado en el instante del
//     disparo y consume el permiso en el mismo acto, antes de invocar.
//   - El traspaso por archivos instrucción/desenlace quedó ELIMINADO:
//     createOperatorBridge ya no existe.
//   - El adaptador real (src/transports/amani-device.js) ya no consume
//     nada: delega el sobre sellado en el consumidor.
//   - Ninguna prueba envía un SMS real: el invocador del consumidor es
//     el puente de test, que valida la invocación exacta de la
//     superficie real y bloquea el disparo en el último tramo.
//   Las pruebas del consumidor como PROCESO separado (la herramienta
//   que la mano física ejecuta) viven en tests/device-consumer.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { consumeDispatchPermit, livePermitCount, mintDispatchPermit } from "../src/dispatch-permit.js";
import { createDeviceConsumer } from "../src/device-consumer.js";
import { createMockRpc } from "../src/mock-rpc.js";
import { PHONE_OUTCOMES } from "../src/outcomes.js";
import { createFileQueue } from "../src/filequeue.js";
import { createSender } from "../src/sender.js";
import * as amaniDevice from "../src/transports/amani-device.js";
import {
  S26_BRIDGE_DEVICE_ID,
  buildDeviceInvocation,
  createAmaniDeviceTransport,
  createBlockingTestBridge,
  mapDeviceResult,
} from "../src/transports/amani-device.js";
import { createWatcher } from "../src/watcher.js";

const execFileP = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TOOLS = path.join(ROOT, "tools");

const OWNER = "00000000-0000-4000-8000-000000000001";
const DEVICE = "samsung-test-device";
const WATCHER_EXECUTOR = `watcher:${DEVICE}`;
const MSG_ID = "00000000-0000-4000-8000-000000000201";
const SECRET = "test-permit-secret-physical-gate-000000001";
const EXPECTED = { messageId: MSG_ID, attemptId: "att-1", executorId: WATCHER_EXECUTOR };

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
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-phys-test-"));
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

// El camino completo del teléfono, con las piezas reales: sender →
// transporte → consumidor real → puente de test (bloquea el disparo).
function realPhonePath(base, queue, dispatchLock, bridge) {
  const consumer = createDeviceConsumer({
    baseDir: base,
    permitSecret: SECRET,
    dispatchLock,
    invokeDevice: (invocation, ctx) => bridge.invoke(invocation, ctx),
    log: () => {},
  });
  const transport = createAmaniDeviceTransport({ consumer });
  const sender = createSender({
    queue,
    dispatchLock,
    transport,
    permitStore: { baseDir: base, secret: SECRET },
    executorId: WATCHER_EXECUTOR,
    log: () => {},
  });
  return { consumer, transport, sender };
}

test("ALMACÉN FIRMADO: acuñar → consumir una vez; replay, forjado, alterado, cruzado y vencido — rechazados EN el consumo", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-permit-store-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  // Camino feliz + replay:
  const p1 = await mintDispatchPermit({ baseDir: base, secret: SECRET, ...EXPECTED });
  assert.equal(await livePermitCount(base), 1);
  const ok = await consumeDispatchPermit({ baseDir: base, secret: SECRET, nonce: p1.nonce, expected: EXPECTED });
  assert.equal(ok.ok, true);
  assert.equal(await livePermitCount(base), 0);
  const replay = await consumeDispatchPermit({ baseDir: base, secret: SECRET, nonce: p1.nonce, expected: EXPECTED });
  assert.deepEqual(replay, { ok: false, reason: "permit_already_consumed" });
  // Nonce inventado (nunca existió en el almacén):
  const forged = await consumeDispatchPermit({ baseDir: base, secret: SECRET, nonce: "nonce-inventado", expected: EXPECTED });
  assert.deepEqual(forged, { ok: false, reason: "permit_forged" });
  // Registro ALTERADO tras acuñar (caducidad extendida a mano): la firma no verifica.
  const p2 = await mintDispatchPermit({ baseDir: base, secret: SECRET, ...EXPECTED });
  const file2 = path.join(base, "permits", `${p2.nonce}.json`);
  const rec2 = JSON.parse(await fs.readFile(file2, "utf8"));
  rec2.expires_at_ms = Date.now() + 3_600_000;
  await fs.writeFile(file2, JSON.stringify(rec2, null, 2) + "\n", "utf8");
  const tampered = await consumeDispatchPermit({ baseDir: base, secret: SECRET, nonce: p2.nonce, expected: EXPECTED });
  assert.deepEqual(tampered, { ok: false, reason: "permit_signature_invalid" });
  // Secreto distinto del productor: la firma no verifica.
  const p3 = await mintDispatchPermit({ baseDir: base, secret: SECRET, ...EXPECTED });
  const wrongSecret = await consumeDispatchPermit({
    baseDir: base,
    secret: "otro-secreto-completamente-distinto-00000001",
    nonce: p3.nonce,
    expected: EXPECTED,
  });
  assert.deepEqual(wrongSecret, { ok: false, reason: "permit_signature_invalid" });
  // Atadura cruzada: rechazado Y quemado (ni con la atadura correcta revive).
  const p4 = await mintDispatchPermit({ baseDir: base, secret: SECRET, ...EXPECTED });
  const crossed = await consumeDispatchPermit({
    baseDir: base,
    secret: SECRET,
    nonce: p4.nonce,
    expected: { ...EXPECTED, executorId: "hook-worker" },
  });
  assert.deepEqual(crossed, { ok: false, reason: "permit_binding_mismatch" });
  const afterCross = await consumeDispatchPermit({ baseDir: base, secret: SECRET, nonce: p4.nonce, expected: EXPECTED });
  assert.deepEqual(afterCross, { ok: false, reason: "permit_already_consumed" });
  // TTL: el vencimiento se comprueba al consumir, no al acuñar.
  const p5 = await mintDispatchPermit({ baseDir: base, secret: SECRET, ...EXPECTED, ttlMs: 5 });
  await new Promise((res) => setTimeout(res, 25));
  const expired = await consumeDispatchPermit({ baseDir: base, secret: SECRET, nonce: p5.nonce, expected: EXPECTED });
  assert.deepEqual(expired, { ok: false, reason: "permit_expired" });
  assert.equal(await livePermitCount(base), 0);
});

test("TRASPASO ELIMINADO: el puente de operador (instruction/outcome) ya no existe en el adaptador", () => {
  assert.equal("createOperatorBridge" in amaniDevice, false);
  // El transporte sin consumidor real no se puede construir:
  assert.throws(() => createAmaniDeviceTransport({}), /amani_device_consumer_required/);
  assert.throws(() => createAmaniDeviceTransport({ bridge: createBlockingTestBridge() }), /amani_device_consumer_required/);
});

test("CAMINO REAL COMPLETO (sendJob → consumidor real → puente de test): ejercido hasta el punto de invocación, disparo bloqueado, cero envíos", async (t) => {
  const { base, queue, dispatchLock, job } = await makeCtx(t);
  const bridge = createBlockingTestBridge();
  const { sender } = realPhonePath(base, queue, dispatchLock, bridge);
  const r = await sender.sendJob(MSG_ID);
  assert.equal(r.authorized, true);
  assert.equal(r.blocked, true);
  assert.equal(r.dispatched, false);
  // La invocación que llegó a la costura ES la superficie real del S26:
  assert.equal(bridge.calls.length, 1);
  const inv = bridge.calls[0];
  assert.equal(inv.device_id, S26_BRIDGE_DEVICE_ID);
  assert.equal(inv.command, "message.send");
  assert.deepEqual(inv.params.recipients, [{ address: job.to_phone }]);
  assert.equal(inv.params.body, job.text);
  assert.equal(r.evidence.shot_blocked, true);
  assert.equal(r.evidence.device_touched, false);
  // Bloqueado NO es un desenlace: ningún resultado en inbox/.
  const inboxFiles = (await fs.readdir(queue.dirs.inbox)).filter((n) => n.endsWith(".result.json"));
  assert.deepEqual(inboxFiles, []);
  // El permiso quedó consumido EN el consumidor: ninguno vivo y el
  // registro consumido es la constancia.
  assert.equal(await livePermitCount(base), 0);
  const consumedFiles = await fs.readdir(path.join(base, "permits", "consumed"));
  assert.equal(consumedFiles.filter((f) => f.endsWith(".json")).length, 1);
  // Y no existe directorio de traspaso instrucción/desenlace:
  await assert.rejects(fs.access(path.join(base, "dispatch")), /ENOENT/);
});

test("MAPEO DEL DISPOSITIVO: sent/unconfirmed/failed según la semántica real de message.send; ningún desenlace afirma entrega", () => {
  assert.equal(mapDeviceResult({ status: "sent" }).outcome, "phone_accepted");
  assert.equal(mapDeviceResult({ status: "sms_send_unconfirmed" }).outcome, "phone_unconfirmed");
  assert.equal(mapDeviceResult({ status: "timeout" }).outcome, "phone_unconfirmed");
  assert.equal(mapDeviceResult({ status: "failed", error: "x" }).outcome, "phone_failed");
  assert.equal(mapDeviceResult({ status: "cualquier-otra-cosa" }).outcome, "phone_unconfirmed");
  assert.equal(mapDeviceResult(null).outcome, "phone_unconfirmed");
  for (const raw of [{ status: "sent" }, { status: "sms_send_unconfirmed" }, { status: "failed" }, { status: "blocked_test_mode" }, null]) {
    const { outcome } = mapDeviceResult(raw);
    assert.ok(outcome === null || PHONE_OUTCOMES.includes(outcome), `outcome fuera del vocabulario telefónico: ${outcome}`);
  }
  // La invocación construida es la superficie real, sin campos inventados:
  assert.deepEqual(buildDeviceInvocation({ to: "15550002222", text: "hola" }), {
    device_id: S26_BRIDGE_DEVICE_ID,
    command: "message.send",
    params: { recipients: [{ address: "15550002222" }], body: "hola" },
  });
});

test("SENDER: un transporte con la interfaz vieja (send sin dispatch) no se puede conectar — sendJob falla cerrado", async (t) => {
  const { base, queue, dispatchLock } = await makeCtx(t);
  const legacy = { async send() { return { outcome: "phone_accepted" }; } };
  const sender = createSender({
    queue,
    dispatchLock,
    transport: legacy,
    permitStore: { baseDir: base, secret: SECRET },
    executorId: WATCHER_EXECUTOR,
    log: () => {},
  });
  await assert.rejects(sender.sendJob(MSG_ID), /sender_transport_required/);
  // Y sin almacén de permisos tampoco hay acto:
  const noStore = createSender({ queue, dispatchLock, transport: createAmaniDeviceTransport({ consumer: { async executeSealedSend() { return { fired: false, reason: "x" }; } } }), executorId: WATCHER_EXECUTOR, log: () => {} });
  await assert.rejects(noStore.sendJob(MSG_ID), /sender_permit_store_required/);
});

test("CLI: guardas de seguridad — sin --base exit 2; raíz real del vigilante en modo test exit 2 sin tocar la cola", async () => {
  const cli = path.join(TOOLS, "phone-sender.js");
  const run = (script, argv, env = process.env) =>
    execFileP("node", [script, ...argv], { env }).then(
      (r) => ({ code: 0, stdout: r.stdout }),
      (e) => ({ code: e.code, stdout: e.stdout }),
    );
  const noBase = await run(cli, ["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR]);
  assert.equal(noBase.code, 2);
  const before = (await fs.readdir(path.join(ROOT, "outbox"))).sort();
  const prodBase = await run(cli, ["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", ROOT]);
  assert.equal(prodBase.code, 2);
  assert.match(prodBase.stdout, /test_mode_production_base_refused/);
  const after = (await fs.readdir(path.join(ROOT, "outbox"))).sort();
  assert.deepEqual(after, before); // la cola viva (…d01/…d02) quedó intacta
  const liveLocked = await run(cli, ["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", os.tmpdir(), "--live"], { ...process.env, WATCHER_LIVE_ENABLED: "false" });
  assert.equal(liveLocked.code, 2);
  assert.match(liveLocked.stdout, /live_locked/);
  const liveEnabled = await run(cli, ["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", os.tmpdir(), "--live"], { ...process.env, WATCHER_LIVE_ENABLED: "true" });
  assert.equal(liveEnabled.code, 3);
  assert.match(liveEnabled.stdout, /owner_single_use_authorization_gate_not_ready/);
  const consumerCli = path.join(TOOLS, "device-consumer.js");
  const consumerLocked = await run(consumerCli, ["fire", "--base", os.tmpdir(), "--envelope", path.join(os.tmpdir(), "nonexistent.json"), "--live"], { ...process.env, WATCHER_LIVE_ENABLED: "true", WATCHER_PERMIT_SECRET: SECRET });
  assert.equal(consumerLocked.code, 3);
  assert.match(consumerLocked.stdout, /owner_single_use_authorization_gate_not_ready/);
});
