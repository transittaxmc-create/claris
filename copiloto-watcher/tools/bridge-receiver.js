#!/usr/bin/env node
// Herramienta del RECEPTOR del puente — el último punto físico antes
// de message.send (ronda 6, PR #105).
//
//   node tools/bridge-receiver.js claim   --base <dir>
//   node tools/bridge-receiver.js resolve --base <dir> --request <id> --result <crudo.json>
//
// EL CONTRATO DE LA MANO DEL PUENTE (sin discreción):
//   1. `claim` corre el reclamo atómico y la validación COMPLETA del
//      receptor (src/bridge-receiver.js) sobre la siguiente petición
//      pendiente: reclamo link(2) sin sobrescritura, firma HMAC,
//      vínculo, vigencia y AUTORIZACIÓN (el permiso nombrado existe
//      consumido y genuino en el almacén), y registra el disparo de
//      un solo uso ANTES de emitir nada. Si algo no valida, sale
//      exit 3 con el motivo exacto y NO emite invocación alguna: no
//      hay nada que disparar.
//   2. Solo con exit 0, la mano ejecuta — a través del puente de
//      dispositivos de Muse — EXACTAMENTE la invocación que `claim`
//      imprimió (device_id, message.send, destinatario y cuerpo
//      idénticos). La mano no compone invocaciones: las recibe
//      validadas y selladas por el registro fired/ del receptor.
//   3. `resolve` entrega el resultado crudo del puente (JSON con el
//      objeto crudo tal cual lo devolvió el dispositivo) y el
//      receptor lo escribe UNA sola vez en executor/results/{id}.json
//      ecoando el request_id. Un segundo `resolve` del mismo id sale
//      exit 3 (result_already_written).
//
// Replay, copia de la petición o segundo receptor: el reclamo muere
// en el EEXIST del link o en el registro fired/ — ver el módulo.
// Disparos que esta herramienta autoriza por corrida de `claim`: UNO
// como máximo, y solo si la petición reclamada validó entera.
//
// GUARDAS:
//   - --base es OBLIGATORIO y se RECHAZA la raíz real del vigilante
//     (registros QA …d01/…d02 intactos en todo modo): el receptor
//     opera sobre la cola que se le nombra.
//   - El secreto compartido sale de WATCHER_PERMIT_SECRET (≥32): sin
//     él, o con uno distinto del productor, TODO se rechaza (ni la
//     firma de la petición ni la del permiso consumido verifican).
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createBridgeReceiver } from "../src/bridge-receiver.js";
import { S26_BRIDGE_DEVICE_ID } from "../src/transports/amani-device.js";

const WATCHER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
  if ((command !== "claim" && command !== "resolve") || !args.base) {
    console.error(
      "uso: bridge-receiver.js claim --base <dir> | bridge-receiver.js resolve --base <dir> --request <id> --result <crudo.json>",
    );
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
  const receiver = createBridgeReceiver({
    baseDir: base,
    secret,
    deviceId: process.env.WATCHER_BRIDGE_DEVICE_ID || S26_BRIDGE_DEVICE_ID,
    log: (m) => console.error(m),
  });
  if (command === "claim") {
    const c = await receiver.claimNext();
    if (!c.ok) {
      fail(3, { fireable: false, reason: c.reason, request_id: c.requestId ?? null });
    }
    fail(0, {
      fireable: true,
      request_id: c.requestId,
      invocation: c.invocation,
      detail: "invocación validada y disparo registrado: ejecuta EXACTAMENTE esto por el puente y devuelve el crudo con resolve",
    });
  }
  // resolve
  if (!args.request || !args.result) {
    console.error("uso: bridge-receiver.js resolve --base <dir> --request <id> --result <crudo.json>");
    process.exit(2);
  }
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(path.resolve(args.result), "utf8"));
  } catch {
    fail(2, { error: "result_unreadable", detail: "el resultado crudo no se pudo leer como JSON" });
  }
  const comp = await receiver.complete(String(args.request), raw);
  if (!comp.ok) {
    fail(3, { written: false, reason: comp.reason, request_id: String(args.request) });
  }
  fail(0, { written: true, request_id: String(args.request) });
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
