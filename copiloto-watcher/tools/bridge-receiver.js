#!/usr/bin/env node
// Herramienta del RECEPTOR del puente — el último punto físico antes
// de message.send. RONDA 7 (PR #105): el acto INTEGRADO, sin salto.
//
//   node tools/bridge-receiver.js run --base <dir>
//
// QUÉ CAMBIÓ (dictamen de la ronda 6): la versión anterior ofrecía
// `claim`/`resolve`: claim reclamaba la petición, IMPRIMÍA la
// invocación validada en JSON y TERMINABA — el envío físico quedaba
// en manos de otro actor, separado del control que reclamó. Eso
// reproducía la frontera de la ronda 5. Esos comandos YA NO EXISTEN.
//
// EL ACTO INTEGRADO (`run`, el único comando):
//   1. La herramienta construye el receptor del repo
//      (src/bridge-receiver.js) con el invocador REAL del puente de
//      dispositivos de Muse (src/transports/
//      runtime-bridge-invoker.js: el canal RPC autenticado del
//      daemon, método nombrado por el runtime en
//      WATCHER_BRIDGE_RPC_METHOD) EMPAREJADO a este proceso por un
//      token aleatorio que vive solo en memoria — nunca se imprime,
//      nunca se escribe a disco.
//   2. Ejecuta processNext() en bucle hasta agotar las peticiones
//      pendientes: reclamo atómico → validación completa → marca
//      fired/ → invocación física → resultado escrito una sola vez,
//      TODO dentro del mismo proceso y el mismo acto por petición.
//   3. La salida de `run` son SOLO conteos y motivos por request_id:
//      jamás imprime una invocación, un destinatario ni un cuerpo.
//      No existe ninguna orden impresa que otro actor pueda tomar y
//      ejecutar por fuera: sin el token de este proceso, el
//      invocador emparejado se niega (bridge_invoker_unpaired) y el
//      canal del puente jamás se abre.
//
// GUARDAS:
//   - --base es OBLIGATORIO y se RECHAZA la raíz real del vigilante
//     (registros QA …d01/…d02 intactos en todo modo).
//   - El secreto compartido sale de WATCHER_PERMIT_SECRET (≥32).
//   - Sin WATCHER_BRIDGE_RPC_METHOD la herramienta FALLA CERRADO al
//     arrancar (bridge_rpc_not_configured): no reclama nada y no
//     improvisa ningún canal alternativo.
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createBridgeReceiver } from "../src/bridge-receiver.js";
import { loadConfig } from "../src/config.js";
import { createSupabaseRpcClient } from "../src/supabase-rpc.js";
import { S26_BRIDGE_DEVICE_ID } from "../src/transports/amani-device.js";
import {
  createPairedBridgeInvoker,
  createRuntimeBridgeInvoker,
} from "../src/transports/runtime-bridge-invoker.js";

const WATCHER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY } from "../src/communications-security.js";

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) out[a.slice(2)] = argv[++i];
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
  if (command !== "run" || !args.base) {
    console.error("uso: bridge-receiver.js run --base <dir>");
    process.exit(2);
  }
  const base = path.resolve(args.base);
  if (base === WATCHER_ROOT) {
    fail(2, {
      error: "qa_records_protected",
      detail:
        "el receptor no opera sobre la raíz real del vigilante: los registros QA …d01/…d02 no se tocan; apunta --base a la cola del acto",
    });
  }
  const secret = String(process.env.WATCHER_PERMIT_SECRET ?? "");
  if (secret.length < 32) {
    fail(2, {
      error: "permit_secret_missing",
      detail: "WATCHER_PERMIT_SECRET (≥32) es obligatorio: es el secreto compartido del almacén y de las peticiones firmadas",
    });
  }
  const rpcMethod = String(process.env.WATCHER_BRIDGE_RPC_METHOD ?? "").trim();
  if (!rpcMethod) {
    fail(2, {
      error: "bridge_rpc_not_configured",
      detail:
        "WATCHER_BRIDGE_RPC_METHOD es obligatorio: es el método del canal RPC del puente de Muse que nombra el runtime; sin él la herramienta no reclama nada",
    });
  }
  // El token de emparejamiento nace con el proceso y muere con él.
  if (!OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) {
    fail(3, {
      error: "owner_single_use_authorization_gate_not_ready",
      detail: "el receptor físico no abre el puente ni dispara mensajes hasta que el gate central de autorización de un solo uso esté implementado y validado",
    });
  }
  const liveCfg = loadConfig();
  if (liveCfg.testMode || !liveCfg.liveEnabled || liveCfg.rpcMode !== "supabase") {
    fail(3, { error: "physical_live_configuration_not_ready", detail: "El receptor exige WATCHER_TEST_MODE=false, WATCHER_LIVE_ENABLED=true y RPC Supabase." });
  }
  const liveRpc = createSupabaseRpcClient(liveCfg);
  const pairingToken = randomUUID();
  const receiver = createBridgeReceiver({
    baseDir: base,
    secret,
    deviceId: process.env.WATCHER_BRIDGE_DEVICE_ID || S26_BRIDGE_DEVICE_ID,
    invocationToken: pairingToken,
    consumeOwnerAuthorization: ({ messageId, recipientPhone, text, executorId }) => liveRpc.consumePhoneAuthorization({
      ownerId: liveCfg.ownerId,
      deviceId: liveCfg.deviceId,
      messageId,
      recipientPhone,
      text,
      executorId,
    }),
    invokeDevice: createPairedBridgeInvoker({
      token: pairingToken,
      invoker: createRuntimeBridgeInvoker({ method: rpcMethod }),
    }),
    log: (m) => console.error(m),
  });
  // El acto integrado, hasta agotar la cola. La salida pública son
  // solo request_id, si disparó y el motivo/estado: NADA ejecutable.
  const summary = { processed: 0, fired: 0, refused: 0, results: [] };
  for (;;) {
    const r = await receiver.processNext();
    if (!r.ok && r.reason === "no_requests") break;
    summary.processed += 1;
    if (r.fired) summary.fired += 1;
    else summary.refused += 1;
    summary.results.push({
      request_id: r.requestId ?? null,
      fired: r.fired === true,
      reason: r.fired ? (r.raw?.status ?? "sent") : (r.reason ?? null),
    });
  }
  fail(0, summary);
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
