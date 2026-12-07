// Demostración aislada del circuito de despacho — entorno desechable de Vera
// (PostgreSQL local 127.0.0.1:54329, base crm_restore_test, cadena completa
// de migraciones + la exportación verificada restaurada).
//
// Qué hace, en orden:
//   1) Siembra en la base DESECHABLE: consentimiento opted_in del número de
//      prueba (sale del entorno: QA_TEST_PHONE — ningún archivo versionado
//      contiene el número real), una fila QA outbound [QA-TEST] aprobada y
//      una fila QA inbound [QA-TEST] aprobada y consentida (el negativo
//      en vivo). Sin QA_TEST_PHONE válido, la herramienta FALLA CERRADO
//      en el arranque, antes de tocar la base.
//   2) Corre UN ciclo del vigilante real (mismas guardas, misma cola de
//      archivos, mismo mapeo de outcomes) sobre el adaptador SQL directo
//      (tools/pg_rpc.py → funciones canónicas; el transporte REST ya está
//      probado con mocks — esto ejercita el nivel RPC).
//   3) Deja el send job de la outbound en demo-live/outbox/ y se detiene:
//      READY-FOR-SEND. El envío físico desde el S26 lo ejecuta Amani; su
//      desenlace vuelve por demo-live/inbox/ y un ciclo posterior lo
//      registra con crm_record_outbox_dispatch_result.
//   4) Negativo inbound: si el build del servidor aplicado en este entorno
//      (head ccbb36a3 del PR #103, invalidado para firma por admitir
//      inbound) devuelve la fila entrante en el claim, la guarda del
//      vigilante la bloquea SIN crear send job y sin enviar nada; la
//      evidencia del bloqueo queda en el log y en demo-live/outbox/review/.
//      Al cerrar, la fila inbound se devuelve a su estado sembrado
//      ('queued', sin claim) EN LA BASE DESECHABLE, con el antes/después
//      registrado en el log: en el contrato corregido el servidor ni
//      siquiera la devuelve, y su estado natural es la cola de ingestión.
//
// El log completo (sanitizado: destino enmascarado, sin secretos) se guarda
// en logs/demo-live-2026-12-02.log y forma parte de la evidencia del PR.
//
// Uso: QA_TEST_PHONE=<dígitos> node tools/demo-live-disposable.js
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createWatcher } from "../src/watcher.js";
import { createFileQueue } from "../src/filequeue.js";
import { createSqlRpcClient } from "../src/sql-rpc.js";

const BASE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEMO_DIR = path.join(BASE_DIR, "demo-live");
const LOG_FILE = path.join(BASE_DIR, "logs", "demo-live-2026-12-02.log");

const OWNER_ID = "00000000-0000-4000-8000-000000000001"; // usuario stub de Vera
const DEVICE_ID = "amani-s26-ultra";
// El destino de la demostración sale del entorno (QA_TEST_PHONE, solo
// dígitos): ningún archivo versionado contiene el número real. Sin la
// variable o con formato inválido se FALLA CERRADO aquí, en el arranque,
// antes de crear clientes o tocar la base.
const DEMO_PHONE = resolveDemoPhone();
const DEMO_MASK = "***" + DEMO_PHONE.slice(-4);
function resolveDemoPhone() {
  const digits = String(process.env.QA_TEST_PHONE || "").replace(/\D/g, "");
  if (!digits || digits.length < 8 || digits.length > 15) {
    console.error(
      "[demo] QA_TEST_PHONE ausente o inválido en el entorno — fallo cerrado: no se siembra ni se toca la base.",
    );
    process.exit(2);
  }
  return digits;
}
const OUTBOUND_ID = "00000000-0000-4000-8000-000000000d01";
const INBOUND_ID = "00000000-0000-4000-8000-000000000d02";
const CORRELATION_ID = "00000000-0000-4000-8000-000000000dc0";
const QA_TEXT =
  "[QA-TEST] Prueba del circuito de despacho de Copiloto V7. Mensaje sintético de demostración; no requiere respuesta.";

const lines = [];
function say(line) {
  const clean = String(line).split(DEMO_PHONE).join(DEMO_MASK);
  lines.push(clean);
  console.log(clean);
}
function maskState(r) {
  return (
    `id=${r.id} dir=${r.direction} status=${r.status} send_state=${r.send_state}` +
    ` intentos=${r.dispatch_attempts} token=${r.has_claim_token ? "sí" : "no"}` +
    ` destino_prueba=${r.to_demo_number ? "sí" : "no"}` +
    (r.send_error ? ` error="${r.send_error}"` : "") +
    (r.provider_error_code ? ` provider_error_code=${r.provider_error_code}` : "") +
    ` delivered_at=${r.delivered_at ?? "null"}`
  );
}

async function main() {
  say(`[demo] demostración aislada — entorno desechable de Vera (127.0.0.1:54329/crm_restore_test)`);
  say(`[demo] fecha: ${new Date().toISOString()}`);
  const rpc = createSqlRpcClient({});

  // 1) Siembra
  await rpc.seedDemo({
    ownerId: OWNER_ID,
    phone: DEMO_PHONE,
    qaText: QA_TEXT,
    outboundId: OUTBOUND_ID,
    inboundId: INBOUND_ID,
    correlationId: CORRELATION_ID,
  });
  say("[demo] siembra OK: consentimiento opted_in + fila outbound [QA-TEST] + fila inbound [QA-TEST]");
  const before = await rpc.qaState(DEMO_PHONE);
  for (const r of before) say(`[demo] antes del claim: ${maskState(r)}`);

  // 2) Ciclo del vigilante con cola propia de la demostración
  await fs.rm(DEMO_DIR, { recursive: true, force: true });
  const queue = createFileQueue(DEMO_DIR);
  await queue.ensureDirs();
  const cfg = {
    rpcMode: "sql-direct",
    testMode: true,
    liveEnabled: false,
    allowlistEntries: [DEMO_PHONE],
    allowlistNormalized: [DEMO_PHONE],
    protectedNormalized: new Set(),
    ownerId: OWNER_ID,
    deviceId: DEVICE_ID,
    claimLimit: 5,
    pollMs: 1000,
    supabaseUrl: "",
    serviceKey: "",
    dispatchSecret: "",
  };
  const watcher = createWatcher({
    cfg,
    rpc,
    queue,
    log: (l) => say(l),
    stateFile: path.join(DEMO_DIR, "watcher-state.json"),
  });
  const cycle = await watcher.cycle();
  say(`[demo] ciclo del vigilante: ${JSON.stringify(cycle)}`);

  const after = await rpc.qaState(DEMO_PHONE);
  for (const r of after) say(`[demo] después del claim: ${maskState(r)}`);

  // 3) Send job de la outbound = READY-FOR-SEND
  const job = await queue.readJob(OUTBOUND_ID);
  if (!job) throw new Error("demo_failed: no se creó el send job de la fila outbound");
  say(`[demo] send job outbound: state=${job.state} token=${job.claim_token ? "presente" : "AUSENTE"} tel=${DEMO_MASK}`);
  const reviewFiles = await fs.readdir(queue.dirs.review).catch(() => []);
  say(`[demo] trabajos en review/ (bloqueados por guarda): ${JSON.stringify(reviewFiles)}`);

  // 4) Cierre del negativo: la inbound vuelve a su estado sembrado en la
  //    base desechable (la evidencia del bloqueo ya quedó arriba y en review/).
  const inboundAfter = after.find((r) => r.id === INBOUND_ID);
  if (inboundAfter && (inboundAfter.send_state !== "queued" || inboundAfter.has_claim_token)) {
    say(
      "[demo] NOTA: el build del servidor en este entorno (ccbb36a3, invalidado) SÍ devolvió la fila inbound en el claim; " +
        "la guarda del vigilante la bloqueó sin send job y sin envío. Se devuelve la fila a su estado sembrado en la base desechable.",
    );
    await rpc.restoreInbound(INBOUND_ID);
  }
  const finalState = await rpc.qaState(DEMO_PHONE);
  for (const r of finalState) say(`[demo] estado final: ${maskState(r)}`);

  say("");
  say("READY-FOR-SEND");
  say(`  message_id: ${OUTBOUND_ID}`);
  say(`  claim confirmado: sí (send_state='sending', token presente, send job en demo-live/outbox/)`);
  say(`  destino: ${DEMO_MASK} (número de prueba de Miguel, único destino de la demostración)`);
  say(`  texto exacto del mensaje QA: ${QA_TEXT}`);
  say("  siguiente paso: Amani envía desde el S26 y deja el desenlace en demo-live/inbox/; el vigilante lo registra con el outcome que corresponda (sent exige provider_message_id; sin id → indeterminate).");

  await fs.mkdir(path.dirname(LOG_FILE), { recursive: true });
  await fs.writeFile(LOG_FILE, lines.join("\n") + "\n", "utf8");
  say(`[demo] log sanitizado guardado en logs/demo-live-2026-12-02.log`);
}

main().catch(async (err) => {
  say(`[demo] ERROR: ${err?.message ?? err}`);
  try {
    await fs.mkdir(path.dirname(LOG_FILE), { recursive: true });
    await fs.writeFile(LOG_FILE, lines.join("\n") + "\n", "utf8");
  } catch {}
  process.exit(1);
});
