// Vigilante de despacho SMS del CRM — lazo principal.
//
// Ciclo:
//   1) RESULTADOS: lee inbox/*.result.json (lo que Amani dejó tras enviar
//      desde el S26 Ultra), lo funde en el trabajo y registra el desenlace
//      con crm_record_outbox_dispatch_result, vía el mapeo honesto de
//      src/outcomes.js: phone_accepted CON identificador de proveedor →
//      'sent'; phone_accepted SIN identificador → 'indeterminate' (no se
//      inventa un id); phone_unconfirmed → 'indeterminate';
//      phone_failed → 'failed'. JAMÁS 'delivered': no hay prueba de carrier.
//   2) RECLAMOS: llama crm_claim_outbox_messages con request_id + hash
//      idempotentes. La intención del claim se persiste ANTES de llamar: si
//      el proceso muere entre la respuesta del RPC y la escritura de los
//      trabajos, al reiniciar se repite el MISMO request_id (replay del
//      servidor) y se recuperan exactamente las mismas filas.
//   3) GUARDAS: cada fila reclamada pasa las guardas locales; la que no pasa
//      NO se envía: se registra 'failed' con el motivo y va a review/.
//   4) TRABAJOS: cada fila válida se escribe en outbox/ como send job para
//      que Amani envíe desde el teléfono. Nada se envía desde aquí.
//
// Uso: node src/watcher.js [--once]
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, describeConfig } from "./config.js";
import { createSupabaseRpcClient } from "./supabase-rpc.js";
import { createMockRpc } from "./mock-rpc.js";
import { buildClaimRequestHash } from "./request-hash.js";
import { evaluateClaimedRow } from "./guards.js";
import { mapPhoneResultToDispatch, PHONE_OUTCOMES } from "./outcomes.js";
import { createFileQueue, newJobFromClaim } from "./filequeue.js";
import { createDispatchLock } from "./dispatch-lock.js";

const BASE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATE_FILE = path.join(BASE_DIR, "logs", "watcher-state.json");

function maskPhone(p) {
  const s = String(p ?? "");
  return s.length > 4 ? `***${s.slice(-4)}` : "***";
}

export function createWatcher({ cfg, rpc, queue, log = console.log, stateFile = STATE_FILE, dispatchLock = null }) {
  async function readState() {
    try {
      return JSON.parse(await fs.readFile(stateFile, "utf8"));
    } catch {
      return {};
    }
  }
  async function writeState(state) {
    await fs.mkdir(path.dirname(stateFile), { recursive: true });
    const tmp = `${stateFile}.tmp-${process.pid}`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2) + "\n", "utf8");
    await fs.rename(tmp, stateFile);
  }

  async function recordResultForJob(job) {
    const mapped = mapPhoneResultToDispatch(job.result);
    const response = await rpc.recordDispatchResult({
      ownerId: job.owner_id,
      messageId: job.message_id,
      claimToken: job.claim_token,
      deviceId: job.device_id,
      outcome: mapped.outcome,
      providerMessageId: mapped.providerMessageId,
      error: mapped.error,
    });
    job.state = "result_recorded";
    job.recorded_outcome = mapped.outcome;
    job.recorded_response = response ?? null;
    // Candado de despacho: registrado el desenlace, se cierra el candado de
    // la autorización con ese mismo outcome. Es bookkeeping del gate (el
    // registro en el CRM ya ocurrió); un fallo aquí se anota, no deshace el
    // registro — y el candado sin cerrar sigue bloqueando cualquier envío.
    if (dispatchLock) {
      try {
        const lock = await dispatchLock.inspect(job.message_id);
        if (lock && lock.state !== "completed") {
          await dispatchLock.complete({
            authorizationId: job.message_id,
            attemptId: lock.attempt_id,
            outcome: mapped.outcome,
            detail: "cerrado por el vigilante al registrar el resultado",
          });
        }
      } catch (err) {
        log(`[watcher] candado no cerrado msg=${job.message_id}: ${err?.message ?? err}`);
      }
    }
    await queue.updateJob(
      job,
      "result_recorded",
      `outcome=${mapped.outcome}${response?.alreadyProcessed ? " alreadyProcessed" : ""}`,
    );
    await queue.moveJob(job, "done");
    log(`[watcher] resultado registrado msg=${job.message_id} outcome=${mapped.outcome}`);
    return response;
  }

  async function processResults() {
    let processed = 0;
    for (const file of await queue.listResultFiles()) {
      let result;
      try {
        result = await queue.readResult(file);
      } catch {
        await queue.rejectResult(file);
        log(`[watcher] resultado ilegible rechazado: ${path.basename(file)}`);
        continue;
      }
      const job = await queue.readJob(String(result.message_id ?? ""));
      if (!job) {
        await queue.rejectResult(file);
        log(`[watcher] resultado sin trabajo activo rechazado msg=${result.message_id ?? "?"}`);
        continue;
      }
      if (String(result.claim_token ?? "") !== String(job.claim_token)) {
        await queue.rejectResult(file);
        log(`[watcher] resultado con token distinto rechazado msg=${job.message_id}`);
        continue;
      }
      if (!PHONE_OUTCOMES.includes(String(result.outcome ?? ""))) {
        await queue.rejectResult(file);
        log(`[watcher] resultado con outcome inválido rechazado msg=${job.message_id}`);
        continue;
      }
      // Candado de despacho: si el resultado declara un attempt_id, debe ser
      // EL intento dueño del candado de esta autorización. Un resultado de
      // un intento ajeno (o sin candado: el gate fue saltado) NO se registra.
      if (dispatchLock && result.attempt_id) {
        const lock = await dispatchLock.inspect(job.message_id);
        if (!lock || lock.attempt_id !== String(result.attempt_id)) {
          await queue.rejectResult(file);
          log(
            `[watcher] resultado de intento no dueño rechazado msg=${job.message_id} attempt=${result.attempt_id}`,
          );
          continue;
        }
        job.dispatch_attempt_id = String(result.attempt_id);
      }
      job.result = {
        outcome: result.outcome,
        error: result.error ?? "",
        provider_message_id: result.provider_message_id ?? null,
        reported_at: result.reported_at ?? new Date().toISOString(),
      };
      job.state = "send_reported";
      await queue.updateJob(job, "send_reported", `outcome=${result.outcome}`);
      await queue.archiveResult(file);
      processed++;
    }
    // Registrar en el CRM todo trabajo con desenlace pendiente de registro
    // (incluye reintentos de ciclos anteriores: NO se reenvía, solo se registra).
    for (const job of await queue.listJobs()) {
      if (job.state === "send_reported" || (job.state === "record_failed" && job.result)) {
        try {
          await recordResultForJob(job);
          processed++;
        } catch (err) {
          job.state = "record_failed";
          await queue.updateJob(job, "record_failed", String(err?.message ?? err));
          log(`[watcher] registro de resultado falló msg=${job.message_id}: ${err?.message ?? err}`);
        }
      }
    }
    return processed;
  }

  async function processClaims() {
    const state = await readState();
    let requestId = state.pending_claim?.request_id;
    let requestHash = state.pending_claim?.request_hash;
    if (!requestId || !requestHash) {
      requestId = randomUUID();
      requestHash = buildClaimRequestHash({
        ownerId: cfg.ownerId,
        deviceId: cfg.deviceId,
        testMode: cfg.testMode,
        allowlistNormalized: cfg.allowlistNormalized,
        limit: cfg.claimLimit,
      });
      await writeState({ ...state, pending_claim: { request_id: requestId, request_hash: requestHash } });
    }

    const rows = await rpc.claimOutbox({
      ownerId: cfg.ownerId,
      deviceId: cfg.deviceId,
      limit: cfg.claimLimit,
      requestId,
      requestHash,
      testMode: cfg.testMode,
      allowedPhones: cfg.allowlistEntries,
    });

    let created = 0;
    for (const row of rows) {
      if (await queue.jobExists(row.id)) continue; // replay: el trabajo ya existe
      // Verificación posterior al claim: la respuesta del RPC no trae
      // direction/status/lane/is_test, y un servidor viejo podría devolver
      // hasta una fila inbound (defecto del head ccbb36a3). Antes de crear
      // el send job se lee la fila y se funden esos campos en la evaluación
      // de guardas. Si la verificación no es posible, NO se despacha.
      let effectiveRow = row;
      let verdict;
      if (typeof rpc.verifyClaimedRow === "function") {
        const verified = await rpc
          .verifyClaimedRow({ ownerId: cfg.ownerId, messageId: row.id })
          .catch(() => null);
        if (!verified) {
          verdict = { ok: false, reasons: ["claim_verification_failed"] };
        } else {
          effectiveRow = {
            ...row,
            direction: verified.direction,
            status: verified.status,
            lane: verified.lane,
            is_test: verified.is_test,
          };
          verdict = evaluateClaimedRow(effectiveRow, cfg);
        }
      } else {
        verdict = evaluateClaimedRow(effectiveRow, cfg);
      }
      const job = newJobFromClaim(row, cfg, requestId);
      if (!verdict.ok) {
        job.state = "blocked_by_guard";
        job.result = {
          outcome: "phone_failed",
          error: `watcher_guard:${verdict.reasons.join(",")}`.slice(0, 500),
          provider_message_id: null,
          reported_at: new Date().toISOString(),
        };
        await queue.writeJob(job);
        log(
          `[watcher] GUARDA bloqueó msg=${row.id} tel=${maskPhone(row.to_phone)} motivos=${verdict.reasons.join(",")}`,
        );
        try {
          await recordResultForJob(job);
          // recordResultForJob lo movió a done/; se deja constancia en review/
          // para que Amani vea el bloqueo sin buscar en el archivo de done.
          const doneFile = path.join(queue.dirs.done, `${job.message_id}.json`);
          try {
            const recorded = JSON.parse(await fs.readFile(doneFile, "utf8"));
            recorded.state = "blocked_by_guard";
            const tmp = `${doneFile}.review-${process.pid}`;
            await fs.writeFile(tmp, JSON.stringify(recorded, null, 2) + "\n", "utf8");
            await fs.rename(tmp, path.join(queue.dirs.review, `${job.message_id}.json`));
          } catch {
            // si la constancia falla, el trabajo sigue registrado en done/
          }
        } catch (err) {
          job.state = "record_failed";
          await queue.updateJob(job, "record_failed", String(err?.message ?? err));
        }
        continue;
      }
      await queue.writeJob(job);
      created++;
      log(`[watcher] send job creado msg=${row.id} tel=${maskPhone(row.to_phone)} intentos=${row.dispatch_attempts}`);
    }

    const after = await readState();
    delete after.pending_claim;
    await writeState(after);
    return { claimed: rows.length, created };
  }

  async function cycle() {
    const results = await processResults();
    const claims = await processClaims();
    return { results, ...claims };
  }

  return { cycle, processResults, processClaims };
}

async function main() {
  const cfg = loadConfig();
  const queue = createFileQueue(BASE_DIR);
  await queue.ensureDirs();
  const rpc = cfg.rpcMode === "mock" ? createMockRpc() : createSupabaseRpcClient(cfg);
  const watcher = createWatcher({ cfg, rpc, queue, dispatchLock: createDispatchLock(BASE_DIR) });
  console.log("[watcher] configuración:", JSON.stringify(describeConfig(cfg)));
  if (process.argv.includes("--once")) {
    const r = await watcher.cycle();
    console.log("[watcher] ciclo único:", JSON.stringify(r));
    return;
  }
  console.log(`[watcher] lazo activo, poll=${cfg.pollMs}ms, modo=${cfg.testMode ? "TEST" : "LIVE"}`);
  for (;;) {
    try {
      await watcher.cycle();
    } catch (err) {
      console.error("[watcher] error de ciclo (se reintenta):", err?.message ?? err);
    }
    await new Promise((res) => setTimeout(res, cfg.pollMs));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error("[watcher] arranque fallido:", err?.message ?? err);
    process.exit(1);
  });
}
