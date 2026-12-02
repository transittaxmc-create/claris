# Vigilante de despacho SMS del CRM — Copiloto V7

El vigilante consume la cola de salida **aprobada** del CRM y despacha los SMS
desde el teléfono de Miguel (Samsung S26 Ultra) **con Amani en el lazo**.
Aprobar un mensaje en el CRM lo pone en la cola (`send_state='queued'`) y esa
aprobación ES la autorización de envío de Miguel: nada sale sin ella.

Construido contra el contrato canónico del PR #103 **con la corrección
vinculante de Miguel (2026-12-02)**: el claim es **outbound-only** — ningún
mensaje entrante se reclama para despacho, ni con consentimiento, allowlist y
HMAC válidos. (El SHA ccbb36a3 del PR, que admitía `direction in
('inbound','outbound')`, quedó invalidado para firma; cuando exista el SHA
nuevo, este vigilante ya cumple el predicado corregido.)

## Cómo corre el lazo

```
CRM (Supabase)                Vigilante (este repo)              Amani + S26 Ultra
──────────────                ─────────────────────              ─────────────────
crm_messages          claim   src/watcher.js                     lee outbox/*.json
status='approved'  ─────────► crm_claim_outbox_messages          envía el SMS desde
send_state='queued'           (RPC, service_role)                el teléfono
                                   │ escribe send job
                                   ▼
                              outbox/<id>.json ────────────────► (envío manual
                                   ▲                              asistido)
                                   │ deja resultado
                              inbox/<id>.result.json ◄────────────
                                   │ registra desenlace
crm_messages          result       ▼
send_state='sent'   ◄───────── crm_record_outbox_dispatch_result
o 'failed'                     trabajo → outbox/done/
```

1. **Claim** — `crm_claim_outbox_messages` (service_role, vía PostgREST
   `/rest/v1/rpc/...`). Cada ciclo genera un `request_id` UUID y un
   `request_hash` (sha256 del JSON canónico de los parámetros del claim:
   dueño, dispositivo, modo, allowlist normalizada, límite). La intención del
   claim se persiste en `logs/watcher-state.json` **antes** de llamar: si el
   proceso muere entre la respuesta del RPC y la escritura de los trabajos,
   al reiniciar se repite el mismo `request_id` y el servidor hace *replay*
   de la reclamación original — nunca se reclama dos veces.
2. **Guardas locales** (defensa en profundidad sobre las del servidor): la
   fila debe venir `send_state='sending'` con token UUID; si expone
   `direction` debe ser `'outbound'`; destino y texto no vacíos; en modo test
   el destino normalizado debe estar en la allowlist; el destino **nunca**
   puede estar en la lista de protegidos del entorno (Mr. Shah jamás recibe
   mensajes, aunque el claim lo devolviera). Una fila bloqueada no se envía:
   se registra `'failed'` con el motivo `watcher_guard:...` y queda
   constancia en `outbox/review/`.
3. **Send job** — `outbox/<message_id>.json` con destino, texto aprobado,
   token de claim y estado. Escritura atómica (tmp + rename): un corte a
   mitad nunca deja un archivo a medias.
4. **Envío** — lo hace Amani desde el S26 Ultra pareado. El vigilante no puede
   (ni debe) mandar el SMS solo.
5. **Resultado** — Amani deja `inbox/<message_id>.result.json`:
   ```json
   { "message_id": "…", "claim_token": "…",
     "outcome": "phone_accepted" | "phone_failed",
     "error": "…", "provider_message_id": null,
     "reported_at": "2026-12-02T…" }
   ```
   El vigilante valida que el token coincida con el del trabajo y registra
   con `crm_record_outbox_dispatch_result`: `phone_accepted → 'sent'`,
   `phone_failed → 'failed'` + error. **Para SMS jamás se afirma entrega de
   carrier**: el RPC de recibos (`crm_record_phone_delivery_receipt`) no se
   llama nunca desde aquí — un envío local del teléfono no prueba que el
   carrier haya entregado.
6. **Reintentos sin reenvío** — si el registro del resultado falla, el trabajo
   queda `record_failed` y el siguiente ciclo reintenta **solo el registro**;
   el SMS no se vuelve a mandar.

Estados de un trabajo: `awaiting_phone_send → send_reported →
result_recorded` (→ `outbox/done/`), con desvíos a `record_failed`,
`blocked_by_guard` y constancia en `outbox/review/`. Resultados sin trabajo
válido van a `inbox/rejected/`; los registrados, a `inbox/processed/`.

## Contrato que implementa

- **Claim**: `crm_claim_outbox_messages(p_user_id, p_device_id, p_limit,
  p_request_id, p_request_hash, p_test_mode, p_allowed_phones)` — solo
  service_role; el servidor impone dueño, `status='approved'`,
  `send_state='queued'`, canal SMS, lane `sms_transport`, dirección
  **outbound** con consentimiento (opt-in sin opt-out), bloqueo de contactos
  protegidos en el claim, separación `is_test` y allowlist obligatoria en
  modo test (falla cerrado: `dispatch_test_allowlist_required`).
  *Nota:* el RPC no devuelve `direction/status/lane/is_test` en su resultado;
  el servidor los impone y el vigilante verifica todo lo observable.
- **Result**: `crm_record_outbox_dispatch_result(p_user_id, p_message_id,
  p_dispatch_claim_token, p_device_id, p_outcome, p_provider_message_id,
  p_error)` con `p_outcome ∈ {'sent','failed'}` (firma tomada de las pruebas
  de integración del PR #103; su cuerpo vive en migraciones anteriores de la
  cadena claim-token y debe confirmarse contra la BD desechable de Vera).
- **HMAC** (`src/hmac.js`): espejo de `lib/crm/phone-dispatch-security.ts` —
  `HMAC-SHA256(secret, timestamp + "." + requestId + "." + cuerpo)`, ventana
  ±300 s, requestId UUID, secreto ≥ 32, comparación en tiempo constante. Es el
  contrato de la ruta HTTP de despacho de main; el firmante está probado
  contra un vector calculado independientemente (Python) y contra un puerto
  fiel del verificador TS. El camino canónico del vigilante es RPC directo
  con service_role; el firmante queda listo para cuando el lazo pase por la
  ruta HTTP.
- **Normalización de teléfono** (`src/phones.js`): espejo de
  `crm_normalize_phone_for_dispatch` — solo dígitos, 10 dígitos → prefijo
  `1`, válido 8–15.

## Variables de entorno (ver `.env.example`)

Obligatorias: `SUPABASE_CRM_URL`, `SUPABASE_CRM_SERVICE_KEY`,
`CRM_PHONE_DISPATCH_OWNER_ID` (UUID), `WATCHER_DEVICE_ID`.
Modo test (defecto): `WATCHER_TEST_MODE=true` + `WATCHER_ALLOWLIST` con
dígitos separados por coma. El modo live está **bloqueado por defecto**:
exige `WATCHER_TEST_MODE=false` **y** `WATCHER_LIVE_ENABLED=true`.
`WATCHER_PROTECTED_PHONES` añade la lista local de protegidos.
Sin variables el arranque **falla cerrado** con el motivo. Ningún secreto se
escribe en código ni en logs (los logs enmascaran el teléfono: `***2222`).

## Uso

```bash
npm test            # 21 pruebas: HMAC, hash, teléfonos, config, guardas, ciclo con mock
npm run demo        # ciclo completo en seco contra el mock, en directorios temporales
node src/watcher.js --once    # un ciclo (requiere env; modo supabase por defecto)
node src/watcher.js           # lazo continuo con WATCHER_POLL_MS
WATCHER_RPC_MODE=mock node src/watcher.js --once   # ciclo contra el mock (sin red)
```

## Qué falta para la demostración en el entorno desechable (dueña: Vera)

1. **BD desechable con la cadena de migraciones aplicada** — la cadena
   claim-token completa (`20261201171000`, `20261201173500`, `20261202010000`,
   `20261202020000`, `20261202030000`, `20261202040000`, `20261202050000` y la
   canónica corregida outbound-only que reemplace a la `20261202060000` del
   SHA invalidado). La migración **no** está aplicada en vivo.
2. **Confirmar contra esa BD** el cuerpo y los outcomes aceptados de
   `crm_record_outbox_dispatch_result` (su definición no venía en el paquete
   3; aquí se asume `{'sent','failed'}` según las pruebas de integración).
3. **Credenciales del entorno desechable** por entorno (URL + service key de
   la BD de prueba, nunca la viva), un dueño de prueba, una fila QA outbound
   aprobada con `[QA-TEST]`, su preferencia `opted_in` y la allowlist con el
   número de prueba.
4. Con eso: correr el vigilante en modo test contra la BD desechable, dejar
   que Amani ejecute el paso de teléfono (o su simulación acordada), y
   verificar en la BD: fila en `sent`, `delivered_at` en null, replay del
   mismo `request_id` sin doble reclamo, y la inbound de control intacta en
   `queued`.

Nada de esto toca la base viva ni envía mensajes reales.
