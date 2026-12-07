// Adaptador del teléfono — la superficie real del S26 y el transporte
// que delega el disparo en el CONSUMIDOR REAL (src/device-consumer.js).
//
// Superficie real del dispositivo (evidencia leída el 2026-12-02 vía
// device.describe del puente de Muse — lectura de metadatos, SIN
// invocar ningún comando):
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
// QUIÉN DISPARA (estado vigente, rondas 4–6): este módulo NO consume
// permisos ni dispara. Su trabajo es solo de superficie: construir la
// invocación exacta del dispositivo (buildDeviceInvocation), mapear
// el resultado crudo (mapDeviceResult) y, en el cableado del sender,
// delegar el sobre sellado en el consumidor sellado que la
// herramienta haya construido (createAmaniDeviceTransport recibe
// cualquier pieza con executeSealedSend). En la ronda 3 el adaptador
// consumía el permiso y su «puente de operador» escribía un
// `.instruction.json` y esperaba un `.outcome.json`: la autorización
// se consumía ANTES del disparo físico y el ejecutor real no validaba
// nada al enviar. Ese puente quedó ELIMINADO y no existe.
//
// Los consumidores sellados que las herramientas cablean hoy:
//   - MODO TEST (por defecto): src/device-consumer.js — re-verifica
//     el candado y consume el permiso en el almacén firmado, en el
//     mismo acto, e invoca el puente de TEST de abajo, que bloquea el
//     disparo en el último tramo.
//   - MODO LIVE (--live + WATCHER_LIVE_ENABLED=true, desde la
//     ronda 5): src/live-phone-executor.js — el ejecutor real:
//     re-verifica el candado y consume el permiso DENTRO de su acto
//     y dispara por el encuentro firmado (executor/requests/) con el
//     puente real de dispositivos de Muse. Desde la ronda 6 el otro
//     extremo de ese encuentro es el RECEPTOR del repo
//     (src/bridge-receiver.js): reclama la petición con link(2)
//     atómico, valida firma/vínculo/vigencia y la autorización (el
//     permiso ya consumido) inmediatamente antes de ejecutar
//     message.send, registra el disparo de un solo uso y escribe el
//     resultado una sola vez. La herramienta de ese receptor es
//     tools/bridge-receiver.js. RONDA 7: esa herramienta ya no
//     separa claim/resolve (el claim de la ronda 6 imprimía la
//     invocación validada y otro actor la ejecutaba — la frontera
//     de la ronda 5 otra vez): su único comando es `run`, que
//     ejecuta el acto integrado processNext() con el invocador real
//     del puente (src/transports/runtime-bridge-invoker.js, canal
//     RPC autenticado del daemon de Muse) emparejado al proceso
//     por un token que nunca se imprime ni se escribe. No existe
//     ninguna orden impresa ejecutable por otro actor.
// Si el consumidor sellado se niega (sin permiso, forjado, vencido,
// replay, candado no válido), el transporte lanza
// `transport_permit_rejected:<motivo>` y el puente jamás se toca.
//
// Puente de este módulo:
//   - createBlockingTestBridge(): el puente del MODO TEST. Valida la
//     invocación contra la superficie real (dispositivo, comando,
//     parámetros), la registra como evidencia y devuelve
//     `blocked_test_mode` SIN tocar el dispositivo: el camino real se
//     ejerce hasta el punto de invocación y el disparo queda bloqueado
//     en el último tramo. Es el puente de las herramientas en test.
//     NO es el puente live: el camino live no pasa por este módulo
//     (pasa por el encuentro firmado y el receptor, arriba).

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

// Transporte del sender: delega el sobre sellado en el consumidor
// sellado cableado por la herramienta (test: src/device-consumer.js;
// live: src/live-phone-executor.js). NO valida ni consume el permiso
// — eso ocurre dentro del consumidor, en el punto de disparo.
export function createAmaniDeviceTransport({ consumer } = {}) {
  if (!consumer || typeof consumer.executeSealedSend !== "function") {
    throw new Error("amani_device_consumer_required: el transporte exige el consumidor real (src/device-consumer.js)");
  }
  return {
    name: "amani-device",
    surface: DEVICE_SURFACE,
    async dispatch(envelope = {}) {
      const r = await consumer.executeSealedSend(envelope);
      if (!r.fired) {
        // El punto de disparo se negó ANTES de invocar el puente.
        const err = new Error(`transport_permit_rejected:${r.reason}`);
        err.code = "transport_permit_rejected";
        err.reason = r.reason;
        throw err;
      }
      return r.result;
    },
  };
}

// Puente de MODO TEST: ejerce el camino real hasta el punto de
// invocación y bloquea el disparo. Registra cada invocación validada
// como evidencia. Es el invocador que el consumidor recibe en test.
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
          exercised: "real_consumer_up_to_invocation",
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
