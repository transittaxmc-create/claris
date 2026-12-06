// RECEPTOR del puente — el ÚLTIMO punto físico antes de message.send
// (ronda 6, PR #105).
//
// Dictamen de ChatGPT (ronda 5, head 8b120e8f): todo lo del EMISOR
// quedó aceptado — el ejecutor real (src/live-phone-executor.js)
// re-verifica el candado y consume el permiso dentro de su acto y
// DESPUÉS escribe executor/requests/{id}.json y espera
// executor/results/{id}.json. El bloqueante fue el otro extremo: en
// el repo NO estaba demostrado que el RECEPTOR de esa petición — el
// componente que físicamente ejecuta message.send en el puente de
// dispositivos de Muse sobre el S26 — controlara el un solo uso EN
// el último punto. Demostrar el orden del emisor no basta.
//
// Este módulo ES ese receptor, con el control completo en el último
// punto físico, en un solo acto por petición (processNext — la
// herramienta del receptor, desde la ronda 7, ejecuta SOLO ese acto
// integrado; claimNext/complete quedan como piezas internas del
// acto, no como comandos que un actor externo pueda operar):
//
//   1. RECLAMO ATÓMICO E IRREPETIBLE de la petición: el reclamo es un
//      link(2) de executor/requests/{id}.json a
//      executor/claimed/{id}.json — si el destino ya existe, el
//      reclamo falla con EEXIST (jamás sobrescribe, a diferencia de
//      un rename); después se retira el archivo de requests/. Dos
//      receptores concurrentes sobre la MISMA petición: exactamente
//      uno reclama; el otro recibe request_already_claimed y deja
//      constancia. Una COPIA de la petición re-creada en requests/
//      tras el reclamo muere en el mismo EEXIST, porque claimed/ es
//      permanente.
//   2. VALIDACIÓN sobre el registro GENUINO ya reclamado (jamás
//      sobre datos que presente un llamador), inmediatamente antes
//      del disparo:
//        - identidad: kind exacto y request_id idéntico al nombre
//          del archivo reclamado;
//        - integridad: firma HMAC-SHA256 válida (secreto compartido)
//          sobre el canon que ata petición, nonce del permiso,
//          vínculo (message/attempt/executor), dispositivo,
//          destinatario y SHA-256 del cuerpo — texto o destino
//          alterados rompen la firma;
//        - invocación exacta: el dispositivo esperado, el comando
//          message.send, un solo destinatario, cuerpo no vacío y
//          cuyo hash coincide;
//        - AUTORIZACIÓN: el permiso nombrado en la petición debe
//          existir ya CONSUMIDO en el almacén firmado, con SU firma
//          genuina verificada y su vínculo EXACTAMENTE igual al de
//          la petición, y no debe existir a la vez vivo (ver
//          inspectPermitState). Una petición forjada no puede
//          fabricar ese registro consumido; una petición cuyo
//          permiso sigue vivo no está autorizada todavía;
//        - vigencia: la petición tiene TTL propio firmado; vencida
//          → request_expired, sin disparo.
//      Todo rechazo deja CONSTANCIA escrita en
//      executor/receiver-rejections/ y la petición queda muerta en
//      claimed/: jamás vuelve a requests/, jamás se reofrece.
//   3. REGISTRO DE DISPARO de un solo uso: antes de invocar el
//      transporte final, el receptor escribe executor/fired/{id}.json
//      con flag 'wx'. Si ya existe → request_already_fired, sin
//      disparo. Es la segunda cerradura: aunque un reclamo anómalo
//      pasara, el disparo no se repite.
//   4. DISPARO: el transporte final inyectado (invokeDevice) se
//      invoca UNA vez, con la invocación exacta ya validada, DENTRO
//      de este mismo acto (processNext). RONDA 7: la herramienta
//      del receptor (tools/bridge-receiver.js) ya NO tiene modos
//      claim/resolve — el `claim` de la ronda 6 imprimía la
//      invocación validada y OTRO actor la ejecutaba, reproduciendo
//      la frontera de la ronda 5. La herramienta ahora ejecuta
//      SOLO el acto integrado (`run` → processNext) con el
//      invocador REAL del puente (src/transports/
//      runtime-bridge-invoker.js) emparejado a este receptor por un
//      token de proceso que nunca se imprime ni se escribe: no
//      existe ninguna orden impresa ejecutable por otro actor, y
//      complete() verifica además que las marcas claimed/fired que
//      presenta sean ÍNTEGRAS y coherentes entre sí (mismo vínculo
//      y mismo nonce) antes de escribir resultado alguno. No existe
//      en el repo otra ruta cableada a un disparo real (ver el
//      inventario de rutas en el reporte de la ronda 7).
//   5. RESULTADO ESCRITO UNA SOLA VEZ: executor/results/{id}.json
//      con flag 'wx', ecoando el request_id (el formato que el
//      ejecutor espera). Si el transporte lanza, el resultado crudo
//      es un timeout: el disparo es ambiguo, queda
//      phone_unconfirmed aguas arriba y JAMÁS se reintenta — el
//      registro fired/ ya bloquea cualquier segundo intento.
import { promises as fs } from "node:fs";
import path from "node:path";
import { inspectPermitState } from "./dispatch-permit.js";
import {
  FIRE_REQUEST_KIND,
  fireRequestBodyHash,
  fireRequestSignatureValid,
} from "./fire-request.js";
import { DEVICE_SURFACE, S26_BRIDGE_DEVICE_ID } from "./transports/amani-device.js";

export const RECEIVER_CLOCK_SKEW_MS = 30_000;

export function bridgeReceiverDirs(baseDir) {
  if (!baseDir) throw new Error("bridge_receiver_base_required: el receptor exige la raíz de la cola");
  const root = path.join(baseDir, "executor");
  return {
    root,
    requests: path.join(root, "requests"),
    claimed: path.join(root, "claimed"),
    fired: path.join(root, "fired"),
    results: path.join(root, "results"),
    rejections: path.join(root, "receiver-rejections"),
  };
}

function requireSecret(secret) {
  const s = typeof secret === "string" ? secret : "";
  if (s.length < 32) {
    throw new Error("bridge_receiver_secret_required: el secreto compartido exige mínimo 32 caracteres");
  }
  return s;
}

export function createBridgeReceiver({
  baseDir,
  secret,
  invokeDevice,
  consumeOwnerAuthorization,
  invocationToken = "",
  deviceId = S26_BRIDGE_DEVICE_ID,
  log = () => {},
  now = () => Date.now(),
} = {}) {
  const key = requireSecret(secret);
  const dirs = bridgeReceiverDirs(baseDir);

  async function ensureDirs() {
    for (const d of [dirs.requests, dirs.claimed, dirs.fired, dirs.results, dirs.rejections]) {
      await fs.mkdir(d, { recursive: true });
    }
  }

  async function writeRejectionConstancia({ requestId, reason, detail = "" }) {
    try {
      await fs.mkdir(dirs.rejections, { recursive: true });
      const name = `${new Date(now()).toISOString().replace(/[:.]/g, "-")}-${requestId || "sin-id"}.json`;
      await fs.writeFile(
        path.join(dirs.rejections, name),
        JSON.stringify(
          { kind: "receiver_rejection", request_id: requestId || null, reason, detail, at: new Date(now()).toISOString() },
          null,
          2,
        ) + "\n",
        "utf8",
      );
    } catch {
      // La constancia es evidencia, nunca un nuevo modo de fallo.
    }
  }

  async function refuse(reason, requestId, detail = "") {
    log(`[bridge-receiver] DISPARO NEGADO request=${requestId || "?"} motivo=${reason}${detail ? ` ${detail}` : ""}`);
    await writeRejectionConstancia({ requestId, reason, detail });
    return { ok: false, fired: false, reason, requestId: requestId || null };
  }

  async function exists(p) {
    try {
      await fs.access(p);
      return true;
    } catch {
      return false;
    }
  }

  // Reclama y valida UNA petición (la primera pendiente en requests/)
  // y la deja lista para disparar: { ok:true, requestId, invocation,
  // binding } o el rechazo exacto con su constancia ya escrita.
  async function claimNext() {
    await ensureDirs();
    const names = (await fs.readdir(dirs.requests)).filter((n) => n.endsWith(".json")).sort();
    if (!names.length) return { ok: false, fired: false, reason: "no_requests", requestId: null };
    const name = names[0];
    const requestId = name.slice(0, -".json".length);
    const src = path.join(dirs.requests, name);
    const claimedPath = path.join(dirs.claimed, name);
    // 1) RECLAMO ATÓMICO SIN SOBRESCRITURA: link(2) falla con EEXIST
    //    si claimed/{id}.json ya existe — original ya reclamado o
    //    copia re-creada: mismo rechazo, sin tocar nada más.
    try {
      await fs.link(src, claimedPath);
    } catch (err) {
      if (err?.code === "EEXIST") return refuse("request_already_claimed", requestId);
      if (err?.code === "ENOENT") return refuse("request_vanished", requestId);
      throw err;
    }
    // El original sale de requests/; si el unlink fallara, el link de
    // claimed/ sigue bloqueando cualquier segundo reclamo (EEXIST).
    await fs.unlink(src).catch(() => {});
    // 2) VALIDACIÓN sobre el registro genuino reclamado.
    let rec;
    try {
      rec = JSON.parse(await fs.readFile(claimedPath, "utf8"));
    } catch {
      return refuse("request_record_unreadable", requestId);
    }
    if (rec.kind !== FIRE_REQUEST_KIND || String(rec.request_id ?? "") !== requestId) {
      return refuse("request_identity_mismatch", requestId);
    }
    if (!fireRequestSignatureValid(rec, key)) {
      return refuse("request_signature_invalid", requestId);
    }
    const binding = {
      message_id: String(rec.binding?.message_id ?? ""),
      attempt_id: String(rec.binding?.attempt_id ?? ""),
      executor_id: String(rec.binding?.executor_id ?? ""),
    };
    if (!binding.message_id || !binding.attempt_id || !binding.executor_id || !rec.permit_nonce) {
      return refuse("request_binding_incomplete", requestId);
    }
    const inv = rec.invocation ?? {};
    const recips = Array.isArray(inv.params?.recipients) ? inv.params.recipients : [];
    if (
      String(inv.device_id ?? "") !== String(deviceId) ||
      inv.command !== DEVICE_SURFACE.command ||
      recips.length !== 1 ||
      !recips[0]?.address ||
      !inv.params?.body
    ) {
      return refuse("request_invocation_invalid", requestId);
    }
    if (fireRequestBodyHash(inv.params.body) !== String(rec.body_sha256 ?? "")) {
      return refuse("request_body_mismatch", requestId);
    }
    // Vigencia firmada de la propia petición, en este instante.
    const nowMs = now();
    if (!Number.isFinite(rec.issued_at_ms) || !Number.isFinite(rec.expires_at_ms)) {
      return refuse("request_validity_missing", requestId);
    }
    if (rec.issued_at_ms > nowMs + RECEIVER_CLOCK_SKEW_MS) {
      return refuse("request_not_yet_valid", requestId);
    }
    if (nowMs > rec.expires_at_ms) {
      return refuse("request_expired", requestId, `expires=${new Date(rec.expires_at_ms).toISOString()}`);
    }
    // AUTORIZACIÓN: el permiso nombrado debe estar CONSUMIDO, con
    // firma genuina y vínculo idéntico al de la petición.
    const permit = await inspectPermitState({ baseDir, secret: key, nonce: String(rec.permit_nonce) });
    if (!permit.ok) return refuse(`authorization_${String(permit.reason).replace(/^permit_/, "")}`, requestId);
    if (
      permit.record.message_id !== binding.message_id ||
      permit.record.attempt_id !== binding.attempt_id ||
      permit.record.executor_id !== binding.executor_id
    ) {
      return refuse("permit_binding_mismatch", requestId);
    }
    // 3) REGISTRO DE DISPARO de un solo uso, ANTES de invocar.
    if (await exists(path.join(dirs.results, name))) {
      return refuse("result_already_written", requestId);
    }
    try {
      await fs.writeFile(
        path.join(dirs.fired, name),
        JSON.stringify(
          { kind: "receiver_fired", request_id: requestId, binding, permit_nonce: String(rec.permit_nonce), fired_at: new Date(now()).toISOString() },
          null,
          2,
        ) + "\n",
        { encoding: "utf8", flag: "wx" },
      );
    } catch (err) {
      if (err?.code === "EEXIST") return refuse("request_already_fired", requestId);
      throw err;
    }
    log(`[bridge-receiver] petición reclamada y validada request=${requestId} msg=${binding.message_id}`);
    return { ok: true, requestId, invocation: inv, binding };
  }

  // Escribe el resultado crudo UNA sola vez, ecoando el request_id
  // (el formato que el ejecutor espera en executor/results/).
  // RONDA 7 — INTEGRIDAD DE LAS MARCAS: no basta que claimed/ y
  // fired/ existan: el registro de disparo debe ser ÍNTEGRO y
  // coherente con el registro reclamado (mismo vínculo
  // message/attempt/executor y mismo nonce del permiso). Unas
  // marcas fabricadas o alteradas por fuera del acto integrado no
  // registran ningún resultado (complete_marks_inconsistent).
  async function complete(requestId, raw) {
    const id = requestId != null ? String(requestId) : "";
    if (!id) return { ok: false, reason: "request_id_missing" };
    if (!raw || typeof raw !== "object") return { ok: false, reason: "raw_result_invalid" };
    await ensureDirs();
    const name = `${id}.json`;
    if (!(await exists(path.join(dirs.claimed, name)))) return { ok: false, reason: "complete_without_claim" };
    if (!(await exists(path.join(dirs.fired, name)))) return { ok: false, reason: "complete_without_fire_mark" };
    let claimedRec;
    let firedRec;
    try {
      claimedRec = JSON.parse(await fs.readFile(path.join(dirs.claimed, name), "utf8"));
      firedRec = JSON.parse(await fs.readFile(path.join(dirs.fired, name), "utf8"));
    } catch {
      return { ok: false, reason: "complete_marks_inconsistent" };
    }
    const cb = claimedRec?.binding ?? {};
    const fb = firedRec?.binding ?? {};
    if (
      firedRec?.kind !== "receiver_fired" ||
      String(firedRec?.request_id ?? "") !== id ||
      String(fb.message_id ?? "") !== String(cb.message_id ?? "") ||
      String(fb.attempt_id ?? "") !== String(cb.attempt_id ?? "") ||
      String(fb.executor_id ?? "") !== String(cb.executor_id ?? "") ||
      !cb.message_id ||
      String(firedRec?.permit_nonce ?? "") !== String(claimedRec?.permit_nonce ?? "") ||
      !claimedRec?.permit_nonce
    ) {
      return { ok: false, reason: "complete_marks_inconsistent" };
    }
    try {
      await fs.writeFile(
        path.join(dirs.results, name),
        JSON.stringify({ request_id: id, raw, completed_at: new Date(now()).toISOString() }, null, 2) + "\n",
        { encoding: "utf8", flag: "wx" },
      );
    } catch (err) {
      if (err?.code === "EEXIST") return { ok: false, reason: "result_already_written" };
      throw err;
    }
    return { ok: true };
  }

  // EL ACTO COMPLETO DEL RECEPTOR: reclamar → validar → registrar →
  // disparar → escribir el resultado. Un solo ganador por petición.
  async function processNext() {
    if (typeof invokeDevice !== "function") {
      return { ok: false, fired: false, reason: "receiver_transport_missing", requestId: null };
    }
    if (typeof consumeOwnerAuthorization !== "function") {
      return { ok: false, fired: false, reason: "owner_single_use_authorization_consumer_missing", requestId: null };
    }
    const c = await claimNext();
    if (!c.ok) return c;
    let raw;
    try {
      const recipients = Array.isArray(c.invocation?.params?.recipients) ? c.invocation.params.recipients : [];
      const recipientPhone = String(recipients[0]?.address || "");
      const text = String(c.invocation?.params?.body || "");
      if (recipients.length !== 1 || !recipientPhone || !text) {
        return await refuse("owner_authorization_payload_missing", c.requestId);
      }
      // Consumo central en el ÚLTIMO proceso, después de reclamar y
      // validar la petición, inmediatamente antes de invocar message.send.
      try {
        await consumeOwnerAuthorization({
          messageId: c.binding.message_id,
          recipientPhone,
          text,
          executorId: c.binding.executor_id,
        });
      } catch (err) {
        const reason = "owner_single_use_authorization_consume_denied";
        await refuse(reason, c.requestId, String(err?.message ?? err));
        const denial = { status: "error", error: reason };
        const saved = await complete(c.requestId, denial);
        if (!saved.ok) return { ok: false, fired: false, requestId: c.requestId, reason: saved.reason };
        return { ok: false, fired: false, requestId: c.requestId, reason };
      }
      // El ctx lleva el token de emparejamiento del proceso (ronda
      // 7): el invocador real del puente solo ejecuta para ESTE
      // receptor y ESTE acto; el token jamás sale del proceso.
      raw = await invokeDevice(c.invocation, { requestId: c.requestId, binding: c.binding, receiverToken: invocationToken });
    } catch (err) {
      // El disparo pudo ocurrir: ambiguo, jamás se reintenta.
      raw = { status: "timeout", error: `receiver_invoke_threw:${String(err?.message ?? err)}` };
    }
    if (!raw || typeof raw !== "object") {
      raw = { status: "error", error: "receiver_transport_invalid_result" };
    }
    const comp = await complete(c.requestId, raw);
    if (!comp.ok) {
      log(`[bridge-receiver] resultado no escrito request=${c.requestId} motivo=${comp.reason}`);
      return { ok: false, fired: true, requestId: c.requestId, raw, reason: comp.reason };
    }
    return { ok: true, fired: true, requestId: c.requestId, raw };
  }

  return { claimNext, complete, processNext, dirs, ensureDirs };
}
