// Adaptador RPC por SQL directo — SOLO para la demostración aislada en el
// entorno desechable de Vera (PostgreSQL local 127.0.0.1:54329,
// crm_restore_test). Implementa la MISMA interfaz que el cliente REST
// (claimOutbox / recordDispatchResult) llamando las funciones canónicas
// directamente por SQL vía tools/pg_rpc.py: ese es el nivel RPC; el
// transporte REST (PostgREST) ya está probado con mocks y con el cliente
// real contra stub de red. La lógica del vigilante (guardas, cola de
// archivos, mapeo de outcomes) corre idéntica sobre este adaptador.
//
// Los errores de PostgreSQL se propagan con su mensaje y su sqlstate,
// igual que en el cliente REST (RpcError con pgCode).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RpcError } from "./supabase-rpc.js";

const execFileP = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
let callCounter = 0;

export function createSqlRpcClient({ pythonPath, helperPath } = {}) {
  const python =
    pythonPath || process.env.WATCHER_PG_PYTHON || "/home/hatch/workspace/tools/venv/bin/python";
  const helper = helperPath || process.env.WATCHER_PG_HELPER || path.join(HERE, "..", "tools", "pg_rpc.py");

  async function call(op, payload) {
    let stdout;
    // La petición viaja en un archivo temporal (argv), no por stdin: con
    // los stdio por socket de este entorno, el hijo se quedaba esperando
    // el EOF de stdin que nunca llegaba (verificado 2026-12-02).
    const reqFile = path.join(os.tmpdir(), `copiloto-rpc-${process.pid}-${++callCounter}.json`);
    await fs.writeFile(reqFile, JSON.stringify({ op, ...payload }), "utf8");
    try {
      ({ stdout } = await execFileP(python, [helper, reqFile], {
        maxBuffer: 4 * 1024 * 1024,
        timeout: 30000,
      }));
    } catch (err) {
      throw new RpcError(`sql_rpc_transport_error:${op}:${err?.message ?? err}`, {});
    } finally {
      await fs.rm(reqFile, { force: true }).catch(() => {});
    }
    let parsed;
    try {
      parsed = JSON.parse(stdout);
    } catch {
      throw new RpcError(`sql_rpc_bad_response:${op}`, {});
    }
    if (!parsed.ok) {
      throw new RpcError(String(parsed.error ?? `sql_rpc_error:${op}`), {
        pgCode: String(parsed.pgCode ?? ""),
      });
    }
    return parsed;
  }

  return {
    async claimOutbox({ ownerId, deviceId, limit, requestId, requestHash, testMode, allowedPhones }) {
      const r = await call("claim", {
        ownerId,
        deviceId,
        limit,
        requestId,
        requestHash,
        testMode,
        allowedPhones,
      });
      return Array.isArray(r.rows) ? r.rows : [];
    },

    async verifyClaimedRow({ ownerId, messageId }) {
      const r = await call("verify", { ownerId, messageId });
      return r.row ?? null;
    },

    async recordDispatchResult({ ownerId, messageId, claimToken, deviceId, outcome, providerMessageId, error }) {
      const r = await call("result", {
        ownerId,
        messageId,
        claimToken,
        deviceId,
        outcome,
        providerMessageId: providerMessageId ?? null,
        error: error ?? null,
      });
      return r.result ?? null;
    },

    // Operaciones exclusivas de la demostración (siembra y lectura de estado).
    async seedDemo(payload) {
      return call("seed", payload);
    },
    async qaState(phone) {
      const r = await call("state", { phone });
      return Array.isArray(r.rows) ? r.rows : [];
    },
    async restoreInbound(messageId) {
      return call("restore_inbound", { messageId });
    },
  };
}
