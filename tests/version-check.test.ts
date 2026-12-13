import assert from "node:assert/strict"
import { test } from "node:test"
import { compareVersion } from "../lib/version-check.ts"

test("same commit is always the same version", () => {
  assert.equal(compareVersion({ sha: "abc", builtAt: null }, { sha: "abc", builtAt: null }), "same")
})

test("a verified older build is flagged as older", () => {
  assert.equal(
    compareVersion(
      { sha: "old", builtAt: "2026-12-11T10:00:00.000Z" },
      { sha: "prod", builtAt: "2026-12-12T10:00:00.000Z" },
    ),
    "older",
  )
})

test("a verified newer preview is not flagged as an old copy", () => {
  assert.equal(
    compareVersion(
      { sha: "preview", builtAt: "2026-12-13T10:00:00.000Z" },
      { sha: "prod", builtAt: "2026-12-12T10:00:00.000Z" },
    ),
    "newer",
  )
})

test("missing build metadata is unknown, never a false stale warning", () => {
  assert.equal(compareVersion({ sha: "current", builtAt: null }, { sha: "prod", builtAt: "2026-12-12T10:00:00.000Z" }), "unknown")
  assert.equal(compareVersion({ sha: "old", builtAt: "2026-12-11T10:00:00.000Z" }, { sha: "prod", builtAt: null }), "unknown")
  assert.equal(compareVersion({ sha: "current", builtAt: "not-a-date" }, { sha: "prod", builtAt: "2026-12-12T10:00:00.000Z" }), "unknown")
})

test("missing commit identity is unknown", () => {
  assert.equal(compareVersion({ sha: null, builtAt: "2026-12-11T10:00:00.000Z" }, { sha: "prod", builtAt: "2026-12-12T10:00:00.000Z" }), "unknown")
})
