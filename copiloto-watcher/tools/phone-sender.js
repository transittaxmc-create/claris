#!/usr/bin/env node
// Camino REAL del envío desde el teléfono (Amani, S26 Ultra): UN SOLO
// ACTO con la puerta DENTRO del disparo (src/sender.js + permiso de un
// solo uso + adaptador real src/transports/amani-device.js).
//
//   node tools/phone-sender.js send --job <message_id> --executor <id> --base <dir>
//       Corre el acto completo en UN proceso: autorizar → reclamar el
//       disparo → verificar el candado → acuñar el permiso → el
//       adaptador despacha (o el puente de test lo bloquea) → el
//       resultado se escribe en inbox/ con attempt_id + executor_id.
//       exit 0 → el acto terminó: dispatched=true (hubo disparo y
//                resultado) o blocked=true (modo test: camino ejercido
//                hasta la puerta, disparo bloqueado, NADA se envió).
//       exit 3 → NEGADO (motivo en el JSON): no se envió nada. Otro
//                ejecutor es el dueño, el disparo ya fue reclamado o el
//                candado no valida.
//       exit 2 → uso inválido o guarda de seguridad (ver abajo).
//
// QUÉ SE ELIMINÓ EN LA RONDA 3 (y por qué): el flujo de dos fases
// `authorize`/`report` de la ronda 2 imprimía destino y texto y el
// disparo físico ocurría DESPUÉS, en otra herramienta, con una ventana
// entre la autorización y el envío. Ese camino ya no existe: ningún
// comando de esta herramienta deja una autorización "lista para
// enviar" en manos de otro actor. `authorize` y `report` como comandos
// devuelven exit 2.
//
// GUARDAS DEL CLI:
//   - --base es OBLIGATORIO: la raíz de la cola se nombra siempre.
//   - En MODO TEST (por defecto) se RECHAZA la raíz real del vigilante
//     (la que contiene los registros QA …d01/…d02): los ejercicios en
//     test corren sobre colas desechables, jamás sobre la cola viva.
//   - El puente por defecto es el de TEST (bloquea el disparo en el
//     adaptador, con la invocación real validada). El puente de
//     OPERADOR (Amani ejecuta message.send en el S26) exige --live Y
//     la variable WATCHER_LIVE_ENABLED=true; el modo live sigue
//     BLOQUEADO por bandera en esta corrección: sin ambas cosas, exit 2.
//   - --executor debe ser el ejecutor designado del trabajo (el que la
//     puerta escribió al crearlo: watcher:<deviceId>).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createFileQueue } from "../src/filequeue.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createSender } from "../src/sender.js";
import {
  createAmaniDeviceTransport,
  createBlockingTestBridge,
  createOperatorBridge,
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
  if (command === "authorize" || command === "report") {
    fail(2, {
      error: "two_phase_flow_removed",
      detail:
        "authorize/report se eliminaron en la ronda 3: el envío es un solo acto con la puerta dentro del disparo. Usa: send --job <id> --executor <id> --base <dir>",
    });
  }
  if (command !== "send" || !args.job || !args.executor || !args.base) {
    console.error(
      "uso: phone-sender.js send --job <message_id> --executor <id> --base <dir> [--live]",
    );
    process.exit(2);
  }
  const base = path.resolve(args.base);
  const live = args.live === true;
  const liveEnabled = String(process.env.WATCHER_LIVE_ENABLED ?? "false").trim().toLowerCase() === "true";
  if (!live && base === WATCHER_ROOT) {
    fail(2, {
      error: "test_mode_production_base_refused",
      detail:
        "en modo test no se opera sobre la raíz real del vigilante (registros QA intactos); apunta --base a una cola desechable",
    });
  }
  if (live && !liveEnabled) {
    fail(2, {
      error: "live_locked",
      detail: "el modo live exige WATCHER_LIVE_ENABLED=true; sigue bloqueado por bandera",
    });
  }

  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const bridge = live
    ? createOperatorBridge({ dispatchDir: path.join(base, "dispatch") })
    : createBlockingTestBridge();
  const transport = createAmaniDeviceTransport({
    bridge,
    deviceId: process.env.WATCHER_BRIDGE_DEVICE_ID || S26_BRIDGE_DEVICE_ID,
  });
  const sender = createSender({
    queue,
    dispatchLock: createDispatchLock(base),
    transport,
    executorId: args.executor,
    log: (m) => console.error(m),
  });

  const r = await sender.sendJob(args.job);
  if (!r.authorized) {
    fail(3, { authorized: false, reason: r.reason, message_id: args.job });
  }
  if (r.blocked) {
    fail(0, {
      authorized: true,
      dispatched: false,
      blocked: true,
      message_id: args.job,
      evidence: r.evidence,
      detail: "camino real ejercido hasta la puerta; el disparo quedó bloqueado en el puente de test — nada se envió",
    });
  }
  if (!r.dispatched) {
    fail(3, { authorized: true, dispatched: false, reason: r.reason ?? "not_dispatched", message_id: args.job });
  }
  fail(0, {
    authorized: true,
    dispatched: true,
    message_id: args.job,
    outcome: r.outcome,
    reported: r.reported,
  });
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
