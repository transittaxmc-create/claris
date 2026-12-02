# STATUS — Vigilante de despacho SMS del CRM (Copiloto V7)

**Estado (2026-12-02):** código completo y probado localmente con mocks —
21/21 pruebas verdes (`npm test`, node --test, cero dependencias).
Cero llamadas a la base viva, cero envíos reales.

**Contrato que implementa:**
- Claim canónico `crm_claim_outbox_messages` (claim-token), service_role,
  idempotencia atada a request_id + request_hash + device + test_mode +
  allowlist normalizada.
- **Corrección outbound-only aplicada (Miguel, 2026-12-02):** solo mensajes
  SALIENTES aprobados son reclamables. Ningún mensaje entrante puede
  reclamarse jamás, ni en el claim ni en el replay. La ingestión de entrantes
  no se toca. (El head `ccbb36a3` del PR #103 quedó invalidado para firma por
  admitir inbound; este vigilante se construye contra el contrato corregido.)
- HMAC según `lib/crm/phone-dispatch-security.ts` (SHA256 sobre
  `timestamp + "." + requestId + "." + raw`, ventana ±300 s, comparación en
  tiempo constante).
- Resultado vía `crm_record_outbox_dispatch_result` con outcome `'sent'`
  SIN `delivered_at`: la aceptación del teléfono nunca se confunde con la
  entrega del carrier. El RPC de recibo de carrier jamás se llama para un
  SMS enviado desde el teléfono.
- Modo test por defecto; modo live bloqueado por bandera; lista de
  protegidos que nunca recibe envíos (Mr. Shah jamás recibe mensajes).

**Lo que este código NO prueba todavía:**
- El despacho automático real del Samsung S26 Ultra. Eso se verifica en el
  ciclo aislado completo sobre el entorno desechable (restauración de Vera):
  claim outbound aprobado → envío desde el S26 → resultado registrado.

**Punto abierto:**
- La definición de `crm_record_outbox_dispatch_result` NO está en la
  migración del PR #103 (define solo 4 funciones). La firma usada aquí viene
  de las llamadas en las pruebas de integración del PR; los outcomes
  {'sent','failed'} están por confirmar contra la cadena de migraciones
  (lo resuelve la restauración desechable de Vera).
