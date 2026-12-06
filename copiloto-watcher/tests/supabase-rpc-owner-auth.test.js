import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createSupabaseRpcClient } from "../src/supabase-rpc.js";

const CFG = {
  supabaseUrl: "https://example.supabase.co",
  serviceKey: "synthetic-service-key-never-used-against-live",
};

test("physical SMS RPC consumes the exact owner approval binding with service role", async () => {
  const calls = [];
  const rpc = createSupabaseRpcClient(CFG, async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify([{ consumed: true, authorization_id: "00000000-0000-4000-8000-000000000123" }]), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  const result = await rpc.consumePhoneAuthorization({
    ownerId: "00000000-0000-4000-8000-000000000001",
    messageId: "00000000-0000-4000-8000-000000000002",
    recipientPhone: "+1 (555) 000-2222",
    senderPhone: "+15550001111",
    text: "Exact approved text",
    executorId: "watcher:amani-s26-ultra",
  });
  assert.equal(result.consumed, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.supabase.co/rest/v1/rpc/crm_consume_message_send_authorization");
  assert.equal(calls[0].init.headers.apikey, CFG.serviceKey);
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${CFG.serviceKey}`);
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.p_authorization_id, null);
  assert.equal(body.p_provider, "samsung_phone_sms");
  assert.equal(body.p_channel, "sms");
  assert.equal(body.p_recipient_phone, "15550002222");
  assert.equal(body.p_sender_phone, "+15550001111");
  assert.equal(body.p_executor_id, "watcher:amani-s26-ultra");
  assert.equal(body.p_content_sha256, createHash("sha256").update("Exact approved text").digest("hex"));
  assert.ok(body.p_consume_request_id);
});

test("physical SMS RPC fails closed on database denial or malformed consume response", async () => {
  const denied = createSupabaseRpcClient(CFG, async () => new Response(
    JSON.stringify({ message: "crm_messaging_global_kill_switch_engaged", code: "42501" }),
    { status: 403, headers: { "Content-Type": "application/json" } },
  ));
  await assert.rejects(
    denied.consumePhoneAuthorization({
      ownerId: "00000000-0000-4000-8000-000000000001",
      messageId: "00000000-0000-4000-8000-000000000002",
      recipientPhone: "15550002222",
      senderPhone: "+15550001111",
      text: "Exact approved text",
      executorId: "watcher:amani-s26-ultra",
    }),
    /crm_messaging_global_kill_switch_engaged/,
  );
});
