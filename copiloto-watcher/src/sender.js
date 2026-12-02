// Sender — el paso de envío FÍSICO de un send job (el SMS que sale del
// teléfono). Es el ÚNICO componente autorizado a invocar el transporte
// (message.send): concentra la comprobación del candado de despacho
// INMEDIATAMENTE ANTES del disparo, para que ningún ejecutor — ni un
// worker automático, ni un segundo proceso, ni el mismo sender dos
// veces — pueda enviar una autorización sin ser su dueño único.
//
// Por qué existe (incidente 2026-12-02 + re-auditoría de ChatGPT sobre
// el head 976c208): el vigilante ya adquiría el candado antes de CREAR
// el trabajo, pero el envío posterior ocurría fuera de ese camino y la
// prueba de "bypass" usaba un ejecutor modelo que adquiría
// voluntariamente. Este módulo cierra ese hueco en el camino real:
//
//   authorize(job)  — falla cerrado, en este orden:
//     1. el trabajo existe y está en 'awaiting_phone_send';
//     2. el trabajo trae su vínculo de despacho (attempt_id + executor_id
//        que la puerta escribió al crearlo); sin vínculo, no hay envío;
//     3. ESTE sender actúa como el ejecutor designado del trabajo
//        (executorId propio === dispatch_executor_id); otro ejecutor no
//        puede disparar el trabajo ajeno;
//     4. RECLAMACIÓN EXCLUSIVA DEL DISPARO: crea outbox/<id>.sendclaim
//        con flag 'wx' (O_EXCL). Si ya existe, otro sender ya disparó (o
//        está disparando) esta autorización → ABSTENCIÓN. Esto hace la
//        exclusión a nivel del disparo mismo, no solo del trabajo: dos
//        senders concurrentes sobre el mismo trabajo producen UN envío.
//     5. comprobación del MISMO candado, inmediatamente antes del
//        envío: existe, sigue 'acquired' (no completado), su attempt_id
//        y su executor_id coinciden EXACTAMENTE con los del trabajo.
//     Si cualquier paso falla: NO se llama al transporte, el rechazo
//     queda escrito en el historial del trabajo y se devuelve
//     { authorized:false, reason }. La sendclaim NO se borra al fallar
//     el paso 5: la autorización queda marcada como disputada y pasa a
//     revisión humana (misma filosofía del candado: ambiguo = no se
//     reintenta solo).
//
//   report(job, outcome) — escribe el resultado en inbox/ con el
//     contrato que el vigilante consume, declarando SIEMPRE attempt_id
//     y executor_id (desde la ronda 2 ambos son obligatorios del lado
//     del vigilante: un resultado sin ellos se rechaza).
//
//   sendJob(job) — authorize + transport.send + report, el camino
//     completo para transportes automáticos y para las pruebas. El
//     transporte es inyectado: en producción es la acción del teléfono
//     (Amani en el S26, vía tools/phone-sender.js en dos fases:
//     authorize → enviar desde el teléfono → report); en pruebas, un
//     transporte contador. Si el transporte lanza, el desenlace se
//     registra como 'phone_unconfirmed' (el envío pudo o no ocurrir —
//     jamás se reintenta un disparo).
//
// Alcance honesto de la exclusión: la sendclaim y el candado viven en la
// raíz de la cola compartida; la atomicidad O_EXCL cubre a todo proceso
// que comparta ese filesystem (esta máquina). Un dispositivo que NO
// comparta la cola no puede ser excluido por un archivo: por eso el
// teléfono nunca origina un despacho por su cuenta — todo envío nace
// como trabajo en la cola compartida, pasa por authorize() contra el
// almacén compartido y su resultado solo se registra si declara el
// ejecutor + intento del candado. La exclusión centralizada atómica
// entre hosts sería del lado servidor (claim/result del CRM); este
// módulo no cambia ese contrato.
import { promises as fs } from "node:fs";
import path from "node:path";

export const SENDCLAIM_SUFFIX = ".sendclaim";

export function createSender({ queue, dispatchLock, transport = null, executorId, log = () => {} }) {
  if (!executorId) throw new Error("sender_executor_required: el sender debe declarar su executorId");
  const sendclaimFile = (messageId) => path.join(queue.dirs.outbox, `${messageId}${SENDCLAIM_SUFFIX}`);

  function refuse(job, reason, detail = "") {
    log(`[sender] ENVÍO NEGADO msg=${job?.message_id ?? "?"} motivo=${reason}${detail ? ` ${detail}` : ""}`);
    return { authorized: false, sent: false, reason };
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

  async function sendJob(messageId) {
    if (!transport || typeof transport.send !== "function") {
      throw new Error("sender_transport_required: sendJob exige un transporte con send()");
    }
    const auth = await authorize(messageId);
    if (!auth.authorized) return auth;
    let outcome;
    try {
      const r = await transport.send({
        to: auth.job.to_phone,
        text: auth.job.text,
        messageId: auth.job.message_id,
      });
      outcome = {
        outcome: r?.outcome ?? "phone_unconfirmed",
        providerMessageId: r?.providerMessageId ?? null,
        error: r?.error ?? "",
      };
    } catch (err) {
      // El disparo pudo ocurrir: se registra como no confirmado, jamás
      // se reintenta.
      outcome = { outcome: "phone_unconfirmed", providerMessageId: null, error: String(err?.message ?? err) };
    }
    const rep = await report(auth.job.message_id, outcome);
    return { authorized: true, sent: true, outcome: outcome.outcome, reported: rep.reported, job: auth.job };
  }

  return { authorize, report, sendJob, sendclaimFile };
}
