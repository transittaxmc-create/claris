"use client"

import { useMemo, useState } from "react"
import { CRM_CSS } from "@/components/copiloto/crm/crm-styles"
import { initialUi, type CrmCtx } from "@/components/copiloto/crm/ctx"
import { todayKey } from "@/components/copiloto/crm/helpers"
import { emptyClient, emptyReservation, type CRMReservation, type Vehicle } from "@/components/copiloto/crm/types"
import { TripDetailScreen } from "@/components/copiloto/crm/trip-detail"

/* Reservación de EJEMPLO. Todo vive en memoria de esta página: ninguna
   función toca la nube, el almacenamiento local ni el outbox real. */
function sample(): CRMReservation {
  const soon = new Date(Date.now() + 30 * 60000)
  const hh = String(soon.getHours()).padStart(2, "0")
  const mm = String(soon.getMinutes()).padStart(2, "0")
  return {
    ...emptyReservation(),
    id: "demo-reservation-0001",
    clientId: "demo-client-0001",
    passengerName: "Maria Gonzalez",
    passengerPhone: "(718) 555-0142",
    serviceDate: todayKey(),
    pickupTime: `${hh}:${mm}`,
    passengers: 2,
    luggage: 2,
    status: "Confirmed",
    pickupKind: "airport",
    airport: "JFK",
    airline: "American Airlines",
    flightNumber: "AA1234",
    scheduledArrival: "3:55 PM",
    terminal: "8",
    pickupAddress: "JFK Airport, Terminal 8, Queens, NY",
    stopAddress: "Duane Reade, 31-18 Steinway St, Astoria, NY",
    dropoffAddress: "210 W 57th St, New York, NY 10019",
    fare: 65,
    tolls: 6.94,
    tip: 10,
    tipAmount: 10,
    paymentMethod: "Efectivo",
    notes: "",
  }
}

export function DemoTripDetail() {
  const [res, setRes] = useState<CRMReservation>(sample)
  const [toast, setToast] = useState("")
  const [gone, setGone] = useState(false)

  const ctx = useMemo(() => {
    const say = (m: string) => {
      setToast(m)
      window.setTimeout(() => setToast(""), 2600)
    }
    const client = { ...emptyClient(), id: "demo-client-0001", name: "Maria Gonzalez", phone: "(718) 555-0142" }
    const base = {
      clients: [client],
      reservations: gone ? [] : [res],
      messages: [],
      groups: [],
      blocks: [],
      vehicle: { make: "Toyota", model: "Grand Highlander", plate: "T123456C", driver: "Miguel" } as unknown as Vehicle,
      lang: "en",
      signedIn: false,
      ownerId: "",
      gps: { status: "off", lat: null, lng: null, heading: null, accuracy: null },
      place: null,
      tab: "reservations",
      ui: { ...initialUi(), resSel: res.id },
      ignoredMsgIds: new Set<string>(),
      toast: say,
      patchUi: (p: Record<string, unknown>) => {
        if ("paySel" in p && p.paySel) say("DEMO · se abriría el cobro de esta reservación")
        else if ("receiptSel" in p && p.receiptSel) say("DEMO · se abriría el recibo")
        else if ("resSel" in p && p.resSel === null) say("DEMO · Back volvería a la lista")
      },
      updateReservation: (_id: string, patch: Partial<CRMReservation>) => setRes((r) => ({ ...r, ...patch })),
      removeReservation: () => { setGone(true); say("DEMO · reservación borrada (solo en esta página)") },
      openReservationForm: () => say("DEMO · se abriría el formulario de Edit"),
      queueOutgoing: (m: Record<string, unknown>) => { say("DEMO · mensaje en cola (no se envía nada)"); return { ...m, id: "demo-msg" } },
      saveReservation: () => {},
      saveMessage: () => {},
    } as Record<string, unknown>
    return new Proxy(base, {
      get: (t, k) => (k in t ? t[k as string] : () => undefined),
    }) as unknown as CrmCtx
  }, [res, gone])

  return (
    <div className="crmx">
      <style>{CRM_CSS}</style>
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 200, background: "#FFC11A", color: "#0D1B2E", font: "800 12px sans-serif", letterSpacing: ".06em", textAlign: "center", padding: "4px 8px" }}>
        DEMO · datos de ejemplo · nada se guarda ni se envía
        {gone && (
          <button type="button" onClick={() => { setGone(false); setRes(sample()) }} style={{ marginLeft: 10, padding: "2px 8px", borderRadius: 6, border: "1px solid #0D1B2E", background: "none", font: "inherit" }}>
            RESTABLECER
          </button>
        )}
      </div>
      <TripDetailScreen ctx={ctx} id={res.id} />
      {!!toast && (
        <div role="status" style={{ position: "fixed", left: 12, right: 12, bottom: 96, zIndex: 300, maxWidth: 456, margin: "0 auto", background: "#13263F", border: "1px solid #3DDCF2", color: "#F1F5FB", borderRadius: 10, padding: "10px 14px", font: "600 14px sans-serif" }}>
          {toast}
        </div>
      )}
    </div>
  )
}
