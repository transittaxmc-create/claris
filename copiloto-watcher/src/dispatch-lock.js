// Candado de despacho — exclusión mutua e idempotencia ENTRE EJECUTORES
// para el paso de envío físico (el SMS que sale del teléfono).
//
// El defecto que cierra (incidente 2026-12-02): el registro QA …d01 ya
// estaba reclamado UNA vez (READY-FOR-SEND), pero el paso «enviar desde el
// teléfono» no tenía dueño único: el worker del hook gateway-inbox-watch
// disparó a las 16:37:39 EST y Bruno a las 16:38:02 EST — el mismo texto,
// el mismo destino, DOS SMS. El claim del servidor protege la fila; nadie
// protegía el disparo.
//
// Regla estructural que impone este módulo:
//   UNA autorización = UN ejecutor propietario = UN único intento de envío.
//   - Antes de enviar, el ejecutor debe ADQUIRIR el candado de la
//     autorización (creación atómica O_EXCL: si el archivo existe, no hay
//     segundo dueño — jamás).
//   - Quien no adquiere, SE ABSTIENE de enviar y deja constancia escrita
//     (archivo en locks/abstentions/ + línea en el ledger).
//   - El dueño CIERRA el candado con el desenlace. Un candado cerrado es
//     permanente: ningún reintento ni otro ejecutor vuelve a enviar esa
//     autorización.
//   - Un candado abierto sin cerrar (el dueño murió a mitad del envío) es
//     AMBIGUO: el envío pudo o no ocurrir. Nadie lo toma por asalto —
//     todo acquire posterior se abstiene y la autorización queda para
//     revisión humana (misma filosofía que el estado needs_review).
//
// Registro por autorización (ledger append-only, locks/ledger.jsonl):
// cada evento lleva authorization_id, executor_id, attempt_id y, al
// cerrar, el resultado. Los archivos de candado y de abstención son la
// constancia durable; el ledger es el índice cronológico.
//
// Este candado vive del lado del vigilante (la cola compartida outbox/ es
// el punto de paso de todo ejecutor en esta arquitectura). NO cambia el
// contrato RPC del CRM: el claim del servidor sigue siendo el de siempre.
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export const LOCK_STATES = ["acquired", "completed"];
export const ABSTAIN_REASONS = [
  "lock_held_by_other",
  "already_acquired_same_executor",
  "already_completed",
];

function safeName(s) {
  return String(s ?? "").replace(/[^a-zA-Z0-9._-]+/g, "_");
}

async function writeAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}-${randomUUID().slice(0, 8)}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
}

export function createDispatchLock(baseDir) {
  const dirs = {
    locks: path.join(baseDir, "locks"),
    abstentions: path.join(baseDir, "locks", "abstentions"),
  };
  const ledgerFile = path.join(dirs.locks, "ledger.jsonl");
  const lockFile = (authorizationId) => path.join(dirs.locks, `${safeName(authorizationId)}.json`);

  async function ensureDirs() {
    await fs.mkdir(dirs.abstentions, { recursive: true });
  }

  async function appendLedger(entry) {
    await ensureDirs();
    const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n";
    await fs.appendFile(ledgerFile, line, "utf8");
  }

  async function readLock(authorizationId) {
    try {
      return JSON.parse(await fs.readFile(lockFile(authorizationId), "utf8"));
    } catch {
      return null;
    }
  }

  // Intenta ser EL ejecutor de esta autorización. Solo uno lo logra, una
  // sola vez, aunque haya carreras simultáneas: la creación O_EXCL es la
  // operación atómica de test-and-set.
  async function acquire({ authorizationId, executorId }) {
    if (!authorizationId || !executorId) {
      throw new Error("dispatch_lock_fields_missing: authorizationId y executorId son obligatorios");
    }
    await ensureDirs();
    const attemptId = randomUUID();
    const now = new Date().toISOString();
    const lock = {
      lock_version: 1,
      authorization_id: String(authorizationId),
      executor_id: String(executorId),
      attempt_id: attemptId,
      state: "acquired",
      acquired_at: now,
      completed_at: null,
      result: null,
    };
    try {
      // 'wx': crea SOLO si no existe. Si existe, EEXIST — sin excepciones.
      await fs.writeFile(lockFile(authorizationId), JSON.stringify(lock, null, 2) + "\n", {
        encoding: "utf8",
        flag: "wx",
      });
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
      const owner = await readLock(authorizationId);
      const reason =
        owner?.state === "completed"
          ? "already_completed"
          : owner?.executor_id === String(executorId)
            ? "already_acquired_same_executor"
            : "lock_held_by_other";
      // Constancia de la abstención: archivo propio + línea en el ledger.
      const abstention = {
        authorization_id: String(authorizationId),
        executor_id: String(executorId),
        attempt_id: attemptId,
        event: "abstained",
        reason,
        owner: owner
          ? {
              executor_id: owner.executor_id,
              attempt_id: owner.attempt_id,
              state: owner.state,
              acquired_at: owner.acquired_at,
            }
          : null,
        at: now,
      };
      const file = path.join(
        dirs.abstentions,
        `${safeName(authorizationId)}.${safeName(executorId)}.${attemptId}.json`,
      );
      await writeAtomic(file, abstention);
      await appendLedger({ ...abstention });
      return { acquired: false, reason, owner: abstention.owner, abstentionFile: file };
    }
    await appendLedger({
      authorization_id: lock.authorization_id,
      executor_id: lock.executor_id,
      attempt_id: attemptId,
      event: "acquired",
    });
    return { acquired: true, attemptId, lock };
  }

  // Cierra el candado con el desenlace del envío. Solo el intento dueño.
  // Idempotente para el mismo intento + mismo desenlace (registrar el
  // resultado puede reintentarse; ENVIAR, nunca).
  async function complete({ authorizationId, attemptId, outcome, detail = "" }) {
    const lock = await readLock(authorizationId);
    if (!lock) {
      const e = new Error(`dispatch_lock_not_found: no hay candado para ${authorizationId}`);
      e.code = "dispatch_lock_not_found";
      throw e;
    }
    if (lock.attempt_id !== attemptId) {
      const e = new Error(
        `dispatch_lock_attempt_mismatch: el intento ${attemptId} no es el dueño de ${authorizationId}`,
      );
      e.code = "dispatch_lock_attempt_mismatch";
      throw e;
    }
    if (lock.state === "completed") {
      if (lock.result?.outcome === String(outcome)) return lock; // replay idéntico
      const e = new Error(
        `dispatch_lock_already_completed_conflict: ${authorizationId} ya cerró con '${lock.result?.outcome}'`,
      );
      e.code = "dispatch_lock_already_completed_conflict";
      throw e;
    }
    lock.state = "completed";
    lock.completed_at = new Date().toISOString();
    lock.result = { outcome: String(outcome), detail: String(detail ?? "").slice(0, 500) };
    await writeAtomic(lockFile(authorizationId), lock);
    await appendLedger({
      authorization_id: lock.authorization_id,
      executor_id: lock.executor_id,
      attempt_id: lock.attempt_id,
      event: "completed",
      outcome: lock.result.outcome,
    });
    return lock;
  }

  async function inspect(authorizationId) {
    return readLock(authorizationId);
  }

  async function ledger(authorizationId = null) {
    let raw;
    try {
      raw = await fs.readFile(ledgerFile, "utf8");
    } catch {
      return [];
    }
    const entries = raw
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    return authorizationId
      ? entries.filter((e) => e.authorization_id === String(authorizationId))
      : entries;
  }

  return { dirs, ledgerFile, ensureDirs, acquire, complete, inspect, ledger };
}
