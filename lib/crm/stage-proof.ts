/**
 * PRUEBA GPS DE CADA ETAPA (decisión de Miguel, 2026-12-01
 * ~20:29 EST): cada vez que él presiona un botón de etapa — me voy
 * (enroute), llegué (arrived), recogí (onboard), dejé (dropoff =
 * viaje completado) — el GPS estampa AUTOMÁTICAMENTE el lugar y la
 * hora de ese momento, y la estampa queda guardada como prueba en
 * el récord del viaje (y con él, en el historial del cliente si
 * tiene cuenta). No depende de que él haga nada más: la estampa la
 * escribe el ÚNICO punto por donde pasan todas las pulsaciones de
 * etapa y todos los cierres — `updateReservation` en
 * crm-screen.tsx (hero de TODAY, CAR MODE, tarjetas del Trip
 * Detail y hoja de cobro escriben por ahí).
 *
 * Reglas (puras, ejercitadas por scripts/_test-crm-stage-proof.mjs):
 *  - Una etapa se estampa UNA sola vez: la primera pulsación manda.
 *    Re-presionar (o que dos superficies escriban la misma etapa)
 *    no reescribe la prueba.
 *  - Terminar el viaje estampa "dropoff". Si el cierre sella
 *    "onboard" en el mismo acto (terminar desde "arrived", ver
 *    stageButtonPress en lib/crm/stage.ts), se estampan las dos
 *    con la misma hora: recogió y dejó en el acto de cerrar.
 *  - DESHACER el cierre (Completed → otro estado, el Undo de
 *    TODAY) retira la estampa "dropoff": un viaje reabierto no
 *    presume una dejada que no ocurrió. Las demás estampas quedan.
 *  - Sin GPS disponible la estampa guarda la hora y el momento con
 *    lat/lng en null y place "" — la prueba dice la verdad: la
 *    hora quedó sellada, el lugar no se pudo fijar.
 *  - El campo vive como EXTRA de la reserva (stageProofs en
 *    RESERVATION_EXTRA_FIELDS): se conserva en el dispositivo tras
 *    cada pull de la nube, como la etapa misma.
 */

export type StageProof = {
  /** "enroute" | "arrived" | "onboard" | "dropoff" */
  stage: string
  /** ISO del momento de la pulsación. */
  at: string
  lat: number | null
  lng: number | null
  /** Etiqueta legible del lugar si la app la tenía a la mano. */
  place: string
}

export const STAGE_PROOF_ORDER = ["enroute", "arrived", "onboard", "dropoff"] as const

type StageLike = { stage?: string; status?: string }
type PatchLike = { stage?: string; status?: string }

/**
 * ¿Qué etapas gana como estampa ESTE parche, dada la reserva actual?
 * Devuelve las claves en orden de flujo; vacío = el parche no es
 * una pulsación de etapa ni un cierre.
 */
export function proofStagesForPatch(current: StageLike, patch: PatchLike): string[] {
  const out: string[] = []
  const nextStage = typeof patch.stage === "string" ? patch.stage : ""
  if (nextStage && nextStage !== (current.stage || "")) out.push(nextStage)
  const completes = patch.status === "Completed" && current.status !== "Completed"
  if (completes && !out.includes("dropoff")) out.push("dropoff")
  return out.filter((s) => STAGE_PROOF_ORDER.includes(s as (typeof STAGE_PROOF_ORDER)[number]) || s === "dropoff")
}

/** ¿Este parche REABRE un viaje completado? (Undo de TODAY.) */
export function patchReopensTrip(current: StageLike, patch: PatchLike): boolean {
  return current.status === "Completed" && typeof patch.status === "string" && patch.status !== "" && patch.status !== "Completed"
}

/**
 * Añade estampas sin duplicar etapas: la primera estampa de cada
 * etapa es la que queda. Devuelve el MISMO array si no hay nada
 * nuevo (para no ensuciar el récord ni disparar guardados).
 */
export function appendStageProofs(proofs: StageProof[] | undefined, additions: StageProof[]): StageProof[] {
  const base = Array.isArray(proofs) ? proofs : []
  const fresh = additions.filter((a) => !base.some((p) => p.stage === a.stage))
  if (!fresh.length) return base
  const order = (s: string) => {
    const i = (STAGE_PROOF_ORDER as readonly string[]).indexOf(s)
    return i < 0 ? 99 : i
  }
  return [...base, ...fresh].sort((a, b) => order(a.stage) - order(b.stage))
}

/** Retira la estampa de una etapa (deshacer el cierre). */
export function removeStageProof(proofs: StageProof[] | undefined, stage: string): StageProof[] {
  const base = Array.isArray(proofs) ? proofs : []
  return base.filter((p) => p.stage !== stage)
}
