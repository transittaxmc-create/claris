// Petición de disparo FIRMADA — el contrato entre el ejecutor real
// (src/live-phone-executor.js, emisor) y el RECEPTOR del puente
// (src/bridge-receiver.js), ronda 6 (PR #105).
//
// Dictamen de ChatGPT (ronda 5, sobre el head 8b120e8f): NO SIGNOFF
// con UN bloqueante. Todo lo del emisor quedó aceptado (candado,
// permiso HMAC, consumo atómico dentro del ejecutor real, evidencia
// del único SMS QA), pero en el repo NO estaba demostrado que el
// RECEPTOR de la petición — el componente que físicamente ejecuta
// message.send — reclamara y consumiera la petición de forma atómica
// e irrepetible, validara identidad, vínculo, vigencia y autorización
// inmediatamente antes del disparo, rechazara una segunda ejecución
// concurrente, rechazara replay o COPIA tras el primer disparo, y no
// tuviera otra ruta a message.send fuera de ese control.
//
// Este módulo es el contrato criptográfico de ese último tramo:
//
//   - La petición nace SOLO dentro del acto del ejecutor real,
//     DESPUÉS de que el permiso de un solo uso fue consumido, y lleva
//     el nonce de ESE permiso ya consumido.
//   - Va FIRMADA con HMAC-SHA256 (el mismo secreto compartido del
//     almacén de permisos, ≥32 caracteres, jamás en el repo) sobre un
//     canon que ata: request_id, nonce del permiso consumido,
//     (message_id, attempt_id, executor_id), device_id, destinatario
//     y el SHA-256 del cuerpo. Alterar cualquier campo — incluido el
//     texto o el destino — invalida la firma.
//   - Tiene vigencia propia y corta (FIRE_REQUEST_TTL_MS): el
//     receptor la comprueba en el instante del reclamo, no al crearla.
//   - La firma NO es la autorización: es la prueba de origen íntegro.
//     La autorización la verifica el receptor contra el almacén: el
//     permiso nombrado debe existir CONSUMIDO, con firma genuina y
//     vínculo idéntico al de la petición (ver
//     inspectPermitState en src/dispatch-permit.js). Sin consumo
//     genuino previo no hay petición válida, y sin petición válida
//     reclamada no hay disparo.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const FIRE_REQUEST_TTL_MS = 120_000;
export const FIRE_REQUEST_KIND = "device_fire_request";

export function fireRequestBodyHash(body) {
  return createHash("sha256").update(String(body ?? "")).digest("hex");
}

// Canon firmado de la petición. Cualquier cambio en un campo cubierto
// rompe la firma; el receptor recalcula sobre el registro reclamado,
// jamás sobre datos que le presenten.
export function canonicalFireRequest(rec) {
  return [
    rec.kind,
    rec.request_id,
    rec.permit_nonce,
    rec.binding?.message_id,
    rec.binding?.attempt_id,
    rec.binding?.executor_id,
    rec.invocation?.device_id,
    rec.invocation?.params?.recipients?.[0]?.address,
    rec.body_sha256,
    String(rec.issued_at_ms),
    String(rec.expires_at_ms),
  ].join(".");
}

export function signFireRequest(rec, secret) {
  return createHmac("sha256", secret).update(canonicalFireRequest(rec)).digest("hex");
}

export function fireRequestSignatureValid(rec, secret) {
  const supplied = String(rec?.signature ?? "");
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const expected = signFireRequest(rec, secret);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(supplied, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
