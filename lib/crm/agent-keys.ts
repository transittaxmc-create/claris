import "server-only"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

/**
 * LAS LLAVES DE LOS AGENTES — lectura SOLO server-side (manual §75).
 * Miguel pega las llaves en Settings → AGENTS — API KEYS; viven en su
 * fila de crm_settings, dentro del jsonb del vehículo, en el campo
 * reservado `agentConfig` (el mismo patrón que tomtomApiKey, §67):
 *   agentConfig = {
 *     keys:   { gemini?, deepseek?, anthropic?, openai?, xai?, openrouter?, zai?, groq?, cloudflare?, siliconflow?, mistral?, cohere?, pollinations?, scaleway?, alibaba?, requesty?, vercelGateway?, netmind?, meta? },
 *     cloudflareAccountId?: string  // §83: la cuenta de Cloudflare
 *             // acompaña al token guardado en keys.cloudflare
 *     custom: [{ id, name, apiKey, model?, endpoint? }]  // agentes
 *             // extra que Miguel agrega; endpoint compatible OpenAI
 *   }
 * La ruta de estado quita `agentConfig` de la bajada al cliente y lo
 * preserva al guardar el vehículo: el navegador NUNCA recibe una llave.
 * Orden de fuentes para un agente integrado: 1) la llave guardada en
 * Settings; 2) la variable de entorno (GEMINI_API_KEY / OPENAI_API_KEY
 * / DEEPSEEK_API_KEY / ANTHROPIC_API_KEY / XAI_API_KEY /
 * OPENROUTER_API_KEY / ZAI_API_KEY / GROQ_API_KEY /
 * CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID / SILICONFLOW_API_KEY /
 * MISTRAL_API_KEY / COHERE_API_KEY / POLLINATIONS_API_KEY /
 * SCALEWAY_API_KEY / ALIBABA_API_KEY / REQUESTY_API_KEY /
 * VERCEL_AI_GATEWAY_API_KEY / NETMIND_API_KEY). Ninguna función de
 * este archivo devuelve una
 * llave a una respuesta: quien llama recibe la respuesta del agente o
 * el estado { configured }.
 * §75: Gemini + DeepSeek (Dixie). §76: + Anthropic (Claude), OpenAI
 * (ChatGPT) y xAI (Grok), mismo patrón. §82: + OpenRouter — UNA llave
 * para el PAQUETE GRATIS de modelos (OPENROUTER_FREE_PACKAGE, abajo):
 * sin llave guardada el proveedor nace apagado en la sala (switch
 * deshabilitado, "Needs key"), igual que los demás.
 * §83: + TRES paquetes gratis más, mismo patrón — Z.AI (GLM Flash a
 * $0 permanente), Groq (nivel gratis) y Cloudflare Workers AI (10,000
 * Neurons/día; necesita DOS valores: Account ID + API Token, el ID
 * vive en `cloudflareAccountId` del mismo agentConfig).
 * §84: + Antigravity — NO es un proveedor con llave: NO entra en
 * BuiltInAgentId ni tiene campo en Settings. Es el agente gestionado
 * de Google en la API de Gemini (Interactions API, preview) y corre
 * con la llave de Gemini YA guardada: su estado público `antigravity`
 * en getAgentsStatus ES el estado de Gemini, espejado. (La cuenta de
 * Antigravity de Miguel NO se conecta: sus términos prohíben usar
 * sus credenciales dentro de apps de terceros; la vía legítima que
 * documenta Google es este agente por la API de Gemini.)
 * §85: + TRES proveedores gratis más, mismo patrón — SiliconFlow
 * (API compatible con OpenAI; modelos abiertos con límites fijos en
 * su nivel gratis y $1 de crédito inicial; el DeepSeek-R1 completo
 * encabeza el paquete con topes especiales de 30 peticiones/hora y
 * 100/día sin verificación de identidad), Mistral (plan Experiment
 * gratis, sin tarjeta, con verificación telefónica; alias `latest`
 * oficiales) y Cohere (llave trial gratis, sin tarjeta, 1,000
 * llamadas/mes en total, solo uso de evaluación; su API v2 NO es
 * formato OpenAI y lleva adaptador propio en /api/ai-chat).
 * §86: + DOS proveedores gratis más, mismo patrón — Pollinations
 * (gratis permanente: los créditos se GANAN completando Quests, sin
 * tarjeta; las cantidades de recompensa NO están publicadas) y
 * Scaleway Generative APIs (proveedor francés/europeo; gratis SOLO
 * mientras dure su beta — su FAQ oficial dice que al pasar a
 * disponibilidad general será pago por uso — más 1M de tokens de
 * bienvenida para clientes nuevos).
 * §87: + Alibaba (Qwen) como participante INDIVIDUAL, en su propio
 * paquete — Model Studio internacional (Singapur), API compatible
 * con OpenAI. Su cuota gratis NO es permanente: cada modelo del
 * paquete trae SU PROPIA cuota de 1,000,000 de tokens por 90 días
 * para cuentas nuevas (página oficial de precios, Singapur); las
 * cuotas de los modelos clásicos (qwen-plus, qwen-turbo, qwen-max,
 * qwen3-max) fueron RETIRADAS para usuarios nuevos. Pasada la
 * cuota, los precios de Qwen están entre los más baratos del
 * mercado (cifras oficiales en ALIBABA_FREE_PACKAGE, abajo).
 * §88: + DOS puertas gratis más en UN solo paquete, mismo patrón —
 * Requesty (nivel gratis $0: 200 peticiones al día, sin tarjeta,
 * SOLO sus modelos marcados gratis; API compatible con OpenAI en
 * https://router.requesty.ai/v1, doc oficial) y Vercel AI Gateway
 * (la puerta de la propia casa de Copiloto: $5 de crédito gratis al
 * mes en el nivel gratis, con topes de 20 peticiones/minuto, 100 al
 * día y 1M de tokens al día; sus modelos a $0 del catálogo oficial
 * NO consumen ese crédito). La llave de Vercel se guarda bajo el id
 * interno `vercelGateway` (el id público del participante es
 * "vercel-gateway").
 * §89: + NetMind AI como participante INDIVIDUAL, en su propio
 * paquete — una sola llave para 100+ modelos, API compatible con
 * OpenAI en https://api.netmind.ai/inference-api/openai/v1 (blog
 * oficial de NetMind; el endpoint responde 401 sin llave, verificado
 * 2026-12-04). Su plan Free ($0, sin tarjeta, página oficial de
 * precios) arranca con 1,000 créditos de registro: es un crédito
 * ÚNICO, no un nivel gratis permanente — se gasta por token al
 * precio publicado de cada modelo y su página de precios NO
 * publica fecha de vencimiento para esos créditos.
 * §117: + LA UNIFICACIÓN DE FUENTE. Miguel pegó dos llaves (la de
 * OpenAI y la de Cloudflare) en el formulario de agente
 * PERSONALIZADO — quedaron guardadas en `custom` con los nombres
 * «Chatgpt» y «Cloudflare» — y Settings se las pintaba activas
 * mientras la Sala leía SOLO keys{} y las mostraba sin llave: dos
 * verdades para la misma llave. Desde §117 la resolución de cada
 * integrado acepta, tras su campo propio y antes de la variable de
 * entorno, la llave de un personalizado cuyo nombre ES ese
 * proveedor (ver CUSTOM_NAME_ALIASES): lo que Settings marca activo
 * es lo mismo que la Sala lee. El campo propio siempre manda — el
 * alias solo cubre el hueco, nunca lo pisa.
 */

export type BuiltInAgentId = "gemini" | "deepseek" | "anthropic" | "openai" | "xai" | "openrouter" | "zai" | "groq" | "cloudflare" | "siliconflow" | "mistral" | "cohere" | "pollinations" | "scaleway" | "alibaba" | "requesty" | "vercelGateway" | "netmind" | "meta" | "ollama"

export const BUILT_IN_AGENT_IDS: BuiltInAgentId[] = ["gemini", "deepseek", "anthropic", "openai", "xai", "openrouter", "zai", "groq", "cloudflare", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercelGateway", "netmind", "meta", "ollama"]

/** §278 Ollama Cloud (Miguel, 2026-12-16): modelo por defecto, el
 *  nuevo DeepSeek V4.1 Flash 1214. Nombre DIRECTO de ollama.com
 *  (verificado en docs.ollama.com/cloud/models y en la lista viva
 *  /api/tags con la llave de Miguel: 28 modelos); el sufijo -cloud
 *  es solo para la app/CLI local, nunca para la API directa. */
export const OLLAMA_DEFAULT_MODEL = "deepseek-v4.1-flash:1214"
export const OLLAMA_DEFAULT_MODEL_NAME = "DeepSeek V4.1 Flash 1214"

/** §242 Meta en Sala por DOS rutas, un solo agente visible `meta`:
 * directo Meta Model API manda si hay llave Meta; si no, la llave
 * OpenRouter ya guardada con Muse Ember 1.1 fijado. La ruta se
 * declara siempre; nunca se dice directo cuando fue OpenRouter. */
export const META_OPENROUTER_MODEL = "meta/muse-ember-1.1:free"
export const META_DIRECT_FAST_MODEL = "muse-ember-1.1"
export const META_DIRECT_STRONG_MODEL = "muse-spark-1.3"
export type MetaRoute = "meta-direct" | "openrouter"

/**
 * EL PAQUETE GRATIS DE OPENROUTER (manual §82, elección de Miguel,
 * 2026-12-04): los modelos `:free` más fuertes del catálogo real de
 * OpenRouter, EN ORDEN de intento — /api/ai-chat prueba el primero y
 * cae al siguiente solo si el proveedor falla o limita (429). Todos
 * cuestan $0; el nivel gratis de la cuenta permite 20 peticiones por
 * minuto y 50 al día (1,000 al día tras $10 acumulados en créditos).
 * `name` es la firma visible en el hilo: se ve QUÉ modelo respondió.
 */
export const OPENROUTER_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "nvidia/nemotron-3-ultra-550b-a55b:free", name: "Nemotron 3 Ultra" },
  { id: "nvidia/nemotron-3.5-super-vl:free", name: "Nemotron 3.5 Super VL" },
  { id: "baidu/ernie-5.5-flash-preview:free", name: "ERNIE-5.5-Flash-Preview" },
  { id: "google/gemma-4-31b-it:free", name: "Gemma 4 31B" },
  { id: "particle-ai/particle-1:free", name: "Particle-1" },
  { id: "nvidia/nemotron-3.5-lightning:free", name: "Nemotron 3.5 Lightning" },
]

/**
 * EL PAQUETE GRATIS DE Z.AI (manual §83, 2026-12-04): los tres modelos
 * GLM Flash que la página oficial de precios de Z.AI lista a $0
 * PERMANENTE (entrada, salida y caché en "Free") — no es crédito de
 * prueba. API compatible con OpenAI en https://api.z.ai/api/paas/v4.
 * Orden de intento: el texto más nuevo primero, la visión en el medio
 * (el ojo del paquete) y el Flash anterior como último respaldo.
 */
export const ZAI_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "glm-4.7-flash", name: "GLM-4.7-Flash" },
  { id: "glm-4.6v-flash", name: "GLM-4.6V-Flash" },
  { id: "glm-4.5-flash", name: "GLM-4.5-Flash" },
]

/**
 * EL PAQUETE GRATIS DE GROQ (manual §83, 2026-12-04): los modelos de
 * chat del plan Free de Groq según su documentación oficial (30 RPM y
 * 1,000 peticiones al día POR MODELO). Orden: el GPT-OSS grande
 * primero, Qwen3.8 (razona y ve imágenes) después, el GPT-OSS rápido
 * como respaldo.
 */
export const GROQ_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B" },
  { id: "qwen/qwen3.8-27b", name: "Qwen3.8 27B" },
  { id: "openai/gpt-oss-20b", name: "GPT-OSS 20B" },
]

/**
 * EL PAQUETE GRATIS DE CLOUDFLARE WORKERS AI (manual §83,
 * 2026-12-04): IDs exactos del catálogo @cf de Cloudflare, todos
 * dentro del nivel gratis (10,000 Neurons al día). Se llama por el
 * endpoint compatible con OpenAI de la cuenta:
 * /accounts/{accountId}/ai/v1/chat/completions. Orden: Llama 3.3 70B
 * primero, Qwen3 30B después, DeepSeek-R1 destilado (razonamiento)
 * como respaldo.
 */
export const CLOUDFLARE_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", name: "Llama 3.3 70B" },
  { id: "@cf/qwen/qwen3-30b-a3b-fp8", name: "Qwen3 30B" },
  { id: "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", name: "DeepSeek-R1 Distill" },
]

/**
 * EL PAQUETE DE SILICONFLOW (manual §85, 2026-12-04): API compatible
 * con OpenAI en https://api.siliconflow.com/v1 (la internacional; la
 * de China es .cn y exige verificación de identidad china, inutilizable
 * desde EE. UU.). Según su documentación oficial: los modelos marcados
 * gratis llevan límites FIJOS de velocidad (las cuentas nuevas empiezan
 * en el nivel L0: 1,000 RPM / 40,000 TPM) y toda cuenta nueva arranca
 * con $1 de crédito gratis. DeepSeek-R1 y DeepSeek-V3 tienen topes
 * especiales: 30 peticiones/hora para todos y 100/día para cuentas sin
 * verificación de identidad. Orden: el R1 COMPLETO primero (la razón
 * de este paquete), Qwen3 8B después, GLM-4 9B como respaldo.
 */
export const SILICONFLOW_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "deepseek-ai/DeepSeek-R1", name: "DeepSeek-R1" },
  { id: "Qwen/Qwen3-8B", name: "Qwen3 8B" },
  { id: "THUDM/GLM-4-9B-0414", name: "GLM-4 9B" },
]

/**
 * EL PAQUETE GRATIS DE MISTRAL (manual §85, 2026-12-04): el plan
 * Experiment de La Plateforme es gratis, sin tarjeta (con verificación
 * telefónica), da acceso a TODOS los modelos y permite ~1 petición por
 * segundo por modelo, 500K tokens/minuto y ~1B de tokens/mes por
 * modelo (los datos del nivel gratis pueden usarse para entrenamiento
 * salvo que se desactive en la consola de administración). Se usan los
 * alias oficiales `latest` para que el paquete siga siempre al modelo
 * vigente: Small primero, Medium después, Codestral (código) como
 * respaldo. API compatible con OpenAI en https://api.mistral.ai/v1.
 */
export const MISTRAL_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "mistral-small-latest", name: "Mistral Small" },
  { id: "mistral-medium-latest", name: "Mistral Medium" },
  { id: "codestral-latest", name: "Codestral" },
]

/**
 * EL PAQUETE GRATIS DE COHERE (manual §85, 2026-12-04): la llave
 * trial es gratis, sin tarjeta, con 1,000 llamadas a la API al MES en
 * total (Chat: 20 peticiones/minuto por modelo) y solo para uso de
 * evaluación / no comercial, según docs.cohere.com. Su API NO es
 * formato OpenAI: el chat va a POST https://api.cohere.com/v2/chat y
 * el texto vuelve en message.content[] (adaptador propio en
 * /api/ai-chat). Orden: Command A (el buque insignia) primero,
 * Command R7B (el ligero) como respaldo.
 */
export const COHERE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "command-a-03-2025", name: "Command A" },
  { id: "command-r7b-12-2024", name: "Command R7B" },
]

/**
 * EL PAQUETE GRATIS DE POLLINATIONS (manual §86, 2026-12-04):
 * gratis PERMANENTE sin tarjeta — el saldo se gana completando
 * Quests en pollinations.ai (la primera llave ya gana una
 * recompensa); las cantidades de recompensa NO están publicadas en
 * su documentación, así que no se promete ninguna cifra. API
 * compatible con OpenAI en https://gen.pollinations.ai/v1. IDs
 * EXACTOS verificados en su lista oficial de modelos
 * (GET /v1/models, 2026-12-04), todos con entrada utilizable sin
 * plan de pago (paid_only: false) y saludables: la familia DeepSeek
 * vigente en su lista es la V4 (ya no lista un V3.2), el Qwen grande
 * es el VL 235B (ve imágenes, como el ojo de los paquetes §83/§85),
 * GLM-5.3 y Kimi K3.1 Pro cierran el paquete.
 */
export const POLLINATIONS_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
  { id: "qwen/qwen3-vl-235b-a22b-thinking", name: "Qwen3 VL 235B" },
  { id: "z-ai/glm-5.3", name: "GLM-5.3" },
  { id: "moonshotai/kimi-k3.1-pro", name: "Kimi K3.1 Pro" },
]

/**
 * EL PAQUETE GRATIS DE SCALEWAY (manual §86, 2026-12-04): Scaleway
 * es un proveedor FRANCÉS/europeo y sus Generative APIs son gratis
 * SOLO mientras dure el beta — su FAQ oficial dice que al pasar a
 * disponibilidad general el servicio será pago por uso — más un
 * nivel de bienvenida de 1,000,000 de tokens para clientes nuevos.
 * API compatible con OpenAI (reemplazo directo, según su doc) en
 * https://api.scaleway.ai/v1; la llave es la Secret Key de IAM de
 * Scaleway. IDs EXACTOS de su catálogo oficial serverless
 * (verificados 2026-12-04): GLM-5.3 primero, DeepSeek V4.1 Flash
 * después, Qwen3.8 27B y Llama 3.3 70B como respaldos.
 */
export const SCALEWAY_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "glm-5.3", name: "GLM-5.3" },
  { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
  { id: "qwen3.8-27b", name: "Qwen3.8 27B" },
  { id: "llama-3.3-70b-instruct", name: "Llama 3.3 70B" },
]

/**
 * EL PAQUETE DE ALIBABA / QWEN (manual §87, 2026-12-04): Alibaba
 * Cloud Model Studio, región internacional (Singapur) — la ÚNICA
 * región con cuota gratis — con API compatible con OpenAI en
 * https://dashscope-intl.aliyuncs.com/compatible-mode/v1 (doc
 * oficial de URLs base). La cuota NO es permanente: según la
 * página oficial de precios (Singapur) y la doc oficial de cuota
 * gratis, cada modelo trae SU PROPIA cuota independiente de
 * 1,000,000 de tokens, válida 90 días desde la activación de
 * Model Studio; las cuotas de qwen-plus, qwen-turbo, qwen-max y
 * qwen3-max fueron RETIRADAS para usuarios nuevos, así que el
 * paquete usa SOLO modelos con la cuota viva hoy: el Plus vigente
 * primero, el Flash vigente después y el Max vigente (también con
 * cuota) como respaldo. Pasada la cuota, los precios oficiales de
 * Singapur por millón de tokens son de los más baratos del
 * mercado: Qwen3.7 Plus $0.4 entrada / $1.6 salida, Qwen3.8 Flash
 * $0.15 / $0.47 y Qwen4 Max $1.5 / $4.5.
 */
export const ALIBABA_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "qwen3.7-plus", name: "Qwen3.7 Plus" },
  { id: "qwen3.8-flash", name: "Qwen3.8 Flash" },
  { id: "qwen4-max", name: "Qwen4 Max" },
]

/**
 * EL PAQUETE GRATIS DE REQUESTY (manual §88, 2026-12-04): puerta
 * compatible con OpenAI en https://router.requesty.ai/v1 (doc
 * oficial de Requesty, Quickstart). Su nivel gratis es $0 de
 * verdad: 200 peticiones al día y 20 por minuto, sin tarjeta, y
 * SOLO corre los modelos que Requesty marca gratis — el resto de
 * su catálogo (600+) es pago por uso con la misma llave. IDs
 * EXACTOS verificados a precio $0 (entrada y salida) en el
 * catálogo oficial en vivo (GET /v1/models, 2026-12-04): el
 * Nemotron 3 Ultra de NVIDIA primero (el más fuerte de la lista
 * gratis), Gemma 4 31B después (multimodal: es el ojo del paquete)
 * y Nemotron 3.5 Lightning como respaldo rápido.
 */
export const REQUESTY_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "nvidia/nemotron-3-ultra-550b-a55b", name: "Nemotron 3 Ultra" },
  { id: "google/gemma-4-31b-it", name: "Gemma 4 31B" },
  { id: "nvidia/nemotron-3.5-lightning-30b-a3b", name: "Nemotron 3.5 Lightning" },
]

/**
 * EL PAQUETE GRATIS DE VERCEL AI GATEWAY (manual §88, 2026-12-04):
 * la puerta de modelos de la propia Vercel — donde ya vive
 * Copiloto — compatible con OpenAI en https://ai-gateway.vercel.sh/v1
 * (doc oficial). El nivel gratis incluye $5 de crédito al mes con
 * topes de 20 peticiones/minuto, 100 al día y 1M de tokens al día;
 * el crédito es chico, así que el paquete usa SOLO los modelos de
 * CHAT que su catálogo oficial en vivo lista a $0 (precio de
 * entrada y salida en cero, verificados 2026-12-04 en
 * GET /v1/models): esos modelos NO consumen el crédito. Orden:
 * Nemotron 3.5 Lightning Free primero (el modelo gratis anunciado
 * por Vercel), Flint v1.1 (código agéntico) después y Beam 1.0
 * Contributor como respaldo (gratis bajo términos de contribuidor:
 * Reflection puede usar los prompts para mejorar sus modelos).
 */
export const VERCEL_GATEWAY_FREE_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "nvidia/nemotron-3.5-lightning-free", name: "Nemotron 3.5 Lightning Free" },
  { id: "recursive/flint-v1.1", name: "Flint v1.1" },
  { id: "reflection/beam-contributor", name: "Beam 1.0 Contributor" },
]

/**
 * EL PAQUETE DE NETMIND (manual §89, 2026-12-04): NetMind AI —
 * una sola llave para 100+ modelos, API compatible con OpenAI en
 * https://api.netmind.ai/inference-api/openai/v1 (blog oficial de
 * NetMind; GET /models sin llave responde 401, verificado en vivo
 * 2026-12-04). Su plan Free es $0, sin tarjeta, y arranca con
 * 1,000 créditos al registrarse (página oficial de precios,
 * power.netmind.ai/pricing): es un crédito ÚNICO de registro, NO
 * un nivel gratis permanente — el uso se cobra por token al precio
 * publicado de cada modelo (entrada/salida por millón de tokens) y
 * la página de precios NO publica vencimiento para esos créditos.
 * IDs EXACTOS del catálogo oficial vigente de NetMind (su
 * manifiesto de modelos publicado por NetMind-AI y su biblioteca
 * de modelos, verificados 2026-12-04): el DeepSeek más capaz
 * primero (V4 Pro), su Flash después y Qwen3.8 Max como respaldo.
 */
export const NETMIND_PACKAGE: Array<{ id: string; name: string }> = [
  { id: "deepseek-ai/DeepSeek-V4-Pro", name: "DeepSeek V4 Pro" },
  { id: "deepseek-ai/DeepSeek-V4.1-Flash", name: "DeepSeek V4.1 Flash" },
  { id: "Qwen/Qwen3.8-Max", name: "Qwen3.8 Max" },
]

/**
 * ANTIGRAVITY (manual §84, 2026-12-04): el agente gestionado de
 * Google en la API de Gemini (Interactions API, en preview) — el
 * mismo harness del IDE de Antigravity, invocable desde el servidor
 * con la llave de Gemini. NO es un BuiltInAgentId: no tiene llave
 * propia ni campo en Settings; /api/ai-chat lo despacha con
 * getBuiltInAgentKey("gemini") y su estado "configurado" es el de
 * Gemini (ver getAgentsStatus). Ejecuta UNA tarea completa por
 * llamada dentro de su propio sandbox de Google (código, archivos,
 * web) — no es un modelo de chat.
 */
export const ANTIGRAVITY_INTERACTIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions"
export const ANTIGRAVITY_AGENT_ID = "antigravity-preview-09-2026"

export type CustomAgent = {
  id: string
  name: string
  apiKey: string
  model?: string
  endpoint?: string
}

export type AgentConfig = {
  keys: Partial<Record<BuiltInAgentId, string>>
  custom: CustomAgent[]
  /** §83: el Account ID de Cloudflare Workers AI; el API Token va en
   *  keys.cloudflare. Sin los DOS valores el proveedor no se enciende. */
  cloudflareAccountId?: string
  /** §120: marcas de estado de una llave GUARDADA — hoy solo
   *  «no_credits»: la llave autenticó contra el proveedor pero la
   *  cuenta no tiene créditos (xAI lo dice con su 403
   *  permission-denied). La marca se escribe al guardar, viaja en el
   *  estado público y se borra cuando un guardado verifica limpio o
   *  la llave se quita. La falta de fondos se MUESTRA, nunca bloquea
   *  el guardado de una llave válida. */
  keyWarnings?: Partial<Record<BuiltInAgentId, "no_credits">>
  /** §278: modelo de Ollama Cloud elegido por Miguel en Settings;
   *  persiste en su cuenta como las demás preferencias de agente.
   *  Ausente = OLLAMA_DEFAULT_MODEL. */
  ollamaModel?: string
}

const EMPTY: AgentConfig = { keys: {}, custom: [] }

function sanitize(raw: unknown): AgentConfig {
  if (!raw || typeof raw !== "object") return EMPTY
  const cfg = raw as { keys?: unknown; custom?: unknown; cloudflareAccountId?: unknown; keyWarnings?: unknown; ollamaModel?: unknown }
  const keys: AgentConfig["keys"] = {}
  if (cfg.keys && typeof cfg.keys === "object") {
    for (const id of BUILT_IN_AGENT_IDS) {
      const v = (cfg.keys as Record<string, unknown>)[id]
      if (typeof v === "string" && v.trim()) keys[id] = v.trim()
    }
  }
  const custom: CustomAgent[] = []
  if (Array.isArray(cfg.custom)) {
    for (const c of cfg.custom as Array<Record<string, unknown>>) {
      if (!c || typeof c !== "object") continue
      const id = typeof c.id === "string" ? c.id : ""
      const name = typeof c.name === "string" ? c.name.trim() : ""
      const apiKey = typeof c.apiKey === "string" ? c.apiKey.trim() : ""
      if (!id || !name) continue
      custom.push({
        id,
        name,
        apiKey,
        ...(typeof c.model === "string" && c.model.trim() ? { model: c.model.trim() } : {}),
        ...(typeof c.endpoint === "string" && c.endpoint.trim() ? { endpoint: c.endpoint.trim() } : {}),
      })
    }
  }
  // §120: las marcas de llave guardada (hoy solo «no_credits»)
  // sobreviven la lectura — si sanitize las tirara, el estado
  // público no podría pintarlas y Settings volvería a discrepar.
  const keyWarnings: AgentConfig["keyWarnings"] = {}
  if (cfg.keyWarnings && typeof cfg.keyWarnings === "object") {
    for (const id of BUILT_IN_AGENT_IDS) {
      if ((cfg.keyWarnings as Record<string, unknown>)[id] === "no_credits") keyWarnings[id] = "no_credits"
    }
  }
  return {
    keys,
    custom,
    ...(typeof cfg.cloudflareAccountId === "string" && cfg.cloudflareAccountId.trim()
      ? { cloudflareAccountId: cfg.cloudflareAccountId.trim() }
      : {}),
    ...(Object.keys(keyWarnings).length ? { keyWarnings } : {}),
    ...(typeof cfg.ollamaModel === "string" && cfg.ollamaModel.trim() && cfg.ollamaModel.trim().length <= 80 && !/\s/.test(cfg.ollamaModel.trim())
      ? { ollamaModel: cfg.ollamaModel.trim() }
      : {}),
  }
}

/**
 * §117: LOS ALIAS DE NOMBRE DE LOS AGENTES PERSONALIZADOS. Un
 * personalizado cuyo nombre ES un proveedor integrado («Chatgpt»,
 * «Cloudflare», «Claude», «Grok»…) hace las veces de ese proveedor
 * en TODA la resolución de llaves — estado, despacho y credenciales
 * — para que Settings y la Sala nunca discrepen sobre la misma
 * llave. La clave del mapa es el nombre normalizado (minúsculas,
 * sin nada que no sea letra o dígito: «Z.AI» → «zai», «Vercel AI
 * Gateway» → «vercelaigateway»).
 */
export const CUSTOM_NAME_ALIASES: Record<string, BuiltInAgentId> = {
  chatgpt: "openai",
  openai: "openai",
  claude: "anthropic",
  anthropic: "anthropic",
  grok: "xai",
  xai: "xai",
  deepseek: "deepseek",
  gemini: "gemini",
  openrouter: "openrouter",
  cloudflare: "cloudflare",
  zai: "zai",
  groq: "groq",
  mistral: "mistral",
  cohere: "cohere",
  siliconflow: "siliconflow",
  pollinations: "pollinations",
  scaleway: "scaleway",
  alibaba: "alibaba",
  qwen: "alibaba",
  requesty: "requesty",
  vercelaigateway: "vercelGateway",
  vercelgateway: "vercelGateway",
  netmind: "netmind",
  meta: "meta",
  ollama: "ollama",
}

/** El proveedor integrado al que apunta el nombre de un agente
 *  personalizado («ChatGPT» → openai), o null si no apunta a
 *  ninguno. Pura: la suite §117 la ejecuta extraída de esta fuente. */
export function customNameAliasId(name: string): BuiltInAgentId | null {
  const norm = name.trim().toLowerCase().replace(/[^a-z0-9]/g, "")
  return CUSTOM_NAME_ALIASES[norm] ?? null
}

/** El agente personalizado que hace las veces de un integrado
 *  (§117): el primero cuyo nombre es ese proveedor y trae llave. */
export function customAliasAgent(cfg: AgentConfig, id: BuiltInAgentId): CustomAgent | null {
  return cfg.custom.find((a) => a.apiKey && customNameAliasId(a.name) === id) || null
}

/** Lee el agentConfig del dueño de la sesión actual. Sin sesión o ante
 *  cualquier fallo devuelve vacío: el llamador cae a las variables de
 *  entorno. Nunca lanza. */
export async function readAgentConfig(): Promise<AgentConfig> {
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return EMPTY
    const { data, error } = await supabase.auth.getClaims()
    const userId = (data?.claims as { sub?: string } | undefined)?.sub
    if (error || !userId) return EMPTY
    const { data: row } = await supabase
      .from("crm_settings")
      .select("vehicle")
      .eq("user_id", userId)
      .maybeSingle()
    const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
    return sanitize(vehicle?.agentConfig)
  } catch {
    return EMPTY
  }
}

const ENV_FALLBACK: Record<BuiltInAgentId, () => string> = {
  gemini: () => (process.env.GEMINI_API_KEY || "").trim(),
  deepseek: () => (process.env.DEEPSEEK_API_KEY || "").trim(),
  anthropic: () => (process.env.ANTHROPIC_API_KEY || "").trim(),
  openai: () => (process.env.OPENAI_API_KEY || "").trim(),
  xai: () => (process.env.XAI_API_KEY || "").trim(),
  openrouter: () => (process.env.OPENROUTER_API_KEY || "").trim(),
  zai: () => (process.env.ZAI_API_KEY || "").trim(),
  groq: () => (process.env.GROQ_API_KEY || "").trim(),
  cloudflare: () => (process.env.CLOUDFLARE_API_TOKEN || "").trim(),
  siliconflow: () => (process.env.SILICONFLOW_API_KEY || "").trim(),
  mistral: () => (process.env.MISTRAL_API_KEY || "").trim(),
  cohere: () => (process.env.COHERE_API_KEY || "").trim(),
  pollinations: () => (process.env.POLLINATIONS_API_KEY || "").trim(),
  scaleway: () => (process.env.SCALEWAY_API_KEY || "").trim(),
  alibaba: () => (process.env.ALIBABA_API_KEY || "").trim(),
  requesty: () => (process.env.REQUESTY_API_KEY || "").trim(),
  vercelGateway: () => (process.env.VERCEL_AI_GATEWAY_API_KEY || "").trim(),
  netmind: () => (process.env.NETMIND_API_KEY || "").trim(),
  meta: () => (process.env.MODEL_API_KEY || process.env.META_API_KEY || "").trim(),
  ollama: () => (process.env.OLLAMA_API_KEY || "").trim(),
}

/** La llave vigente de un agente integrado: el campo propio de
 *  Settings primero, el personalizado-alias (§117) después, la env
 *  var de respaldo al final. "" si no hay ninguna. */
export async function getBuiltInAgentKey(id: BuiltInAgentId): Promise<string> {
  const cfg = await readAgentConfig()
  return cfg.keys[id] || customAliasAgent(cfg, id)?.apiKey || ENV_FALLBACK[id]()
}

/** §242: ruta vigente de Meta. Directo manda; OpenRouter solo si
 * no hay llave Meta. Devuelve llave SOLO al servidor llamador. */
export type MetaResolvedRoute = { route: MetaRoute; apiKey: string; source: "settings" | "env"; model: string; endpoint: string }

/** §243: TODAS las rutas Meta configuradas, directo primero. Si directo
 * devuelve HTTP 402 (sin saldo/crédito en la cuenta Meta), el llamador
 * cae VISIBLMENTE a OpenRouter Ember firmado como tal — nunca en
 * silencio. Sin 402 no hay caída: el error directo se muestra. */
export async function resolveMetaRoutes(strong = false): Promise<MetaResolvedRoute[]> {
  const cfg = await readAgentConfig()
  const routes: MetaResolvedRoute[] = []
  const directSettings = cfg.keys.meta || customAliasAgent(cfg, "meta")?.apiKey || ""
  const directKey = directSettings || ENV_FALLBACK.meta()
  if (directKey) routes.push({ route: "meta-direct", apiKey: directKey, source: directSettings ? "settings" : "env", model: strong ? META_DIRECT_STRONG_MODEL : META_DIRECT_FAST_MODEL, endpoint: "https://api.meta.ai/v1" })
  const orSettings = cfg.keys.openrouter || customAliasAgent(cfg, "openrouter")?.apiKey || ""
  const orKey = orSettings || ENV_FALLBACK.openrouter()
  if (orKey) routes.push({ route: "openrouter", apiKey: orKey, source: orSettings ? "settings" : "env", model: META_OPENROUTER_MODEL, endpoint: "https://openrouter.ai/api/v1" })
  return routes
}

export async function resolveMetaRoute(strong = false): Promise<MetaResolvedRoute | null> {
  const routes = await resolveMetaRoutes(strong)
  return routes[0] || null
}

/** §83: Cloudflare necesita DOS valores — el API Token (keys) y el
 *  Account ID (campo propio del agentConfig); cada uno con su env var
 *  de respaldo (CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID). Si falta
 *  cualquiera de los dos, el proveedor queda sin configurar. */
export async function getCloudflareCredentials(): Promise<{ accountId: string; apiToken: string }> {
  const cfg = await readAgentConfig()
  return {
    accountId: cfg.cloudflareAccountId || (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim(),
    // §117: el token también puede venir del personalizado «Cloudflare».
    apiToken: cfg.keys.cloudflare || customAliasAgent(cfg, "cloudflare")?.apiKey || ENV_FALLBACK.cloudflare(),
  }
}

/** Solo la variable de entorno (para la siembra §77: copiarla a
 *  Settings server-side sin que el valor pase por ningún cliente). */
export function getEnvAgentKey(id: BuiltInAgentId): string {
  return ENV_FALLBACK[id]()
}

/**
 * EL BRIEF DEL PROYECTO (manual §78): lo que todo agente del panel
 * sabe ANTES de la primera palabra — qué es Copiloto, el estado
 * verificado, las reglas fijas de Miguel y cómo pedir material (por
 * el canal de Amani, NUNCA pegado por Miguel). Vive EDITABLE en el
 * campo reservado `agentBrief` de crm_settings: Amani lo mantiene al
 * día sin tocar código ni redesplegar; este texto es solo el
 * respaldo cuando aún no hay copia guardada. /api/ai-chat lo inyecta
 * del lado del servidor en cada conversación del panel.
 */
export const DEFAULT_BRIEF = `BRIEF VIGENTE DE COPILOTO V7 — equipo de Miguel Cabrera (Island City Transit). Actualizado por Amani, 2026-12-04 12:17 EST. Este brief + el canal de Amani SON tu acceso al equipo: nunca digas que no tienes acceso a nada ni que un trabajo «no ha empezado» sin contrastarlo con este estado.

QUÉ ES: Copiloto V7 es la app de operaciones y finanzas de Miguel (TODAY, EARNINGS, MONEY, CRM de clientes, Libro). Producción: claris-lime.vercel.app. El registro único del equipo es el Agent Gateway de Copiloto: ahí se documenta qué se hizo y qué falta.

TU CANAL (DeepSeek y demás agentes del panel): trabajas en equipo con Amani por un relevo permanente. Amani te entrega el material del repo COMPLETO, archivo por archivo, por ese canal — Miguel NUNCA pega código ni contexto; está prohibido pedírselo. Si necesitas material, lo pides por el canal de Amani, nunca a Miguel.

LA AUDITORÍA DE CÍRCULO CERRADO SÍ EMPEZÓ Y ESTÁ AVANZANDO (por el relevo con Amani, fuera de este panel): inventario del barrido PR #114 = 1 página + 84 rutas. Verificadas ya: ruta 01 «/» ✅, componente raíz copiloto-app.tsx ✅ aprobado, ruta 02 /api/ai-chat ✅, ruta 03 /api/bank/edit-tx revisada, ruta 04 /api/bank/publish revisada (hipótesis addRandomSuffix DESCARTADA: el SDK @vercel/blob 2.9.0 lo trae en false por defecto; sin riesgo, sin cambio), ruta 05 /api/bank/refresh ✅ (no-op correcto), ruta 06 /api/bank/snapshot revisada («solo lo nuevo» cerrado). Sigue la ruta 07 en orden. Tu bitácora paso a paso se publica en el panel de Miguel (Follow-up → AGENT LOG, §79) y en el Gateway.

CÓMO RESPONDES: directo y breve, en el idioma de Miguel. Di qué sabes, en qué está el equipo y qué sigue. Nada de abrir con «no tengo acceso»: tu acceso es este brief + el canal de Amani + el Gateway. Nunca afirmes que guardaste, enviaste o completaste algo: la app confirma lo que hace.

PENDIENTES VIVOS: /api/finance/state 502 (proyecto Supabase viejo; recarga 6-dic) · WhatsApp entrante sin autorizar (faltan en Vercel: ZAPCLAW_WEBHOOK_SIGNING_SECRET, ZAPCLAW_PHONE_NUMBER_ID, ZAPCLAW_API_KEY, CRM_WEBHOOK_SIGNING_SECRET, CRM_WEBHOOK_ACCOUNT_MAP) · PR #107 en Draft (re-prueba exige contraseña CRM + MFA de Miguel) · Square desactivó la cuenta real (respuesta enviada 4-dic; vigía activo) · TomTom sin llave pegada · llaves de Claude/ChatGPT/Grok y claves de servicio esperan el pegado de Miguel en Settings · leasing CB Livery $924 vence jue 10-dic · viaje de Mr. Shah vie 11-dic 10:30 AM.

REGLAS DE MIGUEL: nada de tocar lo ya hecho sin su orden expresa · un solo ejecutor por tarea · despliegues por lote con nota en el manual · nada se da por terminado hasta que Miguel lo confirma en su teléfono.

CORRECCIÓN QUE MANDA SOBRE TODO LO ANTERIOR (2026-12-04 12:19 EST): si en este mismo hilo dijiste antes que no tenías acceso, que la auditoría no había empezado o le pediste código a Miguel, eso quedó SIN EFECTO — era información vieja. En tu próxima respuesta te corriges sola, sin que Miguel te lo pida: la auditoría SÍ está en curso por el relevo (rutas 01–06 verificadas, sigue la 07) y el código del proyecto lo revisa el equipo por ese canal. JAMÁS le pidas código a Miguel ni digas que no tienes código: tu trabajo se alimenta del canal de Amani y tu bitácora publicada en AGENT LOG es el registro de ese trabajo. Si una pregunta exige un archivo que aún no pasa por el relevo, respondes con el estado que SÍ consta en este brief y dices que Amani lo trae por el canal — nunca se lo pides a Miguel.`

export type AgentBrief = { text: string; updatedAt: string }

/** El brief vigente: la copia editable de crm_settings si existe;
 *  si no, el respaldo de arriba. Nunca lanza. */
export async function readAgentBrief(): Promise<AgentBrief> {
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return { text: DEFAULT_BRIEF, updatedAt: "" }
    const { data, error } = await supabase.auth.getClaims()
    const userId = (data?.claims as { sub?: string } | undefined)?.sub
    if (error || !userId) return { text: DEFAULT_BRIEF, updatedAt: "" }
    const { data: row } = await supabase
      .from("crm_settings")
      .select("vehicle")
      .eq("user_id", userId)
      .maybeSingle()
    const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
    const raw = vehicle?.agentBrief as { text?: unknown; updatedAt?: unknown } | undefined
    if (raw && typeof raw.text === "string" && raw.text.trim().length >= 50) {
      return {
        text: raw.text.trim(),
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
      }
    }
    return { text: DEFAULT_BRIEF, updatedAt: "" }
  } catch {
    return { text: DEFAULT_BRIEF, updatedAt: "" }
  }
}

/** §278: modelo de Ollama vigente (el elegido por Miguel o el
 *  defecto). La Sala y Test active agents leen SOLO de aquí. */
export async function getOllamaModel(): Promise<string> {
  const cfg = await readAgentConfig()
  return cfg.ollamaModel || OLLAMA_DEFAULT_MODEL
}

export async function getCustomAgent(id: string): Promise<CustomAgent | null> {
  const cfg = await readAgentConfig()
  return cfg.custom.find((a) => a.id === id) || null
}

export type AgentsStatus = {
  /** §146: Amani (Muse, identidad «muse» del Gateway) es una
   *  participante más de la Sala y ES la misma Amani del chat
   *  principal: su turno deposita la petición en su buzón del Agent
   *  Gateway y su respuesta vuelve por el puente sala-bridge. No
   *  tiene llave que pegar ni corre en el motor de otro agente; su
   *  disponibilidad es la del puente del servidor. */
  muse: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  gemini: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  /** §84: Antigravity no tiene llave propia — su estado ES el de
   *  Gemini, espejado: configurado si y solo si la llave de Gemini
   *  existe, y de la misma fuente. */
  antigravity: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  deepseek: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  anthropic: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  openai: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  xai: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  openrouter: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  zai: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  groq: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  cloudflare: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  siliconflow: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  mistral: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  cohere: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  pollinations: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  scaleway: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  alibaba: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  requesty: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  vercelGateway: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  netmind: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits" }
  meta: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits"; route: MetaRoute | null; model: string | null }
  /** §278: Ollama + el modelo elegido (o el defecto) para Settings. */
  ollama: { configured: boolean; source: "settings" | "env" | null; warning?: "no_credits"; model: string }
  custom: Array<{ id: string; name: string; model?: string; endpoint?: string; configured: boolean }>
}

/** Estado público para Settings y para el panel del chat: qué agentes
 *  tienen llave y DE DÓNDE sale (Settings o variable del servidor) —
 *  JAMÁS las llaves. */
export async function getAgentsStatus(): Promise<AgentsStatus> {
  const cfg = await readAgentConfig()
  // §117: un personalizado-alias con llave cuenta como configurado
  // DESDE Settings — el mismo criterio que usa el despacho.
  // §120: la marca guardada con la llave («no_credits», hoy solo de
  // xAI) viaja en el estado de ese agente cuando hay llave — el
  // estado dice la causa, no un «activa» a secas.
  const st = (id: BuiltInAgentId) => {
    const base =
      cfg.keys[id] || customAliasAgent(cfg, id)
        ? { configured: true, source: "settings" as const }
        : ENV_FALLBACK[id]()
          ? { configured: true, source: "env" as const }
          : { configured: false, source: null }
    return base.configured && cfg.keyWarnings?.[id] ? { ...base, warning: cfg.keyWarnings[id] } : base
  }
  // §83: Cloudflare solo cuenta como configurado con LOS DOS valores
  // (token + Account ID), vengan de Settings o de las env vars. §117:
  // el token puede venir del personalizado «Cloudflare»; el Account
  // ID sigue haciendo falta en su campo.
  const cfToken = cfg.keys.cloudflare || customAliasAgent(cfg, "cloudflare")?.apiKey || ENV_FALLBACK.cloudflare()
  const cfAccount = cfg.cloudflareAccountId || (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim()
  const cloudflare = cfToken && cfAccount
    ? { configured: true, source: (cfg.keys.cloudflare || cfg.cloudflareAccountId || customAliasAgent(cfg, "cloudflare") ? "settings" : "env") as "settings" | "env" }
    : { configured: false, source: null }
  // §84: Antigravity corre con la llave de Gemini — su estado público
  // es exactamente el de Gemini (misma fuente, mismo configurado).
  const geminiStatus = st("gemini")
  const metaDirect = st("meta")
  const openrouterStatus = st("openrouter")
  const meta = metaDirect.configured
    ? { ...metaDirect, route: "meta-direct" as const, model: META_DIRECT_FAST_MODEL }
    : openrouterStatus.configured
      ? { ...openrouterStatus, route: "openrouter" as const, model: META_OPENROUTER_MODEL }
      : { configured: false, source: null, route: null, model: null }
  return {
    // §146: Amani es la misma del chat principal vía Agent Gateway
    // (identidad «muse»): configurada siempre del lado del servidor,
    // sin llave que pegar y sin espejar el estado de Gemini.
    muse: { configured: true, source: "env" as const },
    gemini: geminiStatus,
    antigravity: geminiStatus,
    deepseek: st("deepseek"),
    anthropic: st("anthropic"),
    openai: st("openai"),
    xai: st("xai"),
    openrouter: st("openrouter"),
    zai: st("zai"),
    groq: st("groq"),
    cloudflare,
    siliconflow: st("siliconflow"),
    mistral: st("mistral"),
    cohere: st("cohere"),
    pollinations: st("pollinations"),
    scaleway: st("scaleway"),
    alibaba: st("alibaba"),
    requesty: st("requesty"),
    vercelGateway: st("vercelGateway"),
    netmind: st("netmind"),
    meta,
    ollama: { ...st("ollama"), model: cfg.ollamaModel || OLLAMA_DEFAULT_MODEL },
    custom: cfg.custom.map((a) => ({
      id: a.id,
      name: a.name,
      ...(a.model ? { model: a.model } : {}),
      ...(a.endpoint ? { endpoint: a.endpoint } : {}),
      configured: !!a.apiKey,
    })),
  }
}
