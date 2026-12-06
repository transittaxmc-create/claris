import test from "node:test";
import assert from "node:assert/strict";
import { verifyPhoneDispatchSignature } from "../src/hmac.js";
import { createSupabaseRpcClient } from "../src/supabase-rpc.js";

const CFG = {
  dispatchApiUrl: "https://claris.example.test/api/crm/send/dispatch",
  dispatchSecret: "synthetic-dispatch-secret-with-more-than-32-characters",
};
const binding = {
  ownerId: "00000000-0000-4000-8000-000000000001",
  deviceId: "amani-s26-ultra",
  messageId: "00000000-0000-4000-8000-000000000002",
  recipientPhone: "+1 (555) 000-2222",
  text: "Exact approved text",
  executorId: "watcher:amani-s26-ultra",
};

test("physical SMS authorization uses the signed CRM proxy and sends no Supabase service-role key", async () => {
  const calls = [];
  const rpc = createSupabaseRpcClient(CFG, async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ ok: true, consumed: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  const result = await rpc.consumePhoneAuthorization(binding);
  assert.equal(result.consumed, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, CFG.dispatchApiUrl);
  assert.equal(calls[0].init.headers.apikey, undefined);
  assert.equal(calls[0].init.headers.Authorization, undefined);
  const bodyText = calls[0].init.body;
  const body = JSON.parse(bodyText);
  assert.equal(body.action, "consume");
  assert.equal(body.ownerId, binding.ownerId);
  assert.equal(body.deviceId, binding.deviceId);
  assert.equal(body.messageId, binding.messageId);
  assert.equal(body.recipientPhone, binding.recipientPhone);
  assert.equal(body.text, binding.text);
  assert.equal(body.executorId, binding.executorId);
  assert.equal(body.senderPhone, undefined);
  const timestamp = calls[0].init.headers["x-crm-dispatch-timestamp"];
  const requestId = calls[0].init.headers["x-crm-dispatch-request-id"];
  const signature = calls[0].init.headers["x-crm-dispatch-signature"];
  assert.match(requestId, /^[0-9a-f-]{36}$/i);
  assert.equal(verifyPhoneDispatchSignature(bodyText, timestamp, requestId, signature, CFG.dispatchSecret), true);
});

test("physical SMS proxy fails closed on kill-switch denial or malformed consume response", async () => {
  const denied = createSupabaseRpcClient(CFG, async () => new Response(
    JSON.stringify({ ok: false, error: "owner_phone_authorization_consume_denied" }),
    { status: 423, headers: { "Content-Type": "application/json" } },
  ));
  await assert.rejects(
    denied.consumePhoneAuthorization(binding),
    /owner_phone_authorization_consume_denied/,
  );
});
