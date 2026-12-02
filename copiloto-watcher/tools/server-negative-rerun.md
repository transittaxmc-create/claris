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
