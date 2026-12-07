import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const oauth = readFileSync(new URL("../lib/square/oauth.ts", import.meta.url), "utf8")
const connect = readFileSync(new URL("../app/api/square/connect/route.ts", import.meta.url), "utf8")
const callback = readFileSync(new URL("../app/api/square/callback/route.ts", import.meta.url), "utf8")
const admin = readFileSync(new URL("../lib/crm/supabase-admin.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/migrations/20261129030000_claris_square_oauth_connections.sql", import.meta.url), "utf8")
const tokenService = readFileSync(new URL("../lib/square/token-service.ts", import.meta.url), "utf8")

test("Square integration is hard-pinned to Sandbox", () => {
  assert.match(oauth, /environment !== "sandbox"/)
  assert.match(oauth, /connect\.squareupsandbox\.com\/oauth2\/authorize/)
  assert.match(oauth, /connect\.squareupsandbox\.com\/oauth2\/token/)
  assert.doesNotMatch(oauth, /connect\.squareup\.com\/oauth2/)
})

test("OAuth requests only the currently required customer, payment and merchant scopes", () => {
  for (const scope of ["CUSTOMERS_READ", "CUSTOMERS_WRITE", "MERCHANT_PROFILE_READ", "PAYMENTS_READ", "PAYMENTS_WRITE"]) assert.match(oauth, new RegExp(scope))
  assert.doesNotMatch(oauth, /PAYMENTS_WRITE_ADDITIONAL_RECIPIENTS/)
})

test("Connect requires a verified CRM session and uses PKCE S256 with HttpOnly cookies", () => {
  assert.match(connect, /supabase\.auth\.getClaims\(\)/)
  assert.match(connect, /code_challenge_method", "S256"/)
  assert.match(connect, /httpOnly: true/)
  assert.match(connect, /SQUARE_OAUTH_VERIFIER_COOKIE/)
  assert.match(connect, /SQUARE_OAUTH_STATE_COOKIE/)
})

test("Callback validates state in constant time and exchanges the verifier server-side", () => {
  assert.match(callback, /timingSafeEqual/)
  assert.match(callback, /grant_type: "authorization_code"/)
  assert.match(callback, /code_verifier: verifier/)
  assert.match(callback, /cache: "no-store"/)
  assert.match(callback, /crmSupabaseServer\(\)/)
})

test("OAuth tokens are encrypted with AES-256-GCM and user-bound AAD", () => {
  assert.match(oauth, /createCipheriv\("aes-256-gcm"/)
  assert.match(oauth, /setAAD\(Buffer\.from\(/)
  assert.match(oauth, /SQUARE_TOKEN_ENCRYPTION_KEY/)
  assert.match(callback, /encryptSquareTokens\(userId/)
  assert.doesNotMatch(callback, /NextResponse\.json\(\{[^}]*access_token/s)
})

test("Privileged Supabase key is server-only and explicitly separate from legacy finance credentials", () => {
  assert.match(admin, /import "server-only"/)
  assert.match(admin, /CRM_SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(oauth, /import "server-only"/)
  assert.doesNotMatch(admin, /NEXT_PUBLIC_CRM_SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(admin, /persistSession: false/)
})

test("OAuth connection vault is inaccessible to browser roles and stores encrypted token fields only", () => {
  assert.match(migration, /alter table public\.crm_square_connections enable row level security/i)
  assert.match(migration, /revoke all on table public\.crm_square_connections from anon, authenticated/i)
  assert.match(migration, /grant all on table public\.crm_square_connections to service_role/i)
  assert.match(migration, /encrypted_tokens text not null/i)
  assert.match(migration, /environment text not null default 'sandbox' check \(environment = 'sandbox'\)/i)
  assert.doesNotMatch(migration, /access_token text|refresh_token text/i)
})

test("PKCE refresh-token rotation is serialized with an atomic database lease", () => {
  assert.match(migration, /refresh_lock_id uuid/i)
  assert.match(migration, /refresh_lock_until timestamptz/i)
  assert.match(tokenService, /\.is\("refresh_lock_until", null\)/)
  assert.match(tokenService, /\.lt\("refresh_lock_until"/)
  assert.match(tokenService, /\.eq\("refresh_lock_id", lockId\)/)
})

test("Refresh uses the prior PKCE token once and persists the rotated encrypted pair", () => {
  assert.match(tokenService, /grant_type: "refresh_token"/)
  assert.match(tokenService, /refresh_token: current\.refresh_token/)
  assert.match(tokenService, /encryptSquareTokens\(userId/)
  assert.match(tokenService, /refresh_token_expires_at: new Date\(Date\.now\(\) \+ 90 \* 24 \* 60 \* 60 \* 1000\)/)
  assert.match(tokenService, /AbortSignal\.timeout\(20_000\)/)
})
