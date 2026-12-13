import { createHmac, timingSafeEqual } from "node:crypto"

export type AgentProvenance = {
  provider: string
  modelName: string
  issuedAt: number
  signature: string
}

function signedPayload(provider: string, threadId: string, reply: string, modelName: string, issuedAt: number) {
  return JSON.stringify({ version: 1, provider, threadId, reply, modelName, issuedAt })
}

/** Server-only proof that a provider route produced this exact reply for this thread. */
export function signAgentProvenance(
  secret: string,
  provider: string,
  threadId: string,
  reply: string,
  modelName = "",
  issuedAt = Date.now(),
): AgentProvenance {
  const cleanModelName = modelName.trim().slice(0, 120)
  const signature = createHmac("sha256", secret)
    .update(signedPayload(provider, threadId, reply, cleanModelName, issuedAt))
    .digest("hex")
  return { provider, modelName: cleanModelName, issuedAt, signature }
}

/** Verify the provider, thread, and exact message body against the server signature. */
export function verifyAgentProvenance(
  secret: string,
  threadId: string,
  reply: string,
  value: unknown,
): value is AgentProvenance {
  if (!secret || !value || typeof value !== "object") return false
  const proof = value as Partial<AgentProvenance>
  if (
    typeof proof.provider !== "string" || !proof.provider ||
    typeof proof.modelName !== "string" ||
    typeof proof.issuedAt !== "number" || !Number.isSafeInteger(proof.issuedAt) ||
    typeof proof.signature !== "string" || !/^[a-f0-9]{64}$/i.test(proof.signature)
  ) return false
  const expected = createHmac("sha256", secret)
    .update(signedPayload(proof.provider, threadId, reply, proof.modelName, proof.issuedAt))
    .digest()
  const supplied = Buffer.from(proof.signature, "hex")
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}
