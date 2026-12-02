import { getTomTomKey } from "@/lib/crm/tomtom-key"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * MAPA EN VIVO del Trip Detail — proxy server-side de teselas de
 * TomTom (manual §66). El navegador pide /api/crm/tomtom/tile/z/x/y
 * y este endpoint le añade la llave (TOMTOM_API_KEY, solo servidor)
 * y trae la tesela de TomTom Maps (capa basic, estilo night — el
 * mapa oscuro de la foto de diseño). La llave nunca aparece en
 * ninguna URL que el cliente vea.
 *
 * Guarda anti-abuso: si la petición trae Referer de OTRO host, se
 * rechaza (las teselas son solo para las páginas de la propia app);
 * sin Referer se sirve igual (compatibilidad con políticas de
 * referrer estrictas), porque una tesela no contiene dato alguno.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ z: string; x: string; y: string }> },
) {
  const { z, x, y } = await params
  const zi = Number(z)
  const xi = Number(x)
  const yi = Number(y)
  const maxTile = Number.isInteger(zi) && zi >= 0 && zi <= 22 ? Math.pow(2, zi) - 1 : -1
  if (
    maxTile < 0 ||
    !Number.isInteger(xi) || !Number.isInteger(yi) ||
    xi < 0 || yi < 0 || xi > maxTile || yi > maxTile
  ) {
    return new Response("invalid_tile", { status: 400 })
  }
  const referer = request.headers.get("referer")
  if (referer) {
    try {
      const refHost = new URL(referer).host.toLowerCase()
      const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0].trim()
      const requestHost = (forwardedHost || new URL(request.url).host).toLowerCase()
      if (refHost !== requestHost) {
        return new Response("forbidden", { status: 403 })
      }
    } catch {
      return new Response("forbidden", { status: 403 })
    }
  }
  const key = await getTomTomKey()
  if (!key) {
    return Response.json({ error: "tomtom_not_configured" }, { status: 503 })
  }
  try {
    const res = await fetch(
      `https://api.tomtom.com/map/1/tile/basic/night/${zi}/${xi}/${yi}.png?key=${encodeURIComponent(key)}`,
      { signal: AbortSignal.timeout(10000) },
    )
    if (!res.ok) {
      return new Response("tile_unavailable", { status: 502 })
    }
    const bytes = await res.arrayBuffer()
    return new Response(bytes, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch {
    return new Response("tile_unavailable", { status: 502 })
  }
}
