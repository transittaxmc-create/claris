"use client"
import { useEffect, useState } from "react"
import { useParams } from "next/navigation"

type Track = { active: boolean; driverName?: string; pickupAddress?: string; pickupTime?: string; lat?: number | null; lng?: number | null; etaMinutes?: number | null; updatedAt?: string }

/** §172 — lo que ve el cliente al tocar el link: mapita con la
 *  posición de Miguel + minutos, sin instalar nada. Se apaga solo
 *  al completar/cancelar el viaje o expirar. */
export default function TrackPage() {
  const params = useParams()
  const token = String(params?.token || "")
  const [t, setT] = useState<Track | null>(null)
  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const res = await fetch(`/api/track/${token}`, { cache: "no-store" })
        const data = (await res.json().catch(() => null)) as Track | null
        if (alive) setT(data && res.ok ? data : { active: false })
      } catch { if (alive) setT({ active: false }) }
    }
    void load()
    const id = setInterval(load, 10000)
    return () => { alive = false; clearInterval(id) }
  }, [token])
  const ago = t?.updatedAt ? Math.max(0, Math.round((Date.now() - Date.parse(t.updatedAt)) / 1000)) : null
  return (
    <main style={{ minHeight: "100dvh", background: "#071426", color: "#eaf2ff", fontFamily: "Arial, sans-serif", padding: 16, boxSizing: "border-box" }}>
      <div style={{ maxWidth: 520, margin: "0 auto" }}>
        <h1 style={{ fontSize: 22, margin: "4px 0" }}>Island City Transit</h1>
        {!t ? <p>Loading your driver…</p> : !t.active ? (
          <p style={{ fontSize: 17 }}>This trip link has ended. Thank you for riding with us. — Miguel</p>
        ) : (
          <>
            <p style={{ fontSize: 18, margin: "6px 0" }}>
              <b>{t.driverName || "Miguel"}</b> is on the way
              {t.etaMinutes ? <> · about <b>{t.etaMinutes} min</b> away</> : null}
              {t.pickupTime ? <> · pickup {t.pickupTime}</> : null}
            </p>
            {t.pickupAddress ? <p style={{ opacity: 0.85, margin: "4px 0 12px" }}>{t.pickupAddress}</p> : null}
            {t.lat != null && t.lng != null ? (
              <iframe title="Driver location" style={{ width: "100%", height: 380, border: 0, borderRadius: 14 }}
                src={`https://maps.google.com/maps?q=${t.lat},${t.lng}&z=14&output=embed`} loading="lazy" />
            ) : <p>Waiting for the driver&apos;s location…</p>}
            <p style={{ opacity: 0.75, fontSize: 13 }}>
              Live location{ago != null ? ` · updated ${ago}s ago` : ""}. This link turns off when the trip ends.
            </p>
          </>
        )}
      </div>
    </main>
  )
}
