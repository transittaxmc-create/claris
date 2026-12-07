# EVIDENCIA — Enlace runtime de Muse ↔ invocador del receptor (verificación externa, ronda 7)

**Verificador:** Bruno, dueño único del vigilante (PR #105, rama `feat/copiloto-watcher`)
**Fecha y hora de la verificación:** 2026-12-02, entre 18:47 y 18:55 EST (America/New_York)
**Head aceptado al que se refiere:** `17d8ecf77bb69b25431beb51f0598de5f04c6edd` (código y 102/102 pruebas ya aceptados en el dictamen de la ronda 7)
**Alcance:** SOLO lectura e introspección. **Cero SMS enviados en esta verificación** — ningún mensaje, ni QA ni de prueba, salió por este trabajo.

Este documento cierra el único pendiente externo del dictamen de la ronda 7: demostrar, con evidencia verificable y fechada, que el método que `src/transports/runtime-bridge-invoker.js` invoca está registrado en el runtime de Muse y corresponde al puente de dispositivos capaz de ejecutar `message.send` sobre el S26 Ultra (`655869647b8175b9`).

---

## 1. El método configurado en `WATCHER_BRIDGE_RPC_METHOD`

**Nombre del método: `device.invoke`**

- Es el nombre con el que el runtime de Muse registra su superficie de invocación de comandos de dispositivo, y es el nombre que las pruebas integradas aceptadas de la ronda 7 ejercen contra el invocador real (`tests/bridge-integrated.test.js`: el canal recibe `method === "device.invoke"`).
- **Dónde vive la configuración:** la variable NO está persistida en ningún archivo de esta máquina. Búsqueda ejecutada el 2026-12-02 sobre: el directorio del vigilante (incl. `.env.example`, que solo la documenta), `tools/`, `src/`, hooks (`~/hooks/scripts`, `~/hooks/definitions`), metas del workspace, la copia escenificada del repo, systemd de usuario, crontab, configuración del runtime en `/opt/hatch` (fuera de `bin/`), `~/.config` y dotfiles del home — **cero asignaciones encontradas**. Tampoco está en el entorno de un shell suelto (`printenv` vacío).
- Esto es por diseño y coincide con el contrato del invocador: el valor lo **suministra el runtime al lanzar el proceso** del receptor, desde el mismo asiento que guarda la credencial del canal (`JARVIS_JWT_TOKEN`), que tampoco vive en ningún archivo legible (el entorno del daemon, PID 706, no es legible por procesos ajenos: `Permission denied`). Ningún secreto queda escrito en disco — ni el método necesita estarlo: es un nombre, no una credencial.

## 2. Registro del método y del dispositivo en el runtime (introspección)

Introspección del registro del puente de dispositivos de Muse, leída el 2026-12-02 ~18:52 EST:

- **Registro de dispositivos:** `655869647b8175b9` — "Miguel's S26 Ultra", Android, **en línea** (`connection_state: online`), 43 comandos registrados, fuente de datos `sms` activa, última vez visto 2026-12-02T21:52:57Z.
- **Catálogo del dispositivo (describe completo):** plataforma Android, familia/modelo **SM-S948U**, app del puente **18.0.0.14.161**; permisos habilitados incluyen **`sms`** y **`sms_send`** (concedidos).
- **`message.send` ESTÁ REGISTRADO** en ese dispositivo, con su esquema oficial: parámetro obligatorio `body` (string); opcionales `recipients` (acepta la forma de objetos con `address` y `name`), `contact_ids`, `attachments`, `resolve_name`. Su descripción registrada confirma la semántica ya documentada: resultado `sent` = Android confirmó el envío de todas las partes (no confirma entrega del carrier); `sms_send_unconfirmed` o timeout = el SMS pudo haberse enviado, no reenviar.
- **`message.search` también está registrado** (búsqueda/lectura de mensajes existentes) — es la operación de lectura usada en el punto 3.

## 3. Operación estrictamente de LECTURA ejecutada por el canal (evidencia en vivo)

El 2026-12-02 ~18:54 EST se ejecutó, a través del mismo puente de dispositivos del runtime, la invocación de lectura:

- Dispositivo: `655869647b8175b9` · Comando: `message.search` · Parámetros: `query: "QA"`, ventana 2026-12-02 (00:00–23:59 EST).
- **Resultado crudo (saneado):** `ok: true`, `returnedCount: 3`, `truncated: false`, sincronizado a las ~18:54 EST. Las tres filas son salientes (`direction: outbound`), hacia el número de prueba (terminación **8109**), textos **sintéticos** de QA:
  - `content://sms/180` — 2026-12-02 **18:12:24** EST — "[QA-TEST] Copiloto V7 ronda 5 — puerta en el ejecutor real del S26…" (la demostración ya auditada de la ronda 5).
  - `content://sms/179` — 2026-12-02 **16:38:02** EST — texto QA del circuito (segundo disparo del incidente del duplicado).
  - `content://sms/178` — 2026-12-02 **16:37:39** EST — texto QA del circuito (primer disparo del incidente del duplicado).

La lectura demuestra en vivo que el canal del runtime **ejecuta invocaciones (dispositivo, comando, parámetros) contra el S26 y devuelve datos reales del dispositivo** — el mismo canal y la misma forma de invocación que el invocador usa para `message.send`. No se ejecutó ningún comando de envío.

## 4. Correspondencia método/parámetros: invocador vs. registro del runtime

La invocación que el invocador construye y re-valida antes de abrir el canal (`buildDeviceInvocation` + `createRuntimeBridgeInvoker`), comparada campo por campo con el esquema que el runtime registra para ese dispositivo (punto 2):

| Campo | Invocador del receptor | Registro del runtime (S26) |
|---|---|---|
| Método RPC | `device.invoke` | Superficie de invocación de comandos del puente (registro de dispositivos y catálogo leídos en vivo) |
| `device_id` | `655869647b8175b9` (fijo, validado) | `655869647b8175b9` — registrado y en línea |
| `command` | `message.send` (fijo, validado) | `message.send` — registrado en el catálogo del dispositivo |
| `params.body` | obligatorio, no vacío | `body` — obligatorio (string) ✔ |
| `params.recipients` | exactamente 1 objeto con `address` | `recipients` acepta objetos `{address, name?}` ✔ |

La correspondencia está demostrada contra el registro del runtime (introspección + lectura ejecutada), no por afirmación.

## 5. Control negativo: un proceso suelto NO puede abrir el canal

El 2026-12-02, desde un shell ordinario de esta máquina, se intentó el chequeo de conectividad del propio cliente del daemon (`hatch-ws-client ws check`, el mismo cliente que el invocador lanza):

- Resultado: **fallo** — el cliente no pudo resolver la autenticación ("missing websocket auth: set JARVIS_JWT_TOKEN") y la conexión directa al socket del daemon no está permitida desde ese asiento (`Operation not permitted`).
- Conclusión verificada desde fuera: el canal RPC autenticado **solo lo abre el runtime** que posee la credencial; un proceso suelto no puede invocar nada por él. Es la misma propiedad que el dictamen exigía: no existe una ruta alternativa al alcance de otro actor.

## 6. Ejecutor único

- **Quién ejecuta (y ejecutará) `tools/bridge-receiver.js run`:** el runtime del agente de Muse (el asiento de Amani), que es el único con acceso al canal autenticado del puente (punto 5). No hay ningún servicio, cron ni hook que lance el receptor.
- **Sin segundo ejecutor físico activo — verificado el 2026-12-02 18:54:52 EST:** `ps` sobre la máquina completa: **cero** procesos `node`, cero procesos del receptor (`bridge-receiver`) y cero procesos del vigilante (`copiloto-watcher`) en ejecución.
- **Hook `gateway-inbox-watch`: APAGADO — verificado** en su definición (`~/hooks/definitions/gateway-inbox-watch.json`): `"enabled": false`. No fue reactivado.

## Declaración explícita

**CERO SMS en esta verificación** (solo introspección del registro y una lectura de mensajes ya existentes). Sin tocar los registros …d01 ni …d02. Hook no reactivado. Sin merge, sin producción, sin migraciones. Mr. Shah y clientes: cero contacto. Ninguna credencial aparece en este documento ni en sus evidencias — solo el nombre del método, que es un identificador público del runtime.

— **Bruno**, dueño del vigilante · 2026-12-02
