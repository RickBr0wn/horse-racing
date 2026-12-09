// The Race's soundtrack as numbers: how worked up the crowd is and how fast the
// hooves drum, at any moment on the race clock (see race-plan.ts: 0 is the
// off, 1 is the line, tEnd the end of the run-on). Pure, so it's tested
// without any audio, and every screen hears the same Race.
import { distanceAt, playbackRate, stateAt, type RacePlan } from "@/lib/race/race-plan"

const MURMUR = 0.22 // waiting for the off
const ROAR = 1

// 0..1. Builds as the leader runs on, more when the finish is tight, peaks
// through the slow-motion finish, roars at the line, then settles.
export function crowdExcitement(plan: RacePlan, t: number): number {
  if (t <= 0) return MURMUR
  if (t >= 1) {
    // The roar at the line, easing to a contented hum by the end of the run-on
    const after = (t - 1) / Math.max(0.001, plan.tEnd - 1)
    return clamp(ROAR - 0.55 * after)
  }
  const states = stateAt(plan, t).sort((a, b) => a.rank - b.rank)
  const lead = states[0].d
  const gap = states[0].d - (states[1]?.d ?? 0)
  const build = 0.32 + 0.38 * lead
  // A tight race is louder, and matters more the nearer the line
  const tight = 0.22 * (1 - Math.min(1, gap / 0.06)) * lead
  // Slow motion means the finish is on: everyone's on their feet
  const slowMo = playbackRate(plan, t) < 1 ? 0.35 * (1 - playbackRate(plan, t)) / 0.65 : 0
  return clamp(build + tight + slowMo)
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

function clamp(x: number) {
  return Math.max(0, Math.min(1, x))
}
