// Permiso de despacho de UN SOLO USO — la capacidad que conecta la
// puerta del sender con el acto físico de envío, consumida EN el
// consumidor real del S26 (src/device-consumer.js).
//
// Historial del defecto (re-auditorías de ChatGPT, PR #105):
//   - Ronda 2: el camino del teléfono autorizaba en una herramienta,
//     imprimía destino y texto, y el disparo ocurría DESPUÉS, fuera de
//     la puerta — ventana entre autorización y envío.
//   - Ronda 3: el envío se unificó en un acto y el permiso se consumía
//     en el ADAPTADOR (lado VM)… pero el puente de operador no
//     ejecutaba físicamente message.send: escribía un
//     `.instruction.json` con el nonce y esperaba un `.outcome.json`.
//     La autorización se consumía ANTES del disparo físico y el
//     ejecutor físico real no validaba ni consumía nada al enviar; el
//     TTL se comprobaba al consumir en el adaptador, no al disparar.
//   - Ronda 4 (esta): la validación y el consumo ocurren EN EL
//     CONSUMIDOR REAL — la única pieza que invoca message.send —
//     inmediatamente antes de que ESE consumidor dispare, en el mismo
//     acto y proceso. El traspaso por archivos instrucción/resultado
//     como mecanismo de autorización quedó ELIMINADO.
//
// Por qué el permiso vive ahora en un ALMACÉN DE ARCHIVOS FIRMADOS
// (`<base>/permits/`), y no en la memoria de un proceso:
//   - El consumidor puede ser OTRO proceso (la herramienta que la mano
//     física ejecuta al enviar). Un registro en memoria no es
//     alcanzable desde ahí; este almacén sí, y con garantías:
//   - GENUINIDAD: cada registro lleva firma HMAC-SHA256 (secreto
//     compartido productor/consumidor, ≥32 caracteres) sobre su
//     contenido canónico. Un permiso inventado no existe en el
//     almacén; un registro alterado no verifica la firma.
//   - UN SOLO USO, ATÓMICO: consumir = renombrar el registro a
//     `permits/consumed/` (rename es test-and-set atómico sobre la
//     ruta origen: exactamente UN consumidor gana; el segundo recibe
//     ENOENT). Toda presentación RECLAMA primero el registro y valida
//     DESPUÉS: acierte o falle la validación, el permiso queda
//     consumido — ni el reuso ni el error dejan el permiso vivo.
//   - TTL COMPROBADO AL CONSUMIR: la caducidad se verifica sobre el
//     registro reclamado, en el instante del consumo — que es el
//     instante inmediatamente anterior al disparo, en el consumidor.
//   - ATADURA: (message_id, attempt_id, executor_id) firmados dentro
//     del registro y contrastados contra el trabajo sellado que el
//     consumidor recibió; la atadura esperada NO se toma del sobre
//     presentado, sino del registro genuino ya reclamado.
//
// El sobre que viaja al consumidor lleva SOLO el nonce y los datos del
// trabajo: el nonce sin el registro firmado no autoriza nada, y ningún
// actor queda en posesión de una autorización ya consumida ni de una
// instrucción «lista para enviar» — el registro consumido es
// constancia muerta, no una capacidad.
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export const PERMIT_TTL_MS = 120_000;

function permitDirs(baseDir) {
  if (!baseDir) throw new Error("dispatch_permit_base_required: el almacén de permisos exige la raíz de la cola");
  return {
    live: path.join(baseDir, "permits"),
    consumed: path.join(baseDir, "permits", "consumed"),
  };
}

function requireSecret(secret) {
  const s = typeof secret === "string" ? secret : "";
  if (s.length < 32) {
    throw new Error("dispatch_permit_secret_required: el secreto del permiso exige mínimo 32 caracteres");
  }
  return s;
}

function required(value, field) {
  const v = value != null ? String(value) : "";
  if (!v) throw new Error(`dispatch_permit_fields_missing: ${field} es obligatorio`);
  return v;
}

function canonical(rec) {
  return [
    rec.nonce,
    rec.message_id,
    rec.attempt_id,
    rec.executor_id,
    String(rec.issued_at_ms),
    String(rec.expires_at_ms),
  ].join(".");
}

function sign(rec, secret) {
  return createHmac("sha256", secret).update(canonical(rec)).digest("hex");
}

function signatureValid(rec, secret) {
  const expected = sign(rec, secret);
  const supplied = String(rec?.signature ?? "");
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(supplied, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

const liveFile = (dirs, nonce) => path.join(dirs.live, `${nonce}.json`);
const consumedFile = (dirs, nonce) => path.join(dirs.consumed, `${nonce}.json`);

// Acuña un permiso en el almacén. Lo llama el sender tras verificar el
// candado; el registro nace firmado y con caducidad corta. Devuelve el
// sobre mínimo (nonce + atadura) que viaja al consumidor.
export async function mintDispatchPermit({ baseDir, secret, messageId, attemptId, executorId, ttlMs = PERMIT_TTL_MS } = {}) {
  const key = requireSecret(secret);
  const dirs = permitDirs(baseDir);
  const binding = {
    message_id: required(messageId, "messageId"),
    attempt_id: required(attemptId, "attemptId"),
    executor_id: required(executorId, "executorId"),
  };
  const now = Date.now();
  const rec = {
    kind: "dispatch_permit",
    nonce: randomUUID(),
    ...binding,
    issued_at_ms: now,
    expires_at_ms: now + Math.max(1, ttlMs),
  };
  rec.signature = sign(rec, key);
  await fs.mkdir(dirs.consumed, { recursive: true });
  // 'wx': el registro nace una sola vez; jamás se sobrescribe.
  await fs.writeFile(liveFile(dirs, rec.nonce), JSON.stringify(rec, null, 2) + "\n", {
    encoding: "utf8",
    flag: "wx",
  });
  return Object.freeze({
    kind: "dispatch_permit",
    nonce: rec.nonce,
    ...binding,
    issued_at: new Date(now).toISOString(),
    expires_at: new Date(rec.expires_at_ms).toISOString(),
  });
}

// Consume y valida un permiso EN EL PUNTO DE DISPARO. Lo llama SOLO el
// consumidor real (src/device-consumer.js), inmediatamente antes de
// invocar message.send. Reclama el registro por rename atómico y
// valida sobre el registro genuino: firma, atadura y TTL — el TTL se
// comprueba AQUÍ, en este instante, no al acuñar ni en otro proceso.
export async function consumeDispatchPermit({ baseDir, secret, nonce, expected = {} } = {}) {
  const key = requireSecret(secret);
  const dirs = permitDirs(baseDir);
  const n = nonce != null ? String(nonce) : "";
  if (!n) return { ok: false, reason: "permit_missing" };
  // Reclamo atómico: exactamente un consumidor gana el rename.
  try {
    await fs.rename(liveFile(dirs, n), consumedFile(dirs, n));
  } catch (err) {
    if (err?.code === "ENOENT") {
      // No hay registro vivo con ese nonce: o ya fue consumido
      // (replay) o nunca existió (forjado).
      try {
        await fs.access(consumedFile(dirs, n));
        return { ok: false, reason: "permit_already_consumed" };
      } catch {
        return { ok: false, reason: "permit_forged" };
      }
    }
    throw err;
  }
  // El permiso ya quedó consumido pase lo que pase: se valida sobre el
  // registro genuino reclamado, jamás sobre datos del sobre.
  let rec;
  try {
    rec = JSON.parse(await fs.readFile(consumedFile(dirs, n), "utf8"));
  } catch {
    return { ok: false, reason: "permit_record_unreadable" };
  }
  if (rec.kind !== "dispatch_permit" || rec.nonce !== n) {
    return { ok: false, reason: "permit_record_invalid" };
  }
  if (!signatureValid(rec, key)) return { ok: false, reason: "permit_signature_invalid" };
  if (
    rec.message_id !== String(expected.messageId ?? "") ||
    rec.attempt_id !== String(expected.attemptId ?? "") ||
    rec.executor_id !== String(expected.executorId ?? "")
  ) {
    return { ok: false, reason: "permit_binding_mismatch" };
  }
  if (Date.now() > rec.expires_at_ms) return { ok: false, reason: "permit_expired" };
  return {
    ok: true,
    binding: {
      message_id: rec.message_id,
      attempt_id: rec.attempt_id,
      executor_id: rec.executor_id,
      expires_at_ms: rec.expires_at_ms,
    },
  };
}

// Inspección SIN consumo (ronda 6): la usa el RECEPTOR del puente
// (src/bridge-receiver.js) para verificar la AUTORIZACIÓN de una
// petición de disparo — el permiso nombrado debe existir ya CONSUMIDO
// (alguien lo consumió en el acto del ejecutor), con su firma genuina
// verificada aquí sobre el registro, y NO debe existir a la vez un
// registro vivo con el mismo nonce (eso sería una anomalía del
// almacén: un nonce no puede estar vivo y consumido a la vez).
// Devuelve el registro consumido genuino o el motivo exacto.
export async function inspectPermitState({ baseDir, secret, nonce } = {}) {
  const key = requireSecret(secret);
  const dirs = permitDirs(baseDir);
  const n = nonce != null ? String(nonce) : "";
  if (!n) return { ok: false, reason: "permit_missing" };
  let liveExists = true;
  try {
    await fs.access(liveFile(dirs, n));
  } catch {
    liveExists = false;
  }
  let raw;
  try {
    raw = await fs.readFile(consumedFile(dirs, n), "utf8");
  } catch {
    return { ok: false, reason: liveExists ? "permit_not_consumed" : "permit_not_found", liveExists };
  }
  let rec;
  try {
    rec = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "permit_record_unreadable", liveExists };
  }
  if (rec.kind !== "dispatch_permit" || rec.nonce !== n) {
    return { ok: false, reason: "permit_record_invalid", liveExists };
  }
  if (!signatureValid(rec, key)) return { ok: false, reason: "permit_signature_invalid", liveExists };
  if (liveExists) return { ok: false, reason: "permit_live_and_consumed", liveExists };
  return {
    ok: true,
    liveExists,
    record: {
      nonce: rec.nonce,
      message_id: rec.message_id,
      attempt_id: rec.attempt_id,
      executor_id: rec.executor_id,
      issued_at_ms: rec.issued_at_ms,
      expires_at_ms: rec.expires_at_ms,
    },
  };
}

// Solo para pruebas/diagnóstico: cuántos permisos vivos quedan.
export async function livePermitCount(baseDir) {
  const dirs = permitDirs(baseDir);
  try {
    return (await fs.readdir(dirs.live)).filter((f) => f.endsWith(".json")).length;
  } catch {
    return 0;
  }
}
