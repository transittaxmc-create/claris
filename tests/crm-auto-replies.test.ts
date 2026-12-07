import assert from "node:assert/strict"
import test from "node:test"
import { autoReplyText, matchAutoReply } from "../lib/crm/auto-replies.ts"

test("a customer question fills a reply and never sends", () => {
  assert.equal(matchAutoReply("Where are you?"), "where")
  assert.equal(matchAutoReply("Please cancel this trip."), "cancel")
  assert.equal(matchAutoReply("How much is the ride?"), "price")
  const text = autoReplyText(undefined, "where", "en", { name: "Sample" })
  assert.equal(text, "Hi Sample, I'm on my way. — Miguel")
  const custom = autoReplyText({ where: { en: "Hi {name}, I am close. — Miguel" } }, "where", "en", { name: "Sample" })
  assert.equal(custom, "Hi Sample, I am close. — Miguel")
  const driver = autoReplyText(undefined, "driver", "en", { name: "Sample", vehicle: "2025 Toyota Grand Highlander", plate: ", plate T147936C" })
  assert.match(driver, /Island City Transit/)
  assert.match(driver, /T147936C/)
})
