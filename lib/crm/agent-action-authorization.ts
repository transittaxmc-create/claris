import { validWritePath } from "@/lib/crm/agent-actions"

export type OwnerActionApproval = {
  agentId: string
  target: string
}

/**
 * Only an exact command in the final owner-authored message of this request
 * can authorize a code write. This is deliberately narrow: no prose inference,
 * no assistant messages, no client-supplied approval booleans, no wildcards.
 *
 * Required line:
 * AUTORIZO AGENTE deepseek PARA github_write_file EN lib/example.ts
 */
export function parseOwnerActionApprovals(
  lastUserMessage: string,
  expectedAgentId: string,
): OwnerActionApproval[] {
  const approvals: OwnerActionApproval[] = []
  const seen = new Set<string>()
  for (const line of String(lastUserMessage || "").split(/\r?\n/)) {
    const match = line.trim().match(
      /^AUTORIZO AGENTE ([a-z0-9-]+) PARA github_write_file EN ([A-Za-z0-9_./-]+)$/i,
    )
    if (!match) continue
    const agentId = match[1].toLowerCase()
    const target = match[2]
    if (agentId !== expectedAgentId || !validWritePath(target)) continue
    if (seen.has(target)) continue
    seen.add(target)
    approvals.push({ agentId, target })
  }
  return approvals
}
