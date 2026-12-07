#!/usr/bin/env node
// Puerta ÚNICA del paso de envío físico — todo ejecutor (Amani, un worker,
// quien sea) pasa por aquí ANTES de disparar un SMS de un trabajo del CRM:
//
//   node tools/dispatch-gate.js acquire  --authorization <message_id> --executor <id>
//       exit 0 → eres EL dueño: puedes enviar UNA vez; anota el attempt_id.
//       exit 3 → ABSTENCIÓN: otro ejecutor ya reclamó (o ya cerró) esta
//                autorización. NO envíes. La abstención quedó registrada.
//   node tools/dispatch-gate.js complete --authorization <id> --attempt <attempt_id> --outcome <phone_accepted|phone_failed|phone_unconfirmed> [--detail <txt>]
//       exit 0 → candado cerrado con el desenlace.
//       exit 4 → ese intento no es el dueño; exit 5 → no hay candado.
//   node tools/dispatch-gate.js status --authorization <id>
//       exit 0 → candado + historial del ledger de esa autorización.
//
// --base <dir> apunta a la raíz de la cola (donde viven outbox/ y locks/);
// por defecto, la raíz del vigilante. La demostración usa demo-live/.
//
// Regla: sin un acquire con exit 0, NINGÚN ejecutor llama a message.send
// para un trabajo de despacho del CRM. Sin excepciones ni reintentos de
// envío: registrar el resultado sí se puede reintentar; enviar, jamás.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDispatchLock } from "../src/dispatch-lock.js";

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
  const base = args.base ? path.resolve(args.base) : DEFAULT_BASE;
  const authorizationId = args.authorization;
  if (!command || !authorizationId) {
    console.error(
      "uso: dispatch-gate.js <acquire|complete|status> --authorization <message_id> [--base <dir>] [--executor <id>] [--attempt <id>] [--outcome <o>] [--detail <txt>]",
    );
    process.exit(2);
  }
  const lock = createDispatchLock(base);

  if (command === "acquire") {
    if (!args.executor) {
      console.error("acquire exige --executor <id>");
      process.exit(2);
    }
    const r = await lock.acquire({ authorizationId, executorId: args.executor });
    if (r.acquired) {
      console.log(JSON.stringify({ acquired: true, attempt_id: r.attemptId, authorization_id: authorizationId }));
      process.exit(0);
    }
    console.log(
      JSON.stringify({
        acquired: false,
        abstained: true,
        reason: r.reason,
        owner: r.owner,
        authorization_id: authorizationId,
      }),
    );
    process.exit(3);
  }

  if (command === "complete") {
    if (!args.attempt || !args.outcome) {
      console.error("complete exige --attempt <id> y --outcome <o>");
      process.exit(2);
    }
    try {
      const closed = await lock.complete({
        authorizationId,
        attemptId: args.attempt,
        outcome: args.outcome,
        detail: args.detail ?? "",
      });
      console.log(JSON.stringify({ completed: true, authorization_id: authorizationId, state: closed.state }));
      process.exit(0);
    } catch (err) {
      console.error(JSON.stringify({ completed: false, error: err.code ?? String(err?.message ?? err) }));
      process.exit(err.code === "dispatch_lock_not_found" ? 5 : 4);
    }
  }

  if (command === "status") {
    const current = await lock.inspect(authorizationId);
    const entries = await lock.ledger(authorizationId);
    console.log(JSON.stringify({ authorization_id: authorizationId, lock: current, ledger: entries }, null, 2));
    process.exit(0);
  }

  console.error(`comando desconocido: ${command}`);
  process.exit(2);
}

main().catch((err) => {
  console.error(JSON.stringify({ error: String(err?.message ?? err) }));
  process.exit(1);
});
