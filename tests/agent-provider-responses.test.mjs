import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync("app/api/ai-chat/route.ts", "utf8")

function section(name, nextName) {
  const start = source.indexOf(`async function ${name}(`)
  assert.notEqual(start, -1, `${name} exists`)
  const end = source.indexOf(`async function ${nextName}(`, start + 1)
  return source.slice(start, end === -1 ? source.length : end)
}

test("Anthropic keeps its abort timer alive until response body parsing finishes", () => {
  const body = section("answerWithAnthropic", "answerWithOpenAICompatible")
  assert.ok(body.indexOf("await response.json()") < body.indexOf("clearTimeout(timer)\n  const reply"))
  assert.match(body, /await response\.text\(\)\s*clearTimeout\(timer\)/)
  assert.doesNotMatch(body, /finally\s*\{\s*clearTimeout\(timer\)/)
})

test("OpenAI-compatible agents keep their abort timer alive through body parsing", () => {
  const body = section("answerWithOpenAICompatible", "answerWithOpenRouter")
  assert.ok(body.indexOf("await response.json()") < body.indexOf("clearTimeout(timer)\n  const reply"))
  assert.match(body, /await response\.text\(\)\s*clearTimeout\(timer\)/)
  assert.doesNotMatch(body, /finally\s*\{\s*clearTimeout\(timer\)/)
})

for (const [name, next] of [
  ["answerWithOpenRouter", "answerWithFreePackage"],
  ["answerWithFreePackage", "answerWithCohere"],
  ["answerWithCohere", "answerWithAntigravity"],
]) {
  test(`${name} keeps per-model timeout active while reading provider body`, () => {
    const body = section(name, next)
    const parse = body.indexOf("await response.json()")
    const clear = body.indexOf("clearTimeout(timer)", parse)
    const okBranch = body.indexOf("if (!response.ok)")
    assert.ok(okBranch >= 0 && parse > okBranch)
    assert.ok(clear > parse)
    assert.ok(body.indexOf("clearTimeout(timer)", body.indexOf("catch")) >= 0)
  })
}

test("direct providers never turn empty text into a successful placeholder answer", () => {
  const anthropic = section("answerWithAnthropic", "answerWithOpenAICompatible")
  const openai = section("answerWithOpenAICompatible", "answerWithOpenRouter")
  assert.match(anthropic, /if \(!reply\.trim\(\)\)[\s\S]*?status: 502/)
  assert.match(openai, /typeof reply !== "string" \|\| !reply\.trim\(\)[\s\S]*?status: 502/)
  assert.doesNotMatch(anthropic + openai, /Could not generate a response/)
})
