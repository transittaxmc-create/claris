// Pruebas de la RONDA 5 en EL PUNTO EXIGIDO: el EJECUTOR TELEFÓNICO
// REAL (src/live-phone-executor.js) — la pieza cuya llamada al puente
// de dispositivos de Muse es el disparo físico (message.send sobre el
// S26). ChatGPT (ronda 4) no firmó porque la validación y el consumo
// ocurrían frente a un puente inyectado cuya única implementación
// cableada bloqueaba el disparo: el ejecutor real nunca verificó ni
// consumió en el acto.
//
// Aquí el ejecutor corre con un paso de disparo (fire) que REGISTRA
// cada disparo y tarda unos milisegundos — la costura es el puente, y
// lo que se prueba es el acto del ejecutor: verificar el candado y
// consumir el permiso DENTRO de su llamada, inmediatamente antes del
// disparo, con un solo ganador bajo concurrencia real contra el mismo
// permiso. La demostración con el puente real y el dispositivo real
// (un solo disparo al número de prueba de Miguel) es evidencia aparte:
// tools/demo-live-executor-race.js + logs/ de la ronda.
//
// Casos: camino feliz (consume y dispara una vez), CARRERA de dos
// actos concurrentes contra el MISMO permiso (exactamente un disparo
// y un rechazo permit_already_consumed con constancia escrita),
// replay tras el disparo, nonce forjado, atadura cruzada (quema el
// permiso, no dispara), TTL vencido comprobado en el ejecutor, candado
// cerrado entre acuñar y disparar (no consume, no dispara), y el
// puente de encuentro real (la petición nace tras el consumo con la
// invocación exacta; el resultado debe ecoar el id; timeout ambiguo).
import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createBridgeReceiver } from "../src/bridge-receiver.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { consumeDispatchPermit, livePermitCount, mintDispatchPermit } from "../src/dispatch-permit.js";
import { createBridgeRendezvousFire, createLivePhoneExecutor } from "../src/live-phone-executor.js";

const SECRET = "test-permit-secret-live-executor-00000005";
const MSG_ID = "00000000-0000-4000-8000-000000000501";
const EXECUTOR = "watcher:amani-s26-ultra";
const TO = "+15550002222";
const TEXT = "[QA-TEST] ronda 5 — ejecutor real";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function makeBase() {
  return fs.mkdtemp(path.join(os.tmpdir(), "watcher-r5-"));
}

// Siembra candado adquirido + permiso acuñado para el mismo vínculo y
// devuelve el sobre sellado, como lo haría el sender antes de delegar.
async function seedSealed(base, { ttlMs } = {}) {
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
    ...(ttlMs ? { ttlMs } : {}),
  });
  return {
    lock,
    attemptId: acq.attemptId,
    envelope: {
      messageId: MSG_ID,
      attemptId: acq.attemptId,
      executorId: EXECUTOR,
      to: TO,
      text: TEXT,
      permitNonce: permit.nonce,
    },
  };
}

function makeExecutor(base, lock, fire, consumeOwnerAuthorization = async () => ({ consumed: true })) {
  return createLivePhoneExecutor({
    baseDir: base,
    permitSecret: SECRET,
    dispatchLock: lock,
    fire,
    consumeOwnerAuthorization,
  });
}

function countingFire(delayMs = 25) {
  const calls = [];
  return {
    calls,
    async fire(invocation, ctx) {
      calls.push({ invocation, ctx });
      if (delayMs) await sleep(delayMs);
      return { status: "sent" };
    },
  };
}

test("el ledger central recibe el destino, texto y ejecutor exactos antes del puente", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const order = [];
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, async (invocation, ctx) => {
    order.push("fire");
    return f.fire(invocation, ctx);
  }, async (binding) => {
    order.push("ledger");
    assert.equal(binding.messageId, MSG_ID);
    assert.equal(binding.recipientPhone, TO);
    assert.equal(binding.text, TEXT);
    assert.equal(binding.executorId, EXECUTOR);
    assert.equal(binding.attemptId, envelope.attemptId);
    return { consumed: true };
  });
  const r = await ex.executeSealedSend(envelope);
  assert.equal(r.fired, true);
  assert.deepEqual(order, ["ledger", "fire"]);
  assert.equal(f.calls.length, 1);
});

test("sin el consumidor central del ledger, el ejecutor físico se niega antes del puente", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const f = countingFire(0);
  const ex = createLivePhoneExecutor({ baseDir: base, permitSecret: SECRET, dispatchLock: lock, fire: f.fire });
  const r = await ex.executeSealedSend(envelope);
  assert.equal(r.fired, false);
  assert.equal(r.reason, "owner_single_use_authorization_consumer_missing");
  assert.equal(f.calls.length, 0);
});

test("si el ledger central deniega, el ejecutor físico no invoca message.send", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, f.fire, async () => { throw new Error("kill_switch_or_replay"); });
  const r = await ex.executeSealedSend(envelope);
  assert.equal(r.fired, false);
  assert.equal(r.reason, "owner_single_use_authorization_consume_denied");
  assert.equal(f.calls.length, 0);
});

test("camino feliz: el ejecutor consume el permiso y dispara UNA vez, en el acto", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, f.fire);
  const r = await ex.executeSealedSend(envelope);
  assert.equal(r.fired, true);
  assert.equal(r.result.outcome, "phone_accepted");
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].invocation.command, "message.send");
  assert.equal(f.calls[0].invocation.params.recipients[0].address, TO);
  assert.equal(f.calls[0].invocation.params.body, TEXT);
  assert.equal(await livePermitCount(base), 0);
});

test("CARRERA: dos actos concurrentes contra el MISMO permiso → exactamente UN disparo y UN rechazo en el ejecutor", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const f = countingFire(50);
  const exA = makeExecutor(base, lock, f.fire);
  const exB = makeExecutor(base, lock, f.fire);
  const [ra, rb] = await Promise.all([exA.executeSealedSend(envelope), exB.executeSealedSend(envelope)]);
  const fired = [ra, rb].filter((r) => r.fired);
  const refused = [ra, rb].filter((r) => !r.fired);
  assert.equal(fired.length, 1);
  assert.equal(refused.length, 1);
  assert.equal(refused[0].reason, "permit_already_consumed");
  assert.equal(f.calls.length, 1);
  // El rechazo deja constancia escrita en el ejecutor.
  const rejDir = path.join(base, "executor", "rejections");
  const constancias = (await fs.readdir(rejDir)).filter((n) => n.endsWith(".json"));
  assert.equal(constancias.length, 1);
  const c = JSON.parse(await fs.readFile(path.join(rejDir, constancias[0]), "utf8"));
  assert.equal(c.reason, "permit_already_consumed");
  assert.equal(c.message_id, MSG_ID);
});

test("replay: el mismo sobre tras el disparo se rechaza y NO vuelve a disparar", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, f.fire);
  const first = await ex.executeSealedSend(envelope);
  assert.equal(first.fired, true);
  const replay = await ex.executeSealedSend(envelope);
  assert.equal(replay.fired, false);
  assert.equal(replay.reason, "permit_already_consumed");
  assert.equal(f.calls.length, 1);
});

test("nonce forjado: rechazo permit_forged en el ejecutor, cero disparos", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, f.fire);
  const r = await ex.executeSealedSend({ ...envelope, permitNonce: "00000000-0000-4000-8000-000000000999" });
  assert.equal(r.fired, false);
  assert.equal(r.reason, "permit_forged");
  assert.equal(f.calls.length, 0);
});

test("atadura cruzada: intento ajeno quema el permiso y NO dispara", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base);
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, f.fire);
  const r = await ex.executeSealedSend({ ...envelope, attemptId: "attempt-ajeno" });
  assert.equal(r.fired, false);
  // El candado manda primero: el intento del sobre no coincide con el candado.
  assert.equal(r.reason, "lock_attempt_mismatch");
  assert.equal(f.calls.length, 0);
});

test("TTL vencido COMPROBADO EN EL EJECUTOR: el permiso nace válido y vence antes del acto", async () => {
  const base = await makeBase();
  const { lock, envelope } = await seedSealed(base, { ttlMs: 5 });
  await sleep(20);
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, f.fire);
  const r = await ex.executeSealedSend(envelope);
  assert.equal(r.fired, false);
  assert.equal(r.reason, "permit_expired");
  assert.equal(f.calls.length, 0);
});

test("candado cerrado entre acuñar y disparar: el ejecutor NO consume y NO dispara", async () => {
  const base = await makeBase();
  const { lock, envelope, attemptId } = await seedSealed(base);
  await lock.complete({ authorizationId: MSG_ID, attemptId, outcome: "phone_failed", detail: "cierre previo" });
  const f = countingFire(0);
  const ex = makeExecutor(base, lock, f.fire);
  const r = await ex.executeSealedSend(envelope);
  assert.equal(r.fired, false);
  assert.equal(r.reason, "lock_not_acquired");
  assert.equal(f.calls.length, 0);
  assert.equal(await livePermitCount(base), 1);
});

test("puente de encuentro real: la petición nace FIRMADA y el RECEPTOR la consume y responde ecoando el id", async () => {
  const base = await makeBase();
  const { lock, envelope, attemptId } = await seedSealed(base);
  // El flujo real: el permiso se consume ANTES de que la petición
  // exista (lo hace el ejecutor en su acto); aquí se consume directo
  // para aislar el tramo emisor→receptor.
  const consumed = await consumeDispatchPermit({
    baseDir: base,
    secret: SECRET,
    nonce: envelope.permitNonce,
    expected: { messageId: MSG_ID, attemptId, executorId: EXECUTOR },
  });
  assert.equal(consumed.ok, true);
  const { fire, dirs } = createBridgeRendezvousFire({ baseDir: base, secret: SECRET, timeoutMs: 5000, pollMs: 20 });
  const invocation = {
    device_id: "655869647b8175b9",
    command: "message.send",
    params: { recipients: [{ address: TO }], body: TEXT },
  };
  const pending = fire(invocation, {
    messageId: MSG_ID,
    attemptId,
    executorId: EXECUTOR,
    permitNonce: envelope.permitNonce,
  });
  // El RECEPTOR del repo (ronda 6) con el transporte final sustituido:
  // reclama, valida y «dispara» — y su resultado cierra el encuentro.
  const shots = [];
  const receiver = createBridgeReceiver({
    baseDir: base,
    secret: SECRET,
    invokeDevice: async (inv) => {
      shots.push(inv);
      return { status: "sent" };
    },
  });
  const r = await receiver.processNext();
  assert.equal(r.ok, true);
  assert.equal(r.fired, true);
  assert.equal(shots.length, 1);
  assert.deepEqual(shots[0], invocation);
  const raw = await pending;
  assert.equal(raw.status, "sent");
  // La petición quedó reclamada en claimed/, FIRMADA y atada al
  // permiso consumido; requests/ quedó vacía.
  assert.deepEqual(await fs.readdir(dirs.requests), []);
  const claimedNames = await fs.readdir(path.join(base, "executor", "claimed"));
  assert.equal(claimedNames.length, 1);
  const request = JSON.parse(await fs.readFile(path.join(base, "executor", "claimed", claimedNames[0]), "utf8"));
  assert.deepEqual(request.invocation, invocation);
  assert.equal(request.binding.message_id, MSG_ID);
  assert.equal(request.permit_nonce, envelope.permitNonce);
  assert.match(request.signature, /^[a-f0-9]{64}$/);
  assert.equal(request.request_id, r.requestId);
  void lock;
});

test("puente de encuentro: sin resultado del puente → timeout ambiguo (jamás un desenlace inventado)", async () => {
  const base = await makeBase();
  const { fire } = createBridgeRendezvousFire({ baseDir: base, secret: SECRET, timeoutMs: 300, pollMs: 25 });
  const raw = await fire(
    { device_id: "655869647b8175b9", command: "message.send", params: { recipients: [{ address: TO }], body: TEXT } },
    { messageId: MSG_ID, attemptId: "a1", executorId: EXECUTOR, permitNonce: "00000000-0000-4000-8000-000000000777" },
  );
  assert.equal(raw.status, "timeout");
});

test("puente de encuentro: sin nonce del permiso consumido la petición NO nace (falla cerrado)", async () => {
  const base = await makeBase();
  const { fire, dirs } = createBridgeRendezvousFire({ baseDir: base, secret: SECRET, timeoutMs: 300, pollMs: 25 });
  const raw = await fire(
    { device_id: "655869647b8175b9", command: "message.send", params: { recipients: [{ address: TO }], body: TEXT } },
    { messageId: MSG_ID, attemptId: "a1", executorId: EXECUTOR },
  );
  assert.equal(raw.status, "error");
  assert.equal(raw.error, "rendezvous_request_unsigned");
  assert.deepEqual(await fs.readdir(dirs.requests).catch(() => []), []);
});

test("cableado live de las herramientas: el ejecutor real, no el puente bloqueante ni el error de la ronda 4", async () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  for (const tool of ["tools/device-consumer.js", "tools/phone-sender.js"]) {
    const src = await fs.readFile(path.join(root, tool), "utf8");
    assert.ok(src.includes("createLivePhoneExecutor"), `${tool} debe cablear el ejecutor real en --live`);
    assert.ok(src.includes("createBridgeRendezvousFire"), `${tool} debe cablear el puente real de encuentro`);
    assert.ok(!src.includes("live_bridge_not_wired"), `${tool} no debe conservar el bloqueo de la ronda 4`);
  }
});
