import "server-only"
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

export const SQUARE_SCOPES = [
  "CUSTOMERS_READ",
  "CUSTOMERS_WRITE",
  "MERCHANT_PROFILE_READ",
  "PAYMENTS_READ",
  "PAYMENTS_WRITE",
  "INVOICES_READ",
  "ORDERS_WRITE",
  "INVOICES_WRITE",
] as const

export const SQUARE_OAUTH_STATE_COOKIE = "claris_square_oauth_state"
export const SQUARE_OAUTH_VERIFIER_COOKIE = "claris_square_oauth_verifier"
export const SQUARE_OAUTH_COOKIE_MAX_AGE = 10 * 60
export const SQUARE_API_VERSION = "2026-11-18"

export type SquareEnvironment = "sandbox"

export function squareSandboxConfig() {
  const environment = process.env.SQUARE_ENVIRONMENT || "sandbox"
  if (environment !== "sandbox") {
    throw new Error("square_sandbox_only")
  }

  const applicationId = process.env.SQUARE_SANDBOX_APPLICATION_ID
  const redirectUri = process.env.SQUARE_SANDBOX_REDIRECT_URI
  if (!applicationId || !redirectUri) {
    throw new Error("square_sandbox_oauth_not_configured")
  }

  const parsedRedirect = new URL(redirectUri)
  const isLocalDevelopment = process.env.NODE_ENV !== "production" && parsedRedirect.hostname === "localhost"
  if (parsedRedirect.protocol !== "https:" && !isLocalDevelopment) {
    throw new Error("square_redirect_uri_must_use_https")
  }

  if (parsedRedirect.pathname !== "/api/square/callback" || parsedRedirect.search || parsedRedirect.hash) {
    throw new Error("square_redirect_uri_must_match_callback_route")
  }

  return {
    applicationId,
    redirectUri,
    authorizeUrl: "https://connect.squareupsandbox.com/oauth2/authorize",
    tokenUrl: "https://connect.squareupsandbox.com/oauth2/token",
  }
}

export function createPkcePair() {
  const verifier = randomBytes(32).toString("base64url")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  return { verifier, challenge }
}

export function createOAuthState() {
  return randomBytes(32).toString("base64url")
}

function encryptionKey() {
  const encoded = process.env.SQUARE_TOKEN_ENCRYPTION_KEY
  if (!encoded) throw new Error("square_token_encryption_key_not_configured")
  const key = Buffer.from(encoded, "base64")
  if (key.length !== 32) throw new Error("square_token_encryption_key_must_be_32_bytes")
  return key
}

export function encryptSquareTokens(userId: string, tokens: { access_token: string; refresh_token: string }) {
  const key = encryptionKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  cipher.setAAD(Buffer.from(`claris-square:${userId}:sandbox`, "utf8"))
  const plaintext = Buffer.from(JSON.stringify(tokens), "utf8")
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  return {
    encrypted_tokens: ciphertext.toString("base64"),
    encryption_iv: iv.toString("base64"),
    encryption_tag: cipher.getAuthTag().toString("base64"),
  }
}

export function decryptSquareTokens(
  userId: string,
  encrypted: { encrypted_tokens: string; encryption_iv: string; encryption_tag: string },
): { access_token: string; refresh_token: string } {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(encrypted.encryption_iv, "base64"),
  )
  decipher.setAAD(Buffer.from(`claris-square:${userId}:sandbox`, "utf8"))
  decipher.setAuthTag(Buffer.from(encrypted.encryption_tag, "base64"))
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.encrypted_tokens, "base64")),
    decipher.final(),
  ])
  const parsed = JSON.parse(plaintext.toString("utf8")) as {
    access_token?: string
    refresh_token?: string
  }
  if (!parsed.access_token || !parsed.refresh_token) {
    throw new Error("square_token_payload_invalid")
  }
  return { access_token: parsed.access_token, refresh_token: parsed.refresh_token }
}
