# §200 Punto 4 — Archivar SMS enviados a mano (Samsung)

## Qué existía
- Red cero-pérdida (cron 5 min): lee el Samsung y registra salientes en su libro local, en silencio. No escribe al CRM.
- Aviso-mensajes (cron 5 min): solo entrantes.
- Despachador SMS (cron 2 min): baja historial InfiniReach (llave aún no configurada en Vercel) y ZapClaw, y despacha la cola aprobada. No lee enviados del Samsung.
- Puerta CRM `/api/crm/incoming`: ya aceptaba `direction:"outbound"` (§161) con dedupe por `ext_id` y enlace al outbox, pero archivaba con la hora de bajada, no la original.

## Qué se hizo local (sin publicar, sin enviar a clientes)
- `lib/crm/samsung-sent-archive.ts`: convierte la lectura `message.search` en payloads de archivo. Solo salientes 1-a-1 de la línea de negocio, con texto, id y hora; dedupe por `samsung:<messageId>`; orden viejo→nuevo.
- `lib/crm/incoming-webhook-handler.ts`: el saliente acepta `occurredAt`/`timestampMs` (hora original). `created_at`, `sent_at` y `provider_status_at` usan esa hora; el dedupe contra el outbox mira ±10 min alrededor de la hora original. Hora inválida/futura/>30 días = 400, no se archiva con hora inventada.
- `scripts/samsung-sent-archive.mjs`: CLI seca (stdin JSON → payloads). No hace red.
- `tests/samsung-sent-200.test.ts`: 3 pruebas verdes.

## Lo que falta para encenderlo (paso de activación, no hecho)
1. Publicar este cambio con el lote aprobado.
2. Añadir al cron despachador (cada 2 min) un paso: leer enviados del Samsung (ventana corta, p. ej. 1 h; el dedupe hace seguro el solape), pasarlos por el transformador y POST firmado a `/api/crm/incoming`. La firma usa `CRM_WEBHOOK_SECRET`, que hoy vive solo en Vercel: hace falta una vía firmada del lado servidor (como las rutas poll de InfiniReach/ZapClaw con el secreto de despacho) para que el cron no necesite ese secreto en texto.
3. Prueba en el teléfono de Miguel: enviar un texto a mano y verlo archivado en Copiloto con su hora original, una sola vez.
