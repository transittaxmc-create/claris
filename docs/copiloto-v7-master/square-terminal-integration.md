# Square Terminal integration — Copiloto V7

**Status:** implementation plan / sandbox gate. No live payment integration is enabled.
**Branch:** `feat/copiloto-square-terminal-sandbox`
**Parent:** PR #94 head `acdd88821f01ee9f8fb4f3486b492a65499b054f`
**Date:** 2026-11-30

## Product decision

Copiloto is the POS control surface. Miguel starts a card-present checkout from the reservation's payment sheet; the paired Square Terminal in the vehicle displays the amount and collects the customer's card/contactless payment. Miguel should not need to open Square POS for the ordinary checkout flow.

Use **Square Terminal API** for the physical Square Terminal. Do not substitute Square Web Payments SDK (browser-entered card data) or Tap to Pay on iPhone (native iOS SDK) for this requirement.

## Important Sandbox constraint

Square's current Devices API documentation states that **Devices API pairing is not supported in Sandbox**. Sandbox checkout tests must use Square's documented Terminal API Sandbox test device IDs. Real device pairing is a separate merchant-authorized step in Production, performed with Miguel present.

## Proposed flow

1. The authenticated Copiloto user opens a reservation and taps **CHARGE WITH SQUARE**.
2. The server validates the reservation, amount, owner, currency, merchant connection and paired device. The browser never receives an access token.
3. The server creates an itemized Square Order (preferred, to preserve trip details in Square) and a Terminal checkout with a unique idempotency key and the configured Terminal device ID.
4. Copiloto displays **WAITING FOR CUSTOMER** and the Square Terminal displays the payment request.
5. Square sends `terminal.checkout.updated` webhooks. The webhook handler validates the Square signature against the exact configured notification URL and raw request body.
6. A webhook is a notification, not payment proof by itself. The server retrieves the corresponding checkout/payment from Square and only treats a payment as successful when Square's authoritative payment status is `COMPLETED`, the amount/currency match the stored attempt, and the merchant/owner mapping matches.
7. Only then does the server persist the Square payment ID/reference and update the reservation to paid. Canceled, failed, expired, pending, mismatched or unverifiable events never mark a reservation paid.
8. Copiloto offers the Square Terminal receipt action for the confirmed payment. Reprints use `RECEIPT` with `is_duplicate: true`; a reprint never creates a payment or changes the reservation's payment state.

## Server-side components to implement

- OAuth authorization/callback with minimum required permissions and CSRF/state protection.
- Encrypted, owner-scoped storage for merchant tokens, merchant ID, location ID and paired device ID. No credentials in client code, browser storage, logs, Git, or unencrypted database fields.
- Device-code pairing route for Production. Display the short-lived code only to the authenticated owner; Miguel enters it on the physical Terminal. Subscribe to `device.code.paired` and persist the returned device ID.
- Sandbox-only checkout route using documented Sandbox device IDs (no real device pairing).
- Checkout status route and signed webhook receiver for `terminal.checkout.updated`.
- Receipt / reprint route using Terminal Actions and the confirmed Square `payment_id`.
- Owner-scoped payment-attempt records with unique idempotency keys, immutable amount/currency/reservation association, Square checkout/payment IDs, state transitions and audit timestamps.

## Minimum Square OAuth permissions

- `DEVICE_CREDENTIAL_MANAGEMENT` — pair the Terminal in Production.
- `MERCHANT_PROFILE_READ` — resolve the seller/location context.
- `PAYMENTS_READ` and `PAYMENTS_WRITE` — create/check Terminal checkouts, retrieve payments and request receipt actions.

Square API version verified from the current API reference on 2026-11-30: `2026-11-18`. Pin the version explicitly in server requests and review before upgrades.

## Required safety invariants

- Live checkout is OFF unless an explicit server-side environment/configuration gate is enabled after merchant authorization and security review.
- Sandbox and Production credentials, device IDs, webhook secrets and data are strictly separated.
- No "simulate approved", fake payment references, client-side paid mutation, or optimistic paid UI.
- A reservation is never marked paid based on a browser response, redirect, checkout-created event, or unverified webhook.
- Verify webhook signatures using the raw body and exact notification URL; reject invalid signatures.
- Enforce idempotency for checkout creation and webhook event processing.
- Validate amount, currency, merchant, reservation owner and payment status before recording payment.
- Do not store PAN, CVV or other cardholder data.
- Refunds/voids are separate explicit workflows; a receipt reprint never triggers them.
- Do not use real customer data or live charges during development.

## Acceptance tests

1. Unauthenticated requests cannot create a checkout, pair a device, read status or print a receipt.
2. Sandbox checkout is created only for the documented Sandbox test device ID and the exact expected amount/currency.
3. Duplicate submit with the same idempotency key does not create a second checkout.
4. Pending, canceled, failed, expired, malformed and invalid-signature webhook cases never mark a reservation paid.
5. A valid signed completion event triggers a server-side Square retrieval; only a matching `COMPLETED` payment updates the reservation once.
6. Duplicate webhook delivery is idempotent.
7. Amount, currency, merchant, device or reservation-owner mismatch is rejected and audited.
8. A confirmed payment can request the official Square Terminal receipt; a reprint sends `is_duplicate: true` and creates no new payment.
9. Printing Copiloto's trip-service receipt remains a separate operation and is not represented as an official Square payment receipt.
10. No live payment path can be activated by changing browser state or submitting client-provided payment fields.

## External gates (do not bypass)

- Miguel must authorize the Square merchant OAuth connection.
- Production pairing requires Miguel physically present at the vehicle Terminal and entering the device code.
- Production webhook endpoint registration and Square application configuration require the merchant/developer account.
- Live charges remain disabled until Sandbox tests, security review, and explicit activation authorization pass.
- No merge, Production deployment, or real charge is authorized by this implementation task.

## Official references

- [Terminal API overview](https://developer.squareup.com/docs/terminal-api/overview)
- [Create Terminal Checkout](https://developer.squareup.com/reference/square/terminal-api/create-terminal-checkout)
- [Devices API — Create Device Code and pairing](https://developer.squareup.com/reference/square/devices-api/create-device-code)
- [Terminal checkout updated webhook](https://developer.squareup.com/reference/square/terminal-api/webhooks/terminal.checkout.updated)
- [Square OAuth permissions](https://developer.squareup.com/docs/oauth-api/square-permissions)
- [Terminal receipt actions / reprints](https://developer.squareup.com/docs/terminal-api/print-or-issue-receipts)
