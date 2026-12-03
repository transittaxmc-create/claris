// app/api/bank/sync-request/route.ts
// El botón SYNC de Copiloto no solo relee el snapshot: deja una MARCA de
// "bajada fresca pedida". Un servicio en la VM la revisa cada ~60s y, si
// hay una marca nueva, corre el sync real de Plaid (plaid_daily.py) en
// ese momento — la bajada entra en ~1 minuto en vez de esperar al ciclo
// automático. La marca es solo una fecha; no lleva ningún dato de cuentas.
//
// Fase 3 (2026-12-03, orden de Miguel con la auditoría cruzada de
// ChatGPT y Amani): la marca vive en la tabla bank_state del proyecto
// CRM (mimgwleghecseoymgdug), fila id='sync_request', con
// data = { requested_at } en formato ISO de JS (toISOString) — un solo
// escritor (esta ruta) y un solo formato, porque el trabajador compara
// las marcas como texto. El Blob de Vercel queda ELIMINADO como
// mecanismo de solicitud: su tienda está suspendida y cada lectura de
// la marca devolvía 402 desde el 2026-11-18, con el botón muerto.
//
// Seguridad (la fase 2 no tenía NINGUNA autenticación: POST y GET
// abiertos para cualquiera):
// - POST exige la sesión del dueño con el mismo patrón de las demás
//   rutas del CRM: crmSupabaseServer() + auth.getClaims() (401 sin
//   sesión). Sin sesión no hay marca, nunca.
// - bank_state tiene RLS activo SIN políticas (solo service_role lo
//   salta), así que la escritura server-side va con el cliente
//   privilegiado del CRM (lib/crm/supabase-admin), que lee la llave de
//   la variable de entorno CRM_SUPABASE_SERVICE_ROLE_KEY. La llave
//   nunca viaja al navegador ni vive en el código.
// - GET se ELIMINA: verificado en el repo, su único consumidor era el
//   trabajador de la VM, y el trabajador ya no lee la marca por HTTP —
//   la lee directo de bank_state vía crm_store con su credencial
//   dinámica. La UI solo usa POST. Sin consumidor legítimo, el GET no
//   se recrea: menos superficie abierta.
// - Sin configurar (falta la sesión del CRM o la llave de servidor) la
//   ruta responde 503 y el botón queda dormido, sin tocar ningún dato.
import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const TABLE = "bank_state"
const ROW_ID = "sync_request"

export async function POST() {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "crm_not_configured" }, { status: 503 })
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }
  const admin = crmSupabaseAdmin()
  if (!admin) {
    return NextResponse.json({ ok: false, error: "crm_not_configured" }, { status: 503 })
  }
  const now = new Date().toISOString()
  const { error: writeError } = await admin
    .from(TABLE)
    .upsert({ id: ROW_ID, data: { requested_at: now }, updated_at: now }, { onConflict: "id" })
  if (writeError) {
    console.error("[sync-request] bank_state write failed:", writeError.message)
    return NextResponse.json({ ok: false }, { status: 502 })
  }
  return NextResponse.json({ ok: true, requested_at: now })
}
