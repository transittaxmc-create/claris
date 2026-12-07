// Sender — el acto de envío FÍSICO de un send job (el SMS que sale del
// teléfono). Es el ÚNICO componente autorizado a llegar al transporte,
// y desde la ronda 3 el envío es UN SOLO ACTO dentro de la sección
// protegida:
//
//   sendJob(messageId):
//     1. authorize() — falla cerrado, en este orden:
//        a. el trabajo existe y está en 'awaiting_phone_send';
//        b. el trabajo trae su vínculo de despacho (attempt_id +
//           executor_id que la puerta escribió al crearlo); sin
//           vínculo, no hay envío;
//        c. ESTE sender actúa como el ejecutor designado del trabajo;
//           otro ejecutor no puede disparar el trabajo ajeno;
//        d. RECLAMACIÓN EXCLUSIVA DEL DISPARO: crea
//           outbox/<id>.sendclaim con flag 'wx' (O_EXCL). Si ya existe,
//           otro sender ya disparó (o está disparando) → ABSTENCIÓN.
//           Dos senders concurrentes sobre el mismo trabajo producen
//           UN envío.
//        e. comprobación del MISMO candado: existe, sigue 'acquired',
//           su attempt_id y su executor_id coinciden EXACTAMENTE con
//           los del trabajo.
//     2. PERMISO DE UN SOLO USO (src/dispatch-permit.js): solo tras la
//        verificación del candado, el sender acuña el permiso en el
//        ALMACÉN FIRMADO de la cola (registro HMAC atado a
//        (message_id, attempt_id, executor_id), caducidad corta). El
//        sender NO lo consume: lo consume el consumidor real, en el
//        punto de disparo (ronda 4).
//     3. TRANSPORTE: transport.dispatch(sobre) — el transporte delega
//        en el CONSUMIDOR REAL del S26 (src/device-consumer.js), que
//        re-verifica el candado en el instante del disparo, consume
//        el permiso validando firma/atadura/TTL sobre el registro
//        genuino, y SOLO entonces invoca message.send — mismo acto,
//        mismo proceso. Sin permiso genuino no hay disparo (falla
//        cerrado por construcción).
//     4. report() — escribe el resultado en inbox/ declarando SIEMPRE
//        attempt_id y executor_id (obligatorios desde la ronda 2: el
//        vigilante rechaza el resultado que no los declare).
//
// Por qué existe (incidente 2026-12-02 + re-auditorías de ChatGPT):
// la ronda 1 dejó el disparo sin dueño único (dos SMS QA, 23 s); la
// ronda 2 puso la puerta en el sender pero el camino del teléfono la
// partía en dos herramientas — `phone-sender.js authorize` imprimía
// destino y texto y el disparo físico ocurría después, fuera de la
// puerta, con una ventana entre autorización y envío. La ronda 3
// unificó el acto y eliminó el flujo de dos fases, pero el permiso se
// consumía en el adaptador (VM) y el disparo real quedaba delegado a
// un traspaso por archivos (instrucción/desenlace) que nadie validaba
// al disparar. La ronda 4 mueve la validación y el consumo AL
// CONSUMIDOR REAL (src/device-consumer.js): es la única pieza que
// invoca message.send y lo hace solo tras re-verificar el candado y
// consumir el permiso en ese mismo acto; el traspaso por archivos
// como mecanismo de autorización quedó eliminado.
//
// Desenlaces del transporte (contrato de dispatch):
//   { kind: 'sent'|'failed'|'unconfirmed', outcome: phone_* } → se
//     reporta en inbox/ con el outcome tal cual (la aceptación del
//     teléfono jamás se presenta como entrega de carrier).
//   { kind: 'blocked' } (puente de modo test) → el camino real se
//     ejerció hasta la puerta y el disparo quedó bloqueado: se escribe
//     la evidencia en el historial del trabajo y NO se escribe ningún
//     resultado (no hubo desenlace telefónico que registrar).
//   transporte que lanza (que no sea rechazo de permiso) → el disparo
//     pudo ocurrir: 'phone_unconfirmed', jamás se reintenta.
//   rechazo de permiso → el transporte se negó ANTES de cualquier
//     disparo: no se escribe resultado y el acto queda anotado; la
//     sendclaim permanece como constancia (la autorización no se
//     vuelve a ofrecer a otro sender por esta vía).
//
// Alcance EXACTO de la exclusión entre hosts (punto 4, sin declarar
// protección distribuida que no existe):
//   - La AUTORIZACIÓN (la fila del CRM) tiene exclusión atómica entre
//     hosts del lado servidor: el claim canónico entrega el token de
//     la fila a UN solo reclamante (PostgreSQL) y el RPC de resultado
//     solo acepta el desenlace del poseedor del token. Ese es el
//     mecanismo atómico compartido entre hosts — para la autorización.
//   - El DISPARO tiene un único punto en esta arquitectura: el
//     consumidor real (src/device-consumer.js) sobre esta cola
//     compartida. Candado + sendclaim (O_EXCL) excluyen a todo proceso
//     que comparta el filesystem de la cola — probado con carreras de
//     ejecutores y de senders — y el permiso firmado hace que ni
//     siquiera un proceso con acceso al consumidor pueda disparar sin
//     que el consumidor mismo re-verifique el candado y consuma un
//     permiso genuino, vigente y sin usar en el acto del disparo.
//   - Lo que NO se afirma: dos hosts de despacho independientes, cada
//     uno con su PROPIA raíz de cola, no quedan excluidos entre sí por
//     archivos locales. Esa configuración no es la desplegada ni está
//     soportada: el teléfono nunca origina despachos, todo envío nace
//     como trabajo en LA cola compartida y su resultado solo se
//     registra si declara el ejecutor + intento del candado que el
//     vigilante valida contra el claim del servidor.
import { promises as fs } from "node:fs";
import path from "node:path";
import { mintDispatchPermit } from "./dispatch-permit.js";

export const SENDCLAIM_SUFFIX = ".sendclaim";

export function createSender({ queue, dispatchLock, transport = null, executorId, permitStore = null, log = () => {} }) {
  if (!executorId) throw new Error("sender_executor_required: el sender debe declarar su executorId");
  const sendclaimFile = (messageId) => path.join(queue.dirs.outbox, `${messageId}${SENDCLAIM_SUFFIX}`);

  function refuse(job, reason, detail = "") {
    log(`[sender] ENVÍO NEGADO msg=${job?.message_id ?? "?"} motivo=${reason}${detail ? ` ${detail}` : ""}`);
    return { authorized: false, sent: false, dispatched: false, reason };
  }

  async function authorize(messageId) {
    const job = await queue.readJob(String(messageId ?? ""));
    if (!job) return { ...refuse(null, "job_not_found"), job: null };
    if (job.state !== "awaiting_phone_send") {
      return { ...refuse(job, "job_not_awaiting_send", `state=${job.state}`), job };
    }
    const attemptId = job.dispatch_attempt_id ? String(job.dispatch_attempt_id) : null;
    const ownerExecutor = job.dispatch_executor_id ? String(job.dispatch_executor_id) : null;
    if (!attemptId || !ownerExecutor) {
      return { ...refuse(job, "job_missing_dispatch_binding"), job };
    }
    if (String(executorId) !== ownerExecutor) {
      return { ...refuse(job, "sender_not_designated_executor", `sender=${executorId} dueño=${ownerExecutor}`), job };
    }
    // Reclamación exclusiva del disparo (O_EXCL): un solo sender dispara
    // esta autorización, aunque haya carreras simultáneas.
    const claim = {
      message_id: job.message_id,
      executor_id: ownerExecutor,
      attempt_id: attemptId,
      claimed_at: new Date().toISOString(),
      by: String(executorId),
    };
    try {
      await fs.writeFile(sendclaimFile(job.message_id), JSON.stringify(claim, null, 2) + "\n", {
        encoding: "utf8",
        flag: "wx",
      });
    } catch (err) {
      if (err?.code === "EEXIST") return { ...refuse(job, "send_already_claimed"), job };
      throw err;
    }
    // Comprobación del MISMO candado, inmediatamente antes del envío.
    const lock = await dispatchLock.inspect(job.message_id);
    if (!lock) return { ...refuse(job, "lock_missing"), job };
    if (lock.state !== "acquired") return { ...refuse(job, "lock_not_acquired", `state=${lock.state}`), job };
    if (String(lock.attempt_id) !== attemptId) return { ...refuse(job, "lock_attempt_mismatch"), job };
    if (String(lock.executor_id) !== ownerExecutor) return { ...refuse(job, "lock_executor_mismatch"), job };
    await queue.updateJob(job, "sender_authorized", `attempt=${attemptId} executor=${ownerExecutor}`);
    log(`[sender] envío autorizado msg=${job.message_id} attempt=${attemptId}`);
    return { authorized: true, job, attemptId, executorId: ownerExecutor };
  }

  async function readSendclaim(messageId) {
    try {
      return JSON.parse(await fs.readFile(sendclaimFile(messageId), "utf8"));
    } catch {
      return null;
    }
  }

  async function report(messageId, { outcome, providerMessageId = null, error = "" } = {}) {
    const job = await queue.readJob(String(messageId ?? ""));
    if (!job) return { reported: false, reason: "job_not_found" };
    const claim = await readSendclaim(job.message_id);
    if (!claim) return { reported: false, reason: "send_not_authorized" };
    if (String(claim.executor_id) !== String(executorId) || String(claim.attempt_id) !== String(job.dispatch_attempt_id)) {
      return { reported: false, reason: "sendclaim_mismatch" };
    }
    const result = {
      message_id: job.message_id,
      claim_token: job.claim_token,
      attempt_id: String(job.dispatch_attempt_id),
      executor_id: String(job.dispatch_executor_id),
      outcome,
      provider_message_id: providerMessageId ?? null,
      error: error ?? "",
      reported_at: new Date().toISOString(),
    };
    const file = path.join(queue.dirs.inbox, `${job.message_id}.result.json`);
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmp, JSON.stringify(result, null, 2) + "\n", "utf8");
    await fs.rename(tmp, file);
    await queue.updateJob(job, "sender_reported", `outcome=${outcome}`);
    log(`[sender] resultado reportado msg=${job.message_id} outcome=${outcome}`);
    return { reported: true, result };
  }

  // Normaliza el desenlace de un transporte al contrato de dispatch:
  // los transportes pueden devolver { kind, outcome, ... } (adaptador
  // real) o el desenlace telefónico directo { outcome: phone_* }.
  function normalizeTransportResult(r) {
    if (r && typeof r === "object" && ["sent", "failed", "unconfirmed", "blocked"].includes(r.kind)) return r;
    if (r && typeof r === "object" && typeof r.outcome === "string") {
      const kind =
        r.outcome === "phone_accepted" ? "sent" : r.outcome === "phone_failed" ? "failed" : "unconfirmed";
      return {
        kind,
        outcome: r.outcome,
        providerMessageId: r.providerMessageId ?? null,
        error: r.error ?? "",
        evidence: r.evidence ?? null,
      };
    }
    // Resultado irreconocible: el disparo pudo ocurrir — no confirmado.
    return {
      kind: "unconfirmed",
      outcome: "phone_unconfirmed",
      providerMessageId: null,
      error: "transport_result_unrecognized",
    };
  }

  // EL ACTO COMPLETO DE ENVÍO: puerta → permiso → disparo → resultado,
  // sin pasos intermedios que otro actor pueda recoger. Es el único
  // camino que llega al transporte.
  async function sendJob(messageId) {
    if (!transport || typeof transport.dispatch !== "function") {
      throw new Error("sender_transport_required: sendJob exige un transporte con dispatch(sobre)");
    }
    if (!permitStore?.baseDir || !permitStore?.secret) {
      throw new Error("sender_permit_store_required: sendJob exige el almacén de permisos { baseDir, secret }");
    }
    const auth = await authorize(messageId);
    if (!auth.authorized) return auth;
    // El permiso nace SOLO aquí: candado verificado en este mismo
    // acto. Se acuña en el almacén firmado; NO se consume aquí — lo
    // consume el consumidor real en el punto de disparo (ronda 4).
    const permit = await mintDispatchPermit({
      baseDir: permitStore.baseDir,
      secret: permitStore.secret,
      messageId: auth.job.message_id,
      attemptId: auth.attemptId,
      executorId: auth.executorId,
    });
    let res;
    try {
      res = normalizeTransportResult(
        await transport.dispatch({
          to: auth.job.to_phone,
          text: auth.job.text,
          messageId: auth.job.message_id,
          attemptId: auth.attemptId,
          executorId: auth.executorId,
          permitNonce: permit.nonce,
        }),
      );
    } catch (err) {
      if (err?.code === "transport_permit_rejected") {
        // El transporte se negó ANTES de disparar: no hubo envío. El
        // acto queda anotado y NO se escribe resultado alguno.
        await queue.updateJob(auth.job, "dispatch_permit_rejected", String(err?.message ?? err));
        log(`[sender] transporte rechazó el permiso msg=${auth.job.message_id}: ${err?.message ?? err}`);
        return {
          authorized: true,
          sent: false,
          dispatched: false,
          reason: String(err?.message ?? err),
          job: auth.job,
        };
      }
      // El disparo pudo ocurrir: se registra como no confirmado, jamás
      // se reintenta.
      res = {
        kind: "unconfirmed",
        outcome: "phone_unconfirmed",
        providerMessageId: null,
        error: String(err?.message ?? err),
      };
    }
    if (res.kind === "blocked") {
      // Modo test: el camino real se ejerció hasta la puerta y el
      // disparo quedó bloqueado en el puente. Evidencia al historial;
      // ningún resultado se escribe (no hubo desenlace telefónico).
      await queue.updateJob(
        auth.job,
        "dispatch_blocked_test_mode",
        res.evidence ? JSON.stringify(res.evidence) : "shot_blocked",
      );
      log(`[sender] disparo BLOQUEADO en modo test msg=${auth.job.message_id} (camino ejercido hasta la puerta)`);
      return {
        authorized: true,
        sent: false,
        dispatched: false,
        blocked: true,
        evidence: res.evidence ?? null,
        job: auth.job,
      };
    }
    const rep = await report(auth.job.message_id, {
      outcome: res.outcome,
      providerMessageId: res.providerMessageId ?? null,
      error: res.error ?? "",
    });
    return {
      authorized: true,
      sent: true,
      dispatched: true,
      outcome: res.outcome,
      reported: rep.reported,
      job: auth.job,
    };
  }

  return { authorize, report, sendJob, sendclaimFile };
}
