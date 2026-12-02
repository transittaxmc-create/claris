// Permiso de despacho de UN SOLO USO — la capacidad que conecta la
// puerta del sender con el acto físico de envío.
//
// El defecto que cierra (re-auditoría ronda 3 de ChatGPT sobre el head
// 549491ec): en la ronda 2 el camino del teléfono autorizaba en una
// herramienta (`phone-sender.js authorize`), imprimía destino y texto,
// y el disparo físico ocurría DESPUÉS, fuera de la puerta — había una
// ventana entre la autorización y el envío, y el acto de enviar no
// estaba dentro de la sección protegida.
//
// Desde esta ronda el envío físico es UN SOLO ACTO (sender.sendJob):
//   autorizar → reclamar el disparo (sendclaim) → verificar el candado
//   → acuñar el permiso → el transporte despacha SOLO con ese permiso
//   → registrar el desenlace. Sin pasos intermedios persistentes.
//
// Propiedades del permiso:
//   - Lo acuña ÚNICAMENTE el sender, dentro de la sección protegida,
//     DESPUÉS de verificar el candado (existe, sigue 'acquired',
//     attempt/executor exactos). Ningún otro módulo de producción lo
//     acuña: sin pasar por la puerta no hay permiso, y sin permiso el
//     transporte no despacha (falla cerrado por construcción).
//   - Es de UN SOLO USO: el registro vive en memoria del proceso; la
//     primera presentación ante el transporte lo consume — acierte o
//     falle la validación de atadura — y cualquier reuso se rechaza.
//   - Está ATADO a (message_id, attempt_id, executor_id): un permiso de
//     otra autorización no despacha esta.
//   - CADUCA (TTL corto, 120 s por defecto): un permiso viejo no es un
//     "pase" reutilizable; si el acto no ocurre dentro de su ventana,
//     hay que volver a pasar por la puerta entera.
//   - NO se escribe a disco ni se imprime: no existe artefacto durable
//     que un segundo actor pueda recoger y usar por su cuenta.
//
// Un permiso FORJADO (objeto inventado, nonce desconocido) se rechaza
// con 'permit_forged': el registro en memoria es la única fuente de
// verdad de qué permisos existen.
import { randomUUID } from "node:crypto";

export const PERMIT_TTL_MS = 120_000;

const registry = new Map(); // nonce -> { message_id, attempt_id, executor_id, expires_at }

function required(value, field) {
  const v = value != null ? String(value) : "";
  if (!v) throw new Error(`dispatch_permit_fields_missing: ${field} es obligatorio`);
  return v;
}

// Acuña un permiso. Lo llama el sender tras verificar el candado; el
// objeto devuelto es inmutable y su nonce solo existe en este registro.
export function mintDispatchPermit({ messageId, attemptId, executorId, ttlMs = PERMIT_TTL_MS } = {}) {
  const binding = {
    message_id: required(messageId, "messageId"),
    attempt_id: required(attemptId, "attemptId"),
    executor_id: required(executorId, "executorId"),
  };
  const nonce = randomUUID();
  registry.set(nonce, { ...binding, expires_at: Date.now() + Math.max(1, ttlMs) });
  return Object.freeze({ kind: "dispatch_permit", nonce, ...binding, minted_at: new Date().toISOString() });
}

// Consume y valida un permiso contra la atadura esperada. TODA
// presentación de un nonce genuino lo consume (una presentación, un
// destino): ni el reuso ni el error de atadura dejan el permiso vivo.
export function consumeDispatchPermit(permit, expected = {}) {
  if (!permit || typeof permit !== "object" || permit.kind !== "dispatch_permit" || !permit.nonce) {
    return { ok: false, reason: "permit_missing" };
  }
  const entry = registry.get(permit.nonce);
  if (!entry) return { ok: false, reason: "permit_forged" };
  registry.delete(permit.nonce); // consumido pase lo que pase
  if (Date.now() > entry.expires_at) return { ok: false, reason: "permit_expired" };
  if (
    entry.message_id !== String(expected.messageId ?? "") ||
    entry.attempt_id !== String(expected.attemptId ?? "") ||
    entry.executor_id !== String(expected.executorId ?? "")
  ) {
    return { ok: false, reason: "permit_binding_mismatch" };
  }
  return { ok: true, binding: entry };
}

// Solo para pruebas/diagnóstico: cuántos permisos vivos quedan.
export function livePermitCount() {
  return registry.size;
}
