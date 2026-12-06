// Ejecutor telefónico REAL del S26 — ronda 5 (PR #105).
//
// Dictamen de ChatGPT (ronda 4, sobre el head 1d6d0428): no firmó.
// Cerró todo lo demás; quedó UN punto: la validación y el consumo del
// permiso ocurrían en el consumidor de la VM frente a un puente
// INYECTADO cuya única implementación cableada era la de test, que
// bloquea el disparo — es decir, el ejecutor físico real (la ruta real
// de envío del S26 a través del puente de dispositivos de Muse,
// comando message.send sobre 655869647b8175b9) nunca fue el que
// verificó y consumió en el acto. Término exacto, dicho dos veces:
// nada de otra simulación ni modelo; el consumidor/verificador del
// permiso tiene que ser el ejecutor real del Samsung, verificando EN
// EL ACTO de enviar.
//
// Este módulo ES ese ejecutor. Su acto es uno solo, en un solo proceso
// y una sola función (executeSealedSend):
//
//   1. Re-verifica el CANDADO en el instante del acto: existe, sigue
//      'acquired', attempt_id y executor_id coinciden EXACTAMENTE con
//      el sobre sellado.
//   2. CONSUME el permiso de un solo uso en el almacén firmado
//      (src/dispatch-permit.js): reclamo atómico por rename y
//      validación sobre el registro genuino — firma HMAC, atadura y
//      TTL comprobado AHÍ. Sin permiso, forjado, vencido, de otro
//      intento/ejecutor o ya consumido: NO hay disparo y queda
//      CONSTANCIA escrita del rechazo (executor/rejections/).
//   3. Solo tras el consumo, y sin soltar el acto, ejecuta el disparo
//      a través del puente REAL de dispositivos de Muse (fire): la
//      invocación exacta de la superficie real (message.send sobre
//      655869647b8175b9). Dos actos concurrentes contra el mismo
//      permiso: el rename atómico deja pasar a UNO; el otro muere en
//      el paso 2 y jamás crea una petición de disparo.
//
// El puente real (createBridgeRendezvousFire): el paso de disparo
// escribe la petición de disparo — creada SOLO después del consumo,
// dentro del mismo acto — en executor/requests/ y espera el resultado
// crudo del puente en executor/results/. La petición NO es una
// autorización: es de un solo uso (id aleatorio, el resultado debe
// ecoarlo), nace muerta para cualquier otro acto (el permiso ya está
// consumido cuando ella existe) y ningún actor puede disparar sin
// ella ni reutilizarla: sin un consumo fresco y genuino en el paso 2
// no hay petición, y sin petición no hay disparo. La mano del puente
// no tiene discreción: ejecuta la invocación exacta de la petición y
// devuelve el resultado crudo, que este ejecutor mapea con la
// semántica real de message.send (mapDeviceResult): aceptación de
// Android JAMÁS se presenta como entrega de carrier; lo no confirmado
// queda 'phone_unconfirmed' y jamás se reintenta.
//
// RONDA 6 — el otro extremo también quedó cerrado: el dictamen de la
// ronda 5 aceptó todo lo del emisor pero no firmó, porque el RECEPTOR
// de la petición no estaba demostrado en el repo. Desde esta ronda
// la petición nace FIRMADA (HMAC sobre el canon de
// src/fire-request.js: petición, nonce del permiso YA consumido,
// vínculo, dispositivo, destinatario y SHA-256 del cuerpo, con TTL
// propio firmado) y el receptor es un componente del repo
// (src/bridge-receiver.js): reclama la petición con link(2) atómico
// sin sobrescritura, valida firma/vínculo/vigencia y la AUTORIZACIÓN
// (el permiso nombrado existe consumido, genuino y con el mismo
// vínculo) inmediatamente antes de disparar, registra el disparo de
// un solo uso antes de invocar y escribe el resultado una sola vez.
// Replay, copia o segundo receptor: rechazados EN el receptor, con
// constancia. El detalle vive en ese módulo y en el reporte de la
// ronda 6.
//
// Diferencia con el traspaso de la ronda 3 (eliminado entonces): ahí
// la autorización se consumía en el adaptador ANTES de escribir la
// instrucción y el ejecutor físico no validaba nada al enviar. Aquí el
// orden es el inverso y es el punto del dictamen: validar y consumir
// ocurre DENTRO del acto del ejecutor real, inmediatamente antes del
// disparo, y la petición al puente es un efecto posterior al consumo,
// no un mecanismo de autorización previo.
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { consumeDispatchPermit } from "./dispatch-permit.js";
import {
  FIRE_REQUEST_KIND,
  FIRE_REQUEST_TTL_MS,
  fireRequestBodyHash,
  signFireRequest,
} from "./fire-request.js";
import { buildDeviceInvocation, mapDeviceResult, S26_BRIDGE_DEVICE_ID } from "./transports/amani-device.js";

export const BRIDGE_TIMEOUT_MS = 180_000;

function executorDirs(baseDir) {
  if (!baseDir) throw new Error("live_executor_base_required: el ejecutor real exige la raíz de la cola");
  const root = path.join(baseDir, "executor");
  return {
    root,
    requests: path.join(root, "requests"),
    results: path.join(root, "results"),
    rejections: path.join(root, "rejections"),
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// El paso de disparo contra el puente REAL de dispositivos de Muse.
// Escribe la petición FIRMADA (post-consumo, dentro del acto del
// ejecutor) y espera el resultado crudo del puente. La firma ata la
// petición al permiso YA consumido (su nonce viaja en el ctx que el
// ejecutor pasa tras consumir): sin nonce no se escribe NADA — una
// petición sin firmar no nace. Timeout → el disparo es ambiguo: se
// devuelve {status:'timeout'} y el llamador lo mapea a
// phone_unconfirmed (jamás se reintenta).
export function createBridgeRendezvousFire({
  baseDir,
  secret,
  timeoutMs = BRIDGE_TIMEOUT_MS,
  pollMs = 200,
  log = () => {},
} = {}) {
  const key = typeof secret === "string" ? secret : "";
  if (key.length < 32) {
    throw new Error("rendezvous_secret_required: el encuentro firmado exige el secreto compartido (≥32 caracteres)");
  }
  const dirs = executorDirs(baseDir);
  async function fire(invocation, ctx = {}) {
    const permitNonce = ctx.permitNonce != null ? String(ctx.permitNonce) : "";
    if (!permitNonce || !ctx.messageId || !ctx.attemptId || !ctx.executorId) {
      // Falla cerrado: sin el vínculo completo y el nonce del permiso
      // consumido, la petición NO se escribe.
      return { status: "error", error: "rendezvous_request_unsigned" };
    }
    await fs.mkdir(dirs.requests, { recursive: true });
    await fs.mkdir(dirs.results, { recursive: true });
    const requestId = randomUUID();
    const nowMs = Date.now();
    const request = {
      kind: FIRE_REQUEST_KIND,
      request_id: requestId,
      invocation,
      binding: {
        message_id: String(ctx.messageId),
        attempt_id: String(ctx.attemptId),
        executor_id: String(ctx.executorId),
      },
      permit_nonce: permitNonce,
      body_sha256: fireRequestBodyHash(invocation?.params?.body),
      issued_at: new Date(nowMs).toISOString(),
      issued_at_ms: nowMs,
      expires_at_ms: nowMs + FIRE_REQUEST_TTL_MS,
    };
    request.signature = signFireRequest(request, key);
    // 'wx': la petición nace una sola vez; jamás se sobrescribe.
    await fs.writeFile(path.join(dirs.requests, `${requestId}.json`), JSON.stringify(request, null, 2) + "\n", {
      encoding: "utf8",
      flag: "wx",
    });
    log(`[live-executor] petición de disparo al puente real request=${requestId} msg=${ctx.messageId ?? "?"}`);
    const resultFile = path.join(dirs.results, `${requestId}.json`);
    const deadline = Date.now() + Math.max(1, timeoutMs);
    for (;;) {
      try {
        const parsed = JSON.parse(await fs.readFile(resultFile, "utf8"));
        if (parsed && parsed.request_id === requestId && parsed.raw && typeof parsed.raw === "object") {
          return parsed.raw;
        }
        return { status: "error", error: "bridge_result_invalid" };
      } catch (err) {
        if (err?.code !== "ENOENT") {
          // Resultado presente pero ilegible: no se inventa un desenlace.
          return { status: "error", error: "bridge_result_unreadable" };
        }
      }
      if (Date.now() >= deadline) {
        return { status: "timeout", error: "bridge_result_timeout" };
      }
      await sleep(pollMs);
    }
  }
  return { fire, dirs };
}

// El ejecutor real: la única pieza que, en modo live, llega al puente
// de dispositivos de Muse. Mismo contrato que el consumidor de test
// (executeSealedSend) para que el transporte no distinga la vía.
export function createLivePhoneExecutor({
  baseDir,
  permitSecret,
  dispatchLock,
  fire,
  consumeOwnerAuthorization,
  deviceId = S26_BRIDGE_DEVICE_ID,
  log = () => {},
} = {}) {
  if (!baseDir) throw new Error("live_executor_base_required: el ejecutor real exige la raíz de la cola");
  if (!dispatchLock || typeof dispatchLock.inspect !== "function") {
    throw new Error("live_executor_lock_required: el ejecutor real exige el candado de despacho");
  }
  if (typeof fire !== "function") {
    throw new Error("live_executor_fire_required: el ejecutor real exige el paso de disparo del puente");
  }
  const dirs = executorDirs(baseDir);

  async function writeRejectionConstancia({ messageId, attemptId, executorId, reason }) {
    try {
      await fs.mkdir(dirs.rejections, { recursive: true });
      const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${messageId || "sin-id"}.json`;
      await fs.writeFile(
        path.join(dirs.rejections, name),
        JSON.stringify(
          { kind: "executor_rejection", message_id: messageId, attempt_id: attemptId, executor_id: executorId, reason, at: new Date().toISOString() },
          null,
          2,
        ) + "\n",
        "utf8",
      );
    } catch {
      // La constancia es evidencia, nunca un nuevo modo de fallo del acto.
    }
  }

  async function refuse(reason, ids, detail = "") {
    log(`[live-executor] DISPARO NEGADO motivo=${reason}${detail ? ` ${detail}` : ""}`);
    await writeRejectionConstancia({ ...ids, reason });
    return { fired: false, reason };
  }

  // EL ACTO REAL DE ENVÍO: verificar → consumir → disparar, sin
  // ventana entre el consumo y el disparo.
  async function executeSealedSend(envelope = {}) {
    const messageId = envelope.messageId != null ? String(envelope.messageId) : "";
    const attemptId = envelope.attemptId != null ? String(envelope.attemptId) : "";
    const executorId = envelope.executorId != null ? String(envelope.executorId) : "";
    const permitNonce = envelope.permitNonce != null ? String(envelope.permitNonce) : "";
    const ids = { messageId, attemptId, executorId };
    if (!messageId || !attemptId || !executorId || !permitNonce || !envelope.to || !envelope.text) {
      return refuse("envelope_incomplete", ids);
    }
    // 1) El candado, re-verificado EN EL INSTANTE DEL ACTO.
    const lock = await dispatchLock.inspect(messageId);
    if (!lock) return refuse("lock_missing", ids, `msg=${messageId}`);
    if (lock.state !== "acquired") return refuse("lock_not_acquired", ids, `state=${lock.state}`);
    if (String(lock.attempt_id) !== attemptId) return refuse("lock_attempt_mismatch", ids);
    if (String(lock.executor_id) !== executorId) return refuse("lock_executor_mismatch", ids);
    // 2) El permiso, consumido AQUÍ, en el ejecutor real: reclamo
    //    atómico y validación sobre el registro genuino (firma,
    //    atadura, TTL en este instante). Un segundo acto concurrente
    //    contra el mismo permiso muere en este rename.
    const consumed = await consumeDispatchPermit({
      baseDir,
      secret: permitSecret,
      nonce: permitNonce,
      expected: { messageId, attemptId, executorId },
    });
    if (!consumed.ok) return refuse(consumed.reason, ids, `msg=${messageId}`);
    // 3) Consume la autorización central del dueño justo antes del puente.
    // Sin callback/DB/ledger o con cualquier discrepancia, NO hay message.send.
    if (typeof consumeOwnerAuthorization !== "function") {
      return refuse("owner_single_use_authorization_consumer_missing", ids);
    }
    try {
      await consumeOwnerAuthorization({
        messageId,
        recipientPhone: envelope.to,
        senderPhone: null,
        text: envelope.text,
        executorId,
        attemptId,
      });
    } catch (err) {
      return refuse("owner_single_use_authorization_consume_denied", ids, String(err?.message ?? err));
    }
    // 4) EL DISPARO REAL — inmediatamente después del consumo, mismo
    //    acto, misma función: la petición al puente nace ahora.
    const invocation = buildDeviceInvocation({ deviceId, to: envelope.to, text: envelope.text });
    log(`[live-executor] disparo real msg=${messageId} attempt=${attemptId} executor=${executorId}`);
    let raw;
    try {
      raw = await fire(invocation, { messageId, attemptId, executorId, permitNonce });
    } catch (err) {
      // El disparo pudo ocurrir: no confirmado, jamás se reintenta.
      return {
        fired: true,
        invocation,
        result: {
          kind: "unconfirmed",
          outcome: "phone_unconfirmed",
          providerMessageId: null,
          error: `device_bridge_threw:${String(err?.message ?? err)}`,
        },
      };
    }
    return { fired: true, invocation, result: mapDeviceResult(raw) };
  }

  return { executeSealedSend, dirs };
}
