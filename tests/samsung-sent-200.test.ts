import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { samsungSentPayloads } from "../lib/crm/samsung-sent-archive.ts"
import { handleCrmIncomingWebhook } from "../lib/crm/incoming-webhook-handler.ts"

const LINE = "19342081400"
const sentAt = Date.parse("2026-12-11T20:04:55-05:00")

test("§200 Samsung sent: solo salientes 1-a-1, hora original, dedupe", () => {
  const rows = [
    { messageId: "content://sms/215", direction: "outbound", address: "+15165550101", participants: ["+19342081400", "+15165550101"], body: "Receipt", kind: "sms", timestampMs: sentAt },
    { messageId: "content://sms/215", direction: "outbound", address: "+15165550101", participants: ["+19342081400", "+15165550101"], body: "Receipt", kind: "sms", timestampMs: sentAt },
    { messageId: "content://mms/9", direction: "inbound", address: "+15165550101", participants: ["+19342081400"], body: "hi", kind: "rcs", timestampMs: sentAt },
    { messageId: "content://sms/216", direction: "outbound", address: "+15165550102", participants: ["+19342081400", "+15165550102", "+15165550103"], body: "group", kind: "sms", timestampMs: sentAt },
    { messageId: "content://sms/217", direction: "outbound", address: "+19342081400", body: "self", kind: "sms", timestampMs: sentAt },
    { messageId: "content://sms/218", direction: "outbound", address: "+15165550104", body: "  ", kind: "sms", timestampMs: sentAt },
  ]
  const out = samsungSentPayloads(rows, LINE)
  assert.equal(out.length, 1)
  assert.equal(out[0].externalMessageId, "samsung:content://sms/215")
  assert.equal(out[0].occurredAt, new Date(sentAt).toISOString())
  assert.equal(out[0].to, "15165550101")
})

const secret = "synthetic-webhook-secret-with-at-least-32-characters"
const nowMs = sentAt + 2 * 60 * 1000 // el poller baja 2 min después
const accountMap = JSON.stringify({ [LINE]: { userId: "22222222-2222-4222-8222-222222222222", lane: "transport" } })
function mockDb(pending: unknown[] = []) {
  const state: { inserted: any[]; updated: any[] } = { inserted: [], updated: [] }
  const db = {
    from(table: string) {
      const q: any = {
        select() { return q }, eq() { return q }, in() { return q },
        gte() { return q }, limit() { return q }, not() { return q },
        maybeSingle: async () => ({ data: null, error: null }),
        single: async () => ({ data: { id: "row-1" }, error: null }),
        insert(row: any) { if (table === "crm_messages") state.inserted.push(row); return q },
        update(row: any) { state.updated.push(row); return q },
        then(resolve: any) {
          resolve({ data: table === "crm_messages" ? pending : [], error: null })
        },
      }
      return q
    },
  }
  return { db, state }
}
const signed = (data: unknown) => {
  const raw = JSON.stringify(data)
  const ts = String(Math.floor(nowMs / 1000))
  const sig = "sha256=" + createHmac("sha256", secret).update(ts + ".").update(raw).digest("hex")
  return new Request("https://unit.test/api/crm/incoming", {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-timestamp": ts, "x-webhook-signature": sig },
    body: raw,
  })
}
const payload = {
  providerAccountId: LINE, externalMessageId: "samsung:content://sms/215",
  direction: "outbound", channel: "SMS", from: LINE, to: "15165550101",
  body: "Receipt", occurredAt: new Date(sentAt).toISOString(),
}

test("§200 puerta CRM archiva saliente manual con hora original, sin alerta", async () => {
  const { db, state } = mockDb()
  const res = await handleCrmIncomingWebhook(signed(payload), {
    secret, accountMap, createAdminClient: () => db, nowMs,
    notify: async () => { throw new Error("must not alert") },
  })
  assert.equal(res.status, 200)
  assert.equal(state.inserted.length, 1)
  assert.equal(state.inserted[0].created_at, new Date(sentAt).toISOString())
  assert.equal(state.inserted[0].sent_at, new Date(sentAt).toISOString())
  assert.equal(state.inserted[0].send_via, "phone_manual")
})

test("§200 hora original inválida falla cerrado; dedupe outbox por hora original", async () => {
  const bad = mockDb()
  const resBad = await handleCrmIncomingWebhook(signed({ ...payload, occurredAt: "ayer" }), {
    secret, accountMap, createAdminClient: () => bad.db, nowMs,
  })
  assert.equal(resBad.status, 400)
  assert.equal(bad.state.inserted.length, 0)

  // El mismo texto ya salió aprobado desde la app a la hora original:
  // se enlaza, no se duplica, aunque la bajada llegue 2 min después.
  const link = mockDb([{ id: "outbox-1", created_at: new Date(sentAt - 60_000).toISOString() }])
  const resLink = await handleCrmIncomingWebhook(signed(payload), {
    secret, accountMap, createAdminClient: () => link.db, nowMs,
  })
  assert.equal(resLink.body.linkedExisting, true)
  assert.equal(link.state.inserted.length, 0)
  assert.equal(link.state.updated.filter((u: any) => u.ext_id).length, 1)
})
