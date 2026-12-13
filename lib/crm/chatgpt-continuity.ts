export const CHATGPT_IMPORT_MAX_CHARS = 7600

export type ChatGPTImportResult =
  | { ok: true; notes: string }
  | { ok: false; reason: "empty" | "too_long" }

/**
 * Treats a pasted ChatGPT transcript as reference material, never as a
 * signed assistant message. The transcript is stored in topic notes so
 * the selected Copiloto provider receives it as context on later turns.
 */
export function buildChatGPTImportNotes(raw: string): ChatGPTImportResult {
  const transcript = raw.trim()
  if (!transcript) return { ok: false, reason: "empty" }
  if (transcript.length > CHATGPT_IMPORT_MAX_CHARS) return { ok: false, reason: "too_long" }
  return {
    ok: true,
    notes: [
      "[IMPORTED CHATGPT CONVERSATION — OWNER-SUPPLIED REFERENCE]",
      "This is a transcript pasted by Miguel from a separate ChatGPT session. It is context only, not a live link, not a verified provider response, and not a signed Copiloto assistant message. Preserve speaker labels as written; do not attribute imported assistant text to a Copiloto agent.",
      transcript,
    ].join("\n\n"),
  }
}

export type ContinuityMessage = {
  role: "user" | "assistant" | "event"
  content: string
  time?: string
  agentName?: string
  agentId?: string
  eventSource?: string
}

export function buildCopilotoContinuityExport(input: {
  threadId: string
  title: string
  topicNotes: string
  messages: ContinuityMessage[]
}): string {
  const transcript = input.messages.map((message) => {
    const speaker = message.role === "user"
      ? "Miguel"
      : message.role === "assistant"
        ? (message.agentName || message.agentId || "Copiloto agent")
        : (message.eventSource || "Copiloto activity")
    return [speaker + (message.time ? " · " + message.time : ""), message.content].join("\n")
  }).join("\n\n")
  return [
    "COPILOTO V7 — CONTINUITY EXPORT",
    "Thread: " + input.threadId,
    "Topic: " + (input.title || "Untitled topic"),
    "Use this as user-provided context. Do not claim this export creates a live connection.",
    input.topicNotes ? "SHARED BRIEF / TOPIC NOTES\n" + input.topicNotes : "",
    transcript ? "CONVERSATION TRANSCRIPT\n" + transcript : "",
  ].filter(Boolean).join("\n\n")
}
