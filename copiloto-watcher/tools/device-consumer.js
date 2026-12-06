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
//   - En MODO TEST (por defecto) el invocador es el puente de TEST,
//     que valida la invocación real y bloquea el disparo.
//   - En MODO LIVE (--live + WATCHER_LIVE_ENABLED=true) el invocador
//     es el EJECUTOR TELEFÓNICO REAL (src/live-phone-executor.js):
//     re-verifica el candado y CONSUME el permiso dentro de su acto e
//     inmediatamente dispara a través del puente real de dispositivos
//     de Muse (message.send sobre el S26) — ronda 5: el consumidor/
//     verificador ES el ejecutor real, sin simulación. También en
//     live se RECHAZA la raíz real del vigilante (los registros QA
//     …d01/…d02 no se tocan ni en live): los actos live de esta ronda
//     corren sobre colas desechables con destino de prueba.
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY } from "../src/communications-security.js";
import { loadConfig } from "../src/config.js";
import { createSupabaseRpcClient } from "../src/supabase-rpc.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createDeviceConsumer } from "../src/device-consumer.js";
import { createBridgeRendezvousFire, createLivePhoneExecutor } from "../src/live-phone-executor.js";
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
  const live = args.live === true;
  if (live) {
    const liveEnabled = String(process.env.WATCHER_LIVE_ENABLED ?? "false").trim().toLowerCase() === "true";
    if (!liveEnabled) {
      fail(2, {
        error: "live_locked",
        detail: "el modo live exige WATCHER_LIVE_ENABLED=true; sigue bloqueado por bandera",
      });
    }
    if (base === WATCHER_ROOT) {
      fail(2, {
        error: "qa_records_protected",
        detail:
          "ni en live se opera sobre la raíz real del vigilante: los registros QA …d01/…d02 no se tocan; apunta --base a una cola desechable",
      });
    }
  }
  if (live && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) {
    fail(3, { error: "owner_single_use_authorization_gate_not_ready", detail: "el consumidor físico live permanece bloqueado hasta completar y validar el gate central de autorización" });
  }
  if (!live && base === WATCHER_ROOT) {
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
  let consumer;
  if (live) {
    // EJECUTOR REAL (ronda 5): consume el permiso dentro de su acto y
    // dispara por el puente real de dispositivos de Muse.
    const liveCfg = loadConfig();
    if (liveCfg.testMode || !liveCfg.liveEnabled || liveCfg.rpcMode !== "supabase") {
      fail(3, { error: "physical_live_configuration_not_ready", detail: "El envío físico exige WATCHER_TEST_MODE=false, WATCHER_LIVE_ENABLED=true y RPC Supabase." });
    }
    const liveRpc = createSupabaseRpcClient(liveCfg);
    const rendezvous = createBridgeRendezvousFire({ baseDir: base, secret: permitSecret, log: (m) => console.error(m) });
    consumer = createLivePhoneExecutor({
      baseDir: base,
      permitSecret,
      dispatchLock: createDispatchLock(base),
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
      dispatchLock: createDispatchLock(base),
      invokeDevice: (invocation, ctx) => bridge.invoke(invocation, ctx),
      deviceId: process.env.WATCHER_BRIDGE_DEVICE_ID || S26_BRIDGE_DEVICE_ID,
      log: (m) => console.error(m),
    });
  }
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
  fail(0, {
    fired: true,
    live,
    blocked: false,
    message_id: env.message_id,
    outcome: r.result?.outcome ?? null,
    result_kind: r.result?.kind ?? null,
  });
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
