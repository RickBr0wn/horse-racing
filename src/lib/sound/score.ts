// The Race's soundtrack as numbers: how worked up the crowd is and how fast the
// hooves drum, at any moment on the race clock (see race-plan.ts: 0 is the
// off, 1 is the line, tEnd the end of the run-on). Pure, so it's tested
// without any audio, and every screen hears the same Race.
import { distanceAt, playbackRate, stateAt, type RacePlan } from "@/lib/race/race-plan"

const ROAR = 1
// The crowd stays silent until the leader reaches this share of the trip.
// A constant bed of crowd noise wore people out in play-testing: it only
// earns its place when the finish is coming.
const CLOSING = 0.65

// 0..1. Silent through the early part of the Race, builds over the closing
// stages, more when the finish is tight, peaks through the slow-motion
// finish, roars at the line, then fades to silence during the run-on.
export function crowdExcitement(plan: RacePlan, t: number): number {
  if (t <= 0) return 0
  if (t >= 1) {
    const after = (t - 1) / Math.max(0.001, plan.tEnd - 1)
    return clamp(ROAR * (1 - after) * (1 - after))
  }
  const states = stateAt(plan, t).sort((a, b) => a.rank - b.rank)
  const lead = states[0].d
  const gap = states[0].d - (states[1]?.d ?? 0)
  const closing = smoothstep(CLOSING, 1, lead)
  const build = 0.55 * closing
  // A tight finish is louder
  const tight = 0.2 * (1 - Math.min(1, gap / 0.06)) * closing
  // Slow motion means the finish is on: everyone's on their feet
  const slowMo = playbackRate(plan, t) < 1 ? 0.35 * (1 - playbackRate(plan, t)) / 0.65 : 0
  return clamp(build + tight + slowMo)
}

// How loud each recording plays for a given excitement (0..1). Soft cheering
// carries the build; strong cheering takes over towards the line, while the
// soft layer eases back so the two don't just pile up.
export function crowdMix(excitement: number): { soft: number; strong: number } {
  const x = clamp(excitement)
  const soft = 0.7 * Math.min(1, x / 0.45) * (1 - 0.4 * smoothstep(0.5, 1, x))
  const strong = 0.85 * smoothstep(0.4, 1, x)
  return { soft, strong }
}

// Gallop strides per second for the field, slowed by slow motion, and fading
// to nothing as the horses pull up after the line.
export function hoofRate(plan: RacePlan, t: number): number {
  if (t <= 0 || t >= plan.tEnd) return 0
  const running = plan.finishOrder.filter((id) => {
    const v = (distanceAt(plan, id, t + 0.005) - distanceAt(plan, id, t - 0.005)) / 0.01
    return v > 0.05
  }).length
  if (running === 0) return 0
  const share = running / plan.finishOrder.length
  return 2.3 * playbackRate(plan, t) * (0.4 + 0.6 * share)
}

// One-off moments crossed between two readings of the race clock. Only
// crossings count, so a screen that rejoins mid-Race doesn't replay the off.
export type Cue = "off" | "finish"
export function cuesBetween(previous: number, now: number): Cue[] {
  const cues: Cue[] = []
  if (previous <= 0 && now > 0) cues.push("off")
  if (previous < 1 && now >= 1) cues.push("finish")
  return cues
}

function smoothstep(from: number, to: number, x: number) {
  const k = clamp((x - from) / (to - from))
  return k * k * (3 - 2 * k)
}

function clamp(x: number) {
  return Math.max(0, Math.min(1, x))
}
