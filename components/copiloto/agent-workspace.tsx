"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle, ArrowLeft, Bot, Check, Clock3, Loader2, Mic, MicOff,
  Plus, Send, ShieldCheck, Sparkles, Volume2, VolumeX, Wifi, Search,
} from "lucide-react"

type AgentId = "deepseek" | "openai" | "anthropic" | "gemini" | "xai"
type Agent = { id: AgentId; name: string; model: string; description: string }
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; time: string; agentId?: AgentId }
type Thread = { id: string; title: string; participant_ids: AgentId[]; messages: ChatMessage[]; updated_at: string }
type Status = { configured: boolean; source?: "settings" | "env" | null }
type ServiceStatus = { github: { configured: boolean }; vercel: { configured: boolean }; supabase: { configured: boolean }; accessEnabled: boolean }

const AGENTS: Agent[] = [
  { id: "deepseek", name: "Dixie", model: "DeepSeek", description: "Código y lógica" },
  { id: "openai", name: "ChatGPT", model: "OpenAI", description: "Coordinación y planificación" },
  { id: "anthropic", name: "Claude", model: "Anthropic", description: "Diseño y seguridad" },
  { id: "gemini", name: "Gemini", model: "Google", description: "Análisis y documentación" },
  { id: "xai", name: "Grok", model: "xAI", description: "Segunda opinión" },
]
const DEFAULT_PARTICIPANTS: AgentId[] = ["deepseek"]
const nameOf = (id?: AgentId) => AGENTS.find((a) => a.id === id)?.name || "Copiloto"
const clock = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
const localKey = (id: string) => `copiloto_thread_v1_${id}`
const newId = () => crypto.randomUUID()

function readLocal(id: string): Thread | null {
  try {
    const raw = localStorage.getItem(localKey(id))
    if (!raw) return null
    const value = JSON.parse(raw)
    return value && value.id === id && Array.isArray(value.messages) && Array.isArray(value.participant_ids) ? value : null
  } catch { return null }
}

export function AgentWorkspace() {
  const [threadId, setThreadId] = useState("")
  const [title, setTitle] = useState("Nuevo tema")
  const [participants, setParticipants] = useState<AgentId[]>(DEFAULT_PARTICIPANTS)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [threads, setThreads] = useState<Thread[]>([])
  const [statuses, setStatuses] = useState<Partial<Record<AgentId, Status>>>({})
  const [services, setServices] = useState<ServiceStatus | null>(null)
  const [statusError, setStatusError] = useState("")
  const [research, setResearch] = useState(false)
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const [memoryState, setMemoryState] = useState<"local" | "saved" | "loading">("loading")
  const [voiceReply, setVoiceReply] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState("")
  const [historyOpen, setHistoryOpen] = useState(false)
  const recognitionRef = useRef<any>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const saveLocal = useCallback((id: string, nextTitle: string, ids: AgentId[], next: ChatMessage[]) => {
    if (!id) return
    try {
      const record: Thread = { id, title: nextTitle, participant_ids: ids, messages: next, updated_at: new Date().toISOString() }
      localStorage.setItem(localKey(id), JSON.stringify(record))
    } catch { /* Browser storage may be unavailable; cloud save is attempted separately. */ }
  }, [])

  const saveCloud = useCallback(async (id: string, nextTitle: string, ids: AgentId[], next: ChatMessage[]) => {
    saveLocal(id, nextTitle, ids, next)
    try {
      const response = await fetch("/api/agent-threads", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, title: nextTitle, participantIds: ids, messages: next }),
      })
      const data = await response.json()
      if (!response.ok || !data.thread) return
      setMemoryState("saved")
      setThreads((old) => [data.thread, ...old.filter((t) => t.id !== id)].slice(0, 30))
    } catch { /* Local thread remains available on this device. */ }
  }, [saveLocal])

  useEffect(() => {
    let alive = true
    fetch("/api/agents/status", { cache: "no-store" })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "status_unavailable"); return d })
      .then((d) => { if (alive) { setStatuses(d.agents || {}); setServices(d.services || null) } })
      .catch((e) => { if (alive) setStatusError(e instanceof Error && e.message.includes("authentication_required") ? "Inicia sesión en el CRM para usar el equipo de agentes." : "No se pudo verificar la configuración de los agentes.") })
    fetch("/api/agent-threads", { cache: "no-store" })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "thread_history_unavailable"); return d.threads as Thread[] })
      .then((items) => {
        if (!alive) return
        const list = Array.isArray(items) ? items : []
        setThreads(list)
        const latest = list[0]
        if (latest) {
          setThreadId(latest.id); setTitle(latest.title); setParticipants(latest.participant_ids); setMessages(latest.messages || []); setMemoryState("saved")
        } else {
          const id = newId()
          const local = readLocal(id)
          setThreadId(id)
          if (local) { setTitle(local.title); setParticipants(local.participant_ids); setMessages(local.messages); }
          setMemoryState("local")
        }
      })
      .catch(() => {
        if (!alive) return
        const id = newId()
        setThreadId(id)
        setMemoryState("local")
      })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (threadId && !loading) saveLocal(threadId, title, participants, messages)
  }, [threadId, title, participants, messages, loading, saveLocal])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, sending])

  useEffect(() => () => {
    try { recognitionRef.current?.stop() } catch {}
    if (typeof window !== "undefined") window.speechSynthesis?.cancel()
  }, [])

  const selectedAgents = useMemo(() => AGENTS.filter((a) => participants.includes(a.id)), [participants])
  const configuredCount = selectedAgents.filter((a) => statuses[a.id]?.configured).length

  const toggleAgent = (id: AgentId) => {
    if (sending || !statuses[id]?.configured) return
    setParticipants((old) => old.includes(id) ? (old.length > 1 ? old.filter((x) => x !== id) : old) : [...old, id])
  }

  const createThread = () => {
    if (sending) return
    const id = newId()
    setThreadId(id); setTitle("Nuevo tema"); setParticipants(DEFAULT_PARTICIPANTS); setMessages([])
    setResearch(false); setMemoryState("local"); setHistoryOpen(false)
  }

  const openThread = (thread: Thread) => {
    if (sending) return
    setThreadId(thread.id); setTitle(thread.title); setParticipants(thread.participant_ids); setMessages(thread.messages || [])
    setMemoryState("saved"); setHistoryOpen(false)
  }

  const startVoice = () => {
    setVoiceError("")
    const w = window as typeof window & { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Recognition) { setVoiceError("El navegador no admite dictado por voz."); return }
    try {
      const recognition = new Recognition()
      recognition.lang = navigator.language || "es-US"; recognition.interimResults = false; recognition.continuous = false
      recognition.onresult = (event: any) => { const spoken = event.results?.[0]?.[0]?.transcript; if (typeof spoken === "string") setInput((old) => old ? old + " " + spoken : spoken) }
      recognition.onerror = () => setVoiceError("Se detuvo el micrófono. Revisa el permiso.")
      recognition.onend = () => setListening(false)
      recognitionRef.current = recognition; recognition.start(); setListening(true)
    } catch { setListening(false); setVoiceError("No se pudo iniciar el micrófono.") }
  }

  const speak = (text: string) => {
    if (!voiceReply || !("speechSynthesis" in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text); utterance.lang = navigator.language || "es-US"; window.speechSynthesis.speak(utterance)
  }

  const send = async () => {
    const content = input.trim()
    if (!content || sending || !participants.length || !threadId) return
    const userMessage: ChatMessage = { id: newId(), role: "user", content, time: clock() }
    let working = [...messages, userMessage]
    const nextTitle = messages.length === 0 ? content.slice(0, 90) : title
    setTitle(nextTitle); setMessages(working); setInput(""); setSending(true); setStatusError("")
    try {
      for (const agent of selectedAgents) {
        if (!statuses[agent.id]?.configured) {
          const unavailable: ChatMessage = { id: newId(), role: "assistant", agentId: agent.id, content: `${agent.name} no está configurado; no se envió la solicitud a ese proveedor.`, time: clock() }
          working = [...working, unavailable]; setMessages(working); continue
        }
        const history = working.map((m) => ({
          role: m.role,
          content: m.role === "assistant" && m.agentId ? `[${nameOf(m.agentId)}]: ${m.content}` : m.content,
        }))
        const response = await fetch("/api/ai-chat", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: agent.id, messages: history, research, scopedThread: true }),
        })
        const data = await response.json()
        const reply = response.ok && typeof data.reply === "string" ? data.reply : `${agent.name}: ${data.error || "No se pudo obtener respuesta."}`
        const answer: ChatMessage = { id: newId(), role: "assistant", agentId: agent.id, content: reply, time: clock() }
        working = [...working, answer]; setMessages(working)
        if (voiceReply && selectedAgents.length === 1) speak(reply)
      }
      await saveCloud(threadId, nextTitle, participants, working)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error de conexión"
      const failed: ChatMessage = { id: newId(), role: "assistant", content: `No se completó la ronda de agentes: ${message}`, time: clock() }
      working = [...working, failed]; setMessages(working)
      await saveCloud(threadId, nextTitle, participants, working)
    } finally { setSending(false) }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#0b1118] text-slate-100">
      <header className="flex min-h-[64px] shrink-0 items-center gap-3 border-b border-slate-800 bg-[#0e1721] px-3 sm:px-5">
        <a href="/" className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800" aria-label="Volver a Copiloto"><ArrowLeft size={17} /></a>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#26394b]"><Bot size={20} /></div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold tracking-wide">COPILOTO V7 <span className="font-normal text-slate-500">/ MULTI-AGENT</span></div>
          <div className="text-[11px] text-slate-400">Una conversación · memoria aislada por tema</div>
        </div>
        <span className="hidden items-center gap-2 rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 sm:flex"><ShieldCheck size={14} className="text-emerald-400" /> Memoria privada</span>
        <button type="button" onClick={() => setHistoryOpen((v) => !v)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 lg:hidden">Temas</button>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1">
        <aside className="hidden w-[290px] shrink-0 flex-col gap-4 border-r border-slate-800 bg-[#0e1721] p-4 md:flex">
          <div>
            <div className="mb-2 text-[10px] font-semibold tracking-[0.18em] text-slate-500">PARTICIPANTES</div>
            <div className="space-y-2">
              {AGENTS.map((agent) => {
                const enabled = participants.includes(agent.id)
                const configured = !!statuses[agent.id]?.configured
                return <div key={agent.id} className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#111d28] px-3 py-3">
                  <div className="min-w-0 flex-1"><div className="text-sm font-semibold">{agent.name}</div><div className="text-[10px] text-slate-500">{configured ? agent.description : "API key no configurada"}</div></div>
                  <button type="button" role="switch" aria-checked={enabled} disabled={!configured || sending} onClick={() => toggleAgent(agent.id)} className={`relative h-6 w-11 rounded-full transition ${enabled ? "bg-emerald-600" : "bg-slate-700"} disabled:cursor-not-allowed disabled:opacity-40`} aria-label={`Incluir ${agent.name}`}>
                    <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${enabled ? "left-6" : "left-1"}`} />
                  </button>
                </div>
              })}
            </div>
            <div className="mt-2 rounded-lg border border-amber-800/40 bg-amber-950/20 p-3 text-[11px] leading-5 text-amber-200">Amani opera por Agent Gateway como relay. No se presenta como proveedor conectado directamente.</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111d28] p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold"><Search size={14} /> Investigación externa</div>
            <div className="mb-3 text-[11px] leading-5 text-slate-400">Consulta de solo lectura a GitHub, Vercel y Supabase cuando lo activas. El acceso de servicio también debe estar habilitado en el servidor.</div>
            <button type="button" role="switch" aria-checked={research} onClick={() => setResearch((v) => !v)} disabled={sending} className={`relative h-6 w-11 rounded-full ${research ? "bg-emerald-600" : "bg-slate-700"} disabled:opacity-40`} aria-label="Activar investigación externa"><span className={`absolute top-1 h-4 w-4 rounded-full bg-white ${research ? "left-6" : "left-1"}`} /></button>
            <div className={`mt-2 text-[10px] ${services?.accessEnabled ? "text-emerald-400" : "text-amber-300"}`}>{services?.accessEnabled ? "Acceso de servicio habilitado" : "Acceso de servicio apagado en servidor"}</div>
            <div className="mt-1 text-[10px] text-slate-500">GitHub: {services?.github.configured ? "configurado" : "sin clave"} · Vercel: {services?.vercel.configured ? "configurado" : "sin clave"} · Supabase: {services?.supabase.configured ? "configurado" : "sin clave"}</div>
          </div>
          <div className="mt-auto rounded-xl border border-slate-800 bg-[#111d28] p-3">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-300"><ShieldCheck size={14} className="text-emerald-400" /> Límite de permisos</div>
            <p className="text-[11px] leading-5 text-slate-500">Esta entrega permite consultas de solo lectura a los servicios conectados. No permite commits, cambios en bases de datos, merges ni despliegues desde el chat.</p>
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-800 bg-[#0d151e] px-3 py-2 md:hidden">
            {AGENTS.map((agent) => <button key={agent.id} type="button" disabled={!statuses[agent.id]?.configured || sending} onClick={() => toggleAgent(agent.id)} className={`shrink-0 rounded-full border px-3 py-2 text-xs ${participants.includes(agent.id) ? "border-emerald-700 bg-emerald-950/40 text-emerald-200" : "border-slate-800 text-slate-400"} disabled:opacity-40`}>{participants.includes(agent.id) ? "✓ " : "+ "}{agent.name}</button>)}
          </div>
          <div className="flex min-h-[64px] items-center gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
            <div className="min-w-0 flex-1"><div className="text-sm font-semibold">{title}</div><div className="text-xs text-slate-500">{selectedAgents.map((a) => a.name).join(" · ") || "Selecciona un agente"} · {memoryState === "saved" ? "Memoria sincronizada" : "Copia local del navegador"}</div></div>
            <button type="button" onClick={createThread} disabled={sending} className="flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"><Plus size={14} /> Nuevo tema</button>
            <button type="button" onClick={() => setHistoryOpen((v) => !v)} className="hidden h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 lg:flex"><Clock3 size={14} /> Historial</button>
          </div>

          {historyOpen && <div className="border-b border-slate-800 bg-[#101b26] p-3 lg:hidden"><div className="mb-2 text-xs font-semibold text-slate-300">Temas recientes</div>{threads.map((t) => <button key={t.id} onClick={() => openThread(t)} className="block w-full truncate rounded-lg px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800">{t.title}</button>)}</div>}

          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
              <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7">
                {loading && <div className="mx-auto flex max-w-3xl items-center gap-2 text-xs text-slate-500"><Loader2 size={13} className="animate-spin" /> Cargando memoria del tema…</div>}
                {statusError && <div className="mx-auto max-w-3xl rounded-xl border border-amber-700/40 bg-amber-950/30 p-3 text-sm text-amber-200"><AlertCircle size={14} className="mr-2 inline" />{statusError}</div>}
                {messages.length === 0 && <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-slate-800 bg-[#111d28] p-6 sm:p-8"><div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#26394b]"><Sparkles size={22} /></div><h2 className="text-xl font-semibold">Una conversación, varios agentes</h2><p className="mt-2 text-sm leading-6 text-slate-400">Activa con los switches a los agentes que quieras incluir. Todos reciben únicamente el historial de este tema. Escribe una solicitud y responderán uno tras otro dentro de la misma conversación.</p><p className="mt-3 text-xs text-slate-500">{configuredCount} de {selectedAgents.length} participantes seleccionados tienen conexión configurada.</p></div>}
                {messages.map((m) => <div key={m.id} className={`mx-auto flex max-w-3xl gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  {m.role === "assistant" && <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#26394b]"><Bot size={16} /></div>}
                  <div className={`max-w-[90%] rounded-2xl px-4 py-3 ${m.role === "user" ? "bg-[#29445c] text-white" : "border border-slate-800 bg-[#111d28] text-slate-200"}`}>
                    {m.agentId && <div className="mb-1 text-[10px] font-semibold text-emerald-300">{nameOf(m.agentId)}</div>}
                    <p className="whitespace-pre-wrap break-words text-sm leading-6">{m.content}</p><div className="mt-2 text-right text-[10px] text-slate-500">{m.time}</div>
                  </div>
                </div>)}
                {sending && <div className="mx-auto flex max-w-3xl items-center gap-2 text-xs text-slate-500"><Loader2 size={14} className="animate-spin" /> Los agentes están trabajando en este tema…</div>}
              </div>
              <div className="border-t border-slate-800 bg-[#0e1721] px-3 py-3 sm:px-6 sm:py-4">
                <div className="mx-auto max-w-4xl">
                  <div className="flex items-end gap-2 rounded-2xl border border-slate-700 bg-[#111d28] p-2 focus-within:border-slate-500">
                    <button type="button" onClick={listening ? () => recognitionRef.current?.stop() : startVoice} disabled={sending} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${listening ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-800"} disabled:opacity-40`} aria-label="Dictado por voz">{listening ? <MicOff size={18} /> : <Mic size={18} />}</button>
                    <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send() } }} rows={1} placeholder="Escribe aquí para todos los agentes incluidos…" disabled={sending || loading || !participants.length} className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-600 disabled:opacity-50" />
                    <button type="button" onClick={() => setVoiceReply((v) => !v)} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${voiceReply ? "bg-emerald-900/60 text-emerald-300" : "text-slate-500 hover:bg-slate-800"}`} aria-label="Respuesta hablada">{voiceReply ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
                    <button type="button" onClick={() => void send()} disabled={!input.trim() || sending || loading || !participants.length} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#36536d] text-white hover:bg-[#456985] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Enviar">{sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}</button>
                  </div>
                  <div className="mt-2 flex min-h-4 items-center justify-between gap-3 px-1 text-[10px] text-slate-500"><span>{voiceError || (listening ? "Escuchando. El audio no se almacena." : "Micrófono solo cuando lo activas. La copia local del navegador se separa por tema; no está cifrada por sí misma.")}</span><span className="hidden sm:inline">Enter para enviar · Shift + Enter para nueva línea</span></div>
                </div>
              </div>
            </div>
            {historyOpen && <aside className="hidden w-[280px] shrink-0 flex-col border-l border-slate-800 bg-[#0e1721] p-4 lg:flex"><div className="mb-3 text-xs font-semibold text-slate-300">TEMAS RECIENTES</div><div className="min-h-0 flex-1 space-y-1 overflow-y-auto">{threads.map((t) => <button key={t.id} type="button" onClick={() => openThread(t)} className={`w-full rounded-lg px-3 py-2 text-left hover:bg-slate-800 ${threadId === t.id ? "bg-slate-800" : ""}`}><span className="block truncate text-xs text-slate-300">{t.title}</span><span className="mt-1 block text-[10px] text-slate-600">{new Date(t.updated_at).toLocaleDateString()}</span></button>)}</div></aside>}
          </div>
        </section>
      </main>
    </div>
  )
}
