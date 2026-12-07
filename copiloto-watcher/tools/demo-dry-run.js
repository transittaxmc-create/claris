// Demostración EN SECO del ciclo completo del vigilante, contra el mock RPC
// y directorios temporales. No toca la base viva ni envía nada.
//
//   node tools/demo-dry-run.js
//
// Muestra: claim (solo outbound consentida en allowlist; la inbound, la de
// Shah, la sin consentimiento y la live quedan intactas) → send job en
// outbox/ → Amani "envía" POR EL SENDER REAL (src/sender.js: acto único
// — verifica el candado y acuña el permiso en el almacén firmado) y el
// CONSUMIDOR REAL (src/device-consumer.js: re-verifica el candado y
// consume el permiso en el punto de disparo; solo el DISPOSITIVO es
// simulado, en la costura de invocación) → el resultado se registra
// según el contrato: el teléfono aceptó (phone_accepted) pero
// message.send no devuelve id de proveedor, así que el registro es
// 'indeterminate' — jamás 'sent' sin id, jamás entrega de carrier →
// trabajo en done/.
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMockRpc } from "../src/mock-rpc.js";
import { createDeviceConsumer } from "../src/device-consumer.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createFileQueue } from "../src/filequeue.js";
import { createSender } from "../src/sender.js";
import { createAmaniDeviceTransport } from "../src/transports/amani-device.js";
import { createWatcher } from "../src/watcher.js";

// Secreto de demostración (≥32): en producción el almacén usa el
// secreto compartido de WATCHER_PERMIT_SECRET.
const DEMO_PERMIT_SECRET = "demo-permit-secret-no-usar-en-produccion-0001";

const OWNER = "00000000-0000-4000-8000-000000000001";
const cfg = {
  rpcMode: "mock",
  testMode: true,
  liveEnabled: false,
  allowlistEntries: ["5550002222"],
  allowlistNormalized: ["15550002222"],
  protectedNormalized: new Set(["15550001111"]),
  ownerId: OWNER,
  deviceId: "samsung-test-device",
  claimLimit: 5,
  pollMs: 1000,
  supabaseUrl: "",
  serviceKey: "",
  dispatchSecret: "",
};

const base = (over) => ({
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
});

const rpc = createMockRpc({
  messages: [
    base({ id: "00000000-0000-4000-8000-000000000201", to_phone: "15550002222", approved_reply: "[QA-TEST] Mensaje sintético outbound" }),
    base({ id: "00000000-0000-4000-8000-000000000202", direction: "inbound", to_phone: "15550002222", approved_reply: "[QA-TEST] Entrante — nunca se reclama", created_at: "2026-12-02T00:01:00.000Z" }),
    base({ id: "00000000-0000-4000-8000-000000000203", client_id: "00000000-0000-4000-8000-000000000102", to_phone: "15550001111", approved_reply: "[QA-TEST] Protegido", created_at: "2026-12-02T00:02:00.000Z" }),
    base({ id: "00000000-0000-4000-8000-000000000204", to_phone: "15550004444", approved_reply: "[QA-TEST] Sin consentimiento", created_at: "2026-12-02T00:03:00.000Z" }),
  ],
  preferences: [
    { user_id: OWNER, phone: "15550002222", sms_consent_status: "opted_in" },
    { user_id: OWNER, phone: "15550001111", sms_consent_status: "opted_in" },
    { user_id: OWNER, phone: "15550004444", sms_consent_status: "unknown" },
  ],
  clients: [
    { id: "00000000-0000-4000-8000-000000000102", user_id: OWNER, name: "Mr. Shah", phone: "5550001111" },
  ],
});

const dir = await fs.mkdtemp(path.join(os.tmpdir(), "watcher-demo-"));
const queue = createFileQueue(dir);
await queue.ensureDirs();
const watcher = createWatcher({ cfg, rpc, queue, stateFile: path.join(dir, "watcher-state.json") });

console.log("== 1) Ciclo de reclamo ==");
const r1 = await watcher.cycle();
console.log("   reclamadas:", r1.claimed, "| send jobs creados:", r1.created);
for (const [id, m] of rpc._state.messages) {
  console.log(`   msg …${id.slice(-3)} direction=${m.direction} send_state=${m.send_state}`);
}
const jobs = await queue.listJobs();
for (const j of jobs) {
  console.log(`   outbox/${j.message_id}.json → state=${j.state} tel=***${String(j.to_phone).slice(-4)} text="${j.text}"`);
}

console.log("== 2) Amani envía desde el teléfono, por el sender y el consumidor reales (dispositivo simulado) ==");
const job = jobs[0];
const demoLock = createDispatchLock(dir);
const consumer = createDeviceConsumer({
  baseDir: dir,
  permitSecret: DEMO_PERMIT_SECRET,
  dispatchLock: demoLock,
  // Solo el DISPOSITIVO es simulado, en la costura de invocación del
  // consumidor: la puerta entera (candado + permiso) es la real.
  invokeDevice: async (invocation) => {
    console.log(
      `   dispositivo (simulado): SMS a ***${String(invocation.params.recipients[0].address).slice(-4)} "${invocation.params.body}" (permiso consumido en el consumidor)`,
    );
    return { status: "sent" };
  },
  log: (m) => console.log(`   ${m}`),
});
const sender = createSender({
  queue,
  dispatchLock: demoLock,
  executorId: job.dispatch_executor_id,
  permitStore: { baseDir: dir, secret: DEMO_PERMIT_SECRET },
  transport: createAmaniDeviceTransport({ consumer }),
  log: (m) => console.log(`   ${m}`),
});
const sent = await sender.sendJob(job.message_id);
console.log(`   sender: sent=${sent.sent} outcome=${sent.outcome}`);
await watcher.cycle();
const stored = rpc._state.messages.get(job.message_id);
console.log(`   CRM: send_state=${stored.send_state} delivered_at=${stored.delivered_at ?? null} (null = el teléfono no prueba carrier)`);
console.log("   outbox activo:", (await queue.listJobs()).length, "| done/:", await fs.readdir(queue.dirs.done));
console.log("== Demostración en seco completa ==");
await fs.rm(dir, { recursive: true, force: true });
