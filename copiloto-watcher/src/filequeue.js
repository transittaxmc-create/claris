// Intercambio de archivos entre el vigilante y Amani (el lazo humano/teléfono).
//
//   outbox/<message_id>.json          trabajo activo (ver estados abajo)
//   outbox/done/<message_id>.json     trabajo cerrado (resultado registrado)
//   outbox/review/<message_id>.json   trabajo detenido para revisión de Amani
//   inbox/<message_id>.result.json    resultado que Amani deja tras enviar
//   inbox/processed/                  resultados ya registrados en el CRM
//   inbox/rejected/                   resultados sin trabajo válido
//
// Estados de un trabajo:
//   awaiting_phone_send  reclamado; esperando que Amani envíe desde el S26
//   send_reported        Amani reportó el desenlace; falta registrar el RPC
//   record_failed        el RPC de result falló; se reintenta (sin reenviar)
//   result_recorded      RPC registrado; el trabajo pasa a done/
//   blocked_by_guard     una guarda local lo detuvo; se registra 'failed'
//   needs_review         estado ambiguo tras una caída; NUNCA se reenvía solo
//
// Toda escritura es atómica (tmp + rename): si el proceso muere a mitad, el
// archivo visible es siempre el último estado completo.
import { promises as fs } from "node:fs";
import path from "node:path";

export const JOB_STATES = [
  "awaiting_phone_send",
  "send_reported",
  "record_failed",
  "blocked_by_guard",
  "result_recorded",
  "needs_review",
];

async function writeAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
}

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, "utf8"));
}

export function createFileQueue(baseDir) {
  const dirs = {
    outbox: path.join(baseDir, "outbox"),
    done: path.join(baseDir, "outbox", "done"),
    review: path.join(baseDir, "outbox", "review"),
    inbox: path.join(baseDir, "inbox"),
    processed: path.join(baseDir, "inbox", "processed"),
    rejected: path.join(baseDir, "inbox", "rejected"),
  };

  async function ensureDirs() {
    for (const d of Object.values(dirs)) await fs.mkdir(d, { recursive: true });
  }

  const jobFile = (messageId) => path.join(dirs.outbox, `${messageId}.json`);

  function stamp(job, event, detail = "") {
    job.history = Array.isArray(job.history) ? job.history : [];
    job.history.push({ at: new Date().toISOString(), event, detail: String(detail ?? "") });
    job.updated_at = new Date().toISOString();
    return job;
  }

  return {
    dirs,
    ensureDirs,

    async jobExists(messageId) {
      try {
        await fs.access(jobFile(messageId));
        return true;
      } catch {
        return false;
      }
    },

    async writeJob(job) {
      await ensureDirs();
      stamp(job, "job_created", `state=${job.state}`);
      await writeAtomic(jobFile(job.message_id), job);
      return job;
    },

    async updateJob(job, event, detail) {
      stamp(job, event, detail);
      await writeAtomic(jobFile(job.message_id), job);
      return job;
    },

    async readJob(messageId) {
      try {
        return await readJson(jobFile(messageId));
      } catch {
        return null;
      }
    },

    async listJobs() {
      await ensureDirs();
      const names = (await fs.readdir(dirs.outbox)).filter((n) => n.endsWith(".json"));
      const jobs = [];
      for (const n of names) {
        try {
          jobs.push(await readJson(path.join(dirs.outbox, n)));
        } catch {
          // archivo corrupto o a mitad de escritura atómica: se ignora este ciclo
        }
      }
      return jobs;
    },

    async moveJob(job, where) {
      const destDir = where === "done" ? dirs.done : dirs.review;
      await fs.mkdir(destDir, { recursive: true });
      const dest = path.join(destDir, `${job.message_id}.json`);
      await writeAtomic(dest, job);
      await fs.rm(jobFile(job.message_id), { force: true });
      return dest;
    },

    async listResultFiles() {
      await ensureDirs();
      return (await fs.readdir(dirs.inbox))
        .filter((n) => n.endsWith(".result.json"))
        .map((n) => path.join(dirs.inbox, n));
    },

    async readResult(file) {
      return readJson(file);
    },

    async archiveResult(file) {
      await fs.mkdir(dirs.processed, { recursive: true });
      await fs.rename(file, path.join(dirs.processed, path.basename(file)));
    },

    async rejectResult(file) {
      await fs.mkdir(dirs.rejected, { recursive: true });
      await fs.rename(file, path.join(dirs.rejected, path.basename(file)));
    },
  };
}

// Forma canónica de un trabajo recién reclamado.
export function newJobFromClaim(row, cfg, requestId) {
  const now = new Date().toISOString();
  return {
    job_version: 1,
    state: "awaiting_phone_send",
    message_id: row.id,
    claim_token: row.dispatch_claim_token,
    dispatch_attempt_id: null,
    dispatch_executor_id: null,
    to_phone: row.to_phone,
    text: row.approved_reply,
    owner_id: cfg.ownerId,
    device_id: cfg.deviceId,
    test_mode: cfg.testMode,
    request_id: requestId,
    dispatch_attempts: row.dispatch_attempts ?? null,
    claimed_at: row.dispatch_claimed_at ?? now,
    created_at: now,
    updated_at: now,
    result: null,
    history: [],
  };
}
