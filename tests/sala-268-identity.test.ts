import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { SALA_AGENT_IDENTITIES, salaIdentityPrompt, identityPromptFor } from "../lib/crm/agent-identity.ts"

// §268 (Miguel, 2026-12-15): Groq y Cohere firmaron «Aquí Claude» en la
// Sala cuando Miguel escribió «Si cloude». Causa: sus prompts decían
// «one of the free models in the package» sin identidad fuerte ni
// prohibición de firmar como otro agente. La identidad va para TODOS.

test("§268 los 21 agentes tienen identidad propia nombre+proveedor", () => {
  const ids = Object.keys(SALA_AGENT_IDENTITIES)
  assert.equal(ids.length, 22) // §278 Ollama
  assert.equal(SALA_AGENT_IDENTITIES.groq.name, "Groq")
  assert.equal(SALA_AGENT_IDENTITIES.cohere.name, "Cohere")
  assert.equal(SALA_AGENT_IDENTITIES.anthropic.name, "Claude")
  assert.match(SALA_AGENT_IDENTITIES.anthropic.provider, /Anthropic/)
  assert.equal(SALA_AGENT_IDENTITIES.muse.name, "Amani")
})

test("§268 Groq y Cohere: identidad fuerte, nunca firmar como Claude ni otro", () => {
  for (const [id, name] of [["groq", "Groq"], ["cohere", "Cohere"]] as const) {
    const p = salaIdentityPrompt(id)
    assert.match(p, new RegExp(`You are ${name}\\b`))
    assert.match(p, /never sign/i)
    assert.match(p, /does not make you/i)
    assert.match(p, /Claude/)
    assert.doesNotMatch(p, new RegExp(`You are Claude`))
  }
  // Claude sí es Claude.
  assert.match(salaIdentityPrompt("anthropic"), /You are Claude\b/)
})

test("§268 cada agente firma solo como sí mismo", () => {
  for (const [id, ident] of Object.entries(SALA_AGENT_IDENTITIES)) {
    const p = salaIdentityPrompt(id)
    assert.ok(p.includes(`You are ${ident.name}`), id)
    assert.match(p, /never sign/i, id)
  }
  const custom = identityPromptFor("Mi Agente", "custom provider")
  assert.match(custom, /You are Mi Agente\b/)
  assert.match(custom, /never sign/i)
})

test("§268 la ruta adjunta la identidad a cada agente de la Sala", () => {
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.match(route, /salaIdentityPrompt\(String\(provider\)\)/)
  assert.match(route, /salaIdentityPrompt\("gemini"\)/)
  assert.match(route, /identityPromptFor\(agent\.name/)
  // Groq/Cohere ya no nacen como «one of the free models».
  assert.doesNotMatch(route, /You are one of the free models in Miguel's Groq package/)
  assert.doesNotMatch(route, /You are one of the Command models in Miguel's Cohere/)
  assert.match(route, /You are Groq,/)
  assert.match(route, /You are Cohere,/)
})
