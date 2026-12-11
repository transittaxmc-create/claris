import { NextResponse } from "next/server"

/**
 * §160 (Miguel, 2026-12-11 06:10 EST): Square está DESCONECTADO
 * completamente de Copiloto. Esta ruta ya no llama a Square ni a
 * ningún servicio: responde 410 siempre. El merchant de tarjeta es
 * Stripe (activación pendiente de su cuenta, fuera de la app).
 */
const gone = () =>
  NextResponse.json(
    { error: "square_disconnected", message: "Square is disconnected from Copiloto." },
    { status: 410 },
  )
export const GET = gone
export const POST = gone
export const PUT = gone
export const PATCH = gone
export const DELETE = gone
