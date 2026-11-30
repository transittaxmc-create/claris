"use client"

import { useId } from "react"

/**
 * Agente Loco — el personaje de la pantalla Copiloto AI (Gemini).
 * Ilustración EXACTA de la referencia aprobada por Miguel (preview v2,
 * 2026-11-28): cabello azul eléctrico alborotado, gafas con un lente "$"
 * y el otro con flecha de tendencia, aureola dorada, cuello dorado.
 * No sustituir por otro avatar: es el diseño de Miguel.
 * Lote Nivel 1 (2026-11-30): la prop `glow` se acepta por compatibilidad
 * con los llamadores, pero ya no aplica drop-shadow — fuera del Libro no
 * hay glow (spec de Gemini Parte 1d / auditoría D9).
 */
export function AgenteLoco({ size = 40 }: { size?: number; glow?: boolean }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, "")
  const g = `hairG-${raw}`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label="Agente Loco"
    >
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4A90E2" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      {/* halo */}
      <ellipse cx="60" cy="11" rx="25" ry="6.5" fill="none" stroke="#FFC11A" strokeWidth="3.4" />
      <ellipse cx="60" cy="11" rx="25" ry="6.5" fill="none" stroke="#FFC11A" strokeWidth="7" opacity=".18" />
      {/* ears */}
      <circle cx="33" cy="66" r="5.5" fill="#F0BE96" />
      <circle cx="87" cy="66" r="5.5" fill="#F0BE96" />
      {/* face */}
      <path d="M34 52 Q34 96 60 99 Q86 96 86 52 Q86 38 60 38 Q34 38 34 52Z" fill="#F5C79E" />
      {/* hair: wild electric-blue spikes */}
      <path
        d="M31 58 L24 40 L35 45 L31 24 L45 35 L47 14 L59 30 L66 10 L73 29 L86 15 L85 35 L99 27 L93 45 L101 42 L93 60 Q82 44 60 44 Q40 44 31 58Z"
        fill={`url(#${g})`}
      />
      <path d="M40 46 Q60 38 82 46 L80 52 Q60 45 42 52Z" fill="#2B62C4" />
      {/* brows */}
      <path d="M39 57 Q47 53 55 56" stroke="#233246" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M67 56 Q75 53 83 57" stroke="#233246" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {/* glasses */}
      <circle cx="48" cy="67" r="11.5" fill="#FFC11A" stroke="#0B1220" strokeWidth="3" />
      <circle cx="74" cy="67" r="11.5" fill="#DBEAFE" stroke="#0B1220" strokeWidth="3" />
      <path d="M59.5 65 Q61 62.5 62.5 65" stroke="#0B1220" strokeWidth="3" fill="none" />
      <path d="M36.5 65 L31 63 M83.5 65 L89 63" stroke="#0B1220" strokeWidth="3" strokeLinecap="round" />
      <text x="48" y="73.5" textAnchor="middle" fontSize="15" fontWeight="900" fill="#0A1120" fontFamily="'Barlow Condensed',sans-serif">
        $
      </text>
      <polyline points="67.5,72.5 71.5,67 75,69.5 79.5,62" fill="none" stroke="#1D4ED8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="75.8,61.8 79.8,61.6 79.6,65.6" fill="none" stroke="#1D4ED8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      {/* nose + confident smirk */}
      <path d="M61 74 Q63.5 79 60.5 81" stroke="#D99E6A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M50 87 Q60 92.5 71 85.5" stroke="#8A5A33" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {/* neck + gold collar */}
      <path d="M52 97 L68 97 L68 106 L52 106Z" fill="#EDB98A" />
      <path d="M34 120 Q40 104 52 103 L60 113 L68 103 Q80 104 86 120Z" fill="#0F1D38" />
      <path d="M52 103 L60 113 L68 103 L64 103 L60 108 L56 103Z" fill="#FFC11A" />
    </svg>
  )
}
