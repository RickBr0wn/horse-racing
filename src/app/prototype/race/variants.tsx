"use client"

// PROTOTYPE: three structurally different ways to present the same race.
//   A: Full track. Every lane visible, side-on, fits the screen.
//   B: Chase cam. Zoomed in, camera follows the leaders, parallax scenery, mini-map.
//   C: Broadcast. Chase cam plus a live position tower with faces and a TV caption.
import { useEffect, useRef, useState, type ComponentType } from "react"
import CartoonHorse from "./CartoonHorse"
import {
  CAST, expressionFor, type CommentaryLine, type HorseState, type RacePlan,
} from "./engine"

export type VariantProps = {
  plan: RacePlan
  t: number
  states: HorseState[]
  strides: Record<string, number>
  youId: string
  lines: CommentaryLine[]
  countdown: number | null
  slowMo: boolean
}

const charOf = (id: string) => CAST.find((c) => c.id === id)!
const ordinal = (n: number) => ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n] ?? `${n + 1}th`

function YouTag() {
  return (
    <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-400 text-black text-[10px] font-black px-1.5 rounded-full shadow">
      YOU
    </span>
  )
}

function SlowMoVignette({ on }: { on: boolean }) {
  return (
    <div
      className="absolute inset-0 pointer-events-none transition-opacity duration-500"
      style={{ opacity: on ? 1 : 0, boxShadow: "inset 0 0 160px 40px rgba(0,0,0,0.75)" }}
    />
  )
}

// ---------------------------------------------------------------- A
function FullTrack({ plan, t, states, strides, youId, lines, slowMo }: VariantProps) {
  const LANE_H = 78
  const START = 6 // % of width where the gate is
  const SPAN = 84 // % of width from gate to finish line
  return (
    <div className="p-4 space-y-4">
      <div className="relative rounded-2xl overflow-hidden border-4 border-white/80" style={{ height: LANE_H * 8 + 16 }}>
        {/* grass lanes */}
        {plan.order.map((id, i) => (
          <div
            key={id}
            className="absolute left-0 right-0"
            style={{
              top: 8 + i * LANE_H, height: LANE_H,
              background: i % 2 ? "#3f9b3a" : "#4caf45",
              boxShadow: id === youId ? "inset 0 0 0 3px #fbbf24" : undefined,
            }}
          />
        ))}
        <div className="absolute inset-y-0 bg-white/90" style={{ left: `${START}%`, width: 4 }} />
        <div
          className="absolute inset-y-0"
          style={{ left: `${START + SPAN}%`, width: 10, background: "repeating-linear-gradient(#fff 0 10px, #111 10px 20px)" }}
        />
        {[0.25, 0.5, 0.75].map((m) => (
          <div key={m} className="absolute inset-y-0 border-l-2 border-dashed border-white/30" style={{ left: `${START + SPAN * m}%` }} />
        ))}
        {plan.order.map((id, i) => {
          const h = states.find((s) => s.id === id)!
          const c = charOf(id)
          return (
            <div
              key={id}
              className="absolute"
              style={{ top: 8 + i * LANE_H - 6, left: `calc(${START + SPAN * h.d}% - 82px)` }}
            >
              <div className="relative">
                {id === youId && <YouTag />}
                <CartoonHorse c={c} stride={strides[id] ?? 0} expression={expressionFor(h, t)} size={92} />
                <span className="absolute -bottom-1 right-2 text-[11px] font-bold bg-black/50 px-1.5 rounded whitespace-nowrap">
                  {c.name}
                </span>
              </div>
            </div>
          )
        })}
        <SlowMoVignette on={slowMo} />
      </div>
      <div className="h-16 flex items-center justify-center text-center">
        {lines.at(-1) && (
          <p key={lines.at(-1)!.id} className={`animate-line-in ${lines.at(-1)!.tone === "big" ? "text-4xl font-black text-amber-300" : lines.at(-1)!.tone === "you" ? "text-2xl font-bold text-amber-200" : "text-2xl font-semibold"}`}>
            {lines.at(-1)!.text}
          </p>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------- shared chase cam (B, C)
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(1200)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function ChaseCam({
  plan, t, states, strides, youId, slowMo, laneH = 74, showMiniMap = true,
}: VariantProps & { laneH?: number; showMiniMap?: boolean }) {
  const [ref, vw] = useWidth<HTMLDivElement>()
  const WORLD = Math.max(4200, vw * 4.5) // px from gate to finish line
  const GATE = 120
  // Camera frames the front of the race: leader at ~72% of the screen,
  // but pulls back to keep 3rd in shot. Positions are continuous, so no smoothing needed.
  const sorted = [...states].sort((a, b) => a.rank - b.rank)
  const leadX = GATE + sorted[0].d * WORLD
  const thirdX = GATE + sorted[Math.min(2, sorted.length - 1)].d * WORLD
  const target = Math.min(leadX - vw * 0.72, thirdX - vw * 0.25)
  // stop panning with the finish line ~60% across, so the pull-up stays in shot
  const cam = Math.max(0, Math.min(GATE + WORLD - vw * 0.6, target))

  const trackH = laneH * 8
  const TOP = 90 // crowd + rail
  return (
    <div ref={ref} className="relative overflow-hidden select-none" style={{ height: TOP + trackH + 40, background: "#4caf45" }}>
      {/* sky + crowd (parallax 0.35) */}
      <div className="absolute inset-x-0 top-0" style={{ height: TOP - 14, background: "linear-gradient(#7dd3fc, #bae6fd)" }} />
      <div
        className="absolute inset-x-0"
        style={{
          top: 24, height: TOP - 38,
          backgroundImage:
            "radial-gradient(circle at 10px 10px, #f87171 6px, transparent 7px), radial-gradient(circle at 30px 18px, #60a5fa 6px, transparent 7px), radial-gradient(circle at 50px 8px, #fbbf24 6px, transparent 7px), radial-gradient(circle at 70px 20px, #a78bfa 6px, transparent 7px), linear-gradient(#475569, #334155)",
          backgroundSize: "80px 28px, 80px 28px, 80px 28px, 80px 28px, 100% 100%",
          backgroundPositionX: `${-cam * 0.35}px`,
        }}
      />
      {/* top rail with posts (1x) */}
      <div
        className="absolute inset-x-0"
        style={{
          top: TOP - 16, height: 14,
          background: "linear-gradient(#fff 0 4px, transparent 4px), repeating-linear-gradient(90deg, #fff 0 6px, transparent 6px 140px)",
          backgroundPositionX: `${-cam}px`,
        }}
      />
      {/* turf stripes (1x) */}
      <div
        className="absolute inset-x-0"
        style={{
          top: TOP, height: trackH + 40,
          background: "repeating-linear-gradient(90deg, #4caf45 0 220px, #43a33d 220px 440px)",
          backgroundPositionX: `${-cam}px`,
        }}
      />
      {/* furlong boards */}
      {[0.25, 0.5, 0.75].map((m) => {
        const x = GATE + m * WORLD - cam
        if (x < -100 || x > vw + 100) return null
        return (
          <div key={m} className="absolute" style={{ left: x, top: TOP - 60 }}>
            <div className="bg-white text-black font-black text-sm px-2 py-1 rounded shadow border-2 border-red-600">
              {m === 0.75 ? "¼ TO GO" : m === 0.5 ? "½" : "¾"}
            </div>
            <div className="mx-auto w-1 bg-white" style={{ height: 30 }} />
          </div>
        )
      })}
      {/* starting gate */}
      <div className="absolute" style={{ left: GATE - cam - 8, top: TOP, height: trackH, width: 10, background: "repeating-linear-gradient(#9ca3af 0 12px, #e5e7eb 12px 24px)" }} />
      {/* finish line + post */}
      <div className="absolute" style={{ left: GATE + WORLD - cam, top: TOP - 40, height: trackH + 40, width: 14, background: "repeating-linear-gradient(#fff 0 14px, #111 14px 28px)" }} />
      <div className="absolute text-xs font-black bg-red-600 px-2 rounded" style={{ left: GATE + WORLD - cam - 18, top: TOP - 58 }}>FINISH</div>

      {/* runners */}
      {plan.order.map((id, lane) => {
        const h = states.find((s) => s.id === id)!
        const c = charOf(id)
        const x = GATE + h.d * WORLD - cam
        const y = TOP + lane * laneH - 18
        if (x < -10) {
          return (
            <div key={id} className="absolute left-1 flex items-center gap-1 text-[11px] font-bold bg-black/50 rounded-full pr-2" style={{ top: y + 34 }}>
              <span className="w-5 h-5 rounded-full grid place-items-center" style={{ background: c.vest }}>◀</span>
              {c.name} {ordinal(h.rank)}
            </div>
          )
        }
        return (
          <div key={id} className="absolute" style={{ left: x - 92, top: y, zIndex: lane }}>
            <div className="relative">
              {id === youId && <YouTag />}
              {/* shadow */}
              <div className="absolute left-6 bottom-1 w-16 h-3 rounded-full bg-black/25 blur-[2px]" />
              <CartoonHorse c={c} stride={strides[id] ?? 0} expression={expressionFor(h, t)} size={104} />
              {id === youId && (
                <div className="absolute -inset-1 rounded-full pointer-events-none" style={{ boxShadow: "0 0 30px 6px rgba(251,191,36,0.55)" }} />
              )}
            </div>
          </div>
        )
      })}

      <SlowMoVignette on={slowMo} />

      {/* mini map */}
      {showMiniMap && (
        <div className="absolute left-4 right-4 bottom-2 h-6 bg-black/50 rounded-full">
          <div className="absolute inset-y-0 right-3 w-0.5 bg-white" />
          {states.map((h) => (
            <div
              key={h.id}
              className="absolute top-1/2 -translate-y-1/2 rounded-full border border-black"
              style={{
                left: `calc(${Math.min(1.04, h.d) * 96}% + 2px)`,
                width: h.id === youId ? 16 : 11, height: h.id === youId ? 16 : 11,
                background: charOf(h.id).vest,
                boxShadow: h.id === youId ? "0 0 0 2px #fbbf24" : undefined,
                zIndex: h.id === youId ? 2 : 1,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- B
function ChaseCamVariant(props: VariantProps) {
  const last = props.lines.at(-1)
  return (
    <div className="p-4 space-y-3">
      <div className="rounded-2xl overflow-hidden border-4 border-white/80">
        <ChaseCam {...props} laneH={62} />
      </div>
      <div className="h-24 overflow-hidden flex flex-col-reverse items-center">
        {[...props.lines].reverse().slice(0, 3).map((l, i) => (
          <p
            key={l.id}
            className={`animate-line-in text-center ${i === 0 ? (l.tone === "big" ? "text-3xl font-black text-amber-300" : "text-2xl font-bold") : "text-base text-white/40"}`}
          >
            {l.text}
          </p>
        ))}
        {!last && <p className="text-white/40">Waiting for the off...</p>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- C
function Broadcast(props: VariantProps) {
  const { states, youId, t, lines, plan } = props
  const ROW = 52
  const you = states.find((s) => s.id === youId)!
  const leader = [...states].sort((a, b) => a.rank - b.rank)[0]
  const gapPx = Math.round((leader.d - you.d) * 120) // fake "lengths"
  const last = lines.at(-1)
  return (
    <div className="relative">
      <ChaseCam {...props} laneH={76} showMiniMap={false} />

      {/* position tower */}
      <div className="absolute left-3 top-3 w-56 bg-black/75 backdrop-blur rounded-xl overflow-hidden shadow-2xl" style={{ height: ROW * 8 + 30 }}>
        <div className="text-[10px] font-black tracking-widest text-amber-300 px-3 py-1.5 bg-black/60">
          {t <= 0 ? "AT THE GATE" : t >= 1 ? "RESULT" : "LIVE"}
        </div>
        {states.map((h) => {
          const c = charOf(h.id)
          return (
            <div
              key={h.id}
              className="absolute left-0 right-0 flex items-center gap-2 px-2 transition-transform duration-500 ease-out"
              style={{
                top: 30, height: ROW, transform: `translateY(${h.rank * ROW}px)`,
                background: h.id === youId ? "rgba(251,191,36,0.25)" : undefined,
              }}
            >
              <span className="w-5 text-right font-black text-sm tabular-nums">{h.rank + 1}</span>
              <div className="w-10 h-10 rounded-full overflow-hidden grid place-items-center" style={{ background: c.vest }}>
                <CartoonHorse c={c} stride={0} expression={expressionFor(h, t)} size={44} headOnly />
              </div>
              <span className="flex-1 text-sm font-bold truncate">{c.name}</span>
              {h.gained >= 2 && t > 0 && t < 1 && <span className="text-emerald-400 text-xs font-black">▲{h.gained}</span>}
              {h.gained <= -2 && t > 0 && t < 1 && <span className="text-red-400 text-xs font-black">▼{-h.gained}</span>}
              {h.finished && h.rank === 0 && <span>🏆</span>}
            </div>
          )
        })}
      </div>

      {/* your horse card */}
      <div className="absolute right-3 top-3 bg-black/75 rounded-xl px-4 py-2 flex items-center gap-3 shadow-2xl">
        <div className="w-12 h-12 rounded-full overflow-hidden grid place-items-center ring-2 ring-amber-400" style={{ background: charOf(youId).vest }}>
          <CartoonHorse c={charOf(youId)} stride={0} expression={expressionFor(you, t)} size={52} headOnly />
        </div>
        <div>
          <p className="text-[10px] text-amber-300 font-black tracking-widest">YOUR HORSE</p>
          <p className="font-black text-lg leading-tight">{charOf(youId).name}</p>
          <p className="text-sm text-white/70">
            {ordinal(you.rank)}
            {you.rank > 0 && t > 0 && !you.finished && ` · ${Math.max(0.5, gapPx / 2).toFixed(1)} lengths back`}
            {you.finished && plan.order.indexOf(youId) <= 2 && " · PAYS OUT"}
          </p>
        </div>
      </div>

      {/* lower third caption */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-3 w-[min(900px,90%)]">
        {last && (
          <div key={last.id} className="animate-line-in flex items-stretch shadow-2xl">
            <div className="bg-red-600 px-3 grid place-items-center font-black text-xs tracking-widest">LIVE</div>
            <div className={`flex-1 px-5 py-3 ${last.tone === "you" ? "bg-amber-400 text-black" : "bg-white text-black"}`}>
              <p className={last.tone === "big" ? "text-3xl font-black" : "text-2xl font-bold"}>{last.text}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export const VARIANTS: { key: string; label: string; Component: ComponentType<VariantProps> }[] = [
  { key: "A", label: "Full track", Component: FullTrack },
  { key: "B", label: "Chase cam", Component: ChaseCamVariant },
  { key: "C", label: "Broadcast", Component: Broadcast },
]
