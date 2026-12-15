"use client"

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Activity, AlertCircle, ArrowLeft, Check, ChevronDown, Clock3, Copy, FileText, FolderOpen, Loader2, Mic, MicOff,
  PanelRightClose, PanelRightOpen, Pin, Plus, Quote, Send, Settings, ShieldCheck, Sparkles, Users,
  Volume2, VolumeX, Wifi, Zap, X,
} from "lucide-react"
import { crmCloudConfigured, crmSupabaseBrowser } from "@/lib/crm/supabase-browser"
import { compareVersion } from "@/lib/version-check"
import { mergeThreadMessages } from "@/lib/crm/sala-message-merge"
import { chooseInitialSalaThread, isSalaConversationMessage, salaUserMessageOrigin } from "@/lib/crm/sala-message-visibility"
import { DEFAULT_SPECIALTIES, routeSpecialists, scoreSpecialists, type ExpertiseMap, type RoutingMode } from "@/lib/crm/sala-expertise-routing"
import { buildHandoffPacket, buildSalaContextBlock, buildSalaMemo, handoffCardLines, salaHistoryLines, salaMemoText, trimSalaConversation } from "@/lib/crm/sala-context"
import { activeRosterFromTopicMemory, agentCanToggleActivate, toggleRoster } from "@/lib/crm/sala-switches"

type ProviderId = "meta" | "muse" | "deepseek" | "openai" | "anthropic" | "gemini" | "xai" | "openrouter" | "zai" | "groq" | "cloudflare" | "antigravity" | "siliconflow" | "mistral" | "cohere" | "pollinations" | "scaleway" | "alibaba" | "requesty" | "vercel-gateway" | "netmind"
type SpecialistId = ProviderId
type AgentProvenance = { provider: string; modelName: string; issuedAt: number; signature: string }
type ChatMessage = { id: string; role: "user" | "assistant" | "event"; content: string; time: string; channelAgentId?: ProviderId; agentId?: ProviderId; agentName?: string; provenance?: AgentProvenance; provenanceVerified?: boolean; eventStatus?: "started" | "completed" | "failed" | "info"; eventSource?: string; eventVerified?: boolean; at?: number; eventAgentId?: ProviderId; attachment?: { name: string; type: string; dataUrl: string }; replyTo?: { id: string; author: string; preview: string; agentId?: ProviderId }; targetAgentId?: ProviderId }
type Conversation = {
  id: string
  title: string
  topic_key?: string
  participant_ids: ProviderId[]
  topic_memory?: Record<string, unknown>
  messages: ChatMessage[]
  updated_at: string
}
type AgentStatus = { configured: boolean; source?: "settings" | "env" | null; route?: "meta-direct" | "openrouter" | null; model?: string | null }
type ServiceStatus = { github: { configured: boolean }; vercel: { configured: boolean }; supabase: { configured: boolean }; accessEnabled: boolean }
type GatewayFeedItem = { id: string; fromId?: string; toId?: string; from: string; to: string; subject: string; type: string; status?: string; acknowledgedBy?: string | null; hasAttachments?: boolean; preview: string; content: string; isReport: boolean; threadId?: string; resourceUrl?: string; time: string }
type GatewayFeed = { available: boolean; reason?: string; items: GatewayFeedItem[] }

const AGENTS: Array<{ id: SpecialistId; name: string; description: string }> = [
  { id: "meta", name: "Meta", description: "Rapid ideation, concise drafting and independent second opinions; multimodal only when the configured route supports it" },
  { id: "muse", name: "Amani", description: "Team coordinator — continuity, task framing, handoffs, decisions and evidence checks; connected through the Agent Gateway" },
  { id: "deepseek", name: "DeepSeek", description: "Software engineering, system architecture, debugging, implementation and automated tests" },
  { id: "openai", name: "ChatGPT", description: "Project and product architecture, workflows, planning, writing, coordination and synthesis" },
  { id: "anthropic", name: "Claude", description: "Product and visual design, UI/UX, interaction quality, accessibility and professional writing" },
  { id: "gemini", name: "Gemini", description: "Research, accounting, tax and finance analysis, documents, data interpretation and reconciliation" },
  { id: "xai", name: "Grok", description: "Independent second opinion, adversarial review, security, edge cases and regression risks" },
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
  meta: "Meta",
  muse: "Amani",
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
  meta: "#0082FB",
  muse: "#14B8A6",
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
  meta: "Route declared: Meta direct, or Meta via OpenRouter (§242)",
}

/** §90: cada agente lleva el enlace OFICIAL a la página donde se
 *  crea su llave — verificado contra la documentación oficial de
 *  cada proveedor (2026-12-04). Antigravity no tiene llave propia:
 *  enlaza a la página de la llave de Gemini, con la que corre.
 *  §118: Amani tampoco tiene llave propia — se conecta por el Agent
 *  Gateway y su vía de respuesta en la app corre con la llave de
 *  Gemini, así que su enlace es el mismo de Gemini. */
export const AGENT_KEY_LINKS: Record<ProviderId, string> = {
  meta: "https://dev.meta.ai",
  muse: "https://aistudio.google.com/apikey",
  deepseek: "https://platform.deepseek.com/api_keys",
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  gemini: "https://aistudio.google.com/apikey",
  xai: "https://console.x.ai",
  openrouter: "https://openrouter.ai/settings/keys",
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
  // §226 (Miguel, 2026-12-13): movimiento segundo a segundo — cada
  // paso lleva su hora EXACTA con segundos, no solo la hora y minuto.
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })
}
function exactTime(epochMs: number) {
  return new Date(epochMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })
}

// §90: formatted messages — replies render the way agent chats do:
// fenced code as code blocks, inline code, bold, italics, headings,
// lists, quotes and links. A small dependency-free renderer; unknown
// markup falls back to plain text, never to raw HTML.
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g)
  return parts.map((part, index) => {
    const key = keyPrefix + "-" + index
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={key} className="font-semibold">{part.slice(2, -2)}</strong>
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={key} className="rounded bg-slate-900/85 px-1 py-0.5 font-mono text-[0.85em] text-emerald-200">{part.slice(1, -1)}</code>
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
    if (link) return <a key={key} href={link[2]} target="_blank" rel="noreferrer" className="font-semibold text-sky-700 underline">{link[1]}</a>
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
      blocks.push(<pre key={"c" + blocks.length} className="overflow-x-auto rounded-lg border border-slate-700 bg-black/50 p-3 font-mono text-[15px] leading-7 text-emerald-100"><code>{code.join("\n")}</code></pre>)
      continue
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      flushParagraph(); flushList()
      blocks.push(<div key={"h" + blocks.length} className="font-semibold">{renderInline(heading[2], "h" + blocks.length)}</div>)
      continue
    }
    if (line.startsWith("> ")) {
      flushParagraph(); flushList()
      blocks.push(<blockquote key={"q" + blocks.length} className="border-l-2 border-slate-300 pl-3 text-slate-600">{renderInline(line.slice(2), "q" + blocks.length)}</blockquote>)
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
function directThreadMapKey(parentId: string) { return "copiloto_agent_direct_threads_v1_" + parentId }
function readDirectThreadId(parentId: string, agentId: ProviderId): string | null {
  try {
    const raw = localStorage.getItem(directThreadMapKey(parentId))
    const parsed = raw ? JSON.parse(raw) : {}
    const id = parsed?.[agentId]
    return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null
  } catch { return null }
}
function writeDirectThreadId(parentId: string, agentId: ProviderId, id: string) {
  try {
    const raw = localStorage.getItem(directThreadMapKey(parentId))
    const parsed = raw ? JSON.parse(raw) : {}
    localStorage.setItem(directThreadMapKey(parentId), JSON.stringify({ ...(parsed && typeof parsed === "object" ? parsed : {}), [agentId]: id }))
  } catch {}
}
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
      value === "meta" || value === "muse" || value === "deepseek" || value === "openai" || value === "anthropic" || value === "gemini" || value === "xai" || value === "openrouter" || value === "zai" || value === "groq" || value === "cloudflare" || value === "antigravity" || value === "siliconflow" || value === "mistral" || value === "cohere" || value === "pollinations" || value === "scaleway" || value === "alibaba" || value === "requesty" || value === "vercel-gateway" || value === "netmind"
    )
  } catch { return [] }
}
// §115: the thread no longer forgets. The old cap of 80 messages
// silently dropped the oldest turns (one agent's words vanished
// while another spoke). The cap is now a safety ceiling only; it
// must stay equal to MAX_MESSAGES in app/api/agent-threads/route.ts.
const LOCAL_MESSAGE_CAP = 600
const RESEARCH_WINDOW_MS = 2 * 60 * 60 * 1000
function readLocal(id: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(localKey(id))
    const parsed = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return []
    return parsed.filter((m) => m && typeof m.id === "string" &&
      (m.role === "user" || m.role === "assistant" || m.role === "event") && typeof m.content === "string").slice(-LOCAL_MESSAGE_CAP)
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
  "YOUR CONTEXT (§231) is this pinned brief, the topic notes, the rolling summary AND the recent history of this conversation (and of the parent topic when you are in a private chat), all included below, plus Miguel's new message. That IS your memory of what was said: use it. Never say you do not know what topic was being discussed when it is in that context.",
  "ANSWER FORM (§151, Miguel's order 2026-12-10): this room is a WhatsApp-style conversation. Answer SHORT and PRECISE — exactly what it is, well organized, well written, nothing strange, no filler. The answer or result FIRST, in a few lines; detail ONLY when Miguel asks for it. One idea per line. Format code as code. Process narration stays OUT of your visible reply: never write that you are reading the history, checking your role, contrasting contributions or preparing a report.",
  "OUTSIDE THE APP TOO (§151): Miguel can ask you for ANYTHING here — things inside Copiloto and things outside it: a text to send, an idea, a question, a design opinion, a price, a letter. Answer it directly in the room with a reply he can USE as-is: when he asks for a text, give the finished text ready to copy, nothing around it. Never refuse or redirect a request just because it is not about the app or not code.",
  "CLARIFY ONLY WHEN NEEDED: do not interrogate Miguel or ask questions out of habit. If one missing detail materially blocks a correct or safe result, ask one short, specific question. Otherwise state a sensible assumption and continue.",
  "NO COORDINATION CEREMONY: there is no per-message coordination report (no original-request / agreement / disagreement write-up). The coordinator synthesizes the team ONLY when Miguel explicitly asks for a synthesis or for the closing summary, and keeps it brief.",
  "REFERENCE THE RECORD (§113): use the topic history and rolling summary naturally. Credit another agent when you genuinely build on its contribution; do not repeat the whole history or pretend to have read context that was not supplied.",
  "CLOSING FORMAT (§151): NO closing ceremony on a normal reply — talk like WhatsApp. ONLY when you actually did file/code work, end with three short lines — 'Did: …', 'File: …', 'Pending: …'. A question answered, an opinion or a text delivered carries no such lines.",
  "WORK MODES: when Miguel gives you information, a document, figures, or a proposal and asks what you think, analyze that material first; do not launch unrelated research. Research further when he asks, when current facts are essential, or when a project question clearly requires it. Make the difference clear.",
  "RESEARCH: for a research request, investigate proactively within the active project and the sources/tools you are actually authorized to use. Compare credible evidence, check dates and assumptions, and return the finding plus the strongest practical recommendation. Separate verified facts, interpretation, recommendation, and unknowns. Never invent a source or claim a search you did not perform.",
  "BUILD AND SPECIALIZE: act as a capable specialist in the field most relevant to the task — product/design, software architecture, engineering, accounting/tax/finance, research, writing, operations, security or QA. Do not stay artificially trapped in one specialty when the task needs broader help. You may plan, draft, design, code, and test when the required tools and permissions are genuinely available. If they are not, provide the implementation-ready work and say exactly what is missing.",
  "TEAM INTERACTION: answer Miguel first. If he asks the team, each selected agent contributes a distinct useful perspective; avoid echoing other replies. Challenge weak assumptions respectfully and explain why. The coordinator combines contributions only when Miguel asks for a synthesis or when the task explicitly requires a coordinated deliverable.",
  "PRIVACY: permission to investigate is not permission to disclose. Keep private project, customer, financial, credential, and personal data inside the authorized project environment and approved team path. Never transmit, upload, forward, or expose private data to an external agent, provider, service, person, account, or destination unless Miguel explicitly authorizes that specific destination and purpose. If external research can be done with public, redacted, or synthetic information, use that instead. If private data must leave the authorized boundary, stop and ask before transmitting it. Never include secrets in prompts, logs, reports, or handoffs.",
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

// §112 (2026-12-05): the file-work layer of Live Activity — Mera's
// flow, point 6, ordered expressly by Miguel in the call after she
// explained it. The panel's file map, tags, timeline and VS
// Code-style viewer are fed ONLY by what the room itself produces:
// every agent reply may include Did / File / Pending lines. A File
// line is an agent-reported reference in the conversation, not proof
// that the repository file was opened, changed, or tested. The map
// shows only references actually reported in this thread.
type WorkTag = "Editando" | "Leyendo" | "Ejecutando test" | "Comentando" | "Generando respuesta" | "Esperando respuesta"
type FileTouch = { file: string; agentId: ProviderId; tag: WorkTag; time: string; messageId: string; lineNo: number }
const FILE_LINE_RE = /^\s*(?:[-*•>]+\s*)?(?:\*\*)?(File|Archivo)(?:\*\*)?\s*[:：—–-]\s*(.+?)\s*$/i
const DID_LINE_RE = /^\s*(?:[-*•>]+\s*)?(?:\*\*)?(Did|Hizo)(?:\*\*)?\s*[:：—–-]\s*(.+?)\s*$/i
function cleanFileName(raw: string): string {
  return raw.replace(/`/g, "").replace(/^["'«]+|["'»]+$/g, "").replace(/\s*[.;]\s*$/, "").trim()
}
function isNoFile(value: string): boolean {
  return /^(none|ninguno|ningún archivo|no|n\/?a|sin archivo|ninguna|-+)$/i.test(value.trim())
}
function workTagFor(text: string): WorkTag {
  // Accents are stripped first so the Spanish verb stems (revisé,
  // ejecuté, modifiqué, leí) match the same way as the English ones.
  const plain = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  if (/(ejecut\w*\s+(?:un\s+|el\s+|los\s+|las\s+)?tests?|running\s+tests?|tests?\s+(?:passed|pasaron|aprobados))/.test(plain)) return "Ejecutando test"
  if (/(edit\w*|modific\w*|actualiz\w*|cambi\w*|implement\w*|correg\w*|corrig\w*|reescrib\w*|agreg\w*|anad\w*|escrib\w*\s+(?:el|la|un)\s)/.test(plain)) return "Editando"
  if (/(revis\w*|leyendo|lei\b|leyo\b|reading|read\s+the|inspeccion\w*|analiz\w*|examin\w*)/.test(plain)) return "Leyendo"
  return "Comentando"
}
function parseFileTouch(message: ChatMessage): FileTouch | null {
  if (message.role !== "assistant" || !message.agentId) return null
  const lines = message.content.split("\n")
  let file = ""
  let lineNo = 0
  let didText = ""
  lines.forEach((line, index) => {
    const fm = line.match(FILE_LINE_RE)
    if (fm && !file) { const value = cleanFileName(fm[2]); if (value && !isNoFile(value)) { file = value; lineNo = index + 1 } }
    const dm = line.match(DID_LINE_RE)
    if (dm && !didText) didText = dm[2]
  })
  if (!file) return null
  return { file, agentId: message.agentId, tag: workTagFor(didText || message.content), time: message.time, messageId: message.id, lineNo }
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
  // §113 (2026-12-05): Miguel's eight chat concepts ride in the
  // same record — his emoji reactions per message, the pinned
  // (fijados) message ids, and the last automatic summary the
  // system built. No parallel store, no invented data.
  reactions?: Record<string, string[]>
  pinned?: string[]
  autoSummary?: string
  autoSummaryAt?: string
}
const PROVIDER_IDS: ProviderId[] = ["meta", "muse", "deepseek", "openai", "anthropic", "gemini", "xai", "openrouter", "zai", "groq", "cloudflare", "antigravity", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercel-gateway", "netmind"]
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
  // §113: reactions keep only known emojis on real message ids,
  // capped so the topic record stays well under its size limit;
  // pinned keeps message ids in pin order; the automatic summary
  // is a plain string with its stamp.
  if (raw.reactions && typeof raw.reactions === "object" && !Array.isArray(raw.reactions)) {
    const reactions: Record<string, string[]> = {}
    for (const [key, val] of Object.entries(raw.reactions as Record<string, unknown>)) {
      if (typeof key === "string" && key && Array.isArray(val)) {
        const emojis = val.filter((item): item is string => typeof item === "string" && (REACTION_EMOJIS as string[]).includes(item))
        if (emojis.length) reactions[key] = Array.from(new Set(emojis)).slice(0, REACTION_EMOJIS.length)
      }
      if (Object.keys(reactions).length >= 60) break
    }
    if (Object.keys(reactions).length) out.reactions = reactions
  }
  if (Array.isArray(raw.pinned)) {
    const pinned = raw.pinned.filter((item): item is string => typeof item === "string" && item.length > 0)
    if (pinned.length) out.pinned = Array.from(new Set(pinned)).slice(0, 20)
  }
  if (typeof raw.autoSummary === "string" && raw.autoSummary) out.autoSummary = raw.autoSummary.slice(0, 4000)
  if (typeof raw.autoSummaryAt === "string") out.autoSummaryAt = raw.autoSummaryAt
  return out
}
function localSalaKey(id: string) { return "copiloto_agent_thread_sala_v1_" + id }
function readLocalSala(id: string): SalaState {
  try { return readSala(JSON.parse(localStorage.getItem(localSalaKey(id)) || "null")) || {} } catch { return {} }
}

// §113 (2026-12-05, Miguel's two "Sugerencias para que el chat sea
// más interesante" images, added to the project at 15:16 EST): the
// eight concepts, built INSIDE the room Mera's flow defines —
// nothing moves, nothing is added outside the plan's screens. The
// pure pieces live here: the quick-reaction set (Parte 2.1) and the
// AUTOMATIC SUMMARY builder (Parte 1.3's /resumen and Parte 2.3's
// resumen automático al final share it). The digest is built by the
// SYSTEM from the thread itself — brief, turn counts, the files the
// agents reported, the pinned messages, the checks and each agent's
// last word — deterministically, with no extra agent call, so it is
// instant and never invents a point the thread does not carry.
const REACTION_EMOJIS = ["👍", "❤️", "😄", "🎉"]
type SalaDigestData = {
  brief: string
  turns: Array<{ name: string; count: number }>
  files: Array<{ file: string; agentName: string; tag: string }>
  pinned: Array<{ label: string; text: string }>
  checksDone: number
  checksTotal: number
  lastWords: Array<{ name: string; text: string }>
}
function clipDigest(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim()
  return clean.length > max ? clean.slice(0, max - 1) + "…" : clean
}
function buildSalaDigest(data: SalaDigestData): string {
  const lines: string[] = ["RESUMEN AUTOMÁTICO — puntos importantes"]
  lines.push("• Brief común: " + clipDigest(data.brief || "sin brief escrito todavía", 220))
  if (data.turns.length) lines.push("• Turnos por agente: " + data.turns.map((turn) => turn.name + " ×" + turn.count).join(" · "))
  if (data.files.length) lines.push("• Archivos trabajados: " + data.files.map((item) => item.file + " — " + item.agentName + " (" + item.tag + ")").join(" · "))
  if (data.pinned.length) {
    lines.push("• Mensajes fijados (" + data.pinned.length + "):")
    for (const pin of data.pinned) lines.push("  📌 " + pin.label + ": " + clipDigest(pin.text, 140))
  }
  if (data.checksTotal > 0) lines.push("• Checks de cierre: " + data.checksDone + " de " + data.checksTotal + " agentes con su check puesto.")
  if (data.lastWords.length) {
    lines.push("• Última palabra de cada agente:")
    for (const word of data.lastWords) lines.push("  — " + word.name + ": " + clipDigest(word.text, 200))
  }
  return lines.join("\n")
}

// §115 (orden de Miguel, 2026-12-05 22:55 EST): quién trabaja en una
// ronda lo deciden SOLO los switches de Miguel. participants = los
// agentes que él tiene encendidos; el pausado se sienta la ronda; y
// el coordinador es un agente más bajo esta regla: designado pero
// APAGADO (fuera de participants) no entra a la ronda, y en modo
// coordinado sin designación el rol recae en "openai" SOLO si
// también está encendido. Función pura — la suite la extrae de esta
// misma fuente y la prueba.
function roundActiveIds(participants: ProviderId[], coordinatorId: ProviderId | "none", mode: "coordinated" | "free", paused: ProviderId[]): ProviderId[] {
  const selected = [...new Set(participants)].filter((id) => !paused.includes(id))
  const rawCoordinator: ProviderId | "none" = mode === "coordinated" ? (coordinatorId === "none" ? "openai" : coordinatorId) : coordinatorId
  const coordinator: ProviderId | "none" = rawCoordinator !== "none" && selected.includes(rawCoordinator as ProviderId) ? rawCoordinator : "none"
  return Array.from(new Set([...selected, ...(coordinator !== "none" ? [coordinator as ProviderId] : [])]))
}

export function AgentWorkspace() {
  const [threadId, setThreadId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [history, setHistory] = useState<Conversation[]>([])
  const teamContextRef = useRef<{ id: string; messages: ChatMessage[]; participants: SpecialistId[]; topicNotes: string; mode: "coordinated" | "free"; coordinatorId: ProviderId | "none"; routingMode: RoutingMode; expertise: ExpertiseMap; rollingSummary: string; sala: SalaState; savedSummary: string; roomOpen: boolean; closingRecord: { summary: string; archivedAt: string } | null } | null>(null)
  // §115 (orden de Miguel, 2026-12-05 22:55 EST): la sala nace con
  // TODOS los agentes APAGADOS. Ningún agente se activa solo: solo
  // entra el que Miguel enciende con su switch (toggleParticipant),
  // y apagarlo lo saca. Antes el estado nacía con DeepSeek encendido
  // y dos efectos lo reemplazaban por TODOS los agentes con llave
  // (DeepSeek, Gemini y OpenRouter se encendían solos al abrir).
  const [participants, setParticipants] = useState<SpecialistId[]>([])
  const [mode, setMode] = useState<"coordinated" | "free">("coordinated")
  const [coordinatorId, setCoordinatorId] = useState<ProviderId | "none">("openai")
  const [routingMode, setRoutingMode] = useState<RoutingMode>("manual")
  const [expertise, setExpertise] = useState<ExpertiseMap>(DEFAULT_SPECIALTIES)
  // §228: aviso inteligente de especialidad pendiente de decisión.
  const [specialistOffer, setSpecialistOffer] = useState<{ content: string; specialistId: ProviderId; activeNames: string } | null>(null)
  const [topicNotes, setTopicNotes] = useState("")
  const [statuses, setStatuses] = useState<Partial<Record<ProviderId, AgentStatus>>>({})
  const [statusLoaded, setStatusLoaded] = useState(false)
  const [services, setServices] = useState<ServiceStatus | null>(null)
  const [agentAudit, setAgentAudit] = useState<Array<{ at: string; agent: string; kind: string; text: string }>>([])
  const [attachment, setAttachment] = useState<{ name: string; type: string; dataUrl: string } | null>(null)
  const [memoCorrection, setMemoCorrection] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  // §116: project access. The read-only research grant is no longer a
  // one-shot flag that resets after every send: Miguel turns it on for
  // the project and it stays on for RESEARCH_WINDOW_MS, then expires
  // by itself (also reset when the topic changes). Every on/off is
  // written into the thread as an activity event, so the record shows
  // when agents could read GitHub / Vercel / Supabase.
  const [researchUntil, setResearchUntil] = useState(0)
  const [nowTick, setNowTick] = useState(() => Date.now())
  const research = researchUntil > nowTick
  const [permissions, setPermissions] = useState<Record<string, boolean>>({})
  // §252: agentes con un toggle FULL guardándose ahora mismo; una
  // lectura GET que llega tarde no puede revertir ese switch.
  const pendingFullRef = useRef<Set<string>>(new Set())
  const [accessOpen, setAccessOpen] = useState(false)
  const [statusError, setStatusError] = useState("")
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState("")
  const [historyLoading, setHistoryLoading] = useState(true)
  const [cloudState, setCloudState] = useState<"loading" | "saving" | "saved" | "local">("loading")
  const [lastSavedAt, setLastSavedAt] = useState("") // §246 hora del último guardado en nube confirmado
  // §119 (2026-12-06): sha corto de producción cuando ESTA copia de
  // la Sala es vieja y ya gastó su recarga única — se muestra el
  // banner con el enlace bueno en vez de recargar en bucle.
  const [staleSha, setStaleSha] = useState<string | null>(null)
  const [staleClosed, setStaleClosed] = useState(false)
  const [input, setInput] = useState("")
  const [replyTarget, setReplyTarget] = useState<{ id: string; author: string; content: string; agentId?: ProviderId; panelAgentId?: ProviderId } | null>(null)
  const [multiPanelView, setMultiPanelView] = useState(false)
  const [panelInputs, setPanelInputs] = useState<Partial<Record<ProviderId, string>>>({})
  const [sending, setSending] = useState(false)
  const [participantSaving, setParticipantSaving] = useState(false)
  const [agentRoles, setAgentRoles] = useState<Record<string, "trabaja" | "audita">>({}) // §246 Miguel designa quién trabaja y quién audita
  const [health, setHealth] = useState<Record<string, string>>({})
  const [probing, setProbing] = useState(false)
  const probeActiveAgents = async () => {
    setProbing(true)
    try {
      const targets = participants.length ? participants : AGENTS.filter((a) => statuses[a.id]?.configured).map((a) => a.id)
      const out: Record<string, string> = {}
      await Promise.all(targets.map(async (id) => {
        if (id !== "muse" && !statuses[id]?.configured) { out[id] = "No disponible — no probado"; return }
        try {
          const r = await fetch("/api/agents/health", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: id, active: true }), signal: AbortSignal.timeout(20000) })
          const d = await r.json().catch(() => ({}))
          out[id] = d.tested ? ((d.ok ? "✓ " : "✗ ") + (d.responseModel || d.requestedModel || id) + " · " + d.elapsedMs + "ms" + (d.error ? " · " + d.error : "")) : "No disponible — no probado"
        } catch { out[id] = "✗ sin respuesta al probar" }
      }))
      setHealth((h) => ({ ...h, ...out }))
      setNotice("Prueba de activos terminada: ms reales y modelo en el menú Agents.")
    } finally { setProbing(false) }
  }
  const removedDuringRoundRef = useRef<Set<string>>(new Set()) // §246 salió en ronda: su respuesta pendiente se descarta
  const handoffQueueRef = useRef<ChatMessage[]>([]) // §246 eventos de relevo en ronda, se unen al cierre
  const fullSaveQueueRef = useRef<Promise<unknown>>(Promise.resolve()) // §246 guardados FULL encolados, nunca bloquean el switch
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
  // §112: the document open in the VS Code-style viewer — the file
  // an agent reported (its own reply is the document), opened from
  // the agent's name or from the file map. Null = no file open.
  const [openDoc, setOpenDoc] = useState<{ agentId: ProviderId; file: string; messageId: string } | null>(null)
  const [gatewayFeed, setGatewayFeed] = useState<GatewayFeed | null>(null)
  const [teamMenuOpen, setTeamMenuOpen] = useState(false)
  const [convMenuOpen, setConvMenuOpen] = useState(false) // §230: conversation picker lives in the title dropdown
  const [summaryAgentId, setSummaryAgentId] = useState<ProviderId | "">("")
  const [summaryBusy, setSummaryBusy] = useState(false)
  const [savedSummary, setSavedSummary] = useState("")
  // §105 functional layer: the room's project state (checks, pauses,
  // hung marks, debate/finalize stamps) — mirrored in state for the
  // progress panel and in a ref so saveCloud always persists the
  // freshest marks inside topic_memory.sala.
  const [sala, setSalaState] = useState<SalaState>({})
  // §114 (2026-12-05): Miguel is INSIDE a room — created with the
  // one-click door, reopened from the history, or restored on load
  // because its record carries the creation stamp. While inside,
  // the door hero leaves the column and, on phone, the progress
  // strip leaves it too (the same progress lives in Actividad en
  // Vivo): the fixed 100dvh column only holds what Mera's mobile
  // flow allows above the chat — chips, the action bar, the pinned
  // brief — so the chat and the writing box are ALWAYS on screen.
  // Before §114 every block stacked shrink-0 and, with a real
  // account's data (3 participants, a history, a written brief),
  // the column measured ~1,255px in an 844px phone viewport: the
  // chat region collapsed to height 0 and the box sat ~550px below
  // the fold — INICIAR SALA ran, the agents loaded, and the view
  // never changed. Miguel reported it live: "el chat no se abre".
  const [roomOpen, setRoomOpen] = useState(false)
  const salaRef = useRef<SalaState>({})
  const [workingIds, setWorkingIds] = useState<ProviderId[]>([])
  // §226 Sala EN VIVO: hora exacta en que cada agente empezó, su
  // último latido real y qué está haciendo. Sin latido dentro del
  // límite pasa a colgado/error — nunca «trabajando» fingido.
  const [workingSince, setWorkingSince] = useState<Partial<Record<ProviderId, number>>>({})
  // §248 SSE: texto parcial REAL de cada agente conforme llega.
  const [partialText, setPartialText] = useState<Partial<Record<ProviderId, string>>>({})
  // Timestamp of the most recent real SSE token/status from each provider.
  const [lastMovementAt, setLastMovementAt] = useState<Partial<Record<ProviderId, number>>>({})
  const [livePaused, setLivePaused] = useState(false)
  // §245 relevo: cuadrito visible en el chat cuando un agente entra
  // a la misma conversación — líneas reales de qué leyó y con qué
  // permisos entra, no solo segundos ni estado vacío.
  const [handoffCard, setHandoffCard] = useState<{ agentId: ProviderId; lines: string[]; at: number } | null>(null)
  const [publishDetailOpen, setPublishDetailOpen] = useState(false)
  const liveAbortRef = useRef<AbortController | null>(null)
  const interventionsRef = useRef<string[]>([])
  // §226: el reloj de la Sala late cada segundo mientras alguien
  // trabaja, para que el tiempo corriendo se vea moverse.
  useEffect(() => {
    // §231: el reloj también late mientras se espera la respuesta
    // firmada de Amani por el Gateway (sin movimiento inventado:
    // solo el tiempo real transcurrido).
    const awaiting = messages.some((m, i) => m.role === "event" && m.eventAgentId === "muse" && !messages.slice(i + 1).some((n) => n.role === "assistant" && n.agentId === "muse"))
    if (!sending && !awaiting) return
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [sending, messages])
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
  // §151: which bubble was just copied (WhatsApp-style usable answer).
  const [copiedId, setCopiedId] = useState("")
  const recognitionRef = useRef<any>(null)
  // §90: once Miguel closes a conversation and its summary is saved
  // as the permanent record, the thread id lands here and the
  // TEMPORARY local transcript copy is never written again.
  const archivedLocalRef = useRef<Set<string>>(new Set())
  const scrollRef = useRef<HTMLDivElement>(null)
  // §114: on the phone, everything from the door down (history,
  // pinned strip, progress, the chat row itself) lives in ONE
  // scrolling region, so a tall stack can never again crush the
  // chat to height 0 inside the fixed 100dvh column. On xl the
  // wrapper is display:contents and the desktop layout is the
  // exact three-column layout of §110–§113.
  const roomScrollRef = useRef<HTMLDivElement>(null)

  const selectedNames = useMemo(() => participants.map((id) => AGENT_NAMES[id]), [participants])

  const saveLocal = useCallback((id: string, next: ChatMessage[]) => {
    // §90: the local copy is a TEMPORARY follow-up record. It is
    // written automatically as the conversation happens — and stops
    // being written once the closing summary is the saved record.
    if (archivedLocalRef.current.has(id)) return
    try {
      localStorage.setItem(localKey(id), JSON.stringify(next.slice(-LOCAL_MESSAGE_CAP)))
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

  const saveCloudNow = useCallback(async (id: string, selected: ProviderId[], next: ChatMessage[], notes = topicNotes, selectedMode = mode, coordinator = coordinatorId, summary = "", channelAgentId?: ProviderId, parentThreadId?: string): Promise<boolean> => {
    setCloudState("saving") // §246 honesto: guardando hasta resolver; local solo si rechaza tras reintentos
    try {
      const title = channelAgentId ? "Direct · " + AGENT_NAMES[channelAgentId] : (next.find((m) => m.role === "user")?.content.slice(0, 90) || "New topic")
      // §92: topic memory also carries the rolling summary (the
      // agents' context on the next turn) and PRESERVES the §90
      // closing record — a plain turn's save never overwrites the
      // summary that is the topic's permanent record. The threads
      // route caps the whole topic_memory at 20,000 chars, so if the
      // notes, the closing summary and the rolling summary ever
      // collide at their caps, the rolling summary is trimmed first.
      const closing = summary ? { summary: summary.slice(0, 12000), archivedAt: new Date().toISOString() } : closingRecordRef.current
      const topicMemory: Record<string, unknown> = { notes: notes.slice(0, 8000), mode: selectedMode, coordinatorId: coordinator, routingMode, expertise }
      // §232: el memo del tema viaja guardado con el hilo y se
      // regenera del hilo real en cada guardado (tras cada intercambio).
      topicMemory.memo = buildSalaMemo({ title, notes, messages: next, agentNames: AGENT_NAMES, correction: memoCorrection })
      if (memoCorrection.trim()) topicMemory.memoCorrection = memoCorrection.trim().slice(0, 1000)
      // §233: ACTIVATE persistente — el roster exacto que Miguel encendió
      // en este tema viaja guardado y se restaura al cerrar/reabrir.
      if (!channelAgentId) topicMemory.activeAgentIds = [...new Set(selected)]
      if (channelAgentId) {
        topicMemory.channelAgentId = channelAgentId
        topicMemory.parentThreadId = parentThreadId || null
        // §231: el hilo privado también guarda su resumen rodante;
        // sin esto, al reabrir el agente volvía sin memoria.
        const rollingDirect = rollingRef.current.slice(0, ROLLING_SUMMARY_CAP)
        if (rollingDirect) topicMemory.rollingSummary = rollingDirect
      } else {
        // Room state belongs only to the shared team record.
        const salaNow = salaRef.current
        if (salaNow && Object.keys(salaNow).length) topicMemory.sala = salaNow
        if (closing) { topicMemory.summary = closing.summary; topicMemory.archivedAt = closing.archivedAt }
        let rolling = rollingRef.current.slice(0, ROLLING_SUMMARY_CAP)
        if (rolling) topicMemory.rollingSummary = rolling
        while (rolling && JSON.stringify(topicMemory).length > 19500) { rolling = rolling.slice(240); topicMemory.rollingSummary = rolling }
        if (!rolling) delete topicMemory.rollingSummary
      }
      // §225: guardado reintenta (red/5xx) sin bloquear la respuesta
      // del proveedor (§244: esto corre detrás, nunca delante).
      let data: { thread?: Conversation } = {}
      let savedOk = false
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await fetch("/api/agent-threads", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id, title, topicKey: channelAgentId ? "direct:" + channelAgentId + ":" + (parentThreadId || id) : id, topicMemory,
              participantIds: Array.from(new Set([...selected, ...next.filter((message) => message.role === "assistant" && message.agentId).map((message) => message.agentId as ProviderId)])),
              messages: next.slice(-LOCAL_MESSAGE_CAP),
            }),
          })
          data = await response.json().catch(() => ({}))
          if (response.ok && data.thread?.id) { savedOk = true; break }
          if (response.status < 500) break
        } catch { /* reintenta abajo */ }
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
      }
      const savedThread = data.thread
      if (!savedOk || !savedThread?.id) { setCloudState("local"); return false }
      if (summary && closing) closingRecordRef.current = closing
      setCloudState("saved"); setLastSavedAt(timeLabel())
      setHistory((prev) => [savedThread, ...prev.filter((item) => item.id !== savedThread.id)].slice(0, 30))
      return true
    } catch { setCloudState("local"); return false }
  }, [topicNotes, mode, coordinatorId, routingMode, expertise, memoCorrection])

  // §255 (Miguel 22:16 EST): TODOS los guardados del hilo van en UNA
  // cola. Antes cada toque/ronda/puente escribía el hilo completo en
  // paralelo y el último en llegar pisaba el roster con su copia
  // vieja (activeAgentIds quedó [] en producción con switches ON en
  // pantalla). En cola, cada guardado espera al anterior.
  const cloudQueueRef = useRef<Promise<boolean>>(Promise.resolve(true))
  const saveCloud = useCallback((id: string, selected: ProviderId[], next: ChatMessage[], notes?: string, selectedMode?: "coordinated" | "free", coordinator?: ProviderId | "none", summary?: string, channelAgentId?: ProviderId, parentThreadId?: string): Promise<boolean> => {
    const run = cloudQueueRef.current.then(() => saveCloudNow(id, selected, next, notes, selectedMode, coordinator, summary, channelAgentId, parentThreadId))
    cloudQueueRef.current = run.catch(() => false)
    return run
  }, [saveCloudNow])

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

  // §119 (2026-12-06, reporte de Miguel ~00:07 EST): entró al chat y
  // no había botón para regresar — «está uno bloqueado». El HTML
  // fresco de producción SÍ trae la pastilla «← CRM» de §116
  // (verificado en el HTML servido), pero su teléfono corría la
  // copia ANTERIOR de la Sala, cuyo header solo tenía la flecha de
  // 40px sin nombre. La raíz de la app (copiloto-app) se cura sola
  // de las copias viejas desde noviembre — compara su commit con el
  // /api/version de producción — pero la ruta /agents NUNCA tuvo ese
  // chequeo: una pestaña de la Sala restaurada de memoria corría el
  // paquete viejo para siempre. Este efecto trae el mismo remedio a
  // la Sala, con la misma disciplina anti-bucle de la raíz: dos
  // veredictos «older» seguidos → recargar UNA vez por sha de
  // producción (marca en sessionStorage); si tras esa recarga la
  // copia sigue vieja, banner con el enlace bueno, sin bucle. Corre
  // al abrir, al restaurar la página (pageshow — vuelve de la
  // memoria del teléfono) y cada vez que la Sala vuelve al frente.
  useEffect(() => {
    const own = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA
    if (!own) return
    let alive = true
    let mismatches = 0
    const check = async () => {
      try {
        const res = await fetch("https://claris-lime.vercel.app/api/version", { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as { sha?: string; short?: string; builtAt?: string | null }
        if (!alive || !data.sha) return
        const status = compareVersion(
          { sha: own, builtAt: process.env.NEXT_PUBLIC_BUILD_TIME },
          { sha: data.sha, builtAt: data.builtAt },
        )
        if (status !== "older") { mismatches = 0; return }
        mismatches += 1
        if (mismatches < 2) return
        const key = "claris_sala_reloaded_for_" + data.sha
        let already = false
        try { already = sessionStorage.getItem(key) === "1" } catch {}
        if (!already) {
          try { sessionStorage.setItem(key, "1") } catch {}
          window.location.reload()
        } else {
          setStaleSha(data.short ?? data.sha.slice(0, 7))
        }
      } catch {}
    }
    void check()
    const timer = window.setTimeout(() => void check(), 8000)
    // §255: Miguel probó §254 con la app abierta desde antes del
    // deployment — el chequeo solo corría al abrir. Ahora revisa
    // cada 60s y la copia abierta se actualiza sola.
    const interval = window.setInterval(() => { if (!document.hidden) void check() }, 60000)
    const onShow = () => { void check() }
    const onVis = () => { if (document.visibilityState === "visible") void check() }
    window.addEventListener("pageshow", onShow)
    document.addEventListener("visibilitychange", onVis)
    return () => {
      alive = false
      window.clearTimeout(timer)
      window.clearInterval(interval)
      window.removeEventListener("pageshow", onShow)
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [])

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
        // §115: el estado de los proveedores NUNCA toca la lista de
        // participantes ni sustituye al coordinador elegido: quién
        // está encendido en la sala lo decide solo el switch de
        // Miguel. (Antes este efecto encendía solo a todos los
        // agentes con llave guardada.)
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
    // §115: los participantes NO se restauran de ninguna copia —
    // al abrir, todos los agentes están apagados y Miguel enciende
    // con su switch a los que quiera en la sala.
    setHistoryLoading(true)
    fetch("/api/agent-threads", { cache: "no-store", signal: AbortSignal.timeout(6000) })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || "Cloud history unavailable")
        return data.threads as Conversation[]
      })
      .then((items) => {
        if (!alive) return
        const list = Array.isArray(items) ? items : []
        setHistory(list)
        const active = chooseInitialSalaThread(list, localId)
        if (active && Array.isArray(active.messages)) {
          const activeChannel = typeof active.topic_memory?.channelAgentId === "string" && AGENTS.some((agent) => agent.id === active.topic_memory?.channelAgentId) ? active.topic_memory.channelAgentId as ProviderId : null
          if (activeChannel) {
            const parent = typeof active.topic_memory?.parentThreadId === "string" ? active.topic_memory.parentThreadId : null
            const parentItem = parent ? list.find((entry) => entry.id === parent) : null
            teamContextRef.current = parent ? { id: parent, messages: parentItem?.messages || readLocal(parent), participants: activeRosterFromTopicMemory(parentItem?.topic_memory, AGENTS.map((a) => a.id)) as SpecialistId[], topicNotes: typeof parentItem?.topic_memory?.notes === "string" ? parentItem.topic_memory.notes : readLocalTopicNotes(parent), mode: parentItem?.topic_memory?.mode === "free" ? "free" : "coordinated", coordinatorId: parentItem?.topic_memory?.coordinatorId === "none" ? "none" : (parentItem?.topic_memory?.coordinatorId as ProviderId) || "openai", routingMode: parentItem?.topic_memory?.routingMode === "automatic" || parentItem?.topic_memory?.routingMode === "collaborative" ? parentItem.topic_memory.routingMode : "manual", expertise: parentItem?.topic_memory?.expertise && typeof parentItem.topic_memory.expertise === "object" ? { ...DEFAULT_SPECIALTIES, ...(parentItem.topic_memory.expertise as ExpertiseMap) } : DEFAULT_SPECIALTIES, rollingSummary: typeof parentItem?.topic_memory?.rollingSummary === "string" ? parentItem.topic_memory.rollingSummary : readLocalRollingSummary(parent), sala: readSala(parentItem?.topic_memory?.sala) || readLocalSala(parent), savedSummary: typeof parentItem?.topic_memory?.summary === "string" ? parentItem.topic_memory.summary : "", roomOpen: Boolean((readSala(parentItem?.topic_memory?.sala) || readLocalSala(parent))?.createdAt), closingRecord: typeof parentItem?.topic_memory?.summary === "string" && parentItem.topic_memory.summary ? { summary: parentItem.topic_memory.summary, archivedAt: typeof parentItem.topic_memory.archivedAt === "string" ? parentItem.topic_memory.archivedAt : "" } : null } : null
            setThreadFilter(activeChannel)
            setParticipants([activeChannel])
          } else {
            teamContextRef.current = null
            setThreadFilter("all")
            setParticipants(activeRosterFromTopicMemory(active.topic_memory, AGENTS.map((a) => a.id)) as SpecialistId[])
          }
          setThreadId(active.id)
          persistLocalThread(active.id, activeChannel ? [activeChannel] : activeRosterFromTopicMemory(active.topic_memory, AGENTS.map((a) => a.id)) as SpecialistId[])
          const mergedOnOpen = mergeThreadMessages(readLocal(active.id), active.messages)
          setMessages(mergedOnOpen)
          // §233: el roster ACTIVATE que Miguel dejó encendido en este
          // tema vuelve tal cual al reabrir (activeAgentIds). Nadie se
          // enciende solo: solo vuelve lo que él encendió.
          setTopicNotes(typeof active.topic_memory?.notes === "string" ? active.topic_memory.notes : readLocalTopicNotes(active.id)); setMemoCorrection(typeof active.topic_memory?.memoCorrection === "string" ? active.topic_memory.memoCorrection : "")
          setSavedSummary(typeof active.topic_memory?.summary === "string" ? active.topic_memory.summary : "")
          closingRecordRef.current = typeof active.topic_memory?.summary === "string" && active.topic_memory.summary
            ? { summary: active.topic_memory.summary, archivedAt: typeof active.topic_memory?.archivedAt === "string" ? active.topic_memory.archivedAt : "" }
            : null
          applyRolling(active.id, (typeof active.topic_memory?.rollingSummary === "string" && active.topic_memory.rollingSummary) || readLocalRollingSummary(active.id))
          applySala(active.id, activeChannel ? {} : (readSala(active.topic_memory?.sala) || readLocalSala(active.id)))
          setRoomOpen(activeChannel ? false : Boolean((readSala(active.topic_memory?.sala) || readLocalSala(active.id))?.createdAt))
          setMode(active.topic_memory?.mode === "free" ? "free" : "coordinated")
          setCoordinatorId(active.topic_memory?.coordinatorId === "none" ? "none" : (active.topic_memory?.coordinatorId as ProviderId) || "openai")
          setRoutingMode(active.topic_memory?.routingMode === "automatic" || active.topic_memory?.routingMode === "collaborative" ? active.topic_memory.routingMode : "manual")
          setExpertise(active.topic_memory?.expertise && typeof active.topic_memory.expertise === "object" ? { ...DEFAULT_SPECIALTIES, ...(active.topic_memory.expertise as ExpertiseMap) } : DEFAULT_SPECIALTIES)
          saveLocal(active.id, mergedOnOpen)
          setCloudState("saved")
        } else {
          // No selected cloud thread and no empty room exists: open a
          // clean local room. Older local-only conversations remain in
          // the history strip and are never overwritten or discarded.
          const freshId = crypto.randomUUID()
          teamContextRef.current = null
          setThreadFilter("all")
          persistLocalThread(freshId)
          setThreadId(freshId)
          setMessages([])
          setTopicNotes("")
          setSavedSummary("")
          closingRecordRef.current = null
          applyRolling(freshId, "")
          applySala(freshId, {})
          setRoomOpen(false)
          setCloudState("local")
        }
      })
      .catch(() => {
        if (!alive) return
        setTopicNotes(readLocalTopicNotes(localId))
        applyRolling(localId, readLocalRollingSummary(localId))
        applySala(localId, readLocalSala(localId))
        setRoomOpen(Boolean(readLocalSala(localId)?.createdAt))
        setCloudState("local")
      })
      .finally(() => { if (alive) setHistoryLoading(false) })
    return () => { alive = false }
  }, [saveLocal])

  // §115: el efecto que al cargar encendía SOLO a todos los agentes
  // con llave quedó ELIMINADO — era, junto con el estado inicial y
  // el efecto de estados, la causa raíz de que DeepSeek, Gemini y
  // OpenRouter se activaran sin que Miguel tocara sus switches.

  useEffect(() => {
    if (!threadId) return
    persistLocalThread(threadId, participants)
    // §113 (Parte 1.2): while the opening load is still running, the
    // notes state is empty but the phone's record may already hold
    // this thread's brief — writing now would erase it before the
    // hydration reads it. The brief is written only once the load
    // has settled and the state is the thread's real one.
    if (!historyLoading) { try { localStorage.setItem(localTopicNotesKey(threadId), topicNotes.slice(0, 8000)) } catch {} }
    if (messages.length) saveLocal(threadId, messages)
  }, [threadId, messages, participants, topicNotes, saveLocal, historyLoading])

  // §119: follow the thread without fighting the reader. The view
  // follows new messages only while Miguel is at the bottom (or just
  // sent something); if he scrolled up to re-read, it stays put and a
  // "latest" button with the unread count appears instead.
  const bottomRef = useRef<HTMLDivElement>(null)
  const atBottomRef = useRef(true)
  const prevSendingRef = useRef(false)
  const [atBottom, setAtBottom] = useState(true)
  const [seenCount, setSeenCount] = useState(0)
  useEffect(() => {
    const el = bottomRef.current
    if (!el || typeof IntersectionObserver === "undefined") return
    const io = new IntersectionObserver(([entry]) => { atBottomRef.current = entry.isIntersecting; setAtBottom(entry.isIntersecting) }, { rootMargin: "0px 0px 160px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [threadId])
  useEffect(() => { if (atBottom) setSeenCount(messages.length) }, [atBottom, messages.length])
  const jumpToLatest = () => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "auto" })
    const wrap = roomScrollRef.current
    if (wrap && wrap.scrollHeight > wrap.clientHeight) wrap.scrollTo({ top: wrap.scrollHeight, behavior: "auto" })
  }
  useEffect(() => {
    const justSent = sending && !prevSendingRef.current
    prevSendingRef.current = sending
    if (!atBottomRef.current && !justSent) return
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "auto" })
    // §114: on the phone the room's lower region scrolls as one
    // (see roomScrollRef below) — follow the thread there too, so
    // entering a room lands on its latest message and its box.
    const wrap = roomScrollRef.current
    if (wrap && wrap.scrollHeight > wrap.clientHeight) wrap.scrollTo({ top: wrap.scrollHeight, behavior: "auto" })
  }, [messages, sending])

  useEffect(() => { sendingRef.current = sending }, [sending])

  // §146: PUENTE GATEWAY → SALA. La respuesta de la Amani real (la
  // misma del chat principal) llega por el Agent Gateway y cae en
  // este hilo con su nombre y color. Se consulta al abrir el hilo y
  // cada 20 s mientras Amani esté encendida; el id estable
  // «gateway-<fila>» hace la importación idempotente.
  const messagesRef = useRef<ChatMessage[]>([])
  useEffect(() => { messagesRef.current = messages }, [messages])
  const participantsRef = useRef<SpecialistId[]>([])
  useEffect(() => { participantsRef.current = participants }, [participants])
  useEffect(() => {
    // §227: the signed Amani reply is imported even if her participant
    // switch is off when the topic reopens. Poll only after the owner
    // CRM session and cloud thread are confirmed; local-only preview
    // sessions must not hammer an owner-only endpoint with 401s.
    if (!threadId || cloudState !== "saved") return
    let alive = true
    let stopped = false
    const pullBridgeReplies = async () => {
      if (!alive || stopped) return
      try {
        const res = await fetch("/api/agents/sala-bridge?threadId=" + encodeURIComponent(threadId), { cache: "no-store" })
        if (!res.ok) {
          if (res.status === 401 || res.status === 403 || (res.status >= 400 && res.status < 500)) {
            stopped = true
            setNotice("Amani Gateway paused — CRM sign-in or permission is required (HTTP " + res.status + "). Reopen this topic after access is restored.")
          } else {
            setNotice("Amani Gateway temporarily unavailable (HTTP " + res.status + "). The next check will retry in 20 seconds.")
          }
          return
        }
        const data = await res.json()
        if (!alive) return
        const instructions = Array.isArray(data.instructions) ? data.instructions : []
        if (instructions.length) {
          const knownI = new Set(messagesRef.current.map((m) => m.id))
          const freshI: ChatMessage[] = []
          for (const ins of instructions) {
            const id = "gateway-instr-" + String(ins.gatewayId || "")
            if (!ins.gatewayId || knownI.has(id) || typeof ins.text !== "string" || !ins.text.trim()) continue
            knownI.add(id)
            freshI.push({ id, role: "event", content: "Amani → " + (ins.recipientName || ins.recipient || "agente") + " · instrucción enviada por Gateway · ID " + ins.gatewayId + "\n" + ins.text, time: timeLabel(), at: Date.parse(ins.sentAt) || Date.now(), eventStatus: "started", eventSource: "Amani · Gateway", eventVerified: true })
          }
          if (freshI.length) {
            const nextI = [...messagesRef.current, ...freshI]
            messagesRef.current = nextI
            setMessages(nextI); saveLocal(threadId, nextI)
            if (threadFilter !== "all") void saveCloud(threadId, [threadFilter], nextI, topicNotes, "free", "none", "", threadFilter, teamContextRef.current?.id)
            else void saveCloud(threadId, [...participantsRef.current], nextI)
          }
        }
        // §248 acuse Gateway propio por agente, visible en el hilo
        const acks = Array.isArray(data.acks) ? data.acks : []
        if (acks.length) {
          const knownAck = new Set(messagesRef.current.map((m) => m.id))
          const freshAck: ChatMessage[] = []
          for (const ackRow of acks) {
            const id = "gateway-ack-" + String(ackRow.gatewayId || "")
            if (!ackRow.gatewayId || knownAck.has(id)) continue
            knownAck.add(id)
            freshAck.push({ id, role: "event", content: (ackRow.agentName || "Agente") + " acusó recibo en su buzón Gateway · ID " + ackRow.gatewayId, time: timeLabel(), at: Date.parse(ackRow.acknowledgedAt) || Date.now(), eventStatus: "completed", eventSource: (ackRow.agentName || "Agente") + " · Gateway", eventVerified: true, eventAgentId: ackRow.agentId })
          }
          if (freshAck.length) {
            const nextAck = [...messagesRef.current, ...freshAck]
            messagesRef.current = nextAck
            setMessages(nextAck); saveLocal(threadId, nextAck)
            void saveCloud(threadId, [...participantsRef.current], nextAck)
          }
        }
        // §246 respuesta firmada del destinatario en el mismo hilo
        const agentReplies = Array.isArray(data.agentReplies) ? data.agentReplies : []
        if (agentReplies.length) {
          const knownA = new Set(messagesRef.current.map((m) => m.id))
          const freshA: ChatMessage[] = []
          for (const reply of agentReplies) {
            const id = "gateway-agent-" + String(reply.gatewayId || "")
            if (!reply.gatewayId || knownA.has(id) || typeof reply.text !== "string" || !reply.text.trim()) continue
            knownA.add(id)
            freshA.push({ id: id + "-event", role: "event", content: (reply.agentName || "Agente") + " recibió la orden por Gateway y respondió en este hilo.", time: timeLabel(), at: Date.parse(reply.sentAt) || Date.now(), eventStatus: "completed", eventSource: (reply.agentName || "Agente") + " · Gateway", eventVerified: true, eventAgentId: reply.agentId })
            freshA.push({ id, role: "assistant", content: reply.text, time: timeLabel(), agentId: reply.agentId, agentName: reply.agentName, ...(reply.provenance && typeof reply.provenance.provider === "string" && typeof reply.provenance.signature === "string" ? { provenance: reply.provenance as AgentProvenance } : {}) })
          }
          if (freshA.length) {
            const nextA = [...messagesRef.current, ...freshA]
            messagesRef.current = nextA
            setMessages(nextA); saveLocal(threadId, nextA)
            void saveCloud(threadId, [...participantsRef.current], nextA)
          }
        }
        if (!Array.isArray(data.replies) || !data.replies.length) return
        const known = new Set(messagesRef.current.map((m) => m.id))
        const fresh: ChatMessage[] = []
        for (const reply of data.replies) {
          const id = "gateway-" + String(reply.gatewayId || "")
          if (!reply.gatewayId || known.has(id) || typeof reply.text !== "string" || !reply.text.trim()) continue
          known.add(id)
          fresh.push({ id, role: "assistant", content: reply.text, time: timeLabel(), agentId: "muse", agentName: "Amani", provenance: reply.provenance })
        }
        if (!fresh.length) return
        const next = [...messagesRef.current, ...fresh]
        setMessages(next); saveLocal(threadId, next)
        if (threadFilter !== "all") void saveCloud(threadId, [threadFilter], next, topicNotes, "free", "none", "", threadFilter, teamContextRef.current?.id)
        else void saveCloud(threadId, [...participantsRef.current], next)
        setNotice("Amani answered from the main chat through the Agent Gateway — her reply is in this thread.")
      } catch {}
    }
    void pullBridgeReplies()
    const timer = window.setInterval(() => { if (!stopped) void pullBridgeReplies() }, 20000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [threadId, participants, saveCloud, cloudState])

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

  // §112: the file-work layer, derived from the thread itself —
  // every File line an agent reported, the latest touch per file
  // (who has it open) and per agent, and the short timeline of real
  // actions for the top of the Live Activity panel.
  // §115: per-agent filter over the one shared thread. "all" shows
  // everything in order; an agent id shows Miguel's messages plus
  // that agent's — nothing is removed from the record, only hidden.
  // §117: on phones the brief and the project progress start folded so the
  // thread gets the screen; one bar opens/closes both.
  const [panelsOpen, setPanelsOpen] = useState(false)
  const [fontScale, setFontScale] = useState(1) // §249 A−/A+ letra ajustable de Miguel
  const [topicSearch, setTopicSearch] = useState("") // §232: buscador de temas anteriores
  const [threadFilter, setThreadFilter] = useState<"all" | ProviderId>("all")
  const visibleMessages = useMemo(() => {
    // Direct agent chats are isolated channels: only messages explicitly
    // tagged for this provider are shown. Team-room messages never leak in.
    if (threadFilter !== "all") {
      // The active record is already this provider's private thread; Gateway replies may not carry a channel tag.
      return messages.filter((message) => message.role !== "event")
    }
    // Operational events stay in Live Activity; durable owner-requested
    // summaries remain part of the shared team transcript.
    return messages.filter(isSalaConversationMessage)
  }, [messages, threadFilter])
  const fileTouches = useMemo(() => messages.map(parseFileTouch).filter((touch): touch is FileTouch => touch !== null), [messages])
  const fileMap = useMemo(() => {
    const byFile = new Map<string, FileTouch>()
    for (const touch of fileTouches) byFile.set(touch.file, touch)
    return Array.from(byFile.values()).reverse()
  }, [fileTouches])
  const touchByAgent = useMemo(() => {
    const byAgent = new Map<ProviderId, FileTouch>()
    for (const touch of fileTouches) byAgent.set(touch.agentId, touch)
    return byAgent
  }, [fileTouches])
  const salaTimeline = useMemo(() => {
    const items: Array<{ id: string; time: string; agentId?: ProviderId; label: string; text: string }> = []
    for (const message of messages) {
      if (message.role === "assistant" && message.agentId) {
        const touch = parseFileTouch(message)
        items.push({ id: message.id, time: message.time, agentId: message.agentId, label: AGENT_NAMES[message.agentId], text: touch ? "trabajó en " + touch.file + " (" + touch.tag + ")" : "respondió en el hilo" })
      } else if (message.role === "event") {
        items.push({ id: message.id, time: message.time, label: message.eventSource || "Sala", text: message.content })
      } else if (message.role === "user") {
        items.push({ id: message.id, time: message.time, label: salaUserMessageOrigin(message.content) === "amani" ? "Amani · Gateway" : salaUserMessageOrigin(message.content) === "system" ? "Sala automation" : "Miguel", text: message.content.split("\n")[0] })
      }
    }
    return items.slice(-6).reverse()
  }, [messages])

  // §113: the turn counter per agent (Parte 1.4) — counted from the
  // thread itself: every assistant message is one turn of its agent,
  // so the count can never disagree with the conversation.
  const turnCounts = useMemo(() => {
    const counts = new Map<ProviderId, number>()
    for (const message of messages) {
      if (message.role === "assistant" && message.agentId) counts.set(message.agentId, (counts.get(message.agentId) || 0) + 1)
    }
    return counts
  }, [messages])

  // §113: the automatic summary over a given state of the thread —
  // shared by the /resumen slash command (Parte 1.3) and by
  // FINALIZAR PROYECTO, which appends it automatically at the end
  // (Parte 2.3). Everything in it is read from the thread and the
  // room state; nothing is written by hand.
  const digestFor = (items: ChatMessage[]): string => {
    const counts = new Map<ProviderId, number>()
    const lastByAgent = new Map<ProviderId, string>()
    for (const message of items) {
      if (message.role === "assistant" && message.agentId) {
        counts.set(message.agentId, (counts.get(message.agentId) || 0) + 1)
        lastByAgent.set(message.agentId, message.content)
      }
    }
    const latestFiles = new Map<string, FileTouch>()
    for (const touch of items.map(parseFileTouch)) if (touch) latestFiles.set(touch.file, touch)
    const pinnedData = (salaRef.current.pinned || [])
      .map((id) => items.find((message) => message.id === id))
      .filter((message): message is ChatMessage => Boolean(message))
      .map((message) => ({
        label: message.role === "user" ? "Miguel" : (message.agentName || AGENT_NAMES[message.agentId || "openai"]),
        text: message.content,
      }))
    const active = participants.filter((id) => !(salaRef.current.paused || []).includes(id))
    return buildSalaDigest({
      brief: topicNotes.trim(),
      turns: Array.from(counts.entries()).map(([id, count]) => ({ name: AGENT_NAMES[id], count })),
      files: Array.from(latestFiles.values()).map((touch) => ({ file: touch.file, agentName: AGENT_NAMES[touch.agentId], tag: touch.tag })),
      pinned: pinnedData,
      checksDone: active.filter((id) => salaRef.current.checks?.[id]).length,
      checksTotal: active.length,
      lastWords: Array.from(lastByAgent.entries()).map(([id, text]) => ({ name: AGENT_NAMES[id], text })),
    })
  }

  // §113 (Parte 1.2): the room's history survives closing — the
  // strip lists the cloud topics AND the rooms saved only in this
  // phone's local record, so a closed sala reopens with its
  // messages either way. Cloud wins when a topic lives in both.
  const historyTopics = useMemo(() => {
    const items: Array<{ id: string; title: string; localOnly: boolean }> = []
    const seen = new Set<string>()
    for (const item of history) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      items.push({ id: item.id, title: item.title || "Conversation", localOnly: false })
    }
    try {
      if (typeof localStorage !== "undefined") {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i) || ""
          if (!key.startsWith("copiloto_agent_thread_v1_")) continue
          const id = key.slice("copiloto_agent_thread_v1_".length)
          if (!/^[0-9a-f-]{36}$/i.test(id) || seen.has(id)) continue
          const saved = readLocal(id)
          if (!saved.length) continue
          seen.add(id)
          const firstUser = saved.find((message) => message.role === "user")
          items.push({ id, title: (firstUser?.content || "Sala guardada en este teléfono").slice(0, 60), localOnly: true })
        }
      }
    } catch {}
    return items.slice(0, 14)
    // messages.length is a dependency so a room saved this session
    // joins the strip without reopening the page.
  }, [history, threadId, messages.length])

  // §113 (Parte 2.2): the pinned messages of this room, in pin
  // order, resolved against the thread — a pin whose message left
  // the kept window simply drops out of the strip.
  const pinnedMessages = useMemo(() => {
    const byId = new Map(messages.map((message) => [message.id, message]))
    return (sala.pinned || []).map((id) => byId.get(id)).filter((message): message is ChatMessage => Boolean(message))
  }, [messages, sala.pinned])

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
        const response = await fetch("/api/agent-threads", { cache: "no-store", signal: AbortSignal.timeout(6000) })
        if (!response.ok) return
        const data = await response.json()
        if (!alive || sendingRef.current) return
        const list = (Array.isArray(data.threads) ? data.threads : []) as Conversation[]
        setHistory(list)
        const newest = list[0]
        if (newest && newest.id !== threadId && Array.isArray(newest.messages) && newest.messages.length) setNotice("Hay actividad nueva en la sala: \u00ab" + (newest.title || "Conversation") + "\u00bb. Toca ese nombre arriba en HISTORIAL DE SALAS para abrirlo.")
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
            // A cloud poll can be older than the local send/agent reply.
            // Merge by stable ID: a delayed snapshot may add messages or
            // refresh their signed metadata, but can NEVER erase a bubble
            // already shown in this room.
            const merged = mergeThreadMessages(current, active.messages)
            const unchanged = merged.length === current.length && merged.every((message, index) =>
              message.id === current[index]?.id && JSON.stringify(message) === JSON.stringify(current[index]),
            )
            if (unchanged) return current
            saveLocal(active.id, merged)
            return merged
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


  const grantThreadId = threadFilter === "all" ? threadId : (teamContextRef.current?.id || threadId)
  useEffect(() => {
    if (!grantThreadId) return
    let alive = true
    setResearchUntil(0)
    // §245: FULL es por agente y se queda — no se borra el estado
    // conocido al cambiar de tema mientras llega la lectura.
    fetch(`/api/agent-tool-permissions?threadId=${encodeURIComponent(grantThreadId)}`, { cache: "no-store" })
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
            next[`${item.agent_id}:${item.tool_key}`] = item.enabled === true && (item.access_level === "read" || item.access_level === "write") && item.approval_required === false
          }
        }
        // §252: no revertir un switch que Miguel acaba de tocar y
        // todavía se está guardando (la lectura vieja llegaba
        // después y apagaba el switch en pantalla: «no se queda»).
        setPermissions((current) => {
          const merged = { ...next }
          for (const agentId of pendingFullRef.current) {
            for (const key of Object.keys(current)) {
              if (key.startsWith(agentId + ":")) merged[key] = current[key]
            }
          }
          return merged
        })
      })
      .catch((err) => {
        if (!alive) return
        // Lectura fallida no apaga switches guardados en pantalla.
        // §148: leer los grants falló — se dice, no se pinta como
        // si nadie tuviera acceso sin explicación.
        if (err instanceof Error && err.message === "sala_sql_pending") {
          setNotice("Read permissions can't load yet: run 20261208_agent_threads_allow_all_agents.sql in your Supabase SQL Editor first.")
        }
      })
    return () => { alive = false }
  }, [grantThreadId])

  useEffect(() => {
    if (!accessOpen) return
    let alive = true
    fetch("/api/crm/agent-audit", { cache: "no-store" })
      .then(async (r) => { const d = await r.json(); if (alive && r.ok && Array.isArray(d.entries)) setAgentAudit(d.entries.slice(-30).reverse()) })
      .catch(() => {})
    return () => { alive = false }
  }, [accessOpen])
  const masterBusyRef = useRef(false)
  // §259 (Miguel 2026-12-14 07:14 EST): el maestro de arriba apaga o
  // enciende TODOS los switches de una vez — ACTIVATE y FULL de los 21
  // agentes + acceso a llaves — para no ir uno a uno. Antes solo tocaba
  // el acceso a llaves y por eso «no estaba trabajando» como maestro.
  const toggleMasterAll = async () => {
    if (masterBusyRef.current) return
    const teamId = threadFilter === "all" ? threadId : (teamContextRef.current?.id || threadId)
    if (!teamId) { setNotice("Master: este tema todavía no tiene hilo en la nube. Envía un mensaje y vuelve a tocar el maestro."); return }
    masterBusyRef.current = true
    const rosterNow = threadFilter === "all" ? participantsRef.current : (teamContextRef.current?.participants || [])
    const allOn = services?.accessEnabled === true && PROVIDER_IDS.every((id) => rosterNow.includes(id)) && PROVIDER_IDS.every((id) => fullOn(id))
    const enabled = !allOn
    setNotice("Master " + (enabled ? "ENCENDIENDO" : "APAGANDO") + " todos: ACTIVATE + FULL de los 21 agentes…")
    try {
      const svc = await fetch("/api/crm/settings/service-keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ access: enabled }), signal: AbortSignal.timeout(15000) })
      if (!svc.ok) throw new Error("service_keys")
      const full = await fetch("/api/agent-tool-permissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ threadId: teamId, agentIds: PROVIDER_IDS, toolKey: "full.access", enabled }), signal: AbortSignal.timeout(20000) })
      const fullData = await full.json().catch(() => ({}))
      if (!full.ok || !fullData.permission) throw new Error("full_bulk")
      const nextRoster = (enabled ? [...PROVIDER_IDS] : []) as SpecialistId[]
      if (threadFilter === "all") {
        participantsRef.current = nextRoster
        setParticipants(nextRoster)
        persistLocalThread(teamId, nextRoster)
        await saveCloud(teamId, nextRoster, messages)
      } else if (teamContextRef.current) {
        teamContextRef.current = { ...teamContextRef.current, participants: nextRoster }
        persistLocalThread(teamId, nextRoster)
        await saveCloud(teamId, nextRoster, teamContextRef.current.messages, teamContextRef.current.topicNotes, teamContextRef.current.mode, teamContextRef.current.coordinatorId)
      }
      setPermissions((current) => {
        const next = { ...current }
        for (const id of PROVIDER_IDS) for (const k of FULL_TOOLS) next[`${id}:${k}`] = enabled
        return next
      })
      const check = await fetch("/api/crm/settings/service-keys", { cache: "no-store", signal: AbortSignal.timeout(15000) })
      const verified = await check.json().catch(() => null)
      if (check.ok && verified) setServices(verified)
      setNotice(enabled
        ? "Master ENCENDIDO: ACTIVATE + FULL de los 21 agentes ON y acceso a llaves ON — guardado en el servidor."
        : "Master APAGADO: ACTIVATE + FULL de los 21 agentes OFF y acceso a llaves OFF — guardado en el servidor.")
    } catch {
      setNotice("Master no se pudo guardar completo. Revisa tu conexión y vuelve a tocarlo; ningún switch se dice cambiado sin guardar.")
    } finally { masterBusyRef.current = false }
  }
  const hasReadGrant = Object.values(permissions).some(Boolean)
  useEffect(() => {
    if (!researchUntil) return
    const iv = setInterval(() => {
      const now = Date.now()
      setNowTick(now)
      if (now >= researchUntil) setResearchUntil(0)
    }, 30000)
    return () => clearInterval(iv)
  }, [researchUntil])
  const toggleResearch = () => {
    const now = Date.now()
    const turningOn = !(researchUntil > now)
    setNowTick(now)
    setResearchUntil(turningOn ? now + RESEARCH_WINDOW_MS : 0)
    if (!threadId) return
    const event: ChatMessage = {
      id: crypto.randomUUID(), role: "event", eventStatus: "info", eventSource: "Project access", eventVerified: true,
      content: turningOn
        ? "Project access ON — each agent works with its own switch: FULL access edits and uploads code."
        : "Project access OFF — agents no longer consult GitHub, Vercel or Supabase.",
      time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
    }
    const next = [...messages, event]
    setMessages(next); saveLocal(threadId, next)
  }

  // §90: the quota light for one agent — green while it can work,
  // red when its documented quota is used up, with the moment it can
  // be used again; amber "Needs key" while no key is saved.
  const quotaFor = (id: ProviderId): { state: "needs-key" | "ready" | "exhausted"; label: string } => {
    void usageTick
    if (id === "muse") return { state: "ready", label: "Agent Gateway route" }
    if (!statuses[id]?.configured) return { state: "needs-key", label: "Needs key" }
    const rule = AGENT_QUOTA_RULES[id]
    if (rule) {
      const used = readUsageCount(id)
      if (used >= rule.limit) return { state: "exhausted", label: "Quota used up — usable again " + quotaResetLabel(rule) }
      return { state: "ready", label: (rule.limit - used) + " of " + rule.limit + " left " + (rule.period === "day" ? "today" : "this month") }
    }
    return { state: "ready", label: AGENT_QUOTA_NOTES[id] || "Key saved · live API not tested" }
  }

  const renderQuotaLight = (id: ProviderId) => {
    const quota = quotaFor(id)
    const color = quota.state === "ready" ? "#34d399" : quota.state === "exhausted" ? "#fb7185" : "#fbbf24"
    return (
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color, boxShadow: "0 0 6px " + color }} />
        <span className="text-[14px] leading-4 text-slate-400">{quota.label}</span>
      </span>
    )
  }

  // §162 (orden de Miguel 2026-12-11): UN switch por agente y
  // TODOS los agentes lo tienen — FULL access: entrar y modificar
  // Copiloto completamente. Encendido enciende las cuatro
  // herramientas a la vez; apagado, nada. Sin switches sueltos.
  const FULL_TOOLS = ["github.write", "github.read", "github.search", "github.ci", "github.merge", "vercel.deployments.read", "vercel.logs.read", "vercel.deploy", "supabase.schema.read", "supabase.query", "supabase.write"]
  const LEGACY_FULL_TOOLS = ["github.write", "github.read", "vercel.deployments.read", "supabase.schema.read"]
  const fullOn = (agentId: ProviderId) => FULL_TOOLS.every((k) => permissions[`${agentId}:${k}`] === true) || LEGACY_FULL_TOOLS.every((k) => permissions[`${agentId}:${k}`] === true)
  const setFullAccess = async (agentId: ProviderId, enabled: boolean) => {
    if (!grantThreadId) {
      // §252: nunca silencio — si no hay tema guardado, el switch
      // no prende y Miguel ve la causa exacta en el mismo menú.
      setNotice("FULL de " + AGENT_NAMES[agentId] + " no se guardó: este tema todavía no tiene hilo en la nube. Envía un mensaje en el tema y vuelve a tocar FULL.")
      return
    }
    pendingFullRef.current.add(agentId)
    const previous = Object.fromEntries(FULL_TOOLS.map((k) => [k, permissions[`${agentId}:${k}`] === true]))
    setPermissions((current) => {
      const next = { ...current }
      for (const k of FULL_TOOLS) next[`${agentId}:${k}`] = enabled
      return next
    })
    try {
      const response = await fetch("/api/agent-tool-permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: grantThreadId, agentId, toolKey: "full.access", enabled }),
        signal: AbortSignal.timeout(15000),
      })
      const data = await response.json()
      if (!response.ok || !data.permission) {
        // §148: si falta el SQL de la Sala, la pantalla lo dice con
        // el paso exacto — nunca un switch que parece prendido sin
        // estar guardado.
        setPermissions((current) => {
          const next = { ...current }
          for (const k of FULL_TOOLS) next[`${agentId}:${k}`] = previous[k]
          return next
        })
        setNotice(data.error === "sala_sql_pending" && typeof data.message === "string"
          ? data.message
          : "Could not update this agent's FULL access switch. Nothing was granted.")
      } else {
        setNotice("PERMISSIONS FULL " + (enabled ? "ON" : "OFF") + " for " + AGENT_NAMES[agentId] + " — saved on the server. FULL works under your normal instruction for that work; publishing still needs your publish word.")
        // §252: repintar desde el servidor — lo que ve Miguel es
        // exactamente lo que el servidor va a aplicar al turno.
        try {
          const check = await fetch(`/api/agent-tool-permissions?threadId=${encodeURIComponent(grantThreadId)}`, { cache: "no-store" })
          const checkData = await check.json()
          if (check.ok && Array.isArray(checkData.permissions)) {
            const next: Record<string, boolean> = {}
            for (const item of checkData.permissions) {
              if (item && typeof item.agent_id === "string" && typeof item.tool_key === "string") {
                next[`${item.agent_id}:${item.tool_key}`] = item.enabled === true && (item.access_level === "read" || item.access_level === "write") && item.approval_required === false
              }
            }
            setPermissions(next)
          }
        } catch {}
      }
    } catch {
      setPermissions((current) => {
        const next = { ...current }
        for (const k of FULL_TOOLS) next[`${agentId}:${k}`] = previous[k]
        return next
      })
      setNotice("Could not update this agent's FULL access switch. Nothing was granted.")
    } finally {
      pendingFullRef.current.delete(agentId)
    }
  }

  const renderToolPermissions = () => (
    <div className="space-y-2">
      {PROVIDER_IDS.map((agentId) => {
        const enabled = fullOn(agentId)
        return (
          <div key={agentId} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0A2038] px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-[17px] font-bold leading-6" style={{ color: AGENT_COLORS[agentId] }}>{AGENT_NAMES[agentId]}</div>
              <div className="text-[15px] leading-5 text-slate-400">{enabled ? "FULL ACCESS ON — puede leer el repo, modificar, compilar (CI), subir a main y deploy con tu palabra de publicar" : "FULL access OFF — opinion only, cannot touch code"}</div>
            </div>
            <button type="button" role="switch" aria-checked={enabled} onClick={() => void setFullAccess(agentId, !enabled)} className={"relative h-9 w-16 shrink-0 rounded-full " + (enabled ? "bg-emerald-500" : "bg-slate-600") + " disabled:opacity-40"} aria-label={`FULL access for ${AGENT_NAMES[agentId]}`}>
              <span className={"absolute top-1 h-7 w-7 rounded-full bg-white " + (enabled ? "left-8" : "left-1")} />
            </button>
          </div>
        )
      })}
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
      if (workingIds.includes(id)) {
        const freshSignal = Boolean(lastMovementAt[id] && nowTick - (lastMovementAt[id] as number) <= 5000)
        return freshSignal ? { label: "Generando respuesta", cls: "bg-emerald-400/15 text-emerald-300" } : { label: "Esperando señal", cls: "bg-amber-400/15 text-amber-300" }
      }
      if ((sala.lastReplied || []).includes(id)) return { label: "Respondió · en espera", cls: "bg-white/[0.06] text-slate-300" }
      return { label: "En espera", cls: "bg-white/[0.06] text-slate-400" }
    }
    return (
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[14px] font-semibold tracking-[0.16em] text-slate-400">PROGRESO DEL PROYECTO</span>
          {sala.debateAt && <span className="text-[14px] text-slate-500">Debate abierto</span>}
        </div>
        {participants.length === 0 && <p className="text-[14px] text-slate-500">Sin agentes en este tema todavía. Toca CREAR SALA para cargarlos con su rol.</p>}
        <div className="space-y-1.5">
          {participants.map((id) => {
            const st = statusFor(id)
            const checked = Boolean(sala.checks?.[id])
            const paused = pausedList.includes(id)
            const hung = hungList.includes(id) && !checked && !paused
            return (
              <div key={id} className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => { setLiveFocus(id); setActivityOpen(true) }} className="shrink-0 rounded-full" aria-label={"Ver la actividad en vivo de " + AGENT_NAMES[id]} title="Live activity of this agent">
                    <AgentAvatar id={id} size={30} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-bold" style={{ color: AGENT_COLORS[id] }}>{AGENT_NAMES[id]}</div>
                    <div className="text-[14px] text-slate-500">{id === coordinatorId ? "Coordinador" : AGENTS.find((agent) => agent.id === id)?.description || "Agente"}{(turnCounts.get(id) || 0) > 0 ? " · " + (turnCounts.get(id) || 0) + " turno" + ((turnCounts.get(id) || 0) === 1 ? "" : "s") : ""}</div>
                  </div>
                  <span className={"shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold " + st.cls}>{st.label}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => void toggleCheck(id)} disabled={sending || !threadId} className={"flex items-center gap-1 rounded-lg px-2 py-1 text-[14px] font-semibold disabled:opacity-40 " + (checked ? "bg-emerald-500/20 text-emerald-200" : "border border-white/15 text-slate-200 hover:bg-white/10")} aria-label={(checked ? "Quitar el check de cierre de " : "Marcar el check de cierre de ") + AGENT_NAMES[id]}><Check size={11} /> {checked ? "Check puesto" : "Marcar check"}</button>
                  <button type="button" onClick={() => void togglePause(id)} disabled={sending || !threadId} className="rounded-lg border border-white/15 px-2 py-1 text-[14px] font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-40">{paused ? "Reanudar" : "Pausar"}</button>
                </div>
              </div>
            )
          })}
        </div>
        <button type="button" onClick={() => void finalizeProject()} disabled={!salaCanFinalize || finalizeBusy || sending} className={"mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[14px] font-bold " + (salaCanFinalize ? "bg-[#F5C518] text-[#0B2A4A] hover:bg-[#FFD84D]" : "cursor-not-allowed bg-white/[0.06] text-slate-500")} aria-label="Finalizar proyecto">
          {finalizeBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} FINALIZAR PROYECTO
        </button>
        {sala.finalizedAt
          ? <p className="mt-1.5 text-center text-[14px] text-emerald-300">Proyecto finalizado — la conclusión está en el hilo.</p>
          : salaActiveParticipants.length > 0 && salaMissingChecks.length > 0
            ? <p className="mt-1.5 text-center text-[14px] text-slate-500">Se activa cuando cada agente marque su check. Faltan: {salaMissingChecks.map((id) => AGENT_NAMES[id]).join(", ")}.</p>
            : null}
      </div>
    )
  }

  // Live status is evidence-based: streamed tokens count as a fresh response
  // signal; an in-flight request without a recent signal is waiting, not
  // reading/editing. File names and work tags are agent-reported only.
  const workFor = (id: ProviderId): { tag: WorkTag; file: string | null; time: string } | null => {
    const touch = touchByAgent.get(id)
    if (workingIds.includes(id)) {
      const freshSignal = Boolean(lastMovementAt[id] && nowTick - (lastMovementAt[id] as number) <= 5000)
      return { tag: freshSignal ? "Generando respuesta" : "Esperando respuesta", file: null, time: "ahora" }
    }
    if (touch) return { tag: touch.tag, file: touch.file, time: touch.time }
    const act = agentActivity.get(id)
    if (act && act.status !== "failed") return { tag: "Comentando", file: null, time: act.time }
    return null
  }
  const renderWorkTag = (tag: WorkTag) => {
    const label = tag === "Generando respuesta" || tag === "Esperando respuesta" ? tag : tag === "Comentando" ? "Respondió" : "Reportado · " + tag
    const tone = tag === "Generando respuesta" ? "bg-emerald-400 text-emerald-950" : tag === "Esperando respuesta" ? "bg-amber-300 text-amber-950" : tag === "Editando" ? "bg-[#F5C518] text-[#0B2A4A]" : tag === "Ejecutando test" ? "bg-emerald-400 text-emerald-950" : tag === "Leyendo" ? "bg-sky-400 text-sky-950" : "bg-violet-400 text-violet-950"
    return <span className={"inline-block shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold " + tone}>{label}</span>
  }
  // Tapping an agent's name opens its own reply. If it reported a
  // filename, that filename labels the reply; it is not fetched from
  // the repository and is not proof of an actual file operation.
  const openAgentDoc = (id: ProviderId) => {
    const touch = touchByAgent.get(id)
    if (touch) { setOpenDoc({ agentId: id, file: touch.file, messageId: touch.messageId }); setActivityOpen(true); return }
    const lastReply = [...messages].reverse().find((message) => message.role === "assistant" && message.agentId === id)
    if (lastReply) { setOpenDoc({ agentId: id, file: "Respuesta en el hilo", messageId: lastReply.id }); setActivityOpen(true) }
  }

  // This viewer shows the exact agent reply associated with a reported
  // filename. It is deliberately not styled as a live code editor: the
  // reply is evidence of what the agent said, not proof of a file edit.
  const renderDocEditor = () => {
    if (!openDoc) return null
    const docAgent = openDoc.agentId
    const color = AGENT_COLORS[docAgent]
    const docMessage = messages.find((message) => message.id === openDoc.messageId)
    const lines = (docMessage?.content || "").split("\n")
    const fileLineIdx = lines.findIndex((line) => FILE_LINE_RE.test(line))
    const didLineIdx = lines.findIndex((line) => DID_LINE_RE.test(line))
    const replyLineIdx = fileLineIdx >= 0 ? fileLineIdx : didLineIdx >= 0 ? didLineIdx : lines.length - 1
    const roomAgentIds = Array.from(new Set([...participants, ...(coordinatorId !== "none" ? [coordinatorId as ProviderId] : [])]))
    const connectedCount = roomAgentIds.filter((id) => statuses[id]?.configured).length
    const tabs = fileMap.some((touch) => touch.file === openDoc.file) ? fileMap : [{ file: openDoc.file, agentId: docAgent, tag: "Comentando" as WorkTag, time: docMessage?.time || "", messageId: openDoc.messageId, lineNo: replyLineIdx + 1 }, ...fileMap]
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#081E33]">
        <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.08] bg-[#0C2748] px-3 py-2">
          <span className="text-[15px] font-bold text-white">Agent response</span>
          <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">REPORTED · NOT LIVE FILE</span>
          <span className="ml-auto flex items-center gap-1 text-[14px] text-slate-400"><Users size={12} /> {connectedCount} configurado{connectedCount === 1 ? "" : "s"}</span>
          <button type="button" onClick={() => setOpenDoc(null)} className="flex shrink-0 items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[14px] font-semibold text-slate-100 hover:bg-white/10" aria-label="Cerrar el archivo y volver"><ArrowLeft size={13} /> Volver</button>
        </div>
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#0A2038] px-2 pt-1.5">
          {tabs.map((touch) => (
            <button key={touch.file} type="button" onClick={() => setOpenDoc({ agentId: touch.agentId, file: touch.file, messageId: touch.messageId })} className={"flex shrink-0 items-center gap-1.5 rounded-t-lg px-2.5 py-1.5 text-[14px] font-medium " + (touch.file === openDoc.file ? "bg-[#081E33] text-white" : "text-slate-400 hover:text-slate-200")} aria-label={"Open the agent reply mentioning " + touch.file}>
              <FileText size={12} style={{ color: AGENT_COLORS[touch.agentId] }} />
              <span className="max-w-[180px] truncate">{touch.file}</span>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: AGENT_COLORS[touch.agentId] }} />
            </button>
          ))}
        </div>
        <div className="shrink-0 border-b border-white/[0.06] bg-amber-300/10 px-3 py-2 text-[13px] leading-5 text-amber-100">This is the agent's reply. The filename was reported by the agent; this is not the repository file or proof of a code change.</div>
        <div className="min-h-0 flex-1 overflow-auto py-2">
          {lines.map((line, index) => {
            const isChange = index === fileLineIdx || index === didLineIdx
            return (
              <div key={index} className="flex items-start gap-3 px-3" style={isChange ? { background: color + "2E", boxShadow: "inset 3px 0 0 " + color } : undefined}>
                <span className="w-7 shrink-0 select-none text-right text-[14px] leading-5 text-slate-600">{index + 1}</span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[14px] leading-5 text-slate-200">
                  {line || " "}
                  {index === replyLineIdx && <span className="ml-2 inline-block rounded-full px-2 py-0.5 align-middle text-[11px] font-bold" style={{ background: color + "33", color }}>{AGENT_NAMES[docAgent]} · reply</span>}
                </span>
              </div>
            )
          })}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-white/[0.08] bg-[#0C2748] px-3 py-1.5 text-[14px] text-slate-400">
          <span className="rounded px-1.5 py-0.5 font-semibold text-[#0B2A4A]" style={{ background: color }}>Reply line {replyLineIdx + 1}</span>
          <span style={{ color }}>{AGENT_NAMES[docAgent]}</span>
          <span>Agent response · {connectedCount} configured · not a repository editor</span>
        </div>
      </div>
    )
  }

  const renderLiveActivity = () => {
    // §111: with an agent focused, the panel shows that agent alone —
    // its connected row and only its movements in the file map.
    const shownEvents = liveFocus ? recentEvents.filter((event) => event.eventSource === AGENT_NAMES[liveFocus]) : recentEvents
    // §112: the panel lists the agents OF THIS ROOM (participants +
    // the coordinator), as in foto 5's "N conectados" — not every
    // provider in the catalog.
    const roomAgentIds = Array.from(new Set([...participants, ...(coordinatorId !== "none" ? [coordinatorId as ProviderId] : [])]))
    const agentEntries = (Object.entries(AGENT_NAMES) as Array<[ProviderId, string]>).filter(([id]) => roomAgentIds.includes(id) && (!liveFocus || id === liveFocus))
    const connectedCount = roomAgentIds.filter((id) => statuses[id]?.configured).length
    // §112: the Resumen counts the room's agents by their live-work
    // tag, as in foto 4 — counted from the same derived states.
    const tagCounts: Record<WorkTag, number> = { Editando: 0, Leyendo: 0, "Ejecutando test": 0, Comentando: 0, "Generando respuesta": 0, "Esperando respuesta": 0 }
    for (const id of roomAgentIds) { const w = statuses[id]?.configured ? workFor(id) : null; if (w) tagCounts[w.tag]++ }
    return (
    <div className="space-y-4">
      {renderProgress()}
      <div>
        <div className="text-[19px] font-bold tracking-tight text-white">Actividad en Vivo</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[14px] font-semibold text-slate-400"><span className={"h-2 w-2 rounded-full " + (workingIds.some((id) => lastMovementAt[id] && nowTick - (lastMovementAt[id] as number) <= 5000) ? "animate-pulse bg-emerald-500" : workingIds.length ? "bg-amber-400" : "bg-slate-500")} /> {workingIds.some((id) => lastMovementAt[id] && nowTick - (lastMovementAt[id] as number) <= 5000) ? "Recent provider signal" : workingIds.length ? "Waiting for provider response" : "No active work · recent activity history"} · {connectedCount} configured</div>
      </div>
      {/* §112: the short timeline at the top of the panel (Mera's
          point 6): the latest real action as the banner, then the
          last actions with their hour — all read from the thread. */}
      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
        <div className="flex items-center gap-2 text-[14px] font-bold text-white"><Clock3 size={14} className="text-[#F5C518]" /> Actividad en vivo{salaTimeline.length > 0 ? <span className="min-w-0 truncate font-semibold text-slate-300">· {salaTimeline[0].time} — {salaTimeline[0].label} {salaTimeline[0].text.length > 90 ? salaTimeline[0].text.slice(0, 90) + "…" : salaTimeline[0].text}</span> : <span className="font-semibold text-slate-400">· sin movimientos todavía</span>}</div>
        {salaTimeline.length > 0 && (
          <div className="mt-2 space-y-1">
            {salaTimeline.map((item) => (
              <div key={item.id} className="flex items-baseline gap-2 text-[14px] leading-4">
                <span className="shrink-0 font-semibold text-slate-500">{item.time}</span>
                <span className="shrink-0 font-bold" style={item.agentId ? { color: AGENT_COLORS[item.agentId] } : { color: "#F5C518" }}>{item.label}</span>
                <span className="min-w-0 truncate text-slate-400">{item.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {liveFocus && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F5C518]/40 bg-[#F5C518]/10 px-3 py-2">
          <span className="text-[14px] font-semibold text-slate-100">Viendo solo la actividad de <span style={{ color: AGENT_COLORS[liveFocus] }}>{AGENT_NAMES[liveFocus]}</span></span>
          <button type="button" onClick={() => setLiveFocus(null)} className="shrink-0 rounded-lg border border-white/15 px-2 py-1 text-[14px] font-semibold text-slate-100 hover:bg-white/10">Ver todos</button>
        </div>
      )}
      {/* §112: on phone/tablet the open file shows inside this view;
          on wide screens it opens in the center panel instead. */}
      {openDoc && <div className="flex min-h-[50vh] xl:hidden">{renderDocEditor()}</div>}
      <div>
        <div className="mb-2 text-[14px] font-semibold tracking-[0.16em] text-slate-400">AGENTS IN THIS TOPIC</div>
        <div className="space-y-1.5">
          {agentEntries.map(([id, name]) => {
            const act = agentActivity.get(id)
            const configured = statuses[id]?.configured
            // §112: the name opens the agent's file in the viewer;
            // under the name, its live-work tag (Mera's point 6).
            const work = configured ? workFor(id) : null
            const touch = touchByAgent.get(id)
            const hasDoc = Boolean(touch) || messages.some((message) => message.role === "assistant" && message.agentId === id)
            const statusLine = !configured
              ? "Not configured — add the API key in Settings."
              : work && work.file
                ? "Last reported file: " + work.file + (touch && work.file === touch.file ? " · reply line " + touch.lineNo : "") + " · " + work.time
                : work
                  ? (act ? act.text : "Comentó en el hilo") + " · " + work.time
                  : act ? act.text : "No activity yet in this topic."
            return (
              <div key={id} className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                <button type="button" onClick={() => setLiveFocus(id)} className="shrink-0 rounded-full" aria-label={"Ver solo la actividad de " + name} title={"Ver solo la actividad de " + name}>
                  <AgentAvatar id={id} size={30} />
                </button>
                <div className="min-w-0 flex-1">
                  {hasDoc ? (
                    <button type="button" onClick={() => openAgentDoc(id)} className="text-left text-[14px] font-bold underline-offset-2 hover:underline" style={{ color: AGENT_COLORS[id] }} aria-label={"Abrir el archivo de " + name} title={"Abrir el archivo de " + name}>{name}</button>
                  ) : (
                    <div className="text-[14px] font-bold" style={{ color: AGENT_COLORS[id] }}>{name}</div>
                  )}
                  {work && <div className="mt-1">{renderWorkTag(work.tag)}</div>}
                  <div className="mt-0.5 text-[14px] leading-4 text-slate-400">{statusLine}</div>
                  {act && !work && <div className="text-[14px] text-slate-500">{act.time}</div>}
                </div>
                {!configured && <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">unavailable</span>}
              </div>
            )
          })}
        </div>
      </div>
      <div>
        <div className="mb-2 flex items-center gap-2 text-[15px] font-bold text-white"><FolderOpen size={15} className="text-[#F5C518]" /> REPORTED FILE REFERENCES</div>
        {/* §112: the project's files — the ones the agents themselves
            reported in their File lines, each with the colored dot of
            the agent who has it open and its tag. A file nobody has
            reported does not appear; the map is never painted. */}
        {fileMap.filter((touch) => !liveFocus || touch.agentId === liveFocus).length === 0 && <p className="mb-2 text-[14px] leading-4 text-slate-500">{liveFocus ? "Este agente todavía no ha reportado un archivo." : "Ningún agente ha reportado un archivo todavía. Cuando un agente responda con su línea File, su archivo aparece aquí con su color."}</p>}
        {fileMap.filter((touch) => !liveFocus || touch.agentId === liveFocus).map((touch) => (
          <button key={touch.file} type="button" onClick={() => setOpenDoc({ agentId: touch.agentId, file: touch.file, messageId: touch.messageId })} className="mb-1.5 flex w-full items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-left hover:bg-white/[0.05]" aria-label={"Open the agent-reported reference for " + touch.file + " from " + AGENT_NAMES[touch.agentId]}>
            <FileText size={15} className="shrink-0 text-slate-400" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-slate-100">{touch.file}</span>
              <span className="block text-[14px] text-slate-500">mentioned by {AGENT_NAMES[touch.agentId]} · {touch.time}</span>
            </span>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: AGENT_COLORS[touch.agentId], boxShadow: "0 0 6px " + AGENT_COLORS[touch.agentId] }} />
            {renderWorkTag(touch.tag)}
          </button>
        ))}
        <div className="mb-2 mt-3 text-[14px] font-semibold tracking-[0.16em] text-slate-400">RECENT ACTIVITY</div>
        {shownEvents.length === 0 && <p className="text-[14px] text-slate-500">{liveFocus ? "Sin movimientos de este agente todavía." : "No activity recorded yet."}</p>}
        {shownEvents.map((event) => (
          <div key={event.id} className="mb-1.5 flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
            <span className={"mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg " + (event.eventStatus === "failed" ? "bg-rose-400/15 text-rose-300" : event.eventStatus === "started" ? "bg-sky-400/15 text-sky-300" : "bg-white/[0.06] text-slate-300")}><Zap size={12} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2"><span className="truncate text-[14px] font-bold text-slate-200">{event.eventSource || "Workspace"}</span><span className="shrink-0 text-[14px] text-slate-500">{event.time}</span></div>
              <p className="text-[14px] leading-4 text-slate-400">{event.content}</p>
            </div>
            <span className={"shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold " + (event.eventStatus === "failed" ? "bg-rose-400/15 text-rose-300" : event.eventStatus === "completed" ? "bg-emerald-400/15 text-emerald-300" : event.eventStatus === "started" ? "bg-sky-400/15 text-sky-300" : "bg-amber-400/15 text-amber-300")}>{event.eventStatus || "info"}</span>
          </div>
        ))}
      </div>
      <div>
        <div className="mb-2 text-[14px] font-semibold tracking-[0.16em] text-slate-400">AGENT GATEWAY · ALL AGENTS</div>
        {gatewayFeed === null && <p className="text-[14px] text-slate-500">Checking Gateway traffic…</p>}
        {gatewayFeed !== null && !gatewayFeed.available && <p className="text-[14px] leading-4 text-amber-300/80">The Gateway inbox is unavailable ({gatewayFeed.reason || "owner-only read unavailable"}). A message's destination cannot be confirmed here.</p>}
        {gatewayFeed !== null && gatewayFeed.available && gatewayFeed.items.length === 0 && <p className="text-[14px] text-slate-500">No Gateway exchanges yet.</p>}
        {gatewayFeed !== null && gatewayFeed.available && gatewayFeed.items.map((item) => (
          <details key={item.id} className="mb-1.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
            <div className="flex items-center justify-between gap-2"><span className="text-[14px] font-bold text-slate-300">{item.from} → {item.to}{item.isReport ? " · REPORT" : ""}</span><span className="text-[14px] text-slate-500">{item.time}</span></div>
            <div className="mb-0.5 flex flex-wrap items-center gap-1.5"><span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-slate-400">{item.status || item.type}</span>{item.acknowledgedBy && <span className="text-[10px] text-emerald-300">ack: {item.acknowledgedBy}</span>}{item.hasAttachments && <span className="text-[10px] text-amber-300">attachment detected · no link in this view</span>}</div>
            <p className="text-[14px] font-medium leading-4 text-slate-200">{item.subject}</p>
            {item.preview && <p className="line-clamp-2 text-[14px] leading-4 text-slate-500">{item.preview}</p>}
            {item.content && <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/20 p-2 text-[13px] leading-5 text-slate-200">{item.content}</pre>}
            {item.resourceUrl && <a href={item.resourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[13px] font-semibold text-sky-300 underline">Open linked report or resource</a>}
            <div className="mt-2 text-[11px] text-slate-500">{item.threadId ? "Linked Sala thread: " + item.threadId : "Gateway inbox item · no Sala thread ID was supplied; it cannot be safely assigned to a conversation."}{item.hasAttachments ? " · attachment metadata present" : ""}</div>
          </details>
        ))}
      </div>
      <div className="rounded-2xl p-3" style={{ border: "1.5px solid #F5C518", background: "rgba(245,197,24,0.05)" }}>
        <div className="mb-0.5 flex items-center gap-1.5 text-[15px] font-bold text-white"><Zap size={14} className="text-[#F5C518]" /> Resumen</div>
        <p className="text-[14px] leading-5 text-slate-300">{tagCounts["Generando respuesta"]} generating responses · {tagCounts["Esperando respuesta"]} waiting for provider · {tagCounts.Editando} reported edits · {tagCounts.Leyendo} reported reads · {tagCounts["Ejecutando test"]} reported tests · {tagCounts.Comentando} replies posted</p>
        <p className="text-[14px] leading-5 text-slate-300">{participants.length} in this topic · {recentEvents.length} recent movement{recentEvents.length === 1 ? "" : "s"} · {gatewayFeed?.available ? gatewayFeed.items.length : 0} Gateway exchange{(gatewayFeed?.items.length || 0) === 1 ? "" : "s"}</p>
        {/* §113 (Parte 1.4): the turn counter, in the Resumen too —
            who has spoken and how much, so no agent talks alone. */}
        <p className="text-[14px] leading-5 text-slate-300">Turnos por agente: {participants.filter((id) => (turnCounts.get(id) || 0) > 0).length ? participants.filter((id) => (turnCounts.get(id) || 0) > 0).map((id) => AGENT_NAMES[id] + " ×" + (turnCounts.get(id) || 0)).join(" · ") : "sin turnos todavía"}</p>
      </div>
    </div>
    )
  }

  const toggleParticipant = async (id: SpecialistId) => {
    if (!threadId) return // §246 relevo también durante una ronda
    const roster = threadFilter === "all" ? participantsRef.current : (teamContextRef.current?.participants || [])
    // §233: Amani no depende de la carga de llaves (Gateway); apagar
    // siempre se puede; encender sin llave avisa, no falla en silencio.
    // §234 (Dixie): ACTIVATE guarda la intención de Miguel siempre;
    // sin llave se avisa DESPUÉS de encender, nunca se bloquea el switch.
    const needsKey = id !== "muse" && !statuses[id]?.configured && !roster.includes(id)
    const next = toggleRoster(roster, id) as SpecialistId[]
    if (!roster.includes(id)) {
      try { localStorage.setItem("copiloto_agent_last_selected_provider", id) } catch {}
    }
    // §245 relevo en el MISMO hilo: activar/sacar un agente no crea
    // chat nuevo ni pierde historial. Al entrar, cuadrito visible
    // con líneas reales (qué leyó, permisos) + evento persistido en
    // la conversación; su primer turno lleva el paquete de relevo.
    const entering = next.includes(id)
    if (sending && !entering) removedDuringRoundRef.current.add(id)
    if (entering) removedDuringRoundRef.current.delete(id)
    const threadMessages = threadFilter === "all" ? messages : (teamContextRef.current?.messages || [])
    const handoffInput = {
      agentName: AGENT_NAMES[id],
      messages: threadMessages,
      notes: threadFilter === "all" ? topicNotes : (teamContextRef.current?.topicNotes || ""),
      rolling: rollingRef.current,
      roster: next.map((pid) => ({ name: AGENT_NAMES[pid], full: fullOn(pid) })),
      agentNames: AGENT_NAMES,
    }
    const cardLines = entering ? handoffCardLines(handoffInput) : []
    const handoffEvent: ChatMessage = {
      id: crypto.randomUUID(), role: "event", time: timeLabel(), at: Date.now(),
      eventStatus: entering ? "started" : "info", eventSource: AGENT_NAMES[id] + (entering ? " · relevo" : " · salió"),
      eventVerified: true, eventAgentId: id,
      content: entering
        ? cardLines.join("\n")
        : AGENT_NAMES[id] + " salió de este tema. La conversación, el historial y el memo quedan en este mismo chat; el agente que entre continúa donde quedó.",
    }
    const nextMessages = [...threadMessages, handoffEvent]
    if (sending) handoffQueueRef.current.push(handoffEvent)
    if (entering) {
      setHandoffCard({ agentId: id, lines: cardLines, at: Date.now() })
      // §246 líneas vivas del relevo: conforme lee historial/memo/
      // roster real, el cuadrito crece con datos del hilo (no
      // segundos). Repo: solo se anuncia la herramienta FULL; la
      // lectura real ocurre en su primer turno y queda firmada.
      const liveLines = [
        "✓ Historial leído: " + threadMessages.length + " mensajes de este mismo chat",
        "✓ Memo del tema: " + (handoffInput.notes.trim() ? handoffInput.notes.trim().slice(0, 90) : "sin notas — brief y resumen rodante viajan en su paquete"),
        "✓ Roster ahora: " + next.map((pid) => AGENT_NAMES[pid] + (fullOn(pid) ? " (FULL ON)" : "")).join(", "),
        fullOn(id) ? "FULL ON: en su primer turno lee el repo con sus herramientas — evidencia firmada en el hilo" : "ACTIVATE: opina con historial y memo; FULL apagado, no toca código",
      ]
      liveLines.forEach((line, i) => {
        window.setTimeout(() => setHandoffCard((card) => card && card.agentId === id ? { ...card, lines: [...card.lines.filter((l) => l !== line), line] } : card), 350 * (i + 1))
      })
    }
    else if (handoffCard?.agentId === id) setHandoffCard(null)
    if (threadFilter === "all") {
      participantsRef.current = next
      setParticipants(next)
      setMessages(nextMessages)
      saveLocal(threadId, nextMessages)
      persistLocalThread(threadId, next)
    } else if (teamContextRef.current) {
      teamContextRef.current = { ...teamContextRef.current, participants: next, messages: nextMessages }
      persistLocalThread(teamContextRef.current.id, next)
    }
    setParticipantSaving(true)
    let saved = false
    try {
      saved = threadFilter === "all"
        ? await saveCloud(threadId, next, nextMessages)
        : teamContextRef.current ? await saveCloud(teamContextRef.current.id, next, nextMessages, teamContextRef.current.topicNotes, teamContextRef.current.mode, teamContextRef.current.coordinatorId) : false
    } finally { setParticipantSaving(false) }
    if (!saved || needsKey) setNotice("ACTIVATE " + (next.includes(id) ? "ON" : "OFF") + " for " + AGENT_NAMES[id] + (saved ? "." : " on this device. The cloud did not confirm yet; it will save with the next message.") + (needsKey ? " Falta su llave: Settings → AGENTS — API KEYS; sin llave no puede responder todavía." : ""))
  }

  const stopVoice = () => { try { recognitionRef.current?.stop() } catch {}; try { recorderRef.current?.stop() } catch {} }
  const startVoice = async () => {
    setVoiceError("")
    const w = window as typeof window & { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    if (Recognition && !isIOS) {
      try {
        const recognition = new Recognition()
        recognition.lang = navigator.language || "es-US"
        recognition.interimResults = true
        recognition.continuous = false
        recognition.onresult = (event: any) => {
          let finalText = ""
          for (const result of Array.from(event.results || []) as any[]) if (result.isFinal) finalText += result[0]?.transcript || ""
          if (finalText.trim()) setInput((old) => old ? old + " " + finalText.trim() : finalText.trim())
        }
        recognition.onerror = (event: any) => { setListening(false); if (event?.error !== "aborted") { setVoiceError("Dictado del navegador falló (" + (event?.error || "error") + ") — toca el micrófono otra vez y grabo para transcribir."); try { delete (window as any).SpeechRecognition; delete (window as any).webkitSpeechRecognition } catch {} } }
        recognition.onend = () => setListening(false)
        recognitionRef.current = recognition
        recognition.start(); setListening(true); return
      } catch { /* cae al respaldo grabado */ }
    }
    // §234 respaldo iPhone/PWA sin SpeechRecognition: graba SOLO al
    // tocar, transcribe en servidor, el audio no se guarda.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); setListening(false)
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" })
        if (!blob.size) { setVoiceError("No se grabó audio. Toca el micrófono y habla."); return }
        setVoiceError("Transcribiendo…")
        try {
          const buf = await blob.arrayBuffer()
          let binary = ""; const bytes = new Uint8Array(buf)
          for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
          const r = await fetch("/api/agents/transcribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ audio: btoa(binary), mimeType: (recorder.mimeType || "audio/webm").split(";")[0] }), signal: AbortSignal.timeout(40000) })
          const d = await r.json()
          if (!r.ok || typeof d.text !== "string") throw new Error(d.error || "transcription_failed")
          setInput((old) => old ? old + " " + d.text : d.text); setVoiceError("")
        } catch (e) { setVoiceError("No se pudo transcribir: " + (e instanceof Error ? e.message : "error") + ". Puedes escribir el mensaje.") }
      }
      recorderRef.current = recorder
      recorder.start(); setListening(true)
      setVoiceError("Grabando — toca el micrófono otra vez para terminar y transcribir.")
    } catch { setListening(false); setVoiceError("Micrófono bloqueado. Permite el acceso al micrófono para este sitio y toca otra vez.") }
  }
  const pickAttachment = async (file: File) => {
    try {
      let dataUrl = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file) })
      if (file.type.startsWith("image/") && dataUrl.length > 850000) {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = dataUrl })
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
        const canvas = document.createElement("canvas"); canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale)
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height)
        dataUrl = canvas.toDataURL("image/jpeg", 0.82)
      }
      if (dataUrl.length > 950000) { setNotice("Ese archivo es muy grande para la Sala (máx. ~700 KB). Envía una foto más pequeña o un PDF ligero."); return }
      setAttachment({ name: file.name, type: file.type || "application/octet-stream", dataUrl })
      setNotice("Adjunto listo: " + file.name + " — escribe tu mensaje y envía; la foto/archivo queda en el hilo.")
    } catch { setNotice("No se pudo leer ese archivo. Intenta con otra foto.") }
  }

  const speak = (text: string) => {
    if (!voiceReply || !("speechSynthesis" in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = navigator.language || "en-US"
    window.speechSynthesis.speak(utterance)
  }

  const requestAgent = async (provider: ProviderId, transcript: Array<{ role: string; content: string }>, allowResearch = false, agentMode: "coordinated" | "free" = mode, isCoordinator = false, localOnly = false, imageDataUrl?: string, onToken?: (text: string) => void) => {
    try { localStorage.setItem("copiloto_agent_last_selected_provider", provider) } catch {}
    // §226: latido con límite — si el proveedor no responde en
    // 120 s, la llamada se corta y el agente pasa a colgado/error
    // con el motivo visible. Pausar corta la llamada igual.
    const timeout = AbortSignal.timeout(120000)
    const signal = liveAbortRef.current ? AbortSignal.any([liveAbortRef.current.signal, timeout]) : timeout
    const response = await fetch("/api/ai-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ provider, scopedThread: true, stream: true, research: allowResearch && !localOnly, threadId, messages: transcript, agentMode, isCoordinator, localOnly, topicMemory: topicNotes, ...(provider === "gemini" && imageDataUrl ? { image: imageDataUrl } : {}) }),
    })
    // §248 SSE: working/token/status en vivo; final trae el mismo
    // JSON firmado. Si el servidor contesta JSON, ruta de siempre.
    let data: any
    if ((response.headers.get("content-type") || "").includes("text/event-stream") && response.body) {
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      let finalData: any = null
      let finalStatus = 0
      const handleLine = (line: string) => {
        const trimmed = line.trim()
        if (!trimmed.startsWith("data:")) return
        try {
          const event = JSON.parse(trimmed.slice(5).trim())
          if (event.type === "token" && typeof event.text === "string" && event.text) onToken?.(event.text)
          else if (event.type === "status" && typeof event.text === "string" && event.text) onToken?.("\n[" + event.text + "]")
          else if (event.type === "final" || event.type === "error") { finalData = event.data; finalStatus = Number(event.status) || 0 }
        } catch {}
      }
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let idx = buffer.indexOf("\n")
        while (idx >= 0) { handleLine(buffer.slice(0, idx)); buffer = buffer.slice(idx + 1); idx = buffer.indexOf("\n") }
      }
      if (buffer.trim()) handleLine(buffer)
      if (!finalData) throw new Error(AGENT_NAMES[provider] + " — stream cerrado sin respuesta final (error visible, no silencio)")
      data = finalData
      if (finalStatus !== 200) throw new Error(data.error || (AGENT_NAMES[provider] + " did not return a response"))
    } else {
      data = await response.json()
    }
    if (!response.ok || typeof data.reply !== "string") {
      throw new Error(data.error || (AGENT_NAMES[provider] + " did not return a response"))
    }
    return {
      reply: data.reply as string,
      // §146: el turno de Amani no es una respuesta — es el aviso de
      // que su petición quedó en el buzón del Gateway de la Amani
      // real. Se pinta como evento, jamás como burbuja suya.
      bridgeNotice: data.bridgeNotice === true,
      modelName: typeof data.modelName === "string" && data.modelName ? data.modelName : undefined,
      provenance: data.provenance && typeof data.provenance.provider === "string" && typeof data.provenance.signature === "string" ? data.provenance as AgentProvenance : undefined,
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
    // §231: brief + notas + resumen + historial reciente real.
    // Antes solo iba el resumen: si estaba vacío, el agente no
    // sabía de qué se estaba hablando.
    const context = buildSalaContextBlock({
      brief: STANDING_BRIEF + "\n\n" + salaMemoText(buildSalaMemo({ notes: topicNotes, messages, agentNames: AGENT_NAMES })),
      notes: topicNotes,
      rolling: rollingRef.current,
      history: salaHistoryLines(messages, AGENT_NAMES),
    }) + "\n\n" + buildHandoffPacket({
      // §245 relevo: quien acabe de entrar recibe historial, memo,
      // decisiones, pendientes, evidencia y roster ACTIVATE/FULL.
      agentName: participants.map((pid) => AGENT_NAMES[pid]).join(", ") || "Agente",
      messages, notes: topicNotes, rolling: rollingRef.current,
      roster: participants.map((pid) => ({ name: AGENT_NAMES[pid], full: fullOn(pid), role: agentRoles[pid] || "trabaja" })),
      agentNames: AGENT_NAMES,
    })
    // §250: contexto rápido ≤6.000 — un «Hi» nunca muere por historial largo
    return trimSalaConversation([
      { role: "user", content: context },
      { role: "user", content: userText },
    ])
  }

  // §90: the designated agent for the closing summary — Miguel's pick
  // when he made one, otherwise the coordinator, otherwise the first
  // configured participant.
  // §115: el coordinador solo hereda el resumen si Miguel lo tiene
  // ENCENDIDO en la sala — designado pero apagado, no trabaja.
  const summaryAgent: ProviderId | "" = (summaryAgentId && statuses[summaryAgentId]?.configured)
    ? summaryAgentId
    : (coordinatorId !== "none" && participants.includes(coordinatorId as ProviderId) && statuses[coordinatorId]?.configured)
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
  // with the common brief pinned and the coordinator designated.
  // §115 (orden de Miguel, 2026-12-05 22:55 EST): the room is born
  // with NO agent switched on — CREAR SALA no longer loads every
  // configured agent as a participant. Miguel turns each agent on
  // with its own switch, and only that agent enters and works. The
  // creation itself is written into the thread as its first event.
  const createRoom = async () => {
    if (sending || summaryBusy) return
    const ready = AGENTS.filter((agent) => statuses[agent.id]?.configured)
    if (!ready.length) { setNotice("Ningún agente tiene una llave configurada todavía. Añade una llave en Settings → AGENTS — API KEYS y vuelve a tocar CREAR SALA."); return }
    const coord: ProviderId = coordinatorId !== "none" ? (coordinatorId as ProviderId) : "openai"
    const nextId = crypto.randomUUID()
    teamContextRef.current = null
    setThreadFilter("all")
    persistLocalThread(nextId, [])
    setThreadId(nextId)
    setParticipants([])
    setCoordinatorId(coord)
    setMessages([])
    setSavedSummary("")
    closingRecordRef.current = null
    applyRolling(nextId, "")
    const salaNext: SalaState = { createdAt: new Date().toISOString(), checks: {}, paused: [], hung: [], lastReplied: [], lastFailed: [] }
    applySala(nextId, salaNext)
    setRoomOpen(true)
    setCloudState("local")
    const event: ChatMessage = { id: crypto.randomUUID(), role: "event", content: "SALA CREADA con un clic — brief común fijado arriba; ningún agente está activo todavía: enciende el switch de cada agente que quieras en la sala y solo ese entra a trabajar. Coordina " + AGENT_NAMES[coord] + " cuando esté encendido. Toca INICIAR DEBATE para mandar el mismo brief a todos los encendidos a la vez.", time: timeLabel(), eventStatus: "completed", eventSource: "sala", eventVerified: true }
    setMessages([event])
    saveLocal(nextId, [event])
    const saved = await saveCloud(nextId, [], [event], topicNotes, mode, coord)
    setNotice(saved ? "Sala creada: brief común fijado. Ningún agente activo — enciende los switches de los agentes que quieras." : "Sala creada en este dispositivo; la nube no respondió, el registro quedó local por ahora.")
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
      next = result.bridgeNotice
        ? [...next, { id: crypto.randomUUID(), role: "event", content: result.reply, time: timeLabel(), eventStatus: "info", eventSource: AGENT_NAMES[agentId], eventVerified: true }]
        : [...next, { id: crypto.randomUUID(), role: "assistant", content: result.reply, time: timeLabel(), agentId, ...(result.modelName ? { agentName: result.modelName } : {}), ...(result.provenance ? { provenance: result.provenance } : {}) }]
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
    // §115: la parte reasignada solo la toma un agente ENCENDIDO —
    // el coordinador cuenta solo si Miguel lo tiene en la sala.
    const replacement: ProviderId | undefined = coordinatorId !== "none" && coordinatorId !== id && participants.includes(coordinatorId as ProviderId) && statuses[coordinatorId]?.configured && !pausedNow.includes(coordinatorId as ProviderId)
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
      const withConclusion = [...messages, event]
      // §113 (Parte 2.3): the automatic summary at the end — the
      // system appends its own digest of the important points
      // (brief, turns, files, pins, checks, last words) right after
      // the agent-written conclusion, every time, with no extra
      // call and nothing invented.
      const digest = digestFor(withConclusion)
      const digestEvent: ChatMessage = { id: crypto.randomUUID(), role: "event", content: digest, time: timeLabel(), eventStatus: "completed", eventSource: "resumen automático", eventVerified: true }
      const next = [...withConclusion, digestEvent]
      updateSala({ finalizedAt: new Date().toISOString(), autoSummary: digest, autoSummaryAt: new Date().toISOString() })
      const saved = await saveCloud(threadId, participants, next, topicNotes, mode, coordinatorId, result.reply)
      setMessages(next); saveLocal(threadId, next)
      if (saved) setSavedSummary(result.reply)
      setNotice(saved ? "Proyecto finalizado: la conclusión quedó escrita en el hilo." : "La conclusión se escribió pero la nube no la guardó; quedó en este dispositivo.")
    } catch (error) {
      setNotice("No se pudo escribir la conclusión: " + (error instanceof Error ? error.message : "connection error") + " El proyecto sigue abierto.")
    }
    setFinalizeBusy(false)
  }

  // §113 (Parte 2.1): quick emoji reactions — Miguel taps an emoji
  // under any message of the room; his reaction is his mark, saved
  // in topic_memory.sala with the topic, and tapping it again takes
  // it off. One tap per emoji: the chip lights when his mark is on.
  const toggleReaction = async (messageId: string, emoji: string) => {
    if (!threadId || sending) return
    const reactions: Record<string, string[]> = { ...(salaRef.current.reactions || {}) }
    const current = reactions[messageId] || []
    const nextList = current.includes(emoji) ? current.filter((item) => item !== emoji) : [...current, emoji]
    if (nextList.length) reactions[messageId] = nextList; else delete reactions[messageId]
    updateSala({ reactions })
    await saveCloud(threadId, participants, messages)
  }

  // §113 (Parte 2.2): pin a key message — the pinned set lives in
  // topic_memory.sala and renders as the MENSAJES FIJADOS strip
  // under the brief, so the essential information is one tap away.
  const togglePin = async (messageId: string) => {
    if (!threadId || sending) return
    const pinnedNow = salaRef.current.pinned || []
    const pinned = pinnedNow.includes(messageId) ? pinnedNow.filter((item) => item !== messageId) : [...pinnedNow, messageId]
    updateSala({ pinned })
    setNotice(pinnedNow.includes(messageId) ? "Mensaje desfijado." : "Mensaje fijado — queda arriba, en MENSAJES FIJADOS.")
    await saveCloud(threadId, participants, messages)
  }

  // §113 (Parte 2.4): quoting a past message into the composer —
  // the thread's own reference gesture. The quote renders as a
  // blockquote in the formatted view, and the brief instructs the
  // agents to reference earlier points by name the same way.
  const quoteMessage = (message: ChatMessage, panelAgentId?: ProviderId) => {
    const author = message.role === "user" ? (salaUserMessageOrigin(message.content) === "amani" ? "Amani · Gateway" : salaUserMessageOrigin(message.content) === "system" ? "Sala automation" : "Miguel") : (message.agentName || AGENT_NAMES[message.agentId || "openai"])
    const targetAgentId = message.role === "assistant" ? message.agentId : message.role === "event" ? message.eventAgentId : undefined
    setReplyTarget({ id: message.id, author, content: message.content, ...(targetAgentId ? { agentId: targetAgentId } : {}), ...(panelAgentId ? { panelAgentId } : {}) })
    setNotice(message.role === "assistant" && message.agentId ? "Reply directed only to " + author + ". Other agents will not receive this continuation." : "Reply linked to the selected message.")
  }

  const scrollToMessage = (messageId: string) => {
    if (typeof document === "undefined") return
    const exact = document.getElementById("sala-msg-" + messageId)
    const panelCopy = exact || Array.from(document.querySelectorAll("[id]")).find((element) => element.id.startsWith("sala-msg-" + messageId + "-panel-"))
    panelCopy?.scrollIntoView({ behavior: "auto", block: "center" })
  }

  // §113 (Parte 1.3): /resumen — the automatic summary on demand:
  // the system builds the digest from the thread and posts it into
  // the conversation as its own event, instantly, no agent call.
  const postAutoSummary = async () => {
    if (!threadId || sending) return
    const digest = digestFor(messages)
    const event: ChatMessage = { id: crypto.randomUUID(), role: "event", content: digest, time: timeLabel(), eventStatus: "completed", eventSource: "resumen automático", eventVerified: true }
    const next = [...messages, event]
    updateSala({ autoSummary: digest, autoSummaryAt: new Date().toISOString() })
    setMessages(next); saveLocal(threadId, next)
    await saveCloud(threadId, participants, next)
    setNotice("Resumen automático puesto en el hilo — construido del hilo mismo, al instante.")
  }

  // §113 (Parte 1.3): /ideas — proposals on the spot: ONE agent
  // (the summary designee, else the coordinator, else the first
  // configured participant) answers with concrete proposals over
  // the common brief, in a single turn.
  const runIdeas = async () => {
    if (!threadId || sending) return
    const agent: ProviderId | "" = summaryAgent || participants.find((id) => statuses[id]?.configured) || ""
    if (!agent) { setNotice("Ningún agente está configurado todavía; /ideas necesita al menos un agente con llave."); return }
    await runSingle(agent, "[SLASH /ideas — propuestas al instante]\nMiguel pide propuestas sobre el brief común de esta sala. Da de 3 a 5 propuestas concretas y accionables, cortas, cada una en su línea; referencia por nombre cualquier punto anterior del hilo que uses, y cierra con tus líneas Did / File / Pending.", "/ideas — " + AGENT_NAMES[agent] + " genera propuestas al instante.")
  }

  // §113 (Parte 1.2): reopen a room that only lives in this phone's
  // saved history — the local record IS its history: messages,
  // brief notes, rolling summary and room state all come back
  // exactly as they were left.
  // §115: los participantes NO vuelven con la sala — al reabrir,
  // todos los agentes están apagados y Miguel enciende los suyos.
  const openLocalTopic = (id: string) => {
    if (sending) return
    setThreadId(id)
    persistLocalThread(id)
    setMessages(readLocal(id))
    setParticipants([])
    setTopicNotes(readLocalTopicNotes(id))
    setSavedSummary("")
    closingRecordRef.current = null
    applyRolling(id, readLocalRollingSummary(id))
    applySala(id, readLocalSala(id))
    setRoomOpen(true)
    setCloudState("local")
    setNotice("Sala reabierta desde el historial guardado en este teléfono — con sus mensajes, tal como quedó.")
  }

  // §105 functional layer: ONE round runner for every way the room
  // talks to the team — Miguel's typed message, INICIAR DEBATE (the
  // same brief to everyone at once) — always the §92 shape: same
  // small payload to all, in parallel, events on the record. Paused
  // agents sit the round out (their part is not deleted, just not
  // called). The round's outcome lands in topic_memory.sala: who
  // replied, who failed — and a failure marks the agent HUNG until
  // it is retried or its part is reassigned.
  const runRound = async (content: string, opts?: { forceIds?: SpecialistId[]; skipOffer?: boolean; alreadyPosted?: boolean; attachment?: { name: string; type: string; dataUrl: string }; replyTo?: { id: string; author: string; content: string; agentId?: ProviderId }; targetAgentId?: ProviderId }) => {
    if (sending || !threadId) return
    const pausedNow = salaRef.current.paused || []
    // Manual preserves owner-controlled switches. Automatic and collaborative
    // routing use only configured providers and this topic\u2019s saved expertise.
    const manualIds = opts?.forceIds ? opts.forceIds.filter((id) => !pausedNow.includes(id)) : roundActiveIds(participants, coordinatorId, mode, pausedNow)
    const eligibleIds = participants.filter((id) => (id === "muse" || statuses[id]?.configured) && !pausedNow.includes(id)) // §246 ningún modo activa agentes que Miguel no encendió
    const rawCoordinator: ProviderId | "none" = mode === "coordinated" ? (coordinatorId === "none" ? "openai" : coordinatorId) : coordinatorId
    const targetedReplyAgent = opts?.replyTo?.agentId || opts?.targetAgentId
    const targetedReplyPaused = Boolean(targetedReplyAgent && pausedNow.includes(targetedReplyAgent))
    const specialistIds = targetedReplyPaused ? [] : targetedReplyAgent
      ? [targetedReplyAgent]
      : routingMode === "manual" ? manualIds : routeSpecialists(content, expertise, eligibleIds, routingMode, coordinatorId)
    const activeIds = targetedReplyPaused ? [] : targetedReplyAgent
      ? [targetedReplyAgent]
      : routingMode === "manual" ? specialistIds : Array.from(new Set([...(rawCoordinator !== "none" && eligibleIds.includes(rawCoordinator) ? [rawCoordinator] : []), ...specialistIds]))
    const coordinator: ProviderId | "none" = targetedReplyAgent ? "none" : rawCoordinator !== "none" && activeIds.includes(rawCoordinator as ProviderId) ? rawCoordinator : "none"
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content, time: timeLabel(), ...(opts?.attachment ? { attachment: opts.attachment } : {}), ...(opts?.replyTo ? { replyTo: { id: opts.replyTo.id, author: opts.replyTo.author, preview: clipDigest(opts.replyTo.content, 220), ...(opts.replyTo.agentId ? { agentId: opts.replyTo.agentId } : {}) } } : {}), ...(opts?.targetAgentId ? { targetAgentId: opts.targetAgentId } : {}) }
    // §121 (2026-12-06, reporte de Miguel ~00:37 EST: «el chat no
    // funciona — estoy haciendo preguntas pero no funciona»): con la
    // sala vacía (§115: nadie nace encendido y solo su switch
    // activa), runRound salía SOLO con un aviso (notice) que se
    // pinta arriba del todo del hilo — y su mensaje NUNCA entraba al
    // hilo: la caja se limpiaba y no aparecía nada. Desde su asiento
    // el chat estaba muerto. La regla §115 NO se toca (nadie se
    // auto-activa); lo que se elimina es el silencio sin explicación:
    // su mensaje entra al hilo SIEMPRE y el porqué queda como evento
    // visible DENTRO del hilo, junto a su mensaje — jamás mudo. El
    // mismo trato recibe la otra puerta que tragaba el mensaje: un
    // agente encendido pero sin llave guardada.
    const blockedRound = (why: string) => {
      const blockedEvent: ChatMessage = { id: crypto.randomUUID(), role: "event", content: why, time: timeLabel(), eventStatus: "failed", eventSource: "workspace", eventVerified: true }
      const nextMessages: ChatMessage[] = [...messages, userMessage, blockedEvent]
      setMessages(nextMessages); saveLocal(threadId, nextMessages)
      void saveCloud(threadId, participants, nextMessages, topicNotes, mode, coordinatorId)
      setNotice(why)
    }
    if (targetedReplyPaused && targetedReplyAgent) { blockedRound(AGENT_NAMES[targetedReplyAgent] + " is paused. Resume it to continue that conversation; the reply will not be sent to other agents."); return }
    if (!activeIds.length) { blockedRound(routingMode !== "manual" ? "No connected agent is available for automatic routing. Connect a provider key or choose Manual mode and switch on an agent." : pausedNow.length && participants.length ? "Todos los agentes encendidos están en pausa. Reanuda al menos uno para hablar con el equipo." : "Ningún agente está encendido en esta sala — enciende uno con su switch para que responda."); return }
    // §246 punto 46 (Miguel): un agente sin llave NO bloquea la
    // ronda — se salta solo con aviso visible y los demás responden.
    const unconfiguredIds = activeIds.filter((id) => id !== "muse" && !statuses[id]?.configured)
    if (unconfiguredIds.length && unconfiguredIds.length === activeIds.length) { blockedRound(unconfiguredIds.map((id) => AGENT_NAMES[id]).join(", ") + " — encendido pero sin llave guardada. Pega la llave en Settings → AGENTS — API KEYS y vuelve a preguntar."); return }
    if (unconfiguredIds.length) setNotice(unconfiguredIds.map((id) => AGENT_NAMES[id]).join(", ") + " — sin llave guardada, se salta esta ronda; los demás responden.")
    // §228 (Miguel 2026-12-13 09:08–09:10 EST): si el agente
    // activado no es el especialista de esto, la Sala lo dice
    // claro y ofrece activar al especialista y pasarle el trabajo
    // con FULL porque Miguel lo decide. Nada se activa solo.
    if (routingMode === "manual" && !opts?.skipOffer && !targetedReplyAgent && activeIds.length) {
      const scored = scoreSpecialists(content, expertise, eligibleIds)
      const activeBest = Math.max(0, ...scored.filter((s) => activeIds.includes(s.id)).map((s) => s.score))
      const outside = scored.find((s) => !activeIds.includes(s.id) && s.score >= 4)
      if (outside && activeBest === 0) {
        const activeNames = activeIds.map((id) => AGENT_NAMES[id]).join(", ")
        const why = "Esto no es especialidad de " + activeNames + ". El especialista para esto es " + AGENT_NAMES[outside.id] + ". Actívalo abajo (ACTIVATE, opinar) y se lo paso, o sigue con " + activeNames + "."
        const offerEvent: ChatMessage = { id: crypto.randomUUID(), role: "event", content: why, time: timeLabel(), at: Date.now(), eventStatus: "info", eventSource: "sala en vivo", eventVerified: true }
        const nextMessages: ChatMessage[] = [...messages, userMessage, offerEvent]
        setMessages(nextMessages); saveLocal(threadId, nextMessages)
        void saveCloud(threadId, participants, nextMessages, topicNotes, mode, coordinatorId)
        setSpecialistOffer({ content, specialistId: outside.id, activeNames })
        setNotice(why)
        return
      }
    }
    let finalMessages: ChatMessage[] = opts?.alreadyPosted ? [...messages] : [...messages, userMessage]
    setMessages(finalMessages); setSending(true); setNotice("")
    setWorkingIds(activeIds)
    setPartialText({})
    setLastMovementAt({})
    const startedAt = Date.now()
    setWorkingSince(Object.fromEntries(activeIds.map((id) => [id, startedAt])))
    setLivePaused(false)
    liveAbortRef.current = new AbortController()
    interventionsRef.current = []
    // The rolling transcript stays on this device. Create only the owner-scoped
    // topic shell first so server-side read permissions can be checked.
    // §245 analítico (Miguel 2026-12-13 18:36 EST): localOnly fijo en
    // true apagaba en servidor el contexto FULL, las herramientas y
    // el guard anti-ruta — el agente con FULL ON pedía la ruta y le
    // llegaba a Miguel. La cáscara del hilo se espera con tope corto
    // (la línea de trabajo ya está pintada); si la nube tarda más,
    // la ronda va local pero el servidor igual corre el loop FULL
    // verificando la puerta por herramienta.
    void saveCloud(threadId, participants, finalMessages, topicNotes, mode, coordinator) // §246 proveedor primero: la nube guarda en fondo, no frena la respuesta · §255 roster completo, no el subconjunto de la ronda: la nube guarda en fondo, no frena la respuesta
    const localOnly = true // el servidor verifica hilo/FULL y corre el loop igual; contexto FULL entra si el hilo ya existe en nube
    let cloudWriteQueue: Promise<boolean> = Promise.resolve(true)
    const addEvent = async (summary: string, status: ChatMessage["eventStatus"], source: string, verified = false, agentId?: ProviderId) => {
      const event: ChatMessage = { id: crypto.randomUUID(), role: "event", content: summary, time: timeLabel(), at: Date.now(), eventStatus: status, eventSource: source, eventVerified: verified, ...(agentId ? { eventAgentId: agentId } : {}) }
      finalMessages = [...finalMessages, event]
      setMessages(finalMessages); saveLocal(threadId, finalMessages)
      // Serialize cloud writes so parallel specialists cannot overwrite a newer timeline.
      if (!localOnly) {
        cloudWriteQueue = cloudWriteQueue.then(() => saveCloud(threadId, participants, finalMessages, topicNotes, mode, coordinator)) // §244 sin await: pintar no espera la nube
      }
    }
    // §92: every agent in this turn receives the SAME small payload —
    // pinned brief + rolling summary + the new message — built once.
    const replyContext = opts?.replyTo ? "[WHATSAPP REPLY — respond to this exact message]\nFrom: " + opts.replyTo.author + "\nMessage ID: " + opts.replyTo.id + "\nQuoted message:\n" + opts.replyTo.content.slice(0, 6000) + "\n\nMiguel's reply:\n" + content : content
    const turnPayload = buildTurnPayload(replyContext)
    const firstTokenAt: Partial<Record<ProviderId, number>> = {}
    const callAgent = (id: ProviderId, isCoord: boolean) => requestAgent(id, turnPayload, research && !localOnly, mode, isCoord, localOnly, opts?.attachment?.type.startsWith("image/") ? opts.attachment.dataUrl : undefined, (text) => {
      const signalAt = Date.now()
      if (!firstTokenAt[id]) firstTokenAt[id] = signalAt
      setLastMovementAt((current) => ({ ...current, [id]: signalAt }))
      setPartialText((current) => ({ ...current, [id]: ((current[id] || "") + text).slice(-1200) }))
    })
    await addEvent("Team activity is beginning in this shared conversation.", "info", "workspace", true)
    if (routingMode !== "manual") await addEvent((routingMode === "automatic" ? "Automatic routing selected: " : "Collaborative routing selected: ") + activeIds.map((id) => AGENT_NAMES[id]).join(", ") + ".", "info", "Expertise & Task Routing", true)
    const failures: string[] = []
    const failedIds: ProviderId[] = []
    const repliedIds: ProviderId[] = []
    const roundReplies: Array<{ name: string; text: string }> = []
    const runOne = async (id: ProviderId) => {
      // §92: the provider call starts FIRST, in the same tick as every
      // other agent's — the "started" event is bookkeeping and never
      // delays a call, and no agent ever sees a sibling's reply to
      // this message before answering (parallel, not in sequence).
      const rawPromise = callAgent(id, coordinator !== "none" && id === coordinator)
      // §257 (foto Miguel 22:37 Meta colgado): deadline por agente.
      // Si su proveedor no responde en 60s, sale con causa exacta
      // (proveedor + ms) y la ronda sigue con los demás; ningún
      // mensaje se queda pegado sin causa y salida.
      const resultPromise = Promise.race([
        rawPromise,
        new Promise<never>((_resolve, reject) => window.setTimeout(() => reject(new Error(AGENT_NAMES[id] + " sin respuesta de su proveedor en 60000 ms (deadline del turno; la ronda sigue con los demás agentes)")), 60000)),
      ])
      const deadlineTimer = window.setTimeout(() => { if (!firstTokenAt[id]) void addEvent(AGENT_NAMES[id] + " — 9s sin primer texto: sigue esperando al proveedor; si no responde, saldrá error visible con causa, no silencio.", "info", AGENT_NAMES[id], true, id) }, 9000)
      void resultPromise.finally(() => window.clearTimeout(deadlineTimer)).catch(() => {})
      void resultPromise.catch(() => {}) // the rejection is handled at the await below; this only marks it attended from the start
      await addEvent(AGENT_NAMES[id] + " empezó a trabajar" + (id === "muse" ? " · ruta Agent Gateway" : " · llamada real a su proveedor") + ".", "started", AGENT_NAMES[id], true, id)
      try {
        const result = await resultPromise
        if (removedDuringRoundRef.current.has(id)) { await addEvent(AGENT_NAMES[id] + " salió del tema durante la ronda — su respuesta pendiente se descartó, no entra al hilo.", "info", AGENT_NAMES[id], true, id); setWorkingIds((current) => current.filter((item) => item !== id)); return }
        for (const activity of result.activity) await addEvent(activity.summary, "completed", activity.source, true, id)
        if (result.bridgeNotice) {
          // §146: Amani no «respondió» — su petición quedó en el
          // buzón del Gateway de la Amani real. Evento honesto, sin
          // burbuja fingida ni marca de respondido.
          await addEvent(result.reply, "info", AGENT_NAMES[id], true, id)
          return
        }
        finalMessages = [...finalMessages, { id: crypto.randomUUID(), role: "assistant", content: result.reply, time: timeLabel(), agentId: id, ...(result.modelName ? { agentName: result.modelName } : {}), ...(result.provenance ? { provenance: result.provenance } : {}) }]
        roundReplies.push({ name: result.modelName || AGENT_NAMES[id], text: result.reply }); repliedIds.push(id); bumpUsage(id); setUsageTick((tick) => tick + 1); setMessages(finalMessages); saveLocal(threadId, finalMessages)
        await addEvent(AGENT_NAMES[id] + " terminó · resultado firmado abajo.", "completed", AGENT_NAMES[id], true, id)
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Connection error"
        failures.push(AGENT_NAMES[id] + ": " + reason)
        failedIds.push(id)
        await addEvent(AGENT_NAMES[id] + " se detuvo / error: " + reason + " — no sigue «trabajando». Queda la causa en el hilo.", "failed", AGENT_NAMES[id], true, id)
      }
      setWorkingIds((current) => current.filter((item) => item !== id))
      setWorkingSince((current) => { const next = { ...current }; delete next[id]; return next })
      setPartialText((current) => { const next = { ...current }; delete next[id]; return next })
      setLastMovementAt((current) => { const next = { ...current }; delete next[id]; return next })
    }
    // §92: ONE round, all at once — coordinated and free modes alike.
    // There is no second coordinator pass and no per-message report:
    // the coordinator synthesizes only when Miguel explicitly asks
    // for a synthesis, or at the closing summary (§90).
    await Promise.all(activeIds.filter((id) => !unconfiguredIds.includes(id)).map((id) => runOne(id))) // §246 sin llave se salta solo
    // §105 functional layer: the round's outcome becomes room state —
    // who replied, who failed, and the hung marks (a failed agent
    // stays marked until retried or reassigned; an agent that was
    // not called this round keeps its mark).
    const prevHung = salaRef.current.hung || []
    const nextHung = Array.from(new Set([...prevHung.filter((id) => !activeIds.includes(id)), ...failedIds]))
    updateSala({ lastTurnAt: new Date().toISOString(), lastReplied: repliedIds, lastFailed: failedIds, hung: nextHung })
    if (failedIds.length) setNotice("No respondió: " + failures.join(" · ") + " — la ronda siguió con los demás; reintenta ese agente o pasa su parte a otro.")
    // §92: the system folds this round into the rolling summary —
    // deterministically, with no extra agent call — and the thread
    // (the full record) is saved with it for the next turn.
    // §226: resultado, no solo respuesta — cierre firmado del
    // movimiento con quién entregó, quién falló y qué falta.
    await addEvent("RESULTADO — " + (repliedIds.length ? "entregó: " + repliedIds.map((id) => AGENT_NAMES[id]).join(", ") : "nadie entregó respuesta") + (failedIds.length ? " · falló/colgado: " + failedIds.map((id) => AGENT_NAMES[id]).join(", ") : "") + (interventionsRef.current.length ? " · tu intervención en el camino quedó registrada y entra en el próximo turno" : "") + ". La prueba es la respuesta firmada de cada agente arriba; publicar cualquier cambio espera tu aprobación.", failedIds.length && !repliedIds.length ? "failed" : "completed", "Sala en vivo", true)
    if (handoffQueueRef.current.length) { finalMessages = [...finalMessages, ...handoffQueueRef.current.filter((e) => !finalMessages.some((m) => m.id === e.id))]; handoffQueueRef.current = [] }
    applyRolling(threadId, buildRollingSummary(rollingRef.current, content, roundReplies, failures))
    setMessages(finalMessages); saveLocal(threadId, finalMessages)
    void saveCloud(threadId, participants, finalMessages, topicNotes, mode, coordinator)
    const lastReply = [...finalMessages].reverse().find((message) => message.role === "assistant")
    if (lastReply) speak(lastReply.content)
    setWorkingIds([]); setWorkingSince({}); setSending(false); liveAbortRef.current = null
  }

  const runDirectChat = async (content: string, att?: { name: string; type: string; dataUrl: string }, reply?: { id: string; author: string; content: string; agentId?: ProviderId }) => {
    const agent = threadFilter
    if (agent === "all" || !threadId || sending) return
    if (agent !== "muse" && !statuses[agent]?.configured) {
      setNotice(AGENT_NAMES[agent] + " is not connected yet. Add its provider key in Settings → AGENTS — API KEYS.")
      return
    }
    const prior = messages
      .filter((message) => message.role === "user" || message.role === "assistant")
      .slice(-24)
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(), role: "user", content, time: timeLabel(), channelAgentId: agent, ...(att ? { attachment: att } : {}), ...(reply ? { replyTo: { id: reply.id, author: reply.author, preview: clipDigest(reply.content, 220), ...(reply.agentId ? { agentId: reply.agentId } : {}) } } : {}),
    }
    // §231: el chat privado HEREDA el contexto del tema padre
    // (notas, resumen e historial reciente) además de su propio
    // historial. Antes arrancaba vacío al cambiar en el dropdown
    // y el agente respondía que no sabía de qué se hablaba.
    const team = teamContextRef.current
    const context = buildSalaContextBlock({
      brief: "[DIRECT PRIVATE CHAT — ONLY " + AGENT_NAMES[agent] + "]\n" + STANDING_BRIEF + "\n\n" + salaMemoText(buildSalaMemo({ notes: topicNotes || team?.topicNotes || "", messages: team ? [...team.messages, ...prior] : prior, agentNames: AGENT_NAMES })) + "\n\nThis is a one-to-one conversation. Answer as your own provider/model identity. Do not speak for another agent or claim another provider's identity.",
      notes: topicNotes || team?.topicNotes || "",
      rolling: rollingRef.current,
      teamRolling: team?.rollingSummary || "",
      teamHistory: team ? salaHistoryLines(team.messages, AGENT_NAMES) : "",
      history: salaHistoryLines(prior, AGENT_NAMES, 24),
    }) + "\n\n" + buildHandoffPacket({
      agentName: AGENT_NAMES[agent],
      messages: team ? [...team.messages, ...prior] : prior,
      notes: topicNotes || team?.topicNotes || "",
      rolling: rollingRef.current,
      roster: [{ name: AGENT_NAMES[agent], full: fullOn(agent) }],
      agentNames: AGENT_NAMES,
    })
    const payload: Array<{ role: string; content: string }> = trimSalaConversation([
      { role: "user", content: context },
      { role: "user", content: reply ? "[WHATSAPP REPLY — respond to this exact message]\nFrom: " + reply.author + "\nMessage ID: " + reply.id + "\nQuoted message:\n" + reply.content.slice(0, 6000) + "\n\nMiguel's reply:\n" + content : content },
    ])
    let nextMessages = [...messages, userMessage]
    setMessages(nextMessages)
    saveLocal(threadId, nextMessages)
    setSending(true)
    setWorkingIds([agent]); setWorkingSince({ [agent]: Date.now() }); setPartialText({}); setLastMovementAt({}); setLivePaused(false)
    liveAbortRef.current = new AbortController(); interventionsRef.current = []
    setNotice("")
    try {
      void saveCloud(threadId, [agent], nextMessages, topicNotes, "free", "none", "", agent, teamContextRef.current?.id) // §244 proveedor primero: el guardado no bloquea la respuesta
      nextMessages = [...nextMessages, { id: crypto.randomUUID(), role: "event", content: AGENT_NAMES[agent] + " empezó a trabajar" + (agent === "muse" ? " · ruta Agent Gateway" : " · llamada real a su proveedor") + ".", time: timeLabel(), at: Date.now(), eventStatus: "started", eventSource: AGENT_NAMES[agent], eventVerified: true, eventAgentId: agent }]
      setMessages(nextMessages); saveLocal(threadId, nextMessages)
      const result = await requestAgent(agent, payload, false, "free", false, true, att?.type.startsWith("image/") ? att.dataUrl : undefined, (text) => {
        const signalAt = Date.now()
        setLastMovementAt((current) => ({ ...current, [agent]: signalAt }))
        setPartialText((current) => ({ ...current, [agent]: ((current[agent] || "") + text).slice(-1200) }))
      })
      if (result.bridgeNotice) {
        // §231: el depósito en el Gateway queda como evento del hilo;
        // mientras no caiga la respuesta firmada, el estado dice
        // «esperando respuesta», nunca «nadie trabajando».
        nextMessages = [...nextMessages, { id: crypto.randomUUID(), role: "event", content: result.reply, time: timeLabel(), at: Date.now(), eventStatus: "info", eventSource: AGENT_NAMES[agent], eventVerified: true, eventAgentId: agent }]
        setMessages(nextMessages); saveLocal(threadId, nextMessages)
        void saveCloud(threadId, [agent], nextMessages, topicNotes, "free", "none", "", agent, teamContextRef.current?.id)
        setNotice("")
      } else {
        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.reply,
          time: timeLabel(),
          channelAgentId: agent,
          agentId: agent,
          agentName: result.modelName || AGENT_NAMES[agent],
          ...(result.provenance ? { provenance: result.provenance } : {}),
        }
        nextMessages = [...nextMessages, assistantMessage]
        setMessages(nextMessages)
        saveLocal(threadId, nextMessages)
        applyRolling(threadId, buildRollingSummary(rollingRef.current, content, [{ name: AGENT_NAMES[agent], text: result.reply }], []))
        void saveCloud(threadId, [agent], nextMessages, topicNotes, "free", "none", "", agent, teamContextRef.current?.id)
        if (voiceReply) speak(result.reply)
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Connection error"
      setNotice(AGENT_NAMES[agent] + " could not respond: " + reason)
    } finally {
      setWorkingIds([]); setWorkingSince({}); setLastMovementAt({}); setPartialText({}); liveAbortRef.current = null
      setSending(false)
    }
  }

  const openDirectChat = (agent: ProviderId) => {
    if (!threadId || sending) return
    setReplyTarget(null)
    if (threadFilter === "all") {
      teamContextRef.current = { id: threadId, messages, participants, topicNotes, mode, coordinatorId, routingMode, expertise, rollingSummary: rollingRef.current, sala: salaRef.current, savedSummary, roomOpen, closingRecord: closingRecordRef.current }
    }
    const parent = teamContextRef.current?.id || threadId
    const existingDirect = history.find((item) => item.topic_memory?.channelAgentId === agent && item.topic_memory?.parentThreadId === parent)
    let directId = readDirectThreadId(parent, agent) || existingDirect?.id || null
    if (!directId) directId = crypto.randomUUID()
    writeDirectThreadId(parent, agent, directId)
    const cloud = history.find((item) => item.id === directId)
    const directMessages = mergeThreadMessages(readLocal(directId), cloud?.messages || [])
    const initialMessages = directMessages
    setThreadFilter(agent)
    setThreadId(directId)
    setMessages(initialMessages)
    // §231: el resumen del hilo privado se restaura (nube/local) o
    // se siembra con el del tema padre — nunca arranca en blanco.
    applyRolling(directId, (typeof cloud?.topic_memory?.rollingSummary === "string" && cloud.topic_memory.rollingSummary) || readLocalRollingSummary(directId) || teamContextRef.current?.rollingSummary || rollingRef.current || "")
    setRoomOpen(false)
    setParticipants([agent])
    persistLocalThread(directId, [agent])
    setNotice("")
    if (!cloud) {
      saveLocal(directId, initialMessages)
      void saveCloud(directId, [agent], initialMessages, topicNotes, "free", "none", "", agent, parent)
    }
  }

  const returnToTeamChat = () => {
    const team = teamContextRef.current
    if (!team) { setThreadFilter("all"); setNotice(""); return }
    setThreadId(team.id)
    setMessages(team.messages)
    setParticipants(team.participants)
    setTopicNotes(team.topicNotes)
    setMode(team.mode)
    setCoordinatorId(team.coordinatorId)
    setRoutingMode(team.routingMode)
    setExpertise(team.expertise)
    applyRolling(team.id, team.rollingSummary)
    applySala(team.id, team.sala)
    setSavedSummary(team.savedSummary)
    closingRecordRef.current = team.closingRecord
    setRoomOpen(team.roomOpen)
    persistLocalThread(team.id, team.participants)
    setThreadFilter("all")
    setNotice("")
  }

  // §226: intervención en el camino — Miguel escribe mientras
  // trabajan; su mensaje entra a la línea con hora exacta, queda
  // guardado y entra en el próximo turno del agente. El acuse lo
  // escribe la Sala como evento del sistema, jamás fingiendo que
  // el agente ya lo leyó a mitad de su llamada.
  const intervene = async (content: string) => {
    if (!threadId) return
    interventionsRef.current = [...interventionsRef.current, content]
    const mine: ChatMessage = { id: crypto.randomUUID(), role: "user", content: "Miguel, en el camino: «" + content + "»", time: timeLabel(), at: Date.now() }
    const ack: ChatMessage = { id: crypto.randomUUID(), role: "event", content: "Intervención registrada " + timeLabel() + " — entra en el próximo turno de " + (workingIds.length ? workingIds.map((id) => AGENT_NAMES[id]).join(", ") : "los agentes") + " sin perder el trabajo. Pausa o reasigna si quieres detenerlo ahora.", time: timeLabel(), at: Date.now(), eventStatus: "info", eventSource: "Sala en vivo", eventVerified: true }
    const next = [...messages, mine, ack]
    setMessages(next); saveLocal(threadId, next)
    void saveCloud(threadId, participants, next)
  }
  const pauseLive = () => { setLivePaused(true); liveAbortRef.current?.abort() }
  const sendPanelMessage = async (panelAgent: ProviderId) => {
    const content = (panelInputs[panelAgent] || "").trim()
    if (!content || !threadId || sending) return
    const reply = replyTarget
    if ((reply?.agentId && reply.agentId !== panelAgent) || (reply?.panelAgentId && reply.panelAgentId !== panelAgent)) return
    const recipient = reply?.agentId || reply?.panelAgentId || panelAgent
    setPanelInputs((current) => ({ ...current, [panelAgent]: "" }))
    setReplyTarget(null)
    await runRound(content, {
      forceIds: [recipient],
      targetAgentId: recipient,
      ...(reply ? { replyTo: reply } : {}),
    })
  }

  const send = async () => {
    const att = attachment || undefined
    const content = input.trim() || (att ? "📎 " + att.name : "")
    if (!content || !threadId) return
    const reply = replyTarget
    setReplyTarget(null)
    setAttachment(null)
    if (sending) { if (reply) setReplyTarget(reply); setInput(""); await intervene(content); return }
    // §113 (Parte 1.3): the slash commands are the room's own quick
    // shortcuts — they never go out as a message to the team.
    if (content.startsWith("/") && threadFilter === "all") {
      const command = content.split(/\s+/)[0].toLowerCase()
      setInput("")
      if (command === "/resumen") { await postAutoSummary(); return }
      if (command === "/ideas") { await runIdeas(); return }
      setNotice("Comandos de la sala: /resumen — el resumen automático con los puntos importantes, al instante · /ideas — agent proposals sobre el brief.")
      return
    }
    setInput("")
    if (threadFilter !== "all") await runDirectChat(content, att, reply || undefined)
    else await runRound(content, { attachment: att, ...(reply ? { replyTo: reply, ...((reply.agentId || reply.panelAgentId) ? { forceIds: [reply.agentId || reply.panelAgentId as ProviderId], targetAgentId: reply.agentId || reply.panelAgentId } : {}) } : {}) })
  }

  const newConversation = () => {
    setReplyTarget(null); setPanelInputs({}); setMultiPanelView(false)
    const nextId = crypto.randomUUID()
    teamContextRef.current = null
    setThreadFilter("all")
    // §115: una conversación nueva también nace con todos los
    // agentes apagados — la selección anterior no se hereda sola.
    persistLocalThread(nextId, [])
    setThreadId(nextId)
    setThreadFilter("all")
    setParticipants([])
    setMessages([])
    setTopicNotes("")
    setSavedSummary("")
    closingRecordRef.current = null
    applyRolling(nextId, "")
    applySala(nextId, {})
    setRoomOpen(false)
    setCloudState("saving") // §246 tema nuevo: guardando, no falsa alarma de nube caída
    setNotice("")
    setTopicSearch(""); setMemoCorrection("")
    saveLocal(nextId, [])
    void saveCloud(nextId, [], [], "", mode, coordinatorId)
  }

  const openConversation = (item: Conversation) => {
    setReplyTarget(null); setPanelInputs({})
    const channelAgent = typeof item.topic_memory?.channelAgentId === "string" && AGENTS.some((agent) => agent.id === item.topic_memory?.channelAgentId) ? item.topic_memory.channelAgentId as ProviderId : null
    if (channelAgent) {
      const parent = typeof item.topic_memory?.parentThreadId === "string" ? item.topic_memory.parentThreadId : null
      const parentItem = parent ? history.find((entry) => entry.id === parent) : null
      teamContextRef.current = parent ? { id: parent, messages: parentItem?.messages || readLocal(parent), participants: activeRosterFromTopicMemory(parentItem?.topic_memory, AGENTS.map((a) => a.id)) as SpecialistId[], topicNotes: typeof parentItem?.topic_memory?.notes === "string" ? parentItem.topic_memory.notes : readLocalTopicNotes(parent), mode: parentItem?.topic_memory?.mode === "free" ? "free" : "coordinated", coordinatorId: parentItem?.topic_memory?.coordinatorId === "none" ? "none" : (parentItem?.topic_memory?.coordinatorId as ProviderId) || "openai", routingMode: parentItem?.topic_memory?.routingMode === "automatic" || parentItem?.topic_memory?.routingMode === "collaborative" ? parentItem.topic_memory.routingMode : "manual", expertise: parentItem?.topic_memory?.expertise && typeof parentItem.topic_memory.expertise === "object" ? { ...DEFAULT_SPECIALTIES, ...(parentItem.topic_memory.expertise as ExpertiseMap) } : DEFAULT_SPECIALTIES, rollingSummary: typeof parentItem?.topic_memory?.rollingSummary === "string" ? parentItem.topic_memory.rollingSummary : readLocalRollingSummary(parent), sala: readSala(parentItem?.topic_memory?.sala) || readLocalSala(parent), savedSummary: typeof parentItem?.topic_memory?.summary === "string" ? parentItem.topic_memory.summary : "", roomOpen: Boolean((readSala(parentItem?.topic_memory?.sala) || readLocalSala(parent))?.createdAt), closingRecord: typeof parentItem?.topic_memory?.summary === "string" && parentItem.topic_memory.summary ? { summary: parentItem.topic_memory.summary, archivedAt: typeof parentItem.topic_memory.archivedAt === "string" ? parentItem.topic_memory.archivedAt : "" } : null } : null
      if (parent) writeDirectThreadId(parent, channelAgent, item.id)
      setThreadFilter(channelAgent)
    } else {
      teamContextRef.current = null
      setThreadFilter("all")
    }
    setThreadId(item.id)
    // §233: reabrir un tema restaura su roster ACTIVATE guardado.
    setParticipants(channelAgent ? [channelAgent] : activeRosterFromTopicMemory(item.topic_memory, AGENTS.map((a) => a.id)) as SpecialistId[])
    setTopicNotes(typeof item.topic_memory?.notes === "string" ? item.topic_memory.notes : readLocalTopicNotes(item.id)); setMemoCorrection(typeof item.topic_memory?.memoCorrection === "string" ? item.topic_memory.memoCorrection : "")
    setSavedSummary(typeof item.topic_memory?.summary === "string" ? item.topic_memory.summary : "")
    closingRecordRef.current = typeof item.topic_memory?.summary === "string" && item.topic_memory.summary
      ? { summary: item.topic_memory.summary, archivedAt: typeof item.topic_memory?.archivedAt === "string" ? item.topic_memory.archivedAt : "" }
      : null
    applyRolling(item.id, (typeof item.topic_memory?.rollingSummary === "string" && item.topic_memory.rollingSummary) || readLocalRollingSummary(item.id))
    applySala(item.id, channelAgent ? {} : (readSala(item.topic_memory?.sala) || readLocalSala(item.id)))
    setRoomOpen(channelAgent ? false : true)
    setMode(item.topic_memory?.mode === "free" ? "free" : "coordinated")
    setCoordinatorId(item.topic_memory?.coordinatorId === "none" ? "none" : (item.topic_memory?.coordinatorId as ProviderId) || "openai")
    setRoutingMode(item.topic_memory?.routingMode === "automatic" || item.topic_memory?.routingMode === "collaborative" ? item.topic_memory.routingMode : "manual")
    setExpertise(item.topic_memory?.expertise && typeof item.topic_memory.expertise === "object" ? { ...DEFAULT_SPECIALTIES, ...(item.topic_memory.expertise as ExpertiseMap) } : DEFAULT_SPECIALTIES)
    persistLocalThread(item.id, channelAgent ? [channelAgent] : activeRosterFromTopicMemory(item.topic_memory, AGENTS.map((a) => a.id)) as SpecialistId[])
    const mergedOpen = mergeThreadMessages(readLocal(item.id), item.messages || [])
    setMessages(mergedOpen); saveLocal(item.id, mergedOpen)
    setCloudState("saved")
    setNotice("")
  }

  const statusText = !statusLoaded ? "Checking saved provider keys…" : statusError ? statusError : (mode === "coordinated" ? (AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " coordinates this topic.") : (coordinatorId === "none" ? "You direct this free conversation." : AGENT_NAMES[coordinatorId] + " coordinates the free conversation."))

  const renderParticipant = (agent: typeof AGENTS[number]) => {
    const selected = threadFilter === "all" ? participants.includes(agent.id) : (teamContextRef.current?.participants || []).includes(agent.id)
    const ready = agentCanToggleActivate(agent.id, statuses[agent.id]?.configured === true, selected)
    const quota = quotaFor(agent.id)
    return (
      <button key={agent.id} type="button" role="switch" aria-checked={selected}
        aria-label={"Include " + agent.name + " in this conversation"}
        onClick={() => void toggleParticipant(agent.id)}
        className={"flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition " +
          (selected ? "text-white" : "border-white/[0.06] bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]") +
          (sending ? " cursor-not-allowed opacity-50" : "")}
        style={selected ? { borderColor: AGENT_COLORS[agent.id] + "73", background: "linear-gradient(135deg, " + AGENT_COLORS[agent.id] + "30, " + AGENT_COLORS[agent.id] + "12)" } : undefined}>
        <AgentAvatar id={agent.id} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold" style={{ color: AGENT_COLORS[agent.id] }}>{agent.name}</span>
          <span className="block truncate text-[14px] text-slate-400">{ready ? agent.description : agent.id === "antigravity" ? "Not connected · runs on the Gemini key — add it in Settings → AGENTS — API KEYS" : "Not connected · add provider key in Settings → AGENTS — API KEYS"}</span>
          <span className="mt-1 block">{renderQuotaLight(agent.id)}</span>
        </span>
        <span className={"flex shrink-0 items-center gap-1.5 text-[14px] font-semibold " + (quota.state === "needs-key" ? "text-amber-300" : quota.state === "exhausted" ? "text-rose-300" : selected ? "text-emerald-300" : "text-slate-500")}>
          <span className={"h-1.5 w-1.5 rounded-full " + (quota.state === "needs-key" ? "bg-amber-300" : quota.state === "exhausted" ? "bg-rose-400" : selected ? "bg-emerald-400" : "bg-slate-500")} />
          {quota.state === "needs-key" ? "Needs key" : quota.state === "exhausted" ? "Quota used" : selected ? "Active" : "Key saved"}
        </span>
      </button>
    )
  }

  // §226: estado honesto por agente — trabajando solo si hay una
  // llamada real corriendo; llave guardada jamás se disfraza de
  // trabajo. Amani (muse) es una agente más, por Agent Gateway, y
  // solo trabaja cuando Miguel la selecciona.
  const liveStatus = (id: ProviderId): { label: string; cls: string } => {
    if (workingIds.includes(id)) {
      const since = workingSince[id]
      const secs = since ? Math.max(0, Math.floor((nowTick - since) / 1000)) : 0
      return { label: "● Trabajando ahora desde las " + (since ? exactTime(since) : "") + " · " + secs + "s" + (secs > 45 ? " · sin respuesta todavía" : ""), cls: "text-emerald-600" }
    }
    if ((sala.hung || []).includes(id) || (sala.lastFailed || []).includes(id)) return { label: "⚠ Error / colgado — revisa el motivo en la línea", cls: "text-rose-600" }
    if ((sala.paused || []).includes(id)) return { label: "⏸ En pausa — no está trabajando", cls: "text-amber-600" }
    if ((sala.lastReplied || []).includes(id)) return { label: "✓ Terminó su último turno · resultado abajo", cls: "text-emerald-600" }
    if (!statuses[id]?.configured) return { label: id === "muse" ? "Agent Gateway sin conectar — no está trabajando" : "Sin llave — no está trabajando", cls: "text-amber-600" }
    if (participants.includes(id) || threadFilter === id) return { label: "○ Esperando — no está trabajando", cls: "text-slate-500" }
    return { label: (id === "muse" ? "Agent Gateway conectado" : "Llave guardada") + " — no está trabajando", cls: "text-amber-600" }
  }
  const liveAgents = AGENTS.filter((agent) => participants.includes(agent.id) || workingIds.includes(agent.id) || threadFilter === agent.id || statuses[agent.id]?.configured).slice(0, 8)
  // §229 (Miguel 2026-12-13 09:43–09:48 EST): cuadrito de 1–2
  // líneas por agente TRABAJANDO, cambiando en tiempo real con su
  // último movimiento real del hilo (archivo/rama/deployment tal
  // como el evento lo trae). Sin movimiento real no se inventa:
  // dice que espera el primer paso. Quieto = no trabaja.
  const lastMovement = (id: ProviderId) => [...messages].reverse().find((m) => m.role === "event" && (m.eventAgentId === id || m.eventSource === AGENT_NAMES[id]))?.content || ""
  const isFull = (id: ProviderId) => FULL_TOOLS.every((k) => permissions[`${id}:${k}`] === true) || LEGACY_FULL_TOOLS.every((k) => permissions[`${id}:${k}`] === true)
  const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant")
  // §231: Amani (muse) responde por el Gateway, no en la llamada:
  // si su turno se depositó y aún no cae su respuesta firmada, la
  // Sala está ESPERANDO — decir «nadie trabajando» era falso.
  const awaitingAmaniAt = (() => {
    let at: number | null = null
    for (const m of messages) {
      if (m.role === "assistant" && m.agentId === "muse") at = null
      else if (m.role === "event" && m.eventAgentId === "muse" && (m.eventStatus === "started" || /Gateway/.test(m.content))) at = m.at || at || Date.now()
    }
    return at
  })()
  const topicMemo = buildSalaMemo({ title: history.find((item) => item.id === threadId)?.title, notes: topicNotes, messages, agentNames: AGENT_NAMES, correction: memoCorrection })
  const publishCandidate = !sending && lastAssistant && /(publicar|publish|deployment|commit|pull request|PR #)/i.test(lastAssistant.content) ? lastAssistant : null

  return (
    <div data-sala-redesign="light" className="fixed inset-0 flex h-[100dvh] min-h-0 flex-col overflow-hidden bg-[#F4F7FB] text-slate-900"><style>{"html,body{background:#F4F7FB !important}"}</style>
      {/* §119: si esta copia de la Sala es vieja y ya gastó su
          recarga única (ver el chequeo de versión), el banner ofrece
          el enlace bueno — nunca un bucle de recargas. */}
      {staleSha && !staleClosed && (
        <div className="flex shrink-0 items-center gap-2 border-b border-white/10 bg-[#F5C518] px-3 py-2 text-[14px] font-semibold text-[#0B2A4A]">
          <AlertCircle size={14} className="shrink-0" />
          <span className="flex-1">Old copy of the room. Open the current one: <a href="https://claris-lime.vercel.app/agents" className="font-bold underline">claris-lime.vercel.app/agents</a> (prod {staleSha}).</span>
          <button type="button" onClick={() => setStaleClosed(true)} aria-label="Dismiss" className="shrink-0 px-1 text-[#0B2A4A]/70">✕</button>
        </div>
      )}
      <header className="flex min-h-[52px] shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-1.5 shadow-sm sm:px-6" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 4px)" }}>
        {/* §116: la salida de la Sala es un botón GRANDE y con NOMBRE —
            «← CRM» en pastilla dorada, siempre visible en el header:
            antes era una flecha sola de 40px sin texto que volvía a la
            portada (TODAY), y dentro del chat Miguel no encontraba
            cómo regresar. El enlace lleva /?go=crm y la raíz de la
            app abre directo en la pestaña CRM (ver copiloto-app).
            §119: el header suma además el inset superior de la
            pantalla (safe-area) — la ruta /agents NO pasa por la
            raíz de la app, que es la dueña del margen superior, y
            sin esto la pastilla podía quedar bajo la isla o la
            barra de estado en la app de pantalla de inicio. */}
        <a href="/?go=crm" className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#F5C518] px-4 text-sm font-extrabold text-[#0B2A4A] shadow-sm hover:bg-[#FFD84D]" aria-label="Volver al CRM" title="Volver al CRM"><ArrowLeft size={20} /> CRM</a>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[17px] font-bold leading-5 tracking-tight text-[#172B45] sm:text-xl">Sala de Agentes</div>
          <div className="flex items-center gap-1.5 truncate text-[15px] font-semibold text-slate-600"><span className={"h-1.5 w-1.5 shrink-0 rounded-full " + (cloudState === "saved" ? "bg-emerald-400" : "bg-amber-300")} />{cloudState === "saved" ? "Guardado ✓" + (lastSavedAt ? " " + lastSavedAt : "") : cloudState === "saving" ? "Guardando…" : cloudState === "local" ? "Guardado en este teléfono — la nube no respondió" : "Conectando"} · {workingIds.length ? "● " + workingIds.length + " trabajando ahora · movimiento en vivo" : awaitingAmaniAt ? "● Amani — esperando su respuesta firmada" : "○ Esperando tu mensaje"} · {participants.length} en el tema</div>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[14px] text-slate-600 lg:flex"><ShieldCheck size={14} className="text-emerald-400" /> Topic-scoped workspace</div>
        <div className="relative shrink-0">
          <button type="button" onClick={() => setTeamMenuOpen((value) => !value)} aria-haspopup="true" aria-expanded={teamMenuOpen} aria-label="Agents: activate and permissions" title="Agents — ACTIVATE / PERMISSIONS FULL" className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-[14px] font-semibold text-slate-700 hover:bg-slate-50"><span aria-hidden="true" className="text-base leading-none">👤</span> <span className="text-[15px]">Agents</span><ChevronDown size={13} className={teamMenuOpen ? "rotate-180 transition" : "transition"} /></button>
          {/* §254 (foto Miguel 22:06): panel a TODO el ancho útil, fijo
              de borde a borde; antes flotaba anclado al botón Agents
              y el switch FULL quedaba cortado fuera de pantalla. */}
          {teamMenuOpen && (
            <div className="fixed inset-x-2 top-[calc(env(safe-area-inset-top,0px)+60px)] z-40 mx-auto max-h-[78dvh] w-auto max-w-[440px] overflow-x-hidden overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-slate-800 shadow-2xl">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[14px] font-semibold tracking-[0.16em] text-slate-400">ALL AGENTS</span>
                <button type="button" onClick={() => setTeamMenuOpen(false)} className="rounded-md px-2 py-1 text-[14px] font-semibold text-slate-600 hover:bg-slate-100">Close</button>
              </div>
              <p className="px-2 pb-2 text-[14px] leading-4 text-slate-500"><strong>Enciende 1, 2 o 3 agentes</strong> con ACTIVATE y hablan en este mismo chat, cada uno con su cuadrito y su respuesta firmada. <strong>ACTIVATE</strong> = participa y opina. <strong>PERMISSIONS FULL</strong> = real server tools under your instruction: registry, search/read repo, modify files (branch+PR, or direct to main), compile via CI, subir a main/deploy only when you authorize publishing, Vercel/Supabase operative. Opinion only without FULL: it does not touch code. Tap a name (Chat) to open its own conversation.</p>
              <div className={"mb-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 " + (services?.accessEnabled ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900")}>
                <span className="text-[15px] font-bold">Master — todos los switches: {services?.accessEnabled ? "acceso a llaves ON" : "acceso a llaves OFF"}. Apagar apaga ACTIVATE + FULL de los 21; Encender los abre todos.</span>
                <button type="button" onClick={() => void toggleMasterAll()} className="min-h-10 shrink-0 rounded-full bg-[#173B63] px-4 text-[15px] font-bold text-white">{services?.accessEnabled ? "Apagar todos" : "Encender todos"}</button>
              </div>
              <button type="button" onClick={() => void probeActiveAgents()} disabled={probing} className="mb-2 min-h-10 w-full rounded-full border border-slate-300 px-4 text-[15px] font-bold text-slate-700 disabled:opacity-50">{probing ? "Probando activos…" : "Probar activos (ms reales + modelo)"}</button>
              {/* §252: el aviso del switch se ve DENTRO del menú; antes
                  quedaba tapado detrás y el switch parecía no prender. */}
              {notice && <div className="mb-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[14px] leading-5 text-amber-900">{notice}</div>}
              <div className="space-y-1">
                {AGENTS.map((agent) => {
                  const selected = (threadFilter === "all" ? participants : (teamContextRef.current?.participants || [])).includes(agent.id)
                  const ready = agentCanToggleActivate(agent.id, statuses[agent.id]?.configured === true, selected)
                  const full = isFull(agent.id)
                  const working = workingIds.includes(agent.id)
                  // §252 tarjetas compactas (foto Miguel 21:55: texto
                  // palabra por línea, tarjeta enorme): nombre y estado
                  // a todo el ancho arriba, controles en una sola fila
                  // abajo. Aplica a TODOS los agentes.
                  return (
                    <div key={agent.id} className="w-full rounded-xl px-2.5 py-2" style={selected ? { backgroundColor: AGENT_COLORS[agent.id] + "1f", boxShadow: "inset 0 0 0 1px " + AGENT_COLORS[agent.id] + "59" } : undefined}>
                      <div className="flex items-center gap-2">
                        <AgentAvatar id={agent.id} size={28} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold leading-5" style={{ color: AGENT_COLORS[agent.id] }}>{agent.name} <span className="font-semibold text-slate-500">· {working ? "● working now" : !selected ? "off" : full ? "can modify (FULL)" : "opinion only"}</span></span>
                          <span className="block truncate text-[14px] leading-4 text-slate-500">{agent.id} · {statuses[agent.id]?.configured ? "configurado" : "No disponible — no probado"}{health[agent.id] ? " · " + health[agent.id] : ""} · {full ? "FULL ON" : "FULL OFF"}</span>
                        </span>
                        {agent.id === "muse" ? <span className="shrink-0 text-[14px] font-semibold text-slate-500">Gateway</span> : <a href={AGENT_KEY_LINKS[agent.id]} target="_blank" rel="noreferrer" className="shrink-0 text-[14px] font-semibold text-sky-700 underline decoration-dotted underline-offset-2">{agent.id === "antigravity" ? "Gemini key ↗" : "Get key ↗"}</a>}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                        <span className="flex items-center gap-1.5">
                          {selected && <button type="button" onClick={() => setAgentRoles((r) => ({ ...r, [agent.id]: r[agent.id] === "audita" ? "trabaja" : "audita" }))} className="min-h-8 shrink-0 rounded-full bg-sky-100 px-2.5 text-[14px] font-bold text-sky-900" aria-label={"Rol de " + agent.name}>{agentRoles[agent.id] === "audita" ? "Audita" : "Trabaja"}</button>}
                          <button type="button" onClick={() => { if (ready && !sending) { openDirectChat(agent.id); setTeamMenuOpen(false); setNotice("") } }} disabled={!ready || sending} className="min-h-8 shrink-0 rounded-full border border-slate-300 px-3 text-[14px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">Chat</button>
                        </span>
                        <span className="ml-auto flex shrink-0 items-center gap-3">
                          <span className="flex items-center gap-1.5">
                            <span className="text-[14px] font-bold tracking-wide text-emerald-700">ACTIVATE</span>
                            <button type="button" role="switch" aria-checked={selected} aria-label={"ACTIVATE " + agent.name + " to participate and give its opinion"} onClick={() => void toggleParticipant(agent.id)} className={"relative h-7 w-12 shrink-0 rounded-full transition " + (selected ? "bg-emerald-500" : "bg-slate-400")}>
                              <span className={"absolute top-1 h-5 w-5 rounded-full bg-white shadow " + (selected ? "left-6" : "left-1")} />
                            </button>
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="text-[14px] font-bold tracking-wide text-amber-700">FULL</span>
                            <button type="button" role="switch" aria-checked={full} aria-label={"PERMISSIONS FULL for " + agent.name + ": read repo, modify, compile (CI), subir a main/deploy with your publish word, Vercel, Supabase"} onClick={() => void setFullAccess(agent.id, !full)} className={"relative h-7 w-12 shrink-0 rounded-full transition " + (full ? "bg-amber-400" : "bg-slate-400")}>
                              <span className={"absolute top-1 h-5 w-5 rounded-full bg-white shadow " + (full ? "left-6" : "left-1")} />
                            </button>
                          </span>
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        <button type="button" onClick={() => setAccessOpen((value) => !value)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Room controls and agent settings"><Settings size={19} /></button>
      </header>

      <main className="flex min-h-0 w-full flex-1 overflow-hidden">
        <aside className={"fixed inset-y-0 left-0 z-50 flex w-[min(90vw,360px)] shrink-0 flex-col overflow-y-auto border-r border-slate-800 bg-[#0B2440] p-3 md:flex shadow-2xl transition-transform " + (accessOpen ? "translate-x-0" : "-translate-x-full pointer-events-none")} style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)" }}>
          <div className="mb-3 flex justify-end"><button type="button" onClick={() => setAccessOpen(false)} className="flex min-h-10 items-center gap-2 rounded-full border border-white/15 px-3 text-[14px] font-semibold text-slate-200"><X size={14} /> Close controls</button></div>
          <div className="mb-3 px-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[22px] font-bold tracking-tight text-white">Agentes</span>
              <span className="rounded-full bg-[#F5C518] px-3 py-1 text-[14px] font-bold text-[#0A2540]">Agent roster</span>
            </div>
            <div className="mt-0.5 text-[14px] text-slate-400">{participants.length} in this topic · {AGENTS.filter((agent) => statuses[agent.id]?.configured).length} configured</div>
          </div>
          <div className="mb-2 px-2 text-[14px] font-semibold tracking-[0.16em] text-slate-500">WORKING MODE</div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setMode("coordinated")} disabled={sending} className={"rounded-lg border px-2 py-2 text-[14px] " + (mode === "coordinated" ? "border-[#F5C518] bg-[#F5C518]/15 text-amber-200" : "border-slate-700 text-slate-400")}>Coordinator-led</button>
            <button type="button" onClick={() => setMode("free")} disabled={sending} className={"rounded-lg border px-2 py-2 text-[14px] " + (mode === "free" ? "border-[#F5C518] bg-[#F5C518]/15 text-amber-200" : "border-slate-700 text-slate-400")}>Free conversation</button>
          </div>
          <label className="mb-1 block text-[14px] font-semibold tracking-[0.16em] text-slate-500">ASSIGN COORDINATOR</label>
          <select value={coordinatorId} onChange={(event) => setCoordinatorId(event.target.value as ProviderId | "none")} disabled={sending} className="mb-3 w-full rounded-lg border border-slate-700 bg-[#0E2C4E] px-3 py-2 text-[14px] text-slate-200">
            {mode === "free" && <option value="none">No coordinator — I direct the team</option>}
            {Object.entries(AGENT_NAMES).map(([id, name]) => <option key={id} value={id} disabled={!statuses[id as ProviderId]?.configured}>{name}{statuses[id as ProviderId]?.configured ? "" : " · add API key in Settings"}</option>)}
          </select>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="mb-2 text-[14px] font-semibold text-slate-100">EXPERTISE & TASK ROUTING</div>
            <label htmlFor="sala-routing-mode" className="mb-1 block text-[14px] font-semibold tracking-[0.12em] text-slate-500">HOW SHOULD THE ROOM CHOOSE?</label>
            <select id="sala-routing-mode" value={routingMode} onChange={(event) => setRoutingMode(event.target.value as RoutingMode)} disabled={sending} className="mb-2 w-full rounded-lg border border-slate-700 bg-[#0A2038] px-3 py-2.5 text-[14px] text-slate-100">
              <option value="manual">Manual — use only my ON switches</option><option value="automatic">Automatic — choose the best specialist</option><option value="collaborative">Collaborative — up to 3 specialists + Coordinator</option>
            </select>
            <p className="mb-3 text-[14px] leading-4 text-slate-400">Automatic modes can call any connected agent whose key or Gateway route is configured. They do not grant project or production permissions.</p>
            <div className="mb-2 text-[14px] font-semibold tracking-[0.12em] text-slate-500">EDIT EACH AGENT\u2019S SPECIALTIES</div>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">{AGENTS.map((agent) => <label key={agent.id} className="block"><span className="mb-1 block text-[14px] font-semibold" style={{ color: AGENT_COLORS[agent.id] }}>{agent.name}</span><input aria-label={agent.name + " specialties"} value={expertise[agent.id] || ""} onChange={(event) => setExpertise((current) => ({ ...current, [agent.id]: event.target.value.slice(0, 240) }))} placeholder="Comma-separated topics and keywords" className="min-h-9 w-full rounded-lg border border-slate-700 bg-[#0A2038] px-2.5 text-[14px] text-slate-100 outline-none focus:border-[#F5C518]" /></label>)}</div>
            <button type="button" onClick={() => { if (threadId) { if (threadFilter !== "all") void saveCloud(threadId, [threadFilter], messages, topicNotes, "free", "none", "", threadFilter, teamContextRef.current?.id); else void saveCloud(threadId, participants, messages) } }} disabled={!threadId || sending} className="mt-3 min-h-10 w-full rounded-lg border border-[#F5C518]/50 px-3 py-2 text-[14px] font-semibold text-[#F5C518] disabled:opacity-40">Save routing and specialties</button>
          </div>
          <div className="mb-2 mt-3 px-2 text-[14px] font-semibold tracking-[0.16em] text-slate-500">INCLUDE TEAM MEMBERS</div>
          <div className="space-y-1">{AGENTS.map(renderParticipant)}</div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="mb-1 flex items-center gap-2 text-[14px] font-semibold text-slate-300"><ShieldCheck size={14} className="text-emerald-400" /> Memory isolation</div>
            <p className="text-[14px] leading-5 text-slate-500">Each provider receives this topic&apos;s pinned brief, its rolling summary and your new message — never the full transcript, and never other topics.</p>
          </div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-slate-300"><Wifi size={14} /> Server access</div>
            <p className="mb-2 text-[14px] leading-5 text-slate-500">One switch per agent below. ON = limited access: that agent may read GitHub, Vercel and Supabase and prepare a code change ONLY for the exact instruction you authorize in this topic. OFF = it cannot modify or upload anything.</p>
                        <p className="mt-2 text-[14px] leading-4 text-slate-500">{services?.accessEnabled ? "Server access is ON." : "Server access is OFF — turn on \u201cService-key access\u201d in the Chat with Amani panel, or no switch can upload."} GitHub key {services?.github.configured ? "ready" : "MISSING — paste it in Settings \u2192 SERVICE KEYS"} · Vercel {services?.vercel.configured ? "ready" : "not configured"} · Supabase {services?.supabase.configured ? "ready" : "not configured"}.</p>
          </div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="flex items-center justify-between gap-3">
              <div><div className="text-[15px] font-bold text-slate-100">Master — todos los switches</div>
              <div className="text-[14px] leading-4 text-slate-500">{services?.accessEnabled ? "ON — agents with FULL may use the service keys for your exact authorized instruction." : "OFF — no agent can use GitHub/Vercel/Supabase keys, even with FULL on."}</div></div>
              <button type="button" role="switch" aria-checked={services?.accessEnabled === true} aria-label="Master: apagar o encender todos los switches ACTIVATE y FULL" onClick={() => void toggleMasterAll()} className={"relative h-9 w-16 shrink-0 rounded-full " + (services?.accessEnabled ? "bg-emerald-500" : "bg-slate-600")}><span className={"absolute top-1 h-7 w-7 rounded-full bg-white " + (services?.accessEnabled ? "left-8" : "left-1")} /></button>
            </div>
            <div className="mt-3 text-[15px] font-bold text-slate-100">Who did what — agent audit</div>
            {agentAudit.length ? <div className="mt-1 max-h-48 space-y-1 overflow-y-auto">{agentAudit.map((e, i) => <div key={i} className="rounded-lg bg-[#0A2038] px-2.5 py-1.5 text-[14px] leading-4 text-slate-300"><strong>{AGENT_NAMES[e.agent as ProviderId] || e.agent}</strong> · {e.kind} · {e.at ? new Date(e.at).toLocaleString() : ""}<br />{e.text}</div>)}</div>
            : <p className="mt-1 text-[14px] leading-4 text-slate-500">No agent service action recorded yet. Uploads, denials and live reads will appear here with agent and time.</p>}
          </div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
            <div className="mb-2 text-[15px] font-bold text-slate-100">FULL access — one switch per agent</div>
            {renderToolPermissions()}
            <p className="mt-2 text-[14px] leading-4 text-slate-500">The change goes to a review branch + Pull Request — never straight to main, never deployed without your approval. Keys never reach the agent — they stay on the server.</p>
          </div>
          <div className="mt-auto pt-3 text-[14px] leading-5 text-slate-600">Amani is a participant in this room like every agent (§146): she is the SAME Amani from the main chat. Miguel turns her on with her switch; her turn deposits his message in her Agent Gateway inbox (identity “muse”) and her real answer lands back in this thread with her name and color — no other engine answers in her place, and she needs no provider key.</div>
        </aside>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Room controls are available from the compact Settings and Team menus. */}

          <div className="flex min-h-[40px] shrink-0 flex-nowrap items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-3 py-1 sm:px-6 md:min-h-[58px] md:py-2">
            <div className="hidden h-10 w-10 items-center justify-center rounded-2xl text-[#0A2540] md:flex" style={{ background: "linear-gradient(135deg, #FFC82E, #F5C518)" }}><Sparkles size={19} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setConvMenuOpen((v) => !v)} aria-haspopup="true" aria-expanded={convMenuOpen} aria-label="Choose a conversation" title="Choose a conversation" className="flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-0.5 text-left hover:bg-slate-100">
                  <h1 className="truncate text-base font-bold text-[#172B45] sm:text-lg">{threadFilter === "all" ? "Team conversation" : AGENT_NAMES[threadFilter]}</h1>
                  <ChevronDown size={16} className={"shrink-0 text-slate-500 " + (convMenuOpen ? "rotate-180 transition" : "transition")} />
                </button>
                <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[14px] text-slate-600 md:inline">{threadFilter === "all" ? (mode === "coordinated" ? AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " coordinates" : (coordinatorId === "none" ? "You lead" : AGENT_NAMES[coordinatorId] + " leads")) : "Private chat"}</span>
              </div>
              <p className="text-[14px] text-slate-500 max-md:hidden">{threadFilter === "all" ? statusText : "A separate conversation with " + AGENT_NAMES[threadFilter] + ". Other agents are not included."}</p>
              <p className={"mt-1 hidden text-[14px] md:block " + (cloudState === "saved" ? "text-emerald-400" : cloudState === "local" ? "text-amber-300" : "text-slate-500")}>{cloudState === "saved" ? "Topic archive connected" + (lastSavedAt ? " · " + lastSavedAt : "") : cloudState === "saving" ? "Saving to topic archive…" : cloudState === "local" ? "Local-only / archive pending" : "Checking topic storage…"}</p>
            </div>
            {threadFilter === "all" && <button type="button" onClick={() => void createRoom()} disabled={sending || summaryBusy} className="flex h-9 items-center gap-2 rounded-xl bg-[#173B63] px-3 text-[14px] font-semibold text-white hover:bg-[#214D7A] disabled:cursor-not-allowed disabled:opacity-40 md:flex" aria-label="Crear sala con un clic"><Users size={14} /> <span className="hidden sm:inline">CREATE ROOM</span></button>}
            {threadFilter === "all" && <button type="button" onClick={() => void startDebate()} disabled={sending || !threadId || !participants.length} className="flex h-9 items-center gap-2 rounded-lg border border-[#F5C518]/60 px-3 text-[14px] font-bold text-[#F5C518] hover:bg-[#F5C518]/10 disabled:cursor-not-allowed disabled:opacity-40 md:flex" aria-label="Iniciar debate: el mismo brief a todos los agentes a la vez"><Zap size={14} /> <span className="hidden sm:inline">START DEBATE</span></button>}
            {/* §112 (Mera's flow, point 5): INICIAR and FINALIZAR sit
                together above the chat. FINALIZAR carries the same
                gate as the progress panel's — every agent's check —
                and writes the summary of agreements into the thread. */}
            {threadFilter === "all" && <button type="button" onClick={() => void finalizeProject()} disabled={!salaCanFinalize || finalizeBusy || sending} className={"flex h-9 items-center gap-2 rounded-lg px-3 text-[14px] font-bold disabled:cursor-not-allowed disabled:opacity-40 md:flex " + (salaCanFinalize ? "bg-[#F5C518] text-[#0B2A4A] hover:bg-[#FFD84D]" : "border border-slate-700 text-slate-400")} aria-label="Finalizar proyecto: genera el resumen de acuerdos y cierra el proyecto" title={salaCanFinalize ? "Finalizar proyecto: genera el resumen de acuerdos y cierra el proyecto" : "Se activa cuando cada agente marque su check" + (salaMissingChecks.length ? ". Faltan: " + salaMissingChecks.map((id) => AGENT_NAMES[id]).join(", ") : "")}>{finalizeBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} <span className="hidden sm:inline">FINALIZE PROJECT</span></button>}
            <button type="button" onClick={newConversation} className="hidden h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-[14px] text-slate-300 hover:bg-slate-800 md:flex"><Plus size={14} /> <span className="hidden sm:inline">New topic</span></button>
            <button type="button" aria-label="Letra más pequeña" onClick={() => setFontScale((v) => Math.max(0.85, +(v - 0.1).toFixed(2)))} className="flex h-9 shrink-0 items-center rounded-lg border border-slate-300 px-2 text-[14px] font-extrabold text-slate-700 hover:bg-slate-100">A−</button>
            <button type="button" aria-label="Letra más grande" onClick={() => setFontScale((v) => Math.min(1.4, +(v + 0.1).toFixed(2)))} className="flex h-9 shrink-0 items-center rounded-lg border border-slate-300 px-2 text-[17px] font-extrabold text-slate-700 hover:bg-slate-100">A+</button>
            <button type="button" aria-expanded={panelsOpen} onClick={() => setPanelsOpen((v) => !v)} className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[14px] font-bold text-slate-700 hover:bg-slate-100">Brief <span className="text-[#8A6D00]">{panelsOpen ? "Hide" : "Show"}</span></button>
            <button type="button" onClick={() => { setRightOpen(false); setActivityOpen((v) => !v) }} className="flex h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-[14px] font-semibold text-slate-700 hover:bg-slate-100" aria-label={activityOpen ? "Hide live activity" : "Show live activity"}><Activity size={14} /> <span className="hidden sm:inline">Activity</span></button>
            <button type="button" onClick={() => { setActivityOpen(false); setRightOpen((v) => !v) }} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100" aria-label={rightOpen ? "Hide history sidebar" : "Show history sidebar"}>{rightOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}</button>
          </div>
          {convMenuOpen && (
            <div className="relative z-40 shrink-0" aria-label="Choose a conversation">
              <div className="absolute left-2 top-1 max-h-[60dvh] w-[min(320px,calc(100vw-16px))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <button type="button" aria-pressed={threadFilter === "all"} onClick={() => { setConvMenuOpen(false); returnToTeamChat() }} className={"flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left " + (threadFilter === "all" ? "bg-[#173B63] text-white" : "text-[#172B45] hover:bg-slate-100")}>
                  <Users size={16} /><span className="flex-1 text-sm font-bold">Team conversation</span>{threadFilter === "all" && <Check size={15} />}
                </button>
                {AGENTS.filter((agent) => ["muse", "openai", "anthropic", "gemini", "deepseek", "xai"].includes(agent.id) || statuses[agent.id]?.configured || participants.includes(agent.id) || threadFilter === agent.id).map((agent) => {
                  const on = threadFilter === agent.id
                  const ready = statuses[agent.id]?.configured === true || agent.id === "muse"
                  return (
                    <button key={agent.id} type="button" aria-pressed={on} disabled={sending} onClick={() => { setConvMenuOpen(false); if (on) returnToTeamChat(); else openDirectChat(agent.id) }} className={"flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left " + (on ? "bg-[#173B63] text-white" : "text-[#172B45] hover:bg-slate-100") + (sending ? " opacity-50" : "")}>
                      <AgentAvatar id={agent.id} size={26} />
                      <span className="flex-1 text-sm font-bold">{agent.name}</span>
                      <span className={"h-2 w-2 rounded-full " + (ready ? "bg-emerald-500" : "bg-amber-400")} />
                      {on && <Check size={15} />}
                    </button>
                  )
                })}
              </div>
            </div>
          )}


          {/* §231: la columna LLENA la pantalla — nada de scroll de página en móvil que dejaba el composer a mitad con un tercio blanco debajo; solo la conversación hace scroll. */}
          <div ref={roomScrollRef} className="flex min-h-0 flex-1 flex-col overflow-hidden xl:contents">
          {/* §112 (Mera's flow, point 1): the one-click door of the
              room — a big button that creates the project, opens
              the Sala and loads the agents Miguel has connected,
              with the common brief pinned. No extra configuration. */}
          {!roomOpen && threadFilter === "all" && messages.length === 0 && (
          <div className="shrink-0 px-3 pt-3 sm:px-6">
            <div className="mx-auto w-full max-w-[1400px]">
              <button type="button" onClick={() => void createRoom()} disabled={sending || summaryBusy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#F5C518] px-4 py-2 text-sm font-extrabold tracking-wide text-[#0B2A4A] hover:bg-[#FFD84D] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Iniciar sala de agentes con un clic"><Users size={20} /> INICIAR SALA DE AGENTES</button>
              
            </div>
          </div>
          )}

          {/* §113 (Parte 1.2): the history strip — every sala is
              saved even when it is closed; tapping one reopens it
              with its previous messages, cloud or this phone's
              record alike. Visible on phone and desktop alike. */}
          {threadFilter === "all" && (
            <div className="shrink-0 px-3 pt-2 sm:px-6">
              <div className="mx-auto w-full max-w-[1400px]">
                <div className="mb-1 flex items-center gap-2 px-1">
                  <input value={topicSearch} onChange={(event) => setTopicSearch(event.target.value)} placeholder="Search topics" aria-label="Search topics" className="min-h-9 min-w-0 flex-1 rounded-2xl border-2 border-slate-300 bg-white px-4 text-[16px] font-semibold text-slate-900 outline-none placeholder:font-medium placeholder:text-slate-500 focus:border-[#F5C518]" />
                  <button type="button" onClick={newConversation} disabled={sending} className="min-h-9 shrink-0 rounded-full bg-[#F5C518] px-3 text-[15px] font-extrabold text-[#0B2A4A] disabled:opacity-50">＋ New topic</button>
                </div>
                {(topicSearch.trim() || messages.length === 0) && historyTopics.length > 1 && <div className="flex max-h-[76px] flex-wrap gap-2 overflow-y-auto pb-1">
                  {historyTopics.filter((topic) => !topicSearch.trim() || topic.title.toLowerCase().includes(topicSearch.trim().toLowerCase())).map((topic) => (
                    <button key={topic.id} type="button" disabled={sending || topic.id === threadId}
                      onClick={() => { const cloud = history.find((item) => item.id === topic.id); if (cloud) openConversation(cloud); else openLocalTopic(topic.id) }}
                      className={"flex max-w-full items-center gap-2 rounded-full border px-3 py-2 text-left text-[15px] font-semibold " + (topic.id === threadId ? "border-[#D9A800] bg-[#FFF3C4] text-[#7A5C00]" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100") + " disabled:opacity-60"}
                      aria-label={"Reabrir la sala: " + topic.title}>
                      <span className="min-w-0 break-words">{topic.title}</span>
                      {topic.localOnly && <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">este teléfono</span>}
                      {topic.id === threadId && <span className="shrink-0 text-[11px] font-bold">ABIERTA</span>}
                    </button>
                  ))}
                </div>}
              </div>
            </div>
          )}
          <div className={"max-h-[18dvh] min-h-0 shrink overflow-y-auto px-3 pt-2 sm:px-6" + (panelsOpen ? "" : " hidden")}>
            <div className="mx-auto w-full max-w-[1400px] rounded-2xl p-4" style={{ background: "linear-gradient(135deg, #10355F, #0C2748)", borderLeft: "6px solid #F5C518", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)" }}>
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <Pin size={15} className="text-[#F5C518]" />
                <span className="text-[15px] font-bold uppercase tracking-[0.08em] text-[#F5C518]">Shared Brief</span>
                <span className="rounded-full bg-[#F5C518] px-2 py-0.5 text-[14px] font-bold text-[#0A2540]">Pinned</span>
                <span className="ml-auto text-[14px] text-slate-400">{mode === "coordinated" ? AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " coordinates" : "Owner-directed"} · {participants.length} agent{participants.length === 1 ? "" : "s"} in this topic</span>
              </div>
              <div className="mb-2 rounded-xl bg-white/10 p-2.5 text-[14px] leading-5 text-slate-100" aria-label="Memo del tema">
                <div className="font-bold text-[#F5C518]">📋 Memo — {topicMemo.title}</div>
                {topicMemo.decisions.length > 0 && <div><b>Decisiones:</b> {topicMemo.decisions.join(" · ")}</div>}
                {topicMemo.pending.length > 0 && <div><b>Pendientes:</b> {topicMemo.pending.join(" · ")}</div>}
                {topicMemo.lastMessages.length > 0 && <div className="text-slate-300"><b>Último:</b> {topicMemo.lastMessages[topicMemo.lastMessages.length - 1]}</div>}
                {!topicMemo.decisions.length && !topicMemo.pending.length && <div className="text-slate-300">Tema nuevo: el memo se llena solo tras cada intercambio.</div>}
                <div className="mt-1 text-[14px] font-semibold text-slate-300">Actualizado por {topicMemo.updatedBy} tras el último intercambio — se regenera solo desde la conversación real.</div>
                {topicMemo.correction && <div className="mt-1 rounded-lg bg-[#F5C518]/15 px-2 py-1 text-[14px] font-semibold text-[#FFE27A]">Corrección de Miguel: {topicMemo.correction}</div>}
                <div className="mt-2 flex gap-2">
                  <input value={memoCorrection} onChange={(e) => setMemoCorrection(e.target.value.slice(0, 1000))} placeholder="Corregir el memo (tu corrección manda)…" aria-label="Corregir el memo" className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/25 bg-white px-3 text-[15px] font-medium text-slate-900 outline-none placeholder:text-slate-500" />
                  <button type="button" disabled={!threadId} onClick={() => { if (threadId) void saveCloud(threadId, threadFilter === "all" ? participants : [threadFilter], messages, topicNotes, mode, coordinatorId, "", threadFilter === "all" ? undefined : threadFilter, threadFilter === "all" ? undefined : teamContextRef.current?.id).then((ok) => setNotice(ok ? "Memo corregido por Miguel y guardado con el tema." : "Corrección guardada en este teléfono; se sube con el próximo mensaje.")) }} className="min-h-11 shrink-0 rounded-xl bg-[#F5C518] px-4 text-[15px] font-extrabold text-[#0B2A4A] disabled:opacity-50">Guardar</button>
                </div>
              </div>
              <p className="max-h-[104px] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6 text-slate-100 xl:max-h-none xl:overflow-visible">{topicNotes.trim() ? topicNotes.trim() : "Standing brief pinned for this topic: every agent answers directly, in one parallel round — answer first, only the needed detail, no coordination ceremony. Add this topic's own notes and decisions from Access (phone) or Topic memory (desktop); they travel pinned with every message."}</p>
              <p className={"mt-1.5 text-[14px] " + (cloudState === "saved" ? "text-emerald-400" : "text-amber-300/90")}>{cloudState === "saved" ? "Guardado ✓ — brief y resumen guardados con el tema." : cloudState === "saving" ? "Guardando… el brief viaja fijado con cada mensaje." : "Guardado en este teléfono — el brief viaja fijado con cada mensaje; se sube con el próximo guardado."}</p>
            </div>
          </div>
          {/* §113 (Parte 2.2): the pinned strip — the key messages
              Miguel fijó, always at hand under the brief. Tapping
              one takes the thread to that message; the × takes the
              pin off. */}
          {pinnedMessages.length > 0 && threadFilter === "all" && (
            <div className="max-h-[12dvh] shrink-0 overflow-y-auto px-3 pt-3 sm:px-6">
              <div className="mx-auto w-full max-w-[1400px] rounded-2xl border border-[#F5C518]/35 bg-[#F5C518]/[0.06] p-3">
                <div className="mb-2 flex items-center gap-2">
                  <Pin size={13} className="text-[#F5C518]" />
                  <span className="text-[14px] font-bold tracking-[0.16em] text-[#8A6D00]">PINNED MESSAGES</span>
                  <span className="text-[14px] text-slate-400">{pinnedMessages.length} fijado{pinnedMessages.length === 1 ? "" : "s"}</span>
                </div>
                <div className="space-y-1.5">
                  {pinnedMessages.map((message) => (
                    <div key={message.id} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-2.5 py-2">
                      <button type="button" onClick={() => scrollToMessage(message.id)} className="min-w-0 flex-1 text-left" aria-label="Go to pinned message">
                        <span className="text-[14px] font-bold" style={{ color: message.role === "user" ? "#F5C518" : AGENT_COLORS[message.agentId || "openai"] }}>{message.role === "user" ? "Miguel" : (message.agentName || AGENT_NAMES[message.agentId || "openai"])}</span>
                        <span className="block truncate text-[14px] text-slate-300">{clipDigest(message.content, 110)}</span>
                      </button>
                      <button type="button" onClick={() => void togglePin(message.id)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-300 hover:bg-white/10" aria-label="Unpin this message">×</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          {!activityOpen && !roomOpen && threadFilter === "all" && (
            <div className={"shrink-0 px-3 pt-3 sm:px-6 xl:hidden" + (panelsOpen ? "" : " max-xl:hidden")}>
              <div className="mx-auto w-full max-w-[1400px] rounded-2xl border border-white/[0.06] bg-[#0B2440] p-3">
                {renderProgress()}
              </div>
            </div>
          )}
          {activityOpen && (
            <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#071A30]" role="dialog" aria-modal="true" aria-label="Actividad en vivo">
              <div className="flex shrink-0 items-center gap-2 border-b border-white/10 bg-[#0C2748] px-3 pb-2" style={{ paddingTop: "calc(env(safe-area-inset-top) + 8px)" }}>
                <button type="button" onClick={() => setActivityOpen(false)} className="flex h-10 shrink-0 items-center gap-1 rounded-full px-2 text-white hover:bg-white/10" aria-label="Volver a la Sala">
                  <ArrowLeft size={22} /> <span className="text-sm font-semibold">Volver</span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-bold text-white">{liveFocus ? "Actividad · " + AGENT_NAMES[liveFocus] : "Actividad en Vivo"}</div>
                  <div className="truncate text-[14px] text-slate-400">Toca otro avatar para cambiar de agente</div>
                </div>
                {liveFocus && <button type="button" onClick={() => setLiveFocus(null)} className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-[14px] font-semibold text-slate-100 hover:bg-white/10">Ver todos</button>}
                {/* §116: también desde la Actividad en Vivo (pantalla
                    completa que tapa el header) hay salida directa al
                    CRM, sin tener que volver primero a la Sala. */}
                <a href="/?go=crm" className="flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-bold text-[#F5C518] ring-1 ring-[#F5C518]/60 hover:bg-[#F5C518]/10" aria-label="Salir al CRM" title="Salir al CRM">CRM</a>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">{renderLiveActivity()}</div>
            </div>
          )}
          <div className="flex min-h-0 flex-1">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* §112: on wide screens the open file takes the CENTER
                  panel (Mera's point 6); the chat returns with the
                  viewer's own Volver. Below xl the viewer lives
                  inside the Live Activity full screen instead. */}
              {openDoc && <div className="hidden min-h-0 flex-1 flex-col p-3 sm:p-4 xl:flex">{renderDocEditor()}</div>}
              {/* Claude UX 2026-12-13: relevo + aviso FUERA del scroll, franja fija visible sobre la conversación; dentro del scroll quedaban arriba y Miguel abajo no los veía. */}
              {/* §253 (foto Miguel 22:01 «la pantalla se sobrepone una a otra»): relevo/notice en franja ≤15dvh con scroll propio y encogible; nunca tapa ni aplasta la conversación. */}
              {/* §257 (Miguel 22:38 «un channel donde yo pueda ver lo que dicen… cosas que tapan… pantalla chiquitica»): la conversación manda la pantalla completa tipo canal/WhatsApp. Aviso y relevo son UNA línea pequeña colapsable en línea; nunca tapan ni achican la conversación. */}
              {(handoffCard || notice) && (
                <details className="shrink-0 px-3 pt-1.5 sm:px-6">
                  <summary className="mx-auto max-w-[1240px] cursor-pointer truncate rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[14px] leading-5 text-amber-900 2xl:max-w-[1680px]">
                    {notice || (handoffCard ? "● " + AGENT_NAMES[handoffCard.agentId] + " — entrando y actualizándose en este chat" : "")}
                  </summary>
                  <div className="mx-auto max-w-[1240px] space-y-1 pt-1 2xl:max-w-[1680px]">
                    {notice && <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[14px] leading-5 text-amber-900">{notice}</div>}
                    {handoffCard && (
                      <div className="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5" aria-label={"Relevo de " + AGENT_NAMES[handoffCard.agentId]}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[14px] font-bold text-[#172B45]">● {AGENT_NAMES[handoffCard.agentId]} — entrando y actualizándose · {exactTime(handoffCard.at)}</div>
                          <button type="button" onClick={() => setHandoffCard(null)} aria-label="Cerrar cuadrito de relevo" className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[14px] font-bold text-slate-600 ring-1 ring-slate-200">Cerrar</button>
                        </div>
                        {handoffCard.lines.map((line, i) => (
                          <div key={i} className="text-[14px] font-semibold leading-5 text-sky-900">{line}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              )}
              <div ref={scrollRef} style={{ background: "#EFEAE2" }} className={"min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 sm:px-6 sm:py-4" + (openDoc ? " xl:hidden" : "")}>
                {historyLoading && <div className="mx-auto flex max-w-[1240px] 2xl:max-w-[1680px] items-center gap-2 text-[14px] text-slate-500"><Loader2 size={13} className="animate-spin" /> Loading topic history…</div>}
                {statusError && (statusError === "Sign in to the CRM to use provider agents." ? (
                  <form onSubmit={signInToWorkspace} className="mx-auto w-full max-w-[620px] rounded-2xl border border-emerald-800/70 bg-[#0E2C4E] p-5 shadow-xl sm:p-7">
                    <div className="mb-3 flex items-center gap-2 text-emerald-200"><ShieldCheck size={18} /><h2 className="text-base font-semibold">Sign in to Copiloto CRM</h2></div>
                    <p className="mb-5 text-sm leading-6 text-slate-400">Use your existing CRM account to connect the AI Team workspace. Your password is sent directly to the CRM authentication service and is never stored in this chat.</p>
                    <label htmlFor="ai-team-email" className="mb-1 block text-[14px] font-medium text-slate-300">CRM email</label>
                    <input id="ai-team-email" type="email" autoComplete="username" required value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} className="mb-3 min-h-12 w-full rounded-xl border border-slate-700 bg-[#081E33] px-3 text-base text-white outline-none focus:border-emerald-500" />
                    <label htmlFor="ai-team-password" className="mb-1 block text-[14px] font-medium text-slate-300">Password</label>
                    <input id="ai-team-password" type="password" autoComplete="current-password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} className="mb-3 min-h-12 w-full rounded-xl border border-slate-700 bg-[#081E33] px-3 text-base text-white outline-none focus:border-emerald-500" />
                    {loginError && <p role="alert" className="mb-3 text-sm text-rose-300">{loginError}</p>}
                    <button type="submit" disabled={loginBusy || !loginEmail.trim() || !loginPassword} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C518] px-4 text-sm font-bold text-[#0B2A4A] hover:bg-[#FFD84D] disabled:opacity-50">{loginBusy ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}{loginBusy ? "Signing in…" : "Sign in and connect agents"}</button>
                    {!crmCloudConfigured() && <p className="mt-3 text-[14px] text-amber-300">CRM authentication environment settings are missing in this Preview. An administrator must configure the public CRM URL and publishable key.</p>}
                  </form>
                ) : <div className="mx-auto max-w-[1240px] 2xl:max-w-[1680px] rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><AlertCircle className="mr-2 inline" size={14} />{statusError}</div>)}
                
                {visibleMessages.length === 0 && (
                  <div className="mx-auto mt-2 max-w-[1080px] rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF3C4] text-[#8A6D00]"><Sparkles size={18} /></div>
                    <h2 className="text-base font-bold text-[#172B45]">One topic. One conversation. Coordinated agents.</h2>
                    <p className="mt-1 text-[15px] leading-5 text-slate-600 max-md:hidden">Keep a normal one-to-one chat or bring selected specialists into this same thread. Every agent answers your message at the same time, in one pass — the coordinator synthesizes only when you ask, or for the closing summary. Each provider receives the pinned brief, the rolling summary and your new message; the full transcript is kept as the record and is never re-sent.</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-1 text-[14px] font-semibold text-emerald-800">{mode === "coordinated" ? AGENT_NAMES[coordinatorId === "none" ? "openai" : coordinatorId] + " · Coordinator" : coordinatorId === "none" ? "Miguel · Directing" : AGENT_NAMES[coordinatorId] + " · Coordinator"}</span>
                      {selectedNames.map((name) => <span key={name} className="rounded-full border border-slate-300 bg-slate-50 px-2 py-1 text-[14px] font-semibold text-slate-700">{name}</span>)}
                    </div>
                  </div>
                )}
                {threadFilter !== "all" && (
                  <div className="mx-auto hidden w-full max-w-[1440px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm md:flex">
                    <AgentAvatar id={threadFilter} size={42} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-[#172B45]">Private conversation with {AGENT_NAMES[threadFilter]}</div>
                      <div className="text-[14px] text-slate-500">Independent history · Only this provider receives and answers here.</div>
                    </div>
                    <button type="button" onClick={returnToTeamChat} className="min-h-10 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[14px] font-semibold text-slate-700 hover:bg-slate-100">Team chat</button>
                  </div>
                )}
                {/* §259 (foto Miguel 2026-12-14 07:04 EST): el cuadrito §258 vivía DENTRO del scroll, antes de los mensajes — al bajar al final de la conversación quedaba arriba, fuera de pantalla, y en reposo no se veía. Ahora va FIJO entre la conversación y el composer (abajo, fuera del scroll): siempre visible, reposo y trabajando, altura constante 54px, sin tapar ni saltar. Aquí dentro del scroll quedan solo Pausar y la tarjeta de aprobación. */}
                <div className="mx-auto w-full max-w-[1440px] px-1 pb-1 pt-1 sm:px-3">
                  {sending && !livePaused && (
                    <div className="mt-1 flex gap-2">
                      <button type="button" onClick={pauseLive} className="min-h-8 rounded-full border border-slate-300 bg-white px-3 text-[14px] font-bold text-[#172B45]">⏸ Pausar</button>
                    </div>
                  )}
                  {publishCandidate && (
                    <div className="mt-2 rounded-2xl border border-amber-300 bg-amber-50 p-3">
                      <div className="text-[14px] font-bold text-amber-900">Esperando tu aprobación para publicar</div>
                      <p className="mt-1 text-[14px] leading-5 text-amber-900/80">Esto es exactamente lo que saldría según {publishCandidate.agentName || AGENT_NAMES[publishCandidate.agentId || "openai"]}. Sin tu toque no se publica nada y nada se envía a clientes.</p>
                      {publishDetailOpen && <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl bg-white p-2 text-[14px] leading-5 text-slate-700">{publishCandidate.content.slice(0, 2000)}</p>}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" onClick={() => void runRound("[APROBACIÓN DE MIGUEL] Miguel aprobó publicar exactamente lo propuesto en el resultado anterior. Publícalo y trae la prueba: commit/deployment y verificación. Nada a clientes.")} className="min-h-10 rounded-full bg-[#F5C518] px-4 text-[15px] font-bold text-[#0B2A4A]">✓ Aprobar y publicar</button>
                        <button type="button" onClick={() => setPublishDetailOpen((v) => !v)} className="min-h-10 rounded-full border border-amber-400 bg-white px-4 text-[15px] font-bold text-amber-900">{publishDetailOpen ? "Ocultar" : "Ver qué sale"}</button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="mx-auto w-full max-w-[1440px] px-1 sm:px-3">
                  {threadFilter === "all" && participants.length > 1 && (
                    <div className="mb-2 flex justify-end">
                      <button type="button" onClick={() => setMultiPanelView((value) => !value)} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50" aria-pressed={multiPanelView}>
                        {multiPanelView ? "Single conversation view" : "Side-by-side conversations"}
                      </button>
                    </div>
                  )}
                  {multiPanelView && threadFilter === "all" && participants.length > 1 && (
                    <div className="flex min-h-[440px] snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
                      {participants.map((id) => {
                        const columnMessages = messages.filter((message) =>
                          (message.role === "user" && (!message.targetAgentId || message.targetAgentId === id))
                          || (message.role === "assistant" && message.agentId === id)
                          || (message.role === "event" && (message.eventAgentId === id || message.eventSource === "workspace" || message.eventSource === "Sala en vivo"))
                        )
                        const activeReply = replyTarget && (!replyTarget.agentId || replyTarget.agentId === id) && (!replyTarget.panelAgentId || replyTarget.panelAgentId === id) ? replyTarget : null
                        const replyLockedToOtherPanel = Boolean(replyTarget && ((replyTarget.agentId && replyTarget.agentId !== id) || (replyTarget.panelAgentId && replyTarget.panelAgentId !== id)))
                        const panelWorking = workingIds.includes(id)
                        const panelElapsed = panelWorking ? Math.max(0, Math.floor((nowTick - (workingSince[id] || nowTick)) / 1000)) : 0
                        const panelSignalAt = lastMovementAt[id]
                        const panelSignalFresh = Boolean(panelWorking && panelSignalAt && nowTick - panelSignalAt <= 5000)
                        return (
                          <section key={id} className="flex h-[min(68vh,760px)] min-h-[440px] w-[85vw] min-w-[300px] max-w-[420px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label={"Conversation with " + AGENT_NAMES[id]}>
                            <header className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2.5">
                              <AgentAvatar id={id} size={32} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[14px] font-bold" style={{ color: AGENT_COLORS[id] }}>{AGENT_NAMES[id]}</div>
                                <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] font-semibold">
                                  <span className={panelSignalFresh ? "text-emerald-700" : panelWorking ? "text-amber-700" : "text-slate-500"}>{panelWorking ? (panelSignalFresh ? "Live signal" : "No new signal · waiting") : "Idle · no active request"}</span>
                                  <span className="shrink-0 tabular-nums text-slate-500">{panelWorking ? String(Math.floor(panelElapsed / 60)).padStart(2, "0") + ":" + String(panelElapsed % 60).padStart(2, "0") : ""}</span>
                                </div>
                                <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-slate-200" aria-label={panelSignalFresh ? "Live provider activity" : "No recent provider activity"}>
                                  {panelSignalFresh && <div className="h-full w-1/3 rounded-full bg-emerald-500 animate-[sala-token-travel_1.1s_linear_infinite]" />}
                                </div>
                              </div>
                              {panelWorking && <span className={"h-2 w-2 shrink-0 rounded-full " + (panelSignalFresh ? "animate-pulse bg-emerald-500" : "bg-amber-500")} aria-label={panelSignalFresh ? "Recent activity signal" : "No recent activity signal"} />}
                            </header>
                            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
                              {columnMessages.length === 0 && <div className="py-8 text-center text-[12px] text-slate-400">No messages with {AGENT_NAMES[id]}.</div>}
                              {columnMessages.map((message) => {
                                const owner = message.role === "user"
                                const label = owner ? "Tú" : message.role === "assistant" ? (message.agentName || AGENT_NAMES[id]) : (message.eventSource || AGENT_NAMES[id])
                                return (
                                  <div key={message.id} id={"sala-msg-" + message.id + "-panel-" + id} className={"flex " + (owner ? "justify-end" : "justify-start")}>
                                    <div className={"max-w-[94%] min-w-0 rounded-2xl px-3 py-2 " + (owner ? "rounded-tr-md bg-[#D9FDD3]" : "rounded-tl-md bg-[#F1F5F9]")}>
                                      <div className="mb-0.5 text-[11px] font-bold" style={{ color: owner ? "#3F7A34" : AGENT_COLORS[id] }}>{label}</div>
                                      {message.replyTo && <button type="button" onClick={() => scrollToMessage(message.replyTo!.id)} className="mb-1 block w-full border-l-2 border-[#4B78A8] bg-white/70 px-2 py-1 text-left text-[11px] text-slate-600">↳ {message.replyTo.author}: {message.replyTo.preview}</button>}
                                      <div className="whitespace-pre-wrap break-words text-[13px] leading-5 text-slate-700">{message.content}</div>
                                      <div className="mt-1 flex items-center justify-end gap-2 text-[10px] text-slate-400">
                                        <span>{message.time}</span>
                                        <button type="button" onClick={() => quoteMessage(message, id)} className="font-semibold text-slate-500 hover:text-slate-900" aria-label={"Responder a " + label}>Reply</button>
                                      </div>
                                    </div>
                                  </div>
                                )
                              })}
                              {workingIds.includes(id) && partialText[id] && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] text-emerald-900"><strong>{AGENT_NAMES[id]} · en directo:</strong> {partialText[id]}</div>}
                            </div>
                            <div className="shrink-0 border-t border-slate-200 p-2">
                              {activeReply && <div className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-[#EEF4FA] px-2 py-1 text-[11px] text-[#315A83]"><span className="min-w-0 truncate">Reply to {activeReply.author}: {clipDigest(activeReply.content, 90)}</span><button type="button" onClick={() => setReplyTarget(null)} aria-label="Cancel reply">×</button></div>}
                              <div className="flex items-end gap-1.5">
                                <textarea value={panelInputs[id] || ""} onChange={(event) => setPanelInputs((current) => ({ ...current, [id]: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendPanelMessage(id) } }} rows={2} disabled={replyLockedToOtherPanel || sending} placeholder={replyLockedToOtherPanel ? "Reply is addressed to " + AGENT_NAMES[replyTarget?.agentId || replyTarget?.panelAgentId || id] : "Reply to " + AGENT_NAMES[id] + "…"} className="min-h-[52px] min-w-0 flex-1 resize-y rounded-xl border border-slate-200 px-2 py-2 text-[13px] text-slate-800 outline-none focus:border-[#4B78A8] disabled:bg-slate-100 disabled:text-slate-400" />
                                <button type="button" onClick={() => void sendPanelMessage(id)} disabled={!panelInputs[id]?.trim() || sending || replyLockedToOtherPanel} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#173B63] text-white disabled:opacity-40" aria-label={"Send only to " + AGENT_NAMES[id]}><Send size={15} /></button>
                              </div>
                            </div>
                          </section>
                        )
                      })}
                    </div>
                  )}
                </div>
                <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-3 px-1 sm:px-3" style={multiPanelView && threadFilter === "all" && participants.length > 1 ? { display: "none" } : undefined}>
                {(!multiPanelView || threadFilter !== "all" || participants.length <= 1) && visibleMessages.map((message) => {
                  if (message.role === "event" && message.id.startsWith("gateway-instr-")) return (
                    <div key={message.id} id={"sala-msg-" + message.id} className="rounded-2xl border-2 border-[#F5C518] bg-[#FFF8DC] px-3.5 py-2.5 shadow-sm" aria-label="Instrucción de Miguel pasada por Amani">
                      <div className="text-[15px] font-extrabold uppercase tracking-wide text-[#7A5C00]">📨 Orden de Miguel, pasada por Amani · {message.at ? exactTime(message.at) : message.time}</div>
                      <div className="whitespace-pre-wrap break-words text-[17px] font-medium leading-7 text-[#172B45]">{message.content.replace(/ · ID [0-9a-f-]{36}/i, "")}</div>
                      <div className="mt-0.5 text-[14px] font-semibold text-slate-600">Se ve aquí mismo mientras el agente trabaja; su respuesta firmada cae en este hilo.</div>
                    </div>
                  )
                  if (message.role === "event") return (
                    <div key={message.id} id={"sala-msg-" + message.id} className="w-full px-1">
                      <div className="min-w-0 w-full">
                        {message.eventSource && <span className="mr-1.5 text-[14px] font-bold text-slate-500">{message.eventSource}{message.eventAgentId === "muse" ? " · Agent Gateway" : ""}</span>}
                        <span className={"whitespace-pre-wrap break-words text-[17px] leading-7 " + (message.eventStatus === "failed" ? "font-semibold text-rose-700" : "text-slate-700")}>{message.content}</span>
                        <span className="ml-2 whitespace-nowrap text-[14px] font-semibold tabular-nums text-slate-400">{message.at ? exactTime(message.at) : message.time}</span>
                      </div>
                    </div>
                  )
                  const userOrigin = message.role === "user" ? salaUserMessageOrigin(message.content) : null
                  const isOwnerMessage = message.role === "user" && userOrigin === "owner"
                  const label = message.role === "user" ? (message.targetAgentId ? "You → " + AGENT_NAMES[message.targetAgentId] : userOrigin === "amani" ? "Amani · Gateway" : userOrigin === "system" ? "Sala automation" : "You") : message.agentName || AGENT_NAMES[message.agentId || "openai"]
                  const agentColor = message.role === "assistant" ? AGENT_COLORS[message.agentId || "openai"] : undefined
                  const displayTime = message.role === "assistant" && message.provenance?.issuedAt ? new Date(message.provenance.issuedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : message.time
                  return (
                    <div key={message.id} id={"sala-msg-" + message.id} className={isOwnerMessage ? "flex justify-end" : "flex items-start gap-2.5"}>
                      {/* §259 (Miguel 2026-12-14 07:13–07:14 EST): sin marco pesado ni caja encerrada — fondo transparente como este chat/WhatsApp, extremo a extremo, label pequeño arriba dentro; así se ahorra espacio para la conversación y para escribir. Quién habla se sabe por la etiqueta de color, no por la caja. */}
                      <div className={"min-w-0 w-full max-w-full px-2 py-1.5 " + (isOwnerMessage ? "rounded-2xl rounded-tr-md text-[#0B2A4A]" : "rounded-2xl rounded-tl-md text-[#172B45]")}
                        style={{ background: "transparent" }}>
                        {/* §259 (Miguel 2026-12-14 07:12–07:13 EST): etiqueta pequeña arriba dentro de cada burbuja con el nombre de quién habla — Amani, DeepSeek, You — para seguir la conversación sin confundir agentes. */}
                        {(
                          <div className="mb-0.5 flex items-baseline gap-2">
                            <span className="text-[14px] font-bold" style={{ color: isOwnerMessage ? "#3F7A34" : agentColor || (userOrigin === "amani" ? "#14B8A6" : "#94A3B8") }}>{label}</span>
                            {message.provenanceVerified === false && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[14px] font-semibold text-amber-800">Legacy · unverified</span>}
                            {(sala.pinned || []).includes(message.id) && <span className="shrink-0 rounded-full bg-[#F5C518] px-2 py-0.5 text-[11px] font-bold text-[#0B2A4A]">📌 Pinned</span>}
                          </div>
                        )}
                        {message.replyTo && (
                          <button type="button" onClick={() => scrollToMessage(message.replyTo!.id)} className="mb-2 block w-full rounded-lg border-l-[3px] border-[#4B78A8] bg-[#EEF4FA] px-3 py-2 text-left hover:bg-[#E3EDF7]" aria-label={"Ver mensaje citado de " + message.replyTo.author}>
                            <span className="block text-[12px] font-bold text-[#315A83]">↳ {message.replyTo.author}</span>
                            <span className="block whitespace-pre-wrap text-[13px] leading-5 text-slate-600">{message.replyTo.preview}</span>
                          </button>
                        )}
                        {message.attachment && (message.attachment.type.startsWith("image/")
                          ? <img src={message.attachment.dataUrl} alt={message.attachment.name} className="mb-1 max-h-64 w-auto max-w-full rounded-xl" />
                          : <a href={message.attachment.dataUrl} download={message.attachment.name} className="mb-1 block rounded-xl bg-white/70 px-3 py-2 text-[14px] font-bold text-[#173B63] underline">📎 {message.attachment.name}</a>)}
                        {/* §259 letra media (Miguel 2026-12-14 07:11 EST): base 18px legible, no tan grande como los 21px anteriores; A−/A+ sigue mandando (15–25px). */}
                        <div style={{ fontSize: Math.round(18 * fontScale) + "px", lineHeight: 1.5 }} className={"break-words text-[18px] leading-7 " + (isOwnerMessage ? "font-medium" : "")}>{renderFormatted(message.content)}</div>
                        {/* §151: quiet WhatsApp foot — copy the answer to
                            use it, pin it, and the time. No toolbar. */}
                        <div className="mt-1 flex flex-wrap items-center justify-end gap-1">
                          {REACTION_EMOJIS.map((emoji) => (
                            <button key={emoji} type="button" onClick={() => void toggleReaction(message.id, emoji)} aria-label={"React " + emoji} aria-pressed={(sala.reactions?.[message.id] || []).includes(emoji)} className={"flex h-7 w-7 items-center justify-center rounded-full text-[15px] " + ((sala.reactions?.[message.id] || []).includes(emoji) ? "bg-[#F5C518]/70" : "opacity-60 hover:bg-slate-900/5 hover:opacity-100")}>{emoji}</button>
                          ))}
                          <button type="button" onClick={() => quoteMessage(message)} aria-label="Quote this message" title="Quote" className={"flex h-7 items-center rounded-full px-1.5 text-[14px] font-semibold " + (isOwnerMessage ? "text-[#0B2A4A]/70 hover:bg-[#0B2A4A]/10" : "text-slate-500 hover:bg-slate-900/5 hover:text-slate-800")}>Quote</button>
                          <button type="button" onClick={() => { void navigator.clipboard?.writeText(message.content).then(() => { setCopiedId(message.id); window.setTimeout(() => setCopiedId(""), 1600) }).catch(() => {}) }} aria-label="Copy this message" title="Copy" className={"flex h-7 items-center gap-1 rounded-full px-1.5 text-[14px] font-semibold " + (isOwnerMessage ? "text-[#0B2A4A]/70 hover:bg-[#0B2A4A]/10" : "text-slate-500 hover:bg-slate-900/5 hover:text-slate-800")}>{copiedId === message.id ? <><Check size={13} /> Copied</> : <Copy size={13} />}</button>
                          <button type="button" onClick={() => void togglePin(message.id)} aria-label={(sala.pinned || []).includes(message.id) ? "Unpin this message" : "Pin this message"} aria-pressed={(sala.pinned || []).includes(message.id)} title="Pin" className={"flex h-7 w-7 items-center justify-center rounded-full " + ((sala.pinned || []).includes(message.id) ? "bg-[#F5C518] text-[#0B2A4A]" : message.role === "user" ? "text-[#0B2A4A]/60 hover:bg-[#0B2A4A]/10" : "text-slate-500 hover:bg-slate-900/5 hover:text-slate-800")}><Pin size={13} /></button>
                          <span className={"pl-1 text-[14px] " + (isOwnerMessage ? "text-[#0B2A4A]/60" : "text-slate-400")}>{message.time}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
                {sending && <div className="flex items-center gap-2 text-[17px] text-slate-600"><Loader2 size={14} className="animate-spin" /> The team is answering — all at once, in one pass…</div>}
                </div>
                <div ref={bottomRef} aria-hidden="true" className="h-px" />
              </div>
              {/* §259 cuadrito FIJO de quién trabaja: fuera del scroll, pegado sobre el composer. Reposo: «○ Nadie trabajando — esperando tu mensaje». Trabajando: ● nombre · FULL · segundos · línea real. Altura constante: parar uno o dos agentes no mueve nada. */}
              <div className="z-30 shrink-0 px-2.5 pb-1 pt-1 sm:px-5" style={{ background: "#EFEAE2" }} aria-label="Quién está trabajando">
                <div className="mx-auto w-full max-w-[1400px]">
                    <div className="h-[54px] overflow-hidden rounded-xl border border-slate-200 bg-white px-2.5 py-1 shadow-sm" aria-live="polite">
                      {workingIds.length || awaitingAmaniAt ? (
                        <div className="space-y-0.5">
                          {[...workingIds, ...(awaitingAmaniAt && !workingIds.includes("muse") ? ["muse" as ProviderId] : [])].slice(0, 2).map((id) => {
                            const isRequestActive = workingIds.includes(id)
                            const since = isRequestActive ? workingSince[id] : awaitingAmaniAt
                            const secs = since ? Math.max(0, Math.floor((nowTick - since) / 1000)) : 0
                            const signalAt = lastMovementAt[id]
                            const signalFresh = Boolean(isRequestActive && signalAt && nowTick - signalAt <= 5000)
                            const signalText = signalFresh
                              ? (partialText[id] ? "live signal received · " + clipDigest(partialText[id] || "", 72) : lastMovement(id) || "paso real recibido")
                              : isRequestActive ? "no new signal · waiting for response" : "message is in its Gateway · waiting for signed reply"
                            return (
                              <div key={id} className="space-y-0.5">
                                <div className={"truncate text-[14px] font-semibold leading-5 " + (signalFresh ? "text-emerald-700" : "text-amber-700")}>
                                  ● {AGENT_NAMES[id]}{isFull(id) ? " · FULL" : ""} · {secs}s · {signalText}
                                </div>
                                {isRequestActive && (
                                  <div className="h-[3px] overflow-hidden rounded-full bg-slate-200" aria-label={signalFresh ? "Señal de actividad reciente" : "Sin señal de actividad reciente"}>
                                    {signalFresh && <div className="h-full w-1/3 rounded-full bg-emerald-500 animate-[sala-token-travel_1.1s_linear_infinite]" />}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                          {(workingIds.length + (awaitingAmaniAt && !workingIds.includes("muse") ? 1 : 0)) > 2 && (
                            <div className="truncate text-[14px] font-semibold leading-5 text-slate-500">+{(workingIds.length + (awaitingAmaniAt && !workingIds.includes("muse") ? 1 : 0)) - 2} más trabajando</div>
                          )}
                        </div>
                      ) : (
                        <div className="truncate text-[14px] font-semibold leading-5 text-slate-500">○ Nadie trabajando — esperando tu mensaje</div>
                      )}
                    </div>
                </div>
              </div>
              {!atBottom && messages.length > 0 && (
                <button type="button" onClick={jumpToLatest} className="fixed bottom-44 right-4 z-30 flex items-center gap-2 rounded-lg bg-[#F5C518] px-3 py-2 text-[14px] font-bold text-[#0B2A4A] shadow-lg" aria-label="Ir al último mensaje">
                  ↓ Latest{messages.length - seenCount > 0 ? " · " + (messages.length - seenCount) + " new" : ""}
                </button>
              )}

              <div className="z-30 mt-auto shrink-0 border-t border-slate-200 bg-white px-1.5 pb-1 pt-1.5 sm:px-5" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 4px)" }} aria-label="Write a message">
                <div className="mx-auto w-full max-w-[1400px]">
                  {/* §113 (Parte 1.1): the typing indicator — while a
                      round runs, the bar names exactly who is writing
                      right now, with its dots, so the conversation
                      reads alive instead of silent. */}
                  
                  {sending && workingIds.length > 0 && (
                    <div className="mb-2 flex items-center gap-2 px-1 text-[15px] font-semibold text-slate-700" role="status" aria-live="polite">
                      <span className="flex items-end gap-1" aria-hidden="true">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#F5C518]" style={{ animationDelay: "0ms" }} />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#F5C518]" style={{ animationDelay: "150ms" }} />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#F5C518]" style={{ animationDelay: "300ms" }} />
                      </span>
                      <span className="min-w-0 truncate">{workingIds.map((id) => AGENT_NAMES[id] + (workingSince[id] ? " desde las " + exactTime(workingSince[id] as number) : "")).join(", ")} trabajando ahora — escribe para intervenir</span>
                    </div>
                  )}
                  {sending && workingIds.some((id) => partialText[id]) && (
                    <div className="mb-2 space-y-1 px-1" aria-live="polite">
                      {workingIds.filter((id) => partialText[id]).slice(0, 2).map((id) => (
                        <div key={id} className="h-7 truncate rounded-lg bg-slate-50 px-2.5 py-1 text-[14px] leading-5 text-slate-800"><strong>{AGENT_NAMES[id]}:</strong> {partialText[id]}</div>
                      ))}
                    </div>
                  )}
                  {/* §113 (Parte 1.3): while Miguel types a slash, the
                      room's commands show themselves — tapping one
                      fills the box; sending runs it. */}
                  {input.trimStart().startsWith("/") && !sending && (
                    <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                      <span className="text-[14px] font-semibold tracking-[0.14em] text-slate-500">COMMANDS</span>
                      <button type="button" onClick={() => setInput("/resumen")} className="rounded-full border border-[#D9A800] bg-[#FFF3C4] px-2.5 py-1 text-[14px] font-bold text-[#7A5C00] hover:bg-[#FFEFA8]">/resumen — instant summary</button>
                      <button type="button" onClick={() => setInput("/ideas")} className="rounded-full border border-[#D9A800] bg-[#FFF3C4] px-2.5 py-1 text-[14px] font-bold text-[#7A5C00] hover:bg-[#FFEFA8]">/ideas — agent proposals</button>
                    </div>
                  )}
                  {specialistOffer && !sending && (
                    <div className="mb-2 rounded-2xl border border-[#F5C518]/60 bg-[#0A2038] p-3 text-[15px] leading-5 text-slate-100">
                      <p>Esto no es especialidad de {specialistOffer.activeNames}. El especialista es <strong>{AGENT_NAMES[specialistOffer.specialistId]}</strong>.</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" className="min-h-10 rounded-full bg-[#F5C518] px-4 font-bold text-[#0B2A4A]" onClick={() => { const offer = specialistOffer; setSpecialistOffer(null); void (async () => { if (!participants.includes(offer.specialistId)) await toggleParticipant(offer.specialistId); void runRound(offer.content, { forceIds: Array.from(new Set([...participants, offer.specialistId])), skipOffer: true, alreadyPosted: true }) })() }}>Activar a {AGENT_NAMES[specialistOffer.specialistId]} y pasarle esto (ACTIVATE)</button>
                        <button type="button" className="min-h-10 rounded-full bg-[#173B63] px-4 font-bold text-white" onClick={() => { const offer = specialistOffer; setSpecialistOffer(null); void runRound(offer.content, { skipOffer: true, alreadyPosted: true }) }}>Seguir con {specialistOffer.activeNames}</button>
                      </div>
                    </div>
                  )}
                  {replyTarget && (
                    <div className="mb-2 flex items-center gap-2 rounded-xl border border-[#4B78A8]/25 bg-[#EEF4FA] px-3 py-2">
                      <div className="min-w-0 flex-1 border-l-[3px] border-[#4B78A8] pl-2">
                        <div className="text-[12px] font-bold text-[#315A83]">Replying to {replyTarget.author}{replyTarget.agentId ? " · only this agent" : ""}</div>
                        <div className="truncate text-[13px] text-slate-600">{clipDigest(replyTarget.content, 180)}</div>
                      </div>
                      <button type="button" onClick={() => setReplyTarget(null)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200" aria-label="Cancel reply"><X size={15} /></button>
                    </div>
                  )}
                  {attachment && (
                    <div className="mb-2 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2">
                      {attachment.type.startsWith("image/") ? <img src={attachment.dataUrl} alt={attachment.name} className="h-14 w-14 rounded-xl object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white text-2xl">📎</span>}
                      <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-slate-800">{attachment.name}</span>
                      <button type="button" onClick={() => setAttachment(null)} aria-label="Quitar adjunto" className="min-h-10 shrink-0 rounded-full bg-white px-3 text-[15px] font-bold text-rose-700 ring-1 ring-rose-200">Quitar</button>
                    </div>
                  )}
                  <div className="flex items-end gap-1.5 rounded-[24px] border border-slate-200 bg-white p-1.5 focus-within:border-[#4B78A8] focus-within:ring-4 focus-within:ring-blue-100">
                    <input ref={fileInputRef} type="file" accept="image/*,.pdf,.txt" className="hidden" aria-label="Adjuntar foto o archivo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pickAttachment(f) }} />
                    <button type="button" onClick={() => fileInputRef.current?.click()} aria-label="Add photo or file" title="Add photo or file" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#173B63] text-white hover:bg-[#214D7A]"><Plus size={24} /></button>
                    <button type="button" onClick={listening ? stopVoice : () => void startVoice()} aria-label={listening ? "Stop voice input" : "Start voice input"} className={"relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full " + (listening ? "bg-[#F5C518] text-[#0B2A4A]" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900") + " disabled:opacity-40"}>
                      {listening ? <MicOff size={19} /> : <Mic size={19} />}
                      {listening && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-sky-300 ring-2 ring-[#0C2748]" />}
                    </button>
                    <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send() } }} rows={2} placeholder={sending ? "Escribe mientras trabajan: «espera», «cambia esto»…" : threadFilter === "all" ? "Message the team…" : "Message " + AGENT_NAMES[threadFilter] + " privately…"} className="max-h-32 min-h-[48px] flex-1 resize-y bg-transparent px-2 py-1.5 text-[18px] leading-7 text-slate-800 outline-none placeholder:text-slate-400 disabled:opacity-50" />
                    <button type="button" onClick={() => setVoiceReply((value) => !value)} className={"flex h-10 w-10 shrink-0 items-center justify-center rounded-full " + (voiceReply ? "bg-[#F5C518]/20 text-[#F5C518]" : "text-slate-500 hover:bg-white/10")} aria-label={voiceReply ? "Turn voice replies off" : "Turn voice replies on"}>{voiceReply ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
                    <button type="button" onClick={() => void send()} disabled={(!input.trim() && !attachment) || !threadId || (threadFilter === "all" && !participants.length && coordinatorId === "none" && mode === "free") || (threadFilter !== "all" && !statuses[threadFilter]?.configured)} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#173B63] text-white shadow-sm hover:bg-[#214D7A] disabled:cursor-not-allowed disabled:opacity-40" aria-label={threadFilter === "all" ? "Send message to team" : "Send private message to " + AGENT_NAMES[threadFilter]}>{sending ? <Loader2 size={19} className="animate-spin" /> : <Send size={19} />}</button>
                  </div>
                  {(voiceError || listening) && <div className="mt-1 flex items-center justify-between gap-3 px-1 text-[14px] font-semibold text-slate-600">
                    <span className={voiceError || listening ? "" : "max-md:hidden"}>{voiceError || (listening ? "Listening — speak now. Audio is not stored." : threadFilter === "all" ? "Team room · selected agents reply here." : "Private channel · only " + AGENT_NAMES[threadFilter] + " receives this message.")}</span>
                    <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
                  </div>}
                </div>
              </div>
            </div>

            {rightOpen && (
              <aside className="fixed inset-y-0 right-0 z-40 flex w-[min(90vw,360px)] shrink-0 flex-col border-l border-slate-800 bg-[#0B2440] p-4 shadow-2xl">
                <div className="mb-4 flex items-center justify-between"><span className="text-[14px] font-semibold tracking-[0.18em] text-slate-500">MEMORY FOR THIS TOPIC ONLY</span><button type="button" onClick={() => setRightOpen(false)} className="flex h-9 items-center gap-1 rounded-full border border-white/15 px-3 text-[14px] text-slate-200"><X size={13} /> Close</button></div>
                <textarea value={topicNotes} onChange={(event) => setTopicNotes(event.target.value.slice(0, 8000))} rows={5} placeholder="Notes and decisions for this topic. Only included agents receive these notes." className="mb-3 w-full resize-y rounded-lg border border-slate-700 bg-[#0A2038] p-2 text-[14px] text-slate-200 outline-none" />
                <button type="button" onClick={() => { if (threadId) { if (threadFilter !== "all") void saveCloud(threadId, [threadFilter], messages, topicNotes, "free", "none", "", threadFilter, teamContextRef.current?.id); else void saveCloud(threadId, participants, messages, topicNotes, mode, coordinatorId) } }} disabled={!threadId || sending} className="mb-3 rounded-lg border border-slate-700 px-3 py-2 text-[14px] text-slate-300">Save topic memory</button>
                <div className="mb-4 rounded-xl border border-slate-800 bg-[#0E2C4E] p-3">
                  <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-slate-300"><ShieldCheck size={14} className="text-emerald-400" /> Memory status</div>
                  <p className="text-[14px] text-slate-400">{cloudState === "saved" ? "This topic is saved to your signed-in CRM account." : cloudState === "loading" ? "Checking account history…" : "The live transcript stays in this browser until the final report is archived to your CRM. Browser localStorage is not encrypted; cloud archiving requires the approved database migration."}</p>
                  <div className="mt-2 flex items-center gap-1 text-[14px] text-slate-500">{cloudState === "saved" ? <Check size={11} className="text-emerald-400" /> : <AlertCircle size={11} />} {cloudState === "saved" ? "Synced" : "Local fallback"}</div>
                </div>
                <div className="mb-2 text-[14px] font-semibold tracking-[0.16em] text-slate-500">RECENT TOPICS</div>
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                  {history.length === 0 && <p className="py-3 text-[14px] text-slate-600">No cloud topics yet.</p>}
                  {history.map((item) => (
                    <button key={item.id} type="button" onClick={() => openConversation(item)} className={"w-full rounded-lg px-3 py-2 text-left hover:bg-slate-800 " + (threadId === item.id ? "bg-slate-800" : "")}>
                      <span className="block truncate text-[14px] text-slate-300">{item.title || "Conversation"}</span>
                      <span className="mt-1 block text-[14px] text-slate-600">{new Date(item.updated_at).toLocaleDateString()}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 border-t border-slate-800 pt-3 text-[14px] leading-5 text-slate-600">Only your authenticated account can read its saved topics. Each provider receives the pinned brief, the rolling summary and your new message — not the full transcript.</div>
              </aside>
            )}
          </div>
          </div>
        </section>
      </main>
<style>{`        @keyframes sala-token-travel { 0% { transform: translateX(-110%); } 100% { transform: translateX(330%); } }
        [data-sala-redesign="light"] { color-scheme: light; }
        [data-sala-redesign="light"] main, [data-sala-redesign="light"] section { background-color: #F4F7FB; }
        [data-sala-redesign="light"] [class*="bg-[#0B2440]"], [data-sala-redesign="light"] [class*="bg-[#0C2748]"], [data-sala-redesign="light"] [class*="bg-[#0E2C4E]"], [data-sala-redesign="light"] [class*="bg-[#081E33]"], [data-sala-redesign="light"] [class*="bg-[#0A2038]"] { background-color: #FFFFFF !important; color: #263B54 !important; }
        [data-sala-redesign="light"] [class*="border-slate-800"], [data-sala-redesign="light"] [class*="border-white/"] { border-color: #E3EAF2 !important; }
        [data-sala-redesign="light"] [class*="text-white"], [data-sala-redesign="light"] [class*="text-slate-100"], [data-sala-redesign="light"] [class*="text-slate-200"], [data-sala-redesign="light"] [class*="text-slate-300"] { color: #263B54 !important; }
        [data-sala-redesign="light"] button[class*="bg-[#173B63]"], [data-sala-redesign="light"] a[class*="bg-[#173B63]"] { color: #FFFFFF !important; }
        [data-sala-redesign="light"] textarea, [data-sala-redesign="light"] input, [data-sala-redesign="light"] select { color: #263B54; }
        [data-sala-redesign="light"] textarea::placeholder, [data-sala-redesign="light"] input::placeholder { color: #8795A7; }`}</style>
    </div>
  )
}
