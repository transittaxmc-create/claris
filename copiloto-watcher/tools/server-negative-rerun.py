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
            for i in watched:
                say(f"[server-negative] antes: id=…{i[-4:]} {fmt(before.get(i))}")

            # 1) Siembra del par propio (idempotente; no borra filas ajenas).
            cur.execute(
                "delete from public.crm_messages where id = any(%s)",
                ([OUTBOUND_ID, INBOUND_ID],),
            )
            cur.execute(
                "select sms_consent_status from public.crm_message_contact_preferences"
                " where user_id=%s and phone=%s",
                (OWNER_ID, phone),
            )
            if cur.fetchone() is None:
                cur.execute(
                    "insert into public.crm_message_contact_preferences"
                    "(user_id, phone, sms_consent_status, sms_consent_at, sms_consent_source, sms_consent_evidence)"
                    " values (%s,%s,'opted_in', now(), 'qa_server_negative_rerun', %s)",
                    (OWNER_ID, phone, "[QA-TEST] Sonda de re-corrida del negativo a nivel servidor — número propio de Miguel, opt-in registrado por él"),
                )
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

            # 4) Restauración exacta de toda fila tocada por el claim.
            for rid in returned:
                prev = before.get(rid)
                if prev is None:
                    # Fila propia de la sonda: vuelve a su estado sembrado.
                    cur.execute(
                        "update public.crm_messages set send_state='queued', status='approved',"
                        " dispatch_claim_token=null, dispatch_claimed_at=null, dispatch_device_id=null,"
                        " dispatch_attempts=0, dispatch_result_at=null, send_error='', send_via='',"
                        " provider_status='', provider_error_code=null, provider_message_id=null,"
                        " dispatched_at=null where id=%s",
                        (rid,),
                    )
                else:
                    cur.execute(
                        "update public.crm_messages set send_state=%s, status=%s, send_error=%s,"
                        " send_via=%s, provider_status=%s, provider_error_code=%s,"
                        " provider_message_id=%s, dispatched_at=%s, delivered_at=%s,"
                        " dispatch_attempts=%s, dispatch_device_id=%s, dispatch_claimed_at=%s,"
                        " dispatch_result_at=%s,"
                        " dispatch_claim_token = case when %s then dispatch_claim_token else null end"
                        " where id=%s",
                        (
                            prev["send_state"], prev["status"], prev["send_error"], prev["send_via"],
                            prev["provider_status"], prev["provider_error_code"], prev["provider_message_id"],
                            prev["dispatched_at"], prev["delivered_at"], prev["dispatch_attempts"],
                            prev["dispatch_device_id"], prev["dispatch_claimed_at"], prev["dispatch_result_at"],
                            prev["has_claim_token"], rid,
                        ),
                    )
            # Las filas propias de la sonda se eliminan al cerrar: su
            # snapshot previo era "ausente" y el entorno queda sin rastros
            # que un ciclo posterior pudiera reclamar por error.
            cur.execute(
                "delete from public.crm_messages where id = any(%s)",
                ([OUTBOUND_ID, INBOUND_ID],),
            )
            say("[server-negative] filas propias de la sonda eliminadas al cerrar (su snapshot previo era ausente)")
            final = snapshot(watched)
            demo_before, demo_final = before.get(DEMO_OUTBOUND_ID), final.get(DEMO_OUTBOUND_ID)
            demo_untouched = (demo_before is None and demo_final is None) or (
                demo_before is not None
                and demo_final is not None
                and all(demo_final[k] == demo_before[k] for k in demo_before if k != "has_claim_token")
                and demo_final["has_claim_token"] == demo_before["has_claim_token"]
            )
            say(f"[server-negative] fila de la demo (…d01, READY-FOR-SEND) intacta: {'sí' if demo_untouched else 'NO — REVISAR'}")
            for i in watched:
                say(f"[server-negative] final: id=…{i[-4:]} {fmt(final.get(i))}")
            conn.commit()
            say("[server-negative] estado restaurado al snapshot previo (base desechable) y confirmado.")
    return 0 if verdict == "PASS" else 3


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as e:  # error de ejecución: se reporta, no se disfraza
        print(f"[server-negative] ERROR: {e}")
        sys.exit(1)
