// Pruebas de la RONDA 6 en EL PUNTO EXIGIDO: el RECEPTOR del puente
// (src/bridge-receiver.js) — el componente que toma la petición de
// disparo del encuentro y ejecuta message.send en el último punto
// físico. ChatGPT (ronda 5) aceptó todo lo del emisor y no firmó por
// UN bloqueante: en el repo no estaba demostrado que el receptor
// (1) reclame y consuma la petición de forma atómica e irrepetible;
// (2) valide identidad, vínculo, vigencia y autorización
// inmediatamente antes de ejecutar message.send; (3) rechace una
// segunda ejecución concurrente de la misma petición; (4) rechace un
// replay o una COPIA de la petición después del primer disparo;
// (5) no tenga otra ruta a message.send fuera de ese control.
//
// TODO corre con el transporte final SUSTITUIDO (un contador): la
// ronda 6 no ejecuta NINGÚN disparo real — ni siquiera al número de
// prueba. La evidencia de integración con el dispositivo real es la
// de la ronda 5 (un solo SMS QA, ya auditado).
//
// Casos: extremo a extremo con el ejecutor real de la ronda 5
// (emisor→receptor, un disparo), dos receptores concurrentes sobre
// la MISMA petición (exactamente un disparo), replay tras el
// disparo, COPIA de la petición (con claimed/ íntegro y con claimed/
// borrado), petición forjada, petición expirada con firma genuina,
// autorización ausente (permiso nunca consumido), cuerpo alterado
// tras la firma, resultado escrito una sola vez, y cableado de la
// herramienta del receptor.
import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createBridgeReceiver } from "../src/bridge-receiver.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { consumeDispatchPermit, mintDispatchPermit } from "../src/dispatch-permit.js";
import { FIRE_REQUEST_KIND, fireRequestBodyHash, signFireRequest } from "../src/fire-request.js";
import { createBridgeRendezvousFire, createLivePhoneExecutor } from "../src/live-phone-executor.js";

const SECRET = "test-permit-secret-bridge-receiver-00006";
const MSG_ID = "00000000-0000-4000-8000-000000000601";
const EXECUTOR = "watcher:amani-s26-ultra";
const TO = "+15550003333";
const TEXT = "[QA-TEST] ronda 6 — receptor del puente (sin disparo real)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function makeBase() {
  return fs.mkdtemp(path.join(os.tmpdir(), "watcher-r6-"));
}

function countingTransport(raw = { status: "sent" }, delayMs = 10) {
  const calls = [];
  return {
    calls,
    async invokeDevice(inv) {
      calls.push(inv);
      if (delayMs) await sleep(delayMs);
      return raw;
    },
  };
}

function makeReceiver(base, transport) {
  return createBridgeReceiver({ baseDir: base, secret: SECRET, invokeDevice: transport.invokeDevice, consumeOwnerAuthorization: async () => ({ consumed: true }) });
}

// Siembra candado + permiso y (salvo que se pida lo contrario) lo
// consume, como hace el ejecutor real en su acto antes de emitir.
async function seedConsumedPermit(base, { consume = true } = {}) {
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
  if (consume) {
    const c = await consumeDispatchPermit({
      baseDir: base,
      secret: SECRET,
      nonce: permit.nonce,
      expected: { messageId: MSG_ID, attemptId: acq.attemptId, executorId: EXECUTOR },
    });
    assert.equal(c.ok, true);
  }
  return { lock, attemptId: acq.attemptId, permitNonce: permit.nonce };
}

// Emite una petición GENUINA firmada con el emisor real del encuentro
// (el mismo código que usa el ejecutor en producción).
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

async function rejectionReasons(base) {
  const dir = path.join(base, "executor", "receiver-rejections");
  const names = await fs.readdir(dir).catch(() => []);
  const out = [];
  for (const n of names.filter((x) => x.endsWith(".json"))) {
    out.push(JSON.parse(await fs.readFile(path.join(dir, n), "utf8")).reason);
  }
  return out;
}

test("extremo a extremo: el ejecutor real (ronda 5) emite y el RECEPTOR dispara una sola vez", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base, { consume: false });
  const { fire } = createBridgeRendezvousFire({ baseDir: base, secret: SECRET, timeoutMs: 8000, pollMs: 20 });
  const executor = createLivePhoneExecutor({
    baseDir: base,
    permitSecret: SECRET,
    dispatchLock: seed.lock,
    fire,
    consumeOwnerAuthorization: async () => ({ consumed: true }),
  });
  const transport = countingTransport({ status: "sent" }, 5);
  const receiver = makeReceiver(base, transport);
  const envelope = {
    messageId: MSG_ID,
    attemptId: seed.attemptId,
    executorId: EXECUTOR,
    to: TO,
    text: TEXT,
    permitNonce: seed.permitNonce,
  };
  const actPromise = executor.executeSealedSend(envelope);
  let r;
  for (let i = 0; i < 200; i++) {
    r = await receiver.processNext();
    if (r.fired || (r.reason && r.reason !== "no_requests")) break;
    await sleep(25);
  }
  const act = await actPromise;
  assert.equal(r.fired, true);
  assert.equal(transport.calls.length, 1);
  assert.equal(transport.calls[0].command, "message.send");
  assert.equal(transport.calls[0].params.recipients[0].address, TO);
  assert.equal(act.fired, true);
  assert.equal(act.result.outcome, "phone_accepted");
  // requests/ vacía; la petición vive reclamada; el resultado ecoa el id.
  const dirs = receiver.dirs;
  assert.deepEqual(await fs.readdir(dirs.requests), []);
  assert.equal((await fs.readdir(dirs.claimed)).length, 1);
  assert.equal((await fs.readdir(dirs.fired)).length, 1);
  const results = await fs.readdir(dirs.results);
  assert.equal(results.length, 1);
  assert.equal(results[0], `${r.requestId}.json`);
});

test("CARRERA: dos receptores concurrentes sobre la MISMA petición → exactamente UN disparo", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  await emitGenuineRequest(base, seed);
  const tA = countingTransport({ status: "sent" }, 40);
  const tB = countingTransport({ status: "sent" }, 40);
  const rA = makeReceiver(base, tA);
  const rB = makeReceiver(base, tB);
  const [ra, rb] = await Promise.all([rA.processNext(), rB.processNext()]);
  const fired = [ra, rb].filter((r) => r.fired);
  const refused = [ra, rb].filter((r) => !r.fired);
  assert.equal(fired.length, 1);
  assert.equal(refused.length, 1);
  // El perdedor NUNCA dispara. Su motivo depende del entrelazado:
  // request_already_claimed (su link chocó con el reclamo ganador),
  // request_vanished (el archivo salió de requests/ entre su lectura
  // y su link) o no_requests (al listar, la petición ya había sido
  // reclamada por el ganador). Los tres son el mismo hecho: la
  // petición ya no estaba disponible para un segundo disparo. La
  // constancia se exige cuando el motivo es un rechazo del reclamo.
  assert.ok(
    ["request_already_claimed", "request_vanished", "no_requests"].includes(refused[0].reason),
    `motivo del perdedor: ${refused[0].reason}`,
  );
  assert.equal(tA.calls.length + tB.calls.length, 1);
  if (refused[0].reason !== "no_requests") {
    const reasons = await rejectionReasons(base);
    assert.ok(reasons.includes(refused[0].reason));
  }
});

test("replay: la misma petición re-escrita en requests/ tras el disparo se rechaza y NO dispara", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  const { name, content } = await emitGenuineRequest(base, seed);
  const transport = countingTransport();
  const receiver = makeReceiver(base, transport);
  const first = await receiver.processNext();
  assert.equal(first.fired, true);
  assert.equal(transport.calls.length, 1);
  // Replay: el MISMO archivo vuelve a requests/ (contenido idéntico).
  await fs.writeFile(path.join(receiver.dirs.requests, name), JSON.stringify(content, null, 2) + "\n", "utf8");
  const replay = await receiver.processNext();
  assert.equal(replay.fired, false);
  assert.equal(replay.reason, "request_already_claimed");
  assert.equal(transport.calls.length, 1);
  assert.ok((await rejectionReasons(base)).includes("request_already_claimed"));
});

test("COPIA de la petición tras el disparo: rechazada; y con claimed/ borrado la frena el resultado ya escrito", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  const { name, content } = await emitGenuineRequest(base, seed);
  // La copia byte a byte, guardada ANTES de procesar (el ataque).
  const copyFile = path.join(base, "copia-de-la-peticion.json");
  await fs.writeFile(copyFile, JSON.stringify(content, null, 2) + "\n", "utf8");
  const transport = countingTransport();
  const receiver = makeReceiver(base, transport);
  const first = await receiver.processNext();
  assert.equal(first.fired, true);
  // La copia entra a requests/ con el mismo nombre: muere en el reclamo.
  await fs.copyFile(copyFile, path.join(receiver.dirs.requests, name));
  const copyAttempt = await receiver.processNext();
  assert.equal(copyAttempt.fired, false);
  assert.equal(copyAttempt.reason, "request_already_claimed");
  assert.equal(transport.calls.length, 1);
  // Manipulación mayor: alguien borra claimed/{id}.json y vuelve a
  // copiar la petición. El reclamo pasa, la validación pasa (la copia
  // es genuina) — y el resultado ya escrito la frena ANTES de disparar.
  await fs.unlink(path.join(receiver.dirs.claimed, name));
  await fs.copyFile(copyFile, path.join(receiver.dirs.requests, name));
  const tampered = await receiver.processNext();
  assert.equal(tampered.fired, false);
  assert.equal(tampered.reason, "result_already_written");
  assert.equal(transport.calls.length, 1);
});

test("petición FORJADA: firma falsa → rechazo en el receptor, cero disparos, constancia escrita", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  const { dirs } = createBridgeRendezvousFire({ baseDir: base, secret: SECRET, timeoutMs: 100, pollMs: 20 });
  void dirs;
  const forged = {
    kind: FIRE_REQUEST_KIND,
    request_id: "11111111-2222-4000-8000-000000000666",
    invocation: {
      device_id: "655869647b8175b9",
      command: "message.send",
      params: { recipients: [{ address: TO }], body: TEXT },
    },
    binding: { message_id: MSG_ID, attempt_id: seed.attemptId, executor_id: EXECUTOR },
    permit_nonce: seed.permitNonce,
    body_sha256: fireRequestBodyHash(TEXT),
    issued_at_ms: Date.now(),
    expires_at_ms: Date.now() + 120_000,
    signature: "0".repeat(64),
  };
  await fs.mkdir(path.join(base, "executor", "requests"), { recursive: true });
  await fs.writeFile(
    path.join(base, "executor", "requests", `${forged.request_id}.json`),
    JSON.stringify(forged, null, 2) + "\n",
    "utf8",
  );
  const transport = countingTransport();
  const receiver = makeReceiver(base, transport);
  const r = await receiver.processNext();
  assert.equal(r.fired, false);
  assert.equal(r.reason, "request_signature_invalid");
  assert.equal(transport.calls.length, 0);
  assert.ok((await rejectionReasons(base)).includes("request_signature_invalid"));
});

test("petición EXPIRADA con firma genuina: el receptor comprueba la vigencia y no dispara", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  const past = Date.now() - 60_000;
  const rec = {
    kind: FIRE_REQUEST_KIND,
    request_id: "22222222-3333-4000-8000-000000000666",
    invocation: {
      device_id: "655869647b8175b9",
      command: "message.send",
      params: { recipients: [{ address: TO }], body: TEXT },
    },
    binding: { message_id: MSG_ID, attempt_id: seed.attemptId, executor_id: EXECUTOR },
    permit_nonce: seed.permitNonce,
    body_sha256: fireRequestBodyHash(TEXT),
    issued_at_ms: past,
    expires_at_ms: past + 1_000,
  };
  rec.signature = signFireRequest(rec, SECRET);
  await fs.mkdir(path.join(base, "executor", "requests"), { recursive: true });
  await fs.writeFile(
    path.join(base, "executor", "requests", `${rec.request_id}.json`),
    JSON.stringify(rec, null, 2) + "\n",
    "utf8",
  );
  const transport = countingTransport();
  const receiver = makeReceiver(base, transport);
  const r = await receiver.processNext();
  assert.equal(r.fired, false);
  assert.equal(r.reason, "request_expired");
  assert.equal(transport.calls.length, 0);
  assert.ok((await rejectionReasons(base)).includes("request_expired"));
});

test("AUTORIZACIÓN ausente: petición genuina pero permiso NUNCA consumido → el receptor no dispara", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base, { consume: false });
  await emitGenuineRequest(base, seed);
  const transport = countingTransport();
  const receiver = makeReceiver(base, transport);
  const r = await receiver.processNext();
  assert.equal(r.fired, false);
  assert.equal(r.reason, "authorization_not_consumed");
  assert.equal(transport.calls.length, 0);
  assert.ok((await rejectionReasons(base)).includes("authorization_not_consumed"));
});

test("cuerpo ALTERADO tras la firma: el receptor recomputa el hash del cuerpo real y lo detecta", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  const { name, content } = await emitGenuineRequest(base, seed);
  const tampered = { ...content, invocation: { ...content.invocation, params: { ...content.invocation.params, body: "texto cambiado" } } };
  await fs.writeFile(path.join(base, "executor", "requests", name), JSON.stringify(tampered, null, 2) + "\n", "utf8");
  const transport = countingTransport();
  const receiver = makeReceiver(base, transport);
  const r = await receiver.processNext();
  assert.equal(r.fired, false);
  // La firma ata el hash DECLARADO; el receptor además recomputa el
  // hash del cuerpo real de la invocación y lo contrasta: el cambio
  // de texto muere en esa comparación, sin disparo.
  assert.equal(r.reason, "request_body_mismatch");
  assert.equal(transport.calls.length, 0);
  assert.ok((await rejectionReasons(base)).includes("request_body_mismatch"));
});

test("el resultado se escribe UNA sola vez: un segundo complete del mismo id se rechaza", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  await emitGenuineRequest(base, seed);
  const transport = countingTransport();
  const receiver = makeReceiver(base, transport);
  const r = await receiver.processNext();
  assert.equal(r.fired, true);
  const again = await receiver.complete(r.requestId, { status: "sent" });
  assert.equal(again.ok, false);
  assert.equal(again.reason, "result_already_written");
  assert.equal((await fs.readdir(receiver.dirs.results)).length, 1);
  assert.equal(transport.calls.length, 1);
});

test("cableado de la herramienta del receptor: SOLO el acto integrado run → processNext (ronda 7)", async () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const src = await fs.readFile(path.join(root, "tools", "bridge-receiver.js"), "utf8");
  assert.ok(src.includes("createBridgeReceiver"), "la herramienta debe construir el receptor del repo");
  assert.ok(src.includes("processNext"), "la herramienta debe ejecutar el acto integrado processNext");
  assert.ok(src.includes("createRuntimeBridgeInvoker"), "la herramienta debe cablear el invocador REAL del puente");
  assert.ok(src.includes("createPairedBridgeInvoker"), "el invocador debe ir emparejado al proceso del receptor");
  assert.ok(src.includes("qa_records_protected"), "la herramienta protege los registros QA");
  // La frontera de la ronda 6, eliminada: ningún comando imprime una
  // invocación ejecutable ni registra resultados por separado.
  assert.ok(!src.includes("fireable"), "ningún modo puede emitir una orden ejecutable (fireable)");
  assert.ok(!src.includes('"claim"') && !src.includes('"resolve"'), "claim/resolve ya no son comandos de la herramienta");
});


test("central owner authorization denial blocks the final physical invocation", async () => {
  const base = await makeBase();
  const seed = await seedConsumedPermit(base);
  await emitGenuineRequest(base, seed);
  const transport = countingTransport();
  const receiver = createBridgeReceiver({
    baseDir: base,
    secret: SECRET,
    invokeDevice: transport.invokeDevice,
    consumeOwnerAuthorization: async () => { throw new Error("global_kill_switch_engaged"); },
  });
  const result = await receiver.processNext();
  assert.equal(result.fired, false);
  assert.equal(result.reason, "owner_single_use_authorization_consume_denied");
  assert.equal(transport.calls.length, 0);
  const saved = JSON.parse(await fs.readFile(path.join(receiver.dirs.results, result.requestId + ".json"), "utf8"));
  assert.equal(saved.raw.error, "owner_single_use_authorization_consume_denied");
});
