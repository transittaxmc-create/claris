import assert from"node:assert/strict";import{createHmac}from"node:crypto";import{test}from"node:test";import{calculateSquareCheckoutCents,createOAuthState,decryptSquareToken,encryptSquareToken,verifyOAuthState,verifySquareWebhookSignature}from"../lib/crm/square-core.ts";process.env.SQUARE_TOKEN_ENCRYPTION_KEY=Buffer.alloc(32,7).toString("base64");process.env.SQUARE_OAUTH_STATE_SECRET="test-only-square-state-secret-32-bytes-minimum";process.env.SQUARE_WEBHOOK_SIGNATURE_KEY="test-square-webhook-signature-key";
test("AES-GCM tokens",()=>{const x=encryptSquareToken("test-token");assert.notEqual(x,"test-token");assert.equal(decryptSquareToken(x),"test-token");assert.throws(()=>decryptSquareToken(x.slice(0,-2)+"xx"))});
test("owner-bound OAuth state",()=>{const x=createOAuthState("11111111-1111-4111-8111-111111111111");assert.equal(verifyOAuthState(x),"11111111-1111-4111-8111-111111111111");assert.equal(verifyOAuthState(x+"x"),null)});
test("raw-body webhook signature",()=>{const b='{"event_id":"evt1"}',u="https://example.test/api/crm/square/webhook",s=createHmac("sha256",process.env.SQUARE_WEBHOOK_SIGNATURE_KEY!).update(u+b).digest("base64");assert.equal(verifySquareWebhookSignature(b,s,u),true);assert.equal(verifySquareWebhookSignature(b+" ",s,u),false)});
test("all-in and airport wait grace",()=>{const a=new Date(Date.now()-60*60000).toISOString(),c=calculateSquareCheckoutCents([{fare:100,fare_all_in:true,tolls:20,wait_minutes:"60",pickup_kind:"standard",arrived_at:a},{fare:50,fare_all_in:false,tolls:10,wait_minutes:"60",pickup_kind:"airport",arrived_at:a}]);assert.equal(c,19000)});

test("checkout rounds each reservation before summing, matching the CRM charge total",()=>{
 const cents=calculateSquareCheckoutCents([{fare:10.005,fare_all_in:true},{fare:10.005,fare_all_in:true}])
 assert.equal(cents,2002)
})
