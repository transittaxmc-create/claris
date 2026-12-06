import test from "node:test"
import assert from "node:assert/strict"
import { handleCrmIncomingWebhook } from "../lib/crm/incoming-webhook-handler.ts"

test("retired generic inbound handler performs no database write or push notification", async () => {
  let adminCalls = 0
  let notifyCalls = 0
  const result = await handleCrmIncomingWebhook(
    new Request("https://unit.test/api/crm/incoming", {
      method: "POST",
      body: JSON.stringify({ providerAccountId: "synthetic", messageId: "synthetic-event" }),
    }),
    {
      secret: "synthetic-secret",
      accountMap: "{}",
      createAdminClient: () => { adminCalls += 1; return null },
      notify: async () => { notifyCalls += 1; return { sent: 1 } },
    },
  )
  assert.equal(result.status, 410)
  assert.deepEqual(result.body, {
    ok: false,
    error: "legacy_generic_inbound_webhook_permanently_disabled",
  })
  assert.equal(adminCalls, 0)
  assert.equal(notifyCalls, 0)
})
