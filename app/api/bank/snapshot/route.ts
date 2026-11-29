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
import { get } from "@vercel/blob"
import { listPlaidItems, plaidConfigured } from "@/lib/plaid"

// Fase 2 (2026-11-13): el snapshot fresco vive en el Blob privado — lo
// publica el sync de la VM (POST /api/bank/publish) tras cada bajada de
// Plaid, ya armado con esta misma forma. Se sirve PRIMERO; Supabase
// queda solo como respaldo si el Blob aún no tiene nada publicado.
async function fromBlob(): Promise<Response | null> {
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
    return NextResponse.json(
      {
        ...j,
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
    return NextResponse.json({
      as_of: asOfMs ? new Date(asOfMs).toISOString() : null,
      generated_at: generatedAt,
      register_updated_at: registerUpdatedAt,
      balances_updated_at: balancesUpdatedAt,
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

async function fromPlaid(): Promise<Response | null> {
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
    const r = await fetch(`${origin}/api/plaid/sync`, { cache: "no-store" })
    if (!r.ok) return null
    const body = await r.text()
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

export async function GET() {
  // FIX 2026-11-28: TODO el handler va envuelto — ninguna excepción sin
  // capturar puede volver a convertirse en un 500 con cuerpo vacío; el
  // peor caso es la forma válida con feedDown: true.
  try {
    // Blob primero (Fase 2): es el snapshot fresco que publica el sync de
    // la VM tras cada bajada de Plaid — el registro completo, al día.
    const blobRes = await fromBlob()
    if (blobRes) return blobRes

    // Supabase: tiene los datos completos del daily sync (7 cuentas), pero
    // quedó congelado el 2026-11-10 (cuota de egress); solo es respaldo.
    // Plaid directo (via plaid_items) puede estar incompleto si no se conectaron todos los bancos en el app.
    const sbRes = await fromSupabase()
    if (sbRes) return sbRes

    const plaidRes = await fromPlaid()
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
