#!/usr/bin/env node
// Camino REAL del envío desde el teléfono (Amani, S26 Ultra), en dos
// fases con la puerta del sender (src/sender.js) entre el trabajo y el
// disparo:
//
//   node tools/phone-sender.js authorize --job <message_id> --executor <id> [--base <dir>]
//       exit 0 → la autorización es tuya y el candado está verificado:
//                imprime destino y texto; AHORA se envía desde el
//                teléfono, una sola vez.
//       exit 3 → NEGADO (motivo en el JSON): NO envíes. Otro ejecutor ya
//                reclamó el disparo o el candado no valida.
//   node tools/phone-sender.js report --job <message_id> --executor <id>
//          --outcome <phone_accepted|phone_failed|phone_unconfirmed>
//          [--provider <provider_message_id>] [--error <txt>] [--base <dir>]
//       exit 0 → resultado escrito en inbox/ con attempt_id + executor_id
//                (ambos obligatorios: el vigilante rechaza el resultado
//                que no los declare).
//
// --base apunta a la raíz de la cola (donde viven outbox/, inbox/ y
// locks/); por defecto, la raíz del vigilante. El --executor del sender
// debe ser el ejecutor designado del trabajo (el que la puerta escribió
// al crearlo: watcher:<deviceId>).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createFileQueue } from "../src/filequeue.js";
import { createDispatchLock } from "../src/dispatch-lock.js";
import { createSender } from "../src/sender.js";

const DEFAULT_BASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) out[a.slice(2)] = argv[++i];
    else out._.push(a);
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];
  if (!command || !args.job || !args.executor) {
    console.error(
      "uso: phone-sender.js <authorize|report> --job <message_id> --executor <id> [--base <dir>] [--outcome <o>] [--provider <id>] [--error <txt>]",
    );
    process.exit(2);
  }
  const base = args.base ? path.resolve(args.base) : DEFAULT_BASE;
  const queue = createFileQueue(base);
  await queue.ensureDirs();
  const sender = createSender({
    queue,
    dispatchLock: createDispatchLock(base),
    executorId: args.executor,
    log: (m) => console.error(m),
  });

  if (command === "authorize") {
    const r = await sender.authorize(args.job);
    if (!r.authorized) {
      console.log(JSON.stringify({ authorized: false, reason: r.reason, message_id: args.job }));
      process.exit(3);
    }
    console.log(
      JSON.stringify({
        authorized: true,
        message_id: r.job.message_id,
        attempt_id: r.attemptId,
        to: r.job.to_phone,
        text: r.job.text,
        instruction: "envía este SMS UNA vez desde el teléfono y luego reporta el desenlace",
      }),
    );
    process.exit(0);
  }

  if (command === "report") {
    if (!args.outcome) {
      console.error("report exige --outcome <phone_accepted|phone_failed|phone_unconfirmed>");
      process.exit(2);
    }
    const r = await sender.report(args.job, {
      outcome: args.outcome,
      providerMessageId: args.provider ?? null,
      error: args.error ?? "",
    });
    console.log(JSON.stringify({ message_id: args.job, ...r, result: undefined }));
    process.exit(r.reported ? 0 : 3);
  }

  console.error(`comando desconocido: ${command}`);
  process.exit(2);
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
