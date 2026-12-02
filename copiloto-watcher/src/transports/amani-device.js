// Adaptador REAL del teléfono — el transporte físico del sender.
//
// Modela el camino real tal cual es (evidencia leída de la superficie
// real del dispositivo emparejado, 2026-12-02, vía device.describe del
// puente de Muse — lectura de metadatos, SIN invocar ningún comando):
//
//   Dispositivo: "Miguel's S26 Ultra" (Android, SM-S948U), id del
//     puente Muse: 655869647b8175b9, app Muse 18.0.0.14.161, en
//     línea, permisos sms y sms_send CONCEDIDOS.
//   Comando de envío: `message.send` — envía un SMS directo a un
//     número. Parámetros: `body` (obligatorio), `recipients`
//     (objetos {address, name?}) o `contact_ids`.
//   Semántica del resultado del propio comando (texto de su
//     descripción oficial en el dispositivo):
//     - resultado `sent`: Android confirmó el envío de TODAS las
//       partes del SMS. NO confirma entrega al destinatario (carrier).
//     - resultado `sms_send_unconfirmed` o timeout: el SMS PUDO
//       haberse enviado — jamás reenviar automáticamente.
//     - el envío directo por defecto pide aprobación en el dispositivo
//       (el usuario puede fijarlo en siempre-permitir); un rechazo del
//       usuario NO envía nada.
//
// El ejecutor físico es Amani: el puente de dispositivos de Muse lo
// invoca él (no existe CLI de envío en esta máquina: native-comms-cli
// es solo lectura de mensajes/contactos). Por eso el transporte se
// construye con un `bridge` inyectado — la costura exacta donde entra
// la invocación real — y el adaptador es quien la gobierna:
//
//   dispatch(permit, payload):
//     1. CONSUME el permiso de un solo uso (src/dispatch-permit.js) y
//        valida su atadura contra el payload. Sin permiso genuino,
//        vigente y atado a ESTA autorización: lanza
//        transport_permit_rejected:<motivo> y el puente NUNCA se toca.
//        No existe otra forma de llegar al puente desde este módulo.
//     2. Construye la invocación real del dispositivo (device_id +
//        message.send + recipients/body, la superficie exacta).
//     3. bridge.invoke(invocation) — el disparo, dentro del mismo acto.
//     4. Traduce el resultado crudo del dispositivo al desenlace del
//        lazo de archivos, sin inventar evidencia: `sent` →
//        phone_accepted (aceptación de Android; JAMÁS entrega de
//        carrier), `sms_send_unconfirmed`/timeout → phone_unconfirmed
//        (pudo salir; no se reintenta), fallo/rechazo → phone_failed,
//        y cualquier resultado desconocido → phone_unconfirmed.
//
// Puentes que se entregan:
//   - createBlockingTestBridge(): el puente del MODO TEST. Valida la
//     invocación contra la superficie real (dispositivo, comando,
//     parámetros), la registra como evidencia y devuelve
//     `blocked_test_mode` SIN tocar el dispositivo: el camino real se
//     ejerce hasta la puerta y el disparo queda bloqueado. Es el
//     puente por defecto de tools/phone-sender.js.
//   - createOperatorBridge(): el puente REAL de Amani. Escribe la
//     instrucción sellada (nonce del permiso + invocación + caducidad)
//     en dispatch/ y espera el archivo de desenlace donde Amani, tras
//     ejecutar message.send en el S26, devuelve el resultado del
//     dispositivo haciendo eco del nonce. Sin eco correcto o con
//     timeout: phone_unconfirmed — jamás se afirma un envío que el
//     dispositivo no confirmó. En esta corrección el puente de
//     operador se ejercita SOLO en pruebas con un respondedor falso;
//     contra el dispositivo real no se ejecutó (regla de cero envíos)
//     y el modo live del CLI sigue bloqueado por bandera.
import { promises as fs } from "node:fs";
import path from "node:path";
import { consumeDispatchPermit } from "../dispatch-permit.js";

// Superficie real del dispositivo, capturada el 2026-12-02.
export const S26_BRIDGE_DEVICE_ID = "655869647b8175b9";
export const DEVICE_SURFACE = Object.freeze({
  displayName: "Miguel's S26 Ultra",
  platform: "android",
  model: "SM-S948U",
  bridgeAppVersion: "18.0.0.14.161",
  command: "message.send",
  requiredParams: ["body"],
  recipientParam: "recipients",
  permissions: ["sms", "sms_send"],
  sentSemantics: "Android confirmó el envío de todas las partes; NO confirma entrega del carrier",
  unconfirmedSemantics: "sms_send_unconfirmed o timeout: el SMS pudo haberse enviado; no reenviar",
});

// La invocación exacta que el puente ejecuta sobre el dispositivo.
export function buildDeviceInvocation({ deviceId = S26_BRIDGE_DEVICE_ID, to, text } = {}) {
  return {
    device_id: String(deviceId),
    command: DEVICE_SURFACE.command,
    params: {
      recipients: [{ address: String(to ?? "") }],
      body: String(text ?? ""),
    },
  };
}

// Resultado crudo del dispositivo → desenlace del lazo de archivos.
// Nunca produce una afirmación de entrega de carrier.
export function mapDeviceResult(raw) {
  const status = String(raw?.status ?? "");
  if (status === "blocked_test_mode") {
    return { kind: "blocked", outcome: null, providerMessageId: null, error: "", evidence: raw?.evidence ?? null };
  }
  if (status === "sent") {
    return {
      kind: "sent",
      outcome: "phone_accepted",
      providerMessageId: raw?.provider_message_id ?? raw?.providerMessageId ?? null,
      error: "",
    };
  }
  if (status === "failed" || status === "declined" || status === "error") {
    return {
      kind: "failed",
      outcome: "phone_failed",
      providerMessageId: null,
      error: String(raw?.error ?? `device_send_${status}`),
    };
  }
  // sms_send_unconfirmed, timeout y cualquier cosa desconocida: el
  // disparo pudo ocurrir — se registra como no confirmado, jamás como
  // enviado ni como fallido seguro.
  return {
    kind: "unconfirmed",
    outcome: "phone_unconfirmed",
    providerMessageId: raw?.provider_message_id ?? raw?.providerMessageId ?? null,
    error: String(raw?.error ?? `device_result_unconfirmed:${status || "(sin estado)"}`),
  };
}

export function createAmaniDeviceTransport({ bridge, deviceId = S26_BRIDGE_DEVICE_ID } = {}) {
  if (!bridge || typeof bridge.invoke !== "function") {
    throw new Error("amani_device_bridge_required: el transporte real exige un puente con invoke()");
  }
  return {
    name: "amani-device",
    surface: DEVICE_SURFACE,
    async dispatch(permit, payload = {}) {
      // LA PUERTA, DENTRO DEL ACTO: el permiso se consume y se valida
      // aquí, inmediatamente antes del disparo. Si no pasa, el puente
      // jamás se invoca — no hay ventana ni artefacto reutilizable.
      const consumed = consumeDispatchPermit(permit, {
        messageId: payload.messageId,
        attemptId: payload.attemptId,
        executorId: payload.executorId,
      });
      if (!consumed.ok) {
        const err = new Error(`transport_permit_rejected:${consumed.reason}`);
        err.code = "transport_permit_rejected";
        err.reason = consumed.reason;
        throw err;
      }
      const invocation = buildDeviceInvocation({ deviceId, to: payload.to, text: payload.text });
      const raw = await bridge.invoke(invocation, {
        messageId: String(payload.messageId ?? ""),
        permitNonce: permit.nonce,
      });
      return mapDeviceResult(raw);
    },
  };
}

// Puente de MODO TEST: ejerce el camino real hasta la puerta y bloquea
// el disparo. Registra cada invocación validada como evidencia.
export function createBlockingTestBridge({ deviceId = S26_BRIDGE_DEVICE_ID } = {}) {
  const calls = [];
  return {
    calls,
    async invoke(invocation) {
      const problems = [];
      if (String(invocation?.device_id ?? "") !== String(deviceId)) problems.push("device_mismatch");
      if (invocation?.command !== DEVICE_SURFACE.command) problems.push("command_mismatch");
      const params = invocation?.params ?? {};
      if (!params.body) problems.push("body_missing");
      const recips = Array.isArray(params.recipients) ? params.recipients : [];
      if (recips.length !== 1 || !recips[0]?.address) problems.push("recipients_invalid");
      if (problems.length) {
        return { status: "error", error: `test_bridge_invocation_invalid:${problems.join(",")}` };
      }
      calls.push(invocation);
      return {
        status: "blocked_test_mode",
        evidence: {
          exercised: "real_adapter_up_to_bridge",
          device_id: invocation.device_id,
          command: invocation.command,
          recipient_last4: String(recips[0].address).slice(-4),
          body_length: String(params.body).length,
          shot_blocked: true,
          device_touched: false,
        },
      };
    },
  };
}

// Puente REAL de Amani (ver el encabezado): instrucción sellada en
// dispatch/ + desenlace con eco del nonce. El acto completo (sender →
// adaptador → este puente) no termina hasta que el desenlace llega o
// vence el plazo: no hay estado "autorizado" suelto que otro actor
// pueda recoger después.
export function createOperatorBridge({ dispatchDir, timeoutMs = 180_000, pollMs = 250 } = {}) {
  if (!dispatchDir) throw new Error("operator_bridge_dispatch_dir_required");
  return {
    name: "amani-operator",
    async invoke(invocation, context = {}) {
      await fs.mkdir(dispatchDir, { recursive: true });
      const messageId = String(context.messageId ?? "");
      const nonce = String(context.permitNonce ?? "");
      if (!messageId || !nonce) {
        return { status: "error", error: "operator_bridge_context_missing" };
      }
      const instructionFile = path.join(dispatchDir, `${messageId}.instruction.json`);
      const outcomeFile = path.join(dispatchDir, `${messageId}.outcome.json`);
      const instruction = {
        kind: "dispatch_instruction",
        message_id: messageId,
        permit_nonce: nonce,
        invocation,
        issued_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + timeoutMs).toISOString(),
      };
      try {
        await fs.writeFile(instructionFile, JSON.stringify(instruction, null, 2) + "\n", {
          encoding: "utf8",
          flag: "wx",
        });
      } catch (err) {
        if (err?.code === "EEXIST") {
          // Ya hay una instrucción viva para esta autorización: el
          // estado es ambiguo — no se sobrescribe ni se afirma nada.
          return { status: "sms_send_unconfirmed", error: "operator_instruction_already_pending" };
        }
        throw err;
      }
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        try {
          const outcome = JSON.parse(await fs.readFile(outcomeFile, "utf8"));
          if (String(outcome?.permit_nonce ?? "") !== nonce || String(outcome?.message_id ?? "") !== messageId) {
            return { status: "sms_send_unconfirmed", error: "operator_outcome_nonce_mismatch" };
          }
          return outcome; // { status: 'sent'|'sms_send_unconfirmed'|'failed'|..., ... }
        } catch {
          // aún no hay desenlace: se sigue esperando dentro del acto
        }
        if (Date.now() > deadline) {
          return { status: "sms_send_unconfirmed", error: "operator_bridge_timeout" };
        }
        await new Promise((res) => setTimeout(res, pollMs));
      }
    },
  };
}
