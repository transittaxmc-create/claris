import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { readFileSync } from "node:fs"
import { isConversationMsg, msgViewKey } from "../lib/crm/classify-inbound.ts"
import { translateInfiniReachPayload, handleInfiniReachWebhook } from "../lib/crm/infinireach-webhook.ts"

const secret = "synthetic-webhook-secret-with-at-least-32-characters"
const accountMap = JSON.stringify({ "19342081400": { userId: "22222222-2222-4222-8222-222222222222", lane: "transport" } })

test("§161 outbound conversation record is visible in its lane; campaign stays out", () => {
  const echo = { lane: "wa_personal", fn: "taxes", direction: "outbound", campaignRef: "" }
  assert.equal(isConversationMsg(echo), true)
  assert.equal(msgViewKey(echo), "taxes")
  assert.equal(isConversationMsg({ ...echo, campaignRef: "camp-1" }), false)
  assert.equal(msgViewKey({ lane: "sms_transport", fn: "transport", direction: "outbound" }), "sms")
})

test("§161 client file resolves by recipient on outbound, never by Miguel", () => {
  const info = readFileSync(new URL("../lib/crm/message-info.ts", import.meta.url), "utf8")
  assert.match(info, /outbound[\s\S]*toPhone/)
})

test("§161 InfiniReach message.sent translates as outbound", () => {
  const t = translateInfiniReachPayload({
    event: "message.sent",
    data: { messageId: "ir-out-1", direction: "out", from: "+19342081400", to: "+15165550101", body: "Confirmed" },
  })
  assert.equal(t.kind, "message")
  if (t.kind === "message") {
    assert.equal(t.message.direction, "outbound")
    assert.equal(t.message.providerAccountId, "19342081400")
  }
  // Older documented shape without text: captured, never filed empty.
  const bare = translateInfiniReachPayload({
    event: "message.sent",
    data: { messageId: "ir-out-2", to: "+15165550101", status: "sent" },
  })
  assert.equal(bare.kind, "unrecognized")
})

function mockDb(pending: unknown[] = []) {
  const state: { inserted: any[] } = { inserted: [] }
  const db = {
    from(table: string) {
      const q: any = {
        _table: table,
        select() { return q }, eq() { return q }, in() { return q },
        gte() { return q }, limit() { return q }, not() { return q },
        maybeSingle: async () => ({ data: null, error: null }),
        single: async () => ({ data: { id: "row-1" }, error: null }),
        insert(row: any) { state.inserted.push(row); return q },
        update() { return q },
        then(resolve: any) {
          const data = table === "crm_messages" && pending.length ? pending : []
          resolve({ data, error: null })
        },
      }
      return q
    },
  }
  return { db, state }
}

const irRequest = (data: unknown) => {
  const raw = JSON.stringify(data)
  const hex = createHmac("sha256", secret).update(raw).digest("hex")
  return new Request("https://unit.test/api/crm/incoming/infinireach", {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": hex },
    body: raw,
  })
}

test("§161 manual SMS sent files an outbound record, no self-alert", async () => {
  const { db, state } = mockDb()
  const res = await handleInfiniReachWebhook(irRequest({
    event: "message.sent",
    data: { messageId: "ir-out-3", direction: "out", from: "+19342081400", to: "+15165550101", body: "See you tomorrow" },
  }), { secret, accountMap, createAdminClient: () => db, notify: async () => { throw new Error("must not alert") } })
  assert.equal(res.status, 200)
  assert.equal(state.inserted.length, 1)
  assert.equal(state.inserted[0].direction, "outbound")
  assert.equal(state.inserted[0].status, "sent")
  assert.equal(state.inserted[0].to_phone, "15165550101")
})

test("§161 wiring: media failure keeps the record; provider sends document from taxes lane", () => {
  const zap = readFileSync(new URL("../app/api/crm/incoming/zapclaw/route.ts", import.meta.url), "utf8")
  assert.match(zap, /storage_status: "failed"/)
  assert.match(zap, /contact_saved_name/)
  const provider = readFileSync(new URL("../app/api/crm/send/provider/route.ts", import.meta.url), "utf8")
  assert.match(provider, /wa_personal/)
  assert.match(provider, /\/api\/v1\/send\/media/)
  const mensajes = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  assert.match(mensajes, /contactPhoneOf/)
})
