"use client"

// Chase-cam race view. Chosen in the race animation prototype (PR #4):
// the camera follows the leaders, with scrolling scenery, furlong boards,
// a mini-map, and slow motion at the finish.
import { useEffect, useMemo, useRef, useState } from "react"
import CartoonHorse from "./CartoonHorse"
import ArtHorse, { ART_ASPECT, ART_NOSE } from "./ArtHorse"
import { artFor, type HorseArt } from "@/lib/race/cast"
import { useReducedMotion } from "@/lib/hooks/useReducedMotion"
import {
  buildRacePlan, advance, raceTimeAfter, stateAt, distanceAt, expressionFor, playbackRate,
  COUNTDOWN_MS, type RacePlanInput,
} from "@/lib/race/race-plan"
import { buildCommentary, yourHorseCommentary } from "@/lib/race/commentary"
import { lookFor } from "@/lib/race/look"
import { sound } from "@/lib/sound/engine"

type HorsePublic = { id: string; name: string; colour: string; odds: string }

type Props = {
  horses: HorsePublic[]
  planInput: RacePlanInput
  elapsedMsAtMount: number // time since the race started (0 live; more if rejoining after a refresh)
  yourHorseId: string | null
  onComplete: () => void
}

const ORDINAL = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"]

export default function RaceTrack({ horses, planInput, elapsedMsAtMount, yourHorseId, onComplete }: Props) {
  const planKey = `${planInput.script}:${planInput.seed}:${planInput.finishOrder.join(",")}`
  // eslint-disable-next-line react-hooks/exhaustive-deps -- planKey captures planInput's contents
  const plan = useMemo(() => buildRacePlan(planInput), [planKey])

  const names = useMemo(() => Object.fromEntries(horses.map((h) => [h.id, h.name])), [horses])
  const looks = useMemo(() => Object.fromEntries(horses.map((h, i) => [h.id, lookFor(h, i + 1)])), [horses])
  const arts = useMemo(() => Object.fromEntries(horses.map((h) => [h.id, artFor(h.name)])), [horses])
  const reducedMotion = useReducedMotion()
  const commentary = useMemo(() => {
    const yours = yourHorseId ? yourHorseCommentary(plan, yourHorseId, names[yourHorseId] ?? "") : []
    return [...buildCommentary(plan, names), ...yours].sort((a, b) => a.time - b.time)
  }, [plan, names, yourHorseId])

  const [snap, setSnap] = useState({ t: 0, strides: {} as Record<string, number>, countdown: 3 as number | null })
  const onCompleteRef = useRef(onComplete)
  useEffect(() => { onCompleteRef.current = onComplete }, [onComplete])

  useEffect(() => {
    const startedAtMs = Date.now() - elapsedMsAtMount
    let t = raceTimeAfter(plan, elapsedMsAtMount)
    const strides: Record<string, number> = Object.fromEntries(plan.finishOrder.map((id, i) => [id, i * 1.7]))
    let completed = false
    let last = performance.now()
    // Sound: the clock picks up where this screen joins, so a refresh
    // mid-Race doesn't replay the off or lines already called
    sound.resetRace(t)
    let lastPip: number | null = null
    let spoken = commentary.filter((l) => l.time <= t && t > 0).length
    let raf = 0

    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const elapsed = Date.now() - startedAtMs
      if (elapsed >= COUNTDOWN_MS && t < plan.tEnd) {
        const rate = playbackRate(plan, t)
        t = advance(plan, t, dt)
        // each horse's legs move with its own speed, so they don't run in lockstep
        for (const id of plan.finishOrder) {
          const v = (distanceAt(plan, id, t + 0.005) - distanceAt(plan, id, t - 0.005)) / 0.01
          strides[id] += dt * rate * (v < 0.05 ? 0 : 6 + v * 12)
        }
      }
      sound.race(plan, t)
      const pip = elapsed < COUNTDOWN_MS ? Math.min(3, Math.ceil((COUNTDOWN_MS - elapsed) / 1000)) : null
      if (pip !== null && pip !== lastPip && elapsedMsAtMount < COUNTDOWN_MS) sound.play("pip")
      lastPip = pip
      // The commentator reads the newest line as it appears on screen
      let newest = -1
      while (spoken < commentary.length && commentary[spoken].time <= t && t > 0) newest = spoken++
      if (newest >= 0) sound.say(commentary[newest].text, commentary[newest].tone !== "normal")
      setSnap({
        t,
        strides: { ...strides },
        countdown: elapsed < COUNTDOWN_MS ? Math.min(3, Math.ceil((COUNTDOWN_MS - elapsed) / 1000)) : null, // 3, 2, 1 (the extra 0.2s holds the 3)
      })
      if (t >= plan.tEnd && !completed) {
        completed = true
        onCompleteRef.current()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [plan, elapsedMsAtMount, commentary])

  const { t, strides, countdown } = snap
  const states = stateAt(plan, t)
  const slowMo = t > 0 && playbackRate(plan, t) < 0.9
  const heard = commentary.filter((l) => l.time <= t && t > 0).slice(-3).reverse()

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden border-4 border-white/80">
        <ChaseCam
          order={plan.finishOrder}
          states={states}
          t={t}
          strides={strides}
          looks={looks}
          arts={arts}
          still={reducedMotion}
          names={names}
          yourHorseId={yourHorseId}
          slowMo={slowMo}
        />
        {countdown !== null && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/20">
            <span
              key={countdown}
              className="text-[8rem] sm:text-[12rem] font-black text-amber-300 drop-shadow-[0_8px_0_rgba(0,0,0,0.6)] animate-[countdown-pop_0.5s_ease-out]"
            >
              {countdown}
            </span>
          </div>
        )}
        {t >= 1 && t < 1.02 && !reducedMotion && (
          <div className="absolute inset-0 bg-white pointer-events-none" style={{ opacity: 0.7 * (1 - (t - 1) / 0.02) }} />
        )}
      </div>

      <div className="h-24 overflow-hidden flex flex-col items-center">
        {heard.length === 0 && <p className="text-emerald-300 text-sm">Under starter&apos;s orders…</p>}
        {heard.map((l, i) => (
          <p
            key={`${l.time}-${l.text}`}
            className={`text-center animate-[line-in_0.35s_ease-out] ${
              i === 0
                ? l.tone === "big"
                  ? "text-2xl sm:text-3xl font-black text-amber-300"
                  : l.tone === "you"
                    ? "text-xl sm:text-2xl font-bold text-amber-200"
                    : "text-xl sm:text-2xl font-bold text-white"
                : "text-sm sm:text-base text-white/70"
            }`}
          >
            {l.text}
          </p>
        ))}
      </div>
    </div>
  )
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1000)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

type ChaseCamProps = {
  order: string[]
  states: ReturnType<typeof stateAt>
  t: number
  strides: Record<string, number>
  looks: Record<string, ReturnType<typeof lookFor>>
  arts: Record<string, HorseArt | null>
  still: boolean
  names: Record<string, string>
  yourHorseId: string | null
  slowMo: boolean
}

function ChaseCam({ order, states, t, strides, looks, arts, still, names, yourHorseId, slowMo }: ChaseCamProps) {
  const [ref, vw] = useWidth()
  const compact = vw < 640
  const laneH = compact ? 40 : 62
  const horseSize = Math.round(laneH * 1.68)
  // The art is wider than the placeholder; same height on the track
  const artWidth = Math.round((horseSize * 0.85) / ART_ASPECT)
  const TOP = compact ? 60 : 90 // sky, crowd and rail
  const GATE = compact ? 60 : 120
  const WORLD = Math.max(compact ? 2400 : 4200, vw * 4.5) // px from the stalls to the finish line
  const trackH = laneH * order.length

  // Frame the front of the race: leader ~72% across, pulling back to keep 3rd
  // in shot. Positions change smoothly, so the camera needs no smoothing.
  // Stop panning with the line ~60% across so the pull-up stays in view.
  const byRank = [...states].sort((a, b) => a.rank - b.rank)
  const leadX = GATE + byRank[0].d * WORLD
  const thirdX = GATE + byRank[Math.min(2, byRank.length - 1)].d * WORLD
  const cam = Math.max(0, Math.min(GATE + WORLD - vw * 0.6, Math.min(leadX - vw * 0.72, thirdX - vw * 0.25)))

  return (
    <div ref={ref} className="relative overflow-hidden select-none" style={{ height: TOP + trackH + 40, background: "#4caf45" }}>
      {/* sky + crowd, scrolling slower for depth (parallax) */}
      <div className="absolute inset-x-0 top-0" style={{ height: TOP - 14, background: "linear-gradient(#7dd3fc, #bae6fd)" }} />
      <div
        className="absolute inset-x-0"
        style={{
          top: compact ? 14 : 24,
          height: TOP - (compact ? 28 : 38),
          backgroundImage:
            "radial-gradient(circle at 10px 10px, #f87171 6px, transparent 7px), radial-gradient(circle at 30px 18px, #60a5fa 6px, transparent 7px), radial-gradient(circle at 50px 8px, #fbbf24 6px, transparent 7px), radial-gradient(circle at 70px 20px, #a78bfa 6px, transparent 7px), linear-gradient(#475569, #334155)",
          backgroundSize: "80px 28px, 80px 28px, 80px 28px, 80px 28px, 100% 100%",
          backgroundPositionX: `${-cam * 0.35}px`,
        }}
      />
      {/* rail and turf move with the camera */}
      <div
        className="absolute inset-x-0"
        style={{
          top: TOP - 16,
          height: 14,
          background: "linear-gradient(#fff 0 4px, transparent 4px), repeating-linear-gradient(90deg, #fff 0 6px, transparent 6px 140px)",
          backgroundPositionX: `${-cam}px`,
        }}
      />
      <div
        className="absolute inset-x-0"
        style={{
          top: TOP,
          height: trackH + 40,
          background: "repeating-linear-gradient(90deg, #4caf45 0 220px, #43a33d 220px 440px)",
          backgroundPositionX: `${-cam}px`,
        }}
      />

      {/* furlong boards */}
      {[0.25, 0.5, 0.75].map((m) => {
        const x = GATE + m * WORLD - cam
        if (x < -100 || x > vw + 100) return null
        return (
          <div key={m} className="absolute" style={{ left: x, top: TOP - (compact ? 44 : 60) }}>
            <div className="bg-white text-black font-black text-xs sm:text-sm px-2 py-1 rounded shadow border-2 border-red-600">
              {m === 0.75 ? "¼ TO GO" : m === 0.5 ? "½" : "¾"}
            </div>
          </div>
        )
      })}

      {/* stalls and finish line */}
      <div className="absolute" style={{ left: GATE - cam - 8, top: TOP, height: trackH, width: 10, background: "repeating-linear-gradient(#9ca3af 0 12px, #e5e7eb 12px 24px)" }} />
      <div className="absolute" style={{ left: GATE + WORLD - cam, top: TOP - 40, height: trackH + 40, width: 14, background: "repeating-linear-gradient(#fff 0 14px, #111 14px 28px)" }} />
      <div className="absolute text-xs font-black text-white bg-red-600 px-2 rounded" style={{ left: GATE + WORLD - cam - 18, top: TOP - 58 }}>
        FINISH
      </div>

      {/* runners: one lane each, in card order */}
      {order.map((id, lane) => {
        const h = states.find((s) => s.id === id)!
        const x = GATE + h.d * WORLD - cam
        const y = TOP + lane * laneH - laneH * 0.3
        const isYours = id === yourHorseId
        if (x < -10) {
          // off the left edge: a chip so nobody's horse disappears entirely
          return (
            <div key={id} className="absolute left-1 flex items-center gap-1 text-[11px] font-bold text-white bg-black/50 rounded-full pr-2" style={{ top: y + laneH * 0.55, zIndex: 20 }}>
              <span className="w-5 h-5 rounded-full grid place-items-center" style={{ background: looks[id].vest }}>◀</span>
              {names[id]} {ORDINAL[h.rank]}
            </div>
          )
        }
        const art = arts[id]
        const boxLeft = x - (art ? artWidth * ART_NOSE : horseSize * 0.88)
        // The YOU badge goes behind the tail, unless that's off the left edge (in the stalls)
        const badgeBehind = boxLeft > 40
        return (
          <div key={id} className="absolute" style={{ left: boxLeft, top: y, zIndex: isYours ? 30 : lane }}>
            <div className="relative">
              {isYours && (
                // behind the tail, in its own lane: above the head it overlaps the lane above
                <span className={`absolute top-1/2 -translate-y-1/2 ${badgeBehind ? "right-full mr-0.5" : "left-full ml-0.5"} bg-amber-400 text-black text-[10px] font-black px-1.5 rounded-full shadow z-10`}>
                  YOU
                </span>
              )}
              <div className="absolute left-[22%] bottom-[2px] w-[60%] h-[10%] rounded-full bg-black/25 blur-[2px]" />
              {art ? (
                <ArtHorse
                  art={art} colour={looks[id].vest} number={looks[id].number}
                  stride={strides[id] ?? 0} expression={expressionFor(h, t)} width={artWidth} still={still}
                />
              ) : (
                <CartoonHorse c={looks[id]} stride={still ? 0 : strides[id] ?? 0} expression={expressionFor(h, t)} size={horseSize} />
              )}
              {isYours && (
                <div className="absolute -inset-1 rounded-full pointer-events-none" style={{ boxShadow: "0 0 30px 6px rgba(251,191,36,0.55)" }} />
              )}
            </div>
          </div>
        )
      })}

      {/* slow-motion vignette */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-500"
        style={{ opacity: slowMo ? 1 : 0, boxShadow: "inset 0 0 160px 40px rgba(0,0,0,0.75)" }}
      />

      {/* mini-map: the whole field at a glance */}
      <div className="absolute left-4 right-4 bottom-2 h-6 bg-black/50 rounded-full">
        <div className="absolute inset-y-0 right-3 w-0.5 bg-white" />
        {states.map((h) => {
          const yours = h.id === yourHorseId
          return (
            <div
              key={h.id}
              className="absolute top-1/2 -translate-y-1/2 rounded-full border border-black"
              style={{
                left: `calc(${Math.min(1.04, h.d) * 96}% + 2px)`,
                width: yours ? 16 : 11,
                height: yours ? 16 : 11,
                background: looks[h.id].vest,
                boxShadow: yours ? "0 0 0 2px #fbbf24" : undefined,
                zIndex: yours ? 2 : 1,
              }}
            />
          )
        })}
      </div>
    </div>
  )
}
