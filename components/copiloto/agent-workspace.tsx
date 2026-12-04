"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle, ArrowLeft, Bot, Check, Clock3,
  Loader2, Mic, MicOff, PanelRightClose, PanelRightOpen, Plus, Send,
  ShieldCheck, Sparkles, Volume2, VolumeX, Wifi,
} from "lucide-react"

type AgentId = "amani" | "deepseek" | "openai" | "anthropic" | "gemini" | "xai"
type ProviderId = Exclude<AgentId, "amani">
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; time: string }
type Conversation = { id: string; agent_id: ProviderId; title: string; messages: ChatMessage[]; updated_at: string }
type AgentStatus = { configured: boolean; source?: "settings" | "env" | null }

const AGENTS: Array<{ id: AgentId; name: string; provider?: ProviderId; model: string; description: string }> = [
  { id: "amani", name: "Amani", model: "Gateway relay", description: "Operations relay" },
  { id: "deepseek", name: "Dixie", provider: "deepseek", model: "DeepSeek", description: "Code and logic" },
  { id: "openai", name: "ChatGPT", provider: "openai", model: "OpenAI", description: "Planning and records" },
  { id: "anthropic", name: "Claude", provider: "anthropic", model: "Anthropic", description: "Design and analysis" },
  { id: "gemini", name: "Gemini", provider: "gemini", model: "Google", description: "Accounting assistant" },
  { id: "xai", name: "Grok", provider: "xai", model: "xAI", description: "Second opinions" },
]

const WELCOME: Record<ProviderId, string> = {
  deepseek: "Hola. Soy Dixie, impulsado por DeepSeek. Puedo ayudarte con código, lógica y revisión técnica de Copiloto.",
  openai: "Hola. Soy ChatGPT dentro de Copiloto. ¿Qué necesitas organizar o revisar?",
  anthropic: "Hola. Soy Claude. Puedo ayudarte con diseño, análisis y revisión de flujos.",
  gemini: "Hola. Soy Gemini, el asistente contable de Copiloto. ¿Qué quieres revisar?",
  xai: "Hola. Soy Grok. Puedo ofrecer una segunda opinión directa y revisar ideas.",
}

function timeLabel() {
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}

function localKey(agent: ProviderId) {
  return `copiloto_agent_history_v1_${agent}`
}

function readLocal(agent: ProviderId): ChatMessage[] {
  try {
    const raw = localStorage.getItem(localKey(agent))
    const parsed = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return []
    return parsed.filter((m) => m && typeof m.id === "string" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-80)
  } catch {
    return []
  }
}

export function AgentWorkspace() {
  const [activeAgent, setActiveAgent] = useState<AgentId>("deepseek")
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [history, setHistory] = useState<Conversation[]>([])
  const [statuses, setStatuses] = useState<Partial<Record<ProviderId, AgentStatus>>>({})
  const [statusLoaded, setStatusLoaded] = useState(false)
  const [statusError, setStatusError] = useState("")
  const [historyLoading, setHistoryLoading] = useState(true)
  const [cloudState, setCloudState] = useState<"loading" | "saved" | "local">("loading")
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceReply, setVoiceReply] = useState(false)
  const [voiceError, setVoiceError] = useState("")
  const [rightOpen, setRightOpen] = useState(false)
  const [notice, setNotice] = useState("")
  const recognitionRef = useRef<any>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const current = AGENTS.find((a) => a.id === activeAgent) || AGENTS[1]
  const provider = current.provider
  const configured = provider ? statuses[provider]?.configured : false

  const saveLocal = useCallback((agent: ProviderId, next: ChatMessage[]) => {
    try { localStorage.setItem(localKey(agent), JSON.stringify(next.slice(-80))) } catch {}
  }, [])

  const saveCloud = useCallback(async (agent: ProviderId, id: string | null, next: ChatMessage[]) => {
    try {
      const title = next.find((m) => m.role === "user")?.content.slice(0, 90) || "New conversation"
      const response = await fetch("/api/agent-memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(id ? { id } : {}), agentId: agent, title, messages: next.slice(-80) }),
      })
      const data = await response.json()
      if (!response.ok || !data.conversation?.id) {
        setCloudState("local")
        return id
      }
      setCloudState("saved")
      setConversationId(data.conversation.id)
      setHistory((prev) => [data.conversation, ...prev.filter((item) => item.id !== data.conversation.id)].slice(0, 20))
      return data.conversation.id as string
    } catch {
      setCloudState("local")
      return id
    }
  }, [])

  useEffect(() => {
    let alive = true
    fetch("/api/agents/status", { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json()
        if (!r.ok) throw new Error(data.error || "Agent status unavailable")
        return data.agents
      })
      .then((data) => {
        if (!alive) return
        setStatuses(data || {})
        setStatusError("")
        setStatusLoaded(true)
      })
      .catch((error) => {
        if (!alive) return
        const message = error instanceof Error ? error.message : ""
        setStatusError(message.includes("authentication_required") ? "Sign in to the CRM to use provider agents." : "Could not verify provider configuration.")
        setStatusLoaded(true)
      })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!provider) {
      setMessages([])
      setConversationId(null)
      setHistoryLoading(false)
      return
    }
    let alive = true
    setHistoryLoading(true)
    setCloudState("loading")
    setConversationId(null)
    setMessages(readLocal(provider))
    fetch(`/api/agent-memory?agentId=${provider}`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json()
        if (!r.ok) throw new Error(data.error || "Cloud history unavailable")
        return data.conversations as Conversation[]
      })
      .then((items) => {
        if (!alive) return
        const list = Array.isArray(items) ? items : []
        setHistory((prev) => [...list, ...prev.filter((item) => item.agent_id !== provider)].slice(0, 20))
        const latest = list[0]
        if (latest && Array.isArray(latest.messages)) {
          setConversationId(latest.id)
          setMessages(latest.messages)
          saveLocal(provider, latest.messages)
          setCloudState("saved")
        } else {
          setCloudState("local")
        }
      })
      .catch(() => { if (alive) setCloudState("local") })
      .finally(() => { if (alive) setHistoryLoading(false) })
    return () => { alive = false }
  }, [activeAgent, provider, saveLocal])

  useEffect(() => {
    if (provider && messages.length) saveLocal(provider, messages)
  }, [provider, messages, saveLocal])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, sending])

  useEffect(() => () => {
    try { recognitionRef.current?.stop() } catch {}
    if (typeof window !== "undefined") window.speechSynthesis?.cancel()
  }, [])

  const chooseAgent = (id: AgentId) => {
    if (id === "amani") {
      setNotice("Amani uses the separate Agent Gateway relay. This page does not pretend to connect directly to Amani.")
      return
    }
    setActiveAgent(id)
    setNotice("")
  }

  const startVoice = () => {
    setVoiceError("")
    const w = window as typeof window & { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceError("Voice input is not supported by this browser. You can still type.")
      return
    }
    try {
      const recognition = new Recognition()
      recognition.lang = navigator.language || "en-US"
      recognition.interimResults = false
      recognition.continuous = false
      recognition.onresult = (event: any) => {
        const spoken = event.results?.[0]?.[0]?.transcript
        if (typeof spoken === "string") setInput((old) => old ? `${old} ${spoken}` : spoken)
      }
      recognition.onerror = () => setVoiceError("Microphone input stopped. Check browser microphone permission.")
      recognition.onend = () => setListening(false)
      recognitionRef.current = recognition
      recognition.start()
      setListening(true)
    } catch {
      setListening(false)
      setVoiceError("Could not start the microphone. Check browser permission.")
    }
  }

  const speak = (text: string) => {
    if (!voiceReply || !("speechSynthesis" in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = navigator.language || "en-US"
    window.speechSynthesis.speak(utterance)
  }

  const send = async () => {
    const content = input.trim()
    if (!content || sending || !provider) return
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content, time: timeLabel() }
    const next = [...messages, userMessage]
    setMessages(next)
    setInput("")
    setSending(true)
    setNotice("")
    try {
      const response = await fetch("/api/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          messages: next.map(({ role, content: text }) => ({ role, content: text })),
        }),
      })
      const data = await response.json()
      if (!response.ok || typeof data.reply !== "string") throw new Error(data.error || "The agent did not return a response")
      const assistantMessage: ChatMessage = { id: crypto.randomUUID(), role: "assistant", content: data.reply, time: timeLabel() }
      const finalMessages = [...next, assistantMessage]
      setMessages(finalMessages)
      const savedId = await saveCloud(provider, conversationId, finalMessages)
      if (savedId) setConversationId(savedId)
      speak(data.reply)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Connection error"
      const assistantMessage: ChatMessage = { id: crypto.randomUUID(), role: "assistant", content: `Error: ${message}`, time: timeLabel() }
      const finalMessages = [...next, assistantMessage]
      setMessages(finalMessages)
      void saveCloud(provider, conversationId, finalMessages)
    } finally {
      setSending(false)
    }
  }

  const newConversation = () => {
    if (!provider) return
    setConversationId(null)
    setMessages([])
    setCloudState("local")
    saveLocal(provider, [])
  }

  const openConversation = (item: Conversation) => {
    if (item.agent_id !== provider) setActiveAgent(item.agent_id)
    setConversationId(item.id)
    setMessages(item.messages || [])
    setCloudState("saved")
  }

  const visibleHistory = useMemo(() => history.filter((item) => item.agent_id === provider), [history, provider])

  const statusText = !provider
    ? "Gateway relay"
    : !statusLoaded
      ? "Checking connection…"
      : statusError
        ? statusError
        : configured
          ? "API key configured"
          : "API key not configured"

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#0b1118] text-slate-100">
      <header className="flex h-[64px] shrink-0 items-center gap-3 border-b border-slate-800 bg-[#0e1721] px-3 sm:px-5">
        <a href="/" className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800" aria-label="Back to Copiloto">
          <ArrowLeft size={17} />
        </a>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#26394b] text-slate-100"><Bot size={20} /></div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold tracking-wide">COPILOTO V7 <span className="font-normal text-slate-500">/ AI TEAM</span></div>
          <div className="text-[11px] text-slate-400">Independent providers · private conversation history</div>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 sm:flex">
          <ShieldCheck size={14} className="text-emerald-400" /> Private agent workspace
        </div>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1">
        <aside className="hidden w-[250px] shrink-0 flex-col border-r border-slate-800 bg-[#0e1721] p-3 md:flex">
          <div className="mb-3 flex items-center justify-between px-2">
            <span className="text-[10px] font-semibold tracking-[0.18em] text-slate-500">AGENT DIRECTORY</span>
            <span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] text-slate-400">{AGENTS.length}</span>
          </div>
          <div className="space-y-1">
            {AGENTS.map((agent) => {
              const active = activeAgent === agent.id
              const ready = agent.provider ? statuses[agent.provider]?.configured : false
              return (
                <button key={agent.id} type="button" onClick={() => chooseAgent(agent.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${active ? "bg-[#26394b] text-white ring-1 ring-slate-600" : "text-slate-300 hover:bg-slate-800/70"} ${agent.id === "amani" ? "opacity-80" : ""}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${active ? "bg-[#3a5269]" : "bg-slate-800"}`}><Bot size={17} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{agent.name}</span>
                    <span className="block truncate text-[11px] text-slate-400">{agent.description}</span>
                  </span>
                  <span className={`h-2 w-2 rounded-full ${agent.id === "amani" ? "bg-amber-400" : ready ? "bg-emerald-400" : "bg-slate-600"}`} />
                </button>
              )
            })}
          </div>
          <div className="mt-auto rounded-xl border border-slate-800 bg-[#111d28] p-3">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-300"><ShieldCheck size={14} className="text-emerald-400" /> Privacy controls</div>
            <p className="text-[11px] leading-5 text-slate-500">Provider keys stay on the server. Cloud history is scoped to your signed-in CRM account.</p>
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-800 bg-[#0d151e] px-3 py-2 md:hidden">
            {AGENTS.map((agent) => (
              <button key={agent.id} type="button" onClick={() => chooseAgent(agent.id)} className={`shrink-0 rounded-full border px-3 py-2 text-xs font-medium ${activeAgent === agent.id ? "border-slate-500 bg-[#26394b] text-white" : "border-slate-800 text-slate-400"}`}>
                {agent.name}
              </button>
            ))}
          </div>

          <div className="flex min-h-[64px] shrink-0 items-center gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#26394b]"><Sparkles size={19} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-semibold">{current.name}</h1>
                <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400">{current.model}</span>
                {configured && <span className="flex items-center gap-1 text-[10px] text-emerald-400"><Wifi size={11} /> Configured</span>}
              </div>
              <p className="text-xs text-slate-500">{statusText}</p>
            </div>
            <button type="button" onClick={newConversation} disabled={!provider} className="flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"><Plus size={14} /> <span className="hidden sm:inline">New chat</span></button>
            <button type="button" onClick={() => setRightOpen((v) => !v)} className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 lg:flex" aria-label={rightOpen ? "Hide history sidebar" : "Show history sidebar"}>
              {rightOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
            </button>
          </div>

          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
              <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7">
                {notice && <div className="mx-auto max-w-3xl rounded-xl border border-amber-700/40 bg-amber-950/30 p-3 text-sm text-amber-200">{notice}</div>}
                {historyLoading && <div className="mx-auto flex max-w-3xl items-center gap-2 text-xs text-slate-500"><Loader2 size={13} className="animate-spin" /> Loading conversation history…</div>}
                {messages.length === 0 && provider && (
                  <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-slate-800 bg-[#111d28] p-6 sm:p-8">
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#26394b]"><Sparkles size={22} /></div>
                    <h2 className="text-xl font-semibold">Talk to {current.name}</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-400">{WELCOME[provider]}</p>
                    {statusError && <p className="mt-4 flex items-center gap-2 rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-xs text-amber-200"><AlertCircle size={14} /> {statusError}</p>}
                    {!configured && statusLoaded && !statusError && <p className="mt-4 flex items-center gap-2 rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-xs text-amber-200"><AlertCircle size={14} /> Add this provider's API key in Settings → AGENTS — API KEYS before sending.</p>}
                  </div>
                )}
                {messages.map((message) => (
                  <div key={message.id} className={`mx-auto flex max-w-3xl gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                    {message.role === "assistant" && <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#26394b]"><Bot size={16} /></div>}
                    <div className={`max-w-[88%] rounded-2xl px-4 py-3 ${message.role === "user" ? "bg-[#29445c] text-white" : "border border-slate-800 bg-[#111d28] text-slate-200"}`}>
                      <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                      <div className="mt-2 text-right text-[10px] text-slate-500">{message.time}</div>
                    </div>
                  </div>
                ))}
                {sending && <div className="mx-auto flex max-w-3xl items-center gap-2 text-xs text-slate-500"><Loader2 size={14} className="animate-spin" /> {current.name} is thinking…</div>}
              </div>

              <div className="border-t border-slate-800 bg-[#0e1721] px-3 py-3 sm:px-6 sm:py-4">
                <div className="mx-auto max-w-4xl">
                  <div className="flex items-end gap-2 rounded-2xl border border-slate-700 bg-[#111d28] p-2 focus-within:border-slate-500">
                    <button type="button" onClick={listening ? () => recognitionRef.current?.stop() : startVoice} disabled={!provider || sending} aria-label={listening ? "Stop voice input" : "Start voice input"} className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${listening ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-800 hover:text-white"} disabled:opacity-40`}>
                      {listening ? <MicOff size={18} /> : <Mic size={18} />}
                      {listening && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-sky-300 ring-2 ring-[#111d28]" />}
                    </button>
                    <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send() } }} rows={1} placeholder={provider ? `Message ${current.name}…` : "Amani uses the Agent Gateway relay"} disabled={!provider || sending} className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-600 disabled:opacity-50" />
                    <button type="button" onClick={() => setVoiceReply((v) => !v)} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${voiceReply ? "bg-emerald-900/60 text-emerald-300" : "text-slate-500 hover:bg-slate-800"}`} aria-label={voiceReply ? "Turn voice replies off" : "Turn voice replies on"}>{voiceReply ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
                    <button type="button" onClick={() => void send()} disabled={!provider || !input.trim() || sending} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#36536d] text-white hover:bg-[#456985] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send message">{sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}</button>
                  </div>
                  <div className="mt-2 flex min-h-4 items-center justify-between gap-3 px-1 text-[10px] text-slate-500">
                    <span>{voiceError || (listening ? "Listening — speak now. Copiloto does not save the audio." : "Microphone starts only when you tap it.")}</span>
                    <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
                  </div>
                </div>
              </div>
            </div>

            {rightOpen && (
              <aside className="hidden w-[285px] shrink-0 flex-col border-l border-slate-800 bg-[#0e1721] p-4 lg:flex">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-[10px] font-semibold tracking-[0.18em] text-slate-500">CONVERSATION</span>
                  <Clock3 size={14} className="text-slate-500" />
                </div>
                <div className="mb-4 rounded-xl border border-slate-800 bg-[#111d28] p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300"><ShieldCheck size={14} className="text-emerald-400" /> Memory status</div>
                  <p className="text-xs text-slate-400">{cloudState === "saved" ? "Cloud history saved to your signed-in CRM account." : cloudState === "loading" ? "Checking account history…" : "This device has a local copy. Sign in and complete the database migration for cloud history."}</p>
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">{cloudState === "saved" ? <Check size={11} className="text-emerald-400" /> : <AlertCircle size={11} />} {cloudState === "saved" ? "Synced" : "Local fallback"}</div>
                </div>
                <div className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-slate-500">RECENT THREADS</div>
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                  {visibleHistory.length === 0 && <p className="py-3 text-xs text-slate-600">No cloud conversations yet.</p>}
                  {visibleHistory.map((item) => (
                    <button key={item.id} type="button" onClick={() => openConversation(item)} className={`w-full rounded-lg px-3 py-2 text-left hover:bg-slate-800 ${conversationId === item.id ? "bg-slate-800" : ""}`}>
                      <span className="block truncate text-xs text-slate-300">{item.title || "Conversation"}</span>
                      <span className="mt-1 block text-[10px] text-slate-600">{new Date(item.updated_at).toLocaleDateString()}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 border-t border-slate-800 pt-3 text-[10px] leading-5 text-slate-600">Only your authenticated account can read its saved threads. No service-role key is used by this feature.</div>
              </aside>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
