// Placeholder cartoon runner drawn in SVG. The real character art replaces this.
import type { Expression } from "@/lib/race/race-plan"
import type { HorseLook } from "@/lib/race/look"

type Props = {
  c: HorseLook
  stride: number // radians, advances with the horse's own speed
  expression: Expression
  size?: number
  headOnly?: boolean
}

export default function CartoonHorse({ c, stride, expression, size = 90, headOnly = false }: Props) {
  const swing = Math.sin(stride) * 34
  const bob = Math.abs(Math.cos(stride)) * -3
  const tailSwish = Math.sin(stride * 0.5) * 12

  const head = (
    <g>
      {/* mane */}
      <path d="M64 10 Q70 2 78 6 Q74 14 76 22 Q70 30 66 36 Q62 26 64 10Z" fill={c.mane} />
      {/* ears */}
      <path d="M74 4 L78 -6 L83 6Z" fill={c.fur} stroke="#00000033" />
      {/* skull */}
      <ellipse cx="80" cy="20" rx="13" ry="13" fill={c.fur} />
      {/* snout */}
      <ellipse cx="96" cy="27" rx="14" ry="9.5" fill={c.fur} />
      <ellipse cx="100" cy="28" rx="10" ry="7" fill="#ffffff33" />
      <circle cx="105" cy="25" r="1.6" fill="#3b2314" />
      {/* cheek */}
      <circle cx="86" cy="27" r="3" fill="#f472b680" />
      {/* eye + brow */}
      <Eye expression={expression} />
      {/* mouth */}
      <Mouth expression={expression} />
      {expression === "tired" && <path d="M70 12 q2 5 0 7 q-2 -2 0 -7z" fill="#7dd3fc" />}
    </g>
  )

  if (headOnly) {
    return (
      <svg width={size} height={size} viewBox="60 -8 56 50" aria-hidden>
        {head}
      </svg>
    )
  }

  const leg = (angle: number) => (
    <g transform={`rotate(${angle} 56 64)`}>
      <rect x="53" y="62" width="7" height="22" rx="3" fill={c.fur} />
      <ellipse cx="60" cy="86" rx="8" ry="4.5" fill="#f8fafc" stroke="#1f2937" strokeWidth="1.2" />
      <rect x="52" y="84" width="16" height="3" rx="1.5" fill={c.vest} />
    </g>
  )
  const arm = (angle: number) => (
    <g transform={`rotate(${angle} 62 40)`}>
      <rect x="59" y="39" width="6" height="17" rx="3" fill={c.fur} />
      <circle cx="62" cy="58" r="4.5" fill="#fde047" stroke="#1f2937" strokeWidth="1" />
    </g>
  )

  return (
    <svg width={size} height={size * 0.85} viewBox="10 -10 110 104" aria-hidden style={{ overflow: "visible" }}>
      <g transform={`translate(0 ${bob})`}>
        {arm(swing)}
        {leg(-swing)}
        {/* tail */}
        <path
          d={`M44 52 Q30 ${50 + tailSwish} 22 ${62 + tailSwish}`}
          stroke={c.mane} strokeWidth="6" strokeLinecap="round" fill="none"
        />
        {/* torso / vest */}
        <rect x="42" y="32" width="28" height="30" rx="11" fill={c.vest} stroke="#00000022" />
        <text x="56" y="52" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">{c.number}</text>
        {/* shorts */}
        <rect x="43" y="56" width="26" height="12" rx="4" fill={c.shorts} />
        {leg(swing)}
        {/* neck */}
        <path d="M64 36 Q70 26 74 24 L80 30 Q72 34 70 42Z" fill={c.fur} />
        {head}
        {arm(-swing)}
      </g>
    </svg>
  )
}

function Eye({ expression }: { expression: Expression }) {
  if (expression === "joy") {
    return <path d="M77 19 q4 -5 8 0" stroke="#1f2937" strokeWidth="2.2" fill="none" strokeLinecap="round" />
  }
  return (
    <g>
      <ellipse cx="81" cy="18" rx="5" ry={expression === "tired" ? 3 : 5.5} fill="#fff" stroke="#1f2937" strokeWidth="1" />
      <circle cx="83" cy={expression === "tired" ? 19 : 18} r="2.4" fill="#111827" />
      {expression === "pushing" && <path d="M75 10 L87 14" stroke="#1f2937" strokeWidth="2.4" strokeLinecap="round" />}
      {expression === "sad" && <path d="M76 13 L86 10" stroke="#1f2937" strokeWidth="2" strokeLinecap="round" />}
      {expression === "tired" && <path d="M76 15 L87 15" stroke="#1f2937" strokeWidth="2" strokeLinecap="round" />}
    </g>
  )
}

function Mouth({ expression }: { expression: Expression }) {
  switch (expression) {
    case "joy":
      return <path d="M90 31 Q98 42 107 31 Z" fill="#7f1d1d" stroke="#1f2937" strokeWidth="1" />
    case "pushing":
      return (
        <g>
          <rect x="90" y="30" width="15" height="5" rx="2" fill="#fff" stroke="#1f2937" strokeWidth="1" />
          <path d="M95 30 v5 M100 30 v5" stroke="#1f2937" strokeWidth="0.8" />
        </g>
      )
    case "tired":
      return (
        <g>
          <path d="M91 32 Q98 36 105 32" stroke="#1f2937" strokeWidth="1.5" fill="none" />
          <path d="M97 33 q2 6 5 1" fill="#f472b6" />
        </g>
      )
    case "sad":
      return <path d="M91 34 Q98 29 105 34" stroke="#1f2937" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    default:
      return <path d="M90 31 Q98 37 106 30" stroke="#1f2937" strokeWidth="1.6" fill="none" strokeLinecap="round" />
  }
}
