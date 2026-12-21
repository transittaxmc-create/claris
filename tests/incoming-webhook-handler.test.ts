import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { handleCrmIncomingWebhook } from "../lib/crm/incoming-webhook-handler.ts"

const secret = "synthetic-webhook-secret-with-at-least-32-characters"
const nowMs = 1_800_000_000_000
const nowIso = new Date(nowMs).toISOString()
const timestamp = String(Math.floor(nowMs / 1000))
const ownerTax = "11111111-1111-4111-8111-111111111111"
const ownerTransport = "22222222-2222-4222-8222-222222222222"
const accountMap = JSON.stringify({
  "synthetic-tax-phone": { userId: ownerTax, lane: "tax" },
  "synthetic-transport-phone": { userId: ownerTransport, lane: "transport" },
})
const payload = (overrides: Record<string, unknown> = {}) => ({
  providerAccountId: "synthetic-transport-phone",
  externalMessageId: "synthetic-event-001",
  from: "+1 (555) 000-0001",
  fromName: "Synthetic Passenger",
  body: "Please pick me up tomorrow at JFK",
  channel: "SMS",
  user_id: ownerTax, // untrusted and intentionally conflicts with the configured owner
  ...overrides,
})
const signedRequest = (data: Record<string, unknown> = payload(), opts: { secret?: string; timestamp?: string; raw?: string } = {}) => {
  const raw = opts.raw ?? JSON.stringify(data)
  const ts = opts.timestamp ?? timestamp
  const key = opts.secret ?? secret
  const signature = "sha256=" + createHmac("sha256", key).update(ts + ".").update(raw).digest("hex")
  return new Request("https://unit.test/api/crm/incoming", {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-timestamp": ts, "x-webhook-signature": signature },
    body: raw,
  })
}
function mockDb(options: {
  schemaError?: boolean
  existing?: boolean
  existingError?: boolean
  insertError?: { code?: string } | null
  clients?: Array<{ id: string; phone: string }>
  clientsError?: boolean
} = {}) {
  const state: { inserted: any[]; otherInserted: any[]; queries: string[] } = { inserted: [], otherInserted: [], queries: [] }
  const db = {
    from(table: string) {
      let inserted = false
      const query: any = {
        select(columns: string) { state.queries.push(table + ":select:" + columns); return query },
        eq(key: string, value: unknown) { state.queries.push(table + ":eq:" + key + "=" + String(value)); return query },
        not(key: string, op: string, value: unknown) { state.queries.push(table + ":not:" + key); return query },
        update(row: any) { state.otherInserted.push({ table, row, update: true }); return query },
        is(_k: string, _v: unknown) { return query },
        or(_v: string) { return query },
        in(_k: string, _v: unknown) { return query },
        gte(_k: string, _v: unknown) { return query },
        order(_k: string, _o?: unknown) { return query },
        limit(_n: number) { return query },
        maybeSingle() {
          return Promise.resolve({
            data: options.existing ? { id: "already-there" } : null,
            error: options.existingError ? { code: "XX" } : null,
          })
        },
        insert(row: any) { inserted = true; if (table === "crm_messages") state.inserted.push(row); else state.otherInserted.push({ table, row }); return query },
        single() { return Promise.resolve({ data: { id: "new-id" }, error: options.insertError ?? null }) },
        then(resolve: (value: unknown) => void) {
          if (table === "crm_reservations") {
            resolve({ data: [], error: null })
          } else if (table === "crm_clients") {
            resolve({ data: options.clientsError ? null : (options.clients ?? []), error: options.clientsError ? { code: "XX" } : null })
          } else {
            resolve({ data: [{ id: "row" }], error: options.schemaError ? { code: "42703" } : null })
          }
        },
      }
      void inserted
      return query
    },
  }
  return { db, state }
}
const run = (request: Request, createAdminClient: () => any, extra: Record<string, unknown> = {}, map = accountMap) =>
  handleCrmIncomingWebhook(request, { secret, accountMap: map, createAdminClient, nowMs, ...extra })

test("rejects invalid HMAC before touching the admin client", async () => {
  let touched = false
  const req = new Request("https://unit.test", { method: "POST", body: JSON.stringify(payload()) })
  const result = await run(req, () => { touched = true; return null })
  assert.equal(result.status, 401)
  assert.equal(touched, false)
})
test("rejects an unconfigured provider account", async () => {
  const result = await run(signedRequest(payload({ providerAccountId: "unknown" })), () => { throw Error("must not connect") })
  assert.equal(result.status, 403)
})
test("rejects missing provider message identity", async () => {
  const result = await run(signedRequest(payload({ externalMessageId: "" })), () => { throw Error("must not connect") })
  assert.equal(result.status, 400)
})
test("rejects non-string channel values before database access", async () => {
  const result = await run(signedRequest(payload({ channel: 42 })), () => { throw Error("must not connect") })
  assert.equal(result.status, 400)
})
test("returns a controlled error when the idempotency lookup fails", async () => {
  const mock = mockDb({ existingError: true })
  const result = await run(signedRequest(), () => mock.db)
  assert.equal(result.status, 502)
  assert.equal(mock.state.inserted.length, 0)
})
test("returns 503 when the server-only admin writer is unavailable", async () => {
  const result = await run(signedRequest(), () => null)
  assert.equal(result.status, 503)
})
test("fails closed on missing schema and never attempts INSERT", async () => {
  const mock = mockDb({ schemaError: true })
  const result = await run(signedRequest(), () => mock.db)
  assert.equal(result.status, 409)
  assert.equal(mock.state.inserted.length, 0)
})
test("returns duplicate without INSERT when the event already exists", async () => {
  const mock = mockDb({ existing: true })
  const result = await run(signedRequest(), () => mock.db)
  assert.deepEqual(result.body, { ok: true, duplicate: true })
  assert.equal(mock.state.inserted.length, 0)
})
test("files an SMS with the app's own lane vocabulary, links the client file and ignores payload user_id", async () => {
  const mock = mockDb({ clients: [{ id: "client-1", phone: "+1 (555) 000-0001" }, { id: "client-2", phone: "999" }] })
  const result = await run(signedRequest(), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  assert.equal(result.body.isOrder, true)
  assert.equal(result.body.alert, "not_configured")
  assert.equal(result.body.reservationAction, "create")
  assert.ok(result.body.reservationId)
  // §287: la reservacion nace en el servidor, visible Requested.
  const resInsert = mock.state.otherInserted.find((x: any) => x.table === "crm_reservations")
  assert.ok(resInsert)
  assert.equal(resInsert.row.status, "Requested")
  assert.equal(resInsert.row.passenger_phone, "15550000001")
  assert.equal(mock.state.inserted.length, 1)
  assert.deepEqual(mock.state.inserted[0], {
    user_id: ownerTransport,
    client_id: "client-1",
    reservation_id: "new-id",
    lane: "sms_transport",
    fn: "transport",
    direction: "inbound",
    channel: "SMS",
    ext_source: "crm_webhook",
    ext_id: "synthetic-event-001",
    from_phone: "15550000001",
    from_name: "Synthetic Passenger",
    to_phone: "",
    body: "Please pick me up tomorrow at JFK",
    draft_reply: mock.state.inserted[0].draft_reply,
    approved_reply: "",
    status: "pending",
    send_state: "",
    send_error: "",
    send_via: "",
    sent_at: null,
    needs_follow_up: true,
    provider_status: "received",
    provider_status_at: nowIso,
    media: [],
    created_at: nowIso,
    updated_at: nowIso,
  })
  assert.equal(mock.state.inserted[0].user_id === ownerTax, false)
  assert.ok(mock.state.inserted[0].draft_reply.length > 10, "sugerencia guardada en el servidor")
  assert.match(mock.state.inserted[0].draft_reply, /Miguel/)
  // Idempotency is checked on the identity pair the live table really has.
  assert.ok(mock.state.queries.some((q) => q === "crm_messages:eq:ext_source=crm_webhook"))
  assert.ok(mock.state.queries.some((q) => q === "crm_messages:eq:ext_id=synthetic-event-001"))
})
test("files a WhatsApp message under the WhatsApp Business lane", async () => {
  const mock = mockDb()
  const result = await run(signedRequest(payload({ channel: "WhatsApp" })), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(mock.state.inserted[0].lane, "wa_business_transport")
  assert.equal(mock.state.inserted[0].channel, "WhatsApp")
})
test("maps a Tax account to the Tax owner, fn and personal lane, independently of Transport", async () => {
  const mock = mockDb()
  const result = await run(signedRequest(payload({ providerAccountId: "synthetic-tax-phone" })), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(mock.state.inserted[0].user_id, ownerTax)
  assert.equal(mock.state.inserted[0].fn, "taxes")
  assert.equal(mock.state.inserted[0].lane, "wa_personal")
})
test("a failing client lookup never blocks the message", async () => {
  const mock = mockDb({ clientsError: true })
  const result = await run(signedRequest(), () => mock.db)
  assert.equal(result.status, 200)
  assert.equal(mock.state.inserted[0].client_id, null)
})
test("fires the instant alert once, after the row is filed", async () => {
  const mock = mockDb()
  const seen: any[] = []
  const result = await run(signedRequest(), () => mock.db, {
    notify: async (n: any) => { seen.push(n); return { sent: 1 } },
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.alert, "sent")
  assert.equal(seen.length, 1)
  assert.equal(seen[0].userId, ownerTransport)
  assert.equal(seen[0].messageId, "new-id")
  assert.equal(seen[0].fromPhone, "15550000001")
  assert.equal(seen[0].isOrder, true)
})
test("a failed alert is reported but never unmakes the filed message", async () => {
  const mock = mockDb()
  const result = await run(signedRequest(), () => mock.db, {
    notify: async () => { throw new Error("push down") },
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  assert.equal(result.body.alert, "failed")
  assert.equal(mock.state.inserted.length, 1)
})
test("no alert fires for a duplicate", async () => {
  const mock = mockDb({ existing: true })
  let calls = 0
  const result = await run(signedRequest(), () => mock.db, {
    notify: async () => { calls += 1; return { sent: 1 } },
  })
  assert.deepEqual(result.body, { ok: true, duplicate: true })
  assert.equal(calls, 0)
})
test("treats unique-key race collisions as idempotent duplicates", async () => {
  const mock = mockDb({ insertError: { code: "23505" } })
  const result = await run(signedRequest(), () => mock.db)
  assert.deepEqual(result.body, { ok: true, duplicate: true })
})
test("returns a controlled error for other database insert failures", async () => {
  const mock = mockDb({ insertError: { code: "XX" } })
  const result = await run(signedRequest(), () => mock.db)
  assert.equal(result.status, 502)
})
