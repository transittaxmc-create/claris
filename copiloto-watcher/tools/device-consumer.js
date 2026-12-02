#!/usr/bin/env node
// Herramienta del CONSUMIDOR REAL del S26 — la vía por la que la mano
// física (Amani) dispara un trabajo sellado (ronda 4, PR #105).
//
//   node tools/device-consumer.js fire --base <dir> --envelope <sobre.json>
//
// El sobre (JSON) trae SOLO: message_id, attempt_id, executor_id, to,
// text y permit_nonce. El nonce sin el registro firmado del almacén no
// autoriza nada: ESTA herramienta, en el mismo proceso que invoca el
// puente del dispositivo, (1) re-verifica el candado de la cola en el
// instante del disparo, (2) consume el permiso del almacén firmado
// validando firma, atadura y TTL sobre el registro genuino, y (3) solo
// entonces invoca message.send a través del consumidor
// (src/device-consumer.js). No hay archivos de instrucción/desenlace:
// ningún actor queda en posesión de una autorización consumida ni de
// una instrucción «lista para enviar».
//
// El secreto compartido del almacén se lee de WATCHER_PERMIT_SECRET
// (≥32 caracteres): sin él, o con uno distinto del productor, TODO se
// rechaza (la firma no verifica). Es la misma variable que usa el
// productor al acuñar.
//
// Salidas:
//   exit 0 → el consumidor llegó al punto de invocación:
//            { fired:true, blocked:true, evidence } en modo test (el
//            puente bloquea el disparo en el último tramo — NADA se
//            envió) o { fired:true, outcome } con el desenlace mapeado.
//   exit 3 → NEGADO en el punto de disparo (motivo exacto en el JSON):
//            el puente jamás se invocó.
//   exit 2 → uso inválido o guarda de seguridad.
//
// GUARDAS (las mismas del camino del teléfono):
//   - --base y --envelope son OBLIGATORIOS.
//   - En MODO TEST se RECHAZA la raíz real del vigilante (registros QA
//     …d01/…d02 intactos): los ejercicios corren sobre colas
//     desechables.
//   - El invocador cableado es el puente de TEST, que valida la
//     invocación real y bloquea el disparo. Un puente vivo NO se
//     entrega en esta corrección: --live devuelve exit 2
//     (live_bridge_not_wired) — ningún envío real puede salir de aquí.
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createDeviceConsumer } from "../src/device-consumer.js";
import {
  createBlockingTestBridge,
  S26_BRIDGE_DEVICE_ID,
} from "../src/transports/amani-device.js";

const WATCHER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--live") out.live = true;
    else if (a.startsWith("--")) out[a.slice(2)] = argv[++i];
    else out._.push(a);
  }
  return out;
}

function fail(code, obj) {
  console.log(JSON.stringify(obj));
  process.exit(code);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];
  if (command !== "fire" || !args.base || !args.envelope) {
    console.error("uso: device-consumer.js fire --base <dir> --envelope <sobre.json> [--live]");
    process.exit(2);
  }
  const base = path.resolve(args.base);
  if (args.live) {
    fail(2, {
      error: "live_bridge_not_wired",
      detail:
        "esta corrección no entrega un puente vivo: el único invocador cableado es el de test, que bloquea el disparo. Ningún envío real puede salir de esta herramienta.",
    });
  }
  if (base === WATCHER_ROOT) {
    fail(2, {
      error: "test_mode_production_base_refused",
      detail:
        "en modo test no se opera sobre la raíz real del vigilante (registros QA intactos); apunta --base a una cola desechable",
    });
  }
  const permitSecret = String(process.env.WATCHER_PERMIT_SECRET ?? "");
  if (permitSecret.length < 32) {
    fail(2, {
      error: "permit_secret_missing",
      detail: "WATCHER_PERMIT_SECRET (≥32) es obligatorio: es el secreto compartido del almacén de permisos",
    });
  }
  let env;
  try {
    env = JSON.parse(await fs.readFile(path.resolve(args.envelope), "utf8"));
  } catch {
    fail(2, { error: "envelope_unreadable", detail: "el sobre no se pudo leer como JSON" });
  }
  const bridge = createBlockingTestBridge();
  const consumer = createDeviceConsumer({
    baseDir: base,
    permitSecret,
    dispatchLock: createDispatchLock(base),
    invokeDevice: (invocation, ctx) => bridge.invoke(invocation, ctx),
    deviceId: process.env.WATCHER_BRIDGE_DEVICE_ID || S26_BRIDGE_DEVICE_ID,
    log: (m) => console.error(m),
  });
  const r = await consumer.executeSealedSend({
    messageId: env.message_id,
    attemptId: env.attempt_id,
    executorId: env.executor_id,
    to: env.to,
    text: env.text,
    permitNonce: env.permit_nonce,
  });
  if (!r.fired) {
    fail(3, { fired: false, reason: r.reason, message_id: env.message_id ?? null });
  }
  if (r.result?.kind === "blocked") {
    fail(0, {
      fired: true,
      blocked: true,
      message_id: env.message_id,
      evidence: r.result.evidence,
      detail: "el consumidor real llegó al punto de invocación; el puente de test bloqueó el disparo — nada se envió",
    });
  }
  fail(0, { fired: true, blocked: false, message_id: env.message_id, outcome: r.result?.outcome ?? null });
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
