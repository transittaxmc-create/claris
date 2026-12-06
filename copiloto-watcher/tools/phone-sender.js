#!/usr/bin/env node
// Camino REAL del envío desde el teléfono (Amani, S26 Ultra): UN SOLO
// ACTO con la puerta DENTRO del punto de disparo (src/sender.js +
// consumidor real src/device-consumer.js + adaptador
// src/transports/amani-device.js).
//
//   node tools/phone-sender.js send --job <message_id> --executor <id> --base <dir>
//       Corre el acto completo en UN proceso: autorizar → reclamar el
//       disparo → verificar el candado → acuñar el permiso en el
//       almacén firmado → el CONSUMIDOR REAL re-verifica el candado,
//       consume el permiso y dispara (o el puente de test lo bloquea
//       en el último tramo) → el resultado se escribe en inbox/ con
//       attempt_id + executor_id.
//       exit 0 → el acto terminó: dispatched=true (hubo disparo y
//                resultado) o blocked=true (modo test: camino ejercido
//                hasta el punto de invocación, disparo bloqueado, NADA
//                se envió).
//       exit 3 → NEGADO (motivo en el JSON): no se envió nada. Otro
//                ejecutor es el dueño, el disparo ya fue reclamado o el
//                candado no valida.
//       exit 2 → uso inválido o guarda de seguridad (ver abajo).
//
// HISTORIAL DE LA PUERTA (re-auditorías de ChatGPT, PR #105):
//   - Ronda 2: el flujo de dos fases `authorize`/`report` imprimía
//     destino y texto y el disparo físico ocurría DESPUÉS, en otra
//     herramienta — ventana entre autorización y envío. ELIMINADO:
//     `authorize` y `report` como comandos devuelven exit 2.
//   - Ronda 3: el permiso se consumía en el adaptador y el disparo real
//     se delegaba a un traspaso por archivos (instrucción/desenlace
//     con eco de nonce) que el ejecutor físico no validaba al enviar.
//     ELIMINADO: no existe puente de operador ni archivos de
//     instrucción/desenlace como mecanismo de autorización.
//   - Ronda 4: la validación y el consumo viven EN EL CONSUMIDOR REAL
//     (src/device-consumer.js), la única pieza que invoca message.send:
//     re-verifica el candado y consume el permiso del almacén firmado
//     (firma, atadura y TTL comprobados en ese instante) en el mismo
//     acto y proceso del disparo. Esta herramienta y
//     tools/device-consumer.js son las únicas vías a ese consumidor.
//
// GUARDAS DEL CLI:
//   - --base es OBLIGATORIO: la raíz de la cola se nombra siempre.
//   - En MODO TEST (por defecto) se RECHAZA la raíz real del vigilante
//     (la que contiene los registros QA …d01/…d02): los ejercicios en
//     test corren sobre colas desechables, jamás sobre la cola viva.
//   - El invocador del consumidor por defecto es el puente de TEST
//     (valida la invocación real contra la superficie del S26 y bloquea
//     el disparo en el último tramo). En MODO LIVE (--live +
//     WATCHER_LIVE_ENABLED=true) el consumidor es el EJECUTOR
//     TELEFÓNICO REAL (src/live-phone-executor.js, ronda 5): consume
//     el permiso dentro de su acto y dispara por el puente real de
//     dispositivos de Muse. También en live se RECHAZA la raíz real
//     del vigilante (registros QA …d01/…d02 intactos).
//   - El secreto del almacén de permisos sale de WATCHER_PERMIT_SECRET
//     (≥32) si está fijado; si no, se genera uno efímero del proceso
//     (el acto es de un solo proceso: acuña y consume el mismo
//     secreto). El disparo entre procesos (tools/device-consumer.js)
//     exige el secreto compartido por esa variable.
//   - --executor debe ser el ejecutor designado del trabajo (el que la
//     puerta escribió al crearlo: watcher:<deviceId>).
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY } from "../src/communications-security.js";
import { loadConfig } from "../src/config.js";
import { createSupabaseRpcClient } from "../src/supabase-rpc.js";
import { createFileQueue } from "../src/filequeue.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createDeviceConsumer } from "../src/device-consumer.js";
import { createBridgeRendezvousFire, createLivePhoneExecutor } from "../src/live-phone-executor.js";
import { createSender } from "../src/sender.js";
import {
  createAmaniDeviceTransport,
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
  if (command === "authorize" || command === "report") {
    fail(2, {
      error: "two_phase_flow_removed",
      detail:
        "authorize/report se eliminaron en la ronda 3: el envío es un solo acto con la puerta dentro del punto de disparo. Usa: send --job <id> --executor <id> --base <dir>",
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
  if (live && base === WATCHER_ROOT) {
    fail(2, {
      error: "qa_records_protected",
      detail:
        "ni en live se opera sobre la raíz real del vigilante: los registros QA …d01/…d02 no se tocan; apunta --base a una cola desechable",
    });
  }

  if (live && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) {
    fail(3, { error: "owner_single_use_authorization_gate_not_ready", detail: "el sender físico live permanece bloqueado hasta completar y validar el gate central de autorización" });
  }
  const permitSecret =
    String(process.env.WATCHER_PERMIT_SECRET ?? "").length >= 32
      ? String(process.env.WATCHER_PERMIT_SECRET)
      : `${randomUUID()}${randomUUID()}`;
  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const dispatchLock = createDispatchLock(base);
  let consumer;
  if (live) {
    // EJECUTOR REAL (ronda 5): el transporte delega en el ejecutor
    // telefónico real, que consume el permiso en su acto y dispara
    // por el puente real de dispositivos de Muse.
    const liveCfg = loadConfig();
    if (liveCfg.testMode || !liveCfg.liveEnabled || liveCfg.rpcMode !== "supabase") {
      fail(3, { error: "physical_live_configuration_not_ready", detail: "El envío físico exige WATCHER_TEST_MODE=false, WATCHER_LIVE_ENABLED=true y RPC Supabase." });
    }
    const liveRpc = createSupabaseRpcClient(liveCfg);
    const rendezvous = createBridgeRendezvousFire({ baseDir: base, secret: permitSecret, log: (m) => console.error(m) });
    consumer = createLivePhoneExecutor({
      baseDir: base,
      permitSecret,
      dispatchLock,
      fire: rendezvous.fire,
      consumeOwnerAuthorization: ({ messageId, recipientPhone, text, executorId }) => liveRpc.consumePhoneAuthorization({
        ownerId: liveCfg.ownerId,
        deviceId: liveCfg.deviceId,
        messageId,
        recipientPhone,
        senderPhone: liveCfg.senderPhone,
        text,
        executorId,
      }),
      deviceId: process.env.WATCHER_BRIDGE_DEVICE_ID || S26_BRIDGE_DEVICE_ID,
      log: (m) => console.error(m),
    });
  } else {
    const bridge = createBlockingTestBridge();
    consumer = createDeviceConsumer({
      baseDir: base,
      permitSecret,
      dispatchLock,
      invokeDevice: (invocation, ctx) => bridge.invoke(invocation, ctx),
      deviceId: process.env.WATCHER_BRIDGE_DEVICE_ID || S26_BRIDGE_DEVICE_ID,
      log: (m) => console.error(m),
    });
  }
  const transport = createAmaniDeviceTransport({ consumer });
  const sender = createSender({
    queue,
    dispatchLock,
    transport,
    permitStore: { baseDir: base, secret: permitSecret },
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
      detail: "camino real ejercido hasta el punto de invocación del consumidor; el disparo quedó bloqueado en el puente de test — nada se envió",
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
