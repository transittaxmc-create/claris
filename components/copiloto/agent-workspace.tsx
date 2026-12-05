"use client"

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Activity, AlertCircle, ArrowLeft, Check, ChevronDown, Clock3, FileText, FolderOpen, Loader2, Mic, MicOff,
  PanelRightClose, PanelRightOpen, Pin, Plus, Send, Settings, ShieldCheck, Sparkles, Users,
  Volume2, VolumeX, Wifi, Zap,
} from "lucide-react"
import { crmCloudConfigured, crmSupabaseBrowser } from "@/lib/crm/supabase-browser"

type ProviderId = "deepseek" | "openai" | "anthropic" | "gemini" | "xai" | "openrouter" | "zai" | "groq" | "cloudflare" | "antigravity" | "siliconflow" | "mistral" | "cohere" | "pollinations" | "scaleway" | "alibaba" | "requesty" | "vercel-gateway" | "netmind"
type SpecialistId = ProviderId
type ChatMessage = { id: string; role: "user" | "assistant" | "event"; content: string; time: string; agentId?: ProviderId; agentName?: string; eventStatus?: "started" | "completed" | "failed" | "info"; eventSource?: string; eventVerified?: boolean }
type Conversation = {
  id: string
  title: string
  topic_key?: string
  participant_ids: ProviderId[]
  topic_memory?: Record<string, unknown>
  messages: ChatMessage[]
  updated_at: string
}
type AgentStatus = { configured: boolean; source?: "settings" | "env" | null }
type ServiceStatus = { github: { configured: boolean }; vercel: { configured: boolean }; supabase: { configured: boolean }; accessEnabled: boolean }
type GatewayFeedItem = { id: string; from: string; to: string; subject: string; type: string; preview: string; time: string }
type GatewayFeed = { available: boolean; reason?: string; items: GatewayFeedItem[] }

const AGENTS: Array<{ id: SpecialistId; name: string; description: string }> = [
  { id: "deepseek", name: "DeepSeek", description: "Engineering, debugging and tests" },
  { id: "openai", name: "ChatGPT", description: "Coordination, synthesis and the shared record" },
  { id: "anthropic", name: "Claude", description: "Product design, UI/UX and visual quality" },
  { id: "gemini", name: "Gemini", description: "Accounting, finance and research" },
  { id: "xai", name: "Grok", description: "Adversarial review, security and edge cases" },
  { id: "openrouter", name: "OpenRouter", description: "Free package — Nemotron, ERNIE and Gemma models" },
  { id: "zai", name: "Z.AI", description: "Free GLM package — GLM-4.7-Flash, vision and GLM-4.5-Flash" },
  { id: "groq", name: "Groq", description: "Free tier — GPT-OSS 120B and Qwen3.8, very fast" },
  { id: "cloudflare", name: "Cloudflare", description: "Free package — Llama 3.3 70B, Qwen3 and DeepSeek-R1 Distill" },
  { id: "antigravity", name: "Antigravity", description: "Google's autonomous agent — one complete task per run, executed in its own sandbox (runs on the Gemini key)" },
  { id: "siliconflow", name: "SiliconFlow", description: "Free tier — full DeepSeek-R1, Qwen3 8B and GLM-4 9B" },
  { id: "mistral", name: "Mistral", description: "Free Experiment plan — Mistral Small, Medium and Codestral" },
  { id: "cohere", name: "Cohere", description: "Free trial — Command A and Command R7B" },
  { id: "pollinations", name: "Pollinations", description: "Free Quest credits — DeepSeek V4.1 Flash, Qwen3 VL 235B, GLM-5.3 and Kimi K3.1 Pro" },
  { id: "scaleway", name: "Scaleway", description: "Free while in beta — GLM-5.3, DeepSeek V4.1 Flash, Qwen3.8 27B and Llama 3.3 70B" },
  { id: "alibaba", name: "Alibaba", description: "Qwen free quota, 90 days — Qwen3.7 Plus, Qwen3.8 Flash and Qwen4 Max" },
  { id: "requesty", name: "Requesty", description: "Free tier, 200 requests/day — Nemotron 3 Ultra, Gemma 4 31B and Nemotron 3.5 Lightning" },
  { id: "vercel-gateway", name: "Vercel AI Gateway", description: "$0 catalog models — Nemotron 3.5 Lightning Free, Flint v1.1 and Beam 1.0 Contributor" },
  { id: "netmind", name: "NetMind", description: "1,000 free signup credits — DeepSeek V4 Pro, DeepSeek V4.1 Flash and Qwen3.8 Max" },
]
const AGENT_NAMES: Record<ProviderId, string> = {
  deepseek: "DeepSeek",
  openai: "ChatGPT",
  anthropic: "Claude",
  gemini: "Gemini",
  xai: "Grok",
  openrouter: "OpenRouter",
  zai: "Z.AI",
  groq: "Groq",
  cloudflare: "Cloudflare",
  antigravity: "Antigravity",
  siliconflow: "SiliconFlow",
  mistral: "Mistral",
  cohere: "Cohere",
  pollinations: "Pollinations",
  scaleway: "Scaleway",
  alibaba: "Alibaba",
  requesty: "Requesty",
  "vercel-gateway": "Vercel AI Gateway",
  netmind: "NetMind",
}
const LOCAL_ACTIVE_THREAD = "copiloto_agent_active_thread_v1"

// §105: agent avatars are initial tiles in the agent's own color —
// the design Miguel approved for the room (mobile cards, desktop
// list, chat bubbles and the live-activity panel all use the same
// tile, so an agent reads the same everywhere on the screen).
function agentInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  const letters = name.replace(/[^A-Za-z]/g, "")
  return (letters.slice(0, 2) || name.slice(0, 2)).toUpperCase()
}
function AgentAvatar({ id, size = 40, radius }: { id: ProviderId; size?: number; radius?: number }) {
  const color = AGENT_COLORS[id]
  return (
    <span aria-hidden="true" className="flex shrink-0 select-none items-center justify-center font-bold text-white" style={{ width: size, height: size, borderRadius: radius ?? Math.round(size * 0.32), background: "linear-gradient(135deg, " + color + ", " + color + "A6)", fontSize: Math.max(10, Math.round(size * 0.36)), textShadow: "0 1px 2px rgba(0,0,0,0.35)" }}>{agentInitials(AGENT_NAMES[id])}</span>
  )
}

// §90: every agent carries ONE color of its own, by specialty — the
// same color on its name, its avatar, its message bubble frame and
// its row in the team list, on phone and laptop alike.
const AGENT_COLORS: Record<ProviderId, string> = {
  deepseek: "#4D6BFE",
  openai: "#10A37F",
  anthropic: "#E0815F",
  gemini: "#669DF6",
  xai: "#9CA3AF",
  openrouter: "#8A8FF8",
  zai: "#22D3EE",
  groq: "#F55036",
  cloudflare: "#EAB308",
  antigravity: "#B388FF",
  siliconflow: "#7C4DFF",
  mistral: "#FF8A00",
  cohere: "#F472B6",
  pollinations: "#84CC16",
  scaleway: "#C026D3",
  alibaba: "#FF5C1A",
  requesty: "#FB7185",
  "vercel-gateway": "#FAFAFA",
  netmind: "#0EA5E9",
}

// §90: quota lights. A rule exists ONLY where a manual section
// (§82–§89) documents a numeric request limit the room can count
// locally: OpenRouter 50/day free (§82), Groq 1,000/day per model
// (§83), SiliconFlow's DeepSeek-R1 cap of 100/day for unverified
// accounts (§85), Cohere 1,000 calls/month total (§85), Requesty
// 200/day (§88) and Vercel AI Gateway 100 requests/day (§88). The
// counter is local (this device), per agent, per period — it never
// invents a limit the provider did not document.
type QuotaRule = { limit: number; period: "day" | "month" }
const AGENT_QUOTA_RULES: Partial<Record<ProviderId, QuotaRule>> = {
  openrouter: { limit: 50, period: "day" },
  groq: { limit: 1000, period: "day" },
  siliconflow: { limit: 100, period: "day" },
  cohere: { limit: 1000, period: "month" },
  requesty: { limit: 200, period: "day" },
  "vercel-gateway": { limit: 100, period: "day" },
}
// Documented quotas that are NOT request counts (tokens, Neurons,
// credits, balances): the provider counts those itself, so the light
// shows the note instead of a local counter.
const AGENT_QUOTA_NOTES: Partial<Record<ProviderId, string>> = {
  zai: "$0 models — no daily cap documented (§83)",
  cloudflare: "10,000 Neurons/day — counted by Cloudflare (§83)",
  antigravity: "Billed as Gemini tokens (§84)",
  mistral: "~1B tokens/month per model — counted by Mistral (§85)",
  pollinations: "Quest-earned balance (§86)",
  scaleway: "Free while in beta (§86)",
  alibaba: "1M tokens per model · 90 days (§87)",
  netmind: "1,000 one-time signup credits (§89)",
}

/** §90: cada agente lleva el enlace OFICIAL a la página donde se
 *  crea su llave — verificado contra la documentación oficial de
 *  cada proveedor (2026-12-04). Antigravity no tiene llave propia:
 *  enlaza a la página de la llave de Gemini, con la que corre. */
export const AGENT_KEY_LINKS: Record<ProviderId, string> = {
  deepseek: "https://platform.deepseek.com/api_keys",
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  gemini: "https://aistudio.google.com/apikey",
  xai: "https://console.x.ai",
  openrouter: "https://openrouter.ai/keys",
  zai: "https://z.ai/manage-apikey/apikey-list",
  groq: "https://console.groq.com/keys",
  cloudflare: "https://dash.cloudflare.com/profile/api-tokens",
  antigravity: "https://aistudio.google.com/apikey",
  siliconflow: "https://cloud.siliconflow.com/account/ak",
  mistral: "https://console.mistral.ai/api-keys",
  cohere: "https://dashboard.cohere.com/api-keys",
  pollinations: "https://enter.pollinations.ai",
  scaleway: "https://console.scaleway.com/iam/api-keys",
  alibaba: "https://modelstudio.console.alibabacloud.com/ap-southeast-1/settings/api-key",
  requesty: "https://app.requesty.ai",
  "vercel-gateway": "https://vercel.com/dashboard",
  netmind: "https://power.netmind.ai",
}
const USAGE_KEY = "copiloto_agent_usage_v1"
function usagePeriodKey(period: "day" | "month") {
  const now = new Date()
  return period === "day" ? now.toISOString().slice(0, 10) : now.toISOString().slice(0, 7)
}
function readUsageCount(id: ProviderId): number {
  const rule = AGENT_QUOTA_RULES[id]
  if (!rule) return 0
  try {
    const raw = localStorage.getItem(USAGE_KEY)
    const all = raw ? JSON.parse(raw) : {}
    const entry = all?.[id]
    return entry && entry.period === usagePeriodKey(rule.period) && typeof entry.count === "number" ? entry.count : 0
  } catch { return 0 }
}
function bumpUsage(id: ProviderId) {
  const rule = AGENT_QUOTA_RULES[id]
  if (!rule) return
  try {
    const raw = localStorage.getItem(USAGE_KEY)
    const all = raw ? JSON.parse(raw) : {}
    const key = usagePeriodKey(rule.period)
    const current = all?.[id]?.period === key && typeof all[id].count === "number" ? all[id].count : 0
    all[id] = { period: key, count: current + 1 }
    localStorage.setItem(USAGE_KEY, JSON.stringify(all))
  } catch {}
}
function quotaResetLabel(rule: QuotaRule): string {
  const now = new Date()
  if (rule.period === "day") {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    return "tomorrow (" + next.toLocaleDateString([], { month: "short", day: "numeric" }) + ") at 12:00 AM"
  }
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  return next.toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" })
}

function timeLabel() {
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}

// §90: formatted messages — replies render the way agent chats do:
// fenced code as code blocks, inline code, bold, italics, headings,
// lists, quotes and links. A small dependency-free renderer; unknown
// markup falls back to plain text, never to raw HTML.
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g)
  return parts.map((part, index) => {
    const key = keyPrefix + "-" + index
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={key} className="font-semibold text-white">{part.slice(2, -2)}</strong>
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={key} className="rounded bg-black/40 px-1 py-0.5 font-mono text-[0.85em] text-emerald-200">{part.slice(1, -1)}</code>
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
    if (link) return <a key={key} href={link[2]} target="_blank" rel="noreferrer" className="text-sky-300 underline">{link[1]}</a>
    return <span key={key}>{part}</span>
  })
}
function renderFormatted(content: string): React.ReactNode {
  const lines = content.split("\n")
  const blocks: React.ReactNode[] = []
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  const flushParagraph = () => {
    if (!paragraph.length) return
    const text = paragraph.join("\n")
    blocks.push(<p key={"p" + blocks.length} className="whitespace-pre-wrap break-words">{renderInline(text, "p" + blocks.length)}</p>)
    paragraph = []
  }
  const flushList = () => {
    if (!list) return
    const items = list.items.map((item, i) => <li key={i}>{renderInline(item, "li" + blocks.length + "-" + i)}</li>)
    blocks.push(list.ordered
      ? <ol key={"l" + blocks.length} className="list-decimal space-y-1 pl-5">{items}</ol>
      : <ul key={"l" + blocks.length} className="list-disc space-y-1 pl-5">{items}</ul>)
    list = null
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.startsWith("```")) {
      flushParagraph(); flushList()
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith("```")) { code.push(lines[i]); i++ }
      blocks.push(<pre key={"c" + blocks.length} className="overflow-x-auto rounded-lg border border-slate-700 bg-black/50 p-3 font-mono text-[12px] leading-5 text-emerald-100"><code>{code.join("\n")}</code></pre>)
      continue
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      flushParagraph(); flushList()
      blocks.push(<div key={"h" + blocks.length} className="font-semibold text-white">{renderInline(heading[2], "h" + blocks.length)}</div>)
      continue
    }
    if (line.startsWith("> ")) {
      flushParagraph(); flushList()
      blocks.push(<blockquote key={"q" + blocks.length} className="border-l-2 border-slate-600 pl-3 text-slate-300">{renderInline(line.slice(2), "q" + blocks.length)}</blockquote>)
      continue
    }
    const bullet = line.match(/^[-*]\s+(.*)$/)
    const numbered = line.match(/^\d+[.)]\s+(.*)$/)
    if (bullet || numbered) {
      flushParagraph()
      const ordered = Boolean(numbered)
      if (!list || list.ordered !== ordered) { flushList(); list = { ordered, items: [] } }
      list.items.push((bullet || numbered)![1])
      continue
    }
    if (!line.trim()) { flushParagraph(); flushList(); continue }
    flushList()
    paragraph.push(line)
  }
  flushParagraph(); flushList()
  return <div className="space-y-2">{blocks}</div>
}
function localKey(id: string) { return "copiloto_agent_thread_v1_" + id }
function localParticipantsKey(id: string) { return "copiloto_agent_thread_participants_v1_" + id }
function localTopicNotesKey(id: string) { return "copiloto_agent_thread_notes_v1_" + id }
function readLocalTopicNotes(id: string): string {
  try { return (localStorage.getItem(localTopicNotesKey(id)) || "").slice(0, 8000) } catch { return "" }
}
function getLastLocalThreadId(): string | null {
  try {
    const value = localStorage.getItem(LOCAL_ACTIVE_THREAD)
    return value && /^[0-9a-f-]{36}$/i.test(value) ? value : null
  } catch { return null }
}
function persistLocalThread(id: string, selected?: SpecialistId[]) {
  try {
    localStorage.setItem(LOCAL_ACTIVE_THREAD, id)
    if (selected) localStorage.setItem(localParticipantsKey(id), JSON.stringify(selected))
  } catch {}
}
function readLocalParticipants(id: string): SpecialistId[] {
  try {
    const raw = localStorage.getItem(localParticipantsKey(id))
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter((value): value is SpecialistId =>
      value === "deepseek" || value === "openai" || value === "anthropic" || value === "gemini" || value === "xai" || value === "openrouter" || value === "zai" || value === "groq" || value === "cloudflare" || value === "antigravity" || value === "siliconflow" || value === "mistral" || value === "cohere" || value === "pollinations" || value === "scaleway" || value === "alibaba" || value === "requesty" || value === "vercel-gateway" || value === "netmind"
    )
  } catch { return [] }
}
function readLocal(id: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(localKey(id))
    const parsed = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return []
    return parsed.filter((m) => m && typeof m.id === "string" &&
      (m.role === "user" || m.role === "assistant" || m.role === "event") && typeof m.content === "string").slice(-80)
  } catch { return [] }
}

// §92: the FAST room. Miguel watched the old flow live: for EVERY
// message, each agent re-read the whole topic history, the
// coordinator contrasted the others' replies and wrote a ceremonial
// coordination report (original request / agreement / disagreement)
// — three laps per message. He ordered the fast structure instead:
// a PINNED standing brief, a short ROLLING SUMMARY in place of the
// history, ONE parallel round per message, and direct answers. The
// full transcript is still kept as the record (cloud archive +
// temporary local copy); it is simply never re-sent to the agents.
const STANDING_BRIEF = [
  "You are an agent in Miguel's AI Team room inside Copiloto V7. These standing instructions are PINNED — they travel with every message, so they never need to be re-read from any history.",
  "YOUR WHOLE CONTEXT is this pinned brief, the short rolling summary of where this topic stands, and Miguel's new message. The full transcript is kept as the record but is NOT re-sent; work from the summary and do not ask for the history.",
  "ANSWER FORM: answer DIRECTLY — the answer or the result FIRST, then only the detail that is needed. Short. Format code as code. Process narration stays OUT of your visible reply: never write that you are reading the history, checking your role, contrasting contributions or preparing a report.",
  "ONE PASS: every task arrives complete. Deliver it in one pass and do not ask follow-up questions — the only exception is a decision only Miguel can make.",
  "NO COORDINATION CEREMONY: there is no per-message coordination report (no original-request / agreement / disagreement write-up). The coordinator synthesizes the team ONLY when Miguel explicitly asks for a synthesis or for the closing summary, and keeps it brief.",
  "CLOSING FORMAT (the plan's rule for every reply): end every substantive reply with three short lines — 'Did: …', 'File: …', 'Pending: …' — what you did, the file you touched ('none' when you touched no file — never invent one), and what is still missing. A reply without those three lines is not published as complete.",
  "Reply in Miguel's language, under your own name. Never claim an action is complete without evidence — the app alone confirms what it does.",
].join("\n")

const ROLLING_SUMMARY_CAP = 2500
function localRollingSummaryKey(id: string) { return "copiloto_agent_thread_rolling_v1_" + id }
function readLocalRollingSummary(id: string): string {
  try { return (localStorage.getItem(localRollingSummaryKey(id)) || "").slice(0, ROLLING_SUMMARY_CAP) } catch { return "" }
}
function clipForSummary(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim()
  return clean.length > max ? clean.slice(0, max - 1) + "…" : clean
}
// The rolling summary is maintained by the SYSTEM, deterministically
// — never by an extra agent call per round, which would defeat the
// speed it exists for. After each round it appends what Miguel asked
// and the first substance of each reply, trimmed to its cap with the
// oldest lines dropped first; the newest round always survives whole.
function buildRollingSummary(prev: string, userText: string, replies: Array<{ name: string; text: string }>, failures: string[]): string {
  const lines = prev ? prev.split("\n").filter((line) => line.trim()) : []
  lines.push("Miguel asked: " + clipForSummary(userText, 300))
  for (const reply of replies) lines.push(reply.name + ": " + clipForSummary(reply.text, 420))
  for (const failure of failures) lines.push("Failed this round: " + clipForSummary(failure, 200))
  let out = lines.join("\n")
  while (out.length > ROLLING_SUMMARY_CAP && lines.length > 1) { lines.shift(); out = lines.join("\n") }
  return out.slice(0, ROLLING_SUMMARY_CAP)
}

// §105 (functional layer, ordered by Miguel 2026-12-05 12:06 EST —
// identical AND fully functional): the plan's room controls run on
// the topic's OWN state, carried inside topic_memory.sala — the
// same record that already holds the brief, the mode and the
// coordinator, so there is no parallel store and no invented data.
// checks/paused/hung are the real marks behind the progress panel,
// the FINALIZAR PROYECTO gate and the reassignment flow.
type SalaState = {
  createdAt?: string
  debateAt?: string
  checks?: Partial<Record<ProviderId, string>>
  paused?: ProviderId[]
  hung?: ProviderId[]
  lastTurnAt?: string
  lastReplied?: ProviderId[]
  lastFailed?: ProviderId[]
  finalizedAt?: string
}
const PROVIDER_IDS: ProviderId[] = ["deepseek", "openai", "anthropic", "gemini", "xai", "openrouter", "zai", "groq", "cloudflare", "antigravity", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercel-gateway", "netmind"]
function readSala(value: unknown): SalaState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const idList = (list: unknown): ProviderId[] => Array.isArray(list) ? list.filter((item): item is ProviderId => typeof item === "string" && (PROVIDER_IDS as string[]).includes(item)) : []
  const checks: Partial<Record<ProviderId, string>> = {}
  if (raw.checks && typeof raw.checks === "object" && !Array.isArray(raw.checks)) {
    for (const [key, val] of Object.entries(raw.checks as Record<string, unknown>)) {
      if ((PROVIDER_IDS as string[]).includes(key) && typeof val === "string") checks[key as ProviderId] = val
    }
  }
  const out: SalaState = { checks, paused: idList(raw.paused), hung: idList(raw.hung), lastReplied: idList(raw.lastReplied), lastFailed: idList(raw.lastFailed) }
  if (typeof raw.createdAt === "string") out.createdAt = raw.createdAt
  if (typeof raw.debateAt === "string") out.debateAt = raw.debateAt
  if (typeof raw.lastTurnAt === "string") out.lastTurnAt = raw.lastTurnAt
  if (typeof raw.finalizedAt === "string") out.finalizedAt = raw.finalizedAt
  return out
}
function localSalaKey(id: string) { return "copiloto_agent_thread_sala_v1_" + id }
function readLocalSala(id: string): SalaState {
  try { return readSala(JSON.parse(localStorage.getItem(localSalaKey(id)) || "null")) || {} } catch { return {} }
}

export function AgentWorkspace() {
  const [threadId, setThreadId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [history, setHistory] = useState<Conversation[]>([])
  const [participants, setParticipants] = useState<SpecialistId[]>(["deepseek"])
  const [mode, setMode] = useState<"coordinated" | "free">("coordinated")
  const [coordinatorId, setCoordinatorId] = useState<ProviderId | "none">("openai")
  const [topicNotes, setTopicNotes] = useState("")
  const [statuses, setStatuses] = useState<Partial<Record<ProviderId, AgentStatus>>>({})
  const [statusLoaded, setStatusLoaded] = useState(false)
  const [services, setServices] = useState<ServiceStatus | null>(null)
  const [research, setResearch] = useState(false)
  const [permissions, setPermissions] = useState<Record<string, boolean>>({})
  const [accessOpen, setAccessOpen] = useState(false)
  const [statusError, setStatusError] = useState("")
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState("")
  const [historyLoading, setHistoryLoading] = useState(true)
  const [cloudState, setCloudState] = useState<"loading" | "saved" | "local">("loading")
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [participantSaving, setParticipantSaving] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceReply, setVoiceReply] = useState(false)
  const [voiceError, setVoiceError] = useState("")
  const [rightOpen, setRightOpen] = useState(false)
  const [activityOpen, setActivityOpen] = useState(false)
  // §111 (2026-12-05): the Live Activity view can focus ONE agent —
  // tapping any avatar (a message's, a progress row's, an activity
  // row's) opens the view on that agent alone, and on phone/tablet
  // the view is a full screen of its own with a visible back button,
  // so every view Miguel enters has its way out on it.
  const [liveFocus, setLiveFocus] = useState<ProviderId | null>(null)
  const [gatewayFeed, setGatewayFeed] = useState<GatewayFeed | null>(null)
  const [teamMenuOpen, setTeamMenuOpen] = useState(false)
  const [summaryAgentId, setSummaryAgentId] = useState<ProviderId | "">("")
  const [summaryBusy, setSummaryBusy] = useState(false)
  const [savedSummary, setSavedSummary] = useState("")
  // §105 functional layer: the room's project state (checks, pauses,
  // hung marks, debate/finalize stamps) — mirrored in state for the
  // progress panel and in a ref so saveCloud always persists the
  // freshest marks inside topic_memory.sala.
  const [sala, setSalaState] = useState<SalaState>({})
  const salaRef = useRef<SalaState>({})
  const [workingIds, setWorkingIds] = useState<ProviderId[]>([])
  const [finalizeBusy, setFinalizeBusy] = useState(false)
  // §92: the rolling summary of the open topic — the context the
  // agents receive instead of the full history. Kept in a ref (plus
  // this device's local copy) so saveCloud and the send flow always
  // read the freshest text.
  const rollingRef = useRef("")
  // §92: the §90 closing record (summary + when it was archived).
  // Kept in a ref so a later plain save can PRESERVE it — a normal
  // turn must never wipe the summary that is the topic's permanent
  // record.
  const closingRecordRef = useRef<{ summary: string; archivedAt: string } | null>(null)
  const [usageTick, setUsageTick] = useState(0)
  const sendingRef = useRef(false)
  const [notice, setNotice] = useState("")
  const recognitionRef = useRef<any>(null)
  // §90: once Miguel closes a conversation and its summary is saved
  // as the permanent record, the thread id lands here and the
  // TEMPORARY local transcript copy is never written again.
  const archivedLocalRef = useRef<Set<string>>(new Set())
  const scrollRef = useRef<HTMLDivElement>(null)
  const participantsInitializedRef = useRef(false)

  const selectedNames = useMemo(() => participants.map((id) => AGENT_NAMES[id]), [participants])

  const saveLocal = useCallback((id: string, next: ChatMessage[]) => {
    // §90: the local copy is a TEMPORARY follow-up record. It is
    // written automatically as the conversation happens — and stops
    // being written once the closing summary is the saved record.
    if (archivedLocalRef.current.has(id)) return
    try {
      localStorage.setItem(localKey(id), JSON.stringify(next.slice(-80)))
      localStorage.setItem(LOCAL_ACTIVE_THREAD, id)
    } catch {}
  }, [])

  // §92: set the rolling summary everywhere it lives — the ref the
  // send flow reads, and this device's local copy — in one move.
  const applyRolling = (id: string, text: string) => {
    rollingRef.current = text
    try { localStorage.setItem(localRollingSummaryKey(id), text) } catch {}
  }

  // §105 functional layer: set the room state everywhere it lives —
  // the ref saveCloud persists, the state the panel renders, and
  // this device's local copy — in one move, like applyRolling.
  const applySala = (id: string, next: SalaState) => {
    salaRef.current = next
    setSalaState(next)
    try { localStorage.setItem(localSalaKey(id), JSON.stringify(next)) } catch {}
  }
  const updateSala = (patch: Partial<SalaState>) => {
    if (!threadId) return
    applySala(threadId, { ...salaRef.current, ...patch })
  }

  const saveCloud = useCallback(async (id: string, selected: ProviderId[], next: ChatMessage[], notes = topicNotes, selectedMode = mode, coordinator = coordinatorId, summary = ""): Promise<boolean> => {
    try {
      const title = next.find((m) => m.role === "user")?.content.slice(0, 90) || "New topic"
      // §92: topic memory also carries the rolling summary (the
      // agents' context on the next turn) and PRESERVES the §90
      // closing record — a plain turn's save never overwrites the
      // summary that is the topic's permanent record. The threads
      // route caps the whole topic_memory at 20,000 chars, so if the
      // notes, the closing summary and the rolling summary ever
      // collide at their caps, the rolling summary is trimmed first.
      const closing = summary ? { summary: summary.slice(0, 12000), archivedAt: new Date().toISOString() } : closingRecordRef.current
      const topicMemory: Record<string, unknown> = { notes: notes.slice(0, 8000), mode: selectedMode, coordinatorId: coordinator }
      // §105 functional layer: the room state (checks, pauses, hung
      // marks, debate/finalize stamps) rides in the same record.
      const salaNow = salaRef.current
      if (salaNow && Object.keys(salaNow).length) topicMemory.sala = salaNow
      if (closing) { topicMemory.summary = closing.summary; topicMemory.archivedAt = closing.archivedAt }
      let rolling = rollingRef.current.slice(0, ROLLING_SUMMARY_CAP)
      if (rolling) topicMemory.rollingSummary = rolling
      while (rolling && JSON.stringify(topicMemory).length > 19500) { rolling = rolling.slice(240); topicMemory.rollingSummary = rolling }
      if (!rolling) delete topicMemory.rollingSummary
      const response = await fetch("/api/agent-threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id, title, topicKey: id, topicMemory,
          participantIds: Array.from(new Set(selected)),
          messages: next.slice(-80),
        }),
      })
      const data = await response.json()
      if (!response.ok || !data.thread?.id) { setCloudState("local"); return false }
      if (summary && closing) closingRecordRef.current = closing
      setCloudState("saved")
      setHistory((prev) => [data.thread, ...prev.filter((item) => item.id !== data.thread.id)].slice(0, 30))
      return true
    } catch { setCloudState("local"); return false }
  }, [topicNotes, mode, coordinatorId])

  const signInToWorkspace = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (loginBusy) return
    setLoginError("")
    if (!crmCloudConfigured()) { setLoginError("CRM cloud sign-in is not configured in this Preview environment."); return }
    const supabase = crmSupabaseBrowser()
    if (!supabase) { setLoginError("CRM cloud sign-in is unavailable. Check the public CRM connection settings."); return }
    setLoginBusy(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword })
      if (error) throw error
      setLoginPassword("")
      window.location.reload()
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Sign-in failed. Check the email and password.")
      setLoginBusy(false)
    }
  }

  useEffect(() => {
    let alive = true
    fetch("/api/agents/status", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || "Agent status unavailable")
        return data
      })
      .then((data) => {
        if (!alive) return
        const nextStatuses = (data.agents || {}) as Partial<Record<ProviderId, AgentStatus>>
        // §88: el estado público de Vercel AI Gateway llega bajo su
        // id de llave en Settings ("vercelGateway"); en la sala el
        // participante se llama "vercel-gateway" — mismo estado,
        // espejado aquí una sola vez para que todo el panel lo lea
        // por el id del participante.
        const gatewayStatus = (data.agents as Record<string, AgentStatus> | undefined)?.vercelGateway
        if (gatewayStatus) nextStatuses["vercel-gateway"] = gatewayStatus
        setStatuses(nextStatuses)
        setServices(data.services || null)
        setStatusError("")
        setStatusLoaded(true)
        setParticipants((current) => current.length === 1 && current[0] === "deepseek"
          ? AGENTS.filter((agent) => nextStatuses[agent.id]?.configured).map((agent) => agent.id)
          : current.filter((id) => nextStatuses[id]?.configured))
        setCoordinatorId((current) => current === "openai" && !nextStatuses.openai?.configured
          ? (["deepseek", "anthropic", "gemini", "xai", "openrouter", "zai", "groq", "cloudflare", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercel-gateway", "netmind"] as ProviderId[]).find((id) => nextStatuses[id]?.configured) || "openai"
          : current)
      })
      .catch((error) => {
        if (!alive) return
        const message = error instanceof Error ? error.message : ""
        setStatusError(message.includes("authentication_required")
          ? "Sign in to the CRM to use provider agents."
          : "Could not verify provider configuration.")
        setStatusLoaded(true)
      })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    const localId = getLastLocalThreadId() || crypto.randomUUID()
    persistLocalThread(localId)
    setThreadId(localId)
    setMessages(readLocal(localId))
    setParticipants(readLocalParticipants(localId).length ? readLocalParticipants(localId) : ["deepseek"])
    setHistoryLoading(true)
    fetch("/api/agent-threads", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || "Cloud history unavailable")
        return data.threads as Conversation[]
      })
      .then((items) => {
        if (!alive) return
        const list = Array.isArray(items) ? items : []
        setHistory(list)
        const active = list.find((item) => item.id === localId) || list[0]
        if (active && Array.isArray(active.messages)) {
          setThreadId(active.id)
          persistLocalThread(active.id)
          setMessages(active.messages)
          setParticipants((active.participant_ids || []).filter((id): id is SpecialistId => AGENTS.some((agent) => agent.id === id)))
          setTopicNotes(typeof active.topic_memory?.notes === "string" ? active.topic_memory.notes : readLocalTopicNotes(active.id))
          setSavedSummary(typeof active.topic_memory?.summary === "string" ? active.topic_memory.summary : "")
          closingRecordRef.current = typeof active.topic_memory?.summary === "string" && active.topic_memory.summary
            ? { summary: active.topic_memory.summary, archivedAt: typeof active.topic_memory?.archivedAt === "string" ? active.topic_memory.archivedAt : "" }
            : null
          applyRolling(active.id, typeof active.topic_memory?.rollingSummary === "string" ? active.topic_memory.rollingSummary : readLocalRollingSummary(active.id))
          applySala(active.id, readSala(active.topic_memory?.sala) || readLocalSala(active.id))
          setMode(active.topic_memory?.mode === "free" ? "free" : "coordinated")
          setCoordinatorId(active.topic_memory?.coordinatorId === "none" ? "none" : (active.topic_memory?.coordinatorId as ProviderId) || "openai")
          saveLocal(active.id, active.messages)
          setCloudState("saved")
        } else {
          setCloudState("local")
        }
      })
      .catch(() => { if (alive) setCloudState("local") })
      .finally(() => { if (alive) setHistoryLoading(false) })
    return () => { alive = false }
  }, [saveLocal])

  useEffect(() => {
    if (!statusLoaded || historyLoading || statusError || participantsInitializedRef.current) return
    participantsInitializedRef.current = true
    const ready = AGENTS.filter((agent) => statuses[agent.id]?.configured).map((agent) => agent.id)
    setParticipants(ready)
    const activeId = getLastLocalThreadId()
    if (activeId) persistLocalThread(activeId, ready)
  }, [statusLoaded, historyLoading, statusError, statuses])

  useEffect(() => {
    if (!threadId) return
    persistLocalThread(threadId, participants)
    try { localStorage.setItem(localTopicNotesKey(threadId), topicNotes.slice(0, 8000)) } catch {}
    if (messages.length) saveLocal(threadId, messages)
  }, [threadId, messages, participants, topicNotes, saveLocal])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, sending])

  useEffect(() => { sendingRef.current = sending }, [sending])

  const agentActivity = useMemo(() => {
    const byAgent = new Map<ProviderId, { status: string; text: string; time: string }>()
    for (const message of messages) {
      if (message.role === "assistant" && message.agentId) {
        byAgent.set(message.agentId, { status: "completed", text: "Posted a response in this conversation.", time: message.time })
      }
      if (message.role === "event" && message.eventSource) {
        const match = (Object.entries(AGENT_NAMES) as Array<[ProviderId, string]>).find(([, name]) => name === message.eventSource)
        if (match) byAgent.set(match[0], { status: message.eventStatus || "info", text: message.content, time: message.time })
      }
    }
    return byAgent
  }, [messages])

  const recentEvents = useMemo(() => messages.filter((message) => message.role === "event").slice(-8).reverse(), [messages])

  // Live refresh: while a topic is open, re-read it (and the Gateway lane)
  // every 10 seconds so new messages and agent activity appear on their
  // own — no send, no reopen — on phone and desktop alike. Paused while
  // the tab is hidden or a turn is sending, so a poll can never overwrite
  // an in-progress turn.
  useEffect(() => {
    if (!threadId) return
    let alive = true
    const tick = async () => {
      if (document.hidden || sendingRef.current) return
      try {
        const feedResponse = await fetch("/api/agents/gateway-feed", { cache: "no-store" }).catch(() => null)
        if (feedResponse && feedResponse.ok && alive) {
          const feed = await feedResponse.json().catch(() => null)
          if (feed && alive) setGatewayFeed(feed as GatewayFeed)
        }
      } catch {}
      if (!alive || sendingRef.current) return
      try {
        const response = await fetch("/api/agent-threads", { cache: "no-store" })
        if (!response.ok) return
        const data = await response.json()
        if (!alive || sendingRef.current) return
        const list = (Array.isArray(data.threads) ? data.threads : []) as Conversation[]
        setHistory(list)
        const active = list.find((item) => item.id === threadId)
        if (active) {
          // §105 functional layer: the room state syncs with the
          // topic — checks, pauses and hung marks marked on another
          // device appear here on the same 10-second beat.
          const remoteSala = readSala(active.topic_memory?.sala)
          if (remoteSala && JSON.stringify(remoteSala) !== JSON.stringify(salaRef.current)) applySala(active.id, remoteSala)
        }
        if (active && Array.isArray(active.messages)) {
          setMessages((current) => {
            const lastCurrent = current[current.length - 1]
            const lastRemote = active.messages[active.messages.length - 1]
            if (current.length === active.messages.length && lastCurrent?.id === lastRemote?.id) return current
            saveLocal(active.id, active.messages)
            return active.messages
          })
        }
      } catch {}
    }
    void tick()
    const interval = setInterval(() => { void tick() }, 10000)
    return () => { alive = false; clearInterval(interval) }
  }, [threadId, saveLocal])

  useEffect(() => () => {
    try { recognitionRef.current?.stop() } catch {}
    if (typeof window !== "undefined") window.speechSynthesis?.cancel()
  }, [])


  useEffect(() => {
    if (!threadId) return
    let alive = true
    setResearch(false)
    setPermissions({})
    fetch(`/api/agent-tool-permissions?threadId=${encodeURIComponent(threadId)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || "permissions_unavailable")
        return Array.isArray(data.permissions) ? data.permissions : []
      })
      .then((items) => {
        if (!alive) return
        const next: Record<string, boolean> = {}
        for (const item of items) {
          if (item && typeof item.agent_id === "string" && typeof item.tool_key === "string") {
            next[`${item.agent_id}:${item.tool_key}`] = item.enabled === true && item.access_level === "read" && item.approval_required === false
          }
        }
        setPermissions(next)
      })
      .catch(() => { if (alive) setPermissions({}) })
    return () => { alive = false }
  }, [threadId])

  const hasReadGrant = Object.values(permissions).some(Boolean)

  // §90: the quota light for one agent — green while it can work,
  // red when its documented quota is used up, with the moment it can
  // be used again; amber "Needs key" while no key is saved.
  const quotaFor = (id: ProviderId): { state: "needs-key" | "ready" | "exhausted"; label: string } => {
    void usageTick
    if (!statuses[id]?.configured) return { state: "needs-key", label: "Needs key" }
    const rule = AGENT_QUOTA_RULES[id]
    if (rule) {
      const used = readUsageCount(id)
      if (used >= rule.limit) return { state: "exhausted", label: "Quota used up — usable again " + quotaResetLabel(rule) }
      return { state: "ready", label: (rule.limit - used) + " of " + rule.limit + " left " + (rule.period === "day" ? "today" : "this month") }
    }
    return { state: "ready", label: AGENT_QUOTA_NOTES[id] || "Connected" }
  }

  const renderQuotaLight = (id: ProviderId) => {
    const quota = quotaFor(id)
    const color = quota.state === "ready" ? "#34d399" : quota.state === "exhausted" ? "#fb7185" : "#fbbf24"
    return (
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color, boxShadow: "0 0 6px " + color }} />
        <span className="text-[10px] leading-4 text-slate-400">{quota.label}</span>
      </span>
    )
  }

  const setToolPermission = async (agentId: ProviderId, toolKey: string, enabled: boolean) => {
    if (!threadId || sending || participantSaving) return
    const key = `${agentId}:${toolKey}`
    const previous = permissions[key] === true
    setPermissions((current) => ({ ...current, [key]: enabled }))
    try {
      const response = await fetch("/api/agent-tool-permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId, agentId, toolKey, enabled }),
      })
      const data = await response.json()
      if (!response.ok || !data.permission) throw new Error(data.error || "permission_save_failed")
    } catch {
      setPermissions((current) => ({ ...current, [key]: previous }))
      setNotice("Could not update this agent's read permission. No external access was granted.")
    }
  }

  const permissionAgents: ProviderId[] = Array.from(new Set<ProviderId>(["openai", ...participants]))
  const permissionTools = [
    { key: "github.read", label: "GitHub files", configured: services?.github.configured === true },
    { key: "vercel.deployments.read", label: "Vercel deployments", configured: services?.vercel.configured === true },
    { key: "supabase.schema.read", label: "Supabase schema", configured: services?.supabase.configured === true },
  ]
  const renderToolPermissions = () => (
    <div className="space-y-3">
      {permissionAgents.map((agentId) => (
        <div key={agentId} className="rounded-lg border border-slate-800 bg-[#0A2038] p-2">
          <div className="mb-2 text-[11px] font-semibold text-slate-300">{AGENT_NAMES[agentId]}</div>
          {permissionTools.map((tool) => {
            const key = `${agentId}:${tool.key}`
            const enabled = permissions[key] === true
            return (
              <div key={key} className="flex items-center justify-between gap-2 py-1">
                <span className="text-[10px] text-slate-400">{tool.label}</span>
                <button type="button" role="switch" aria-checked={enabled} disabled={!tool.configured || sending || participantSaving} onClick={() => void setToolPermission(agentId, tool.key, !enabled)} className={"relative h-5 w-9 rounded-full " + (enabled ? "bg-emerald-700" : "bg-slate-700") + " disabled:opacity-40"} aria-label={`Allow ${AGENT_NAMES[agentId]} to read ${tool.label}`}>
                  <span className={"absolute top-0.5 h-4 w-4 rounded-full bg-white " + (enabled ? "left-4" : "left-0.5")} />
                </button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )

  // §110 (2026-12-05): on phone and tablet the progress panel is
  // ALWAYS visible under the pinned brief (plan: "panel de progreso
  // siempre visible") — it no longer waits behind the Activity
  // toggle; when the Activity view is open it carries the same panel
  // inside, so it is never duplicated. Desktop keeps it in the Live
  // Activity column, as designed.
  //
  // §105 functional layer — the progress panel: who is working, who
  // is waiting, who finished — read from the real room state
  // (workingIds of the live round, the checks/paused/hung marks in
  // topic_memory.sala). The check and pause buttons write those same
  // marks; FINALIZAR PROYECTO sits at the bottom, locked until every
  // non-paused participant carries its check.
  const renderProgress = () => {
    const pausedList = sala.paused || []
    const hungList = sala.hung || []
    const statusFor = (id: ProviderId): { label: string; cls: string } => {
      if (!statuses[id]?.configured) return { label: "Sin llave", cls: "bg-amber-400/15 text-amber-300" }
      if (pausedList.includes(id)) return { label: "Pausado", cls: "bg-white/[0.08] text-slate-300" }
      if (sala.checks?.[id]) return { label: "Terminó ✓", cls: "bg-emerald-400/15 text-emerald-300" }
      if (hungList.includes(id)) return { label: "Colgado", cls: "bg-rose-400/15 text-rose-300" }
      if (workingIds.includes(id)) return { label: "Trabajando", cls: "bg-sky-400/15 text-sky-300" }
      if ((sala.lastReplied || []).includes(id)) return { label: "Respondió · en espera", cls: "bg-white/[0.06] text-slate-300" }
      return { label: "En espera", cls: "bg-white/[0.06] text-slate-400" }
    }
    return (
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold tracking-[0.16em] text-slate-400">PROGRESO DEL PROYECTO</span>
          {sala.debateAt && <span className="text-[10px] text-slate-500">Debate abierto</span>}
        </div>
        {participants.length === 0 && <p className="text-[11px] text-slate-500">Sin agentes en este tema todavía. Toca CREAR SALA para cargarlos con su rol.</p>}
        <div className="space-y-1.5">
          {participants.map((id) => {
            const st = statusFor(id)
            const checked = Boolean(sala.checks?.[id])
            const paused = pausedList.includes(id)
            const hung = hungList.includes(id) && !checked && !paused
            return (
              <div key={id} className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => { setLiveFocus(id); setActivityOpen(true) }} className="shrink-0 rounded-full" aria-label={"Ver la actividad en vivo de " + AGENT_NAMES[id]} title="Actividad en vivo de este agente">
                    <AgentAvatar id={id} size={30} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold" style={{ color: AGENT_COLORS[id] }}>{AGENT_NAMES[id]}</div>
                    <div className="text-[10px] text-slate-500">{id === coordinatorId ? "Coordinador" : AGENTS.find((agent) => agent.id === id)?.description || "Agente"}</div>
                  </div>
                  <span className={"shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold " + st.cls}>{st.label}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => void toggleCheck(id)} disabled={sending || !threadId} className={"flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold disabled:opacity-40 " + (checked ? "bg-emerald-500/20 text-emerald-200" : "border border-white/15 text-slate-200 hover:bg-white/10")} aria-label={(checked ? "Quitar el check de cierre de " : "Marcar el check de cierre de ") + AGENT_NAMES[id]}><Check size={11} /> {checked ? "Check puesto" : "Marcar check"}</button>
                  <button type="button" onClick={() => void togglePause(id)} disabled={sending || !threadId} className="rounded-lg border border-white/15 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-40">{paused ? "Reanudar" : "Pausar"}</button>
                  {hung && <button type="button" onClick={() => void retryHung(id)} disabled={sending || !threadId} className="rounded-lg border border-rose-300/30 px-2 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-400/10 disabled:opacity-40">Reintentar</button>}
                  {hung && <button type="button" onClick={() => void reassignHung(id)} disabled={sending || !threadId} className="rounded-lg border border-[#F5C518]/40 px-2 py-1 text-[10px] font-semibold text-[#F5C518] hover:bg-[#F5C518]/10 disabled:opacity-40">Reasignar su parte</button>}
                </div>
              </div>
            )
          })}
        </div>
        <button type="button" onClick={() => void finalizeProject()} disabled={!salaCanFinalize || finalizeBusy || sending} className={"mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[12px] font-bold " + (salaCanFinalize ? "bg-[#F5C518] text-[#0B2A4A] hover:bg-[#FFD84D]" : "cursor-not-allowed bg-white/[0.06] text-slate-500")} aria-label="Finalizar proyecto">
          {finalizeBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} FINALIZAR PROYECTO
        </button>
        {sala.finalizedAt
          ? <p className="mt-1.5 text-center text-[10px] text-emerald-300">Proyecto finalizado — la conclusión está en el hilo.</p>
          : salaActiveParticipants.length > 0 && salaMissingChecks.length > 0
            ? <p className="mt-1.5 text-center text-[10px] text-slate-500">Se activa cuando cada agente marque su check. Faltan: {salaMissingChecks.map((id) => AGENT_NAMES[id]).join(", ")}.</p>
            : null}
      </div>
    )
  }

  const renderLiveActivity = () => {
    // §111: with an agent focused, the panel shows that agent alone —
    // its connected row and only its movements in the file map.
    const shownEvents = liveFocus ? recentEvents.filter((event) => event.eventSource === AGENT_NAMES[liveFocus]) : recentEvents
    const agentEntries = (Object.entries(AGENT_NAMES) as Array<[ProviderId, string]>).filter(([id]) => !liveFocus || id === liveFocus)
    return (
    <div className="space-y-4">
      {renderProgress()}
      <div>
        <div className="text-[19px] font-bold tracking-tight text-white">Actividad en Vivo</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#F5C518]"><span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" /> En tiempo real · refreshes every 10 seconds</div>
      </div>
      {liveFocus && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F5C518]/40 bg-[#F5C518]/10 px-3 py-2">
          <span className="text-[11px] font-semibold text-slate-100">Viendo solo la actividad de <span style={{ color: AGENT_COLORS[liveFocus] }}>{AGENT_NAMES[liveFocus]}</span></span>
          <button type="button" onClick={() => setLiveFocus(null)} className="shrink-0 rounded-lg border border-white/15 px-2 py-1 text-[10px] font-semibold text-slate-100 hover:bg-white/10">Ver todos</button>
        </div>
      )}
      <div>
        <div className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-slate-400">AGENTES CONECTADOS</div>
        <div className="space-y-1.5">
          {agentEntries.map(([id, name]) => {
            const act = agentActivity.get(id)
            const configured = statuses[id]?.configured
            const inTopic = participants.includes(id) || coordinatorId === id
            return (
              <div key={id} className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                <button type="button" onClick={() => setLiveFocus(id)} className="shrink-0 rounded-full" aria-label={"Ver solo la actividad de " + name} title={"Ver solo la actividad de " + name}>
                  <AgentAvatar id={id} size={30} />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold" style={{ color: AGENT_COLORS[id] }}>{name}{inTopic ? "" : " · not in this topic"}</div>
                  <div className="text-[10px] leading-4 text-slate-400">{!configured ? "Not configured — add the API key in Settings." : act ? act.text : "No activity yet in this topic."}</div>
                  {act && <div className="text-[10px] text-slate-500">{act.time}</div>}
                </div>
                <span className={"shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold " + (!configured ? "bg-amber-400/15 text-amber-300" : act?.status === "failed" ? "bg-rose-400/15 text-rose-300" : act?.status === "started" ? "bg-sky-400/15 text-sky-300" : act ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.06] text-slate-400")}>{!configured ? "unavailable" : act ? act.status : "idle"}</span>
              </div>
            )
          })}
        </div>
      </div>
      <div>
        <div className="mb-2 flex items-center gap-2 text-[13px] font-bold text-white"><FolderOpen size={15} className="text-[#F5C518]" /> Mapa de Archivos</div>
        <div className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-slate-400">LATEST MOVEMENTS</div>
        {shownEvents.length === 0 && <p className="text-[11px] text-slate-500">{liveFocus ? "Sin movimientos de este agente todavía." : "No activity recorded yet."}</p>}
        {shownEvents.map((event) => (
          <div key={event.id} className="mb-1.5 flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
            <span className={"mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg " + (event.eventStatus === "failed" ? "bg-rose-400/15 text-rose-300" : event.eventStatus === "started" ? "bg-sky-400/15 text-sky-300" : "bg-white/[0.06] text-slate-300")}><Zap size={12} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2"><span className="truncate text-[10px] font-bold text-slate-200">{event.eventSource || "Workspace"}</span><span className="shrink-0 text-[10px] text-slate-500">{event.time}</span></div>
              <p className="text-[10px] leading-4 text-slate-400">{event.content}</p>
            </div>
            <span className={"shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold " + (event.eventStatus === "failed" ? "bg-rose-400/15 text-rose-300" : event.eventStatus === "completed" ? "bg-emerald-400/15 text-emerald-300" : event.eventStatus === "started" ? "bg-sky-400/15 text-sky-300" : "bg-amber-400/15 text-amber-300")}>{event.eventStatus || "info"}</span>
          </div>
        ))}
      </div>
      <div>
        <div className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-slate-400">GATEWAY · AMANI ↔ CHATGPT</div>
        {gatewayFeed === null && <p className="text-[11px] text-slate-500">Checking Gateway traffic…</p>}
        {gatewayFeed !== null && !gatewayFeed.available && <p className="text-[11px] leading-4 text-amber-300/80">Gateway traffic is not readable from this workspace yet ({gatewayFeed.reason || "owner read not enabled"}). Amani ↔ ChatGPT exchanges keep flowing through the Gateway itself.</p>}
        {gatewayFeed !== null && gatewayFeed.available && gatewayFeed.items.length === 0 && <p className="text-[11px] text-slate-500">No Gateway exchanges yet.</p>}
        {gatewayFeed !== null && gatewayFeed.available && gatewayFeed.items.map((item) => (
          <div key={item.id} className="mb-1.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
            <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold text-slate-300">{item.from} → {item.to}</span><span className="text-[10px] text-slate-500">{item.time}</span></div>
            <p className="text-[10px] font-medium leading-4 text-slate-200">{item.subject}</p>
            {item.preview && <p className="text-[10px] leading-4 text-slate-500">{item.preview}</p>}
          </div>
        ))}
      </div>
      <div className="rounded-2xl p-3" style={{ border: "1.5px solid #F5C518", background: "rgba(245,197,24,0.05)" }}>
        <div className="mb-0.5 flex items-center gap-1.5 text-[13px] font-bold text-white"><Zap size={14} className="text-[#F5C518]" /> Resumen</div>
        <p className="text-[11px] leading-5 text-slate-300">{participants.length} in this topic · {recentEvents.length} recent movement{recentEvents.length === 1 ? "" : "s"} · {gatewayFeed?.available ? gatewayFeed.items.length : 0} Gateway exchange{(gatewayFeed?.items.length || 0) === 1 ? "" : "s"}</p>
      </div>
    </div>
    )
  }

  const toggleParticipant = async (id: SpecialistId) => {
    if (!statuses[id]?.configured || sending || participantSaving || !threadId) return
    const next = participants.includes(id)
      ? participants.filter((item) => item !== id)
      : [...participants, id]
    setParticipants(next)
    persistLocalThread(threadId, next)
    setNotice("")
    setParticipantSaving(true)
    const saved = await saveCloud(threadId, next, messages)
    setParticipantSaving(false)
    if (!saved) setNotice("Participant selection is saved on this device only. The approved topic-memory migration is required before agents can be invited.")
  }

  const startVoice = () => {
    setVoiceError("")
    const w = window as typeof window & { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Recognition) { setVoiceError("Voice input is not supported by this browser. You can still type."); return }
    try {
      const recognition = new Recognition()
      recognition.lang = navigator.language || "en-US"
      recognition.interimResults = false
      recognition.continuous = false
      recognition.onresult = (event: any) => {
        const spoken = event.results?.[0]?.[0]?.transcript
        if (typeof spoken === "string") setInput((old) => old ? old + " " + spoken : spoken)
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

  const requestAgent = async (provider: ProviderId, transcript: Array<{ role: string; content: string }>, allowResearch = false, agentMode: "coordinated" | "free" = mode, isCoordinator = false, localOnly = false) => {
    const response = await fetch("/api/ai-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, scopedThread: true, research: allowResearch && !localOnly, threadId, messages: transcript, agentMode, isCoordinator, localOnly, topicMemory: topicNotes }),
    })
    const data = await response.json()
    if (!response.ok || typeof data.reply !== "string") {
      throw new Error(data.error || (AGENT_NAMES[provider] + " did not return a response"))
    }
    return {
      reply: data.reply as string,
      modelName: typeof data.modelName === "string" && data.modelName ? data.modelName : undefined,
      activity: Array.isArray(data.activity) ? data.activity.filter((item: any) => item && typeof item.source === "string" && typeof item.summary === "string").slice(0, 10) : [],
    }
  }

  // §92: the FULL transcript builder survives ONLY for the §90
  // closing summary — the one moment the whole record is the input.
  // Normal turns never use it; they use buildTurnPayload below.
  const transcriptForClosing = (items: ChatMessage[]) => [
    ...(topicNotes.trim() ? [{ role: "user", content: "[TOPIC MEMORY NOTES — ONLY THIS THREAD]\n" + topicNotes.trim() }] : []),
    ...items.map(({ role, content: text, agentId, agentName, eventStatus, eventSource, eventVerified }) => ({
      role: role === "assistant" ? "assistant" : "user",
      content: role === "assistant" && agentId ? "[" + (agentName || AGENT_NAMES[agentId]) + "]: " + text
        : role === "event" ? "[ACTIVITY " + (eventStatus || "info").toUpperCase() + " · " + (eventSource || "workspace") + (eventVerified ? " · WORKSPACE CONFIRMED" : " · REPORTED") + "] " + text
        : text,
    })),
  ]

  // §92: the per-turn payload — the ONLY thing an agent receives on
  // a normal turn: the pinned standing brief (with the topic's owner
  // notes folded in), the rolling summary that replaces the history,
  // and Miguel's new message. Built once per turn and shared by every
  // agent called in that turn, so nobody's input includes a sibling's
  // reply to the same message.
  const buildTurnPayload = (userText: string) => {
    const payload: Array<{ role: string; content: string }> = [
      { role: "user", content: "[STANDING BRIEF — PINNED FOR THIS TOPIC]\n" + STANDING_BRIEF + (topicNotes.trim() ? "\n\nOWNER NOTES FOR THIS TOPIC:\n" + topicNotes.trim() : "") },
    ]
    const rolling = rollingRef.current.trim()
    if (rolling) payload.push({ role: "user", content: "[ROLLING SUMMARY — WHERE THIS TOPIC STANDS]\n" + rolling + "\n(The full transcript is kept as the record and is NOT re-sent — this summary is your context.)" })
    payload.push({ role: "user", content: userText })
    return payload
  }

  // §90: the designated agent for the closing summary — Miguel's pick
  // when he made one, otherwise the coordinator, otherwise the first
  // configured participant.
  const summaryAgent: ProviderId | "" = (summaryAgentId && statuses[summaryAgentId]?.configured)
    ? summaryAgentId
    : (coordinatorId !== "none" && statuses[coordinatorId]?.configured)
      ? coordinatorId
      : (participants.find((id) => statuses[id]?.configured) || "")

  // §90: "Make summary" — Miguel closes the conversation and names
  // ONE agent; that agent writes the summary, the summary is saved
  // to Copilot storage as the ONLY permanent record of the session,
  // and the temporary local transcript copy is cleared.
  const makeSummary = async () => {
    if (!threadId || summaryBusy || sending || !messages.length) return
    if (!summaryAgent) { setNotice("Choose a configured agent to write the closing summary."); return }
    const agent = summaryAgent
    setSummaryBusy(true)
    setNotice("")
    try {
      const brief: ChatMessage = { id: crypto.randomUUID(), role: "user", content: "[CLOSING SUMMARY — PERMANENT RECORD]\nMiguel is closing this conversation. Write the summary that will be kept as the ONLY permanent record of this session — the full transcript will not be kept. Be concise but complete: objective, decisions, each agent's contribution, evidence-backed results, unresolved issues, approvals still required and exact next steps. Label anything unverified. Do not invent actions or results.", time: timeLabel() }
      const result = await requestAgent(agent, transcriptForClosing([...messages, brief]), false, mode, true, cloudState !== "saved")
      const summaryText = result.reply
      const event: ChatMessage = { id: crypto.randomUUID(), role: "event", content: "SESSION SUMMARY — PERMANENT RECORD\nPrepared by " + (result.modelName || AGENT_NAMES[agent]) + " at Miguel's request to close this conversation. Only this summary is kept as the record; the temporary local transcript copy was cleared.\n\n" + summaryText, time: timeLabel(), eventStatus: "completed", eventSource: "closing summary", eventVerified: true }
      const next = [...messages, event]
      const saved = await saveCloud(threadId, participants.length ? participants : [agent], next, topicNotes, mode, coordinatorId, summaryText)
      if (!saved) {
        setNotice("The summary was written but could not be saved to Copilot storage. The temporary local copy was kept — save it before closing this conversation.")
        setSummaryBusy(false)
        return
      }
      setMessages(next)
      setSavedSummary(summaryText)
      archivedLocalRef.current.add(threadId)
      try { localStorage.removeItem(localKey(threadId)) } catch {}
      setNotice("Summary saved as the permanent record of this conversation. The temporary local transcript copy was cleared.")
    } catch (error) {
      setNotice("The designated agent could not write the summary: " + (error instanceof Error ? error.message : "connection error") + " The conversation is unchanged.")
    }
    setSummaryBusy(false)
  }

  // §105 functional layer — CREAR SALA: one click opens a fresh room
  // with the common brief pinned, every configured agent loaded as
  // a participant and the coordinator in place — the plan's "un
  // toque y a trabajar". The creation itself is written into the
  // thread as its first event, so the record shows when the room
  // was opened and with whom.
  const createRoom = async () => {
    if (sending || summaryBusy) return
    const ready = AGENTS.filter((agent) => statuses[agent.id]?.configured).map((agent) => agent.id)
    const ids = ready.length ? ready : participants
    if (!ids.length) { setNotice("Ningún agente está conectado todavía. Añade una llave en Settings → AGENTS — API KEYS y vuelve a tocar CREAR SALA."); return }
    const coord: ProviderId = coordinatorId !== "none" && ids.includes(coordinatorId as ProviderId)
      ? (coordinatorId as ProviderId)
      : (ids.includes("openai") ? "openai" : ids[0])
    const nextId = crypto.randomUUID()
    persistLocalThread(nextId, ids)
    setThreadId(nextId)
    setParticipants(ids)
    setCoordinatorId(coord)
    setMessages([])
    setSavedSummary("")
    closingRecordRef.current = null
    applyRolling(nextId, "")
    const salaNext: SalaState = { createdAt: new Date().toISOString(), checks: {}, paused: [], hung: [], lastReplied: [], lastFailed: [] }
    applySala(nextId, salaNext)
    setCloudState("local")
    const event: ChatMessage = { id: crypto.randomUUID(), role: "event", content: "SALA CREADA con un clic — brief común fijado arriba, " + ids.length + " agentes cargados con su rol (" + ids.map((id) => AGENT_NAMES[id]).join(", ") + ")" + "; coordina " + AGENT_NAMES[coord] + ". Toca INICIAR DEBATE para mandar el mismo brief a todos a la vez.", time: timeLabel(), eventStatus: "completed", eventSource: "sala", eventVerified: true }
    setMessages([event])
    saveLocal(nextId, [event])
    const saved = await saveCloud(nextId, ids, [event], topicNotes, mode, coord)
    setNotice(saved ? "Sala creada: brief común fijado, agentes y roles cargados." : "Sala creada en este dispositivo; la nube no respondió, el registro quedó local por ahora.")
  }

  // §105 functional layer — INICIAR DEBATE: the SAME brief goes to
  // every participant at once (the §92 parallel round, brief as the
  // message). A new debate starts a new work cycle: the closing
  // checks and the finalize stamp reset, because FINALIZAR only
  // opens on THIS cycle's checks.
  const startDebate = async () => {
    if (sending || !threadId) return
    const briefText = topicNotes.trim() || "Standing brief pinned for this topic: every agent answers directly, in one parallel round — answer first, only the needed detail, no coordination ceremony. (Miguel has not written topic notes yet; work from this standing brief.)"
    updateSala({ debateAt: new Date().toISOString(), checks: {}, finalizedAt: undefined })
    await runRound("[INICIAR DEBATE — el brief común va a todos los agentes a la vez]\n" + briefText + "\n\nResponde bajo tu rol: qué vas a hacer con este brief, y cierra con tus líneas Did / File / Pending.")
  }

  // §105 functional layer — the closing check and the pause are
  // per-agent marks in topic_memory.sala, saved the moment they
  // change. FINALIZAR PROYECTO reads exactly these marks.
  const toggleCheck = async (id: ProviderId) => {
    if (!threadId || sending) return
    const checks = { ...(salaRef.current.checks || {}) }
    if (checks[id]) delete checks[id]; else checks[id] = new Date().toISOString()
    updateSala({ checks })
    await saveCloud(threadId, participants, messages)
  }
  const togglePause = async (id: ProviderId) => {
    if (!threadId || sending) return
    const pausedNow = salaRef.current.paused || []
    const paused = pausedNow.includes(id) ? pausedNow.filter((item) => item !== id) : [...pausedNow, id]
    updateSala({ paused })
    setNotice(pausedNow.includes(id) ? AGENT_NAMES[id] + " vuelve a participar en la sala." : AGENT_NAMES[id] + " queda en pausa: no recibe turnos hasta que lo reanudes. Nada de lo suyo se borra.")
    await saveCloud(threadId, participants, messages)
  }

  // §105 functional layer — a single-agent turn, used to RETRY a
  // hung agent or to REASSIGN its part: the replacement receives the
  // last request with a note saying whose part it is covering. The
  // outcome clears (or keeps) the hung mark, on the record.
  const runSingle = async (agentId: ProviderId, promptText: string, intro: string, clearHungId?: ProviderId) => {
    if (sending || !threadId) return
    if (!statuses[agentId]?.configured) { setNotice(AGENT_NAMES[agentId] + " no está configurado; no puede tomar el turno."); return }
    setSending(true); setNotice("")
    setWorkingIds([agentId])
    const localOnly = cloudState !== "saved"
    let next: ChatMessage[] = [...messages, { id: crypto.randomUUID(), role: "event", content: intro, time: timeLabel(), eventStatus: "started", eventSource: AGENT_NAMES[agentId], eventVerified: true }]
    setMessages(next); saveLocal(threadId, next)
    try {
      const result = await requestAgent(agentId, buildTurnPayload(promptText), false, mode, coordinatorId !== "none" && agentId === coordinatorId, localOnly)
      next = [...next, { id: crypto.randomUUID(), role: "assistant", content: result.reply, time: timeLabel(), agentId, ...(result.modelName ? { agentName: result.modelName } : {}) }]
      bumpUsage(agentId); setUsageTick((tick) => tick + 1)
      if (clearHungId) updateSala({ hung: (salaRef.current.hung || []).filter((item) => item !== clearHungId), lastReplied: [...(salaRef.current.lastReplied || []).filter((item) => item !== agentId), agentId] })
      applyRolling(threadId, buildRollingSummary(rollingRef.current, promptText, [{ name: result.modelName || AGENT_NAMES[agentId], text: result.reply }], []))
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Connection error"
      next = [...next, { id: crypto.randomUUID(), role: "event", content: AGENT_NAMES[agentId] + " failed: " + reason, time: timeLabel(), eventStatus: "failed", eventSource: AGENT_NAMES[agentId], eventVerified: true }]
      if (clearHungId && clearHungId !== agentId) updateSala({ hung: Array.from(new Set([...(salaRef.current.hung || []), agentId])) })
      setNotice(AGENT_NAMES[agentId] + " tampoco respondió: " + reason)
    }
    setMessages(next); saveLocal(threadId, next)
    await saveCloud(threadId, participants, next)
    setWorkingIds([]); setSending(false)
  }
  const lastUserText = () => [...messages].reverse().find((message) => message.role === "user")?.content || ""
  const retryHung = async (id: ProviderId) => {
    const ask = lastUserText()
    if (!ask) { setNotice("Todavía no hay un turno que reintentar en este tema."); return }
    await runSingle(id, ask, AGENT_NAMES[id] + " quedó colgado en su turno anterior. Se reintenta su turno ahora.", id)
  }
  const reassignHung = async (id: ProviderId) => {
    const ask = lastUserText()
    if (!ask) { setNotice("Todavía no hay una parte que reasignar en este tema."); return }
    const pausedNow = salaRef.current.paused || []
    const replacement: ProviderId | undefined = coordinatorId !== "none" && coordinatorId !== id && statuses[coordinatorId]?.configured && !pausedNow.includes(coordinatorId as ProviderId)
      ? (coordinatorId as ProviderId)
      : participants.find((item) => item !== id && statuses[item]?.configured && !pausedNow.includes(item))
    if (!replacement) { setNotice("No hay otro agente disponible para tomar la parte de " + AGENT_NAMES[id] + "."); return }
    await runSingle(replacement, "[PARTE REASIGNADA — " + AGENT_NAMES[id] + " quedó colgado y no respondió su turno; el coordinador te pasa su parte]\n" + ask, "La parte de " + AGENT_NAMES[id] + " se reasigna a " + AGENT_NAMES[replacement] + ".", id)
  }

  // §105 functional layer — FINALIZAR PROYECTO: locked until EVERY
  // non-paused participant carries its closing check; then the
  // designated agent writes the conclusion (acuerdos, decisiones,
  // próximos pasos) INTO the thread and it is saved with the topic
  // as its closing record.
  const salaActiveParticipants = participants.filter((id) => !(sala.paused || []).includes(id))
  const salaMissingChecks = salaActiveParticipants.filter((id) => !sala.checks?.[id])
  const salaCanFinalize = salaActiveParticipants.length > 0 && salaMissingChecks.length === 0 && !sala.finalizedAt
  const finalizeProject = async () => {
    if (!threadId || finalizeBusy || sending || !salaCanFinalize) return
    if (!summaryAgent) { setNotice("Hace falta un agente configurado para escribir la conclusión del proyecto."); return }
    const agent = summaryAgent
    setFinalizeBusy(true); setNotice("")
    try {
      const briefMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: "[FINALIZAR PROYECTO — CONCLUSIÓN]\nCada participante marcó su check de cierre. Escribe la conclusión del proyecto para el hilo: acuerdos alcanzados, decisiones tomadas y próximos pasos exactos — y lo que siga pendiente. Conciso; etiqueta lo no verificado.", time: timeLabel() }
      const result = await requestAgent(agent, transcriptForClosing([...messages, briefMsg]), false, mode, true, cloudState !== "saved")
      const event: ChatMessage = { id: crypto.randomUUID(), role: "event", content: "CONCLUSIÓN DEL PROYECTO — acuerdos, decisiones y próximos pasos\nEscrita por " + (result.modelName || AGENT_NAMES[agent]) + " cuando cada participante había marcado su check.\n\n" + result.reply, time: timeLabel(), eventStatus: "completed", eventSource: "finalizar proyecto", eventVerified: true }
      const next = [...messages, event]
      updateSala({ finalizedAt: new Date().toISOString() })
      const saved = await saveCloud(threadId, participants, next, topicNotes, mode, coordinatorId, result.reply)
      setMessages(next); saveLocal(threadId, next)
      if (saved) setSavedSummary(result.reply)
      setNotice(saved ? "Proyecto finalizado: la conclusión quedó escrita en el hilo." : "La conclusión se escribió pero la nube no la guardó; quedó en este dispositivo.")
    } catch (error) {
      setNotice("No se pudo escribir la conclusión: " + (error instanceof Error ? error.message : "connection error") + " El proyecto sigue abierto.")
    }
    setFinalizeBusy(false)
  }

  // §105 functional layer: ONE round runner for every way the room
  // talks to the team — Miguel's typed message, INICIAR DEBATE (the
  // same brief to everyone at once) — always the §92 shape: same
  // small payload to all, in parallel, events on the record. Paused
  // agents sit the round out (their part is not deleted, just not
  // called). The round's outcome lands in topic_memory.sala: who
  // replied, who failed — and a failure marks the agent HUNG until
  // it is retried or its part is reassigned.
  const runRound = async (content: string) => {
    if (sending || !threadId) return
    const pausedNow = salaRef.current.paused || []
    const selected = [...new Set(participants)].filter((id) => !pausedNow.includes(id))
    const rawCoordinator: ProviderId | "none" = mode === "coordinated" ? (coordinatorId === "none" ? "openai" : coordinatorId) : coordinatorId
    const coordinator: ProviderId | "none" = rawCoordinator !== "none" && pausedNow.includes(rawCoordinator as ProviderId) ? "none" : rawCoordinator
    const activeIds = Array.from(new Set([...selected, ...(coordinator !== "none" ? [coordinator as ProviderId] : [])]))
    if (!activeIds.length) { setNotice(pausedNow.length ? "Todos los agentes están en pausa. Reanuda al menos uno para hablar con el equipo." : "Include at least one configured agent, or assign a coordinator."); return }
    if (activeIds.some((id) => !statuses[id]?.configured)) { setNotice("One or more selected agents are not configured. Remove them or add their API key in Settings → AGENTS — API KEYS."); return }
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content, time: timeLabel() }
    let finalMessages: ChatMessage[] = [...messages, userMessage]
    setMessages(finalMessages); setSending(true); setNotice("")
    setWorkingIds(activeIds)
    // The rolling transcript stays on this device. Create only the owner-scoped
    // topic shell first so server-side read permissions can be checked.
    const topicReady = await saveCloud(threadId, activeIds, [], topicNotes, mode, coordinator)
    const localOnly = !topicReady
    if (localOnly) {
      setCloudState("local")
      setNotice("LOCAL-ONLY TEST MODE: cloud topic storage is unavailable. This browser stores the transcript locally; localStorage is not encrypted. Use synthetic prompts only — no tax, client, payment or other sensitive data.")
    } else {
      setCloudState("local") // Topic shell is synced; live activity is persisted as the turn progresses.
    }
    let cloudWriteQueue: Promise<boolean> = Promise.resolve(true)
    const addEvent = async (summary: string, status: ChatMessage["eventStatus"], source: string, verified = false) => {
      const event: ChatMessage = { id: crypto.randomUUID(), role: "event", content: summary, time: timeLabel(), eventStatus: status, eventSource: source, eventVerified: verified }
      finalMessages = [...finalMessages, event]
      setMessages(finalMessages); saveLocal(threadId, finalMessages)
      // Serialize cloud writes so parallel specialists cannot overwrite a newer timeline.
      if (!localOnly) {
        cloudWriteQueue = cloudWriteQueue.then(() => saveCloud(threadId, activeIds, finalMessages, topicNotes, mode, coordinator))
        await cloudWriteQueue
      }
    }
    // §92: every agent in this turn receives the SAME small payload —
    // pinned brief + rolling summary + the new message — built once.
    const turnPayload = buildTurnPayload(content)
    const callAgent = (id: ProviderId, isCoord: boolean) => requestAgent(id, turnPayload, research && !localOnly, mode, isCoord, localOnly)
    await addEvent(localOnly ? "Cloud storage is unavailable. Starting a local-only test; the transcript will not be archived to the CRM." : "Topic storage is connected. Team activity is beginning in this shared conversation.", "info", "workspace", !localOnly)
    const failures: string[] = []
    const failedIds: ProviderId[] = []
    const repliedIds: ProviderId[] = []
    const roundReplies: Array<{ name: string; text: string }> = []
    const runOne = async (id: ProviderId) => {
      // §92: the provider call starts FIRST, in the same tick as every
      // other agent's — the "started" event is bookkeeping and never
      // delays a call, and no agent ever sees a sibling's reply to
      // this message before answering (parallel, not in sequence).
      const resultPromise = callAgent(id, coordinator !== "none" && id === coordinator)
      void resultPromise.catch(() => {}) // the rejection is handled at the await below; this only marks it attended from the start
      await addEvent(AGENT_NAMES[id] + " started working.", "started", AGENT_NAMES[id], true)
      try {
        const result = await resultPromise
        for (const activity of result.activity) await addEvent(activity.summary, "completed", activity.source, true)
        finalMessages = [...finalMessages, { id: crypto.randomUUID(), role: "assistant", content: result.reply, time: timeLabel(), agentId: id, ...(result.modelName ? { agentName: result.modelName } : {}) }]
        roundReplies.push({ name: result.modelName || AGENT_NAMES[id], text: result.reply }); repliedIds.push(id); bumpUsage(id); setUsageTick((tick) => tick + 1); setMessages(finalMessages); saveLocal(threadId, finalMessages)
        await addEvent(AGENT_NAMES[id] + " posted a response in this conversation.", "completed", AGENT_NAMES[id], true)
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Connection error"
        failures.push(AGENT_NAMES[id] + ": " + reason)
        failedIds.push(id)
        await addEvent(AGENT_NAMES[id] + " failed: " + reason, "failed", AGENT_NAMES[id], true)
      }
      setWorkingIds((current) => current.filter((item) => item !== id))
    }
    // §92: ONE round, all at once — coordinated and free modes alike.
    // There is no second coordinator pass and no per-message report:
    // the coordinator synthesizes only when Miguel explicitly asks
    // for a synthesis, or at the closing summary (§90).
    await Promise.all(activeIds.map((id) => runOne(id)))
    // §105 functional layer: the round's outcome becomes room state —
    // who replied, who failed, and the hung marks (a failed agent
    // stays marked until retried or reassigned; an agent that was
    // not called this round keeps its mark).
    const prevHung = salaRef.current.hung || []
    const nextHung = Array.from(new Set([...prevHung.filter((id) => !activeIds.includes(id)), ...failedIds]))
    updateSala({ lastTurnAt: new Date().toISOString(), lastReplied: repliedIds, lastFailed: failedIds, hung: nextHung })
    if (failedIds.length) setNotice(failedIds.map((id) => AGENT_NAMES[id]).join(", ") + " no respondió en su turno — quedó marcado como colgado en el panel de progreso. Reinténtalo o reasigna su parte.")
    // §92: the system folds this round into the rolling summary —
    // deterministically, with no extra agent call — and the thread
    // (the full record) is saved with it for the next turn.
    applyRolling(threadId, buildRollingSummary(rollingRef.current, content, roundReplies, failures))
    setMessages(finalMessages); saveLocal(threadId, finalMessages)
    if (!localOnly) await saveCloud(threadId, activeIds, finalMessages, topicNotes, mode, coordinator)
    const lastReply = [...finalMessages].reverse().find((message) => message.role === "assistant")
    if (lastReply) speak(lastReply.content)
    setWorkingIds([]); setResearch(false); setSending(false)
  }

  const send = async () => {
    const content = input.trim()
    if (!content || sending || !threadId) return
    setInput("")
    await runRound(content)
  }

  const newConversation = () => {
    const nextId = crypto.randomUUID()
    persistLocalThread(nextId, participants)
    setThreadId(nextId)
    setMessages([])
    setTopicNotes("")
    setSavedSummary("")
    closingRecordRef.current = null
    applyRolling(nextId, "")
    applySala(nextId, {})
    setCloudState("local")
    setNotice("")
    saveLocal(nextId, [])
    void saveCloud(nextId, participants, [], "", mode, coordinatorId)
  }

  const openConversation = (item: Conversation) => {
    setThreadId(item.id)
    setParticipants((item.participant_ids || []).filter((id): id is SpecialistId => AGENTS.some((agent) => agent.id === id)))
    setTopicNotes(typeof item.topic_memory?.notes === "string" ? item.topic_memory.notes : readLocalTopicNotes(item.id))
    setSavedSummary(typeof item.topic_memory?.summary === "string" ? item.topic_memory.summary : "")
    closingRecordRef.current = typeof item.topic_memory?.summary === "string" && item.topic_memory.summary
      ? { summary: item.topic_memory.summary, archivedAt: typeof item.topic_memory?.archivedAt === "string" ? item.topic_memory.archivedAt : "" }
      : null
    applyRolling(item.id, typeof item.topic_memory?.rollingSummary === "string" ? item.topic_memory.rollingSummary : readLocalRollingSummary(item.id))
    applySala(item.id, readSala(item.topic_memory?.sala) || readLocalSala(item.id))
    setMode(item.topic_memory?.mode === "free" ? "free" : "coordinated")
    setCoordinatorId(item.topic_memory?.coordinatorId === "none" ? "none" : (item.topic_memory?.coordinatorId as ProviderId) || "openai")
    persistLocalThread(item.id, (item.participant_ids || []).filter((id): id is SpecialistId => AGENTS.some((agent) => agent.id === id)))
    setMessages(item.messages || [])
    setCloudState("saved")
    setNotice("")
  }

  const statusText = !statusLoaded ? "Checking provider connections…" : statusError ? statusError : (mode === "coordinated" ? (AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " coordinates this topic.") : (coordinatorId === "none" ? "You direct this free conversation." : AGENT_NAMES[coordinatorId] + " coordinates the free conversation."))

  const renderParticipant = (agent: typeof AGENTS[number]) => {
    const ready = statuses[agent.id]?.configured === true
    const selected = participants.includes(agent.id)
    const quota = quotaFor(agent.id)
    return (
      <button key={agent.id} type="button" role="switch" aria-checked={selected}
        aria-label={"Include " + agent.name + " in this conversation"}
        disabled={!ready || sending || participantSaving} onClick={() => void toggleParticipant(agent.id)}
        className={"flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition " +
          (selected ? "text-white" : "border-white/[0.06] bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]") +
          (!ready || sending || participantSaving ? " cursor-not-allowed opacity-50" : "")}
        style={selected ? { borderColor: AGENT_COLORS[agent.id] + "73", background: "linear-gradient(135deg, " + AGENT_COLORS[agent.id] + "30, " + AGENT_COLORS[agent.id] + "12)" } : undefined}>
        <AgentAvatar id={agent.id} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold" style={{ color: AGENT_COLORS[agent.id] }}>{agent.name}</span>
          <span className="block truncate text-[11px] text-slate-400">{ready ? agent.description : agent.id === "antigravity" ? "Not connected · runs on the Gemini key — add it in Settings → AGENTS — API KEYS" : "Not connected · add provider key in Settings → AGENTS — API KEYS"}</span>
          <span className="mt-1 block">{renderQuotaLight(agent.id)}</span>
        </span>
        <span className={"flex shrink-0 items-center gap-1.5 text-[10px] font-semibold " + (quota.state === "needs-key" ? "text-amber-300" : quota.state === "exhausted" ? "text-rose-300" : selected ? "text-emerald-300" : "text-slate-500")}>
          <span className={"h-1.5 w-1.5 rounded-full " + (quota.state === "needs-key" ? "bg-amber-300" : quota.state === "exhausted" ? "bg-rose-400" : selected ? "bg-emerald-400" : "bg-slate-500")} />
          {quota.state === "needs-key" ? "Needs key" : quota.state === "exhausted" ? "Quota used" : selected ? "Active" : "Ready"}
        </span>
      </button>
    )
  }

  return (
    <div className="flex h-[100dvh] min-h-0 flex-col overflow-hidden text-slate-100" style={{ background: "linear-gradient(180deg, #0A2540 0%, #071A30 55%, #06182B 100%)" }}>
      <header className="flex min-h-[68px] shrink-0 items-center gap-3 border-b border-white/10 bg-[#0C2748]/80 px-3 py-2 sm:px-6">
        <a href="/" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10" aria-label="Back to Copiloto"><ArrowLeft size={22} /></a>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">Sala de Agentes</div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-300"><span className={"h-2 w-2 shrink-0 rounded-full " + (cloudState === "saved" ? "bg-emerald-400" : "bg-amber-300")} />{cloudState === "saved" ? "Session active · topic synced" : cloudState === "local" ? "Session active · local record" : "Connecting…"} · {participants.length} agent{participants.length === 1 ? "" : "s"} in this topic</div>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 lg:flex"><ShieldCheck size={14} className="text-emerald-400" /> Topic-scoped workspace</div>
        <div className="relative shrink-0">
          <button type="button" onClick={() => setTeamMenuOpen((value) => !value)} aria-haspopup="true" aria-expanded={teamMenuOpen} className="flex h-10 items-center gap-2 rounded-full border border-white/15 px-3.5 text-xs font-semibold text-slate-100 hover:bg-white/10"><Users size={15} /> <span className="hidden sm:inline">Team</span><ChevronDown size={13} className={teamMenuOpen ? "rotate-180 transition" : "transition"} /></button>
          {teamMenuOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] z-40 max-h-[72vh] w-[320px] overflow-y-auto rounded-2xl border border-white/15 bg-[#0C2748] p-2 shadow-2xl">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-slate-400">ALL AGENTS</span>
                <button type="button" onClick={() => setTeamMenuOpen(false)} className="rounded-md px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10">Close</button>
              </div>
              <p className="px-2 pb-2 text-[10px] leading-4 text-slate-400">Flip a switch to bring an agent into the room — several can be on at once. An agent appears here as available when its key is saved in Settings. Green light: ready. Red light: quota used up, with the time it can be used again.</p>
              <div className="space-y-1">
                {AGENTS.map((agent) => {
                  const ready = statuses[agent.id]?.configured === true
                  const selected = participants.includes(agent.id)
                  return (
                    <div key={agent.id} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5" style={selected ? { backgroundColor: AGENT_COLORS[agent.id] + "1f", boxShadow: "inset 0 0 0 1px " + AGENT_COLORS[agent.id] + "59" } : undefined}>
                      <AgentAvatar id={agent.id} size={34} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold" style={{ color: AGENT_COLORS[agent.id] }}>{agent.name}</span>
                        {renderQuotaLight(agent.id)}
                        <a href={AGENT_KEY_LINKS[agent.id]} target="_blank" rel="noreferrer" className="mt-0.5 block text-[11px] text-sky-300 underline decoration-dotted underline-offset-2">Get key ↗</a>
                      </span>
                      <button type="button" role="switch" aria-checked={selected} aria-label={"Include " + agent.name + " in this conversation"} disabled={!ready || sending || participantSaving} onClick={() => void toggleParticipant(agent.id)} className={"relative h-6 w-11 shrink-0 rounded-full transition " + (selected ? "bg-emerald-500" : "bg-slate-600") + (!ready || sending || participantSaving ? " cursor-not-allowed opacity-40" : "")}>
                        <span className={"absolute top-1 h-4 w-4 rounded-full bg-white " + (selected ? "left-6" : "left-1")} />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        <button type="button" onClick={() => { setAccessOpen((value) => !value); setRightOpen((value) => !value) }} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10" aria-label="Room settings and topic memory"><Settings size={21} /></button>
      </header>

      <main className="flex min-h-0 w-full flex-1">
        <aside className="hidden w-[292px] shrink-0 flex-col overflow-y-auto border-r border-slate-800 bg-[#0B2440] p-3 md:flex">
          <div className="mb-3 px-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[22px] font-bold tracking-tight text-white">Agentes</span>
              <span className="rounded-full bg-[#F5C518] px-3 py-1 text-[11px] font-bold text-[#0A2540]">Online</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-400">{participants.length} in this topic · {AGENTS.filter((agent) => statuses[agent.id]?.configured).length} connected</div>
          </div>
          <div className="mb-2 px-2 text-[10px] font-semibold tracking-[0.16em] text-slate-500">WORKING MODE</div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setMode("coordinated")} disabled={sending} className={"rounded-lg border px-2 py-2 text-xs " + (mode === "coordinated" ? "border-[#F5C518] bg-[#F5C518]/15 text-amber-200" : "border-slate-700 text-slate-400")}>Coordinator-led</button>
            <button type="button" onClick={() => setMode("free")} disabled={sending} className={"rounded-lg border px-2 py-2 text-xs " + (mode === "free" ? "border-[#F5C518] bg-[#F5C518]/15 text-amber-200" : "border-slate-700 text-slate-400")}>Free conversation</button>
          </div>
          <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] text-slate-500">ASSIGN COORDINATOR</label>
          <select value={coordinatorId} onChange={(event) => setCoordinatorId(event.target.value as ProviderId | "none")} disabled={sending} className="mb-3 w-full rounded-lg border border-slate-700 bg-[#0E2C4E] px-3 py-2 text-xs text-slate-200">
            {mode === "free" && <option value="none">No coordinator — I direct the team</option>}
            {Object.entries(AGENT_NAMES).map(([id, name]) => <option key={id} value={id} disabled={!statuses[id as ProviderId]?.configured}>{name}{statuses[id as ProviderId]?.configured ? "" : " · add API key in Settings"}</option>)}
          </select>
          <div className="mb-2 px-2 text-[10px] font-semibold tracking-[0.16em] text-slate-500">INCLUDE TEAM MEMBERS</div>
          <div className="space-y-1">{AGENTS.map(renderParticipant)}</div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-300"><ShieldCheck size={14} className="text-emerald-400" /> Memory isolation</div>
            <p className="text-[11px] leading-5 text-slate-500">Each provider receives this topic&apos;s pinned brief, its rolling summary and your new message — never the full transcript, and never other topics.</p>
          </div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300"><Wifi size={14} /> External research · next request</div>
            <p className="mb-2 text-[11px] leading-5 text-slate-500">Read-only GitHub, Vercel and Supabase lookups. Requires the server switch and a grant for each agent.</p>
            <button type="button" role="switch" aria-checked={research} disabled={sending || !services?.accessEnabled || !(services?.github.configured || services?.vercel.configured || services?.supabase.configured) || !hasReadGrant} onClick={() => setResearch((value) => !value)} className={"relative h-6 w-11 rounded-full " + (research ? "bg-emerald-700" : "bg-slate-700") + " disabled:opacity-40"} aria-label="Enable read-only external research"><span className={"absolute top-1 h-4 w-4 rounded-full bg-white " + (research ? "left-6" : "left-1")} /></button>
            <p className="mt-2 text-[10px] leading-4 text-slate-500">{services?.accessEnabled ? "Server access is enabled." : "Server access is off."} GitHub {services?.github.configured ? "ready" : "not configured"} · Vercel {services?.vercel.configured ? "ready" : "not configured"} · Supabase {services?.supabase.configured ? "ready" : "not configured"}.</p>
          </div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="mb-2 text-xs font-semibold text-slate-300">Per-agent read permissions</div>
            {renderToolPermissions()}
            <p className="mt-2 text-[10px] leading-4 text-slate-500">Read only. No writes, merges, deployments or database changes.</p>
          </div>
          <div className="mt-auto pt-3 text-[11px] leading-5 text-slate-600">Amani remains a separate Gateway relay and is not represented as a direct provider connection.</div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-white/[0.06] px-3 pb-1 pt-3 md:hidden">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold text-slate-300">{mode === "coordinated" ? AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " · Coordinator" : (coordinatorId === "none" ? "You · Team lead" : AGENT_NAMES[coordinatorId] + " · Coordinator")}</span>
              <button type="button" onClick={() => setAccessOpen((value) => !value)} className="rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-slate-200">{accessOpen ? "Close access" : "Access"}</button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-3 pt-1">
              {AGENTS.map((agent) => {
                const ready = statuses[agent.id]?.configured === true
                const selected = participants.includes(agent.id)
                const quota = quotaFor(agent.id)
                return (
                  <button key={agent.id} type="button" role="switch" aria-checked={selected}
                    aria-label={"Include " + agent.name + " in this conversation"}
                    disabled={!ready || sending || participantSaving} onClick={() => void toggleParticipant(agent.id)}
                    className={"flex w-[92px] shrink-0 flex-col items-center gap-1.5 rounded-[24px] px-2 py-3.5 text-center transition " + (!ready || sending || participantSaving ? "cursor-not-allowed opacity-45" : "")}
                    style={selected
                      ? { background: "linear-gradient(160deg, " + AGENT_COLORS[agent.id] + ", " + AGENT_COLORS[agent.id] + "B8)", boxShadow: "0 8px 20px " + AGENT_COLORS[agent.id] + "45" }
                      : { background: "rgba(255,255,255,0.045)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.09)" }}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/25 text-[15px] font-bold text-white" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.3)" }}>{agentInitials(agent.name)}</span>
                    <span className="w-full truncate text-[13px] font-bold text-white">{agent.name}</span>
                    <span className={"flex items-center gap-1 text-[9px] font-semibold " + (selected ? "text-white/90" : quota.state === "needs-key" ? "text-amber-300" : quota.state === "exhausted" ? "text-rose-300" : "text-slate-400")}>
                      <span className={"h-1.5 w-1.5 rounded-full " + (quota.state === "needs-key" ? "bg-amber-300" : quota.state === "exhausted" ? "bg-rose-400" : "bg-emerald-400")} />
                      {quota.state === "needs-key" ? "Needs key" : quota.state === "exhausted" ? "Quota used" : selected ? "In topic" : "Ready"}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          {accessOpen && <div className="space-y-3 border-b border-slate-800 bg-[#0C2748] p-3 md:hidden">
            <div className="rounded-xl border border-emerald-800/60 bg-[#0E2C4E] p-3">
              <div className="mb-1 text-xs font-semibold text-emerald-200">Connect your agents</div>
              <p className="mb-3 text-[11px] leading-5 text-slate-400">Add a missing provider key in CRM Settings → AGENTS — API KEYS. Keys stay private on the server; reopen this workspace to refresh connection status.</p>
              <div className="grid grid-cols-2 gap-2">
                {AGENTS.map((agent) => <div key={agent.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 px-2 py-2"><span className="text-xs text-slate-200">{agent.name}</span><span className={"text-[10px] " + (statuses[agent.id]?.configured ? "text-emerald-300" : "text-amber-300")}>{statuses[agent.id]?.configured ? "Connected" : "Needs key"}</span></div>)}
              </div>
              <p className="mt-3 text-[10px] leading-4 text-slate-500">Amani is a separate Gateway bridge, not a provider API key. It must be coordinated through the Gateway relay.</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
              <div className="mb-2 text-xs font-semibold text-slate-300">Working mode</div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setMode("coordinated")} disabled={sending} className={"rounded-lg border px-2 py-2 text-xs " + (mode === "coordinated" ? "border-[#F5C518] bg-[#F5C518]/15 text-amber-200" : "border-slate-700 text-slate-400")}>Coordinator-led</button>
                <button type="button" onClick={() => setMode("free")} disabled={sending} className={"rounded-lg border px-2 py-2 text-xs " + (mode === "free" ? "border-[#F5C518] bg-[#F5C518]/15 text-amber-200" : "border-slate-700 text-slate-400")}>Free conversation</button>
              </div>
              <label className="mb-1 mt-3 block text-[10px] font-semibold text-slate-500">ASSIGN COORDINATOR</label>
              <select value={coordinatorId} onChange={(event) => setCoordinatorId(event.target.value as ProviderId | "none")} disabled={sending} className="w-full rounded-lg border border-slate-700 bg-[#0A2038] px-3 py-2 text-xs text-slate-200">
                {mode === "free" && <option value="none">No coordinator — I direct the team</option>}
                {Object.entries(AGENT_NAMES).map(([id, name]) => <option key={id} value={id} disabled={!statuses[id as ProviderId]?.configured}>{name}{statuses[id as ProviderId]?.configured ? "" : " · add API key in Settings"}</option>)}
              </select>
              <label className="mb-1 mt-3 block text-[10px] font-semibold text-slate-500">MEMORY FOR THIS TOPIC ONLY</label>
              <textarea value={topicNotes} onChange={(event) => setTopicNotes(event.target.value.slice(0, 8000))} rows={4} placeholder="Notes and decisions for this topic only." className="w-full resize-y rounded-lg border border-slate-700 bg-[#0A2038] p-2 text-xs text-slate-200 outline-none" />
              <button type="button" onClick={() => threadId && void saveCloud(threadId, participants, messages, topicNotes, mode, coordinatorId)} disabled={!threadId || sending} className="mt-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300">Save topic settings</button>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300"><Wifi size={14} /> External research · next request</div>
              <p className="mb-2 text-[11px] leading-5 text-slate-500">Read-only lookups. Requires server access and a per-agent read grant.</p>
              <button type="button" role="switch" aria-checked={research} disabled={sending || !services?.accessEnabled || !(services?.github.configured || services?.vercel.configured || services?.supabase.configured) || !hasReadGrant} onClick={() => setResearch((value) => !value)} className={"relative h-6 w-11 rounded-full " + (research ? "bg-emerald-700" : "bg-slate-700") + " disabled:opacity-40"} aria-label="Enable read-only external research"><span className={"absolute top-1 h-4 w-4 rounded-full bg-white " + (research ? "left-6" : "left-1")} /></button>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
              <div className="mb-2 text-xs font-semibold text-slate-300">Per-agent read permissions</div>
              {renderToolPermissions()}
            </div>
          </div>}

          <div className="flex min-h-[64px] shrink-0 items-center gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl text-[#0A2540]" style={{ background: "linear-gradient(135deg, #FFC82E, #F5C518)" }}><Sparkles size={19} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold sm:text-[15px]">Team chat · Shared topic</h1>
                <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400">{mode === "coordinated" ? AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " coordinates" : (coordinatorId === "none" ? "Owner-directed" : AGENT_NAMES[coordinatorId] + " leads")}</span>
              </div>
              <p className="text-xs text-slate-500">{statusText}</p>
              <p className={"mt-1 text-[10px] " + (cloudState === "saved" ? "text-emerald-400" : cloudState === "local" ? "text-amber-300" : "text-slate-500")}>{cloudState === "saved" ? "Topic archive connected" : cloudState === "local" ? "Local-only / archive pending" : "Checking topic storage…"}</p>
            </div>
            <button type="button" onClick={() => void createRoom()} disabled={sending || summaryBusy} className="flex h-9 items-center gap-2 rounded-lg bg-[#F5C518] px-3 text-xs font-bold text-[#0B2A4A] hover:bg-[#FFD84D] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Crear sala con un clic"><Users size={14} /> <span className="hidden sm:inline">CREAR SALA</span></button>
            <button type="button" onClick={() => void startDebate()} disabled={sending || !threadId || !participants.length} className="flex h-9 items-center gap-2 rounded-lg border border-[#F5C518]/60 px-3 text-xs font-bold text-[#F5C518] hover:bg-[#F5C518]/10 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Iniciar debate: el mismo brief a todos los agentes a la vez"><Zap size={14} /> <span className="hidden sm:inline">INICIAR DEBATE</span></button>
            <button type="button" onClick={newConversation} className="flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:bg-slate-800"><Plus size={14} /> <span className="hidden sm:inline">New topic</span></button>
            <button type="button" onClick={() => setActivityOpen((v) => !v)} className="flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:bg-slate-800 xl:hidden" aria-label={activityOpen ? "Hide live activity" : "Show live activity"}><Activity size={14} /> <span className="hidden sm:inline">Activity</span></button>
            <button type="button" onClick={() => setRightOpen((v) => !v)} className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 lg:flex" aria-label={rightOpen ? "Hide history sidebar" : "Show history sidebar"}>{rightOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}</button>
          </div>


          <div className="shrink-0 px-3 pt-3 sm:px-6">
            <div className="mx-auto w-full max-w-[1400px] rounded-2xl p-4" style={{ background: "linear-gradient(135deg, #10355F, #0C2748)", borderLeft: "6px solid #F5C518", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)" }}>
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <Pin size={15} className="text-[#F5C518]" />
                <span className="text-[13px] font-bold uppercase tracking-[0.08em] text-[#F5C518]">Brief Común</span>
                <span className="rounded-full bg-[#F5C518] px-2 py-0.5 text-[10px] font-bold text-[#0A2540]">Fijo</span>
                <span className="ml-auto text-[10px] text-slate-400">{mode === "coordinated" ? AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " coordinates" : "Owner-directed"} · {participants.length} agent{participants.length === 1 ? "" : "s"} in this topic</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-100">{topicNotes.trim() ? topicNotes.trim() : "Standing brief pinned for this topic: every agent answers directly, in one parallel round — answer first, only the needed detail, no coordination ceremony. Add this topic's own notes and decisions from Access (phone) or Topic memory (desktop); they travel pinned with every message."}</p>
              <p className={"mt-1.5 text-[10px] " + (cloudState === "saved" ? "text-emerald-400" : "text-amber-300/90")}>{cloudState === "saved" ? "Topic archive connected — this brief and the rolling summary are saved with the topic." : "Local record — the brief still travels pinned with every message."}</p>
            </div>
          </div>
          {!activityOpen && (
            <div className="shrink-0 px-3 pt-3 sm:px-6 xl:hidden">
              <div className="mx-auto w-full max-w-[1400px] rounded-2xl border border-white/[0.06] bg-[#0B2440] p-3">
                {renderProgress()}
              </div>
            </div>
          )}
          {activityOpen && (
            <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#071A30] xl:hidden" role="dialog" aria-modal="true" aria-label="Actividad en vivo">
              <div className="flex shrink-0 items-center gap-2 border-b border-white/10 bg-[#0C2748] px-3 pb-2" style={{ paddingTop: "calc(env(safe-area-inset-top) + 8px)" }}>
                <button type="button" onClick={() => setActivityOpen(false)} className="flex h-10 shrink-0 items-center gap-1 rounded-full px-2 text-white hover:bg-white/10" aria-label="Volver a la Sala">
                  <ArrowLeft size={22} /> <span className="text-sm font-semibold">Volver</span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-bold text-white">{liveFocus ? "Actividad · " + AGENT_NAMES[liveFocus] : "Actividad en Vivo"}</div>
                  <div className="truncate text-[10px] text-slate-400">Toca otro avatar para cambiar de agente</div>
                </div>
                {liveFocus && <button type="button" onClick={() => setLiveFocus(null)} className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-slate-100 hover:bg-white/10">Ver todos</button>}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">{renderLiveActivity()}</div>
            </div>
          )}
          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
              <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
                {notice && <div className="mx-auto max-w-[1240px] 2xl:max-w-[1680px] rounded-xl border border-amber-700/40 bg-amber-950/30 p-3 text-sm text-amber-200">{notice}</div>}
                {historyLoading && <div className="mx-auto flex max-w-[1240px] 2xl:max-w-[1680px] items-center gap-2 text-xs text-slate-500"><Loader2 size={13} className="animate-spin" /> Loading topic history…</div>}
                {statusError && (statusError === "Sign in to the CRM to use provider agents." ? (
                  <form onSubmit={signInToWorkspace} className="mx-auto w-full max-w-[620px] rounded-2xl border border-emerald-800/70 bg-[#0E2C4E] p-5 shadow-xl sm:p-7">
                    <div className="mb-3 flex items-center gap-2 text-emerald-200"><ShieldCheck size={18} /><h2 className="text-base font-semibold">Sign in to Copiloto CRM</h2></div>
                    <p className="mb-5 text-sm leading-6 text-slate-400">Use your existing CRM account to connect the AI Team workspace. Your password is sent directly to the CRM authentication service and is never stored in this chat.</p>
                    <label htmlFor="ai-team-email" className="mb-1 block text-xs font-medium text-slate-300">CRM email</label>
                    <input id="ai-team-email" type="email" autoComplete="username" required value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} className="mb-3 min-h-12 w-full rounded-xl border border-slate-700 bg-[#081E33] px-3 text-base text-white outline-none focus:border-emerald-500" />
                    <label htmlFor="ai-team-password" className="mb-1 block text-xs font-medium text-slate-300">Password</label>
                    <input id="ai-team-password" type="password" autoComplete="current-password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} className="mb-3 min-h-12 w-full rounded-xl border border-slate-700 bg-[#081E33] px-3 text-base text-white outline-none focus:border-emerald-500" />
                    {loginError && <p role="alert" className="mb-3 text-sm text-rose-300">{loginError}</p>}
                    <button type="submit" disabled={loginBusy || !loginEmail.trim() || !loginPassword} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C518] px-4 text-sm font-bold text-[#0B2A4A] hover:bg-[#FFD84D] disabled:opacity-50">{loginBusy ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}{loginBusy ? "Signing in…" : "Sign in and connect agents"}</button>
                    {!crmCloudConfigured() && <p className="mt-3 text-xs text-amber-300">CRM authentication environment settings are missing in this Preview. An administrator must configure the public CRM URL and publishable key.</p>}
                  </form>
                ) : <div className="mx-auto max-w-[1240px] 2xl:max-w-[1680px] rounded-xl border border-amber-700/40 bg-amber-950/30 p-3 text-sm text-amber-200"><AlertCircle className="mr-2 inline" size={14} />{statusError}</div>)}
                
                {messages.length === 0 && (
                  <div className="mx-auto mt-10 max-w-[1080px] rounded-2xl border border-slate-800 bg-[#0E2C4E] p-6 sm:p-8">
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#14365E]"><Sparkles size={22} /></div>
                    <h2 className="text-xl font-semibold">One topic. One conversation. Coordinated agents.</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-400">Keep a normal one-to-one chat or bring selected specialists into this same thread. Every agent answers your message at the same time, in one pass — the coordinator synthesizes only when you ask, or for the closing summary. Each provider receives the pinned brief, the rolling summary and your new message; the full transcript is kept as the record and is never re-sent.</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <span className="rounded-full border border-emerald-800/60 px-2 py-1 text-[11px] text-emerald-200">{mode === "coordinated" ? AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " · Coordinator" : coordinatorId === "none" ? "Miguel · Directing" : AGENT_NAMES[coordinatorId] + " · Coordinator"}</span>
                      {selectedNames.map((name) => <span key={name} className="rounded-full border border-slate-700 px-2 py-1 text-[11px] text-slate-300">{name}</span>)}
                    </div>
                  </div>
                )}
                <div className="mx-auto grid w-full max-w-[1240px] grid-cols-1 gap-4 2xl:max-w-[1680px] lg:grid-cols-2">
                {messages.map((message) => {
                  if (message.role === "event") return (
                    <div key={message.id} className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 lg:col-span-2">
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">{message.eventSource || "Workspace activity"}</span>
                        <span className={"text-[10px] font-semibold " + (message.eventStatus === "failed" ? "text-rose-300" : message.eventStatus === "completed" ? "text-emerald-300" : "text-emerald-300")}>{message.eventStatus || "info"}{message.eventVerified ? " · confirmed" : ""}</span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-300 sm:text-xs sm:leading-5">{message.content}</p>
                      <div className="mt-1 text-right text-[10px] text-slate-600">{message.time}</div>
                    </div>
                  )
                  const label = message.role === "user" ? "You" : message.agentName || AGENT_NAMES[message.agentId || "openai"]
                  const agentColor = message.role === "assistant" ? AGENT_COLORS[message.agentId || "openai"] : undefined
                  return (
                    <div key={message.id} className={message.role === "user" ? "flex justify-end lg:col-span-2" : "flex items-start gap-2.5"}>
                      {message.role === "assistant" && (
                        <button type="button" onClick={() => { setLiveFocus(message.agentId || "openai"); setActivityOpen(true) }} className="shrink-0 rounded-full" aria-label={"Ver la actividad en vivo de " + (message.agentName || AGENT_NAMES[message.agentId || "openai"])} title="Actividad en vivo de este agente">
                          <AgentAvatar id={message.agentId || "openai"} size={34} />
                        </button>
                      )}
                      <div className={"min-w-0 rounded-[20px] px-4 py-3 " + (message.role === "user" ? "max-w-[88%] text-[#0B2A4A] lg:max-w-[60%]" : "max-w-[92%] flex-1 text-slate-100")}
                        style={message.role === "user"
                          ? { background: "linear-gradient(135deg, #FFD84D, #F5C518)" }
                          : { background: "linear-gradient(150deg, " + (agentColor || "#14365E") + "47, " + (agentColor || "#14365E") + "1A)", boxShadow: "inset 0 0 0 1px " + (agentColor || "#14365E") + "40" }}>
                        <div className="mb-1 flex items-baseline justify-between gap-3">
                          <span className="text-xs font-bold sm:text-[11px]" style={message.role === "user" ? { color: "#0B2A4A" } : { color: agentColor }}>{label}</span>
                          <span className={"shrink-0 text-[10px] " + (message.role === "user" ? "text-[#0B2A4A]/60" : "text-slate-400")}>{message.time}</span>
                        </div>
                        <div className={"break-words text-[15px] leading-6 sm:text-sm sm:leading-6 " + (message.role === "user" ? "font-medium" : "")}>{renderFormatted(message.content)}</div>
                      </div>
                      {message.role === "user" && <span aria-hidden="true" className="flex h-[34px] w-[34px] shrink-0 select-none items-center justify-center rounded-full text-[11px] font-bold text-[#0B2A4A]" style={{ background: "linear-gradient(135deg, #FFD84D, #F5C518)" }}>MG</span>}
                    </div>
                  )
                })}
                {sending && <div className="flex items-center gap-2 text-xs text-slate-400 lg:col-span-2"><Loader2 size={14} className="animate-spin" /> The team is answering — all at once, in one pass…</div>}
                </div>
              </div>

              <div className="border-t border-white/[0.06] bg-[#0B2440]/70 px-3 py-3 sm:px-6 sm:py-4">
                <div className="mx-auto w-full max-w-[1400px]">
                  <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                    <span className="text-[10px] font-semibold tracking-[0.14em] text-slate-500">CLOSE CONVERSATION</span>
                    <select value={summaryAgent} onChange={(event) => setSummaryAgentId(event.target.value as ProviderId)} disabled={sending || summaryBusy} className="rounded-lg border border-slate-700 bg-[#0E2C4E] px-2 py-1.5 text-[11px] text-slate-200" aria-label="Agent who writes the closing summary">
                      {AGENTS.filter((agent) => statuses[agent.id]?.configured).map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
                    </select>
                    <button type="button" onClick={() => void makeSummary()} disabled={!threadId || !messages.length || !summaryAgent || sending || summaryBusy} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"><FileText size={12} /> {summaryBusy ? "Writing summary…" : "Make summary"}</button>
                    {savedSummary && <span className="text-[10px] text-emerald-400">A closing summary is saved as this conversation&apos;s permanent record.</span>}
                    {!savedSummary && <span className="text-[10px] text-slate-600">The designated agent writes the summary — only the summary is kept as the record.</span>}
                  </div>
                  <div className="flex items-center gap-1.5 rounded-[30px] border-2 border-[#F5C518]/80 bg-[#0C2748] py-1.5 pl-1.5 pr-1.5 focus-within:border-[#F5C518]">
                    <button type="button" onClick={newConversation} aria-label="New topic" title="New topic" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#F5C518] hover:bg-white/10"><Plus size={22} /></button>
                    <button type="button" onClick={listening ? () => recognitionRef.current?.stop() : startVoice} disabled={sending} aria-label={listening ? "Stop voice input" : "Start voice input"} className={"relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full " + (listening ? "bg-[#F5C518] text-[#0B2A4A]" : "text-slate-300 hover:bg-white/10 hover:text-white") + " disabled:opacity-40"}>
                      {listening ? <MicOff size={19} /> : <Mic size={19} />}
                      {listening && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-sky-300 ring-2 ring-[#0C2748]" />}
                    </button>
                    <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send() } }} rows={1} placeholder="Escribe un mensaje para todos…" disabled={sending} className="max-h-40 min-h-11 flex-1 resize-y bg-transparent px-2 py-2.5 text-base text-white outline-none placeholder:text-slate-400 disabled:opacity-50" />
                    <button type="button" onClick={() => setVoiceReply((value) => !value)} className={"hidden h-10 w-10 shrink-0 items-center justify-center rounded-full sm:flex " + (voiceReply ? "bg-[#F5C518]/20 text-[#F5C518]" : "text-slate-500 hover:bg-white/10")} aria-label={voiceReply ? "Turn voice replies off" : "Turn voice replies on"}>{voiceReply ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
                    <button type="button" onClick={() => void send()} disabled={!input.trim() || sending || !threadId || (!participants.length && coordinatorId === "none" && mode === "free")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F5C518] text-[#0B2A4A] shadow-[0_4px_14px_rgba(245,197,24,0.35)] hover:bg-[#FFD84D] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send message to all agents">{sending ? <Loader2 size={19} className="animate-spin" /> : <Send size={19} />}</button>
                  </div>
                  <div className="mt-2 flex min-h-4 items-center justify-between gap-3 px-1 text-[10px] text-slate-500">
                    <span>{voiceError || (listening ? "Listening — speak now. Audio is not stored." : "Mic starts only when you tap it. The selected team replies in this topic.")}</span>
                    <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
                  </div>
                  <button type="button" onClick={() => setActivityOpen((value) => !value)} className="mt-1.5 w-full text-center text-[11px] font-semibold text-[#F5C518] xl:hidden">Toca un avatar para ver la actividad en vivo del agente</button>
                </div>
              </div>
            </div>

            {rightOpen && (
              <aside className="hidden w-[330px] shrink-0 flex-col border-l border-slate-800 bg-[#0B2440] p-4 lg:flex">
                <div className="mb-4 flex items-center justify-between"><span className="text-[10px] font-semibold tracking-[0.18em] text-slate-500">MEMORY FOR THIS TOPIC ONLY</span><Clock3 size={14} className="text-slate-500" /></div>
                <textarea value={topicNotes} onChange={(event) => setTopicNotes(event.target.value.slice(0, 8000))} rows={5} placeholder="Notes and decisions for this topic. Only included agents receive these notes." className="mb-3 w-full resize-y rounded-lg border border-slate-700 bg-[#0A2038] p-2 text-xs text-slate-200 outline-none" />
                <button type="button" onClick={() => threadId && void saveCloud(threadId, participants, messages, topicNotes, mode, coordinatorId)} disabled={!threadId || sending} className="mb-3 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300">Save topic memory</button>
                <div className="mb-4 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300"><ShieldCheck size={14} className="text-emerald-400" /> Memory status</div>
                  <p className="text-xs text-slate-400">{cloudState === "saved" ? "This topic is saved to your signed-in CRM account." : cloudState === "loading" ? "Checking account history…" : "The live transcript stays in this browser until the final report is archived to your CRM. Browser localStorage is not encrypted; cloud archiving requires the approved database migration."}</p>
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">{cloudState === "saved" ? <Check size={11} className="text-emerald-400" /> : <AlertCircle size={11} />} {cloudState === "saved" ? "Synced" : "Local fallback"}</div>
                </div>
                <div className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-slate-500">RECENT TOPICS</div>
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                  {history.length === 0 && <p className="py-3 text-xs text-slate-600">No cloud topics yet.</p>}
                  {history.map((item) => (
                    <button key={item.id} type="button" onClick={() => openConversation(item)} className={"w-full rounded-lg px-3 py-2 text-left hover:bg-slate-800 " + (threadId === item.id ? "bg-slate-800" : "")}>
                      <span className="block truncate text-xs text-slate-300">{item.title || "Conversation"}</span>
                      <span className="mt-1 block text-[10px] text-slate-600">{new Date(item.updated_at).toLocaleDateString()}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 border-t border-slate-800 pt-3 text-[10px] leading-5 text-slate-600">Only your authenticated account can read its saved topics. Each provider receives the pinned brief, the rolling summary and your new message — not the full transcript.</div>
              </aside>
            )}
            <aside className="hidden w-[330px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.06] bg-[#0B2440]/60 p-4 xl:flex">
              {renderLiveActivity()}
            </aside>
          </div>
        </section>
      </main>
    </div>
  )
}
