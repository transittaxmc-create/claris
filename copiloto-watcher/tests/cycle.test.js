import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMockRpc } from "../src/mock-rpc.js";
import { createFileQueue } from "../src/filequeue.js";
import { createWatcher } from "../src/watcher.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { buildClaimRequestHash } from "../src/request-hash.js";

const OWNER = "00000000-0000-4000-8000-000000000001";
const DEVICE = "samsung-test-device";
const SHAH_PHONE = "15550001111";

const CFG = {
  rpcMode: "mock",
  testMode: true,
  liveEnabled: false,
  allowlistEntries: ["5550002222"],
  allowlistNormalized: ["15550002222"],
  protectedNormalized: new Set([SHAH_PHONE]),
  ownerId: OWNER,
  deviceId: DEVICE,
  claimLimit: 5,
  pollMs: 1000,
  supabaseUrl: "",
  serviceKey: "",
  dispatchSecret: "",
};

function msg(over) {
  return {
    user_id: OWNER,
    client_id: null,
    channel: "SMS",
    lane: "sms_transport",
    direction: "outbound",
    status: "approved",
    send_state: "queued",
    is_test: true,
    dispatch_attempts: 0,
    dispatch_claim_token: null,
    dispatch_device_id: null,
    created_at: "2026-12-02T00:00:00.000Z",
    ...over,
  };
}

function fixtures() {
  return {
    messages: [
      // La única reclamable en modo test: outbound, consentida, en allowlist.
      msg({ id: "00000000-0000-4000-8000-000000000201", to_phone: "15550002222", approved_reply: "QA outbound ok" }),
      // NEGATIVO (corrección Miguel): entrante aprobada y consentida — JAMÁS se reclama.
      msg({
        id: "00000000-0000-4000-8000-000000000202",
        direction: "inbound",
        to_phone: "15550002222",
        approved_reply: "QA inbound reply",
        created_at: "2026-12-02T00:01:00.000Z",
      }),
      // Protegido (Shah): outbound y con opt-in — bloqueado en el claim.
      msg({
        id: "00000000-0000-4000-8000-000000000203",
        client_id: "00000000-0000-4000-8000-000000000102",
        to_phone: SHAH_PHONE,
        approved_reply: "QA protected",
        created_at: "2026-12-02T00:02:00.000Z",
      }),
      // Sin consentimiento outbound (unknown) — bloqueada.
      msg({
        id: "00000000-0000-4000-8000-000000000204",
        to_phone: "15550004444",
        approved_reply: "QA no consent",
        created_at: "2026-12-02T00:03:00.000Z",
      }),
      // Fila live (is_test=false) — invisible en modo test.
      msg({
        id: "00000000-0000-4000-8000-000000000205",
        is_test: false,
        to_phone: "15550003333",
        approved_reply: "Live row",
        created_at: "2026-12-02T00:04:00.000Z",
      }),
    ],
    preferences: [
      { user_id: OWNER, phone: "15550002222", sms_consent_status: "opted_in" },
      { user_id: OWNER, phone: SHAH_PHONE, sms_consent_status: "opted_in" },
      { user_id: OWNER, phone: "15550004444", sms_consent_status: "unknown" },
      { user_id: OWNER, phone: "15550003333", sms_consent_status: "opted_in" },
    ],
    clients: [
      { id: "00000000-0000-4000-8000-000000000101", user_id: OWNER, name: "Regular Client", phone: "5550002222" },
      { id: "00000000-0000-4000-8000-000000000102", user_id: OWNER, name: "Mr. Shah", phone: "5550001111" },
    ],
  };
}

async function makeWatcher(t, rpc) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-test-"));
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

test("mock: el claim aísla SOLO la outbound consentida en allowlist (inbound nunca)", async () => {
  const rpc = createMockRpc(fixtures());
  const rows = await rpc.claimOutbox({
    ownerId: OWNER,
    deviceId: DEVICE,
    limit: 20,
    requestId: "00000000-0000-4000-8000-000000000401",
    requestHash: "a".repeat(64),
    testMode: true,
    allowedPhones: ["5550002222"],
  });
  assert.deepEqual(rows.map((r) => r.id), ["00000000-0000-4000-8000-000000000201"]);
  const st = rpc._state.messages;
  assert.equal(st.get("00000000-0000-4000-8000-000000000202").send_state, "queued"); // inbound intacta
  assert.equal(st.get("00000000-0000-4000-8000-000000000203").send_state, "queued"); // Shah intacto
  assert.equal(st.get("00000000-0000-4000-8000-000000000204").send_state, "queued");
  assert.equal(st.get("00000000-0000-4000-8000-000000000205").send_state, "queued");
});

test("mock: idempotencia — replay devuelve lo mismo; otra atadura = conflicto", async () => {
  const rpc = createMockRpc(fixtures());
  const args = {
    ownerId: OWNER,
    deviceId: DEVICE,
    limit: 20,
    requestId: "00000000-0000-4000-8000-000000000401",
    requestHash: "a".repeat(64),
    testMode: true,
    allowedPhones: ["5550002222"],
  };
  const first = await rpc.claimOutbox(args);
  const replay = await rpc.claimOutbox(args);
  assert.equal(replay.length, 1);
  assert.equal(replay[0].dispatch_claim_token, first[0].dispatch_claim_token);
  await assert.rejects(
    () => rpc.claimOutbox({ ...args, requestHash: "b".repeat(64) }),
    /dispatch_request_id_conflict/,
  );
  await assert.rejects(
    () =>
      rpc.claimOutbox({
        ...args,
        requestId: "00000000-0000-4000-8000-000000000402",
        allowedPhones: [],
      }),
    /dispatch_test_allowlist_required/,
  );
});

test("ciclo completo: claim → send job → resultado → registrado, sin marcar carrier", async (t) => {
  const rpc = createMockRpc(fixtures());
  const { base, queue, watcher } = await makeWatcher(t, rpc);

  const r1 = await watcher.cycle();
  assert.equal(r1.claimed, 1);
  assert.equal(r1.created, 1);
  const job = await queue.readJob("00000000-0000-4000-8000-000000000201");
  assert.equal(job.state, "awaiting_phone_send");
  assert.equal(job.text, "QA outbound ok");
  assert.equal(job.to_phone, "15550002222");
  // La puerta de despacho ya actuó en el camino real: el trabajo nace con
  // el attempt_id del candado adquirido por el vigilante.
  assert.ok(job.dispatch_attempt_id, "el send job nace con dispatch_attempt_id (puerta obligatoria)");
  assert.equal(job.dispatch_executor_id, `watcher:${DEVICE}`);
  const lockBefore = await createDispatchLock(base).inspect(job.message_id);
  assert.equal(lockBefore.state, "acquired");
  assert.equal(lockBefore.attempt_id, job.dispatch_attempt_id);

  // Amani "envía" desde el teléfono y deja el resultado en inbox/
  // (con identificador de proveedor: el RPC real exige provider_message_id
  // para registrar 'sent'; sin él, el desenlace honesto es 'indeterminate').
  // El resultado declara el attempt_id Y el executor_id del trabajo:
  // son su prueba de dueño (ambos obligatorios desde la ronda 2).
  await fs.writeFile(
    path.join(queue.dirs.inbox, `${job.message_id}.result.json`),
    JSON.stringify({
      message_id: job.message_id,
      claim_token: job.claim_token,
      attempt_id: job.dispatch_attempt_id,
      executor_id: job.dispatch_executor_id,
      outcome: "phone_accepted",
      provider_message_id: "android-sms-qa-0001",
      reported_at: new Date().toISOString(),
    }),
  );
  await watcher.cycle();
  const lockAfter = await createDispatchLock(base).inspect(job.message_id);
  assert.equal(lockAfter.state, "completed");
  assert.equal(lockAfter.result.outcome, "sent");

  const stored = rpc._state.messages.get(job.message_id);
  assert.equal(stored.send_state, "sent");
  assert.equal(stored.provider_message_id, "android-sms-qa-0001");
  assert.equal(stored.delivered_at ?? null, null); // el teléfono NO prueba entrega de carrier
  assert.equal(await queue.readJob(job.message_id), null); // salió de outbox/
  const done = JSON.parse(
    await fs.readFile(path.join(queue.dirs.done, `${job.message_id}.json`), "utf8"),
  );
  assert.equal(done.state, "result_recorded");
  const processed = await fs.readdir(queue.dirs.processed);
  assert.deepEqual(processed, [`${job.message_id}.result.json`]);
});

test("recuperación ante caída: claim hecho y proceso muerto → replay crea el trabajo una sola vez", async (t) => {
  const rpc = createMockRpc(fixtures());
  const { queue, watcher } = await makeWatcher(t, rpc);
  // Simula la caída: la intención quedó persistida y el RPC SÍ reclamó,
  // pero el proceso murió antes de escribir los trabajos.
  const requestId = "00000000-0000-4000-8000-000000000777";
  const requestHash = buildClaimRequestHash({
    ownerId: OWNER,
    deviceId: DEVICE,
    testMode: true,
    allowlistNormalized: CFG.allowlistNormalized,
    limit: CFG.claimLimit,
  });
  await rpc.claimOutbox({
    ownerId: OWNER,
    deviceId: DEVICE,
    limit: CFG.claimLimit,
    requestId,
    requestHash,
    testMode: true,
    allowedPhones: CFG.allowlistEntries,
  });
  const stateFile = path.join(queue.dirs.outbox, "..", "watcher-state.json");
  await fs.writeFile(stateFile, JSON.stringify({ pending_claim: { request_id: requestId, request_hash: requestHash } }));

  const r = await watcher.processClaims();
  assert.equal(r.claimed, 1);
  assert.equal(r.created, 1);
  const again = await watcher.processClaims();
  assert.equal(again.created, 0); // sin duplicar el trabajo
});

test("guarda del vigilante: si un servidor viejo devolviera una fila inbound, NO se crea send job y se registra failed", async (t) => {
  const real = createMockRpc(fixtures());
  const badRow = {
    id: "00000000-0000-4000-8000-000000000202",
    to_phone: "15550002222",
    approved_reply: "QA inbound reply",
    dispatch_claim_token: "00000000-0000-4000-8000-000000000902",
    dispatch_claimed_at: new Date().toISOString(),
    dispatch_attempts: 1,
    created_at: new Date().toISOString(),
    send_state: "sending",
    dispatch_result_at: null,
    direction: "inbound",
  };
  const stubRpc = {
    claimOutbox: async () => [badRow],
    recordDispatchResult: async (args) => real.recordDispatchResult(args).catch(() => ({ recorded: false })),
  };
  // El mock real rechazaría el result (token no coincide con su estado), así
  // que para esta prueba el registro se captura con un stub dedicado:
  const recorded = [];
  stubRpc.recordDispatchResult = async (args) => {
    recorded.push(args);
    return { recorded: true };
  };
  const { queue, watcher } = await makeWatcher(t, stubRpc);
  const r = await watcher.processClaims();
  assert.equal(r.created, 0); // ningún send job para Amani
  assert.equal(await queue.readJob(badRow.id), null);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].outcome, "failed");
  assert.match(recorded[0].error, /watcher_guard:direction_not_outbound:inbound/);
  const review = await fs.readdir(queue.dirs.review);
  assert.deepEqual(review, [`${badRow.id}.json`]);
});

test("verificación post-claim: la respuesta del claim NO trae direction, pero la verificación expone la inbound y se bloquea", async (t) => {
  const real = createMockRpc(fixtures());
  // Simula el build viejo del servidor (defecto ccbb36a3): su claim devuelve
  // la fila inbound con la proyección canónica — que NO incluye direction.
  const projectionSinDirection = {
    id: "00000000-0000-4000-8000-000000000202",
    to_phone: "15550002222",
    approved_reply: "QA inbound reply",
    dispatch_claim_token: "00000000-0000-4000-8000-000000000902",
    dispatch_claimed_at: new Date().toISOString(),
    dispatch_attempts: 1,
    created_at: new Date().toISOString(),
    send_state: "sending",
    dispatch_result_at: null,
  };
  const recorded = [];
  const stubRpc = {
    claimOutbox: async () => [projectionSinDirection],
    verifyClaimedRow: async () => ({
      direction: "inbound", // la lectura posterior al claim SÍ lo expone
      send_state: "sending",
      is_test: true,
      status: "approved",
      lane: "sms_transport",
    }),
    recordDispatchResult: async (args) => {
      recorded.push(args);
      return { ok: true, alreadyProcessed: false, sendState: args.outcome };
    },
  };
  const { queue, watcher } = await makeWatcher(t, stubRpc);
  const r = await watcher.processClaims();
  assert.equal(r.created, 0); // ningún send job: la inbound jamás se despacha
  assert.equal(await queue.readJob(projectionSinDirection.id), null);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].outcome, "failed");
  assert.match(recorded[0].error, /watcher_guard:direction_not_outbound:inbound/);
  const review = await fs.readdir(queue.dirs.review);
  assert.deepEqual(review, [`${projectionSinDirection.id}.json`]);
});

test("verificación post-claim imposible → no se despacha (falla cerrado)", async (t) => {
  const recorded = [];
  const stubRpc = {
    claimOutbox: async () => [
      {
        id: "00000000-0000-4000-8000-000000000201",
        to_phone: "15550002222",
        approved_reply: "QA outbound ok",
        dispatch_claim_token: "00000000-0000-4000-8000-000000000903",
        dispatch_claimed_at: new Date().toISOString(),
        dispatch_attempts: 1,
        created_at: new Date().toISOString(),
        send_state: "sending",
        dispatch_result_at: null,
      },
    ],
    verifyClaimedRow: async () => null, // la lectura no pudo confirmar la fila
    recordDispatchResult: async (args) => {
      recorded.push(args);
      return { ok: true, alreadyProcessed: false, sendState: args.outcome };
    },
  };
  const { queue, watcher } = await makeWatcher(t, stubRpc);
  const r = await watcher.processClaims();
  assert.equal(r.created, 0);
  assert.equal(recorded.length, 1);
  assert.match(recorded[0].error, /watcher_guard:claim_verification_failed/);
});

test("resultado phone_failed se registra como failed con su error", async (t) => {
  const rpc = createMockRpc(fixtures());
  const { queue, watcher } = await makeWatcher(t, rpc);
  await watcher.cycle();
  const job = await queue.readJob("00000000-0000-4000-8000-000000000201");
  await fs.writeFile(
    path.join(queue.dirs.inbox, `${job.message_id}.result.json`),
    JSON.stringify({
      message_id: job.message_id,
      claim_token: job.claim_token,
      attempt_id: job.dispatch_attempt_id,
      executor_id: job.dispatch_executor_id,
      outcome: "phone_failed",
      error: "Sin señal en el teléfono",
      reported_at: new Date().toISOString(),
    }),
  );
  await watcher.cycle();
  const stored = rpc._state.messages.get(job.message_id);
  assert.equal(stored.send_state, "failed");
  assert.equal(stored.send_error, "Sin señal en el teléfono");
});
