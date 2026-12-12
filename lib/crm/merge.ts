/**
 * Fusión nube ↔ dispositivo del CRM — la versión SEGURA (2026-11-28).
 *
 * Reemplaza la aritmética anterior de crm-screen.tsx, donde el efecto de
 * fusión calculaba `deletedHere` (sincronizado antes ∩ en la nube ∩ ya no
 * está en la lista local) y empujaba ese borrado a la nube con
 * onCloudSync(merged, deletedHere). Si la lista local corría vacía o a
 * medio hidratar en un remonte (cerrar y reabrir la app), la bandeja
 * entera se clasificaba como "borrada aquí": los mensajes desaparecían
 * de la pantalla y el borrado podía llegar a la nube (análisis de Dixie,
 * 2026-11-28; síntoma confirmado por Miguel el mismo día: vio los 12
 * mensajes, cerró, reabrió y ya no estaban).
 *
 * Reglas de esta fusión — estructurales, no parches:
 *  (a) Un récord que existe en la nube NUNCA desaparece de la lista por
 *      un remonte con la lista local vacía o a medio hidratar: la fusión
 *      parte de la lista de la nube COMPLETA y no filtra ningún id por
 *      ausencia local. No existe ningún cálculo de "borrado aquí".
 *  (b) La fusión JAMÁS emite borrados: su resultado no contiene ninguna
 *      lista de ids para borrar. Borrar en la nube solo ocurre por la
 *      acción explícita de Delete del usuario, que la pantalla registra
 *      en su propio conjunto de borrados pendientes (fuera de aquí).
 *  (c) Sin hidratación local completa o sin una lectura de nube íntegra,
 *      la fusión NO se aplica: el estado local queda intacto.
 *  (d) Una lectura de nube VACÍA con memoria local previa es sospechosa
 *      (sesión momentáneamente equivocada, lectura degradada): no se
 *      honra hasta que el llamador la confirma (segunda lectura vacía
 *      consecutiva, mismo dueño) con `honorEmptyCloud`.
 *  (e) NO-DEGRADACIÓN por updatedAt (2026-11-30): una copia de nube
 *      con updatedAt más viejo que la copia local NUNCA la revierte,
 *      aunque el id ya no esté sucio porque su escritura se confirmó
 *      (lag de replicación tras la confirmación).
 * Lo que sí hace: la nube manda en los ids que trae (su versión gana);
 * lo local que NUNCA se sincronizó se conserva y se devuelve en
 * `upsertLocalOnly` para subirlo (migración inicial idempotente, mismos
 * ids); lo sincronizado antes que la nube ya no trae se cae de la copia
 * local y NO se vuelve a subir (fue borrado en otro lado; el borrado de
 * otro lado manda sin que este dispositivo emita nada).
 */

export type MergeInput<T> = {
  /** Lista que devolvió la nube en esta lectura (ya mapeada a la forma local). */
  cloud: readonly T[]
  /** Lista local actual del dispositivo. */
  local: readonly T[]
  /** Ids que este dispositivo ya confirmó en la nube en sesiones anteriores. */
  syncedBefore: ReadonlySet<string>
  /** La lista local terminó de cargarse del almacenamiento del dispositivo. */
  hydrated: boolean
  /** La lectura de la nube terminó bien y es íntegra para esta colección. */
  pullOk: boolean
  /** El llamador confirma que una nube vacía es real (ver regla (d)). */
  honorEmptyCloud?: boolean
  /** Ids con cambios locales aún NO confirmados por la nube (P0-04):
   *  en esos ids la versión LOCAL gana sobre la de la nube, porque el
   *  pull (15 s / foco) no puede revertir una edición cuyo push aún no
   *  se confirmó. El llamador los retira del conjunto solo cuando la
   *  respuesta del POST confirma la subida por conteo. */
  dirtyIds?: ReadonlySet<string>
  /** Ids cuyo BORRADO el usuario ya ordenó en este dispositivo y que la
   *  nube aún no confirma (conjunto de borrados pendientes del llamador,
   *  persistido entre sesiones). La copia de la nube de esos ids es una
   *  copia VIEJA por definición — el borrado va en camino — así que la
   *  fusión la excluye: sin esta guarda, el pull de los 15 s RESUCITABA
   *  en pantalla todo mensaje/reserva/cliente recién borrado mientras
   *  su borrado no se confirmaba, y si la confirmación se perdía (app
   *  cerrada, push fallido) el récord "no se iba" nunca (defecto
   *  reportado por Miguel el 2026-12-05). El llamador retira el id del
   *  conjunto SOLO cuando el POST confirma el borrado por id; la nube
   *  sigue mandando en todo lo demás (reglas (a) y (b) intactas: la
   *  fusión jamás EMITE un borrado, solo deja de resucitar el que el
   *  usuario ya ordenó por la vía explícita de Delete). */
  tombstoneIds?: ReadonlySet<string>
}

export type MergeResult<T> = {
  /** Lista fusionada lista para pintar y persistir en local. */
  merged: T[]
  /** Récords locales nunca sincronizados: el llamador debe subirlos. */
  upsertLocalOnly: T[]
  /** false → la fusión no se aplicó; el llamador conserva su estado local. */
  applied: boolean
}

export function mergeCloudList<T extends { id: string }>(input: MergeInput<T>): MergeResult<T> {
  const { local, syncedBefore, hydrated, pullOk } = input
  // Regla (c): sin hidratación o sin lectura íntegra no se toca nada.
  if (!hydrated || !pullOk) {
    return { merged: [...local], upsertLocalOnly: [], applied: false }
  }
  // Tumbas: la copia de la nube de un id con borrado local pendiente de
  // confirmación NO entra a la fusión (ver MergeInput.tombstoneIds). Se
  // filtra ANTES de la regla (d): si el único récord de la nube está
  // tumbado y la lista local ya va vacía, el resultado correcto es la
  // lista vacía, no bloquear la fusión por "nube vacía sospechosa".
  const tombstones = input.tombstoneIds
  const cloud = tombstones && tombstones.size ? input.cloud.filter((x) => !tombstones.has(x.id)) : input.cloud
  // Regla (d): nube vacía con memoria previa = sospechosa hasta confirmarla.
  if (cloud.length === 0 && !input.honorEmptyCloud && (local.length > 0 || syncedBefore.size > 0)) {
    return { merged: [...local], upsertLocalOnly: [], applied: false }
  }
  const cloudIds = new Set(cloud.map((x) => x.id))
  // Lo nunca sincronizado y ausente de la nube: se conserva y se sube.
  // Lo sincronizado antes y ausente de la nube: borrado en otro lado —
  // se cae de la copia local y NO entra ni en merged ni en upsert.
  const localOnly = local.filter((x) => !cloudIds.has(x.id) && !syncedBefore.has(x.id))
  // P0-04: los ids sucios (edición local sin confirmar) conservan la
  // versión local aunque la nube traiga la suya.
  const dirty = input.dirtyIds
  const localById = new Map(local.map((x) => [x.id, x]))
  // GUARDA DE NO-DEGRADACIÓN (ronda Dixie, 2026-11-30): el hueco que
  // quedaba tras P0-04 — cuando la escritura ya se CONFIRMÓ, el id
  // sale del conjunto sucio; si la siguiente lectura de la nube sirve
  // una versión VIEJA de ese récord (lag de replicación: la réplica
  // aún no ve la escritura confirmada), la parte de nube lo tomaba y
  // el estado local REVERTÍA (una reserva "Completed" volvía a
  // "Requested"). Regla nueva: si AMBAS copias traen updatedAt
  // parseable y la local es ESTRICTAMENTE más nueva, manda la local
  // — una copia de nube más vieja NUNCA revierte un estado local más
  // nuevo. Con updatedAt igual manda la nube (es la misma versión);
  // con la local más vieja manda la nube (edición de otro lado); sin
  // updatedAt comparable manda la nube, como siempre. La réplica
  // alcanza la escritura confirmada sola: la guarda solo impide el
  // retroceso mientras tanto, no re-sube nada.
  const cloudPart = cloud.map((x) => {
    const localCopy = localById.get(x.id)
    if (!localCopy) return x
    const lt = Date.parse((localCopy as { updatedAt?: string }).updatedAt || "")
    const ct = Date.parse((x as { updatedAt?: string }).updatedAt || "")
    /* §171 (Miguel 2026-12-11 10:13 EST: puso On My Way en el
       Samsung y el iPhone «como si no hubiese empezado»): un id
       dirty local ganaba SIEMPRE, aunque la nube trajera la edición
       MÁS NUEVA del otro teléfono — la etapa quedaba bloqueada en
       ese teléfono para siempre. Dirty solo protege la edición
       local si es la más nueva; si la nube es estrictamente más
       nueva, manda la nube (la edición del otro teléfono). */
    /* §221 (Miguel 2026-12-12: «borro y vuelven a aparecer»): un
       mensaje ARCHIVADO/BORRADO de la bandeja (status discarded) en
       este teléfono gana SIEMPRE contra una copia pending de la nube,
       aunque la nube traiga sello más nuevo (otro push selló la fila
       después del toque de archivar). Archivar es decisión del dueño;
       ningún sello la revierte. */
    if ((localCopy as { status?: string }).status === "discarded" && (x as { status?: string }).status !== "discarded") return localCopy
    if (dirty && dirty.has(x.id) && !(ct > lt)) return localCopy
    if (!Number.isNaN(lt) && !Number.isNaN(ct) && lt > ct) return localCopy
    return x
  })
  // Regla (a): la nube entra COMPLETA, sin filtrar por ausencia local.
  // Regla (b): no se calcula ni se devuelve ningún borrado.
  return { merged: [...cloudPart, ...localOnly], upsertLocalOnly: localOnly, applied: true }
}

/**
 * Los campos EXTRA del prototipo (carril/función de un mensaje, tarifa y
 * pago de una reserva, tarifa preferencial de un cliente…) viven solo en
 * el dispositivo: las tablas de la nube no los tienen todavía y los
 * mapeos de crm-cloud.ts no los transportan. Al fusionar, la versión de
 * la nube gana en los campos compartidos; los extras se re-enganchan
 * desde la copia local anterior con el mismo id SOLO donde la nube
 * no trae el campo (relleno, nunca pisada — regla 2026-12-05 dentro
 * de la función), para que un pull no se los lleve por delante ni
 * revierta en pantalla lo que la nube ya confirmó.
 */
export function preserveExtras<T extends { id: string }>(
  merged: readonly T[],
  previousLocal: readonly T[],
  fields: readonly string[],
): T[] {
  if (!previousLocal.length || !fields.length) return [...merged]
  const prevById = new Map(previousLocal.map((x) => [x.id, x]))
  return merged.map((item) => {
    const prev = prevById.get(item.id)
    if (!prev) return item
    const out: Record<string, unknown> = { ...(item as Record<string, unknown>) }
    const src = prev as Record<string, unknown>
    for (const f of fields) {
      // REGLA 2026-12-05 (defecto reportado por Miguel: reservas
      // completadas/pagadas "volvían a salir"): un extra SOLO rellena
      // el hueco cuando la copia de la nube NO trae el campo. Varios
      // campos de la lista de extras (stage, paid, paidAt, fare,
      // tipAmount, paymentMethod…) SÍ viven ya en la nube y vuelven
      // mapeados; pisarlos con la copia local anterior en cada pull
      // revertía en pantalla lo ya hecho (un viaje completado o
      // pagado reaparecía como activo o como "OWES"). Si la nube trae
      // el campo — aunque sea false, 0, "" o null — manda la nube
      // (§168: stage=null en la nube es el RESET de Miguel; rellenarlo
      // con el arrived local lo resucitaba en cada pull); el extra
      // local solo cubre los campos que la nube no transporta
      // (stageProofs, mercado…), como siempre.
      if (src[f] !== undefined && out[f] === undefined) out[f] = src[f]
    }
    return out as T
  })
}

/** Conjunto sincronizado tras un ciclo confirmado: ids de la nube más
 *  los locales cuya subida el llamador confirmó. Solo se llama cuando la
 *  escritura terminó bien — la memoria de sincronizados jamás se anota
 *  por adelantado (esa era la otra mitad del defecto: ids marcados como
 *  sincronizados antes de que la subida existiera). */
export function nextSyncedIds<T extends { id: string }>(
  cloud: readonly T[],
  upsertedOk: readonly T[],
): Set<string> {
  const out = new Set<string>()
  for (const x of cloud) out.add(x.id)
  for (const x of upsertedOk) out.add(x.id)
  return out
}
