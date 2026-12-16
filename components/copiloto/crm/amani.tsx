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
 * se guardan SOLO en este teléfono.
 *
 * §75 (2026-12-04): DeepSeek (Dixie) y los agentes personalizados de
 * Settings → AGENTS — API KEYS SÍ responden en vivo en este panel:
 * enviar con uno de ellos seleccionado manda la conversación a
 * /api/ai-chat con su proveedor y pinta la respuesta aquí mismo; el
 * panel no se cierra. Sin llave guardada, el error controlado de la
 * ruta aparece como mensaje del agente — nunca silencio. La puerta
 * "Asistente contable (Gemini)" (.am-door) apunta a More → Copiloto
 * AI: esa pantalla de producción no se toca ni se absorbe.
 *
 * §76 (2026-12-04): Claude (Anthropic), ChatGPT (OpenAI), Gemini (la
 * ruta por defecto) y Grok (xAI) también responden en vivo, cada uno
 * con su llave de la misma sección de Settings. Y enviar NUNCA cierra
 * el panel, con ningún agente: antes, con un chip sin proveedor el
 * envío guardaba y cerraba (setOpen(false)) — Miguel escribía, pul-
 * saba Enter y "se salía a la página anterior" sin ver respuesta. Con
 * Amani la confirmación ahora es una burbuja dentro del panel.
 *
 * §109 (2026-12-05): LA PUERTA DE AGENTES ABRE LA SALA. La Sala de
 * Agentes del plan de Miguel (AgentWorkspace) ya vivía en producción
 * en la ruta /agents, pero NINGÚN botón de la app llevaba a ella: la
 * única puerta de agentes era este botón robot del encabezado, que
 * abría este panel de chat uno a uno — Miguel abría Agents y veía la
 * página vieja ("Estás hablando con ChatGPT"), nunca la Sala. Desde
 * §109 el botón NAVEGA a /agents: lo primero que se ve al abrir
 * Agents es la Sala (tarjetas de colores, Brief Común fijo, CREAR
 * SALA / INICIAR DEBATE / FINALIZAR PROYECTO, burbujas por color).
 * El código de este panel queda intacto y cerrado; nada más se movió.
 */
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import type { CrmCtx } from "./ctx"
import { fmtDateTime } from "./helpers"
import { tx } from "./i18n"

// §81 (2026-12-04): la clave sube a v3 — el hilo guardado bajo v2 trae las
// respuestas de Dixie de antes del arreglo (§80) y el panel lo reenvía
// entero en cada mensaje; con v3 el panel arranca de la semilla y ese
// historial viejo nunca se carga ni se envía otra vez.
const CHAT_KEY = "claris_crm_amani_chat_v3"
const AGENT_KEY = "claris_crm_amani_agent_v1"
const AGENTS = ["Amani", "Claude", "ChatGPT", "Gemini", "DeepSeek", "Grok"]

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
  anthropic: { configured: boolean }
  openai: { configured: boolean }
  xai: { configured: boolean }
  custom: Array<{ id: string; name: string; model?: string; endpoint?: string; configured: boolean }>
}

export function AmaniFloat({ ctx }: { ctx: CrmCtx }) {
  const router = useRouter()
  // §279: estado real del botón AGENTS. Antes el click mutaba el DOM
  // (textContent="Abriendo…") y si la navegación tardaba —bundle frío
  // tras deployment, ~1 MB de JS de la Sala— el botón quedaba pegado
  // en «Abriendo…» sin salida ni restauración (foto 2026-12-16).
  const [openingAgents, setOpeningAgents] = useState(false)
  const openingTimer = useRef(0)
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [agentStatus, setAgentStatus] = useState<PanelAgentStatus | null>(null)
  const [svcAccess, setSvcAccess] = useState<boolean | null>(null)
  const [agentLog, setAgentLog] = useState<Array<{ at: string; agent: string; kind: string; text: string }>>([])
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
  // §279: precargar la Sala (ruta + chunks) en reposo, para que el
  // toque abra al instante en vez de descargar el bundle en frío.
  useEffect(() => {
    const t = window.setTimeout(() => { try { router.prefetch("/agents") } catch {} }, 1200)
    const onShow = () => { window.clearTimeout(openingTimer.current); setOpeningAgents(false) }
    window.addEventListener("pageshow", onShow)
    return () => { window.clearTimeout(t); window.clearTimeout(openingTimer.current); window.removeEventListener("pageshow", onShow) }
  }, [router])
  // §102 (2026-12-05): exclusión mutua de capas — al abrir el panel se
  // avisa al shell para que cierre cualquier hoja abierta (Settings y
  // demás), y cuando una hoja se abre el shell avisa y el panel se
  // cierra. Nunca dos capas encimadas en la misma pantalla.
  useEffect(() => {
    if (!open) return
    try { window.dispatchEvent(new CustomEvent("copiloto:amani-panel-open")) } catch {}
  }, [open ])
  useEffect(() => {
    const close = () => setOpen(false)
    window.addEventListener("copiloto:close-amani-panel", close)
    return () => window.removeEventListener("copiloto:close-amani-panel", close)
  }, [])
  useEffect(() => {
    if (open && bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [open, msgs, tab, agentLog])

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
    // §77: estado del switch de claves de servicio (vive en el
    // servidor; este panel solo lo muestra y lo mueve).
    fetch("/api/crm/settings/service-keys")
      .then(async (res) => {
        if (alive && res.ok) {
          const d = (await res.json()) as { accessEnabled?: boolean }
          setSvcAccess(d.accessEnabled === true)
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [open ])

  // §79: la bitácora de los agentes se lee al abrir y se refresca
  // cada 30 s con el panel abierto — Miguel ve el relevo avanzar.
  useEffect(() => {
    if (!open) return
    let alive = true
    const loadLog = () => {
      fetch("/api/crm/agent-activity")
        .then(async (res) => {
          if (alive && res.ok) {
            const d = (await res.json()) as { entries?: unknown }
            if (Array.isArray(d.entries)) {
              setAgentLog(d.entries as Array<{ at: string; agent: string; kind: string; text: string }>)
            }
          }
        })
        .catch(() => {})
    }
    loadLog()
    const iv = setInterval(loadLog, 30000)
    return () => {
      alive = false
      clearInterval(iv)
    }
  }, [open ])

  const toggleSvcAccess = async () => {
    if (svcAccess === null) return
    const next = !svcAccess
    setSvcAccess(next)
    try {
      const res = await fetch("/api/crm/settings/service-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access: next }),
      })
      if (res.ok) {
        const d = (await res.json()) as { accessEnabled?: boolean }
        setSvcAccess(d.accessEnabled === true)
      } else {
        setSvcAccess(!next)
      }
    } catch {
      setSvcAccess(!next)
    }
  }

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

  // §80: con DeepSeek (Dixie) seleccionada, las entradas de SU
  // bitácora (§79 — el mismo estado agentLog que alimenta Follow-up,
  // sin una segunda llamada) aparecen dentro del hilo del chat como
  // mensajes de ella, mezcladas por fecha con los del teléfono.
  const threadMsgs: ChatMsg[] =
    agent === "DeepSeek"
      ? [
          ...msgs,
          ...agentLog
            .filter((e) => e.agent === "Dixie" || e.agent === "DeepSeek")
            .map((e) => ({ from: "agent" as const, agent: "DeepSeek", text: e.text, at: e.at })),
        ].sort((a, b) => (a.at || "").localeCompare(b.at || ""))
      : msgs
  const customSel = (agentStatus?.custom || []).find((a) => agent === `custom:${a.id}`)
  // §75–§76: qué proveedor responde en vivo por cada chip. Gemini
  // responde por la ruta por defecto de /api/ai-chat (sin campo
  // provider: es el asistente contable). "Amani" no tiene proveedor:
  // sus mensajes se guardan en este teléfono.
  const LIVE: Record<string, { provider?: string; statusKey?: "gemini" | "deepseek" | "anthropic" | "openai" | "xai"; label: string }> = {
    Claude: { provider: "anthropic", statusKey: "anthropic", label: "Claude" },
    ChatGPT: { provider: "openai", statusKey: "openai", label: "ChatGPT" },
    Gemini: { statusKey: "gemini", label: "Gemini" },
    DeepSeek: { provider: "deepseek", statusKey: "deepseek", label: "DeepSeek" },
    Grok: { provider: "xai", statusKey: "xai", label: "Grok" },
  }
  const liveCfg = customSel ? undefined : LIVE[agent]
  const liveLabel = customSel ? customSel.name : liveCfg?.label
  const liveConfigured = customSel
    ? customSel.configured
    : liveCfg?.statusKey
      ? agentStatus?.[liveCfg.statusKey].configured
      : undefined

  async function send() {
    const t = text.trim()
    if (!t || sending) return
    const mine: ChatMsg = { from: "miguel", text: t, at: new Date().toISOString() }
    if (!customSel && !liveCfg) {
      // Amani: el mensaje se guarda en este teléfono y el panel SE
      // QUEDA ABIERTO (§76 — defecto 2026-12-04: Enter/Enviar cerraba
      // el panel y Miguel "se salía a la página anterior" sin ver
      // respuesta; la confirmación ahora es una burbuja en el panel).
      setMsgs((m) => [
        ...m,
        mine,
        {
          from: "agent",
          agent: "Amani",
          text: tx("Saved here — I'll pick it up from this phone's mirror."),
          at: new Date().toISOString(),
        },
      ])
      setText("")
      return
    }
    // §75–§76: los agentes con proveedor responden en vivo en este
    // mismo panel vía /api/ai-chat. La historia sigue guardándose
    // solo en este teléfono.
    const label = liveLabel || agent
    const history = [...msgs, mine]
    setMsgs(history)
    setText("")
    setSending(true)
    try {
      const res = await fetch("/api/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(customSel
            ? { provider: "custom", agentId: customSel.id }
            : liveCfg?.provider
              ? { provider: liveCfg.provider }
              : {}),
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
        aria-label={tx("Agents Room")}
        title={tx("Agents Room")}
        style={openingAgents ? { opacity: 0.6 } : undefined}
        onPointerDown={() => { try { router.prefetch("/agents") } catch {} }}
        onClick={() => {
          // §236 reacción inmediata + §279: navegación cliente con la
          // ruta precargada; si en 6 s seguimos en esta pantalla, el
          // botón se restaura solo (nunca «Opening…» pegado) y el
          // siguiente toque reintenta con carga completa.
          if (openingAgents) { try { window.location.assign("/agents") } catch {}; return }
          setOpeningAgents(true)
          window.clearTimeout(openingTimer.current)
          openingTimer.current = window.setTimeout(() => setOpeningAgents(false), 6000)
          try { router.push("/agents") } catch { try { window.location.assign("/agents") } catch {} }
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 8V4M8 4h8" />
          <rect x="4" y="8" width="16" height="12" rx="2" />
          <path d="M2 14h2M20 14h2" />
          <circle cx="9" cy="14" r="0.5" fill="currentColor" />
          <circle cx="15" cy="14" r="0.5" fill="currentColor" />
          <path d="M9 17.5h6" />
        </svg>
        {/* §230 (Miguel 2026-12-13 09:55 EST): «poner ese chat no
            tan escondido. El botón para entrar» — la puerta llevaba
            solo el iconito robot sin nombre y se perdía entre los
            iconos del header. Ahora el botón dice AGENTS en letras,
            dorado, imposible de perder; mismo destino /agents. */}
        <span className="am-agents-label">{openingAgents ? tx("Opening…") : tx("AGENTS")}</span>
      </button>
      {open && <div className="amaniback" onClick={() => setOpen(false)} />}
      {open && (
        <div className="amanipanel" role="dialog" aria-label={tx("Chat with Amani")}>
          <div className="am-head">
            <div>
              <div className="am-title">{tx("Chat with Amani")}</div>
              <div className="am-sub">{tx("Amani answers here · messages save on this phone only")}</div>
            </div>
            {/* §119 (2026-12-06): la única salida de este panel era
                la ✕ de 34px sin nombre — Miguel pidió «algo que te
                lleve para atrás». Ahora el panel lleva una pastilla
                grande y con nombre, «← Back», junto a la ✕: cerrar
                el panel ES regresar al CRM que queda debajo. */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "none" }}>
              <button type="button" className="am-back" aria-label={tx("Back")} onClick={() => setOpen(false)}>← {tx("Back")}</button>
              <button type="button" className="am-x" aria-label={tx("Close")} onClick={() => setOpen(false)}>✕</button>
            </div>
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
              : tx("Messages to Amani are saved on this phone — she picks them up from here. The other agents answer live in this panel.")}
          </p>
          {/* §77: switch de acceso a las claves de servicio. El estado
              vive en el servidor (crm_settings) y la ruta de consulta
              lo verifica en cada llamada — esto solo lo mueve. */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "8px 12px 0", gap: 8 }}>
            <span className="am-note" style={{ margin: 0 }}>
              {tx("Service-key access")} — {svcAccess ? tx("agents may consult GitHub, Vercel and Supabase (read-only)") : tx("off: no agent can use the service keys")}
            </span>
            <button
              type="button"
              aria-pressed={svcAccess === true}
              onClick={() => void toggleSvcAccess()}
              disabled={svcAccess === null}
              style={{
                flexShrink: 0,
                borderRadius: 999,
                padding: "4px 14px",
                fontWeight: 700,
                border: "1px solid currentColor",
                background: svcAccess ? "#B98A1C" : "transparent",
                color: svcAccess ? "#111" : "inherit",
                cursor: "pointer",
              }}
            >
              {svcAccess ? tx("ON") : tx("OFF")}
            </button>
          </div>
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
                {threadMsgs.map((m, i) => (
                  <div key={i} className={"am-msg " + (m.from === "miguel" ? "me" : "am")}>
                    <div className="am-bub">
                      {m.from === "agent" && m.agent && <div className="am-meta">{m.agent}</div>}
                      {m.text}
                    </div>
                  </div>
                ))}
                <p className="am-note">
                  {liveLabel
                    ? `${liveLabel} ${tx("answers here — replies appear in this thread. The history stays on this phone.")}`
                    : tx("Saved only on this phone. For the accounting assistant, use More → Copiloto AI.")}
                </p>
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
              <div className="am-shead2">{tx("AGENT LOG — LIVE RELAY")}</div>
              {agentLog.length === 0 && (
                <p className="am-note">{tx("No relay steps published yet — Amani posts each step of the agents' work here: file under review, verdict, suggestion, fix, next step.")}</p>
              )}
              {agentLog.map((e, i) => (
                <div key={i} className="am-act">
                  <span className="am-actdot" />
                  <span className="am-acttxt">
                    <b>{e.agent}</b> · {e.kind}
                    {e.at ? ` · ${fmtDateTime(e.at, ctx.lang === "es" ? "es-ES" : "en-US")}` : ""}: {e.text}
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
