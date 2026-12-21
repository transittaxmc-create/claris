import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { handleInfiniReachWebhook } from "../lib/crm/infinireach-webhook.ts"

const secret = "synthetic-webhook-secret-with-at-least-32-characters"
const nowMs = 1_800_000_000_000
const ownerTransport = "22222222-2222-4222-8222-222222222222"
const accountMap = JSON.stringify({
  "19342081400": { userId: ownerTransport, lane: "transport" },
})
/** The envelope shape documented at help.infinireach.io/api. */
const envelope = (dataOverrides: Record<string, unknown> = {}) => ({
  event: "message.inbound",
  timestamp: "2024-10-25T10:30:00Z",
  data: {
    messageId: "ir-msg-001",
    direction: "inbound",
    from: "+15550001111",
    to: "+19342081400",
    body: "Hello! I need support",
    deviceId: "device-123",
    timestamp: "2024-10-25T10:30:00Z",
    status: "delivered",
    ...dataOverrides,
  },
})
/** The flat shape documented in InfiniReach's GoHighLevel guide. */
const flat = {
  event: "message.received",
  deviceId: "dev_abc123",
  messageId: "msg_xyz789",
  from: "+15550002222",
  to: "+19342081400",
  body: "Hello from customer",
  timestamp: "2024-10-25T10:30:00Z",
  status: "delivered",
}
const irRequest = (
  data: unknown,
  opts: { secret?: string; header?: string; prefix?: boolean; raw?: string; signOver?: string } = {},
) => {
  const raw = opts.raw ?? JSON.stringify(data)
  const hex = createHmac("sha256", opts.secret ?? secret).update(opts.signOver ?? raw).digest("hex")
  const value = opts.prefix ? "sha256=" + hex : hex
  const header = opts.header ?? "x-infini-reach-signature"
  return new Request("https://unit.test/api/crm/incoming/infinireach", {
    method: "POST",
    headers: { "content-type": "application/json", [header]: value },
    body: raw,
  })
}
function mockDb(options: {
  schemaError?: boolean
  existing?: boolean
  insertError?: { code?: string } | null
  clients?: Array<{ id: string; phone: string }>
} = {}) {
  const state: { inserted: any[]; queries: string[] } = { inserted: [], queries: [] }
  const db = {
    from(table: string) {
      const query: any = {
        select(columns: string) { state.queries.push(table + ":select:" + columns); return query },
        eq(key: string, value: unknown) { state.queries.push(table + ":eq:" + key + "=" + String(value)); return query },
        not(key: string, op: string, value: unknown) { state.queries.push(table + ":not:" + key); return query },
        limit(_n: number) { return query },
        order(_k: string, _o?: unknown) { return query },
        update(_row: any) { return query },
        is(_k: string, _v: unknown) { return query },
        or(_v: string) { return query },
        maybeSingle() {
          return Promise.resolve({ data: options.existing ? { id: "already-there" } : null, error: null })
        },
        insert(row: any) { if (table === "crm_messages") state.inserted.push(row); return query },
        single() { return Promise.resolve({ data: { id: "new-id" }, error: options.insertError ?? null }) },
        then(resolve: (value: unknown) => void) {
          if (table === "crm_reservations") {
            resolve({ data: [], error: null })
          } else if (table === "crm_clients") {
            resolve({ data: options.clients ?? [], error: null })
          } else {
            resolve({ data: [{ id: "row" }], error: options.schemaError ? { code: "42703" } : null })
          }
        },
      }
      return query
    },
  }
  return { db, state }
}
const run = (request: Request, createAdminClient: () => any, extra: Record<string, unknown> = {}) =>
  handleInfiniReachWebhook(request, { secret, accountMap, createAdminClient, nowMs, ...extra })

test("files a documented envelope payload signed over the raw body", async () => {
  const mock = mockDb()
  const result = await run(irRequest(envelope()), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  assert.equal(result.body.duplicate, false)
  assert.equal(mock.state.inserted.length, 1)
  const row = mock.state.inserted[0]
  assert.equal(row.user_id, ownerTransport)
  assert.equal(row.lane, "sms_transport")
  assert.equal(row.fn, "transport")
  assert.equal(row.channel, "SMS")
  assert.equal(row.direction, "inbound")
  assert.equal(row.ext_source, "crm_webhook")
  assert.equal(row.ext_id, "ir-msg-001")
  assert.equal(row.from_phone, "15550001111")
  assert.equal(row.to_phone, "19342081400")
  assert.equal(row.body, "Hello! I need support")
  assert.equal(row.status, "pending")
})

test("accepts the signature in X-Webhook-Signature with a sha256= prefix", async () => {
  const mock = mockDb()
  const result = await run(irRequest(envelope(), { header: "x-webhook-signature", prefix: true }), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(mock.state.inserted.length, 1)
})

test("accepts a signature computed over JSON.stringify(payload), the automation-docs form", async () => {
  const data = envelope()
  const pretty = JSON.stringify(data, null, 2)
  const mock = mockDb()
  const result = await run(irRequest(data, { raw: pretty, signOver: JSON.stringify(data) }), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(mock.state.inserted.length, 1)
})

test("rejects an invalid signature before touching the admin client", async () => {
  let touched = false
  const result = await run(irRequest(envelope(), { secret: "a-different-secret-that-is-long-enough-1234" }), () => {
    touched = true
    return null
  })
  assert.equal(result.status, 401)
  assert.equal(touched, false)
})

test("rejects a missing signature", async () => {
  const req = new Request("https://unit.test/api/crm/incoming/infinireach", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(envelope()),
  })
  const result = await run(req, () => { throw Error("must not connect") })
  assert.equal(result.status, 401)
})

test("files the flat documented shape", async () => {
  const mock = mockDb()
  const result = await run(irRequest(flat), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(mock.state.inserted.length, 1)
  assert.equal(mock.state.inserted[0].ext_id, "msg_xyz789")
  assert.equal(mock.state.inserted[0].from_phone, "15550002222")
  assert.equal(mock.state.inserted[0].channel, "SMS")
})

test("falls back to the route's account id when the payload carries no recipient", async () => {
  const data = envelope()
  delete (data.data as Record<string, unknown>).to
  const mock = mockDb()
  const result = await run(irRequest(data), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(mock.state.inserted.length, 1)
  assert.equal(mock.state.inserted[0].user_id, ownerTransport)
})

test("a duplicate delivery returns duplicate without a second INSERT", async () => {
  const mock = mockDb({ existing: true })
  const result = await run(irRequest(envelope()), () => mock.db)
  assert.deepEqual(result.body, { ok: true, duplicate: true })
  assert.equal(mock.state.inserted.length, 0)
})

test("a signed non-inbound event is acked and ignored, nothing filed", async () => {
  let touched = false
  const result = await run(irRequest({ event: "message.delivered", data: { messageId: "ir-msg-001" } }), () => {
    touched = true
    return null
  })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true, ignored: true, event: "message.delivered" })
  assert.equal(touched, false)
})

test("a signed payload with unrecognized fields is captured, acked 200 and never filed", async () => {
  const captured: string[] = []
  let touched = false
  const weird = { event: "message.inbound", data: { somethingElse: true } }
  const result = await run(irRequest(weird), () => { touched = true; return null }, {
    capture: (raw: string) => { captured.push(raw) },
  })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true, captured: true })
  assert.equal(touched, false)
  assert.equal(captured.length, 1)
  assert.equal(captured[0], JSON.stringify(weird))
})

test("returns 400 for a signed body that is not JSON", async () => {
  const raw = "this is not json"
  const result = await run(irRequest(null, { raw }), () => { throw Error("must not connect") })
  assert.equal(result.status, 400)
})

test("the instant alert fires once with the filed message identity", async () => {
  const mock = mockDb()
  const seen: any[] = []
  const result = await run(irRequest(envelope()), () => mock.db, {
    notify: async (n: any) => { seen.push(n); return { sent: 1 } },
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.alert, "sent")
  assert.equal(seen.length, 1)
  assert.equal(seen[0].userId, ownerTransport)
  assert.equal(seen[0].channel, "SMS")
  assert.equal(seen[0].fromPhone, "15550001111")
})
