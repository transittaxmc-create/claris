// app/api/bank/snapshot/route.ts
// Prefer direct Plaid when configured + linked; otherwise proxy to legacy feed.
//
// FIX 2026-10-22 (root cause de "0 mov." en Copiloto):
// fromSupabase() lee la tabla legacy `app_state` (id='register'), cuyos
// movimientos usan `account` y `description` — NO `bank_account` ni `detail`.
// El frontend (movementCounts, txsForAccount, bumpMove, reconciliación)
// hace match por `t.bank_account`, así que nada coincidía: todas las cuentas
// marcaban "0 mov." y los registers abrían vacíos aunque el sync trajera datos.
// Este parche normaliza cada movimiento al formato BankTx que espera el
// frontend: { date, bank_account, detail, category, amount (con signo),
// daily_balance }. Los montos legacy ya vienen con signo (gasto negativo).
import { NextResponse } from "next/server"
import { createHash } from "crypto"
import { get } from "@vercel/blob"
import { listPlaidItems, plaidConfigured } from "@/lib/plaid"
import { requireCrmOwner } from "@/lib/finance/require-owner"

// "SOLO LO NUEVO" (Miguel, 2026-12-01): refrescar el banco NO puede volver
// a bajar el paquete completo (~2 MB, 5,248 movimientos) cuando nada
// cambió. El cliente manda la versión que ya tiene (`?since=`): el par de
// marcas register_updated_at|balances_updated_at de su última copia
// buena. Si la fuente puede verificar que su versión actual es ESA misma,
// responde solo { changed: false, ... } (unos cientos de bytes) y el
// teléfono repinta su copia guardada. Si la marca no calza o la fuente no
// puede verificarla (Plaid directo / upstream legacy), se sirve el
// paquete completo de siempre: ahorrar jamás rompe el dato.
function snapshotVersionOf(registerUpdatedAt: string | null, balancesUpdatedAt: string | null): string | null {
  if (!registerUpdatedAt || !balancesUpdatedAt) return null
  if (!Number.isFinite(Date.parse(registerUpdatedAt)) || !Number.isFinite(Date.parse(balancesUpdatedAt))) return null
  return `v1:${registerUpdatedAt}|${balancesUpdatedAt}`
}

// Respuesta mínima "sin cambios". Los campos de frescura ESPEJAN lo que el
// camino completo de esa misma fuente calcula, para que las pantallas
// pinten exactamente igual que con la bajada completa.
function unchangedResponse(version: string, asOf: string | null, source: string): Response {
  const asOfMs = asOf && Number.isFinite(Date.parse(asOf)) ? Date.parse(asOf) : 0
  const ageMs = asOfMs ? Math.max(0, Date.now() - asOfMs) : null
  const stale = ageMs === null || ageMs > 60 * 60 * 1000
  return NextResponse.json(
    {
      changed: false,
      snapshot_version: version,
      as_of: asOfMs ? new Date(asOfMs).toISOString() : null,
      generated_at: new Date().toISOString(),
      age_seconds: ageMs === null ? null : Math.floor(ageMs / 1000),
      stale,
      freshness: stale ? "stale" : "fresh",
      source,
    },
    { headers: { "Cache-Control": "no-store" } },
  )
}

// FIX 2026-12-01 (hallazgo de Vera en su inspección post-deploy): el
// ahorro "solo lo nuevo" NO corría de punta a punta, porque el camino
// que HOY sirve es el passthrough legacy y ese upstream ignora `since`
// y no manda snapshot_version. Causa raíz verificada con evidencia:
// (1) el store de Blob (store_MQU0icGXu3gBynyM, "copiloto-scan-inbox")
// está SUSPENDIDO por límites de uso de la cuenta — la API de Vercel
// dice billingState "suspended" / status "limits-exceeded-suspended" —
// así que put() revienta (la publicación de la VM recibe HTTP 502
// desde el 2026-11-18) y get() cae en el catch → null; (2) el Supabase
// viejo sigue bloqueado por egress (402) hasta el 2026-12-06; (3)
// /api/plaid/sync responde 500. Para que el ahorro quede ACTIVO en el
// camino que sirve, este camino calcula la versión como hash del
// contenido real (accounts + transactions + total_balance, SIN los
// campos volátiles as_of/generated_at, que cambian en cada petición):
// la respuesta completa la lleva como snapshot_version "v2:…" y, si el
// teléfono repite ESA misma marca en `?since=`, la respuesta es la
// mínima { changed: false }, igual que en los caminos Blob/Supabase.
// Cuando Blob/Supabase vuelvan, sus versiones "v1:…" mandan de nuevo
// sin conflicto: son espacios de versión distintos y cualquier marca
// que no calza simplemente baja el paquete completo de siempre.
function stableStringify(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null"
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`
  const rec = v as Record<string, unknown>
  const keys = Object.keys(rec).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(rec[k])}`).join(",")}}`
}

function legacyVersionOf(j: { accounts: unknown; transactions: unknown; total_balance?: unknown }): string {
  const core = stableStringify({
    accounts: j.accounts,
    transactions: j.transactions,
    total_balance: j.total_balance ?? null,
  })
  return `v2:${createHash("sha256").update(core).digest("hex")}`
}

// Fase 2 (2026-11-13): el snapshot fresco vive en el Blob privado — lo
// publica el sync de la VM (POST /api/bank/publish) tras cada bajada de
// Plaid, ya armado con esta misma forma. Se sirve PRIMERO; Supabase
// queda solo como respaldo si el Blob aún no tiene nada publicado.
async function fromBlob(since: string | null): Promise<Response | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null
  try {
    const result = await get("bank/snapshot.json", { access: "private" })
    if (!result || result.statusCode !== 200 || !result.stream) return null
    const text = await new Response(result.stream).text()
    const j = JSON.parse(text)
    if (!j || !Array.isArray(j.transactions) || !Array.isArray(j.accounts)) return null
    // La frescura se calcula al servir, igual que en fromSupabase: manda
    // el as_of guardado; generated_at / age_seconds / stale se recalculan.
    const asOfMs =
      typeof j.as_of === "string" && Number.isFinite(Date.parse(j.as_of)) ? Date.parse(j.as_of) : 0
    const ageMs = asOfMs ? Math.max(0, Date.now() - asOfMs) : null
    const stale = ageMs === null || ageMs > 60 * 60 * 1000
    // "Solo lo nuevo": la versión sale de las marcas que el publicador
    // guardó en el propio paquete (register + balances). Si el teléfono
    // ya tiene ESTA versión, no se le reenvía el paquete.
    const version = snapshotVersionOf(
      typeof j.register_updated_at === "string" ? j.register_updated_at : null,
      typeof j.balances_updated_at === "string" ? j.balances_updated_at : null,
    )
    if (since && version && since === version) {
      return unchangedResponse(version, typeof j.as_of === "string" ? j.as_of : null, "blob")
    }
    return NextResponse.json(
      {
        ...j,
        snapshot_version: version,
        generated_at: new Date().toISOString(),
        age_seconds: ageMs === null ? null : Math.floor(ageMs / 1000),
        stale,
        freshness: stale ? "stale" : "fresh",
      },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch {
    return null
  }
}

// Pre-chequeo barato del camino Supabase: lee SOLO las dos marcas
// updated_at (register + balances), sin bajar el registro. Si forman la
// misma versión que el teléfono ya tiene, la respuesta es la mínima.
// OJO: la respuesta mínima de este camino pasa as_of null A PROPÓSITO —
// es el espejo fiel de su camino completo, cuyo as_of sale null porque
// la lectura histórica de balances no selecciona updated_at (ver
// fromSupabase). No "arreglar" aquí sin tocar el camino completo.
async function supabaseUnchanged(since: string): Promise<Response | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  try {
    const headers = { apikey: key, Authorization: `Bearer ${key}` }
    const [rRes, bRes] = await Promise.all([
      fetch(`${url}/rest/v1/app_state?id=eq.register&select=updated_at`, { headers, cache: "no-store" }),
      fetch(`${url}/rest/v1/app_state?id=eq.balances&select=updated_at`, { headers, cache: "no-store" }),
    ])
    if (!rRes.ok || !bRes.ok) return null
    const rRows = await rRes.json()
    const bRows = await bRes.json()
    const version = snapshotVersionOf(
      typeof rRows?.[0]?.updated_at === "string" ? rRows[0].updated_at : null,
      typeof bRows?.[0]?.updated_at === "string" ? bRows[0].updated_at : null,
    )
    if (!version || version !== since) return null
    return unchangedResponse(version, null, "supabase")
  } catch {
    return null
  }
}

async function fromSupabase(): Promise<Response | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  try {
    const r = await fetch(`${url}/rest/v1/app_state?id=eq.register&select=data,updated_at`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    })
    if (!r.ok) return null
    const rows = await r.json()
    if (!rows?.length) return null
    const registerUpdatedAt = typeof rows[0]?.updated_at === "string" ? rows[0].updated_at : null
    const rawTxns = rows[0]?.data?.transactions || []
    // Filas que Plaid retiró (duplicados/reemplazadas): el sync las marca
    // status="ignored" pero seguían mostrándose en los registers — ej. un
    // +$15 duplicado en la Checking 0817 (2026-10-24). Fuera del snapshot.
    const liveTxns = rawTxns.filter((t: any) => t?.status !== "ignored")
    // Normalizar al formato BankTx del frontend. Sin `bank_account` el match
    // por cuenta falla y los registers salen vacíos ("0 mov.").
    const txns = liveTxns.map((t: any) => ({
      date: String(t.date || "").slice(0, 10),
      bank_account: t.account || t.bankRef || "unknown",
      detail: t.description || t.merchant || "",
      category: t.category || null,
      splits: Array.isArray(t.splits) ? t.splits : undefined,
      notes: typeof t.notes === "string" ? t.notes : "",
      ts: typeof t.ts === "string" ? t.ts : "",
      amount: Number(t.amount) || 0,
      daily_balance: null,
      transaction_id: t.bankRef || t.id || null,
      pending: t.pending === true || t.status === "pending",
    }))
    // Leer balances frescos
    let balMap: Record<string, number> = {}
    let maskByName: Record<string, string> = {}
    let balOk = false
    let balancesUpdatedAt: string | null = null
    try {
      const bRes = await fetch(`${url}/rest/v1/app_state?id=eq.balances&select=data`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      })
      if (bRes.ok) {
        const bRows = await bRes.json()
        balancesUpdatedAt = typeof bRows[0]?.updated_at === "string" ? bRows[0].updated_at : null
        const bals = bRows[0]?.data?.balances || {}
        const bestAbs: Record<string, number> = {}
        for (const [k, v] of Object.entries(bals) as any) {
          if (typeof v.current !== "number") continue
          // Dos cuentas pueden compartir nombre (Access Account …3830 y …6393):
          // el balance del bucket es la SUMA, si no se pierde dinero.
          balMap[v.name] = (balMap[v.name] ?? 0) + v.current
          if (v.mask) balMap[`${v.name} …${v.mask}`] = v.current
          // Máscara visible del bucket: la de mayor balance (en Access, la
          // principal …6393) — para que la tarjeta enseñe nombre + 4 números.
          if (v.mask && Math.abs(v.current) >= (bestAbs[v.name] ?? -1)) {
            bestAbs[v.name] = Math.abs(v.current)
            maskByName[v.name] = String(v.mask)
          }
        }
        balOk = Object.keys(balMap).length > 0
      }
    } catch {}
    // Mapear al formato del snapshot
    const accounts: Record<string, any> = {}
    let total = 0
    for (const t of txns) {
      const acct = t.bank_account || "unknown"
      if (!accounts[acct]) {
        // Cuenta fantasma: tiene movimientos viejos pero ya no existe en
        // los balances de Plaid (ej. Varo desconectado) — no se muestra.
        if (balOk && !(acct in balMap)) continue
        const bal = balMap[acct] ?? 0
        accounts[acct] = { name: acct, current_balance: bal, mask: maskByName[acct] ?? null, transactions: [] }
        total += bal
      }
      accounts[acct].transactions.push(t)
    }
    // Cuentas con balance pero sin movimientos en el registro: incluirlas
    // para que el total cuadre con Plaid.
    if (balOk) {
      for (const [name, bal] of Object.entries(balMap)) {
        if (name.includes("…")) continue
        if (!accounts[name]) {
          accounts[name] = { name, current_balance: bal, mask: maskByName[name] ?? null, transactions: [] }
          total += bal
        }
      }
    }
    // as_of represents the source data, never the time this API was read.
    // The snapshot is only as fresh as its older component: ledger or balances.
    const sourceTimes = [registerUpdatedAt, balancesUpdatedAt]
      .filter((v): v is string => !!v && Number.isFinite(Date.parse(v)))
      .map((v) => Date.parse(v))
    const asOfMs = sourceTimes.length === 2 ? Math.min(...sourceTimes) : 0
    const generatedAt = new Date().toISOString()
    const ageMs = asOfMs ? Math.max(0, Date.now() - asOfMs) : null
    const stale = ageMs === null || ageMs > 60 * 60 * 1000 || !balOk
    // Versión "solo lo nuevo" de ESTE camino: registerUpdatedAt ya se
    // conoce; el de balances se lee aparte SOLO para la versión (la
    // lectura histórica de balances de arriba no lo selecciona y su
    // as_of NO se toca). Si algo falla, la versión queda null y este
    // camino nunca corta la bajada.
    let snapshotVersion: string | null = null
    try {
      const vRes = await fetch(`${url}/rest/v1/app_state?id=eq.balances&select=updated_at`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      })
      if (vRes.ok) {
        const vRows = await vRes.json()
        snapshotVersion = snapshotVersionOf(
          registerUpdatedAt,
          typeof vRows?.[0]?.updated_at === "string" ? vRows[0].updated_at : null,
        )
      }
    } catch {}
    return NextResponse.json({
      as_of: asOfMs ? new Date(asOfMs).toISOString() : null,
      generated_at: generatedAt,
      register_updated_at: registerUpdatedAt,
      balances_updated_at: balancesUpdatedAt,
      snapshot_version: snapshotVersion,
      age_seconds: ageMs === null ? null : Math.floor(ageMs / 1000),
      stale,
      freshness: stale ? "stale" : "fresh",
      total_balance: total,
      accounts: Object.values(accounts),
      transactions: txns,
      source: "supabase",
    }, { headers: { "Cache-Control": "no-store" } })
  } catch { return null }
}

export const dynamic = "force-dynamic"

const UPSTREAM = "https://islandcity-register1.vercel.app/api/bank/snapshot"

async function fromPlaid(req: Request): Promise<Response | null> {
  if (!plaidConfigured()) return null
  // FIX 2026-11-28: listPlaidItems() quedaba FUERA del try/catch — si el
  // fetch a la Supabase bloqueada rechazaba a nivel de red, el handler
  // reventaba y la ruta devolvía un 500 con cuerpo vacío. Ahora cualquier
  // fallo aquí es simplemente "esta fuente no dio nada" (null).
  try {
    const items = await listPlaidItems()
    if (!items.length) return null
    // Same-origin internal call keeps one code path for mapping.
    const origin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"
    const internalKey = process.env.BANK_PUBLISH_KEY || ""
    // Forward only the current owner's session when Preview has no internal
    // publish key configured. This keeps the same authenticated principal
    // across the same-origin server call; the browser never receives a key.
    const headers = new Headers()
    if (internalKey) headers.set("x-bank-key", internalKey)
    const cookie = req.headers.get("cookie")
    const authorization = req.headers.get("authorization")
    if (cookie) headers.set("cookie", cookie)
    if (authorization) headers.set("authorization", authorization)
    const r = await fetch(`${origin}/api/plaid/sync`, {
      cache: "no-store",
      headers,
    })
    if (!r.ok) return null
    const body = await r.text()
    let parsed: any = null
    try {
      parsed = JSON.parse(body)
    } catch {}
    if (parsed && Array.isArray(parsed.transactions) && Array.isArray(parsed.accounts)) {
      const version = legacyVersionOf(parsed)
      const since = new URL(req.url).searchParams.get("since")
      if (since && since === version) {
        return unchangedResponse(version, typeof parsed.as_of === "string" ? parsed.as_of : null, "plaid")
      }
      return NextResponse.json(
        { ...parsed, snapshot_version: version },
        { headers: { "Cache-Control": "no-store" } },
      )
    }
    return new NextResponse(body, {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    })
  } catch { return null }
}

// FIX 2026-11-28 (orden de Miguel): esta ruta NUNCA devuelve un 500 con
// cuerpo vacío. Si TODAS las fuentes fallan (Blob suspendido, cuota de
// Supabase agotada, Plaid caído, upstream legacy en 500), responde 200 con
// la forma válida vacía + feedDown: true, para que el cliente distinga
// "la cuenta no tiene datos" de "el feed está caído" y pinte su última
// copia buena marcada como vieja. No se inventa ningún dato bancario.
function feedDownResponse(): Response {
  return NextResponse.json(
    {
      as_of: null,
      generated_at: new Date().toISOString(),
      age_seconds: null,
      stale: true,
      freshness: "stale",
      total_balance: null,
      accounts: [],
      transactions: [],
      source: "none",
      feedDown: true,
      error: "bank feed unavailable",
    },
    { headers: { "Cache-Control": "no-store" } },
  )
}

export async function GET(req: Request) {
  const owner = await requireCrmOwner()
  if (owner.response) return owner.response
  // FIX 2026-11-28: TODO el handler va envuelto — ninguna excepción sin
  // capturar puede volver a convertirse en un 500 con cuerpo vacío; el
  // peor caso es la forma válida con feedDown: true.
  try {
    // Blob primero (Fase 2): es el snapshot fresco que publica el sync de
    // la VM tras cada bajada de Plaid — el registro completo, al día.
    const since = new URL(req.url).searchParams.get("since")
    const blobRes = await fromBlob(since)
    if (blobRes) return blobRes

    // "Solo lo nuevo" en el camino Supabase: chequeo barato de marcas
    // antes de bajar el registro completo.
    if (since) {
      const unch = await supabaseUnchanged(since)
      if (unch) return unch
    }

    // Supabase: tiene los datos completos del daily sync (7 cuentas), pero
    // quedó congelado el 2026-11-10 (cuota de egress); solo es respaldo.
    // Plaid directo (via plaid_items) puede estar incompleto si no se conectaron todos los bancos en el app.
    const sbRes = await fromSupabase()
    if (sbRes) return sbRes

    const plaidRes = await fromPlaid(req)
    if (plaidRes) return plaidRes

    // Legacy proxy (BANK_FEED_KEY) — still works until Plaid is linked.
    // Solo se reenvía una respuesta BUENA del upstream: su 500 vacío era
    // justo lo que llegaba al teléfono como "la lista no abre".
    const key = process.env.BANK_FEED_KEY
    if (!key) return feedDownResponse()
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 12000)
    try {
      const r = await fetch(`${UPSTREAM}?key=${encodeURIComponent(key)}`, {
        cache: "no-store",
        signal: ctrl.signal,
      })
      if (!r.ok) return feedDownResponse()
      const body = await r.text()
      // "Solo lo nuevo" también en ESTE camino (fix 2026-12-01, arriba):
      // si el cuerpo trae la forma del snapshot, se le calcula la
      // versión por contenido; con la misma marca del teléfono, la
      // respuesta es la mínima. Cualquier otra forma se reenvía
      // verbatim, exactamente como antes.
      let parsed: any = null
      try {
        parsed = JSON.parse(body)
      } catch {}
      if (parsed && Array.isArray(parsed.transactions) && Array.isArray(parsed.accounts)) {
        const version = legacyVersionOf(parsed)
        if (since && since === version) {
          return unchangedResponse(version, typeof parsed.as_of === "string" ? parsed.as_of : null, "legacy")
        }
        return NextResponse.json(
          { ...parsed, snapshot_version: version },
          { headers: { "Cache-Control": "no-store" } },
        )
      }
      return new NextResponse(body, {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      })
    } catch {
      return feedDownResponse()
    } finally {
      clearTimeout(t)
    }
  } catch {
    return feedDownResponse()
  }
}
