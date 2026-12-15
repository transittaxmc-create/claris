/**
 * SWITCH DE IDIOMA ÚNICO de Copiloto V7 (orden de Miguel, 2026-12-01):
 * un solo switch en Settings (hoja MORE) — English / Spanish — gobierna
 * TODA la aplicación: "O todo está en español o todo está en inglés.
 * Toda la aplicación. Ninguna palabra. Todas cambian."
 *
 * Diseño (mismo patrón probado del CRM, crm/i18n.ts):
 * - La fuente ÚNICA de verdad es la llave `copiloto_lang_v1`.
 * - El CRM conserva su diccionario (631 pares, orden de Miguel: "déjalo
 *   así") y su llave `claris_crm_lang_v1`; este módulo la mantiene
 *   SINCRONIZADA en cada cambio, y el módulo del CRM escucha el mismo
 *   evento, así el switch es uno solo aunque haya dos puertas (la hoja
 *   MORE y Ajustes del CRM mueven el mismo interruptor).
 * - Los literales del código se escriben en INGLÉS (término técnico
 *   correcto y friendly) y txApp/L los pasan a español en modo 'es'.
 * - Al cambiar el idioma se dispara `copiloto:lang-change`; la raíz
 *   (CopilotoApp) re-monta el árbol con key={lang} para que ABSOLUTAMENTE
 *   TODO se repinte en el idioma elegido, sin recargar la página.
 * - Defecto por defecto: English.
 */

export type AppLang = "en" | "es"
export const APP_LANG_KEY = "copiloto_lang_v1"
export const CRM_LANG_KEY = "claris_crm_lang_v1"
export const LANG_EVENT = "copiloto:lang-change"

function readStoredLang(): AppLang {
  try {
    const g = localStorage.getItem(APP_LANG_KEY)
    if (g === "es" || g === "en") return g
    // Compatibilidad: si solo existe la llave vieja del CRM, se adopta.
    return localStorage.getItem(CRM_LANG_KEY) === "es" ? "es" : "en"
  } catch {
    return "en"
  }
}

let LANG: AppLang = "en"
try {
  LANG = readStoredLang()
} catch {}

export function getAppLang(): AppLang {
  return LANG
}

export function setAppLang(l: AppLang) {
  LANG = l === "es" ? "es" : "en"
  try {
    localStorage.setItem(APP_LANG_KEY, LANG)
    localStorage.setItem(CRM_LANG_KEY, LANG)
  } catch {}
  try {
    document.documentElement.lang = LANG
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: LANG }))
  } catch {}
}

/** Relee el idioma guardado (lo usa el CRM al escuchar el evento). */
export function syncAppLangFromStorage(): AppLang {
  LANG = readStoredLang()
  return LANG
}

export const appLocale = () => (LANG === "es" ? "es-ES" : "en-US")

/** Elección directa para código que no es un literal de diccionario
 *  (plantillas con cifras, textos generados, reportes): L(inglés, español). */
export function L(en: string, es: string): string {
  return LANG === "es" ? es : en
}

/**
 * Diccionario app-wide ES⇄EN. Los pares nacen de la auditoría de idioma
 * de Bruno (2026-12-01, 193 archivos de producción): cada texto visible
 * que estaba en español quedó con su término técnico friendly en inglés
 * como literal del código, y su español vive aquí. Se suman la
 * navegación (barra inferior + hoja MORE) y el chrome común.
 * Formato: [español, inglés] — igual que I18N_PAIRS del CRM.
 */
export const APP_PAIRS: [string, string][] = [
  // — Navegación principal y hoja MORE —
  ["HOY", "TODAY"],
  ["GANANCIAS", "EARNINGS"],
  ["DINERO", "MONEY"],
  ["REPORTES", "REPORTS"],
  ["MÁS", "MORE"],
  ["GASTOS", "EXPENSES"],
  ["CRÉDITO", "CREDIT"],
  ["PANEL", "DASHBOARD"],
  ["DATOS Y RESPALDO", "DATA & BACKUP"],
  ["AUDITORÍA DE PEAJES", "TOLL AUDIT"],
  ["CÓMO FUNCIONA", "HOW IT WORKS"],
  ["IMPUESTOS 2026", "TAX 2026"],
  ["RESUMEN", "SUMMARY"],
  ["SOBRES", "ENVELOPES"],
  ["El libro — cuentas, diario, conciliación y estados", "The book — accounts, journal, reconciliation and statements"],
  ["Facturas, recibos y categorías", "Bills, receipts and categories"],
  ["Tarjetas y constructores de crédito — vencimientos, planes de pago, puntajes", "Cards & builders — due dates, payoff plans, scores"],
  ["Tablero por horas estilo v1", "v1-style hourly board"],
  ["Preguntas, gastos y conciliación", "Questions, expenses and reconciliation"],
  ["Respaldo, sincronización y reinicio", "Backup, sync and reset"],
  ["Estado de E-ZPass vs registro GPS — caza duplicados", "E-ZPass statement vs GPS log — catch duplicates"],
  ["Guía, registro doble, conciliación, Factura/Recibo", "Guide, dual register, reconciliation, Bill/Receipt"],
  ["Lista de control, 1099 y preparación del Schedule C de fin de año", "Checklist, 1099s and Schedule C prep for year-end"],
  ["Resumen del día", "Day summary"],
  ["Aparta dinero por factura antes de que venza", "Set aside money per bill before it's due"],
  ["Operaciones", "Operations"],
  ["Inteligencia y datos", "Intelligence & data"],
  ["Ayuda", "Help"],
  ["AQUÍ", "HERE"],
  ["En espera · Cajón", "On Hold · Drawer"],
  ["Páginas guardadas — abre una cuando la necesites", "Saved pages — open one when you need it"],
  ["Botón de foto", "Photo button"],
  ["Cámara flotante que llena TODAY desde una foto de despacho. Arrástrala a cualquier esquina; ciérrala desde su ✕.", "Floating camera that fills TODAY from a dispatch photo. Drag it to any corner; close it from its ✕."],
  ["Idioma", "Language"],
  ["Toda la aplicación cambia de una vez: cada pantalla, botón y reporte.", "The whole app changes at once: every screen, button and report."],
  ["LIBRO", "BOOK"],
  ["ESPERADO", "EXPECTED"],
  ["PLATAFORMA", "PLATFORM"],
  ["DIFERENCIA", "DIFFERENCE"],
  ["NOTAS", "NOTES"],
  ["Aprobar todo", "Approve all"],
  ["Conectar banco (Plaid)", "Connect bank (Plaid)"],
  ["Hoy sale", "Going out today"],
  ["ENCENDIDO", "ON"],
  ["APAGADO", "OFF"],
  // — TODAY / v1-dash (auditoría §2.1) —
  ["Hoy", "Today"],
  ["E-ZPASS · RESUMEN", "E-ZPASS · SUMMARY"],
  ["este turno", "this shift"],
  ["SEMANA", "WEEK"],
  ["HOY cuenta desde el inicio del turno", "TODAY counts from the start of the shift"],
  ["Sin bill esta semana", "No bill this week"],
  ["Sin statement escaneado todavía", "No statement scanned yet"],
  ["Hoy no sale nada", "Nothing going out today"],
  ["Toca para anotar la cuenta del carro", "Tap to note the car account"],
  ["ALTA", "HIGH"],
  ["MEDIA", "MEDIUM"],
  ["BAJA", "LOW"],
  ["Alta", "High"],
  ["Media", "Medium"],
  ["Baja", "Low"],
  ["Semana por pagar", "Week to pay"],
  ["hoy", "today"],
  ["Sync desconectado", "Sync disconnected"],
  ["Descartar aviso de foto recibida", "Dismiss received-photo notice"],
  // — EARNINGS / reportes de viaje (§2.2) —
  ["BRUTO", "GROSS"],
  ["bruto", "gross"],
  ["Fee por pago Early Pay (transferencia al banco): $10.00 por pago — no incluido en el neto por trabajo.", "Early Pay fee (transfer to your bank): $10.00 per payment — not included in the net per job."],
  ["neto", "net"],
  // — MONEY / registros (§2.3) —
  ["No se pudo preparar la imagen", "The image could not be prepared"],
  ["No se pudo leer la imagen", "The image could not be read"],
  ["Cuadra", "Reconciled"],
  ["cuadran", "reconciled"],
  ["Esperado", "Expected"],
  ["Recibido", "Received"],
  ["· Propinas", "· Tips"],
  ["· Peajes cobrados", "· Tolls collected"],
  ["Pagaron short", "Paid short"],
  ["Pagaron over", "Paid over"],
  ["Pendiente", "Pending"],
  ["Origen", "Source"],
  ["Proyectada", "Projected"],
  ["Sistema", "System"],
  ["Ajuste", "Adjustment"],
  ["Registro y pronóstico de flujo de caja", "Register and cash-flow forecast"],
  ["Proyección y tendencias del flujo de caja", "Projection and cash-flow trends"],
  ["ya pagado", "already paid"],
  ["Probablemente pagado", "Probably paid"],
  // — CRM notificaciones (§2.4) —
  ["Copiloto CRM — prueba local", "Copiloto CRM — local test"],
  ["Esta notificación se generó directamente en este dispositivo.", "This notification was generated directly on this device."],
  // — REPORTS (§2.5) —
  ["Bruto", "Gross"],
  ["Propinas", "Tips"],
  ["Peajes cobrados", "Tolls collected"],
  ["DEDUCCIÓN EST.", "ESTIMATED DEDUCTION"],
  // — LIBRO (§2.6) —
  ["TIN pendiente", "TIN pending"],
  ["ÚLTIMO PASO", "LAST STEP"],
  ["RECONCILIACIÓN", "RECONCILIATION"],
  ["Consumido (statement)", "Consumed (statement)"],
  ["Macheados", "Matched"],
  ["Problemas: duplicados", "Issues: duplicates"],
  ["sin match GPS", "no GPS match"],
  ["no están en el statement", "not on the statement"],
  ["Pagado a E-ZPass", "Paid to E-ZPass"],
  ["Próxima salida", "Next payment out"],
  ["El código necesita al menos {n} caracteres", "The code needs at least {n} characters"],
  ["El servidor no tiene sync configurado", "The server does not have sync configured"],
  ["Respuesta ilegible del servidor", "Unreadable response from the server"],
  ["No se pudo sincronizar", "Sync failed"],
  ["El código no coincide con los datos del servidor (o el archivo está dañado)", "The code does not match the server data (or the file is damaged)"],
  // — EXPENSES (§2.7) —
  ["Leyendo el statement...", "Reading the statement..."],
  ["Procesando imagen...", "Processing image..."],
  ["Error al procesar", "Processing error"],
  ["Completa el vendedor y el monto.", "Enter the vendor and the amount."],
  ["Elige el tipo: Bill (payable) o Receipt (already paid).", "Choose the type: Bill (Accounts Payable) or Receipt (already paid)."],
  ["quitar", "Remove"],
  ["FILTRADOS", "FILTERED"],
  ["CANTIDAD", "QUANTITY"],
  ["VENDEDOR", "VENDOR"],
  ["Opcional", "Optional"],
  ["Diario", "Daily"],
  ["Semanal", "Weekly"],
  ["Mensual", "Monthly"],
  ["Anual", "Yearly"],
  ["CBL-1263590 — si el documento trae número", "CBL-1263590 — if the document shows a number"],
  // — COPILOT AI (§2.8) —
  ["Ninguna", "None"],
  // — DATA & BACKUP (§2.9) —
  ["Google Drive desconectado.", "Google Drive disconnected."],
  ["⬆️ Subiendo a Google Drive…", "⬆️ Uploading to Google Drive…"],
  ["No se pudo crear el respaldo. Intenta de nuevo.", "The backup could not be created. Try again."],
  ["⬇️ Buscando respaldos en Google Drive…", "⬇️ Looking for backups in Google Drive…"],
  ["No se encontraron respaldos en Google Drive.", "No backups found in Google Drive."],
  ["No hay respaldos en Google Drive todavía. Presiona SUBIR primero.", "No backups in Google Drive yet. Tap UPLOAD first."],
  ["No se pudo descargar el respaldo de Drive.", "The Drive backup could not be downloaded."],
  ["El respaldo en Drive está vacío o dañado.", "The Drive backup is empty or damaged."],
  ["El archivo en Drive no es un respaldo válido de Copiloto.", "The Drive file is not a valid Copiloto backup."],
  ["Índice de copia de seguridad", "Backup Index"],
  ["Viajes", "Trips"],
  ["Neto", "Net"],
  ["Gastos", "Expenses"],
  ["Sin viajes registrados.", "No trips recorded."],
  ["Sin gastos registrados.", "No expenses recorded."],
  ["Cómo restaurar", "How to Restore"],
  ["Fecha", "Date"],
  ["Plataforma", "Platform"],
  ["Vendedor", "Vendor"],
  ["Categoría", "Category"],
  ["Clasificación", "Classification"],
  ["Monto", "Amount"],
  ["Este navegador no soporta cifrado (WebCrypto)", "This browser does not support encryption (WebCrypto)"],
  ["Documento de la nube ilegible", "The cloud document is unreadable"],
  ["Sync automático no activado", "Automatic sync is not enabled"],
  ["La mezcla daría cero ítems y la nube sí tiene datos: no se tocó nada.", "Merging would leave zero items while the cloud does have data: nothing was changed."],
  ["IndexedDB no disponible", "IndexedDB not available"],
  // — TAX 2026 (§2.10) —
  ["Viajes + propinas + extra, en bruto (sin restar comisiones)", "Trips + tips + extras, gross (before deducting commissions)"],
  ["Comisiones de plataforma + fees de transferencia de tarjetas", "Platform commissions + card transfer fees"],
  ["CPA / abogado — monto manual", "CPA / attorney — manual amount"],
  ["Comida diaria local NO es deducible — solo viajes con pernocta", "Local daily meals are NOT deductible — only trips with an overnight stay"],
]

const APP_EXACT_EN = new Map(APP_PAIRS.map(([es, en]) => [en, es] as [string, string]))
const APP_EN_SORTED = [...APP_PAIRS].sort((a, b) => b[1].length - a[1].length)

const DATA_VALUE_EN: Record<string, string> = {
  Efectivo: "Cash",
  Cuenta: "On account",
  Proyectada: "Projected",
  Sistema: "System",
  factura: "Bill",
  recibo: "Receipt",
  abierta: "Open",
  pagada: "Paid",
  gasto: "Expense",
  ingreso: "Income",
  ninguna: "None",
  Combustible: "Fuel",
  "Comida / Gastro": "Food / Meals",
  "Mantenimiento / Taller": "Maintenance / Shop",
  Lavado: "Car wash",
  banco: "Bank",
  tarjeta: "Card",
  Libre: "Free",
}

/** Muestra en inglés un VALOR DE DATO guardado en español (defecto de
 *  datos de la auditoría §5: PAYMENT_METHODS, docType, estados, tipos).
 *  Es SOLO de despliegue: el valor guardado no se toca — su migración
 *  requiere autorización aparte de Miguel. En modo 'es' el valor se
 *  muestra tal cual está guardado. */
export function txData(s: string): string {
  if (typeof s !== "string") return s
  return LANG === "en" ? (DATA_VALUE_EN[s] ?? s) : s
}

/** Traducción exacta de un literal de interfaz app-wide (los componentes
 *  escriben en inglés; en modo 'en' el texto pasa intacto). */
export function txApp(s: string): string {
  if (typeof s !== "string") return s
  return LANG === "es" ? (APP_EXACT_EN.get(s) ?? s) : s
}

let txAppCache: { re: RegExp; map: Map<string, string> } | null = null
/** Igual que txText del CRM, para textos dinámicos app-wide. */
export function txAppText(s: string): string {
  if (typeof s !== "string" || !s || LANG !== "es") return s
  if (!txAppCache) {
    const map = new Map<string, string>()
    for (const [es, en] of APP_EN_SORTED) if (en && !map.has(en)) map.set(en, es)
    const LET = "[A-Za-z\\u00C0-\\u00FF]"
    const pats = [...map.keys()].filter((k) => new RegExp(LET).test(k))
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")
    const alt = pats
      .map((k) => {
        const pre = new RegExp("^" + LET).test(k) ? "(?<!" + LET + ")" : ""
        const post = new RegExp(LET + "$").test(k) ? "(?!" + LET + ")" : ""
        return "(?:" + pre + esc(k) + post + ")"
      })
      .join("|")
    txAppCache = { re: new RegExp("(" + alt + ")", "g"), map }
  }
  return s.replace(txAppCache.re, (m) => txAppCache!.map.get(m) ?? m)
}
