# Re-corrida del negativo a nivel SERVIDOR — qué es y cuándo corre

## Por qué existe

La demostración aislada del 2026-12-02 (ver `logs/demo-live-2026-12-02.log`)
corrió contra el build del claim aplicado en el entorno desechable de Vera:
el head `ccbb36a3` del PR #103, **invalidado para firma** porque su claim
admite `direction in ('inbound','outbound')`. En esa corrida, la fila
inbound sembrada **sí fue devuelta por el servidor** y quien la bloqueó fue
la **verificación posterior al claim del vigilante** (guarda local), sin
send job y sin envío.

Por tanto, con precisión:

- La demostración **SÍ prueba** la guarda del vigilante: ni con un servidor
  defectuoso puede despacharse un entrante por este camino.
- La demostración **NO prueba** el predicado outbound-only **del servidor**.
  Ese predicado es el head corregido de ChatGPT para el PR #103 y **sigue
  pendiente**: no es código del vigilante.

## Qué hace la sonda (`tools/server-negative-rerun.py`)

Mide el servidor solo, sin vigilante de por medio, en la base desechable
(`127.0.0.1:54329/crm_restore_test`):

1. Lee el destino de `QA_TEST_PHONE` (entorno; solo dígitos). Sin variable
   válida, **falla cerrado** sin tocar la base.
2. Toma snapshot de todas las filas `[QA-TEST]` del dueño stub.
3. Siembra su propio par QA — outbound `…e01`, inbound `…e02` — sin borrar
   ni tocar las filas de la demostración (`…d01` READY-FOR-SEND queda
   intacta y la sonda lo verifica al final).
4. Llama directamente a `crm_claim_outbox_messages` como `service_role`
   (modo test, allowlist = destino de la sonda) y lee la `direction` real
   de cada fila devuelta.
5. Veredicto:
   - **PASS (exit 0):** el claim devolvió solo la outbound y la inbound
     quedó intacta en `queued`, sin token → el predicado del servidor está
     en su sitio.
   - **FAIL (exit 3):** el claim devolvió alguna inbound → el predicado del
     servidor sigue pendiente. Es el resultado esperado mientras el entorno
     corra el build `ccbb36a3`.
6. Restaura al snapshot previo toda fila ajena que el claim haya tocado
   (la inbound de la demostración vuelve a `queued` sin token) y elimina
   al cerrar las filas propias de la sonda, cuyo snapshot previo era
   "ausente": el entorno queda sin rastros que un ciclo posterior pudiera
   reclamar por error. No crea send jobs, no envía nada, no llama al RPC
   de resultado.

## Cuándo se corre

En cuanto el **head corregido de ChatGPT** (predicado outbound-only en el
claim) aterrice en el entorno desechable de Vera:

```bash
QA_TEST_PHONE=<dígitos> /home/hatch/workspace/tools/venv/bin/python \
    tools/server-negative-rerun.py
```

El veredicto se registra entonces en `STATUS.md` y en el cuerpo del
PR #105, y este pendiente se cierra con esa evidencia.

## Estado al 2026-12-02 (esta entrega)

- Definición viva del claim en el entorno desechable, verificada por Bruno
  en esta corrida: sigue conteniendo `m.direction in ('inbound','outbound')`
  → el head corregido **todavía no** ha aterrizado en el entorno.
- La sonda quedó escrita, ejecutada una vez contra el entorno actual para
  validar el instrumento, con el veredicto esperado **FAIL (exit 3)**: el
  servidor devolvió la fila inbound de la sonda. Estado restaurado y fila
  de la demo intacta, según la propia salida de la sonda.
- El negativo a nivel servidor queda **agendado**, no cerrado.


---

## CRM 11 — endurecimiento de seguridad y limpieza (2026-12-02)

La migración corregida ya está en el PR #103, head `2842524a1c992caec9c92654b18d16f332d3f603`, y su workflow GitHub Actions #38 (`46968186425`) pasó los source checks y la integración PostgreSQL 16 desechable. La sonda de Vera sigue siendo una comprobación separada del entorno restaurado.

Antes de ejecutarse, la sonda ahora:
- Se niega a sobrescribir si los IDs reservados `…e01` / `…e02` ya existen.
- Se niega a reclamar otras filas `is_test=true` / `queued` / aprobadas que coincidan con el teléfono de prueba.
- Exige que la fila de demostración `…d01` exista y permanezca en `sending` (READY-FOR-SEND).
- No sobrescribe un consentimiento existente: si hay `opted_out` o estados no explícitos, aborta. Si no existe preferencia, crea una temporal identificada para la sonda y la elimina al cerrar.

Al terminar, elimina solo las dos filas sintéticas propias, el registro de claim creado por su `request_id` y, si fue creada por la sonda, la preferencia temporal. Verifica que el snapshot previo de todas las demás filas QA y de la demo quede idéntico. Si aparece una fila reclamada fuera del par propio o falla cualquier limpieza/verificación, la transacción se revierte; no se afirma PASS.

**Siguiente ejecución:** Bruno debe correr esta versión desde el entorno desechable de Vera contra la migración corregida del PR #103. Registrar el log sanitizado y el resultado. No tocar producción ni ejecutar el envío físico desde el S26.

---

## CIERRE — ejecutada en el entorno de Vera contra la migración corregida (2026-12-02, Bruno)

- **Hecho.** La migración corregida del PR #103 (head `2842524a1c992caec9c92654b18d16f332d3f603`) se aplicó sobre el entorno desechable de Vera (`crm_restore_test`), que corría el build `ccbb36a3`. Definición viva verificada tras aplicar: el claim ya no contiene ninguna mención a `inbound` (claim fresco y replay con `direction = 'outbound'` y consentimiento `'outbound'` explícito).
- **Resultado de la versión endurecida: PASS (exit 0).** El claim devolvió exactamente 1 fila — la saliente sembrada `…e01` — y **cero** entrantes: la inbound sembrada `…e02` quedó intacta en `queued`, sin token, con consentimiento, allowlist y HMAC válidos en juego. Log sanitizado: `logs/server-negative-rerun-2026-12-02-hardened-2842524a.log`. La sonda original de Bruno, corrida en la misma sesión contra el mismo servidor corregido, también dio PASS (exit 0): `logs/server-negative-rerun-2026-12-02-post-2842524a.log`.
- **Reparación previa (una línea):** la versión endurecida versionada traía un defecto de sintaxis en la línea 194 (token `undefined` donde iba el comentario de siembra; no compilaba). Se reparó mínimamente (comentario + llamada restaurados, sin ningún otro cambio) y esa es la versión ejecutada y entregada en el PR.
- **Preflight y la fila `…d02`:** el preflight endurecido rechaza filas QA reclamables preexistentes; la inbound de la demostración (`…d02`) era una. Se aparcó solo durante la corrida (is_test→false como service_role, snapshot previo de 50 columnas) y se restauró después con igualdad verificada en las 50 columnas. La demo READY-FOR-SEND (`…d01`) no se tocó en ningún momento.
- **Limpieza verificada dos veces:** la propia sonda (par sintético y ledger de claim eliminados, snapshot exacto verificado) y el snapshot independiente posterior de Bruno (estado idéntico al previo a todo el trabajo).
- **El negativo a nivel servidor queda CERRADO con esta evidencia.** La pausa del envío QA sigue vigente hasta la decisión de ChatGPT.