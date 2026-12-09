// A character's running art in the chase cam. The art is one still pose, so
// the gallop is a bob and a rock in time with the horse's stride. The saddle
// cloth is recoloured to the lane colour, and expressions are drawn on top.
/* eslint-disable @next/next/no-img-element -- pre-sized WebP from `pnpm art`, preloaded before the race */
import type { HorseArt } from "@/lib/race/cast"
import type { Expression } from "@/lib/race/race-plan"
import { textOn } from "@/lib/race/look"

type Props = {
  art: HorseArt
  colour: string // lane colour for the saddle cloth
  number: number
  stride: number // radians, advances with the horse's own speed
  expression: Expression
  width: number
  still?: boolean // reduced motion: no bob or rock
}

// The run canvas from `pnpm art` is 640x512
export const ART_ASPECT = 512 / 640
// Where the nose sits, as a share of the width, for lining up with the finish
export const ART_NOSE = 0.96

export default function ArtHorse({ art, colour, number, stride, expression, width, still = false }: Props) {
  const height = Math.round(width * ART_ASPECT)
  const bob = still ? 0 : -Math.abs(Math.cos(stride)) * height * 0.05
  const rock = still ? 0 : Math.sin(stride) * 3
  const urlMask = art.cloth ? `url(${art.cloth})` : undefined

  return (
    <div className="relative" style={{ width, height }}>
      <div
        className="absolute inset-0"
        style={{ transform: `translateY(${bob}px) rotate(${rock}deg)`, transformOrigin: "50% 85%", isolation: "isolate" }}
      >
        <img src={art.run} alt="" width={width} height={height} className="absolute inset-0 w-full h-full" draggable={false} />
        {art.cloth && (
          <>
            {/* lane colour, cut to the cloth's shape */}
            <div
              className="absolute inset-0"
              style={{ background: colour, maskImage: urlMask, WebkitMaskImage: urlMask, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" }}
            />
            {/* the cloth's own shading, multiplied back over the colour */}
            <img src={art.cloth} alt="" className="absolute inset-0 w-full h-full mix-blend-multiply" draggable={false} />
          </>
        )}
        {art.clothCentre && (
          <span
            className="absolute -translate-x-1/2 -translate-y-1/2 font-black leading-none tabular-nums"
            style={{ left: `${art.clothCentre.x * 100}%`, top: `${art.clothCentre.y * 100}%`, fontSize: Math.max(9, height * 0.17), color: textOn(colour) }}
          >
            {number}
          </span>
        )}
        <ExpressionOverlay expression={expression} still={still} />
      </div>
    </div>
  )
}

// Drawn in the 640x512 canvas space. Every horse faces right with its head
// high (the art direction insists on it), so the head is top right.
function ExpressionOverlay({ expression, still }: { expression: Expression; still: boolean }) {
  if (expression === "normal") return null
  const pulse = still ? "" : "animate-expression-pulse origin-center"
  return (
    <svg className={`absolute inset-0 w-full h-full overflow-visible pointer-events-none ${pulse}`} viewBox="0 0 640 512" aria-hidden>
      {expression === "pushing" && (
        <g stroke="#ffffff" strokeWidth="22" strokeLinecap="round" opacity="0.9">
          <path d="M-20 190 h-130" />
          <path d="M-10 270 h-190" />
          <path d="M-20 350 h-130" />
        </g>
      )}
      {expression === "tired" && (
        <g>
          {/* sweat drop by the ear, and a puff of breath at the nose */}
          <path d="M440 -10 q40 70 0 104 q-40 -34 0 -104z" fill="#7dd3fc" stroke="#0c4a6e" strokeWidth="9" />
          <g fill="#ffffff" stroke="#64748b" strokeWidth="8" opacity="0.95">
            <circle cx="670" cy="230" r="42" />
            <circle cx="730" cy="196" r="32" />
            <circle cx="776" cy="170" r="20" />
          </g>
        </g>
      )}
      {expression === "joy" && (
        <g fill="#fde047" stroke="#a16207" strokeWidth="8">
          <Sparkle x={470} y={0} r={64} />
          <Sparkle x={640} y={50} r={46} />
          <Sparkle x={350} y={60} r={36} />
        </g>
      )}
      {expression === "sad" && (
        <g>
          <g fill="#cbd5e1" stroke="#475569" strokeWidth="6">
            <ellipse cx="500" cy="-60" rx="110" ry="52" />
          </g>
          <path d="M450 10 l-12 36 M500 10 l-12 36 M550 10 l-12 36" stroke="#38bdf8" strokeWidth="12" strokeLinecap="round" />
        </g>
      )}
    </svg>
  )
}

function Sparkle({ x, y, r }: { x: number; y: number; r: number }) {
  const k = r * 0.28
  return <path d={`M${x} ${y - r} L${x + k} ${y - k} L${x + r} ${y} L${x + k} ${y + k} L${x} ${y + r} L${x - k} ${y + k} L${x - r} ${y} L${x - k} ${y - k}Z`} />
}
