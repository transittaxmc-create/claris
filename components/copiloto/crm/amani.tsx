"use client"

/**
 * Chat de Amani dentro del CRM (diseño de Claude): el botón vive en
 * el encabezado, como el primero de la fila de tres iconos redondos
 * de 40px (AI · inbox con insignia · ⋯) — decisión de Miguel del
 * 2026-11-28 ~18:05 EST, "como dice Claude, hazlo así mismo", que
 * REEMPLAZA la etapa intermedia en que el botón flotaba fuera del
 * encabezado. SIN contador (el
 * anterior subía con los mensajes del propio Miguel, P2-18); el panel (.amanipanel)
 * trae selector de agente (Amani / Claude / ChatGPT / Gemini /
 * DeepSeek), pestañas Chat / Seguimiento, la lista de pendientes y
 * el espejo de actividad del equipo.
 *
 * Panel del chat (corrección de Miguel, 2026-11-28 ~16:2x EST, con
 * especificación visual de Gemini, el ojo de diseño del equipo): SIN
 * conversación de ejemplo — al abrir sale un solo saludo real; la
 * burbuja de Miguel es dorada (var(--yellow)) con texto navy y la del agente
 * azul var(--n1-s1-alt) con texto claro (la versión anterior pintaba la burbuja
 * de Miguel con --ink, que en el tema azul oscuro es casi blanco:
 * caja blanca con texto invisible); los 5 botones de agente van en
 * UNA sola línea, repartidos parejo, seleccionado en dorado. La
 * memoria del chat es claris_crm_amani_chat_v2 (la v1 guardaba la
 * conversación de ejemplo en el teléfono y se descarta). Los mensajes
 * se guardan SOLO en este teléfono — enviar cierra el panel.
 *
 * §75 (2026-12-04): DeepSeek (Dixie) y los agentes personalizados de
 * Settings → AGENTS — API KEYS SÍ responden en vivo en este panel:
 * enviar con uno de ellos seleccionado manda la conversación a
 * /api/ai-chat con su proveedor y pinta la respuesta aquí mismo; el
 * panel no se cierra. Sin llave guardada, el error controlado de la
 * ruta aparece como mensaje del agente — nunca silencio. La puerta
 * "Asistente contable (Gemini)" (.am-door) apunta a More → Copiloto
 * AI: esa pantalla de producción no se toca ni se absorbe.
 */
import { useEffect, useRef, useState } from "react"
import type { CrmCtx } from "./ctx"
import { fmtDateTime } from "./helpers"
import { tx } from "./i18n"

const CHAT_KEY = "claris_crm_amani_chat_v2"
const AGENT_KEY = "claris_crm_amani_agent_v1"
const AGENTS = ["Amani", "Claude", "ChatGPT", "Gemini", "DeepSeek"]

type ChatMsg = { from: "miguel" | "agent"; agent?: string; text: string; at: string; example?: boolean }

const SEED: ChatMsg[] = [
  {
    from: "agent",
    agent: "Amani",
    text: "Hi Miguel — this is our line inside the CRM. Write to me here, and check the Follow-up tab for your pending list and what the team is doing. Nothing is ever sent to a client without your approval.",
    at: "",
  },
]

function loadChat(): ChatMsg[] {
  try {
    const raw = localStorage.getItem(CHAT_KEY)
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr) && arr.length) return arr as ChatMsg[]
    }
  } catch {}
  return SEED
}

type PanelAgentStatus = {
  gemini: { configured: boolean }
  deepseek: { configured: boolean }
  custom: Array<{ id: string; name: string; model?: string; endpoint?: string; configured: boolean }>
}

export function AmaniFloat({ ctx }: { ctx: CrmCtx }) {
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [agentStatus, setAgentStatus] = useState<PanelAgentStatus | null>(null)
  const [tab, setTab] = useState<"chat" | "seg">("chat")
  const [agent, setAgent] = useState(() => {
    try { return localStorage.getItem(AGENT_KEY) || "Amani" } catch { return "Amani" }
  })
  const [msgs, setMsgs] = useState<ChatMsg[]>(loadChat)
  const [text, setText] = useState("")
  const bodyRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(msgs)) } catch {}
  }, [msgs])
  useEffect(() => {
    if (open && bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [open, msgs, tab])

  // §75: al abrir, el panel lee qué agentes tienen llave (Settings →
  // AGENTS — API KEYS) y qué agentes personalizados existen. Sin
  // sesión o sin respuesta, la lista queda como estaba y la ruta
  // responde su error controlado al enviar.
  useEffect(() => {
    if (!open) return
    let alive = true
    fetch("/api/crm/settings/agents")
      .then(async (res) => {
        if (alive && res.ok) setAgentStatus((await res.json()) as PanelAgentStatus)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [open ])

  // P2-18: PENDING y TEAM ACTIVITY se calculan de los datos vivos del
  // CRM (antes eran listas escritas a mano en el código, con entradas
  // de ejemplo). Sin datos → estado vacío honesto, nunca texto fijo.
  const livePending: { t: string; p: string }[] = []
  for (const m of ctx.messages.filter((x) => x.status === "pending" && x.direction !== "outbound").slice(0, 5)) {
    livePending.push({
      t: (ctx.clients.find((c) => c.id === m.clientId)?.name || m.fromName || m.chatName || tx("Message")) + " — " + tx("pending your approval"),
      p: (m.body || "").slice(0, 140) || "—",
    })
  }
  for (const r of ctx.reservations
    .filter((x) => x.status === "Requested")
    .sort((a, b) => (a.serviceDate || "").localeCompare(b.serviceDate || ""))
    .slice(0, 3)) {
    livePending.push({
      t: (r.passengerName || tx("Reservation")) + " — " + tx("requested, not confirmed"),
      p: [r.serviceDate, r.pickupTime, (r.pickupAddress || "") + " → " + (r.dropoffAddress || "")].filter(Boolean).join(" · "),
    })
  }
  for (const c of ctx.clients.filter((x) => x.status === "Follow-up").slice(0, 3)) {
    livePending.push({ t: c.name + " — " + tx("follow-up"), p: c.nextContact ? tx("Next contact:") + " " + c.nextContact : c.phone || "—" })
  }
  const liveActivity: { who: string; text: string }[] = ctx.messages
    .filter((x) => x.status === "sent" || x.status === "approved")
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
    .slice(0, 5)
    .map((x) => ({
      who: x.channel || "Message",
      text:
        (x.status === "sent" ? tx("Sent to") : tx("Approved for")) +
        " " +
        (ctx.clients.find((c) => c.id === x.clientId)?.name || x.fromName || x.fromPhone || "—") +
        (x.updatedAt ? " · " + fmtDateTime(x.updatedAt, ctx.lang === "es" ? "es-ES" : "en-US") : ""),
    }))

  function selectAgent(v: string) {
    setAgent(v)
    try { localStorage.setItem(AGENT_KEY, v) } catch {}
  }

  const customSel = (agentStatus?.custom || []).find((a) => agent === `custom:${a.id}`)
  const liveLabel = agent === "DeepSeek" ? "DeepSeek" : customSel?.name
  const liveConfigured =
    agent === "DeepSeek"
      ? agentStatus?.deepseek.configured
      : customSel
        ? customSel.configured
        : undefined

  async function send() {
    const t = text.trim()
    if (!t || sending) return
    const mine: ChatMsg = { from: "miguel", text: t, at: new Date().toISOString() }
    if (agent !== "DeepSeek" && !customSel) {
      setMsgs((m) => [...m, mine])
      setText("")
      setOpen(false)
      ctx.toast(tx("Saved here — Amani picks it up from this phone's mirror."))
      return
    }
    // §75: Dixie (DeepSeek) y los agentes personalizados responden en
    // vivo en este mismo panel vía /api/ai-chat. La historia sigue
    // guardándose solo en este teléfono.
    const label = liveLabel || "DeepSeek"
    const history = [...msgs, mine]
    setMsgs(history)
    setText("")
    setSending(true)
    try {
      const res = await fetch("/api/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(agent === "DeepSeek" ? { provider: "deepseek" } : { provider: "custom", agentId: customSel!.id }),
          messages: history.map((m) => ({ role: m.from === "miguel" ? "user" : "assistant", content: m.text })),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { reply?: unknown; error?: unknown }
      const replyText =
        res.ok && typeof data.reply === "string" && data.reply
          ? data.reply
          : `⚠️ ${typeof data.error === "string" && data.error ? data.error : `${label} could not answer right now.`}`
      setMsgs((m) => [...m, { from: "agent", agent: label, text: replyText, at: new Date().toISOString() }])
    } catch {
      setMsgs((m) => [...m, { from: "agent", agent: label, text: `⚠️ Connection error talking to ${label}.`, at: new Date().toISOString() }])
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="amanibtn"
        aria-label={tx("Chat with Amani")}
        title={tx("Chat with Amani")}
        onClick={() => setOpen((o) => !o)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 8V4M8 4h8" />
          <rect x="4" y="8" width="16" height="12" rx="2" />
          <path d="M2 14h2M20 14h2" />
          <circle cx="9" cy="14" r="0.5" fill="currentColor" />
          <circle cx="15" cy="14" r="0.5" fill="currentColor" />
          <path d="M9 17.5h6" />
        </svg>
      </button>
      {open && <div className="amaniback" onClick={() => setOpen(false)} />}
      {open && (
        <div className="amanipanel" role="dialog" aria-label={tx("Chat with Amani")}>
          <div className="am-head">
            <div>
              <div className="am-title">{tx("Chat with Amani")}</div>
              <div className="am-sub">{tx("Amani answers here · messages save on this phone only")}</div>
            </div>
            <button type="button" className="am-x" aria-label={tx("Close")} onClick={() => setOpen(false)}>✕</button>
          </div>
          <div className="am-agentrow">
            {AGENTS.map((a) => (
              <button
                key={a}
                type="button"
                className="am-achip"
                aria-pressed={agent === a}
                onClick={() => selectAgent(a)}
              >
                {a}
              </button>
            ))}
            {(agentStatus?.custom || []).map((a) => (
              <button
                key={a.id}
                type="button"
                className="am-achip"
                aria-pressed={agent === `custom:${a.id}`}
                onClick={() => selectAgent(`custom:${a.id}`)}
              >
                {a.name}
              </button>
            ))}
          </div>
          <p className="am-note" style={{ margin: "8px 12px 0" }}>
            {liveLabel
              ? liveConfigured === false
                ? `${liveLabel} ${tx("is not configured yet — add the key in Settings → AGENTS — API KEYS.")}`
                : `${liveLabel} ${tx("answers live in this panel — replies appear right here.")}`
              : tx("Only Amani answers in this panel for now. Everything you write here is saved for Amani.")}
          </p>
          <div className="am-tabs">
            <button type="button" className="am-tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>
              {tx("Chat")}
            </button>
            <button type="button" className="am-tab" aria-selected={tab === "seg"} onClick={() => setTab("seg")}>
              {tx("Follow-up")}
            </button>
          </div>
          {tab === "chat" ? (
            <>
              <div className="am-body" ref={bodyRef}>
                {msgs.map((m, i) => (
                  <div key={i} className={"am-msg " + (m.from === "miguel" ? "me" : "am")}>
                    <div className="am-bub">
                      {m.from === "agent" && m.agent && <div className="am-meta">{m.agent}</div>}
                      {m.text}
                    </div>
                  </div>
                ))}
                <p className="am-note">{tx("Saved only on this phone. For the accounting assistant, use More → Copiloto AI.")}</p>
              </div>
              <div className="am-composer">
                <textarea
                  rows={1}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault()
                      send()
                    }
                  }}
                  placeholder={tx("Write to") + " " + (liveLabel || agent) + "…"}
                />
                <button type="button" className="am-send" onClick={() => void send()} disabled={sending}>
                  {tx("Send")}
                </button>
              </div>
              <button
                type="button"
                className="am-door"
                onClick={() => {
                  // P2-18: la puerta NAVEGA de verdad — emite la
                  // petición de navegación que el shell ya usa para
                  // otros eventos (patrón window CustomEvent de
                  // copiloto-app.tsx: SHIFT_TOLLS_EVENT /
                  // FINANCE_SYNCED_EVENT) y cierra el panel. El
                  // listener que cambia a la pestaña AI vive en
                  // copiloto-app.tsx (fuera de los archivos del CRM).
                  try { window.dispatchEvent(new CustomEvent("copiloto:open-copiloto-ai")) } catch {}
                  setOpen(false)
                }}
              >
                {tx("Accounting assistant (Gemini)")} <small>{tx("opens in More → Copiloto AI")}</small>
              </button>
            </>
          ) : (
            <div className="am-body">
              <div className="am-shead">{tx("TEAM BOARD")}</div>
              <p className="am-note">{tx("This panel does not wake the other agents. The shared record is docs/copiloto-v7-master/ACTIVE-HANDOFF.md. One looks, another checks, Grok applies the correction.")}</p>
              <div className="am-item">
                <span className="am-st curso">CHATGPT</span>
                <b>{tx("Look — inbox only")}</b>
                <p>{tx("Why the bridge returns 503. Do not change Trip Detail and do not send an SMS.")}</p>
              </div>
              <div className="am-item">
                <span className="am-st esp">AMANI</span>
                <b>{tx("Check — the phone")}</b>
                <p>{tx("Muse on the Samsung, from 9342081400. Nothing leaves until the key is accepted and Miguel approves one test to 9342008109.")}</p>
              </div>
              <div className="am-item">
                <span className="am-st dec">GROK</span>
                <b>{tx("Correct — the CRM screens")}</b>
                <p>{tx("One navy and yellow environment. Not the inbox, not the books.")}</p>
              </div>
              <div className="am-shead2">{tx("PENDING — IN ORDER")}</div>
              {livePending.length === 0 && <p className="am-note">{tx("Nothing pending right now — this list is computed live from your messages, reservations and client follow-ups.")}</p>}
              {livePending.map((p, i) => (
                <div key={i} className="am-item">
                  <b>{p.t}</b>
                  <p>{p.p}</p>
                </div>
              ))}
              <div className="am-shead2">{tx("TEAM ACTIVITY")}</div>
              {liveActivity.length === 0 && <p className="am-note">{tx("No sent or approved messages yet — activity appears here from the real inbox.")}</p>}
              {liveActivity.map((a, i) => (
                <div key={i} className="am-act">
                  <span className="am-actdot" />
                  <span className="am-acttxt">
                    <b>{a.who}:</b> {a.text}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}
