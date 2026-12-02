// Pruebas de la RONDA 3 de la re-auditoría de ChatGPT (PR #105, sobre
// el head 549491ec): la puerta debe vivir DENTRO del acto físico de
// envío, no antes en otra herramienta.
//
//   Prioridad central (punto 2) — el flujo de dos fases authorize →
//   enviar a mano → report dejó de existir. El envío es un solo acto
//   (sender.sendJob): puerta → permiso de UN SOLO USO → el transporte
//   consume el permiso inmediatamente antes del disparo → resultado.
//   Sin permiso genuino, vigente y atado, el adaptador real no llega
//   jamás al puente del dispositivo.
//
//   Punto 3 — evidencia del ADAPTADOR REAL del teléfono: el adaptador
//   (src/transports/amani-device.js) construye la invocación exacta de
//   la superficie real del S26 (device 655869647b8175b9, comando
//   message.send, recipients/body — leída por device.describe el
//   2026-12-02) y se ejerce hasta la puerta con el puente de test, que
//   BLOQUEA el disparo sin tocar el dispositivo; y el puente de
//   operador (la costura real de Amani) se ejerce extremo a extremo
//   con un respondedor falso. Ninguna prueba envía un SMS real.
//
//   Punto 4 — el alcance entre hosts queda documentado con precisión
//   (README/STATUS/§31): claim del servidor = exclusión atómica de la
//   autorización; candado+sendclaim+permiso = el disparo en el único
//   punto de despacho. Aquí se prueba lo local: ni el reuso, ni la
//   falsificación, ni la atadura cruzada abren el disparo.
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
import { createMockRpc } from "../src/mock-rpc.js";
import { PHONE_OUTCOMES } from "../src/outcomes.js";
import { createFileQueue } from "../src/filequeue.js";
import { createSender } from "../src/sender.js";
import {
  S26_BRIDGE_DEVICE_ID,
  buildDeviceInvocation,
  createAmaniDeviceTransport,
  createBlockingTestBridge,
  createOperatorBridge,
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

const PAYLOAD = { to: "15550002222", text: "QA outbound ok", messageId: MSG_ID, attemptId: "att-1", executorId: WATCHER_EXECUTOR };

test("ADAPTADOR REAL sin permiso (o con permiso forjado): el puente jamás se toca", async () => {
  const bridge = createBlockingTestBridge();
  const transport = createAmaniDeviceTransport({ bridge });
  await assert.rejects(transport.dispatch(null, PAYLOAD), /transport_permit_rejected:permit_missing/);
  await assert.rejects(transport.dispatch({ kind: "otro", nonce: "x" }, PAYLOAD), /transport_permit_rejected:permit_missing/);
  const forged = { kind: "dispatch_permit", nonce: "nonce-inventado", message_id: MSG_ID, attempt_id: "att-1", executor_id: WATCHER_EXECUTOR };
  await assert.rejects(transport.dispatch(forged, PAYLOAD), /transport_permit_rejected:permit_forged/);
  assert.equal(bridge.calls.length, 0); // el dispositivo nunca fue alcanzado
});

test("PERMISO DE UN SOLO USO: la segunda presentación del mismo permiso se rechaza", async () => {
  const bridge = createBlockingTestBridge();
  const transport = createAmaniDeviceTransport({ bridge });
  const permit = mintDispatchPermit({ messageId: MSG_ID, attemptId: "att-1", executorId: WATCHER_EXECUTOR });
  const first = await transport.dispatch(permit, PAYLOAD);
  assert.equal(first.kind, "blocked"); // llegó al puente (de test) una vez
  assert.equal(bridge.calls.length, 1);
  await assert.rejects(transport.dispatch(permit, PAYLOAD), /transport_permit_rejected:permit_forged/);
  assert.equal(bridge.calls.length, 1); // sigue siendo UN acceso al puente
  assert.equal(livePermitCount(), 0);
});

test("PERMISO ATADO: atadura cruzada (otro mensaje u otro ejecutor) y caducidad — rechazados", async () => {
  const bridge = createBlockingTestBridge();
  const transport = createAmaniDeviceTransport({ bridge });
  const forOther = mintDispatchPermit({ messageId: "otro-mensaje", attemptId: "att-1", executorId: WATCHER_EXECUTOR });
  await assert.rejects(transport.dispatch(forOther, PAYLOAD), /transport_permit_rejected:permit_binding_mismatch/);
  const forRogue = mintDispatchPermit({ messageId: MSG_ID, attemptId: "att-1", executorId: "hook-worker" });
  await assert.rejects(transport.dispatch(forRogue, PAYLOAD), /transport_permit_rejected:permit_binding_mismatch/);
  const short = mintDispatchPermit({ messageId: MSG_ID, attemptId: "att-1", executorId: WATCHER_EXECUTOR, ttlMs: 5 });
  await new Promise((res) => setTimeout(res, 20));
  await assert.rejects(transport.dispatch(short, PAYLOAD), /transport_permit_rejected:permit_expired/);
  assert.equal(bridge.calls.length, 0);
  // El consumo directo también es de un solo uso:
  const p = mintDispatchPermit({ messageId: MSG_ID, attemptId: "att-1", executorId: WATCHER_EXECUTOR });
  assert.equal(consumeDispatchPermit(p, { messageId: MSG_ID, attemptId: "att-1", executorId: WATCHER_EXECUTOR }).ok, true);
  assert.equal(consumeDispatchPermit(p, { messageId: MSG_ID, attemptId: "att-1", executorId: WATCHER_EXECUTOR }).ok, false);
});

test("CAMINO REAL COMPLETO (sendJob + adaptador real + puente de test): ejercido hasta la puerta, disparo bloqueado, cero envíos", async (t) => {
  const { queue, dispatchLock, job } = await makeCtx(t);
  const bridge = createBlockingTestBridge();
  const transport = createAmaniDeviceTransport({ bridge });
  const sender = createSender({ queue, dispatchLock, transport, executorId: WATCHER_EXECUTOR, log: () => {} });
  const r = await sender.sendJob(MSG_ID);
  assert.equal(r.authorized, true);
  assert.equal(r.blocked, true);
  assert.equal(r.dispatched, false);
  // La invocación que llegó al puente ES la superficie real del S26:
  assert.equal(bridge.calls.length, 1);
  const inv = bridge.calls[0];
  assert.equal(inv.device_id, S26_BRIDGE_DEVICE_ID);
  assert.equal(inv.command, "message.send");
  assert.deepEqual(inv.params.recipients, [{ address: job.to_phone }]);
  assert.equal(inv.params.body, job.text);
  assert.equal(r.evidence.shot_blocked, true);
  assert.equal(r.evidence.device_touched, false);
  // Bloqueado NO es un desenlace: ningún resultado en inbox/, y el
  // permiso quedó consumido dentro del acto.
  const inboxFiles = (await fs.readdir(queue.dirs.inbox)).filter((n) => n.endsWith(".result.json"));
  assert.deepEqual(inboxFiles, []);
  assert.equal(livePermitCount(), 0);
});

test("PUENTE DE OPERADOR extremo a extremo (respondedor falso): instrucción sellada → eco del nonce → resultado registrado", async (t) => {
  const { base, queue, dispatchLock, job } = await makeCtx(t);
  const dispatchDir = path.join(base, "dispatch");
  const bridge = createOperatorBridge({ dispatchDir, timeoutMs: 5000, pollMs: 25 });
  const transport = createAmaniDeviceTransport({ bridge });
  const sender = createSender({ queue, dispatchLock, transport, executorId: WATCHER_EXECUTOR, log: () => {} });
  // Amani falso: espera la instrucción y devuelve el desenlace del
  // dispositivo haciendo eco del nonce, como haría el puente real.
  const fakeAmani = (async () => {
    const instructionFile = path.join(dispatchDir, `${MSG_ID}.instruction.json`);
    for (let i = 0; i < 200; i++) {
      try {
        const instruction = JSON.parse(await fs.readFile(instructionFile, "utf8"));
        assert.equal(instruction.invocation.command, "message.send");
        assert.equal(instruction.invocation.device_id, S26_BRIDGE_DEVICE_ID);
        await fs.writeFile(
          path.join(dispatchDir, `${MSG_ID}.outcome.json`),
          JSON.stringify({ message_id: MSG_ID, permit_nonce: instruction.permit_nonce, status: "sent" }) + "\n",
          "utf8",
        );
        return;
      } catch {
        await new Promise((res) => setTimeout(res, 25));
      }
    }
    throw new Error("la instrucción nunca apareció");
  })();
  const [r] = await Promise.all([sender.sendJob(MSG_ID), fakeAmani]);
  assert.equal(r.dispatched, true);
  assert.equal(r.outcome, "phone_accepted"); // aceptación de Android — jamás entrega de carrier
  const result = JSON.parse(await fs.readFile(path.join(queue.dirs.inbox, `${MSG_ID}.result.json`), "utf8"));
  assert.equal(result.attempt_id, job.dispatch_attempt_id);
  assert.equal(result.executor_id, WATCHER_EXECUTOR);
  assert.equal(result.provider_message_id, null); // message.send no devuelve id de proveedor: no se inventa
});

test("PUENTE DE OPERADOR: eco con nonce incorrecto o timeout → phone_unconfirmed, jamás phone_accepted", async (t) => {
  // (a) nonce incorrecto
  {
    const { base, queue, dispatchLock } = await makeCtx(t);
    const dispatchDir = path.join(base, "dispatch");
    const bridge = createOperatorBridge({ dispatchDir, timeoutMs: 5000, pollMs: 25 });
    const sender = createSender({
      queue,
      dispatchLock,
      transport: createAmaniDeviceTransport({ bridge }),
      executorId: WATCHER_EXECUTOR,
      log: () => {},
    });
    const fakeBad = (async () => {
      for (let i = 0; i < 200; i++) {
        try {
          await fs.access(path.join(dispatchDir, `${MSG_ID}.instruction.json`));
          await fs.writeFile(
            path.join(dispatchDir, `${MSG_ID}.outcome.json`),
            JSON.stringify({ message_id: MSG_ID, permit_nonce: "nonce-ajeno", status: "sent" }) + "\n",
            "utf8",
          );
          return;
        } catch {
          await new Promise((res) => setTimeout(res, 25));
        }
      }
    })();
    const [r] = await Promise.all([sender.sendJob(MSG_ID), fakeBad]);
    assert.equal(r.outcome, "phone_unconfirmed");
    const result = JSON.parse(await fs.readFile(path.join(queue.dirs.inbox, `${MSG_ID}.result.json`), "utf8"));
    assert.match(result.error, /operator_outcome_nonce_mismatch/);
  }
  // (b) nadie responde: timeout → phone_unconfirmed
  {
    const { base, queue, dispatchLock } = await makeCtx(t);
    const bridge = createOperatorBridge({ dispatchDir: path.join(base, "dispatch"), timeoutMs: 300, pollMs: 25 });
    const sender = createSender({
      queue,
      dispatchLock,
      transport: createAmaniDeviceTransport({ bridge }),
      executorId: WATCHER_EXECUTOR,
      log: () => {},
    });
    const r = await sender.sendJob(MSG_ID);
    assert.equal(r.outcome, "phone_unconfirmed");
    const result = JSON.parse(await fs.readFile(path.join(queue.dirs.inbox, `${MSG_ID}.result.json`), "utf8"));
    assert.match(result.error, /operator_bridge_timeout/);
  }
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
  const { queue, dispatchLock } = await makeCtx(t);
  const legacy = { async send() { return { outcome: "phone_accepted" }; } };
  const sender = createSender({ queue, dispatchLock, transport: legacy, executorId: WATCHER_EXECUTOR, log: () => {} });
  await assert.rejects(sender.sendJob(MSG_ID), /sender_transport_required/);
});

test("CLI: guardas de seguridad — sin --base exit 2; raíz real del vigilante en modo test exit 2 sin tocar la cola", async () => {
  const cli = path.join(TOOLS, "phone-sender.js");
  const run = (argv) =>
    execFileP("node", [cli, ...argv]).then(
      (r) => ({ code: 0, stdout: r.stdout }),
      (e) => ({ code: e.code, stdout: e.stdout }),
    );
  const noBase = await run(["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR]);
  assert.equal(noBase.code, 2);
  const before = (await fs.readdir(path.join(ROOT, "outbox"))).sort();
  const prodBase = await run(["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", ROOT]);
  assert.equal(prodBase.code, 2);
  assert.match(prodBase.stdout, /test_mode_production_base_refused/);
  const after = (await fs.readdir(path.join(ROOT, "outbox"))).sort();
  assert.deepEqual(after, before); // la cola viva (…d01/…d02) quedó intacta
  const liveLocked = await run(["send", "--job", MSG_ID, "--executor", WATCHER_EXECUTOR, "--base", os.tmpdir(), "--live"]);
  assert.equal(liveLocked.code, 2);
  assert.match(liveLocked.stdout, /live_locked/);
});
