// Consumidor real del S26 — LA ÚNICA PIEZA QUE INVOCA message.send.
//
// Corrección de la ronda 4 (re-auditoría de ChatGPT sobre el head
// 1ac23369, PR #105): en la ronda 3 el permiso se consumía en el
// adaptador (lado VM) y DESPUÉS el puente de operador escribía un
// `.instruction.json` con el nonce y esperaba un `.outcome.json` de
// Amani — la autorización se consumía ANTES del disparo físico, y el
// ejecutor físico real no validaba ni consumía nada al enviar. Ese
// traspaso por archivos quedó ELIMINADO: no existe
// createOperatorBridge, ni instrucción «lista para enviar», ni archivo
// de desenlace como mecanismo de autorización.
//
// Este consumidor es el punto físico de disparo. Recibe el trabajo
// SELLADO (sobre: message_id, attempt_id, executor_id, destino, texto
// y el nonce del permiso) y, EN EL MISMO ACTO Y PROCESO que dispara:
//
//   1. Re-verifica el CANDADO en este instante: existe, sigue en
//      estado 'acquired' y su attempt_id / executor_id coinciden
//      EXACTAMENTE con los del sobre. Si el candado se cerró, cambió
//      de dueño o desapareció entre la acuñación y el disparo, NO hay
//      disparo.
//   2. CONSUME el permiso en el almacén firmado
//      (src/dispatch-permit.js): reclamo atómico por rename y
//      validación sobre el registro genuino — firma HMAC, atadura y
//      TTL comprobado AHÍ, en ese momento. Sin permiso, forjado,
//      vencido o ya consumido: NO hay disparo.
//   3. Solo entonces invoca el puente del dispositivo
//      (`invokeDevice`) con la invocación exacta de la superficie
//      real (message.send sobre 655869647b8175b9). El puente es la
//      costura final inyectada; en modo test es el puente bloqueante
//      (valida la invocación y bloquea el disparo sin tocar el
//      teléfono). Ningún otro módulo del repo llama a un puente: la
//      invocación física SOLO ocurre en el paso 3 de este método.
//
// La mano física (Amani) ejecuta la herramienta del consumidor
// (tools/device-consumer.js) o el acto único de tools/phone-sender.js
// — ambas vías pasan por executeSealedSend: no hay forma de llegar a
// message.send que no atraviese los pasos 1 y 2 en el acto.
//
// Desenlaces: el resultado crudo del dispositivo se mapea con la
// semántica real de message.send (mapDeviceResult): `sent` →
// phone_accepted (aceptación de Android; JAMÁS entrega de carrier),
// no confirmado/timeout → phone_unconfirmed, fallo → phone_failed.
// Si el invocador lanza, el disparo es ambiguo → phone_unconfirmed
// (jamás se reintenta). Si el invocador devuelve el bloqueo de modo
// test, el resultado es kind 'blocked': el camino se ejerció hasta el
// punto de invocación y el disparo quedó bloqueado en el último tramo.
import { consumeDispatchPermit } from "./dispatch-permit.js";
import { buildDeviceInvocation, mapDeviceResult, S26_BRIDGE_DEVICE_ID } from "./transports/amani-device.js";

export function createDeviceConsumer({
  baseDir,
  permitSecret,
  dispatchLock,
  invokeDevice,
  deviceId = S26_BRIDGE_DEVICE_ID,
  log = () => {},
} = {}) {
  if (!baseDir) throw new Error("device_consumer_base_required: el consumidor exige la raíz de la cola");
  if (!dispatchLock || typeof dispatchLock.inspect !== "function") {
    throw new Error("device_consumer_lock_required: el consumidor exige el candado de despacho");
  }
  if (typeof invokeDevice !== "function") {
    throw new Error("device_consumer_invoker_required: el consumidor exige el invocador del puente del dispositivo");
  }

  function refuse(reason, detail = "") {
    log(`[device-consumer] DISPARO NEGADO motivo=${reason}${detail ? ` ${detail}` : ""}`);
    return { fired: false, reason };
  }

  // EL ACTO FÍSICO DE ENVÍO. Devuelve { fired:false, reason } si la
  // puerta de este punto rechazó (el puente jamás se invocó), o
  // { fired:true, invocation, result } con el desenlace mapeado.
  async function executeSealedSend(envelope = {}) {
    const messageId = envelope.messageId != null ? String(envelope.messageId) : "";
    const attemptId = envelope.attemptId != null ? String(envelope.attemptId) : "";
    const executorId = envelope.executorId != null ? String(envelope.executorId) : "";
    const permitNonce = envelope.permitNonce != null ? String(envelope.permitNonce) : "";
    if (!messageId || !attemptId || !executorId || !permitNonce || !envelope.to || !envelope.text) {
      return refuse("envelope_incomplete");
    }
    // 1) El candado, re-verificado EN EL INSTANTE DEL DISPARO.
    const lock = await dispatchLock.inspect(messageId);
    if (!lock) return refuse("lock_missing", `msg=${messageId}`);
    if (lock.state !== "acquired") return refuse("lock_not_acquired", `state=${lock.state}`);
    if (String(lock.attempt_id) !== attemptId) return refuse("lock_attempt_mismatch");
    if (String(lock.executor_id) !== executorId) return refuse("lock_executor_mismatch");
    // 2) El permiso, consumido AQUÍ: firma, atadura y TTL se validan
    //    sobre el registro genuino reclamado, en este instante.
    const consumed = await consumeDispatchPermit({
      baseDir,
      secret: permitSecret,
      nonce: permitNonce,
      expected: { messageId, attemptId, executorId },
    });
    if (!consumed.ok) return refuse(consumed.reason, `msg=${messageId}`);
    // 3) EL DISPARO — inmediatamente después del consumo, mismo acto.
    const invocation = buildDeviceInvocation({ deviceId, to: envelope.to, text: envelope.text });
    log(`[device-consumer] disparo msg=${messageId} attempt=${attemptId} executor=${executorId}`);
    let raw;
    try {
      raw = await invokeDevice(invocation, { messageId });
    } catch (err) {
      // El disparo pudo ocurrir: no confirmado, jamás se reintenta.
      return {
        fired: true,
        invocation,
        result: {
          kind: "unconfirmed",
          outcome: "phone_unconfirmed",
          providerMessageId: null,
          error: `device_invoker_threw:${String(err?.message ?? err)}`,
        },
      };
    }
    return { fired: true, invocation, result: mapDeviceResult(raw) };
  }

  return { executeSealedSend };
}
