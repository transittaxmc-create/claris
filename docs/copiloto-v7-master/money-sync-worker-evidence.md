# Money Sync Worker — Evidence

**Fecha:** 2026-12-03 · **Tipo:** inspección de SOLO LECTURA (nada ejecutado contra cuentas reales, nada modificado, ningún PR fusionado)
**Commit revisado (main):** `e3fc34ac1fcea1c0300c036024bf8d73f3b2825e` — el blob de `app/api/bank/sync-request/route.ts` en ese commit (SHA `1905595d78c5655664ef4e27e060677c6b2e03df`) coincide palabra por palabra con las copias locales inspeccionadas.
**Rama de este documento:** `docs/money-sync-worker-evidence` (rama de documentación; NO es main, no despliega producción).

## Corrección a la premisa (con evidencia)

El código actual de `app/api/bank/sync-request/route.ts` **ya NO guarda la solicitud de sincronización en Supabase**. Desde la «Fase 2» (2026-11-13) la marca vive en el **Blob privado de Vercel** de la propia app. Lo suspendido en la práctica es: (a) el proyecto viejo de Supabase `zrcnpmipdhpjdjkfrrgt` (HTTP 402 por cuota de egress desde el 2026-11-10 — afecta solo a la ruta legacy del register, ya bypasseada) y (b) el **Blob store de la app** (auditoría del 2026-12-01) — que es exactamente donde la marca vive hoy. El fallo real, según el log, está en el canal de la marca (app/Blob), **antes** de que Plaid sea invocado: la ruta a pedido no completa desde el **2026-11-18**.

## 1. Qué proceso detecta las solicitudes y dónde las busca

- El hook `plaid-sync-on-demand` (`~/hooks/definitions/plaid-sync-on-demand.json`: `enabled: true`, `poll_interval_secs: 60`, `script_timeout_secs: 600`) corre `~/hooks/scripts/plaid-sync-on-demand.sh`, que ejecuta **una pasada** de `timeout 560 python3 ~/workspace/plaid-sync/check_sync_request.py`, serializada con `flock -n` (si otra pasada corre, sale en silencio).
- `check_sync_request.py`, función `fetch_mark()` (líneas 39–56): hace **GET a `https://claris-lime.vercel.app/api/bank/sync-request`** (constante `MARK_URL`, línea 25), hasta 3 intentos por pasada, y devuelve `body["requested_at"]` o `None`.
- Del lado de la app, `route.ts`: el POST del botón SYNC escribe `{"requested_at": <ISO now>}` con `put()` de `@vercel/blob` en el pathname **`bank/sync-request.json`** (acceso privado, `allowOverwrite: true`); el GET lo lee con `get()` y lo devuelve (o `null`).
- La lectura vieja contra Supabase (`app_state?id=eq.sync_request`) sobrevive solo en el bloque dry-run del script del hook, no en la pasada normal.

## 2. Autenticación (contra Supabase y contra cada destino)

- **Canal de la marca (VM → app): SIN credencial alguna.** `fetch_mark()` manda únicamente el header `Cache-Control: no-cache`. Por diseño: el comentario de `route.ts` dice «La marca es solo una fecha; no lleva ningún dato de cuentas».
- **App ↔ Blob:** variable de entorno del servidor **`BLOB_READ_WRITE_TOKEN`** (verificada en POST y GET de `route.ts`; si falta: POST → 503, GET → `null`).
- **plaid_daily.py ↔ Supabase viejo (ruta legacy):** archivo `~/workspace/plaid-sync/supabase.json`, claves `url` (= `https://zrcnpmipdhpjdjkfrrgt.supabase.co`) y **`anon_key`**; `sb_request()` manda headers `apikey: <anon_key>` y `Authorization: Bearer <anon_key>`. Es la llave **anon**, no service_role.
- **Destino CRM (ruta ACTIVA desde 2026-11-29):** sección `crm` de `supabase.json` = `{url: https://mimgwleghecseoymgdug.supabase.co, key: "connector:custom.supabase-crm-bank-sync", table: "bank_state", publishable: sb_publishable_…}`. En `crm_store.py` (`_surrogate_for()` / `_resolved_key()`): la credencial real (service_role del CRM) **nunca vive en un archivo** — se resuelve un sustituto `hsurr:*` vía `dynamic_credentials` desde la Bóveda Segura; headers: `apikey: <publishable>` y `Authorization: Bearer <sustituto service_role>` (el service_role JWT en Authorization es quien salta RLS).
- **publish_snapshot.py → app:** POST a `https://claris-lime.vercel.app/api/bank/publish` con header **`x-bank-key`**, cuyo valor sale del archivo local `bank-publish-key.txt` (64 bytes, permisos 600).
- Ningún valor de llave o token aparece en este documento.

## 3. Deduplicación: cómo identifica una solicitud nueva y evita procesarla dos veces

- Marca de agua local: `~/workspace/plaid-sync/sync-request-watermark.json` = `{"handled": "2026-11-18T02:12:22.710Z"}`.
- `check_sync_request.py`, `main()` (líneas 59–81): si no hay marca → sale 0 en silencio. Si `handled and requested <= handled` → sale 0 **sin correr nada** (comparación de strings ISO; igual o más vieja = ya atendida). Solo una marca **estrictamente más nueva** dispara el sync.
- Corre `plaid_daily.py` **una vez** (subprocess, timeout 900 s); `ok = returncode == 0`. **Solo si ok escribe la watermark** `{"handled": requested}`; si falla, devuelve 1 y la watermark **no avanza** → la siguiente pasada reintenta la misma marca.
- Serialización extra: el `flock` del hook y, en `plaid_daily.save_json()`, archivos tmp únicos por PID para que el on-demand y el cron no se pisen.

## 4. Confirmación de que Plaid terminó y de que los movimientos quedaron escritos

- `plaid_daily.plaid_sync()`: pagina el CLI `plaid transactions-sync --count 500` con `--cursor-map-json` hasta `has_more == false`; si Plaid no devuelve JSON o devuelve `ok: false`, lanza `RuntimeError` (nada se da por bueno). Después refresca balances con `plaid accounts`.
- Confirmación de escritura, en dos capas:
  - `publish_snapshot.publish()`: fusiona el delta en la caché local `register-cache.json` y entrega a **dos destinos — basta que UNO acepte**: (a) `bank_state` del CRM vía `crm_store.push()` (upsert solo si cambió el hash sha256 del JSON canónico; ok solo con HTTP 200/201/204) y (b) el Blob de la app vía POST `/api/bank/publish` (ok solo con HTTP 200 **y** `body.ok == true`). Si ninguno acepta → devuelve error y **no persiste caché ni cursor**.
  - `plaid_daily.main()`: con la ruta CRM activa difiere el avance (`defer_store_save=True`); solo si `publish` empieza con `"ok"` guarda el store con cursores/imported avanzados. Su código de salida es 0 solo si `cloud` empieza con `"ok"`/`"pendiente"` **o** `publish` empieza con `"ok"`; en caso contrario sale 1 → `check_sync_request` no marca la solicitud como atendida.

## 5. Manejo de errores y cursores de Plaid (sin adelantar el cursor)

- Regla explícita en `plaid_daily.py` (comentario junto a `cloud_ok`): «solo se avanza el cursor/imported si los movimientos llegaron a la nube. Si Supabase falla (p. ej. 402 por cuota), NO avanzar: el próximo sync re-descarga esos movimientos en vez de perderlos» — cita el apagón del 2026-11-10 (`exceed_egress_quota`). En código: `if cloud_ok: store["cursors"] = next_cursors; store["imported"] = imported`; si no, el store se guarda solo con `last_run` y el resultado anota «(cursor retenido, se reintentará)». La misma regla rige en la rama CRM diferida y en `publish_snapshot` (caché y cursor se guardan solo tras entrega aceptada).
- Los cursores viven en `store.json` (de `plaid_daily`) y, para la ruta de publicación, en `publish-state.json` (cursores propios + `crm_hashes`). Dedupe doble: mapa `imported` por `transaction_id` de Plaid y fusión por `bankRef`; las correcciones manuales (`isManuallyEdited`) nunca se pisan.
- En `check_sync_request.py`: si el sync falla, la watermark no avanza (punto 3); el handler de excepciones anota `error: …` en el log y sale 0 para no tumbar el loop; el hook solo despierta al agente tras 3 fallos seguidos.

## 6. Pruebas realizadas y resultados (esta inspección)

- **Inspección estática completa** de los archivos listados abajo (código, watermark, log, store, publish-state) — sin ejecutar `check_sync_request.py`, sin ejecutar `plaid_daily.py`, sin sondas vivas contra el endpoint, sin sincronizaciones con cuentas reales.
- **Contraste con GitHub `main`** (solo lectura, vía conector): el `route.ts` desplegado en el commit `e3fc34ac1fcea1c0300c036024bf8d73f3b2825e` coincide palabra por palabra con las copias locales.
- **Análisis del log** `sync-request.log` (2,208 líneas): 288 líneas `ran_sync ok=True`, 252 `ran_sync ok=False`, 1,578 líneas `error:`. La **última** línea `ran_sync` es la 1737: `requested_at=2026-11-18T02:12:22.710Z ran_sync ok=True` — coincide exactamente con la watermark. Después de eso, **solo errores**: largas rachas de `error: HTTPError: HTTP Error 402: Payment Required` y, en lo más reciente, `error: IncompleteRead` / `error: RemoteDisconnected`. Esos errores ocurren en `fetch_mark()` — al **leer la marca** desde el endpoint de la app — es decir, el sync ni siquiera arranca.
- **Evidencia de que la ruta automática sí entrega hoy:** `publish-state.json` trae `crm_last_publish = 2026-12-03T22:55:51Z` y `store.json` `last_run = 2026-12-03T22:55:48Z`, con 4 cursores y 11,957 transaction_ids en `imported`. Es decir: el sync automático (cron de 10 min) publica al CRM con normalidad; lo roto es solo el canal de la marca del botón SYNC.
- **Nota de atribución (inferencia, no hecho probado desde el código):** `route.ts` **nunca devuelve 402** (POST solo puede dar 503/502; GET devuelve 200 con `null` ante cualquier fallo interno), así que el 402 lo produce la capa de plataforma frente a la función, consistente con el estado suspendido de la app/Blob.

## 7. Recomendación técnica para eliminar la dependencia suspendida (sin romper el trabajador)

Reutilizar el canal que **ya está vivo y probado por este mismo trabajador**: la tabla **`bank_state`** del proyecto CRM (`mimgwleghecseoymgdug`), que recibe publicaciones con éxito hoy mismo.

- **Contrato:** una fila nueva en `bank_state` con `id = 'sync_request'` y `data = {"requested_at": "<ISO UTC>", "nonce": "<uuid>"}`. La tabla ya tiene la forma `(id, data, updated_at)` → **cero tablas nuevas, cero migraciones**.
- **Quién escribe:** el POST de `app/api/bank/sync-request/route.ts`, que en vez de (o además de) `put()` al Blob haría upsert de esa fila. Requiere una credencial server-side del proyecto CRM como variable de entorno en Vercel (la ruta ya es server-side; la llave nunca toca el cliente) y que `bank_state` siga **sin políticas anónimas** (lección del 2026-11-29: nada de abrir RLS para «arreglar» avisos).
- **Quién lee:** `check_sync_request.fetch_mark()` pasaría a leer con el mecanismo que ya existe en `crm_store.probe()`: `GET /rest/v1/bank_state?select=id,updated_at,data&id=eq.sync_request` autenticado con el sustituto de la Bóveda (`crm_store._resolved_key()`) — **ninguna credencial nueva en la VM**, lecturas de ~100 bytes, misma disciplina anti-cuota.
- **Idempotencia intacta:** el trabajador conserva su watermark local; procesa solo si `requested_at > handled` (estricto) y la avanza solo tras salida 0 de `plaid_daily.py`. El `nonce` protege contra una marca reescrita con el mismo timestamp.
- **Transición sin romper nada:** durante el cambio, `fetch_mark()` toma el **máximo** entre la marca del CRM y la del Blob (cualquiera de los dos canales puede disparar; ninguno puede duplicar, porque la watermark manda). `plaid_daily.py` y `publish_snapshot.py` no se tocan; la interfaz de `fetch_mark()` (devuelve un ISO o `None`) no cambia. El cron automático de 10 minutos ni usa la marca.
- **Descartado:** volver a apuntar la marca a `zrcnpmipdhpjdjkfrrgt` (suspendido, 402 desde el 2026-11-10) o resucitar el servicio systemd (retirado a propósito). Un archivo local tampoco sirve de puente: el botón vive en la app del teléfono y el trabajador en la VM; el puente tiene que ser una nube viva, y `bank_state` es la única verificada funcionando hoy.

## Archivos inspeccionados (SHA-256)

| Archivo | SHA-256 |
|---|---|
| `~/workspace/plaid-sync/check_sync_request.py` | `b713a82c3cd18c69c514dfd464e7012c083a1a302854621394afb60edb8b46de` |
| `~/workspace/plaid-sync/plaid_daily.py` | `8519b80f2f3cf50faa61fa2c2203fd9d2ceb41a106278d7a424faf53ebf5851a` |
| `~/workspace/plaid-sync/publish_snapshot.py` | `197b4e8d78e661a77bc81d43e52e1c00b73504bc2d4ce1aed440f9cfce998176` |
| `~/workspace/plaid-sync/crm_store.py` | `f8b92f9477bcce64bb29a7bc15024459e766940b81f6b9c8575e51e1621b388d` |
| `~/workspace/plaid-sync/supabase.json` (solo estructura; valores no revelados) | `740d63aff2a8eb73098eb72b0f1e9c1f6b93fc3dab37b4d0c7e114eab8bae9af` |
| `~/workspace/plaid-sync/sync-request-watermark.json` | `062d56206b5066b4784e28e87f7a603161325bd669d24a4839c6917ae60ddb98` |
| `~/workspace/plaid-sync/sync-request.log` | `5ccc494beff390973c30947e844b74ef628f6cdcb4e45231307974e43194b2a5` |
| `~/workspace/plaid-sync/store.json` | `3dd452afaf092e467dfd40bfec367d08dcd9df1281c17d8f0d4941ab2c9d1f6c` |
| `~/workspace/plaid-sync/publish-state.json` | `4ff7f19edc5378cb6b821a173d319a6cdf26c3459f5e95abaf4239e339aeeecd` |
| `~/hooks/scripts/plaid-sync-on-demand.sh` | `57e120a673143eb0475107cf8c0403dd36b4cfe07ae2ba5dbfd9e7d605cfe13d` |
| `app/api/bank/sync-request/route.ts` (copias locales idénticas en claris-p0-dinero, claris-fusion, claris-refresh-zero, claris-push, claris-fix-work) | `8278e749892e64303b4917149647bfc011417ff711e69d13c6fdc09b5a28c5bc` |

## Lo que NO se verificó (explícito)

No se ejecutó `check_sync_request.py`, ni `plaid_daily.py`, ni ninguna sonda viva contra el endpoint. El estado del canal se evidencia por el código, la watermark y el log. Que la suspensión del Blob sea la causa directa de los 402 es una inferencia fundamentada (el código de la ruta nunca emite 402), no un hecho demostrado desde dentro del código.
