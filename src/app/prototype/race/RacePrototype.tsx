"use client"

// PROTOTYPE: race animation playground. Throwaway. See engine.ts for the question.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import PrototypeSwitcher from "@/components/PrototypeSwitcher"
import {
  CAST, SCRIPTS, planRace, stateAt, playbackRate, commentate, newMemo, distanceAt,
  type ScriptName, type CommentaryLine, type RacePlan,
} from "./engine"
import { VARIANTS, type VariantProps } from "./variants"

const BASE_SECONDS = 22 // real seconds for one race unit at 1x
const COUNTDOWN_MS = 3200

// Animation is client-only; skip SSR so the first frame can't mismatch.
const noop = () => () => {}
export default function RacePrototype({ variant }: { variant: string }) {
  const isClient = useSyncExternalStore(noop, () => true, () => false)
  if (!isClient) return <div className="min-h-screen bg-zinc-950" />
  return <RacePlayground variant={variant} />
}

function RacePlayground({ variant }: { variant: string }) {
  const [script, setScript] = useState<ScriptName>("comeback")
  const [youId, setYouId] = useState<string>("biscuit")
  const [speed, setSpeed] = useState(1)
  const [showState, setShowState] = useState(false)
  const [seed, setSeed] = useState(1)
  const [plan, setPlan] = useState<RacePlan>(() => planRace("comeback", 1))

  const tRef = useRef(0)
  const startRef = useRef(0)
  const strideRef = useRef<Record<string, number>>({})
  const memoRef = useRef(newMemo())
  const lineId = useRef(0)
  const [lines, setLines] = useState<CommentaryLine[]>([])
  const [snap, setSnap] = useState<{ t: number; strides: Record<string, number>; countdown: number | null }>(
    { t: 0, strides: {}, countdown: 3 },
  )
  const speedRef = useRef(speed)
  useEffect(() => { speedRef.current = speed }, [speed])

  const restart = useCallback((nextScript: ScriptName, nextSeed: number) => {
    setPlan(planRace(nextScript, nextSeed))
    tRef.current = 0
    startRef.current = performance.now()
    strideRef.current = {}
    memoRef.current = newMemo()
    setLines([])
  }, [])

  useEffect(() => {
    startRef.current = performance.now()
    let raf = 0
    let last = performance.now()
    function tick(now: number) {
      const dtReal = Math.min(0.05, (now - last) / 1000)
      last = now
      const counting = now - startRef.current < COUNTDOWN_MS
      if (!counting && tRef.current < plan.tEnd) {
        const rate = playbackRate(plan, tRef.current) * speedRef.current
        tRef.current = Math.min(plan.tEnd, tRef.current + (dtReal / BASE_SECONDS) * rate)
        // each horse's legs move with its own speed (and slow-mo)
        for (const id of plan.order) {
          const v = (distanceAt(plan, id, tRef.current + 0.005) - distanceAt(plan, id, tRef.current - 0.005)) / 0.01
          strideRef.current[id] = (strideRef.current[id] ?? Math.random() * 6) + dtReal * rate * (v < 0.05 ? 0 : 6 + v * 12)
        }
        const states = stateAt(plan, tRef.current)
        const said = commentate(plan, tRef.current, states, memoRef.current, now, youId)
        if (said.length) {
          setLines((prev) => [...prev, ...said.map((l) => ({ ...l, id: ++lineId.current }))].slice(-8))
        }
      }
      const elapsed = now - startRef.current
      setSnap({
        t: tRef.current,
        strides: { ...strideRef.current },
        countdown: elapsed < COUNTDOWN_MS ? Math.ceil((COUNTDOWN_MS - elapsed) / 1000) : null,
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [plan, youId])

  const { t, countdown } = snap
  const states = stateAt(plan, t)
  const rate = playbackRate(plan, t)
  const winnerJustCrossed = t >= 1 && t < 1.02

  const props: VariantProps = {
    plan, t, states, strides: snap.strides, youId, lines, countdown, slowMo: t > 0 && rate < 0.9,
  }
  const Variant = VARIANTS.find((v) => v.key === variant)?.Component ?? VARIANTS[0].Component

  return (
    <div className="min-h-screen bg-zinc-950 text-white pb-20">
      <style>{`
        @keyframes ping-once { from { transform: scale(1.6); opacity: 0 } 30% { opacity: 1 } to { transform: scale(1); opacity: 1 } }
        .animate-ping-once { animation: ping-once 0.5s ease-out }
        @keyframes line-in { from { transform: translateY(12px); opacity: 0 } to { transform: none; opacity: 1 } }
        .animate-line-in { animation: line-in 0.35s ease-out }
      `}</style>
      {/* Prototype controls (not part of the design) */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-fuchsia-950/60 border-b border-fuchsia-800 text-xs font-mono">
        <span className="text-fuchsia-300 font-bold mr-2">PROTOTYPE</span>
        {SCRIPTS.map((s) => (
          <button
            key={s.key}
            title={s.blurb}
            onClick={() => { setScript(s.key); const n = seed + 1; setSeed(n); restart(s.key, n) }}
            className={`px-2 py-1 rounded ${script === s.key ? "bg-fuchsia-500 text-black" : "bg-white/10 hover:bg-white/20"}`}
          >
            {s.label}
          </button>
        ))}
        <span className="mx-2 text-white/30">|</span>
        <label className="flex items-center gap-1">
          Your horse
          <select value={youId} onChange={(e) => setYouId(e.target.value)} className="bg-black/60 rounded px-1 py-1">
            {CAST.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <button onClick={() => { const n = seed + 1; setSeed(n); restart(script, n) }} className="px-2 py-1 rounded bg-amber-400 text-black font-bold">
          ↻ Re-run
        </button>
        <button onClick={() => setSpeed(speed === 1 ? 2 : 1)} className="px-2 py-1 rounded bg-white/10">{speed}x</button>
        <button onClick={() => setShowState(!showState)} className="px-2 py-1 rounded bg-white/10">
          {showState ? "Hide" : "Show"} state
        </button>
        <span className="ml-auto text-white/50">
          t={t.toFixed(3)} rate={rate.toFixed(2)} script={plan.script} seed={seed}
        </span>
      </div>

      <div className="relative">
        <Variant {...props} />

        {countdown !== null && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span key={countdown} className="text-[12rem] font-black text-amber-300 drop-shadow-[0_8px_0_rgba(0,0,0,0.6)] animate-ping-once">
              {countdown}
            </span>
          </div>
        )}
        {winnerJustCrossed && (
          <div className="absolute inset-0 bg-white pointer-events-none" style={{ opacity: 0.7 * (1 - (t - 1) / 0.02) }} />
        )}
      </div>

      {showState && (
        <table className="mx-4 mt-4 text-xs font-mono">
          <thead>
            <tr className="text-white/50 text-left"><th className="pr-4">rank</th><th className="pr-4">horse</th><th className="pr-4">dist</th><th className="pr-4">speed</th><th className="pr-4">gained</th><th className="pr-4">finish pos (planned)</th></tr>
          </thead>
          <tbody>
            {[...states].sort((a, b) => a.rank - b.rank).map((h) => (
              <tr key={h.id} className={h.id === youId ? "text-amber-300" : ""}>
                <td>{h.rank + 1}</td>
                <td>{CAST.find((c) => c.id === h.id)!.name}</td>
                <td>{h.d.toFixed(3)}</td>
                <td>{h.speed.toFixed(2)}</td>
                <td>{h.gained}</td>
                <td>{plan.order.indexOf(h.id) + 1}{h.finished ? " ✓" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <PrototypeSwitcher variants={VARIANTS.map((v) => ({ key: v.key, label: v.label }))} current={variant} />
    </div>
  )
}
