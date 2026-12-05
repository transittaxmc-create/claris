"use client"

/**
 * SETTINGS del CRM nuevo (la tuerquita ⋯) — SOLO lo que Miguel mandó
 * (2026-11-28 11:04 EST): Vehicle & driver + Payment info + Language
 * + SAVE. Ni el modo carro ni enlaces de cuenta viven aquí. Abajo,
 * separado, el panel de la nube del CRM de producción (entrar/salir)
 * porque la cuenta es la puerta de los datos en este teléfono.
 * Todo formulario sale sin guardar con X/Cancel.
 */
import { useEffect, useRef, useState } from "react"
import { fileToDownscaledDataUrl } from "@/lib/crm/crm-photos"
import { CRMNotifications } from "../crm-notifications"
import { SquareTerminalSettings } from "./square-terminal-settings"
import { CrmCloudPanel } from "./cloud-panel"
import { SquareConnectionPanel } from "./square-panel"
import type { CrmCtx } from "./ctx"
import { tx } from "./i18n"
import { AUTO_REPLY_DEFAULTS, AUTO_REPLY_KEYS, AUTO_REPLY_LABELS } from "@/lib/crm/auto-replies"
import { paymentConfigured } from "./helpers"
import { VEHICLE_COLORS, VEHICLE_MAKES, VEHICLE_MODELS, VEHICLE_YEARS, vehiclePhotoSrc, type Vehicle, type VehicleDocument } from "./types"

const newDocId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2)

/** Subida de la foto del QR de cobro de un método (Settings →
 *  Payment info, orden de Miguel 2026-12-01 ~21:25 EST): en
 *  Settings solo se establece; el uso es al cobrar. */
function QrUpload({ label, value, onChange, toast }: { label: string; value: string; onChange: (v: string) => void; toast: (m: string) => void }) {
  const ref = useRef<HTMLInputElement | null>(null)
  return (
    <div className="fld">
      <label>{label} — {tx("QR code")}</label>
      {value ? (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={`${label} QR`} style={{ width: 150, height: 150, objectFit: "contain", background: "#fff", borderRadius: 10 }} />
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        <button type="button" className="btn" onClick={() => ref.current?.click()}>
          {value ? tx("Replace QR") : tx("Upload QR")}
        </button>
        {value ? (
          <button type="button" className="btn" onClick={() => onChange("")}>
            {tx("Remove QR")}
          </button>
        ) : null}
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) void fileToDownscaledDataUrl(f).then(onChange).catch(() => toast(tx("That photo could not be read.")))
        }}
      />
    </div>
  )
}

/** Una fila de Document Information: nombre + foto privada del
 *  documento, con descarga para que Miguel se la lleve (p. ej.
 *  adjuntarla a un email al seguro) cuando él lo decida. */
function DocRow({ doc, onChange, onRemove, toast }: { doc: VehicleDocument; onChange: (d: VehicleDocument) => void; onRemove: () => void; toast: (m: string) => void }) {
  const ref = useRef<HTMLInputElement | null>(null)
  return (
    <div className="fld" style={{ border: "1px solid var(--line, #2A3B57)", borderRadius: 12, padding: 10 }}>
      <label>{tx("Document name")}</label>
      <input value={doc.name} onChange={(e) => onChange({ ...doc, name: e.target.value })} placeholder={tx("Document name")} />
      {doc.photo ? (
        <div style={{ marginTop: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={doc.photo} alt={doc.name} style={{ width: "100%", maxHeight: 220, objectFit: "contain", background: "#0A1526", borderRadius: 10 }} />
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn" onClick={() => ref.current?.click()}>
          {doc.photo ? tx("Replace photo") : tx("Upload photo")}
        </button>
        {doc.photo ? (
          <a className="btn" href={doc.photo} download={`${doc.name || "document"}.jpg`} style={{ textDecoration: "none" }}>
            {tx("Download")}
          </a>
        ) : null}
        <button type="button" className="btn" onClick={onRemove}>
          {tx("Remove document")}
        </button>
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) void fileToDownscaledDataUrl(f).then((url) => onChange({ ...doc, photo: url })).catch(() => toast(tx("That photo could not be read.")))
        }}
      />
    </div>
  )
}

/** SETTINGS → TOMTOM (orden de Miguel, 2026-12-01 ~21:32 EST —
 *  "En setting. Pon eso."): el campo de su llave de TomTom. Se
 *  guarda al momento por su propia ruta server-side
 *  (/api/crm/settings/tomtom), que la valida contra TomTom antes
 *  de guardarla; la llave nunca se vuelve a mostrar ni baja al
 *  navegador — aquí solo se ve si hay una activa. */
function TomTomKeySection({ ctx }: { ctx: CrmCtx }) {
  const [configured, setConfigured] = useState<boolean | null>(null)
  // §91: si el chequeo de estado falla, la sección NO se queda en
  // "Checking…" para siempre — cae en un estado definido que lo dice.
  const [loadFailed, setLoadFailed] = useState(false)
  const [value, setValue] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  useEffect(() => {
    let alive = true
    fetch("/api/crm/settings/tomtom")
      .then(async (res) => {
        if (!alive) return
        if (res.status === 401) {
          setConfigured(null)
          setLoadFailed(true)
          setMsg(tx("Sign in to the CRM cloud first — the key is saved in your account."))
          return
        }
        const data = (await res.json()) as { configured?: boolean }
        setConfigured(!!data.configured)
        setLoadFailed(false)
      })
      .catch(() => {
        if (alive) {
          setConfigured(null)
          setLoadFailed(true)
        }
      })
    return () => {
      alive = false
    }
  }, [])

  const saveKey = async () => {
    const key = value.trim()
    if (!key || busy) return
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch("/api/crm/settings/tomtom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      })
      const data = (await res.json().catch(() => ({}))) as { configured?: boolean; verified?: boolean; error?: string }
      if (res.ok && data.configured) {
        setConfigured(true)
        setValue("")
        setMsg(data.verified ? tx("Key saved and verified with TomTom.") : tx("Key saved."))
        ctx.toast(tx("Key saved."))
      } else if (data.error === "key_rejected_by_tomtom") {
        setMsg(tx("That key was rejected by TomTom — check it and try again."))
      } else if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the key is saved in your account."))
      } else {
        setMsg(tx("The key could not be saved. Try again."))
      }
    } catch {
      setMsg(tx("The key could not be saved. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const removeKey = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch("/api/crm/settings/tomtom", { method: "DELETE" })
      const data = (await res.json().catch(() => ({}))) as { configured?: boolean }
      if (res.ok) {
        setConfigured(!!data.configured)
        setMsg("")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="setsec">{tx("TOMTOM — LIVE MAP")}</div>
      <div className="notebox">{tx("The key is stored privately in your account and used only by the server for the live map. It is never shown again.")}</div>
      <div className="notebox">
        {configured === null
          ? loadFailed
            ? tx("Could not check the TomTom key — close and reopen Settings to try again.")
            : tx("Checking the TomTom key…")
          : configured
            ? tx("TomTom key active — the live map is on.")
            : tx("No TomTom key yet — the live map is waiting for it.")}
      </div>
      <div className="fld">
        <label>{tx("TomTom API key")}</label>
        <input
          type="password"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={tx("Paste your TomTom API key")}
        />
      </div>
      {msg ? <div className="notebox">{msg}</div> : null}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn primary" disabled={busy || !value.trim()} onClick={() => void saveKey()}>
          {tx("Save key")}
        </button>
        {configured ? (
          <button type="button" className="btn" disabled={busy} onClick={() => void removeKey()}>
            {tx("Remove key")}
          </button>
        ) : null}
      </div>
    </>
  )
}

/** Campo de llave de un agente integrado: espejo del campo de TomTom
 *  (§67) — la llave nunca se muestra; solo se ve si hay una activa y
 *  pegar otra la reemplaza. */
function BuiltInKeyField(props: {
  label: string
  // §91: "failed" = el chequeo de estado no pudo completarse; el campo
  // lo dice tal cual en vez de quedarse en "Checking…" para siempre.
  // §93: el mismo estado pinta EL PUNTO junto a la línea de estado —
  // verde si el chequeo confirma la llave guardada, rojo si el chequeo
  // falló, gris si aún no hay llave o el chequeo va en curso.
  configured: boolean | null | "failed"
  /** §100: veredicto del último chequeo real; manda sobre el texto genérico. */
  health?: KeyHealth
  activeText: string
  waitingText: string
  value: string
  onChange: (v: string) => void
  onSave: () => void
  onRemove: () => void
  busy: boolean
  keyUrl?: string
}) {
  return (
    <>
      <div className="notebox keystat">
        <span className={props.configured === true && props.health?.state !== "replace_key" ? "keydot ok" : props.configured === "failed" || props.health?.state === "replace_key" ? "keydot bad" : "keydot"} aria-hidden="true" />
        <span>{props.configured === null ? tx("Checking…") : props.configured === "failed" ? tx("Could not check this key — close and reopen Settings to try again.") : props.configured ? tx(keyHealthLine(props.health ?? null, props.activeText)) : props.waitingText}</span>
      </div>
      <div className="fld">
        <label>{props.label}</label>
        {props.keyUrl ? (
          <a href={props.keyUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, marginLeft: 8 }}>
            {tx("Get key ↗")}
          </a>
        ) : null}
        <input
          type="password"
          autoComplete="off"
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={tx("Paste the API key")}
        />
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn primary" disabled={props.busy || !props.value.trim()} onClick={() => props.onSave()}>
          {tx("Save key")}
        </button>
        {props.configured === true ? (
          <button type="button" className="btn" disabled={props.busy} onClick={() => props.onRemove()}>
            {tx("Remove key")}
          </button>
        ) : null}
      </div>
    </>
  )
}

type BuiltInId = "gemini" | "deepseek" | "anthropic" | "openai" | "xai" | "openrouter" | "zai" | "groq" | "siliconflow" | "mistral" | "cohere" | "pollinations" | "scaleway" | "alibaba" | "requesty" | "vercelGateway" | "netmind"

type KeyHealthState = "working" | "replace_key" | "funds_or_quota" | "rate_limited" | "provider_unavailable" | "unchecked"
type KeyHealth = { state: KeyHealthState; checkedAt: string; httpStatus?: number; providerCode?: string } | null

/** §100: la línea de estado REAL de una llave: el veredicto del último
 *  chequeo contra el proveedor, con la causa — nunca un genérico. */
function keyHealthLine(health: KeyHealth, activeText: string): string {
  if (!health) return activeText
  const when = health.checkedAt ? ` (checked ${health.checkedAt.slice(0, 10)})` : ""
  switch (health.state) {
    case "working":
      return `${activeText} Verified with the provider${when}.`
    case "replace_key":
      return `This key was REJECTED by the provider (expired or invalid) — replace the key.${when}`
    case "funds_or_quota":
      return `The provider reports NO FUNDS or quota left — add funds at the provider; the key itself is fine.${when}`
    case "rate_limited":
      return `The provider is rate-limiting this key right now — it is rechecked automatically.${when}`
    case "provider_unavailable":
      return `The provider did not answer at the last check — it is rechecked automatically.${when}`
    default:
      return "Key saved — not verified with the provider yet."
  }
}

type AgentsStatus = {
  gemini: { configured: boolean; health?: KeyHealth }
  deepseek: { configured: boolean; health?: KeyHealth }
  anthropic: { configured: boolean; health?: KeyHealth }
  openai: { configured: boolean; health?: KeyHealth }
  xai: { configured: boolean; health?: KeyHealth }
  openrouter: { configured: boolean; health?: KeyHealth }
  zai: { configured: boolean; health?: KeyHealth }
  groq: { configured: boolean; health?: KeyHealth }
  cloudflare: { configured: boolean; health?: KeyHealth }
  siliconflow: { configured: boolean; health?: KeyHealth }
  mistral: { configured: boolean; health?: KeyHealth }
  cohere: { configured: boolean; health?: KeyHealth }
  pollinations: { configured: boolean; health?: KeyHealth }
  scaleway: { configured: boolean; health?: KeyHealth }
  alibaba: { configured: boolean; health?: KeyHealth }
  requesty: { configured: boolean; health?: KeyHealth }
  vercelGateway: { configured: boolean; health?: KeyHealth }
  netmind: { configured: boolean; health?: KeyHealth }
  custom: Array<{ id: string; name: string; model?: string; endpoint?: string; configured: boolean }>
}

/** SETTINGS → AGENTS — API KEYS (orden de Miguel, 2026-12-04): las
 *  llaves de los agentes viven aquí, como la de TomTom (§67). Se
 *  guardan por su ruta server-side (/api/crm/settings/agents) en el
 *  campo reservado agentConfig de su crm_settings (§75); la llave
 *  nunca se vuelve a mostrar — solo se ve si cada agente tiene una.
 *  Los agentes personalizados (nombre + llave + modelo/endpoint
 *  opcionales, API compatible con OpenAI) aparecen después como
 *  opciones en el chat del CRM. */
function AgentKeysSection({ ctx }: { ctx: CrmCtx }) {
  const [status, setStatus] = useState<AgentsStatus | null>(null)
  // §91: un chequeo fallido no deja los campos en "Checking…" eterno.
  const [loadFailed, setLoadFailed] = useState(false)
  const [geminiKey, setGeminiKey] = useState("")
  const [deepseekKey, setDeepseekKey] = useState("")
  const [anthropicKey, setAnthropicKey] = useState("")
  const [openaiKey, setOpenaiKey] = useState("")
  const [xaiKey, setXaiKey] = useState("")
  const [openrouterKey, setOpenrouterKey] = useState("")
  const [zaiKey, setZaiKey] = useState("")
  const [groqKey, setGroqKey] = useState("")
  const [siliconflowKey, setSiliconflowKey] = useState("")
  const [mistralKey, setMistralKey] = useState("")
  const [cohereKey, setCohereKey] = useState("")
  const [pollinationsKey, setPollinationsKey] = useState("")
  const [scalewayKey, setScalewayKey] = useState("")
  const [alibabaKey, setAlibabaKey] = useState("")
  const [requestyKey, setRequestyKey] = useState("")
  const [vercelGatewayKey, setVercelGatewayKey] = useState("")
  const [netmindKey, setNetmindKey] = useState("")
  const [agentPick, setAgentPick] = useState<string>("gemini")
  const [cloudflareAccountId, setCloudflareAccountId] = useState("")
  const [cloudflareToken, setCloudflareToken] = useState("")
  const keyFields: Record<BuiltInId, { value: string; set: (v: string) => void }> = {
    gemini: { value: geminiKey, set: setGeminiKey },
    deepseek: { value: deepseekKey, set: setDeepseekKey },
    anthropic: { value: anthropicKey, set: setAnthropicKey },
    openai: { value: openaiKey, set: setOpenaiKey },
    xai: { value: xaiKey, set: setXaiKey },
    openrouter: { value: openrouterKey, set: setOpenrouterKey },
    zai: { value: zaiKey, set: setZaiKey },
    groq: { value: groqKey, set: setGroqKey },
    siliconflow: { value: siliconflowKey, set: setSiliconflowKey },
    mistral: { value: mistralKey, set: setMistralKey },
    cohere: { value: cohereKey, set: setCohereKey },
    pollinations: { value: pollinationsKey, set: setPollinationsKey },
    scaleway: { value: scalewayKey, set: setScalewayKey },
    alibaba: { value: alibabaKey, set: setAlibabaKey },
    requesty: { value: requestyKey, set: setRequestyKey },
    vercelGateway: { value: vercelGatewayKey, set: setVercelGatewayKey },
    netmind: { value: netmindKey, set: setNetmindKey },
  }
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const [cName, setCName] = useState("")
  const [cKey, setCKey] = useState("")
  const [cModel, setCModel] = useState("")
  const [cEndpoint, setCEndpoint] = useState("")

  const load = async () => {
    try {
      const res = await fetch("/api/crm/settings/agents")
      if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the keys are saved in your account."))
        setLoadFailed(true)
        return
      }
      if (res.ok) {
        setStatus((await res.json()) as AgentsStatus)
        setLoadFailed(false)
      } else {
        setLoadFailed(true)
      }
    } catch {
      setLoadFailed(true)
    }
  }
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const saveBuiltIn = async (provider: BuiltInId) => {
    const key = keyFields[provider].value.trim()
    if (!key || busy) return
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch("/api/crm/settings/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, key }),
      })
      const data = (await res.json().catch(() => ({}))) as AgentsStatus & { verified?: boolean; error?: string }
      if (res.ok && data && data[provider]) {
        setStatus(data)
        keyFields[provider].set("")
        setMsg(data.verified ? tx("Key saved and verified with the provider.") : tx("Key saved."))
        ctx.toast(tx("Key saved."))
      } else if (data.error === "key_not_active" || data.error === `key_rejected_by_${provider}`) {
        const st = (data as { health?: KeyHealth }).health?.state
        setMsg(tx(st === "funds_or_quota" ? "The provider reports no funds or quota for that key — add funds at the provider. The key was NOT saved." : st === "provider_unavailable" || st === "rate_limited" ? "The provider could not verify that key right now — the key was NOT saved. Try again in a moment." : "That key was rejected by the provider (expired or invalid) — replace the key. It was NOT saved."))
      } else if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the keys are saved in your account."))
      } else {
        setMsg(tx("The key could not be saved. Try again."))
      }
    } catch {
      setMsg(tx("The key could not be saved. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const removeBuiltIn = async (provider: BuiltInId) => {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch("/api/crm/settings/agents", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      })
      if (res.ok) setStatus((await res.json()) as AgentsStatus)
    } finally {
      setBusy(false)
    }
  }

  // Cloudflare (§83) guarda DOS valores juntos: Account ID + API Token.
  const saveCloudflare = async () => {
    const accountId = cloudflareAccountId.trim()
    const key = cloudflareToken.trim()
    if (!accountId || !key || busy) return
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch("/api/crm/settings/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "cloudflare", key, accountId }),
      })
      const data = (await res.json().catch(() => ({}))) as AgentsStatus & { verified?: boolean; error?: string }
      if (res.ok && data && data.cloudflare) {
        setStatus(data)
        setCloudflareAccountId("")
        setCloudflareToken("")
        setMsg(data.verified ? tx("Key saved and verified with the provider.") : tx("Key saved."))
        ctx.toast(tx("Key saved."))
      } else if (data.error === "key_not_active" || data.error === "key_rejected_by_cloudflare") {
        const st = (data as { health?: KeyHealth }).health?.state
        setMsg(tx(st === "funds_or_quota" ? "The provider reports no funds or quota for that key — add funds at the provider. The key was NOT saved." : st === "provider_unavailable" || st === "rate_limited" ? "The provider could not verify that key right now — the key was NOT saved. Try again in a moment." : "That key was rejected by the provider (expired or invalid) — replace the key. It was NOT saved."))
      } else if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the keys are saved in your account."))
      } else {
        setMsg(tx("The key could not be saved. Try again."))
      }
    } catch {
      setMsg(tx("The key could not be saved. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const removeCloudflare = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch("/api/crm/settings/agents", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "cloudflare" }),
      })
      if (res.ok) setStatus((await res.json()) as AgentsStatus)
    } finally {
      setBusy(false)
    }
  }

  const addCustom = async () => {
    if (busy || !cName.trim() || !cKey.trim()) return
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch("/api/crm/settings/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ custom: { name: cName.trim(), apiKey: cKey.trim(), model: cModel.trim(), endpoint: cEndpoint.trim() } }),
      })
      const data = (await res.json().catch(() => ({}))) as AgentsStatus & { error?: string }
      if (res.ok && data && Array.isArray(data.custom)) {
        setStatus(data)
        setCName("")
        setCKey("")
        setCModel("")
        setCEndpoint("")
        setMsg(tx("Agent added — it now appears in the CRM chat."))
        ctx.toast(tx("Agent added."))
      } else if (data.error === "invalid_endpoint") {
        setMsg(tx("That endpoint is not a valid https URL."))
      } else if (data.error === "invalid_key") {
        setMsg(tx("That key does not look valid — check it and try again."))
      } else if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the keys are saved in your account."))
      } else {
        setMsg(tx("The agent could not be added. Try again."))
      }
    } catch {
      setMsg(tx("The agent could not be added. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const removeCustom = async (id: string) => {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch("/api/crm/settings/agents", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customId: id }),
      })
      if (res.ok) setStatus((await res.json()) as AgentsStatus)
    } finally {
      setBusy(false)
    }
  }

  // §100: re-chequeo a demanda — el mismo que corre a diario solo.
  const [rechecking, setRechecking] = useState(false)
  const recheckAll = async () => {
    if (rechecking) return
    setRechecking(true)
    setMsg("")
    try {
      const res = await fetch("/api/crm/settings/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recheck: true }),
      })
      const data = (await res.json().catch(() => ({}))) as AgentsStatus & { rechecked?: Array<{ provider: string; health: KeyHealth }> }
      if (res.ok && data) {
        setStatus(data)
        const bad = (data.rechecked || []).filter((r) => r.health && r.health.state !== "working")
        setMsg(tx(bad.length ? `Re-check done: ${bad.length} key(s) need attention — each field above says why.` : "Re-check done: every saved key answered OK at its provider."))
      } else if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the keys are saved in your account."))
      } else {
        setMsg(tx("The re-check could not be completed. Try again."))
      }
    } catch {
      setMsg(tx("The re-check could not be completed. Try again."))
    } finally {
      setRechecking(false)
    }
  }

  return (
    <>
      <div className="setsec">{tx("AGENTS — API KEYS")}</div>
      <div style={{ display: "flex", gap: 8, margin: "0 0 8px" }}>
        <button type="button" className="btn" disabled={rechecking || busy} onClick={() => void recheckAll()}>
          {tx(rechecking ? "Re-checking keys…" : "Re-check all keys now")}
        </button>
      </div>
      <div className="notebox">{tx("The agents' keys live here, like the TomTom key: stored privately in your account, used only by the server, never shown again. Paste a key and that agent turns on in the chat — nothing else to set up.")}</div>
      <div className="fld">
        <label>{tx("AGENT — pick one to open its key form (only that form opens; the rest stay closed)")}</label>
        <select value={agentPick} onChange={(e) => setAgentPick(e.target.value)}>
          <option value="gemini">Gemini — Google</option>
          <option value="deepseek">DeepSeek — Dixie</option>
          <option value="anthropic">Anthropic — Claude</option>
          <option value="openai">OpenAI — ChatGPT</option>
          <option value="xai">xAI — Grok</option>
          <option value="openrouter">OpenRouter</option>
          <option value="zai">Z.AI — GLM</option>
          <option value="groq">Groq</option>
          <option value="cloudflare">Cloudflare — Workers AI</option>
          <option value="siliconflow">SiliconFlow</option>
          <option value="mistral">Mistral</option>
          <option value="cohere">Cohere</option>
          <option value="pollinations">Pollinations</option>
          <option value="scaleway">Scaleway</option>
          <option value="alibaba">Alibaba — Qwen</option>
          <option value="requesty">Requesty</option>
          <option value="vercelGateway">Vercel AI Gateway</option>
          <option value="netmind">NetMind</option>
        </select>
      </div>
      {agentPick === "gemini" && (
<BuiltInKeyField
        label={tx("Gemini API key — accounting assistant")}
        keyUrl="https://aistudio.google.com/apikey"
        configured={status ? status.gemini.configured : loadFailed ? "failed" : null}
        health={status?.gemini.health ?? null}
        activeText={tx("Gemini key active.")}
        waitingText={tx("No Gemini key in Settings — the server variable still applies if one exists.")}
        value={geminiKey}
        onChange={setGeminiKey}
        onSave={() => void saveBuiltIn("gemini")}
        onRemove={() => void removeBuiltIn("gemini")}
        busy={busy}
      />
      )}
      {agentPick === "deepseek" && (
<BuiltInKeyField
        label={tx("DeepSeek API key — Dixie")}
        keyUrl="https://platform.deepseek.com/api_keys"
        configured={status ? status.deepseek.configured : loadFailed ? "failed" : null}
        health={status?.deepseek.health ?? null}
        activeText={tx("DeepSeek key active — Dixie answers in the CRM chat.")}
        waitingText={tx("No DeepSeek key yet — Dixie is waiting for it.")}
        value={deepseekKey}
        onChange={setDeepseekKey}
        onSave={() => void saveBuiltIn("deepseek")}
        onRemove={() => void removeBuiltIn("deepseek")}
        busy={busy}
      />
      )}
      {agentPick === "anthropic" && (
<BuiltInKeyField
        label={tx("Anthropic API key — Claude")}
        keyUrl="https://console.anthropic.com/settings/keys"
        configured={status ? status.anthropic.configured : loadFailed ? "failed" : null}
        health={status?.anthropic.health ?? null}
        activeText={tx("Anthropic key active — Claude answers in the CRM chat.")}
        waitingText={tx("No Anthropic key yet — Claude is waiting for it.")}
        value={anthropicKey}
        onChange={setAnthropicKey}
        onSave={() => void saveBuiltIn("anthropic")}
        onRemove={() => void removeBuiltIn("anthropic")}
        busy={busy}
      />
      )}
      {agentPick === "openai" && (
<BuiltInKeyField
        label={tx("OpenAI API key — ChatGPT")}
        keyUrl="https://platform.openai.com/api-keys"
        configured={status ? status.openai.configured : loadFailed ? "failed" : null}
        health={status?.openai.health ?? null}
        activeText={tx("OpenAI key active — ChatGPT answers in the CRM chat.")}
        waitingText={tx("No OpenAI key yet — ChatGPT is waiting for it.")}
        value={openaiKey}
        onChange={setOpenaiKey}
        onSave={() => void saveBuiltIn("openai")}
        onRemove={() => void removeBuiltIn("openai")}
        busy={busy}
      />
      )}
      {agentPick === "xai" && (
<BuiltInKeyField
        label={tx("xAI API key — Grok")}
        keyUrl="https://console.x.ai"
        configured={status ? status.xai.configured : loadFailed ? "failed" : null}
        health={status?.xai.health ?? null}
        activeText={tx("xAI key active — Grok answers in the CRM chat.")}
        waitingText={tx("No xAI key yet — Grok is waiting for it.")}
        value={xaiKey}
        onChange={setXaiKey}
        onSave={() => void saveBuiltIn("xai")}
        onRemove={() => void removeBuiltIn("xai")}
        busy={busy}
      />
      )}
      {agentPick === "openrouter" && (
<BuiltInKeyField
        label={tx("OpenRouter API key — free package")}
        keyUrl="https://openrouter.ai/keys"
        configured={status ? status.openrouter.configured : loadFailed ? "failed" : null}
        health={status?.openrouter.health ?? null}
        activeText={tx("OpenRouter key active — the free package (Nemotron 3 Ultra, Nemotron 3.5 Super VL, ERNIE-5.5-Flash-Preview, Gemma 4 31B) answers in the AI Team room.")}
        waitingText={tx("No OpenRouter key yet — the free package is waiting for it.")}
        value={openrouterKey}
        onChange={setOpenrouterKey}
        onSave={() => void saveBuiltIn("openrouter")}
        onRemove={() => void removeBuiltIn("openrouter")}
        busy={busy}
      />
      )}
      {agentPick === "zai" && (
<BuiltInKeyField
        label={tx("Z.AI API key — GLM free models")}
        keyUrl="https://z.ai/manage-apikey/apikey-list"
        configured={status ? status.zai.configured : loadFailed ? "failed" : null}
        health={status?.zai.health ?? null}
        activeText={tx("Z.AI key active — the free GLM package (GLM-4.7-Flash, GLM-4.6V-Flash, GLM-4.5-Flash) answers in the AI Team room.")}
        waitingText={tx("No Z.AI key yet — the free GLM package is waiting for it.")}
        value={zaiKey}
        onChange={setZaiKey}
        onSave={() => void saveBuiltIn("zai")}
        onRemove={() => void removeBuiltIn("zai")}
        busy={busy}
      />
      )}
      {agentPick === "groq" && (
<BuiltInKeyField
        label={tx("Groq API key — free tier")}
        keyUrl="https://console.groq.com/keys"
        configured={status ? status.groq.configured : loadFailed ? "failed" : null}
        health={status?.groq.health ?? null}
        activeText={tx("Groq key active — the free package (GPT-OSS 120B, Qwen3.8 27B, GPT-OSS 20B) answers in the AI Team room.")}
        waitingText={tx("No Groq key yet — the free package is waiting for it.")}
        value={groqKey}
        onChange={setGroqKey}
        onSave={() => void saveBuiltIn("groq")}
        onRemove={() => void removeBuiltIn("groq")}
        busy={busy}
      />
      )}
      {agentPick === "siliconflow" && (
<BuiltInKeyField
        label={tx("SiliconFlow API key — free models")}
        keyUrl="https://cloud.siliconflow.com/account/ak"
        configured={status ? status.siliconflow.configured : loadFailed ? "failed" : null}
        health={status?.siliconflow.health ?? null}
        activeText={tx("SiliconFlow key active — the free package (DeepSeek-R1, Qwen3 8B, GLM-4 9B) answers in the AI Team room.")}
        waitingText={tx("No SiliconFlow key yet — the free package is waiting for it.")}
        value={siliconflowKey}
        onChange={setSiliconflowKey}
        onSave={() => void saveBuiltIn("siliconflow")}
        onRemove={() => void removeBuiltIn("siliconflow")}
        busy={busy}
      />
      )}
      {agentPick === "mistral" && (
<BuiltInKeyField
        label={tx("Mistral API key — free tier")}
        keyUrl="https://console.mistral.ai/api-keys"
        configured={status ? status.mistral.configured : loadFailed ? "failed" : null}
        health={status?.mistral.health ?? null}
        activeText={tx("Mistral key active — the free Experiment package (Mistral Small, Mistral Medium, Codestral) answers in the AI Team room.")}
        waitingText={tx("No Mistral key yet — the free package is waiting for it.")}
        value={mistralKey}
        onChange={setMistralKey}
        onSave={() => void saveBuiltIn("mistral")}
        onRemove={() => void removeBuiltIn("mistral")}
        busy={busy}
      />
      )}
      {agentPick === "cohere" && (
<BuiltInKeyField
        label={tx("Cohere API key — free tier")}
        keyUrl="https://dashboard.cohere.com/api-keys"
        configured={status ? status.cohere.configured : loadFailed ? "failed" : null}
        health={status?.cohere.health ?? null}
        activeText={tx("Cohere key active — the free trial package (Command A, Command R7B) answers in the AI Team room.")}
        waitingText={tx("No Cohere key yet — the free package is waiting for it.")}
        value={cohereKey}
        onChange={setCohereKey}
        onSave={() => void saveBuiltIn("cohere")}
        onRemove={() => void removeBuiltIn("cohere")}
        busy={busy}
      />
      )}
      {agentPick === "pollinations" && (
<BuiltInKeyField
        label={tx("Pollinations API key — free credits")}
        keyUrl="https://enter.pollinations.ai"
        configured={status ? status.pollinations.configured : loadFailed ? "failed" : null}
        health={status?.pollinations.health ?? null}
        activeText={tx("Pollinations key active — the free package (DeepSeek V4.1 Flash, Qwen3 VL 235B, GLM-5.3, Kimi K3.1 Pro) answers in the AI Team room.")}
        waitingText={tx("No Pollinations key yet — the free package is waiting for it.")}
        value={pollinationsKey}
        onChange={setPollinationsKey}
        onSave={() => void saveBuiltIn("pollinations")}
        onRemove={() => void removeBuiltIn("pollinations")}
        busy={busy}
      />
      )}
      {agentPick === "scaleway" && (
<BuiltInKeyField
        label={tx("Scaleway API key — free while in beta")}
        keyUrl="https://console.scaleway.com/iam/api-keys"
        configured={status ? status.scaleway.configured : loadFailed ? "failed" : null}
        health={status?.scaleway.health ?? null}
        activeText={tx("Scaleway key active — the free-while-in-beta package (GLM-5.3, DeepSeek V4.1 Flash, Qwen3.8 27B, Llama 3.3 70B) answers in the AI Team room.")}
        waitingText={tx("No Scaleway key yet — the free package is waiting for it.")}
        value={scalewayKey}
        onChange={setScalewayKey}
        onSave={() => void saveBuiltIn("scaleway")}
        onRemove={() => void removeBuiltIn("scaleway")}
        busy={busy}
      />
      )}
      {agentPick === "alibaba" && (
<BuiltInKeyField
        label={tx("Alibaba API key — Qwen free quota")}
        keyUrl="https://modelstudio.console.alibabacloud.com/ap-southeast-1/settings/api-key"
        configured={status ? status.alibaba.configured : loadFailed ? "failed" : null}
        health={status?.alibaba.health ?? null}
        activeText={tx("Alibaba key active — the Qwen package (Qwen3.7 Plus, Qwen3.8 Flash, Qwen4 Max) answers in the AI Team room on the 90-day free quota.")}
        waitingText={tx("No Alibaba key yet — the Qwen free-quota package is waiting for it.")}
        value={alibabaKey}
        onChange={setAlibabaKey}
        onSave={() => void saveBuiltIn("alibaba")}
        onRemove={() => void removeBuiltIn("alibaba")}
        busy={busy}
      />
      )}
      {agentPick === "requesty" && (
<BuiltInKeyField
        label={tx("Requesty API key — 200 free requests/day")}
        keyUrl="https://app.requesty.ai"
        configured={status ? status.requesty.configured : loadFailed ? "failed" : null}
        health={status?.requesty.health ?? null}
        activeText={tx("Requesty key active — the free package (Nemotron 3 Ultra, Gemma 4 31B, Nemotron 3.5 Lightning) answers in the AI Team room within the free tier's 200 requests per day.")}
        waitingText={tx("No Requesty key yet — the free package is waiting for it.")}
        value={requestyKey}
        onChange={setRequestyKey}
        onSave={() => void saveBuiltIn("requesty")}
        onRemove={() => void removeBuiltIn("requesty")}
        busy={busy}
      />
      )}
      {agentPick === "vercelGateway" && (
<BuiltInKeyField
        label={tx("Vercel AI Gateway API key — $5/mo free credit")}
        keyUrl="https://vercel.com/dashboard"
        configured={status ? status.vercelGateway.configured : loadFailed ? "failed" : null}
        health={status?.vercelGateway.health ?? null}
        activeText={tx("Vercel AI Gateway key active — the $0 package (Nemotron 3.5 Lightning Free, Flint v1.1, Beam 1.0 Contributor) answers in the AI Team room without consuming the $5/month free credit.")}
        waitingText={tx("No Vercel AI Gateway key yet — the $0 package is waiting for it.")}
        value={vercelGatewayKey}
        onChange={setVercelGatewayKey}
        onSave={() => void saveBuiltIn("vercelGateway")}
        onRemove={() => void removeBuiltIn("vercelGateway")}
        busy={busy}
      />
      )}
      {agentPick === "netmind" && (
<BuiltInKeyField
        label={tx("NetMind API key — 1,000 free signup credits")}
        keyUrl="https://power.netmind.ai"
        configured={status ? status.netmind.configured : loadFailed ? "failed" : null}
        health={status?.netmind.health ?? null}
        activeText={tx("NetMind key active — the package (DeepSeek V4 Pro, DeepSeek V4.1 Flash, Qwen3.8 Max) answers in the AI Team room, spending the one-time 1,000 free signup credits.")}
        waitingText={tx("No NetMind key yet — the package is waiting for it.")}
        value={netmindKey}
        onChange={setNetmindKey}
        onSave={() => void saveBuiltIn("netmind")}
        onRemove={() => void removeBuiltIn("netmind")}
        busy={busy}
      />
      )}
      {agentPick === "cloudflare" && (
        <>
      <div className="notebox">
        {status === null
          ? loadFailed
            ? tx("Could not check the keys — close and reopen Settings to try again.")
            : tx("Checking…")
          : status.cloudflare.configured
            ? tx(keyHealthLine(status.cloudflare.health ?? null, "Cloudflare values active — the free package (Llama 3.3 70B, Qwen3 30B, DeepSeek-R1 Distill) answers in the AI Team room."))
            : tx("No Cloudflare values yet — the free package needs BOTH the Account ID and the API Token.")}
      </div>
      <div className="fld">
        <label>{tx("Cloudflare Account ID — Workers AI free package")}</label>
        <input
          autoComplete="off"
          value={cloudflareAccountId}
          onChange={(e) => setCloudflareAccountId(e.target.value)}
          placeholder={tx("Paste the Cloudflare Account ID")}
        />
      </div>
      <div className="fld">
        <label>{tx("Cloudflare API Token — Workers AI free package")}</label>
        <input
          type="password"
          autoComplete="off"
          value={cloudflareToken}
          onChange={(e) => setCloudflareToken(e.target.value)}
          placeholder={tx("Paste the API token")}
        />
      </div>
      <div style={{ margin: "4px 0 8px" }}>
        <a href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
          {tx("Get key ↗")}
        </a>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn primary" disabled={busy || !cloudflareAccountId.trim() || !cloudflareToken.trim()} onClick={() => void saveCloudflare()}>
          {tx("Save key")}
        </button>
        {status?.cloudflare.configured ? (
          <button type="button" className="btn" disabled={busy} onClick={() => void removeCloudflare()}>
            {tx("Remove key")}
          </button>
        ) : null}
      </div>
        </>
      )}
      {msg ? <div className="notebox">{msg}</div> : null}
      <div className="setsec">{tx("MORE AGENTS")}</div>
      <div className="notebox">{tx("Add any other agent whose API is OpenAI-compatible: a name, its key, and optionally its model and endpoint. It appears as an option in the CRM chat and answers there.")}</div>
      {(status?.custom || []).map((a) => (
        <div key={a.id} className="notebox" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span>
            <span className={a.configured ? "keydot ok" : "keydot"} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "middle" }} />
            <b>{a.name}</b>
            {a.model ? ` · ${a.model}` : ""}
            {a.endpoint ? ` · ${a.endpoint}` : ""} — {a.configured ? tx("key active") : tx("no key")}
          </span>
          <button type="button" className="btn" disabled={busy} onClick={() => void removeCustom(a.id)}>
            {tx("Remove")}
          </button>
        </div>
      ))}
      <div className="fld">
        <label>{tx("Agent name")}</label>
        <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder={tx("e.g. ChatGPT")} />
      </div>
      <div className="fld">
        <label>{tx("API key")}</label>
        <input type="password" autoComplete="off" value={cKey} onChange={(e) => setCKey(e.target.value)} placeholder={tx("Paste the API key")} />
      </div>
      <div className="fld">
        <label>{tx("Model (optional)")}</label>
        <input value={cModel} onChange={(e) => setCModel(e.target.value)} placeholder="gpt-4o-mini" />
      </div>
      <div className="fld">
        <label>{tx("Endpoint (optional)")}</label>
        <input value={cEndpoint} onChange={(e) => setCEndpoint(e.target.value)} placeholder="https://api.openai.com/v1" />
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn primary" disabled={busy || !cName.trim() || !cKey.trim()} onClick={() => void addCustom()}>
          {tx("Add agent")}
        </button>
      </div>
    </>
  )
}

type ServiceStatus = {
  github: { configured: boolean }
  vercel: { configured: boolean }
  supabase: { configured: boolean }
  accessEnabled: boolean
}

type ServiceField = "githubToken" | "vercelToken" | "supabaseUrl" | "supabaseServiceKey"

/** SETTINGS → SERVICE KEYS (orden de Miguel, 2026-12-04, §77): las
 *  claves de servicio (GitHub, Vercel, Supabase) viven aquí, SOLO en
 *  el servidor (crm_settings, campos reservados serviceKeys /
 *  serviceAccess), como las de TomTom y las de los agentes. Sirven
 *  para CONSULTAS de solo lectura de los agentes del chat — y solo
 *  cuando Miguel enciende el switch «Service-key access» en el panel
 *  del chat; el servidor verifica ese switch en cada consulta. */
function ServiceKeysSection({ ctx }: { ctx: CrmCtx }) {
  const [status, setStatus] = useState<ServiceStatus | null>(null)
  // §91: un chequeo fallido no deja los campos en "Checking…" eterno.
  const [loadFailed, setLoadFailed] = useState(false)
  const [values, setValues] = useState<Record<ServiceField, string>>({
    githubToken: "",
    vercelToken: "",
    supabaseUrl: "",
    supabaseServiceKey: "",
  })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  const load = async () => {
    try {
      const res = await fetch("/api/crm/settings/service-keys")
      if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the keys are saved in your account."))
        setLoadFailed(true)
        return
      }
      if (res.ok) {
        setStatus((await res.json()) as ServiceStatus)
        setLoadFailed(false)
      } else {
        setLoadFailed(true)
      }
    } catch {
      setLoadFailed(true)
    }
  }
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = async (field: ServiceField) => {
    const value = values[field].trim()
    if (!value || busy) return
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch("/api/crm/settings/service-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field, value }),
      })
      const data = (await res.json().catch(() => ({}))) as ServiceStatus & { verified?: boolean; error?: string }
      if (res.ok && data && data.github) {
        setStatus(data)
        setValues((v) => ({ ...v, [field]: "" }))
        setMsg(data.verified ? tx("Key saved and verified with the service.") : tx("Key saved."))
        ctx.toast(tx("Key saved."))
      } else if (data.error === `key_rejected_by_${field}`) {
        setMsg(tx("That key was rejected by the service — check it and try again."))
      } else if (data.error === "invalid_value") {
        setMsg(tx("That value does not look valid — check it and try again."))
      } else if (res.status === 401) {
        setMsg(tx("Sign in to the CRM cloud first — the keys are saved in your account."))
      } else {
        setMsg(tx("The key could not be saved. Try again."))
      }
    } catch {
      setMsg(tx("The key could not be saved. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (field: ServiceField) => {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch("/api/crm/settings/service-keys", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field }),
      })
      if (res.ok) setStatus((await res.json()) as ServiceStatus)
    } finally {
      setBusy(false)
    }
  }

  const secretField = (
    field: ServiceField,
    label: string,
    configured: boolean | null | "failed",
    activeText: string,
    waitingText: string,
  ) => (
    <BuiltInKeyField
      label={tx(label)}
      configured={configured}
      activeText={tx(activeText)}
      waitingText={tx(waitingText)}
      value={values[field]}
      onChange={(v) => setValues((s) => ({ ...s, [field]: v }))}
      onSave={() => void save(field)}
      onRemove={() => void remove(field)}
      busy={busy}
    />
  )

  return (
    <>
      <div className="setsec">{tx("SERVICE KEYS — GITHUB · VERCEL · SUPABASE")}</div>
      <div className="notebox">{tx("These keys live only on the server, like the TomTom and agent keys — never shown again. They power READ-ONLY consults for the chat agents (repo files, Vercel deployments, Supabase state), and only while the Service-key access switch in the chat panel is ON. Nothing can commit or deploy from the chat.")}</div>
      {secretField("githubToken", "GitHub token", status ? status.github.configured : loadFailed ? "failed" : null, "GitHub token active.", "No GitHub token yet.")}
      {secretField("vercelToken", "Vercel token", status ? status.vercel.configured : loadFailed ? "failed" : null, "Vercel token active.", "No Vercel token yet.")}
      <div className="notebox">
        {status === null
          ? loadFailed
            ? tx("Could not check the keys — close and reopen Settings to try again.")
            : tx("Checking…")
          : status.supabase.configured
            ? tx("Supabase URL and service-role key active.")
            : tx("Supabase needs both its URL and its service-role key.")}
      </div>
      <div className="fld">
        <label>{tx("Supabase URL")}</label>
        <input
          autoComplete="off"
          value={values.supabaseUrl}
          onChange={(e) => setValues((s) => ({ ...s, supabaseUrl: e.target.value }))}
          placeholder="https://…supabase.co"
        />
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn primary" disabled={busy || !values.supabaseUrl.trim()} onClick={() => void save("supabaseUrl")}>
          {tx("Save URL")}
        </button>
      </div>
      {secretField("supabaseServiceKey", "Supabase service-role key", status ? status.supabase.configured : loadFailed ? "failed" : null, "Supabase service-role key active.", "No Supabase service-role key yet.")}
      {msg ? <div className="notebox">{msg}</div> : null}
      <div className="notebox">
        {status === null
          ? loadFailed
            ? tx("Could not check the access switch — close and reopen Settings to try again.")
            : tx("Checking the access switch…")
          : status.accessEnabled
            ? tx("Service-key access is ON (switch in the chat panel).")
            : tx("Service-key access is OFF — turn it on from the switch in the chat panel when you want the agents to consult.")}
      </div>
    </>
  )
}

const DOC_PRESETS = ["Insurance", "DMV Inspection", "TLC Diamonds", "Hack License", "Vehicle Registration"]

export function SettingsSheet({ ctx }: { ctx: CrmCtx }) {
  const [draft, setDraft] = useState<Vehicle>({ ...ctx.vehicle })
  // P2-20c: el idioma sigue el patrón de la hoja (borrador + SAVE);
  // antes se aplicaba al tocarlo, sin esperar al SAVE ni respetar Cancel.
  const [langDraft, setLangDraft] = useState(ctx.lang)
  const [modelOther, setModelOther] = useState("")
  const fileRef = useRef<HTMLInputElement | null>(null)
  const set = (p: Partial<Vehicle>) => setDraft((d) => ({ ...d, ...p }))
  const close = () => ctx.patchUi({ settings: false })
  const models = draft.make ? VEHICLE_MODELS[draft.make] || ["Other"] : []
  const photoSrc = vehiclePhotoSrc(draft)
  const photoLabel = draft.photo
    ? tx("Your photo")
    : photoSrc
      ? tx("Vehicle photo · 2025 Toyota Grand Highlander")
      : tx("No photo for this vehicle yet — upload yours below.")

  function save() {
    const out = { ...draft }
    if (out.model === "Other" && modelOther.trim()) out.model = modelOther.trim()
    ctx.saveVehicle(out)
    if (langDraft !== ctx.lang) ctx.setLang(langDraft)
    close()
    ctx.toast(tx("Settings saved."))
  }

  return (
    <div className="sheetwrap">
      <div className="sheet setsheet">
        {/* §91 (Miguel, 2026-12-04): el encabezado queda FIJO fuera del
            scroll — Back + ✕ siempre visibles, baje lo que baje el
            contenido. Antes la ✕ scrolleaba con la hoja y no había
            forma de regresar. */}
        <div className="setsheet-head">
          <div className="sheet-h">
            <b>{tx("Settings")}</b>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button type="button" className="btn" style={{ width: "auto", padding: "8px 14px" }} onClick={close}>← {tx("Back")}</button>
              <button type="button" className="x" aria-label={tx("Close")} onClick={close}>✕</button>
            </span>
          </div>
        </div>
        <div className="setsheet-scroll">

        <div className="setsec" style={{ marginTop: 0 }}>{tx("VEHICLE & DRIVER")}</div>
        <div className="fld">
          <label>{tx("Driver")}</label>
          <input value={draft.driver} onChange={(e) => set({ driver: e.target.value })} />
        </div>
        <div className="grid3">
          <div className="fld">
            <label>{tx("Make")}</label>
            <select
              value={draft.make}
              onChange={(e) => set({ make: e.target.value, model: "" })}
            >
              <option value="">{tx("Select…")}</option>
              {VEHICLE_MAKES.map((mk) => (
                <option key={mk} value={mk}>{mk}</option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label>{tx("Model")}</label>
            <select value={draft.model} onChange={(e) => set({ model: e.target.value })}>
              <option value="">{tx("Select…")}</option>
              {models.map((md) => (
                <option key={md} value={md}>{md}</option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label>{tx("Year")}</label>
            {/* Año en menú desplegable, como la marca (Miguel,
                2026-11-30): antes era escritura libre. Si el año
                guardado no está en la lista, se conserva como opción
                para no perder el dato. */}
            <select value={draft.year} onChange={(e) => set({ year: e.target.value })}>
              <option value="">{tx("Select…")}</option>
              {draft.year && !VEHICLE_YEARS.includes(draft.year) && <option value={draft.year}>{draft.year}</option>}
              {VEHICLE_YEARS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
        {draft.model === "Other" && (
          <div className="fld">
            <label>{tx("Model — write it")}</label>
            <input value={modelOther} onChange={(e) => setModelOther(e.target.value)} placeholder="E.g.: Grand Highlander" />
          </div>
        )}
        <div className="grid2">
          <div className="fld">
            <label>{tx("Color")}</label>
            <select value={draft.color} onChange={(e) => set({ color: e.target.value })}>
              <option value="">{tx("Select…")}</option>
              {VEHICLE_COLORS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label>{tx("Plate")}</label>
            <input value={draft.plate} onChange={(e) => set({ plate: e.target.value })} />
          </div>
        </div>
        <div className="fld">
          <label>{tx("Vehicle photo")}</label>
          {photoSrc && (
            <div className="vphoto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoSrc} alt={tx("Vehicle photo")} />
              <div className="vnote">{photoLabel}</div>
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8, width: "100%" }}>
            {!photoSrc && (
              <div className="notebox" style={{ margin: 0 }}>
                {photoLabel}
              </div>
            )}
            <div className="notebox" style={{ margin: 0 }}>
              {tx("Upload your own photo, or keep the photo on file for the 2025 Toyota Grand Highlander.")}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              {tx("Upload photo")}
            </button>
            {draft.photo && (
              <button type="button" className="btn" onClick={() => set({ photo: "" })}>
                {tx("Remove photo")}
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (f) void fileToDownscaledDataUrl(f).then((url) => set({ photo: url })).catch(() => ctx.toast(tx("That photo could not be read.")))
            }}
          />
        </div>

        <div className="setsec">{tx("DOCUMENT INFORMATION")}</div>
        <div className="notebox">{tx("Private copies of your documents — only you can see them. Nothing is shared automatically.")}</div>
        {(draft.documents || []).map((doc) => (
          <DocRow
            key={doc.id}
            doc={doc}
            toast={ctx.toast}
            onChange={(d) => set({ documents: (draft.documents || []).map((x) => (x.id === d.id ? d : x)) })}
            onRemove={() => set({ documents: (draft.documents || []).filter((x) => x.id !== doc.id) })}
          />
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
          {DOC_PRESETS.filter((p) => !(draft.documents || []).some((d) => d.name === p)).map((p) => (
            <button
              key={p}
              type="button"
              className="btn"
              onClick={() => set({ documents: [...(draft.documents || []), { id: newDocId(), name: p, photo: "" }] })}
            >
              + {tx(p)}
            </button>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => set({ documents: [...(draft.documents || []), { id: newDocId(), name: "", photo: "" }] })}
          >
            + {tx("Add document")}
          </button>
        </div>

        <div className="setsec">{tx("PAYMENT INFO")}</div>
        <div className="notebox">{tx("What you save here is what the payment popups show and send. Nothing is preloaded — enter your own payment details and tap SAVE.")}</div>
        <div className="notebox">{tx("Zelle, Venmo, Cash App and PayPal are set here once. After that, Charge uses them. They are transfer instructions, not automatic bank confirmation. Cash is confirmed by you. On account stays unpaid. Square is connected once in the block below.")}</div>
        <div className="notebox">
          {(["Zelle", "Venmo", "Cash App", "PayPal"] as const).map((m) => (
            <div key={m}>{m}: {paymentConfigured(draft, m) ? tx("Ready") : tx("Not set — add yours before charging")}</div>
          ))}
        </div>
        <div className="fld">
          <label>Zelle — {tx("email")}</label>
          <input type="email" value={draft.zelle} onChange={(e) => set({ zelle: e.target.value })} />
        </div>
        <div className="fld">
          <label>Zelle — {tx("Linked phone")}</label>
          <input inputMode="tel" value={draft.zellePhone} onChange={(e) => set({ zellePhone: e.target.value })} />
        </div>
        {(
          [
            ["Venmo", "venmo", "venmoPhone"],
            ["Cash App", "cashapp", "cashappPhone"],
            ["PayPal", "paypal", "paypalPhone"],
          ] as const
        ).map(([label, idKey, telKey]) => (
          <div key={label} className="grid2">
            <div className="fld">
              <label>{label}</label>
              <input value={draft[idKey]} onChange={(e) => set({ [idKey]: e.target.value } as Partial<Vehicle>)} />
            </div>
            <div className="fld">
              <label>{tx("Linked phone")}</label>
              <input inputMode="tel" value={draft[telKey]} onChange={(e) => set({ [telKey]: e.target.value } as Partial<Vehicle>)} />
            </div>
          </div>
        ))}
        <div className="fld">
          <label>Venmo Business Profile QR URL</label>
          <input
            type="url"
            inputMode="url"
            placeholder="Paste the exact official Venmo Business Profile QR/share URL"
            value={draft.venmoBusinessProfileUrl || ""}
            onChange={(e) => set({ venmoBusinessProfileUrl: e.target.value } as Partial<Vehicle>)}
          />
        </div>
        <div className="notebox">{tx("Use only the exact share URL copied from your Venmo Business Profile QR. Copiloto will display that QR without altering the link. Venmo payments remain manually verified in your Business Profile; no automatic payment confirmation is available here.")}</div>
        <div className="notebox">{tx("Your payment QR codes — set them here once. When a client asks how to pay you, show them the QR to scan or text them your phone or email above. Nothing is shared automatically.")}</div>
        <QrUpload label="Zelle" value={draft.zelleQr || ""} onChange={(v) => set({ zelleQr: v })} toast={ctx.toast} />
        <QrUpload label="Venmo" value={draft.venmoQr || ""} onChange={(v) => set({ venmoQr: v })} toast={ctx.toast} />
        <QrUpload label="Cash App" value={draft.cashappQr || ""} onChange={(v) => set({ cashappQr: v })} toast={ctx.toast} />
        <QrUpload label="PayPal" value={draft.paypalQr || ""} onChange={(v) => set({ paypalQr: v })} toast={ctx.toast} />

        <SquareTerminalSettings />

        <TomTomKeySection ctx={ctx} />

        <AgentKeysSection ctx={ctx} />

        <ServiceKeysSection ctx={ctx} />

        <div className="setsec">{tx("AUTOMATIC REPLIES")}</div>
        <div className="notebox">{tx("These fill the reply box when a customer writes, or when you tap a chip on the trip. Nothing is sent until you tap Send message or Approve & Queue. Use {name}, {vehicle} and {plate}.")}</div>
        {AUTO_REPLY_KEYS.map((key) => (
          <div key={key} className="fld">
            <label>{tx(AUTO_REPLY_LABELS[key])}</label>
            <textarea
              rows={2}
              value={draft.autoReplies?.[key]?.en ?? AUTO_REPLY_DEFAULTS[key].en}
              onChange={(e) => set({
                autoReplies: {
                  ...(draft.autoReplies || {}),
                  [key]: { ...(draft.autoReplies?.[key] || {}), en: e.target.value },
                },
              })}
            />
            <textarea
              rows={2}
              value={draft.autoReplies?.[key]?.es ?? AUTO_REPLY_DEFAULTS[key].es}
              onChange={(e) => set({
                autoReplies: {
                  ...(draft.autoReplies || {}),
                  [key]: { ...(draft.autoReplies?.[key] || {}), es: e.target.value },
                },
              })}
              placeholder={tx("Spanish reply")}
            />
          </div>
        ))}

        <div className="setsec">{tx("LANGUAGE")}</div>
        <div className="seg">
          <button type="button" className={langDraft === "en" ? "on" : ""} onClick={() => setLangDraft("en")}>
            English
          </button>
          <button type="button" className={langDraft === "es" ? "on" : ""} onClick={() => setLangDraft("es")}>
            Español
          </button>
        </div>

        <div className="sheet-actions">
          <button type="button" className="btn" onClick={close}>{tx("Cancel")}</button>
          <button type="button" className="btn primary" onClick={save}>{tx("SAVE")}</button>
        </div>

        <div style={{ marginTop: 16 }}>
          <CrmCloudPanel ctx={ctx} />
        </div>
        <div style={{ marginTop: 12 }}>
          <SquareConnectionPanel signedIn={ctx.signedIn} />
        </div>
        <div style={{ marginTop: 12 }}>
          <CRMNotifications />
        </div>
        </div>
      </div>
    </div>
  )
}
