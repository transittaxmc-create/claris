// Invocador REAL del puente de dispositivos de Muse — ronda 7
// (PR #105). Es la pieza que, dentro del proceso integrado del
// receptor (tools/bridge-receiver.js, comando `run`), ejecuta
// físicamente la invocación validada contra el puente de Muse
// hacia el S26 Ultra.
//
// POR QUÉ ESTE CANAL: el puente de dispositivos de Muse NO es una
// librería ni un puerto abierto: se invoca a través del daemon de
// Muse por su canal RPC autenticado (cliente `hatch-ws-client ws
// rpc`, verificado en esta máquina el 2026-12-02: el cliente exige
// la credencial del runtime — JARVIS_JWT_TOKEN — y sin ella se
// niega a conectar). Esa credencial la posee SOLO el runtime del
// agente que opera el puente; un proceso suelto sin ella no puede
// invocar nada. El contrato de integración es, por tanto:
//
//   - Este invocador recibe la invocación EXACTA ya validada por el
//     receptor (dispositivo, comando message.send, un destinatario,
//     cuerpo) y la entrega al canal RPC del daemon con el método
//     que el runtime nombra en WATCHER_BRIDGE_RPC_METHOD.
//   - Sin método configurado, FALLA CERRADO antes de tocar nada
//     (bridge_rpc_not_configured): jamás improvisa un canal.
//   - La respuesta cruda del canal se devuelve tal cual; si el
//     canal lanza o no responde, la excepción sube y el receptor la
//     trata como disparo ambiguo (timeout): jamás se reintenta.
//
// EMPAREJAMIENTO EN PROCESO (createPairedBridgeInvoker): el
// receptor crea por proceso un token aleatorio que NUNCA se
// imprime, NUNCA se escribe a disco y vive solo en su memoria; el
// invocador emparejado solo ejecuta si el ctx de la llamada trae
// ese token exacto. Una orden impresa (el vector de la ronda 6: el
// JSON que `claim` emitía) NO trae token ni instancia emparejada:
// quien la tome fuera del proceso integrado no puede disparar con
// ella — este invocador se niega (bridge_invoker_unpaired) y el
// canal jamás se abre. La única ruta viva a este invocador es el
// processNext() del receptor que lo creó, tras reclamo atómico,
// validación completa y marca fired/ — en el mismo proceso y el
// mismo acto.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DEVICE_SURFACE, S26_BRIDGE_DEVICE_ID } from "./amani-device.js";

const execFileP = promisify(execFile);

export const BRIDGE_RPC_CLIENT = "/opt/hatch/bin/hatch-ws-client";
export const BRIDGE_RPC_TIMEOUT_MS = 120_000;

// Ejecutor por defecto del canal RPC: lanza el cliente del daemon
// con el método y los parámetros (la invocación validada, exacta) y
// devuelve el objeto crudo parseado de su salida. Cualquier fallo
// del cliente (sin credencial, sin conexión, salida ilegible) es
// una excepción: el disparo queda ambiguo aguas arriba.
export async function defaultBridgeRpc({ method, params, timeoutMs = BRIDGE_RPC_TIMEOUT_MS }) {
  const { stdout } = await execFileP(
    BRIDGE_RPC_CLIENT,
    ["ws", "rpc", "--method", String(method), "--params-json", JSON.stringify(params)],
    { timeout: Math.max(1, timeoutMs), maxBuffer: 1024 * 1024 },
  );
  const text = String(stdout ?? "").trim();
  if (!text) throw new Error("bridge_rpc_empty_response");
  try {
    const parsed = JSON.parse(text);
    // El cliente puede envolver el resultado; si trae un objeto
    // `result`, ese es el crudo del dispositivo.
    if (parsed && typeof parsed === "object" && parsed.result && typeof parsed.result === "object") {
      return parsed.result;
    }
    return parsed;
  } catch {
    throw new Error("bridge_rpc_unreadable_response");
  }
}

// El invocador real: valida la forma de la invocación una vez más
// (defensa en profundidad — el receptor ya la validó sobre el
// registro genuino) y la entrega al canal del puente.
export function createRuntimeBridgeInvoker({
  method = process.env.WATCHER_BRIDGE_RPC_METHOD ?? "",
  runRpc = defaultBridgeRpc,
  deviceId = S26_BRIDGE_DEVICE_ID,
  timeoutMs = BRIDGE_RPC_TIMEOUT_MS,
} = {}) {
  const rpcMethod = String(method ?? "").trim();
  async function invokeDevice(invocation) {
    const inv = invocation ?? {};
    const recips = Array.isArray(inv.params?.recipients) ? inv.params.recipients : [];
    if (
      String(inv.device_id ?? "") !== String(deviceId) ||
      inv.command !== DEVICE_SURFACE.command ||
      recips.length !== 1 ||
      !recips[0]?.address ||
      !inv.params?.body
    ) {
      throw new Error("bridge_invocation_invalid");
    }
    if (!rpcMethod) {
      // Falla cerrado: sin el método del runtime no hay canal y no
      // se abre ninguno alternativo.
      throw new Error("bridge_rpc_not_configured");
    }
    if (typeof runRpc !== "function") throw new Error("bridge_rpc_runner_missing");
    return runRpc({
      method: rpcMethod,
      params: { device_id: inv.device_id, command: inv.command, params: inv.params },
      timeoutMs,
    });
  }
  return invokeDevice;
}

// Envuelve un invocador con el token de emparejamiento del proceso
// del receptor: solo la llamada que trae el token exacto en su ctx
// (la que hace processNext del receptor dueño del token) llega al
// invocador envuelto. Todo lo demás muere aquí, sin abrir el canal.
export function createPairedBridgeInvoker({ token, invoker } = {}) {
  const expected = String(token ?? "");
  if (!expected) throw new Error("bridge_pairing_token_required");
  if (typeof invoker !== "function") throw new Error("bridge_invoker_required");
  async function pairedInvokeDevice(invocation, ctx = {}) {
    if (String(ctx?.receiverToken ?? "") !== expected) {
      throw new Error("bridge_invoker_unpaired");
    }
    return invoker(invocation, ctx);
  }
  return pairedInvokeDevice;
}
