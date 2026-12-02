#!/usr/bin/env python3
"""Re-corrida del NEGATIVO A NIVEL SERVIDOR del claim canónico.

Para qué existe:
  La demostración aislada del 2026-12-02 corrió contra el build viejo del
  claim (head ccbb36a3 del PR #103, invalidado para firma) que SÍ devuelve
  filas inbound en el claim; quien bloqueó la entrante fue la guarda
  posterior al claim DEL VIGILANTE, no el servidor. Esa demostración vale
  como prueba de la guarda del vigilante, NO como prueba del predicado
  outbound-only del servidor.

  Este script mide EL SERVIDOR solo, sin vigilante de por medio: siembra su
  propio par QA (outbound + inbound, ids propios …e01/…e02, sin tocar las
  filas …d01/…d02 de la demostración), llama directamente a
  crm_claim_outbox_messages como service_role y verifica qué devolvió.

Veredicto:
  PASS  — el claim devolvió SOLO la outbound y la inbound quedó intacta
          ('queued', sin token): el predicado outbound-only del servidor
          está en su sitio.
  FAIL  — el claim devolvió la fila inbound: el predicado del servidor
          sigue pendiente (es el head corregido de ChatGPT). Es el
          resultado esperado mientras el entorno desechable corra el
          build ccbb36a3.

Cuándo correrlo:
  En cuanto el head corregido de ChatGPT (predicado outbound-only en el
  claim) aterrice en el entorno desechable de Vera, correr este script y
  registrar su veredicto en STATUS.md y en el cuerpo del PR #105.

Seguridad:
  - Solo toca la base DESECHABLE local (127.0.0.1:54329/crm_restore_test).
  - No crea send jobs, no envía nada, no llama al RPC de resultado.
  - Al terminar devuelve TODA fila que el claim haya tocado a su estado
    previo exacto (snapshot antes/después) y lo verifica.
  - El destino sale del entorno (QA_TEST_PHONE, solo dígitos). Sin la
    variable o con formato inválido, FALLA CERRADO antes de tocar la base.
  - La salida enmascara el destino (*** + últimos 4 dígitos).

Uso:
  QA_TEST_PHONE=<dígitos> /home/hatch/workspace/tools/venv/bin/python \
      tools/server-negative-rerun.py

Códigos de salida:
  0 = veredicto PASS · 3 = veredicto FAIL (predicado del servidor aún
  pendiente) · 2 = configuración ausente/inválida (fallo cerrado) ·
  1 = error de ejecución.
"""
import hashlib
import json
import os
import sys
import uuid as uuidlib
from datetime import datetime

import psycopg

DSN = dict(host="127.0.0.1", port=54329, user="postgres", dbname="crm_restore_test")

OWNER_ID = "00000000-0000-4000-8000-000000000001"  # usuario stub de Vera
DEVICE_ID = "amani-s26-ultra"
OUTBOUND_ID = "00000000-0000-4000-8000-000000000e01"
INBOUND_ID = "00000000-0000-4000-8000-000000000e02"
CORRELATION_ID = "00000000-0000-4000-8000-000000000ec0"
DEMO_OUTBOUND_ID = "00000000-0000-4000-8000-000000000d01"  # READY-FOR-SEND: jamás tocar
QA_TEXT = (
    "[QA-TEST] Sonda del negativo a nivel servidor (re-corrida). "
    "Mensaje sintético; no requiere respuesta."
)

STATE_COLS = (
    "id, direction, status, send_state, send_error, send_via,"
    " provider_status, provider_error_code, provider_message_id,"
    " dispatched_at, delivered_at, dispatch_attempts, dispatch_device_id,"
    " dispatch_claimed_at, dispatch_result_at,"
    " (dispatch_claim_token is not null) as has_claim_token"
)


def fail_closed(msg):
    print(f"[server-negative] CONFIG: {msg} — fallo cerrado, no se tocó la base.")
    sys.exit(2)


def main():
    phone = "".join(ch for ch in os.environ.get("QA_TEST_PHONE", "") if ch.isdigit())
    if not phone:
        fail_closed("QA_TEST_PHONE no está en el entorno")
    if not (8 <= len(phone) <= 15):
        fail_closed(f"QA_TEST_PHONE con longitud inválida ({len(phone)} dígitos; válido 8–15)")
    mask = "***" + phone[-4:]

    lines = []

    def say(line):
        clean = mask.join(str(line).split(phone))
        lines.append(clean)
        print(clean)

    say("[server-negative] re-corrida del negativo a nivel SERVIDOR — entorno desechable de Vera")
    say(f"[server-negative] fecha: {datetime.now().astimezone().isoformat()}")
    say(f"[server-negative] destino de la sonda: {mask} (desde QA_TEST_PHONE)")

    with psycopg.connect(**DSN) as conn:
        with conn.cursor() as cur:
            cur.execute("select set_config('request.jwt.claim.role','service_role', true)")

            def snapshot(ids):
                cur.execute(
                    f"select {STATE_COLS} from public.crm_messages where id = any(%s)",
                    (list(ids),),
                )
                cols = [d.name for d in cur.description]
                return {str(r[0]): dict(zip(cols, r)) for r in cur.fetchall()}

            def fmt(st):
                if st is None:
                    return "ausente"
                return (
                    f"dir={st['direction']} send_state={st['send_state']}"
                    f" intentos={st['dispatch_attempts']}"
                    f" token={'sí' if st['has_claim_token'] else 'no'}"
                )

            # 0) Snapshot previo de todo lo QA del dueño (incl. la demo).
            cur.execute(
                "select id from public.crm_messages where user_id=%s and qa_label='[QA-TEST]'",
                (OWNER_ID,),
            )
            qa_ids = [str(r[0]) for r in cur.fetchall()]
            watched = sorted(set(qa_ids) | {OUTBOUND_ID, INBOUND_ID, DEMO_OUTBOUND_ID})
            before = snapshot(watched)

            # Nunca sobrescribir IDs reservados ni reclamar otras QA pendientes.
            occupied_probe_ids = [i for i in (OUTBOUND_ID, INBOUND_ID) if before.get(i) is not None]
            if occupied_probe_ids:
                raise RuntimeError(
                    "reserved probe IDs already exist; refusing to overwrite: "
                    + ",".join(f"…{i[-4:]}" for i in occupied_probe_ids)
                )
            demo_before_preflight = before.get(DEMO_OUTBOUND_ID)
            if demo_before_preflight is None or demo_before_preflight["send_state"] != "sending":
                raise RuntimeError(
                    "READY-FOR-SEND demo row is missing or not in sending; refusing to run probe"
                )
            cur.execute(
                "select id from public.crm_messages "
                "where user_id=%s and is_test=true and status='approved' and send_state='queued' "
                "and lower(channel)='sms' and lane='sms_transport' "
                "and nullif(trim(coalesce(to_phone,'')),'') is not null "
                "and nullif(trim(coalesce(approved_reply,'')),'') is not null "
                "and public.crm_normalize_phone_for_dispatch(to_phone)="
                "public.crm_normalize_phone_for_dispatch(%s)",
                (OWNER_ID, phone),
            )
            preexisting_candidates = [str(r[0]) for r in cur.fetchall()]
            if preexisting_candidates:
                raise RuntimeError(
                    "pre-existing test-mode queued rows match QA_TEST_PHONE; refusing to claim them: "
                    + ",".join(f"…{i[-4:]}" for i in preexisting_candidates)
                )

            preference_evidence = (
                "[QA-TEST] Sonda de re-corrida del negativo a nivel servidor — "
                "número propio de Miguel, opt-in registrado por él"
            )
            cur.execute(
                "select sms_consent_status from public.crm_message_contact_preferences "
                "where user_id=%s and "
                "public.crm_normalize_phone_for_dispatch(phone)="
                "public.crm_normalize_phone_for_dispatch(%s)",
                (OWNER_ID, phone),
            )
            preference_statuses = sorted(r[0] for r in cur.fetchall())
            preference_created = False
            if "opted_out" in preference_statuses:
                raise RuntimeError("QA_TEST_PHONE has an opted-out preference; refusing to override consent")
            if not preference_statuses:
                cur.execute(
                    "insert into public.crm_message_contact_preferences"
                    "(user_id, phone, sms_consent_status, sms_consent_at, sms_consent_source, sms_consent_evidence)"
                    " values (%s,%s,'opted_in', now(), 'qa_server_negative_rerun', %s)",
                    (OWNER_ID, phone, preference_evidence),
                )
                preference_created = True
            elif any(status != "opted_in" for status in preference_statuses):
                raise RuntimeError(
                    "QA_TEST_PHONE has no unambiguous explicit opt-in; refusing to change existing preference"
                )

            for i in watched:
                say(f"[server-negative] antes: id=…{i[-4:]} {fmt(before.get(i))}")

            # 1) Siembra del par propio (sin tocar las filas de la demostración).
            cur.execute(
                "insert into public.crm_messages"
                "(id, user_id, channel, direction, lane, status, approved_at, send_state,"
                " to_phone, body, approved_reply, is_test, qa_label, qa_correlation_id, from_name, created_at)"
                " values (%s,%s,'SMS','outbound','sms_transport','approved', now(), 'queued',"
                " %s, '[QA-TEST] outbound de la sonda de re-corrida', %s,"
                " true, '[QA-TEST]', %s, 'Copiloto V7 QA', now() - interval '2 minutes')",
                (OUTBOUND_ID, OWNER_ID, phone, QA_TEXT, CORRELATION_ID),
            )
            cur.execute(
                "insert into public.crm_messages"
                "(id, user_id, channel, direction, lane, status, approved_at, send_state,"
                " to_phone, body, approved_reply, is_test, qa_label, qa_correlation_id, from_name, created_at)"
                " values (%s,%s,'SMS','inbound','sms_transport','approved', now(), 'queued',"
                " %s, '[QA-TEST] inbound de la sonda: jamás debe reclamarse para despacho',"
                " '[QA-TEST] respuesta inbound sintética de la sonda',"
                " true, '[QA-TEST]', %s, 'Copiloto V7 QA', now() - interval '1 minute')",
                (INBOUND_ID, OWNER_ID, phone, CORRELATION_ID),
            )
            say("[server-negative] siembra OK: par QA propio (…e01 outbound, …e02 inbound) + opt-in verificado")

            # 2) Claim directo al servidor (sin vigilante de por medio).
            request_id = str(uuidlib.uuid4())
            canonical = json.dumps(
                {
                    "owner": OWNER_ID,
                    "device": DEVICE_ID,
                    "limit": 5,
                    "testMode": True,
                    "allowedPhones": [phone],
                    "probe": "server-negative-rerun",
                },
                sort_keys=True,
            )
            request_hash = hashlib.sha256(canonical.encode()).hexdigest()
            cur.execute(
                "select id from public.crm_claim_outbox_messages(%s,%s,%s,%s,%s,%s,%s)",
                (OWNER_ID, DEVICE_ID, 5, request_id, request_hash, True, [phone]),
            )
            returned = [str(r[0]) for r in cur.fetchall()]
            unexpected = sorted(set(returned) - {OUTBOUND_ID, INBOUND_ID})
            if unexpected:
                raise RuntimeError(
                    "claim returned rows outside this probe; transaction rolled back: "
                    + ",".join(f"…{i[-4:]}" for i in unexpected)
                )
            say(f"[server-negative] claim devolvió {len(returned)} fila(s): {[f'…{i[-4:]}' for i in returned]}")
            returned_dirs = {}
            for rid in returned:
                cur.execute("select direction from public.crm_messages where id=%s", (rid,))
                row = cur.fetchone()
                returned_dirs[rid] = row[0] if row else "?"
                say(f"[server-negative]   devuelta id=…{rid[-4:]} direction={returned_dirs[rid]}")

            # 3) Veredicto.
            inbound_returned = [r for r, d in returned_dirs.items() if d == "inbound"]
            outbound_ok = OUTBOUND_ID in returned and returned_dirs.get(OUTBOUND_ID) == "outbound"
            after = snapshot(watched)
            inbound_state = after.get(INBOUND_ID)
            inbound_untouched = bool(inbound_state) and inbound_state["send_state"] == "queued" and not inbound_state["has_claim_token"]
            if not inbound_returned and inbound_untouched and outbound_ok:
                verdict = "PASS"
                say("[server-negative] VEREDICTO: PASS — el claim devolvió solo salientes; la inbound quedó intacta en 'queued' sin token. El predicado outbound-only DEL SERVIDOR está en su sitio.")
            else:
                verdict = "FAIL"
                say(
                    "[server-negative] VEREDICTO: FAIL — el claim del servidor devolvió fila(s) inbound "
                    f"({[f'…{i[-4:]}' for i in inbound_returned]}): el predicado outbound-only DEL SERVIDOR "
                    "sigue pendiente (head corregido de ChatGPT). La guarda del vigilante es, por ahora, "
                    "la única barrera efectiva — como ya quedó evidenciado en la demostración."
                )

            # 4) Limpieza exacta: las únicas filas reclamables eran las dos
            # filas propias de esta sonda (preflight rechazó cualquier otra).
            cur.execute(
                "delete from public.crm_messages where id = any(%s)",
                ([OUTBOUND_ID, INBOUND_ID],),
            )
            if cur.rowcount != 2:
                raise RuntimeError("probe message rows were not cleaned up exactly twice")
            cur.execute(
                "delete from public.crm_phone_dispatch_requests "
                "where request_id=%s and user_id=%s and device_id=%s",
                (request_id, OWNER_ID, DEVICE_ID),
            )
            if cur.rowcount != 1:
                raise RuntimeError("probe request ledger row was not cleaned up exactly once")
            if preference_created:
                cur.execute(
                    "delete from public.crm_message_contact_preferences "
                    "where user_id=%s and phone=%s and sms_consent_source='qa_server_negative_rerun' "
                    "and sms_consent_evidence=%s",
                    (OWNER_ID, phone, preference_evidence),
                )
                if cur.rowcount != 1:
                    raise RuntimeError("probe-created consent preference was not cleaned up exactly once")

            final = snapshot(watched)
            for i in watched:
                expected = None if i in (OUTBOUND_ID, INBOUND_ID) else before.get(i)
                if final.get(i) != expected:
                    preserved = False
                    raise RuntimeError(f"snapshot mismatch after cleanup for row …{i[-4:]}")
            demo_before, demo_final = before.get(DEMO_OUTBOUND_ID), final.get(DEMO_OUTBOUND_ID)
            demo_untouched = demo_before is not None and demo_final == demo_before
            say(f"[server-negative] fila de la demo (…d01, READY-FOR-SEND) intacta: {'sí' if demo_untouched else 'NO — REVISAR'}")
            if not demo_untouched:
                raise RuntimeError("READY-FOR-SEND demo row changed during probe")
            cur.execute(
                "select 1 from public.crm_phone_dispatch_requests where request_id=%s",
                (request_id,),
            )
            if cur.fetchone() is not None:
                raise RuntimeError("probe request ledger row was not removed")
            cur.execute(
                "select sms_consent_status from public.crm_message_contact_preferences "
                "where user_id=%s and public.crm_normalize_phone_for_dispatch(phone)="
                "public.crm_normalize_phone_for_dispatch(%s)",
                (OWNER_ID, phone),
            )
            final_preference_statuses = sorted(r[0] for r in cur.fetchall())
            expected_preference_statuses = [] if preference_created else preference_statuses
            if final_preference_statuses != expected_preference_statuses:
                raise RuntimeError("contact preference changed during probe cleanup")
            for i in watched:
                say(f"[server-negative] final: id=…{i[-4:]} {fmt(final.get(i))}")
            conn.commit()
            say("[server-negative] mensajes, ledger de claim y consentimiento QA restaurados; snapshot previo verificado.")
    return 0 if verdict == "PASS" else 3


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as e:  # error de ejecución: se reporta, no se disfraza
        print(f"[server-negative] ERROR: {e}")
        sys.exit(1)
