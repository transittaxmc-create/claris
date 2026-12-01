# Copiloto V7 — integration audit (2026-11-30)

**Repository:** `transittaxmc-create/claris`  
**Audit basis:** read-only source inspection on PR #94 branch `fix/copiloto-v7-ios-receipt-print`.  
**Important:** this is an initial source audit, not provider-connectivity or production certification. Route existence does not prove credentials, account authorization, runtime success or E2E behavior.

## Executive status
- **Square Terminal:** substantial implementation exists in PR #94; source/CI claims are recorded in `square-terminal-integration.md`. Sandbox OAuth/checkout and physical device/receipt E2E remain unverified.
- **Google Drive:** **release blocker / critical security remediation required** before use with real documents or customer data.
- **CRM SMS:** intentionally queue-only; no carrier/phone bridge is connected. Dispatch returns HTTP 501. Must not show queued messages as sent.
- **CRM Push:** implementation exists with encrypted subscription store and per-user subscription ownership. Needs end-to-end delivery, lifecycle, multi-user isolation and secret/config validation.
- **Plaid:** belongs to legacy Claris DINERO/bank-feed area, not automatically the new Copiloto CRM. Do not migrate it or point it at the CRM database without a separate approved architecture.
- **Flight tracking:** ADS-B live lookup via adsb.lol; future scheduled arrival comes from reservation fields. No FlightAware paid API credential is implemented. Not a guaranteed ETA/flight status feed.
- **AI chat:** supports Gemini/OpenAI env credentials; needs full auth, provider fallback, rate-limit, logging/privacy and prompt/tool safety audit.
- **Supabase CRM:** dedicated project `mimgwleghecseoymgdug`; verify RLS, MFA, document storage and Transport/Tax isolation.
- **Google Maps/Waze:** inspect the current navigation link implementation; no evidence from this route inventory of a paid Maps Directions API integration.

## 1. Google Drive — critical blockers
Source inspected:
- `app/api/gdrive/auth/route.ts`
- `app/api/gdrive/callback/route.ts`
- `app/api/gdrive/_helpers.ts`
- `app/api/gdrive/status/route.ts`
- `app/api/gdrive/upload/route.ts`
- `app/api/gdrive/restore/route.ts`
- `app/api/gdrive/disconnect/route.ts`

Observed issues:
1. OAuth callback stores `gdrive-tokens.json` in Vercel Blob with `access: "public"`. The code comment says it is encrypted by GOOGLE_CLIENT_SECRET, but the source stores the raw JSON token object; no encryption is performed in that route.
2. Token storage is one global filename, not owner-scoped. This can mix accounts and does not support safe multi-user isolation.
3. OAuth `state` is only base64url-encoded `returnTo`; there is no signed/nonce state bound to a user session and no CSRF verification. The return path is not restricted to safe same-origin paths.
4. Auth, callback, status, upload, restore and disconnect routes do not consistently require an authenticated CRM owner session or AAL2. Disconnect has no authentication check.
5. Access token refresh returns the new access token but does not persist the updated expiry/token state.
6. Upload/restore do not show strict owner authorization, per-user folder mapping, file size/type limits, backup integrity checks or audit trail in the inspected routes.
7. Public token blob and unauthenticated route behavior are incompatible with the project's private-document and device-recovery requirements.

Required remediation:
- Treat current Google Drive connector as **disabled for real customer documents** until replaced/hardened.
- Implement signed, expiring, one-time OAuth state with CSRF/session/owner binding and safe return paths.
- Store tokens encrypted at rest using a dedicated server-side encryption key; never publish them or use a shared global public blob.
- Make connection records owner-scoped and protected by RLS/AAL2. Separate Transport and Tax ownership/permissions.
- Enforce owner authentication and authorization on status/upload/restore/disconnect; add audit logs, quotas, MIME/size validation, safe filenames and backup integrity/version checks.
- Verify token revocation and deletion semantics; do not claim a disconnect if Google token revocation and local deletion did not both succeed.
- Prefer private central document storage with explicit retention/recovery policy; Google Drive should be a controlled integration, not the only source of truth unless the owner explicitly chooses that design.
- Add synthetic OAuth/state, cross-owner, unauthorized upload/restore/disconnect, token encryption/rotation, backup integrity and recovery tests.

## 2. CRM messaging and push
Source inspected:
- `app/api/crm/send/route.ts`
- `app/api/crm/send/dispatch/route.ts`
- `app/api/crm/incoming/route.ts`
- `app/api/crm/push/**`
- `lib/crm-push.ts`

Observed:
- `/api/crm/send` authenticates CRM owner and validates that message belongs to the owner, but only queues a draft. Its code explicitly states no carrier is contacted and no SMS is sent.
- `/api/crm/send/dispatch` deliberately returns `501 phone_dispatch_not_connected`. This is safer than falsely marking messages as sent.
- `/api/crm/incoming` uses a shared `CRM_WEBHOOK_SECRET` header and writes an incoming message via the CRM session helper. Verify webhook authentication, provider signature, rate limiting, replay/idempotency and user/tenant mapping before provider registration.
- Push subscriptions are encrypted AES-256-GCM in a Vercel Blob object, keyed by a dedicated `CRM_PUSH_STORE_SECRET`, and associated with a user ID. The blob is marked public but the contents are encrypted. Review whether the public encrypted object can be moved to private storage and ensure key rotation/backup controls.
- Push subscription registration uses same-origin validation and authenticated user identity; push send uses a bearer secret and sends to all registered owner subscriptions. Verify that administrative send authority is intentionally restricted and that no arbitrary caller can trigger bulk messages.
- User-facing delivery states must distinguish draft, queued, submitted, delivered, failed and expired. No message may become SENT without authenticated provider/carrier delivery evidence.

Required remediation:
- Keep live SMS/WhatsApp disabled until the owner selects and authorizes a provider/phone bridge (e.g. Twilio or approved phone integration).
- Implement provider signatures, consent/STOP opt-out, idempotency, retry/dead-letter handling, delivery receipts and auditable operator actions before live messaging.
- Add test mode that cannot contact real customers.

## 3. Plaid / bank feed — legacy boundary
Source inspected:
- `app/api/plaid/create-link-token/route.ts`
- `app/api/plaid/exchange/route.ts`
- `app/api/plaid/sync/route.ts`
- `lib/plaid.ts`

Observed:
- `lib/plaid.ts` reads `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` and uses `SUPABASE_SERVICE_ROLE_KEY` to read/write `plaid_items`; access tokens are stored as plaintext in that table.
- Plaid endpoints are not visibly scoped to an authenticated CRM owner in the inspected routes. The sync endpoint reads all stored items.
- These routes identify themselves as Claris/DINERO bank feed and are not evidence that the new CRM project should use Plaid.
- The legacy finance Supabase project is distinct from Copiloto CRM project `mimgwleghecseoymgdug`.

Required remediation / boundary:
- Keep Plaid outside CRM release scope unless the owner explicitly requests a finance connection inside Copiloto.
- If approved, design owner-scoped encrypted Plaid item storage, narrow scopes, user-session/RLS isolation or a carefully audited backend service boundary, institution reconnect/revocation and data minimization. Never copy service-role patterns into CRM.

## 4. Flight tracking
Source inspected: `app/api/crm/flights/track/route.ts`.
- Uses `https://api.adsb.lol/v2/callsign/{callsign}` for live ADS-B aircraft data.
- Uses reservation-supplied scheduled arrival/terminal when no aircraft is currently visible.
- Explicitly does not have FlightAware AeroAPI paid credentials. Do not promise FlightAware-style schedule/ETA/gate updates.
- Test stale signals, 404/not airborne, 429, timeout, unsupported airline, malformed flight/date, and clearly distinguish scheduled data from live ADS-B observations.

## 5. AI chat / Agent Gateway
Source inspected: `app/api/ai-chat/route.ts`; Agent Gateway migration files are present.
- Source references `GEMINI_API_KEY` and `OPENAI_API_KEY`.
- Complete audit still required for owner auth, authorization/approval boundaries, tool execution, data isolation, rate limits, budget limits, prompt injection, secret redaction, retention and audit events.
- No provider connection is certified by env variable names alone.

## 6. Release integration matrix (initial)
| Integration | Source implementation | Provider connection proof | Release status |
|---|---|---|---|
| Square Terminal | Implemented in PR #94 per source/CI | OAuth/Sandbox/hardware not yet verified | Blocked on external tests and security gates |
| Google Drive | Routes exist, but critical token/state/owner security flaws observed | Not verified | Blocked; remediate before customer documents |
| SMS/WhatsApp | Queue only; dispatch intentionally disabled | No carrier/phone bridge | Not connected; live send blocked |
| Push notifications | Encrypted subscription implementation exists | Needs end-to-end provider/device proof | Verify before release |
| Plaid | Legacy bank feed code exists | Not audited as CRM connector | Separate legacy scope; do not mix |
| Flight tracking | ADS-B integration exists | Live source is free ADS-B provider; limited | Limited feature; verify failure modes |
| Maps/Waze | Link behavior needs source audit | No paid directions API proof | Audit |
| Supabase Auth/CRM | Dedicated project and RLS migrations exist | Auth/MFA/E2E needs audit | Security gate |
| AI chat | Gemini/OpenAI adapters referenced | Runtime credentials/provider tests not verified | Audit |
| Agent Gateway | Core/recovery migrations exist | Runtime workflow not verified | Audit |

## 7. Next exact implementation order
1. Verify current branch/PR/CI/Preview again; keep continuity checkpoint current.
2. Remediate Google Drive P0 security defects or safely disable all unsafe routes until replacement is complete.
3. Audit Supabase CRM storage/Auth/RLS and Transport/Tax isolation.
4. Complete Square Sandbox provider tests, then owner-authorized physical Terminal pairing/receipt QA.
5. Complete Push E2E and safe operator-only send path.
6. Implement SMS/WhatsApp only after explicit provider selection and owner authorization; until then maintain NOT SENT state.
7. Audit AI chat/Agent Gateway and flight tracking; define exact acceptance criteria.
8. Decide whether Plaid/legacy finance is in scope; do not mix databases.
9. Run full integration, security, UI, iPhone and recovery test matrix; stage Preview from exact reviewed HEAD.
10. Release only after all mandatory security and owner-authorization gates pass.

## 8. Owner approvals required (do not infer)
- Square Developer Console app credentials and merchant OAuth authorization.
- Physical Square Terminal access for pairing and receipt printer test.
- Whether Google Drive should be used as connector after secure token storage, and which account/folder policy to use.
- SMS/WhatsApp provider choice and authorization (if live outbound messages are required).
- Whether Plaid/legacy bank feed is part of Copiloto CRM scope.
- Production release approval after final security and E2E evidence.


## 9. VALIDACIÓN DIRECTA DE ESTADO Y CONECTIVIDAD (2026-11-30, actualización)
Esta sección supersede cualquier inferencia anterior de que solo resta publicar. Se consultaron GitHub, Vercel y el proyecto Supabase CRM directamente; los estados distinguen implementación, pruebas automatizadas y conexión real de proveedor.

### PR / CI / Vercel
- PR #94 sigue OPEN, DRAFT y NOT MERGED. HEAD consultado: `6b146e217226d09a9661ce172f185f3765aac413`.
- GitHub Actions run **631** (`CRM synthetic push validation`) asociado al HEAD terminó SUCCESS. Sus cuatro jobs terminaron SUCCESS: Trip Detail migration integration (PostgreSQL descartable, migración idempotente y restricciones); synthetic push endpoint tests; Next.js source build con auditoría TypeScript y validación scoped de Trip Detail; Square crypto/OAuth-state/webhook-signature/amount tests, migración repetida y RLS/AAL2 assertions. Esto prueba código y fixtures sintéticos; no equivale a prueba de proveedor ni de hardware.
- Los cuatro checks Vercel del HEAD están FAILURE por `build-rate-limit`: `copiloto-v7-review`, `claris`, `claris-lime` y `deploy`. No existe Preview de Vercel del HEAD exacto.
- Último deployment de `copiloto-v7-review`: READY, pero corresponde a `main` commit `40e40170be01f6f698a548dc10d0faeb9434d1d7`, no al PR #94. Último Preview de la rama PR visible: READY en commit `aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1`, anterior al HEAD. Último deployment del proyecto `claris`: READY en commit `450866d5816dbe2cdd4a50034aa08128c7f439ef`, también anterior al HEAD. Ninguno certifica el código final del PR.
- No promover, mergear ni marcar como publicado. El límite de Vercel es un bloqueo de plataforma, no evidencia de que el build actual haya pasado.

### Square Terminal
- La rama PR tiene configuradas variables Preview para Supabase CRM, modo Sandbox, device ID de prueba, versión API, OAuth redirect, token encryption y OAuth-state secret. `SQUARE_LIVE_PAYMENTS_ENABLED=false`.
- En el proyecto `copiloto-v7-review`, para la rama `fix/copiloto-v7-ios-receipt-print`, no aparecen las variables requeridas por el código `SQUARE_APPLICATION_ID` y `SQUARE_APPLICATION_SECRET`. Tampoco aparecen las variables que la ruta de estado exige para webhook (`SQUARE_WEBHOOK_SIGNATURE_KEY` y `SQUARE_WEBHOOK_NOTIFICATION_URL`). Variables antiguas `SQUARE_SANDBOX_*` en el proyecto distinto `claris` no prueban configuración en el Preview de revisión.
- La ruta `/api/crm/square/status` informa conexión a partir de una fila de propietario en `crm_square_connections`; el estado de Supabase consultado muestra **0 filas** en `crm_square_connections`, `crm_square_checkouts` y `crm_square_receipt_actions`. Por tanto no hay cuenta Square conectada, pago de Sandbox ni acción de recibo persistida en esta base.
- Las tres tablas Square existen en el proyecto CRM y tienen RLS habilitado. Las seis migraciones Square figuran aplicadas. Las pruebas sintéticas de CI para criptografía, firma, cálculo, idempotencia, RLS y AAL2 pasan.
- La UI/settings está diseñada para reflejar MFA, OAuth, webhook, entorno y pairing. No marcar como conectado hasta que una sesión de propietario AAL2 complete OAuth y se verifique la conexión. El propietario aún debe proporcionar/configurar credenciales de la aplicación Square Developer y autorizar la cuenta merchant.
- No se ha ejecutado checkout real de Square Sandbox contra una cuenta conectada; no se ha emparejado el Square Terminal del vehículo; no se ha verificado papel impreso ni reimpresión física. El test de navegador/PDF y la impresión física de Terminal son criterios diferentes.

### Seguridad y estado del proyecto CRM
- Proyecto Supabase CRM `mimgwleghecseoymgdug`: ACTIVE_HEALTHY. Las migraciones Square están presentes.
- Supabase Security Issues devuelve un warning: **Leaked Password Protection Disabled**. Debe habilitarse antes de incorporar clientes reales.
- El linter también devuelve 8 hallazgos informativos de tablas Agent Gateway con RLS habilitado pero sin políticas (`agent_approvals`, `agent_channel_states`, `agent_events`, `agent_identities`, `agent_messages`, `agent_project_state`, `agent_tasks`, `bank_state`). Revisar explícitamente que el modelo deny-by-default sea intencional y esté cubierto por pruebas; no convertir el warning en verde por estética.
- El inventario inicial de integraciones sigue vigente: Google Drive tiene fallas críticas de diseño de seguridad (token en Blob público sin cifrado demostrado, archivo global, OAuth state sin protección/owner binding y rutas sin auth consistente); mantenerlo fuera de documentos reales hasta reemplazo seguro. SMS/WhatsApp solo encola y dispatch responde 501; no hay carrier conectado. Push requiere prueba E2E en dispositivo. Plaid pertenece al sistema financiero legado, no al CRM nuevo. Flight tracking usa ADS-B gratuito y tiene límites; no equivale a un feed de horarios garantizado. Maps/Waze y AI chat/Agent Gateway aún requieren auditoría de comportamiento y proveedores.
- La presencia de nombres de variables o rutas no prueba una conexión externa. Los indicadores deben diferenciar `IMPLEMENTED`, `AUTOMATED TESTS PASS`, `CONNECTED`, `E2E VERIFIED` y `RELEASE APPROVED`.

### Decisión y siguientes pasos exactos
1. No pintar todo de verde ni declarar “solo publicación”: el estado de proveedor y los tests físicos no están demostrados.
2. Configurar en el Preview de la rama las credenciales oficiales de Square Developer (`SQUARE_APPLICATION_ID`, `SQUARE_APPLICATION_SECRET`) y callback exacto; después autorizar OAuth en Sandbox y verificar que se cree la conexión del propietario. Mantener live charges deshabilitados.
3. Corregir el límite de Vercel o esperar su restablecimiento y desplegar Preview desde el HEAD exacto; verificar build y runtime.
4. Con sesión del propietario y AAL2, ejecutar checkout de Sandbox, cancelación/reconciliación, receipt print y reprint; luego probar la ruta de fallback en iPhone/Safari y el dispositivo físico Square Terminal con confirmación del papel.
5. Habilitar Leaked Password Protection y cerrar la revisión de RLS/Transport-Tax y Google Drive antes de datos reales.
6. Solo después de la evidencia anterior, revisar el gate final de producción. No merge, Production ni cobros reales sin autorización explícita.
