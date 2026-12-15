// Modal de auditoría de saldo (estilo Claris).
//
// Sube una captura de pantalla del banco: la IA lee el saldo disponible y lo
// aplica como saldo de partida de FINANCE. También permite aplicarlo a mano
// como respaldo (o si la lectura no es fiable).

"use client"

import { useState } from "react"
import { L } from "@/lib/app-lang"
import { Loader2, Camera } from "lucide-react"
import { useFinance } from "./finance-store"

// Redimensiona la imagen para reducir el payload del OCR.
async function resizeImage(file: File, maxDim = 1200): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        let { width, height } = img
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width)
            width = maxDim
          } else {
            width = Math.round((width * maxDim) / height)
            height = maxDim
          }
        }
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          reject(new Error("Couldn't initialize canvas"))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        resolve({ base64: canvas.toDataURL("image/jpeg", 0.82), mimeType: "image/jpeg" })
      }
      img.onerror = () => reject(new Error(L("The image could not be read", "The image could not be read")))
      img.src = e.target?.result as string
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function BankAuditSheet() {
  const [open, setOpen] = useState(false)
  const [manualBalance, setManualBalance] = useState("")
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const { setStartingBalance } = useFinance()

  const apply = () => {
    const value = parseFloat(manualBalance)
    if (!Number.isNaN(value)) {
      setStartingBalance(value)
      setStatus(`Balance applied: $${value.toFixed(2)}`)
    }
    setOpen(false)
    setManualBalance("")
    setStatus(null)
  }

  // Captura del banco: OCR del saldo y aplicación automática.
  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setBusy(true)
    setStatus("Reading bank balance...")
    try {
      const { base64, mimeType } = await resizeImage(file)
      const res = await fetch("/api/scan-balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64, mimeType }),
      })
      const json = await res.json()
      if (res.ok && json.success && Number.isFinite(json.balance)) {
        setStartingBalance(Number(json.balance))
        setStatus(`✅ Bank balance applied: $${Number(json.balance).toFixed(2)}`)
      } else {
        setStatus(`⚠️ ${json.error || "The balance could not be read"}. Enter it manually.`)
      }
    } catch {
      setStatus("⚠️ Couldn't read the screenshot. Enter it manually.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          setStatus(null)
        }}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-yellow-400/30 bg-yellow-400/10 text-xs font-semibold text-yellow-300 hover:bg-yellow-400/20"
        title="Bank audit"
      >
        📷
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
          <div className="w-full max-w-sm space-y-3 rounded-t-2xl border border-[var(--n1-border)] bg-[var(--bg-app)] p-5 sm:rounded-2xl">
            <h3 className="text-sm font-bold text-white">Balance audit</h3>
            <p className="text-[11px] text-neutral-400">
              Upload a bank screenshot and the AI reads your available balance, or enter it manually.
            </p>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-700 bg-neutral-900 py-3 text-xs font-bold text-neutral-300 hover:border-yellow-400/40">
              {busy ? (
                <Loader2 className="size-4 animate-spin text-neutral-400" />
              ) : (
                <Camera className="size-4 text-neutral-400" />
              )}
              {busy ? "Reading balance..." : "Upload bank screenshot"}
              <input
                type="file"
                accept="image/*"
                onChange={handleFile}
                disabled={busy}
                className="hidden"
              />
            </label>

            {status && (
              <p className="rounded-xl border border-[var(--n1-border)] bg-neutral-900 px-3 py-2 text-[11px] font-semibold text-neutral-200">
                {status}
              </p>
            )}

            <input
              type="number"
              inputMode="decimal"
              value={manualBalance}
              onChange={(e) => setManualBalance(e.target.value)}
              placeholder="Real balance $ (manual)"
              className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 font-barlow text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  setStatus(null)
                }}
                className="flex-1 rounded-xl border border-neutral-700 py-2 text-xs font-semibold text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={apply}
                className="flex-1 rounded-xl bg-[var(--yellow)] py-2 text-xs font-bold text-black"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
