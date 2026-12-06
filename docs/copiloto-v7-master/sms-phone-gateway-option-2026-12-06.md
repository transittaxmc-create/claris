# SMS del 1400 — opción "teléfono como puerta de enlace" (2026-12-06)

**Autor:** Claude (a pedido de Miguel: "1" = seguir con la opción 1)
**Rastreo:** Issue #87 / #155; Draft PR #156 (rama base); rama `rebuild/sms-phone-gateway-2026-12-06`
**Estado SMS: NOT READY.** Este documento no autoriza merge, Production, migraciones, activar proveedores, cambios de número/SIM/carrier/voz ni envíos.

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

## NO VERIFICADO (confirmar antes de cualquier uso real)
1. Esquema exacto de firma y nombres de cabeceras (`x-signature`, `x-timestamp`) y de campos (`sender`/`phoneNumber`, `messageId`, `sms:received`...) de la app que se elija. Lo implementado es una suposición razonable y está aislado en un solo archivo.
2. Qué app usar: candidatas de código abierto (p. ej. SMS Gateway for Android). Falta revisar su licencia, seguridad, permisos y mantenimiento. No se instaló nada.
3. Que el teléfono siga entregando en segundo plano (ahorro de batería, permisos de SMS en Android reciente) y que Verizon no filtre los envíos desde la app.
4. Que `delivered` llegue del informe de entrega real del teléfono. El código solo marca delivered con el evento `sms:delivered`.

## Riesgos conocidos
- Si el teléfono está apagado, sin datos o sin batería, no entra ni sale nada (hay que mostrar "sin señal del teléfono" en la CRM más adelante).
- El teléfono pasa a ser un punto único de falla y de seguridad: bloqueo, contraseña fuerte, sin root, app solo con permiso de SMS.
- Mensajes entrantes quedan en Cuarentena por diseño; ningún texto de un cliente dispara acciones.

## Secuencia para llegar a "listo" (cada paso con aprobación aparte)
1. Elegir y revisar la app (punto 2). 2. Confirmar el esquema real de firma (punto 1) y ajustar el adaptador. 3. Validar la migración en un entorno aislado/respaldo. 4. Variables en Vercel (solo nombres, nunca valores en chat/GitHub): `PHONE_GATEWAY_WEBHOOK_SECRET`, `CRM_SMS_EXISTING_NUMBERS`, `CRM_WEBHOOK_OWNER_ID`. 5. Vista previa del HEAD exacto. 6. Prueba de ENTRADA con un número propio hacia el 1400: debe aparecer en Cuarentena. 7. Autorización de un solo uso (AAL2) validada. 8. Una prueba de SALIDA individual aprobada. Solo entonces se considera operativo.

**ÚLTIMO PASO:** rama creada con adaptador de entrada inerte + pruebas verdes locales; esperando CI del HEAD exacto y revisión de Miguel. Nada activado, nada enviado.
