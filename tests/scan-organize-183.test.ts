import { test } from "node:test"
import assert from "node:assert/strict"
import { organizePages, detectPageNo } from "../lib/crm/scan-organize.ts"
test("§183 ordena por página y avisa faltante/duplicado", () => {
  const r = organizePages([
    { name: "page-3.jpg", size: 300, mime: "image/jpeg" },
    { name: "page-1.jpg", size: 100, mime: "image/jpeg" },
    { name: "page-1b.jpg", size: 100, mime: "image/jpeg" },
  ])
  assert.equal(detectPageNo("page-3.jpg"), 3)
  assert.ok(r.warnings.some((w) => /Missing page 2/.test(w)))
  assert.ok(r.warnings.some((w) => /duplicate/i.test(w)))
})
test("§183 orden incierto no se inventa", () => {
  const r = organizePages([{ name: "a.jpg", size: 1, mime: "image/jpeg" }, { name: "b.jpg", size: 2, mime: "image/jpeg" }])
  assert.deepEqual(r.ordered.map((p) => p.name), ["a.jpg", "b.jpg"])
})
