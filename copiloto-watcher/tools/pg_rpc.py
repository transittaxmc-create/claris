#!/usr/bin/env python3
"""Puente mínimo Node→PostgreSQL para la demostración aislada del vigilante.

Lee una petición JSON por stdin y escribe SOLO JSON por stdout:
  {"op": "claim",  "ownerId", "deviceId", "limit", "requestId", "requestHash", "testMode", "allowedPhones"}
  {"op": "result", "ownerId", "messageId", "claimToken", "deviceId", "outcome", "providerMessageId", "error"}
  {"op": "seed",   "ownerId", "phone", "qaText", "outboundId", "inboundId", "correlationId"}
  {"op": "state"}
  {"op": "restore_inbound", "messageId"}

Las llamadas a funciones se hacen con el GUC de rol en 'service_role'
(igual que Supabase: auth.role() lee ese GUC) dentro de una transacción.
Destino: SOLO el entorno desechable local (127.0.0.1:54329/crm_restore_test).
Sin secretos: auth trust local del cluster desechable de Vera.
"""
import json
import sys
import uuid as uuidlib
from datetime import datetime

import psycopg

DSN = dict(host="127.0.0.1", port=54329, user="postgres", dbname="crm_restore_test")


def ser(v):
    if isinstance(v, uuidlib.UUID):
        return str(v)
    if isinstance(v, datetime):
        return v.isoformat()
    return v


def rows_as_dicts(cur):
    cols = [d.name for d in cur.description]
    return [{c: ser(v) for c, v in zip(cols, row)} for row in cur.fetchall()]


def main():
    # La petición llega como ruta de archivo temporal en argv[1] (el lazo
    # Node la escribe ahí: pasarla por stdin se cuelga con los stdio por
    # socket del entorno). Sin argv, se lee stdin (pruebas manuales).
    if len(sys.argv) > 1:
        with open(sys.argv[1], "r", encoding="utf-8") as fh:
            req = json.loads(fh.read())
    else:
        req = json.loads(sys.stdin.read())
    op = req.get("op")
    try:
        with psycopg.connect(**DSN) as conn:
            with conn.cursor() as cur:
                cur.execute("select set_config('request.jwt.claim.role','service_role', true)")
                if op == "claim":
                    cur.execute(
                        "select id, to_phone, approved_reply, dispatch_claim_token,"
                        " dispatch_claimed_at, dispatch_attempts, created_at, send_state,"
                        " dispatch_result_at"
                        " from public.crm_claim_outbox_messages(%s,%s,%s,%s,%s,%s,%s)",
                        (
                            req["ownerId"],
                            req["deviceId"],
                            int(req.get("limit") or 5),
                            req["requestId"],
                            req["requestHash"],
                            bool(req.get("testMode")),
                            list(req.get("allowedPhones") or []),
                        ),
                    )
                    out = {"ok": True, "rows": rows_as_dicts(cur)}
                elif op == "verify":
                    cur.execute(
                        "select direction, send_state, is_test, status, lane"
                        " from public.crm_messages where id=%s and user_id=%s",
                        (req["messageId"], req["ownerId"]),
                    )
                    found = rows_as_dicts(cur)
                    out = {"ok": True, "row": found[0] if found else None}
                elif op == "result":
                    cur.execute(
                        "select public.crm_record_outbox_dispatch_result(%s,%s,%s,%s,%s,%s,%s)",
                        (
                            req["ownerId"],
                            req["messageId"],
                            req["claimToken"],
                            req["deviceId"],
                            req["outcome"],
                            req.get("providerMessageId"),
                            req.get("error"),
                        ),
                    )
                    out = {"ok": True, "result": cur.fetchone()[0]}
                elif op == "seed":
                    u, p = req["ownerId"], req["phone"]
                    cur.execute(
                        "delete from public.crm_messages where user_id=%s and qa_label='[QA-TEST]'",
                        (u,),
                    )
                    cur.execute(
                        "delete from public.crm_message_contact_preferences where user_id=%s and phone=%s",
                        (u, p),
                    )
                    cur.execute(
                        "insert into public.crm_message_contact_preferences"
                        "(user_id, phone, sms_consent_status, sms_consent_at, sms_consent_source, sms_consent_evidence)"
                        " values (%s,%s,'opted_in', now(), 'qa_demo_isolated', %s)",
                        (u, p, "[QA-TEST] Demostración aislada 2026-12-02 — número propio de Miguel, opt-in registrado por él"),
                    )
                    cur.execute(
                        "insert into public.crm_messages"
                        "(id, user_id, channel, direction, lane, status, approved_at, send_state,"
                        " to_phone, body, approved_reply, is_test, qa_label, qa_correlation_id, from_name, created_at)"
                        " values (%s,%s,'SMS','outbound','sms_transport','approved', now(), 'queued',"
                        " %s, '[QA-TEST] fila outbound sembrada para la demostración aislada', %s,"
                        " true, '[QA-TEST]', %s, 'Copiloto V7 QA', now() - interval '2 minutes')",
                        (req["outboundId"], u, p, req["qaText"], req["correlationId"]),
                    )
                    cur.execute(
                        "insert into public.crm_messages"
                        "(id, user_id, channel, direction, lane, status, approved_at, send_state,"
                        " to_phone, body, approved_reply, is_test, qa_label, qa_correlation_id, from_name, created_at)"
                        " values (%s,%s,'SMS','inbound','sms_transport','approved', now(), 'queued',"
                        " %s, '[QA-TEST] fila inbound sembrada: jamás debe reclamarse para despacho',"
                        " '[QA-TEST] respuesta inbound sintética: nunca debe reclamarse para despacho',"
                        " true, '[QA-TEST]', %s, 'Copiloto V7 QA', now() - interval '1 minute')",
                        (req["inboundId"], u, p, req["correlationId"]),
                    )
                    out = {"ok": True, "seeded": ["outbound", "inbound", "consent_opted_in"]}
                elif op == "state":
                    cur.execute(
                        "select id, direction, status, send_state, send_error, send_via,"
                        " provider_message_id, provider_error_code, dispatched_at, delivered_at,"
                        " dispatch_attempts, dispatch_device_id,"
                        " (dispatch_claim_token is not null) as has_claim_token,"
                        " (to_phone = %s) as to_demo_number"
                        " from public.crm_messages where qa_label='[QA-TEST]' order by created_at",
                        (req.get("phone", ""),),
                    )
                    out = {"ok": True, "rows": rows_as_dicts(cur)}
                elif op == "restore_inbound":
                    cur.execute(
                        "update public.crm_messages set send_state='queued', status='approved',"
                        " dispatch_claim_token=null, dispatch_claimed_at=null, dispatch_device_id=null,"
                        " dispatch_attempts=0, dispatch_result_at=null, send_error='', send_via='',"
                        " provider_status='', provider_error_code=null, provider_message_id=null,"
                        " dispatched_at=null"
                        " where id=%s and direction='inbound' returning id, send_state",
                        (req["messageId"],),
                    )
                    out = {"ok": True, "restored": rows_as_dicts(cur)}
                else:
                    out = {"ok": False, "error": f"unknown_op:{op}", "pgCode": ""}
            conn.commit()
    except psycopg.Error as e:
        msg = (e.diag.message_primary if e.diag and e.diag.message_primary else str(e)).strip()
        out = {"ok": False, "error": msg, "pgCode": e.sqlstate or ""}
    print(json.dumps(out))


if __name__ == "__main__":
    main()
