# SMS del 1400 — opción "teléfono como puerta de enlace" (2026-12-06)

**Autor:** Claude (a pedido de Miguel: "1" = seguir con la opción 1)
**Rastreo:** Issue #87 / #155; Draft PR #158; rama `rebuild/sms-phone-gateway-2026-12-06`
**Estado SMS: NOT READY.** Este documento no autoriza merge, Production, migraciones, activar proveedores, cambios de número/SIM/carrier/voz ni envíos.

## Puente establecido en código (hoy 2026-12-06)

Se estableció el **puente de entrada** entre el teléfono del 1400 y la CRM de Copiloto V7 usando el servicio **SMS Gateway for Android** (https://docs.sms-gate.app / modo Cloud).

- El teléfono (Samsung del 1400) con la app reenvía cada SMS recibido mediante un **webhook firmado** (HMAC-SHA256) a la ruta de Vercel `/api/crm/incoming/phone-gateway`.
- La ruta verifica la firma (`X-Signature` + `X-Timestamp`, ventana ±5 min), parsea el evento y guarda el mensaje en **Cuarentena** (`crm_messages` + ledger `crm_message_provider_events` con `provider=phone_gateway`).
- Todo es inerte hasta que existan las variables de entorno y se aplique la migración. No hay vinculación de cliente, clasificación, respuesta ni push.
- **Salida** sigue bloqueada por el candado de autorización de un solo uso del dueño (migraciones sin aplicar).

Esto reemplaza el camino de Telnyx Hosted SMS (no acepta números móviles/wireless) y mantiene número, SIM, carrier y voz intactos. Decisión de Miguel el 2026-12-06 (opción 1), cambiando el alcance anterior del Issue #155.

**Preview de Vercel del HEAD exacto:** https://claris-git-rebuild-sms-phone-gateway-2026-12-06-island-city.vercel.app
**Commit:** `dd92ffc080ba9ded249e6d3c0b58dedd356112db`
**CI:** 4/4 checks en verde (código + compilación; NO conectividad real).

## Por qué cambia el camino
El adaptador Telnyx del PR #156 no puede servir la línea 1400. La documentación de Telnyx Hosted SMS dice que los números móviles ("wireless") no se aceptan, sin importar quién lleve la voz o los mensajes, y pide un número fijo o VoIP: https://developers.telnyx.com/docs/messaging/messages/hosted-sms (leído 2026-12-06). Esperar la confirmación escrita de Verizon, el "próximo paso" del documento diario, no desbloquea Telnyx. El servicio empresarial de Verizon apunta a empresas de 100+ líneas (PR #156).

## Opción elegida por Miguel (1)
Una app de Android en el teléfono del 1400 reenvía cada SMS recibido a un webhook firmado de la CRM y, más adelante, envía por la SIM del propio teléfono. Se conservan número, SIM, carrier y voz.

**Nota de alcance:** el Issue #155 decía "sin puente de dispositivo". Miguel eligió expresamente esta opción el 2026-12-06 (mensaje "1"); queda registrado aquí como cambio de decisión.

## Qué hay en esta rama (solo código; todo inerte)
- `lib/crm/phone-gateway-sms.ts`: funciones puras (verificar firma HMAC, normalizar, parsear evento, construir pedido de envío). No hace red ni envía.
- `app/api/crm/incoming/phone-gateway/route.ts`: SOLO entrada. Responde 503 y no toca nada hasta que existan `PHONE_GATEWAY_WEBHOOK_SECRET`, el dueño y `CRM_SMS_EXISTING_NUMBERS`. Guarda en Cuarentena igual que Telnyx/ZapClaw: sin vincular cliente, sin clasificar, sin responder, sin push.
- `supabase/migrations/20261206180000_crm_phone_gateway_provider.sql`: agrega `phone_gateway` al libro de eventos. **NO aplicada.**
- `tests/phone-gateway-sms.test.ts` (6 pruebas sintéticas) y cableado en `package.json`, `tsconfig.crm-messaging.json` y el workflow.
- Salida: NO hay ruta de envío. `buildPhoneGatewaySendRequest` no la llama nadie. `OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY` sigue en `false` (no se tocó).

## Verificado en la documentación oficial de la app (2026-12-06)
Fuente: https://docs.sms-gate.app/features/webhooks/ y https://docs.sms-gate.app/skill.md
- Webhook: cabeceras `X-Signature` (hex) y `X-Timestamp` (segundos); HMAC-SHA256 sobre cuerpo crudo + timestamp; ventana ±5 min. Sobre `{deviceId,event,id,payload,webhookId}`. Campos de `sms:received`: `messageId, message, sender, recipient(null), simNumber(null), receivedAt`. Eventos `sms:sent / sms:delivered / sms:failed`.
- Reintentos del lado de la app: 2xx en 30 s o reintenta (10 s, 20 s, 40 s... hasta 14 veces). El adaptador es idempotente por `id` del evento, así que los reintentos no duplican.
- Envío (modo Cloud): `POST https://api.sms-gate.app/3rdparty/v1/messages`, Basic Auth o JWT con alcance `messages:send`; cuerpo `{"textMessage":{"text":"..."},"phoneNumbers":["+1..."],"simNumber":1,"ttl":600}`; texto máx. 160 caracteres; responde 202 con `id` y `status`. El estado de entrega llega por los webhooks, no por consulta.
- La llave de firma la genera la app (Ajustes → Webhooks → Signing Key); la documentación no muestra cómo fijarla por API.

## Sigue NO verificado
1. Comportamiento real en el teléfono y con Verizon: entrega en segundo plano, ahorro de batería, permisos de SMS, filtros del carrier.
2. Licencia, mantenimiento y seguridad de la app (no se instaló nada; no se revisó su código).
3. Typecheck/build completos del PR (no hay node_modules local; lo hará el CI).

## Riesgos conocidos
- Si el teléfono está apagado, sin datos o sin batería, no entra ni sale nada (hay que mostrar "sin señal del teléfono" en la CRM más adelante).
- El teléfono pasa a ser un punto único de falla y de seguridad: bloqueo, contraseña fuerte, sin root, app solo con permiso de SMS.
- Mensajes entrantes quedan en Cuarentena por diseño; ningún texto de un cliente dispara acciones.

## Secuencia para llegar a "listo" (cada paso con aprobación aparte)
1. Elegir y revisar la app. 2. Confirmar el esquema real de firma y ajustar el adaptador. 3. Validar la migración en un entorno aislado/respaldo. 4. Variables en Vercel (solo nombres, nunca valores en chat/GitHub): `PHONE_GATEWAY_WEBHOOK_SECRET`, `CRM_SMS_EXISTING_NUMBERS`, `CRM_WEBHOOK_OWNER_ID`. 5. Vista previa del HEAD exacto. 6. Prueba de ENTRADA con un número propio hacia el 1400: debe aparecer en Cuarentena. 7. Autorización de un solo uso (AAL2) validada. 8. Una prueba de SALIDA individual aprobada. Solo entonces se considera operativo.

## Estado real de la SALIDA (por qué no está activa)
La ruta de envío ya existente (`app/api/crm/send/provider/route.ts`, PR #156) exige la autorización de un solo uso del dueño (sesión MFA + RPC `crm_issue/consume_message_send_authorization` + disparador en la base). Esa seguridad está atada en las migraciones **sin aplicar** `20261206160000` y `20261206170000` a los proveedores `telnyx_sms` y `zapclaw_whatsapp`.
- Por eso NO se creó una ruta de envío paralela ni se tocó `OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY`: habría saltado el control que el propio dueño diseñó, y el candado es global (también abriría WhatsApp).
- La CRM de Supabase (`mimgwleghecseoymgdug`) NO está conectada a esta sesión (no hay conector de Supabase disponible). Por eso no se pudieron aplicar ni validar migraciones.
- Variables en Vercel: existen `CRM_OWNER_USER_ID`, `CRM_SUPABASE_SERVICE_ROLE_KEY` y las públicas de la CRM. NO existen `PHONE_GATEWAY_*` ni `CRM_SMS_EXISTING_NUMBERS`.

### Trabajo siguiente para la salida (lista exacta de ediciones)
1. En `20261206170000_crm_owner_message_authorizations.sql` (sin aplicar) agregar `phone_gateway_sms` a: el `check` de la línea 14, la comparación de la línea 165, las de la 305, el disparador de las líneas 347/356 y el `when` de la 382.
2. En `send/provider/route.ts`: elegir `phone_gateway_sms` cuando `CRM_SMS_PROVIDER=phone_gateway`, con `fetch` a `https://api.sms-gate.app/3rdparty/v1/messages` (Basic Auth desde variables `PHONE_GATEWAY_API_USER/PASSWORD`, `ttl` 600, texto ≤160, `phoneNumbers` en E.164). Guardar el `id` devuelto como `provider_message_id` para que `sms:sent/delivered/failed` actualicen el mismo mensaje.
3. En `send/provider/status/route.ts` y `mensajes.tsx` (línea ~645): mapear el nuevo proveedor.
4. Validar todo en una rama de Supabase aislada (costo cotizado: ~$0.01/hora; requiere aprobación de costo) y solo entonces considerar poner la compuerta en `true`.

## Pasos de Miguel para la prueba de ENTRADA (sin pegar secretos en chats ni en GitHub)
1. Instalar la app de puerta de enlace en el Samsung del 1400 solo si apruebas la app tras revisarla; elegir modo Cloud; anotar el ID del dispositivo.
2. En la app, copiar la "Signing Key". En Vercel (Preview de la rama), crear: `PHONE_GATEWAY_WEBHOOK_SECRET` (esa llave), `CRM_SMS_EXISTING_NUMBERS` (el 1400 completo), `PHONE_GATEWAY_DEVICE_ID` (opcional pero recomendado).
3. Aplicar `20261206180000_crm_phone_gateway_provider.sql` en la CRM (después de respaldo).
4. Registrar el webhook `sms:received` apuntando a la Preview + `/api/crm/incoming/phone-gateway`.
5. Desde TU número 8109, mandar un SMS al 1400. Debe aparecer en Cuarentena (canal SMS, remitente 8109) y como fila en `crm_message_provider_events` con `provider=phone_gateway`.

## Sugerencias para el Agent Gateway / registro de continuidad
- Registrar este estado como `SMS-1400: ENTRADA lista en código (inerte) · SALIDA bloqueada por migraciones sin aplicar · decisión del dueño 2026-12-06: teléfono como puerta de enlace`.
- Agregar al contrato del Gateway un campo `channel_state` por canal (SMS / WhatsApp / RCS) con valores `NOT_READY | CODE_READY | CONFIGURED | VERIFIED_INBOUND | VERIFIED_OUTBOUND`, para que ningún agente declare "listo" sin la evidencia correspondiente.
- Exigir que cada registro de prueba incluya el identificador verificable (id de evento del proveedor + id de la fila de `crm_messages`), nunca solo "enviado".
- Alerta de salud del teléfono: si no llega un latido o evento en N minutos, mostrar "teléfono sin señal" en la CRM.
- Corregir la numeración: el documento diario dice que la migración de la compuerta de envío no está validada; mantener la regla de no usar Telnyx para líneas móviles (ver arriba).

**ÚLTIMO PASO:** puente de ENTRADA establecido en código (inerte, CI verde). SALIDA: pendiente de migraciones. Nada activado, nada enviado, ninguna migración aplicada, Production intacto. Esperando configuración de variables, instalación de la app, aplicación de migración y prueba real de Miguel.
