"use client"

// The parade ring on the TV during the Betting Window: the Field walks round
// an oval, each horse with its number, name and odds, so the room can size
// them up before betting closes.
import { useEffect, useRef, useState } from "react"
import ArtHorse, { ART_ASPECT } from "../race/components/ArtHorse"
import CartoonHorse from "../race/components/CartoonHorse"
import { artFor } from "@/lib/race/cast"
import { lookFor } from "@/lib/race/look"
import { useReducedMotion } from "@/lib/hooks/useReducedMotion"

type Horse = { id: string; name: string; colour: string; odds: string }

const LAP_SECONDS = 40

// Where horse i of n stands on the oval at time t (seconds), as shares of the
// ring's width and height, plus which way it faces and how near it is.
export function paradePosition(i: number, n: number, t: number) {
  const angle = (i / n) * Math.PI * 2 - (t / LAP_SECONDS) * Math.PI * 2
  const x = 0.5 + 0.38 * Math.cos(angle)
  const y = 0.5 + 0.3 * Math.sin(angle)
  const facingRight = Math.sin(angle) > 0 // the near side of the oval walks left to right
  const depth = (Math.sin(angle) + 1) / 2 // 0 at the back, 1 at the front
  return { x, y, facingRight, depth }
}

export default function ParadeRing({ horses }: { horses: Horse[] }) {
  const still = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1200)
  const [t, setT] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(0)

  useEffect(() => {
    const measure = () => setViewportHeight(window.innerHeight)
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (still) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      setT((now - start) / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [still])

  // As tall as the screen allows (0 until measured, then the window's height)
  const height = viewportHeight ? Math.min(width * 0.62, viewportHeight * 0.78) : width * 0.5
  const base = Math.max(90, width * 0.13)

  return (
    <div ref={ref} className="relative w-full overflow-hidden rounded-[3rem] border-8 border-white/80" style={{ height, background: "#4caf45" }}>
      {/* the walking track: a sandy oval with a white rail */}
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden>
        <ellipse cx="50" cy="25" rx="43" ry="20" fill="#d6b98c" />
        <ellipse cx="50" cy="25" rx="33" ry="11" fill="#43a33d" stroke="#ffffff" strokeWidth="0.6" />
        <ellipse cx="50" cy="25" rx="44" ry="21" fill="none" stroke="#ffffff" strokeWidth="0.6" />
      </svg>
      <p className="absolute inset-x-0 top-[44%] text-center text-white/90 font-black tracking-[0.3em] uppercase" style={{ fontSize: width * 0.022 }}>
        Parade ring
      </p>

      {horses.map((h, i) => {
        const p = paradePosition(i, horses.length, t)
        const art = artFor(h.name)
        const size = base * (0.75 + 0.35 * p.depth)
        const look = lookFor(h, i + 1)
        return (
          <div
            key={h.id}
            className="absolute"
            style={{ left: p.x * width, top: p.y * height, transform: "translate(-50%, -90%)", zIndex: Math.round(p.depth * 100) }}
          >
            <div style={{ transform: p.facingRight ? undefined : "scaleX(-1)" }}>
              {art ? (
                <ArtHorse art={art} colour={h.colour} number={i + 1} stride={t * 2.2 + i} expression="normal" width={size} still={still} />
              ) : (
                <CartoonHorse c={look} stride={still ? 0 : t * 2.2 + i} expression="normal" size={size * ART_ASPECT * 1.1} />
              )}
            </div>
          </div>
        )
      })}

      {/* Name tags in their own layer, above every horse, so none is hidden */}
      {horses.map((h, i) => {
        const p = paradePosition(i, horses.length, t)
        const size = base * (0.75 + 0.35 * p.depth)
        return (
          <span
            key={h.id}
            className="absolute flex items-center gap-2 rounded-full bg-black/75 px-3 py-1 font-bold text-white whitespace-nowrap"
            style={{ left: p.x * width, top: p.y * height + 4, transform: "translateX(-50%)", zIndex: 200 + Math.round(p.depth * 100), fontSize: Math.max(14, size * 0.14) }}
          >
            <span className="grid place-items-center rounded-full w-[1.6em] h-[1.6em] text-[0.8em]" style={{ background: h.colour }}>{i + 1}</span>
            {h.name}
            <span className="text-amber-300 tabular-nums">{h.odds}</span>
          </span>
        )
      })}
    </div>
  )
}
