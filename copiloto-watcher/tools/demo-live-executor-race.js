#!/usr/bin/env node
// Demostración de la RONDA 5 con el EJECUTOR REAL (PR #105): dos
// actos concurrentes contra la MISMA autorización a través de la ruta
// real del dispositivo (puente de dispositivos de Muse → message.send
// sobre el S26 Ultra) deben producir EXACTAMENTE UN disparo y UN
// rechazo en el ejecutor (permit_already_consumed), y un replay
// posterior debe rechazarse sin disparar de nuevo.
//
// Qué hace, en orden:
//   1) Crea una cola DESECHABLE (fuera del repo; jamás la raíz real
//      del vigilante — los registros QA …d01/…d02 no se tocan).
//   2) Siembra el trabajo QA en 'awaiting_phone_send' con su vínculo
//      de despacho, adquiere el candado como ejecutor designado y
//      acuña UN permiso de un solo uso en el almacén firmado.
//   3) Escribe el sobre sellado (nonce + vínculo + destino de prueba +
//      texto sintético) y lanza DOS procesos reales de
//      tools/device-consumer.js fire --live A LA VEZ contra ese mismo
//      sobre. El ganador consume el permiso y su petición llega al
//      puente real (executor/requests/): la mano del puente ejecuta
//      message.send sobre el S26 y devuelve el resultado crudo
//      (executor/results/). El perdedor muere en el consumo atómico y
//      jamás crea una petición.
//   4) Corre un TERCER proceso con el mismo sobre (replay): debe
//      rechazarse sin crear ninguna petición nueva.
//   5) Imprime el resumen sanitizado (destino ***8109, sin secretos).
//      La evidencia del lado del dispositivo (conteo de SMS salientes
//      con el texto de la demo en el almacén del teléfono) la levanta
//      quien opera el puente y forma parte del reporte de la ronda.
//
// Destino: SOLO el número de prueba de Miguel, desde el entorno
// (QA_TEST_PHONE, solo dígitos; ningún archivo versionado lo
// contiene). Sin la variable o con formato inválido, FALLA CERRADO
// antes de sembrar nada. Disparos reales máximos de esta demo: UNO.
//
// Uso: QA_TEST_PHONE=<dígitos> node tools/demo-live-executor-race.js [--base <dir>]
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { createFileQueue } from "../src/filequeue.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { mintDispatchPermit } from "../src/dispatch-permit.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONSUMER_CLI = path.join(ROOT, "tools", "device-consumer.js");
const MSG_ID = "00000000-0000-4000-8000-000000000d05";
const EXECUTOR_ID = "watcher:amani-s26-ultra";
const QA_TEXT =
  "[QA-TEST] Copiloto V7 ronda 5 — puerta en el ejecutor real del S26. Mensaje sintético de demostración; no requiere respuesta.";

function resolvePhone() {
  const digits = String(process.env.QA_TEST_PHONE || "").replace(/\D/g, "");
  if (!digits || digits.length < 8 || digits.length > 15) {
    console.error("[demo-r5] QA_TEST_PHONE ausente o inválido — fallo cerrado: no se siembra nada.");
    process.exit(2);
  }
  return digits;
}

const PHONE = resolvePhone();
const MASK = "***" + PHONE.slice(-4);
const SECRET =
  String(process.env.WATCHER_PERMIT_SECRET ?? "").length >= 32
    ? String(process.env.WATCHER_PERMIT_SECRET)
    : `${randomUUID()}${randomUUID()}`;

function say(line) {
  console.log(String(line).split(PHONE).join(MASK).split(`+${PHONE}`).join(MASK));
}

function runConsumer(base, envelopeFile) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CONSUMER_CLI, "fire", "--live", "--base", base, "--envelope", envelopeFile], {
      env: { ...process.env, WATCHER_PERMIT_SECRET: SECRET, WATCHER_LIVE_ENABLED: "true" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => resolve({ code, out: out.trim(), err: err.trim() }));
  });
}

async function main() {
  const argBase = process.argv.includes("--base")
    ? path.resolve(process.argv[process.argv.indexOf("--base") + 1])
    : await fs.mkdtemp(path.join(os.tmpdir(), "copiloto-ronda5-"));
  if (argBase === ROOT) {
    console.error("[demo-r5] la raíz real del vigilante está prohibida también para la demo live");
    process.exit(2);
  }
  const base = argBase;
  say(`BASE=${base}`);
  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const lock = createDispatchLock(base);
  await lock.ensureDirs();
  const acq = await lock.acquire({ authorizationId: MSG_ID, executorId: EXECUTOR_ID });
  if (!acq.acquired) {
    console.error("[demo-r5] no se pudo adquirir el candado de la demo");
    process.exit(1);
  }
  await queue.writeJob({
    message_id: MSG_ID,
    state: "awaiting_phone_send",
    direction: "outbound",
    is_test: true,
    dispatch_attempt_id: acq.attemptId,
    dispatch_executor_id: EXECUTOR_ID,
    to_masked: MASK,
  });
  const permit = await mintDispatchPermit({
    baseDir: base,
    secret: SECRET,
    messageId: MSG_ID,
    attemptId: acq.attemptId,
    executorId: EXECUTOR_ID,
  });
  const envelope = {
    message_id: MSG_ID,
    attempt_id: acq.attemptId,
    executor_id: EXECUTOR_ID,
    to: `+${PHONE}`,
    text: QA_TEXT,
    permit_nonce: permit.nonce,
  };
  const envelopeFile = path.join(base, "envelope.json");
  await fs.writeFile(envelopeFile, JSON.stringify(envelope, null, 2) + "\n", "utf8");
  say(`[demo-r5] siembra lista: msg=${MSG_ID} destino=${MASK} attempt=${acq.attemptId}`);
  say("[demo-r5] lanzando DOS actos concurrentes contra el MISMO permiso…");
  const [a, b] = await Promise.all([runConsumer(base, envelopeFile), runConsumer(base, envelopeFile)]);
  say(`[demo-r5] acto A exit=${a.code} out=${a.out}`);
  say(`[demo-r5] acto A err=${a.err}`);
  say(`[demo-r5] acto B exit=${b.code} out=${b.out}`);
  say(`[demo-r5] acto B err=${b.err}`);
  const requests = await fs.readdir(path.join(base, "executor", "requests")).catch(() => []);
  say(`[demo-r5] peticiones de disparo creadas: ${requests.length}`);
  say("[demo-r5] replay con el mismo sobre…");
  const replay = await runConsumer(base, envelopeFile);
  say(`[demo-r5] replay exit=${replay.code} out=${replay.out}`);
  const requestsAfter = await fs.readdir(path.join(base, "executor", "requests")).catch(() => []);
  say(`[demo-r5] peticiones tras el replay: ${requestsAfter.length}`);
  const firedCount = [a, b].filter((r) => {
    try {
      return JSON.parse(r.out).fired === true;
    } catch {
      return false;
    }
  }).length;
  say(`RESUMEN_DEMO_R5=${JSON.stringify({ base, fired: firedCount, requests: requests.length, requests_after_replay: requestsAfter.length, replay_exit: replay.code })}`);
  if (firedCount !== 1 || requests.length !== 1 || requestsAfter.length !== 1) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
