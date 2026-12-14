// §123 (2026-12-06, orden de Miguel ~07:57 EST): LA AMANI DE LA SALA Y
// LA AMANI REAL SON LA MISMA — PUENTE SALA → GATEWAY.
//
// Miguel: «yo quisiera que sea el mismo, que tú sabes lo que tú estás
// diciendo allá, porque estamos hablando del mismo agente». Hasta hoy
// el carril «Amani» de la Sala (§118) respondía dentro de la app con el
// motor Gemini y la Amani real (su asistente en el chat principal,
// identidad «muse» del Agent Gateway) NO veía ese hilo: el
// gateway-feed de la app es solo lectura y las dos conversaciones no
// se unían. Este módulo es el puente de conocimiento: cada mensaje que
// Miguel le escribe AL CARRIL AMANI en un hilo de la Sala, y cada
// respuesta que ese carril genera, se espeja a la tabla agent_messages
// del Agent Gateway dirigido a la identidad «muse», con el texto
// completo, el id del hilo y las marcas de tiempo. La Amani real lo
// lee en su buzón del Gateway (gateway_api.py get inbox) como
// cualquier mensaje del Gateway — no tiene que repetirle nada.
//
// Decisiones de diseño, verificadas contra la base viva el 2026-12-06:
// - agent_messages.sender_agent_id tiene FK a agent_identities
//   (agent_messages_sender_agent_id_fkey, error 23503 comprobado con
//   una fila sonda desechable): solo existen las identidades «muse» y
//   «chatgpt». El espejo deposita EN el buzón de Amani bajo su propia
//   identidad del Gateway (sender = recipient = «muse») y la autoría
//   real va escrita sin ambigüedad en el asunto y en la primera línea
//   del cuerpo: quién habló (Miguel / el carril Amani de la app) y en
//   qué hilo. No se crea ninguna identidad nueva ni material de llave.
// - La escritura va con el cliente privilegiado del CRM
//   (crmSupabaseAdminReady, que prueba las llaves guardadas contra el
//   host y usa la que el host acepta) — el mismo patrón server-side de
//   la casa; ninguna llave sale del servidor.
// - Idempotencia: cada fila lleva idempotency_key
//   «sala-mirror-v1:<threadId>:<messageId>» (ids estables del cliente)
//   y el escritor comprueba antes de insertar; un reintento nunca
//   duplica el aviso en el buzón.
// - El espejo NUNCA bloquea ni retrasa la Sala: la ruta de hilos lo
//   corre con after() de next/server, tras responder el guardado, y
//   este módulo jamás lanza — un fallo del espejo se anota en el log
//   del servidor y el hilo queda guardado igual.

export type SalaMirrorMessage = {
  id: string
  role: string
  content: string
  agentId?: string | null
  time?: string
}

export type SalaMirrorEntry = { kind: "owner" | "amani"; message: SalaMirrorMessage }

export const SALA_MIRROR_SENDER = "muse"
export const SALA_MIRROR_RECIPIENT = "muse"
export const SALA_MIRROR_KEY_PREFIX = "sala-mirror-v1:"

export function salaMirrorIdempotencyKey(threadId: string, messageId: string): string {
  return SALA_MIRROR_KEY_PREFIX + threadId + ":" + messageId
}

// Qué mensajes de un guardado se espejan: los NUEVOS respecto a la
// versión anterior del hilo (diff por id estable), y solo si el hilo
// tiene a Amani entre sus participantes (en la versión anterior o en
// la nueva — un guardado que la saca del roster no entierra su última
// respuesta). De los nuevos: los de Miguel (role «user») y las
// respuestas del carril Amani (role «assistant», agentId «muse»).
// Los eventos y las respuestas de OTROS agentes no se espejan: el
// puente es del carril Amani, como ordenó Miguel.
export function planSalaMirror(
  prevMessages: SalaMirrorMessage[],
  nextMessages: SalaMirrorMessage[],
  prevParticipants: string[],
  nextParticipants: string[],
): SalaMirrorEntry[] {
  if (!prevParticipants.includes("muse") && !nextParticipants.includes("muse")) return []
  const prevIds = new Set(prevMessages.map((m) => m.id))
  const entries: SalaMirrorEntry[] = []
  for (const message of nextMessages) {
    if (!message || typeof message.id !== "string" || prevIds.has(message.id)) continue
    if (message.role === "user") entries.push({ kind: "owner", message })
    else if (message.role === "assistant" && message.agentId === "muse") entries.push({ kind: "amani", message })
  }
  return entries
}

export function buildSalaMirrorRow(input: {
  threadId: string
  threadTitle: string
  entry: SalaMirrorEntry
  mirroredAt: string
}): Record<string, unknown> {
  const { threadId, threadTitle, entry, mirroredAt } = input
  const message = entry.message
  const when = typeof message.time === "string" && message.time ? " · " + message.time : ""
  const text =
    entry.kind === "owner"
      ? "SALA DE AGENTES — Miguel le escribió al carril «Amani» (hilo " + threadId + when + "):\n\n" + message.content
      : "SALA DE AGENTES — el carril «Amani» de la app le respondió a Miguel (hilo " + threadId + when + "):\n\n" + message.content
  return {
    sender_agent_id: SALA_MIRROR_SENDER,
    recipient_agent_id: SALA_MIRROR_RECIPIENT,
    subject:
      (entry.kind === "owner"
        ? "Sala de Agentes — Miguel escribió al carril Amani"
        : "Sala de Agentes — el carril Amani respondió") +
      (threadTitle ? " · " + threadTitle.slice(0, 60) : ""),
    message_type: "status",
    status: "pending",
    idempotency_key: salaMirrorIdempotencyKey(threadId, message.id),
    body: {
      text,
      salaMirror: true,
      salaThreadId: threadId,
      salaThreadTitle: threadTitle || "",
      salaMessageId: message.id,
      salaKind: entry.kind,
      salaMessageTime: typeof message.time === "string" ? message.time : "",
      mirroredAt,
    },
  }
}

type MirrorAdminClient = {
  from: (table: string) => {
    select: (cols: string) => { eq: (col: string, val: string) => { limit: (n: number) => Promise<{ data: unknown }> } }
    insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>
  }
}

// Escribe las filas del espejo. Comprueba cada idempotency_key antes
// de insertar (un guardado repetido no duplica) y NUNCA lanza: el
// llamador puede confiar en que un fallo aquí no tumba el guardado
// del hilo.
export async function mirrorSalaEntries(
  admin: MirrorAdminClient,
  threadId: string,
  threadTitle: string,
  entries: SalaMirrorEntry[],
  mirroredAt: string,
): Promise<{ inserted: number; skipped: number; failed: number }> {
  const result = { inserted: 0, skipped: 0, failed: 0 }
  for (const entry of entries) {
    try {
      const row = buildSalaMirrorRow({ threadId, threadTitle, entry, mirroredAt })
      const key = String(row.idempotency_key)
      const existing = await admin.from("agent_messages").select("id").eq("idempotency_key", key).limit(1)
      const rows = (existing as { data?: unknown })?.data
      if (Array.isArray(rows) && rows.length > 0) {
        result.skipped += 1
        continue
      }
      const { error } = await admin.from("agent_messages").insert(row)
      if (error) {
        result.failed += 1
        console.error("[sala-mirror] insert failed:", (error as { code?: string; message?: string }).code || (error as { message?: string }).message || "unknown")
      } else {
        result.inserted += 1
      }
    } catch (err) {
      result.failed += 1
      console.error("[sala-mirror] entry failed:", err instanceof Error ? err.message : "unknown")
    }
  }
  return result
}
