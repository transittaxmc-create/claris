// Pruebas de la RONDA 7 en EL PUNTO EXIGIDO: el SALTO entre el
// receptor validado y el ejecutor físico. ChatGPT (ronda 6, head
// dc247856) aceptó el receptor completo y no firmó por UN punto:
// tools/bridge-receiver.js ejecutaba claimNext(), IMPRIMÍA la
// invocación validada y TERMINABA — el envío físico quedaba en
// manos de otro actor, fuera del control que reclamó la petición
// (claim imprime una orden → otro actor la ejecuta → resolve
// registra). La marca fired/ protegía el reclamo, pero no obligaba
// al ejecutor físico real a respetarlo.
//
// La ronda 7 cierra el salto: la herramienta ejecuta SOLO el acto
// integrado (run → processNext) con el invocador REAL del puente
// (canal RPC autenticado del daemon de Muse) emparejado al proceso
// del receptor por un token que nunca se imprime ni se escribe, y
// complete() verifica la INTEGRIDAD de las marcas claimed/fired.
//
// TODO corre con el canal del puente SUSTITUIDO (un contador tras el
// invocador real): la ronda 7 no ejecuta NINGÚN disparo real — ni
// siquiera al número de prueba (orden expresa de Miguel y del
// dictamen). Casos: el vector exacto del dictamen (ejecutar por
// fuera una orden impresa de claim), el acto integrado completo,
// complete sin acto integrado, marcas fabricadas/alteradas, y el
// invocador real (falla cerrado sin configuración, valida la forma,
// entrega la invocación exacta al canal).
import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createBridgeReceiver } from "../src/bridge-receiver.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { consumeDispatchPermit, mintDispatchPermit } from "../src/dispatch-permit.js";
import { createBridgeRendezvousFire } from "../src/live-phone-executor.js";
import {
  createPairedBridgeInvoker,
  createRuntimeBridgeInvoker,
} from "../src/transports/runtime-bridge-invoker.js";

const SECRET = "test-permit-secret-bridge-integrated-00007";
const MSG_ID = "00000000-0000-4000-8000-000000000701";
const EXECUTOR = "watcher:amani-s26-ultra";
const TO = "+15550004444";
const TEXT = "[QA-TEST] ronda 7 — acto integrado del receptor (sin disparo real)";
const TOKEN = "pairing-token-de-proceso-solo-en-memoria-0007";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function makeBase() {
  return fs.mkdtemp(path.join(os.tmpdir(), "watcher-r7-"));
}

async function seedConsumedPermit(base) {
  const lock = createDispatchLock(base);
  await lock.ensureDirs();
  const acq = await lock.acquire({ authorizationId: MSG_ID, executorId: EXECUTOR });
  assert.equal(acq.acquired, true);
  const permit = await mintDispatchPermit({
    baseDir: base,
    secret: SECRET,
    messageId: MSG_ID,
    attemptId: acq.attemptId,
    executorId: EXECUTOR,
  });
  const c = await consumeDispatchPermit({
    baseDir: base,
    secret: SECRET,
    nonce: permit.nonce,
    expected: { messageId: MSG_ID, attemptId: acq.attemptId, executorId: EXECUTOR },
  });
  assert.equal(c.ok, true);
  return { lock, attemptId: acq.attemptId, permitNonce: permit.nonce };
}

async function emitGenuineRequest(base, seed) {
  const { fire, dirs } = createBridgeRendezvousFire({ baseDir: base, secret: SECRET, timeoutMs: 400, pollMs: 20 });
  const invocation = {
    device_id: "655869647b8175b9",
    command: "message.send",
    params: { recipients: [{ address: TO }], body: TEXT },
  };
  const pending = fire(invocation, {
    messageId: MSG_ID,
    attemptId: seed.attemptId,
    executorId: EXECUTOR,
    permitNonce: seed.permitNonce,
  });
  pending.catch(() => {});
  let name;
  for (let i = 0; i < 200 && !name; i++) {
    const names = await fs.readdir(dirs.requests).catch(() => []);
    if (names.length) name = names[0];
    else await sleep(15);
  }
  assert.ok(name, "la petición firmada debió aparecer en requests/");
  const content = JSON.parse(await fs.readFile(path.join(dirs.requests, name), "utf8"));
  return { name, content, invocation, dirs };
}

// El canal del puente sustituido, DETRÁS del invocador real: cuenta
// las veces que el canal RPC habría sido abierto.
function fakeRpcChannel(raw = { status: "sent" }) {
  const calls = [];
  return {
    calls,
    async runRpc({ method, params }) {
      calls.push({ method, params });
      return raw;
    },
  };
}

function integratedReceiver(base, channel) {
  const invoker = createPairedBridgeInvoker({
    token: TOKEN,
    invoker: createRuntimeBridgeInvoker({ method: "device.invoke", runRpc: channel.runRpc }),
  });
  return createBridgeReceiver({
    baseDir: base,
    secret: SECRET,
    invocationToken: TOKEN,
    consumeOwnerAuthorization: async () => ({ consumed: true }),
    invokeDevice: invoker,
  });
}

test("BYPASS — el vector del dictamen: una orden impresa de claim NO se puede ejecutar por fuera", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  const { content } = await emitGenuineRequest(base, seed);
  // La orden tal como la imprimía el claim de la ronda 6: un JSON
  // con la invocación validada, en manos de un actor externo.
  const printedOrder = { fireable: true, request_id: content.request_id, invocation: content.invocation };
  const channel = fakeRpcChannel();
  const paired = createPairedBridgeInvoker({
    token: TOKEN,
    invoker: createRuntimeBridgeInvoker({ method: "device.invoke", runRpc: channel.runRpc }),
  });
  // Sin token (el actor externo no lo tiene: nunca se imprime):
  await assert.rejects(() => paired(printedOrder.invocation, { requestId: printedOrder.request_id }), /bridge_invoker_unpaired/);
  // Con un token inventado:
  await assert.rejects(
    () => paired(printedOrder.invocation, { requestId: printedOrder.request_id, receiverToken: "token-inventado" }),
    /bridge_invoker_unpaired/,
  );
  // El canal del puente JAMÁS se abrió y la petición sigue intacta.
  assert.equal(channel.calls.length, 0);
  const receiver = integratedReceiver(base, channel);
  assert.deepEqual(await fs.readdir(receiver.dirs.fired).catch(() => []), []);
});

test("ACTO INTEGRADO: reclamo → validación → marca → invocación real → resultado único, un solo proceso", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  await emitGenuineRequest(base, seed);
  const channel = fakeRpcChannel({ status: "sent" });
  const receiver = integratedReceiver(base, channel);
  const r = await receiver.processNext();
  assert.equal(r.ok, true);
  assert.equal(r.fired, true);
  // El canal recibió EXACTAMENTE la invocación validada, una vez.
  assert.equal(channel.calls.length, 1);
  assert.equal(channel.calls[0].method, "device.invoke");
  assert.equal(channel.calls[0].params.command, "message.send");
  assert.equal(channel.calls[0].params.params.recipients[0].address, TO);
  assert.equal(channel.calls[0].params.params.body, TEXT);
  // Y el resultado quedó escrito una sola vez, ecoando el id.
  const results = await fs.readdir(receiver.dirs.results);
  assert.deepEqual(results, [`${r.requestId}.json`]);
  // Un segundo acto no encuentra nada que disparar.
  const again = await receiver.processNext();
  assert.equal(again.fired, false);
  assert.equal(again.reason, "no_requests");
  assert.equal(channel.calls.length, 1);
});

test("complete SIN acto integrado: sin reclamo no registra; con reclamo pero sin marca fired/ tampoco", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  const { name, content } = await emitGenuineRequest(base, seed);
  const channel = fakeRpcChannel();
  const receiver = integratedReceiver(base, channel);
  const id = content.request_id;
  // La petición existe en requests/ pero nadie la reclamó por el
  // acto integrado: un resolve suelto no puede registrar resultado.
  const noClaim = await receiver.complete(id, { status: "sent" });
  assert.equal(noClaim.ok, false);
  assert.equal(noClaim.reason, "complete_without_claim");
  // Reclamo presente pero SIN marca de disparo (marcas a medias):
  await fs.mkdir(receiver.dirs.claimed, { recursive: true });
  await fs.copyFile(path.join(receiver.dirs.requests, name), path.join(receiver.dirs.claimed, name));
  const noMark = await receiver.complete(id, { status: "sent" });
  assert.equal(noMark.ok, false);
  assert.equal(noMark.reason, "complete_without_fire_mark");
  assert.equal(channel.calls.length, 0);
  assert.deepEqual(await fs.readdir(receiver.dirs.results).catch(() => []), []);
});

test("complete con marcas ALTERADAS: la integridad claimed/fired se verifica y el resultado se niega", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  await emitGenuineRequest(base, seed);
  const channel = fakeRpcChannel({ status: "sent" });
  const receiver = integratedReceiver(base, channel);
  const r = await receiver.processNext();
  assert.equal(r.fired, true);
  // Se borra el resultado legítimo y se altera la marca fired/ (el
  // vínculo ya no coincide con el registro reclamado): un complete
  // posterior con esas marcas fabricadas no registra nada.
  await fs.unlink(path.join(receiver.dirs.results, `${r.requestId}.json`));
  const firedPath = path.join(receiver.dirs.fired, `${r.requestId}.json`);
  const fired = JSON.parse(await fs.readFile(firedPath, "utf8"));
  fired.binding = { ...fired.binding, attempt_id: "attempt-ajeno" };
  await fs.writeFile(firedPath, JSON.stringify(fired, null, 2) + "\n", "utf8");
  const comp = await receiver.complete(r.requestId, { status: "sent" });
  assert.equal(comp.ok, false);
  assert.equal(comp.reason, "complete_marks_inconsistent");
  assert.deepEqual(await fs.readdir(receiver.dirs.results), []);
  assert.equal(channel.calls.length, 1);
});

test("invocador real del puente: falla cerrado sin método del runtime y valida la forma antes de abrir el canal", async () => {
  const channel = fakeRpcChannel();
  const invocation = {
    device_id: "655869647b8175b9",
    command: "message.send",
    params: { recipients: [{ address: TO }], body: TEXT },
  };
  // Sin método configurado: no abre el canal, no improvisa otro.
  const unconfigured = createRuntimeBridgeInvoker({ method: "", runRpc: channel.runRpc });
  await assert.rejects(() => unconfigured(invocation, {}), /bridge_rpc_not_configured/);
  assert.equal(channel.calls.length, 0);
  // Forma inválida (dos destinatarios): muere antes del canal.
  const invoker = createRuntimeBridgeInvoker({ method: "device.invoke", runRpc: channel.runRpc });
  const bad = { ...invocation, params: { ...invocation.params, recipients: [{ address: TO }, { address: TO }] } };
  await assert.rejects(() => invoker(bad, {}), /bridge_invocation_invalid/);
  assert.equal(channel.calls.length, 0);
  // Forma válida: la invocación exacta llega al canal, una vez.
  const raw = await invoker(invocation, {});
  assert.deepEqual(raw, { status: "sent" });
  assert.equal(channel.calls.length, 1);
});
