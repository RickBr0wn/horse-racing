// Race Plan: turns (finish order, script, seed) into every horse's position
// over time. Pure and deterministic, so the server and every browser build the
// same race from three small values instead of shipping animation frames.
//
// Time is measured in "race units": the winner crosses the line at t = 1.
// Distance is a track fraction: the finish line is at d = 1.
import { createRng, between } from "./rng"
import { getScript, FALLBACK_SCRIPT } from "./scripts"

export const KEYFRAMES = [0, 0.12, 0.3, 0.5, 0.7, 0.85, 0.95, 1]
export const RACE_SECONDS = 32 // real seconds per race unit at normal speed, for a mile (22 felt short in play-testing)
// The Distance sets how long a Race lasts on screen, so a sprint feels quick
// and a marathon long: about 38 s, 48 s and 60 s, countdown and slow-mo included.
const SECONDS_BY_DISTANCE: Record<string, number> = { sprint: 25, mile: RACE_SECONDS, marathon: 40 }
export const COUNTDOWN_MS = 3200
const DT = 1 / 600 // sample spacing in race units
const PULL_UP_DECEL = 7 // how quickly horses slow after crossing the line
const RUN_ON = 0.08 // race units after the last horse finishes before the race ends

export type RacePlanInput = {
  finishOrder: string[] // horse ids, 1st to last
  script: string
  seed: number
  styles?: (string | null)[] // running style by finishing rank, for Stable Races
  staminas?: (string | null)[] // stamina by finishing rank, for Stable Races
  distance?: string // today's Distance, for Stable Races
}

export type RacePlan = RacePlanInput & {
  samples: Record<string, Float32Array>
  finishTime: Record<string, number>
  tEnd: number
}

// Races stored before Race Scripts existed have no script or seed
export function planInputFrom(sim: {
  finishOrder: string[]
  script?: string
  seed?: number
  horses?: { id: string; runningStyle?: string; stamina?: string }[]
  conditions?: { distance?: string }
}): RacePlanInput {
  const input: RacePlanInput = { finishOrder: sim.finishOrder, script: sim.script ?? FALLBACK_SCRIPT, seed: sim.seed ?? 1 }
  const styleOf = new Map((sim.horses ?? []).map((h) => [h.id, h.runningStyle ?? null]))
  if ([...styleOf.values()].some(Boolean)) input.styles = sim.finishOrder.map((id) => styleOf.get(id) ?? null)
  const staminaOf = new Map((sim.horses ?? []).map((h) => [h.id, h.stamina ?? null]))
  if ([...staminaOf.values()].some(Boolean)) input.staminas = sim.finishOrder.map((id) => staminaOf.get(id) ?? null)
  if (sim.conditions?.distance) input.distance = sim.conditions.distance
  return input
}

// Real seconds per race unit for this Race's Distance
export function raceSeconds(plan: Pick<RacePlanInput, "distance">) {
  return SECONDS_BY_DISTANCE[plan.distance ?? ""] ?? RACE_SECONDS
}

// A sprinter asked to run a marathon: the horse that goes off quick and tires
export function isTiring(stamina: string | null | undefined, distance: string | undefined) {
  return stamina === "sprinter" && distance === "marathon"
}

// Early-race shape by running style: front-runners go off fast, closers sit
// at the back. Fades to nothing by the business end; scripts override it.
const STYLE_SHAPE: Record<string, number[]> = {
  "front-runner": [0.014, 0.02, 0.014, 0.005, 0, 0],
  closer: [-0.014, -0.02, -0.014, -0.005, 0, 0],
}

// How a horse runs given its Stamina and today's Distance: the visible side of
// distanceFit in stable.ts. The result is already decided; this only shapes how
// the Race gets there. Keyed "stamina:distance"; unlisted pairs run evenly.
const STAMINA_SHAPE: Record<string, number[]> = {
  // Too far: goes forward early, then runs out of gas
  "sprinter:marathon": [0.014, 0.032, 0.04, 0.03, 0.01, 0],
  "sprinter:mile": [0.008, 0.014, 0.012, 0.004, -0.004, 0],
  // In its element: quick away
  "sprinter:sprint": [0.012, 0.018, 0.012, 0.005, 0, 0],
  // Too short: outpaced early, finishing too late to matter
  "stayer:sprint": [-0.014, -0.026, -0.024, -0.014, -0.004, 0],
  // In its element: takes time to warm up, then stays on
  "stayer:marathon": [-0.01, -0.018, -0.016, -0.006, 0.002, 0],
}

// The front of the field: accelerates out of the stalls, then cruises. front(1) = 1.
function front(t: number) {
  const raw = t < 0.1 ? 5 * t * t : t - 0.05
  return raw / 0.95
}

// Monotone cubic interpolation (Fritsch-Carlson): smooth, and never overshoots
// between keyframes, so horses don't lurch.
function monotoneCubic(xs: number[], ys: number[]) {
  const n = xs.length
  const d: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  m.push(d[0])
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2)
  m.push(d[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue }
    const a = m[i] / d[i]
    const b = m[i + 1] / d[i]
    const s = a * a + b * b
    if (s > 9) {
      const k = 3 / Math.sqrt(s)
      m[i] = k * a * d[i]
      m[i + 1] = k * b * d[i]
    }
  }
  return (x: number) => {
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const u = (x - xs[i]) / h
    const u2 = u * u
    const u3 = u2 * u
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] +
      (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1]
  }
}

export function buildRacePlan(input: RacePlanInput): RacePlan {
  const { finishOrder } = input
  const n = finishOrder.length
  const rand = createRng(input.seed)
  const script = getScript(input.script)

  // Background jostling: the field spreads out over time and drifts toward
  // its final order. Scripted horses override this below.
  const spread = [0.012, 0.026, 0.036, 0.044, 0.05, 0.05]
  const settle = [0.1, 0.2, 0.35, 0.55, 0.75, 0.9]
  const offsets: number[][] = finishOrder.map((_, rank) => {
    const ordered = n > 1 ? 1 - (2 * rank) / (n - 1) : 0
    return spread.map((s, k) => s * ((rand() * 2 - 1) * (1 - settle[k]) + ordered * settle[k]))
  })

  input.styles?.forEach((style, rank) => {
    const shape = style ? STYLE_SHAPE[style] : undefined
    if (shape) offsets[rank] = offsets[rank].map((v, k) => v + shape[k])
  })
  input.staminas?.forEach((stamina, rank) => {
    const shape = STAMINA_SHAPE[`${stamina}:${input.distance}`]
    if (shape) offsets[rank] = offsets[rank].map((v, k) => v + shape[k])
  })

  const tiring = input.staminas?.map((st) => isTiring(st, input.distance))
  const story = script.build({ n, rand, styles: input.styles, tiring })
  const intensity = between(rand, 0.85, 1.15)
  for (const [rank, row] of Object.entries(story.offsets)) {
    const r = Number(rank)
    if (r < n) offsets[r] = row.map((v) => v * intensity)
  }

  // Distance behind the winner at the moment the winner crosses the line
  const behind: number[] = [0]
  for (let r = 1; r < n; r++) {
    behind.push(behind[r - 1] + (story.gaps?.[r] ?? between(rand, 0.006, 0.028)))
  }

  // Measure from the front of the field, so whoever leads runs at front() speed.
  // Then cap how far ahead of its finishing spot a horse can be late on: a
  // horse can only drop back so fast without stopping dead, and must still
  // finish in its planned place. Repeat so the cap and re-base settle.
  const lateCap = [Infinity, Infinity, Infinity, Infinity, 0.08, 0.025]
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < spread.length; k++) {
      const lead = Math.max(...offsets.map((row) => row[k]))
      for (const row of offsets) row[k] -= lead
    }
    offsets.forEach((row, rank) => {
      for (let k = 0; k < spread.length; k++) row[k] = Math.min(row[k], -behind[rank] + lateCap[k])
    })
  }

  const lastBehind = behind[n - 1]
  const tEnd = 1 + lastBehind + RUN_ON
  const count = Math.ceil(tEnd / DT) + 2
  const samples: Record<string, Float32Array> = {}
  const finishTime: Record<string, number> = {}

  finishOrder.forEach((id, rank) => {
    const curve = monotoneCubic(KEYFRAMES, [0, ...offsets[rank], -behind[rank]])
    const wobbleFreq = between(rand, 2, 5)
    const wobblePhase = rand() * Math.PI * 2
    const arr = new Float32Array(count)
    let d = 0
    let v = 1
    let crossed = rank === 0 ? 1 : Infinity
    for (let i = 0; i < count; i++) {
      const t = i * DT
      if (t <= 1) {
        const wobble = 0.004 * Math.sin(2 * Math.PI * wobbleFreq * t + wobblePhase) * Math.sin(Math.PI * t)
        d = Math.max(d, front(t) + curve(t) + wobble) // never run backwards
      } else {
        if (d >= 1 && crossed === Infinity) crossed = t
        if (t > crossed) v = Math.max(0, v - DT * PULL_UP_DECEL)
        d += v * DT
      }
      arr[i] = d
    }
    samples[id] = arr
    finishTime[id] = crossed
  })

  return { ...input, samples, finishTime, tEnd }
}

export function distanceAt(plan: RacePlan, id: string, t: number) {
  const arr = plan.samples[id]
  const f = Math.max(0, t) / DT
  const i = Math.min(arr.length - 2, Math.floor(f))
  const u = Math.min(1, f - i)
  return arr[i] * (1 - u) + arr[i + 1] * u
}

export function speedAt(plan: RacePlan, id: string, t: number) {
  return (distanceAt(plan, id, t + 0.005) - distanceAt(plan, id, t - 0.005)) / 0.01
}

export type HorseState = {
  id: string
  d: number
  rank: number // current position, 0 = leading (finishers keep their finishing place)
  finished: boolean
  gained: number // places gained over the last 0.12 race units (negative = lost)
}

export function stateAt(plan: RacePlan, t: number): HorseState[] {
  const order = plan.finishOrder
  const d = Object.fromEntries(order.map((id) => [id, distanceAt(plan, id, t)]))
  const finished = order.filter((id) => t >= plan.finishTime[id])
  const running = order.filter((id) => t < plan.finishTime[id]).sort((a, b) => d[b] - d[a])
  const rank = Object.fromEntries([...finished, ...running].map((id, i) => [id, i]))
  const earlier = [...order].sort((a, b) => distanceAt(plan, b, t - 0.12) - distanceAt(plan, a, t - 0.12))
  const earlierRank = Object.fromEntries(earlier.map((id, i) => [id, i]))
  return order.map((id) => ({
    id,
    d: d[id],
    rank: rank[id],
    finished: t >= plan.finishTime[id],
    gained: earlierRank[id] - rank[id],
  }))
}

// Slow motion as the leader nears the line, easing back once the winner is home.
// This was the best-loved part of the prototype: keep it.
export function playbackRate(plan: RacePlan, t: number) {
  if (t > 1) return Math.min(1, 0.35 + (t - 1) * 6)
  const leader = distanceAt(plan, plan.finishOrder[0], t)
  if (leader < 0.9) return 1
  return 1 - 0.65 * Math.min(1, (leader - 0.9) / 0.04)
}

// Advance the race clock by some real time, honouring slow motion.
export function advance(plan: RacePlan, t: number, realSeconds: number) {
  return Math.min(plan.tEnd, t + (realSeconds / raceSeconds(plan)) * playbackRate(plan, t))
}

// Where the race should be after `elapsedMs` since the race started (countdown
// included). Lets a Player who refreshes mid-race rejoin at the right moment.
export function raceTimeAfter(plan: RacePlan, elapsedMs: number) {
  let remaining = (elapsedMs - COUNTDOWN_MS) / 1000
  let t = 0
  const step = 1 / 60
  while (remaining > 0 && t < plan.tEnd) {
    const dt = Math.min(step, remaining)
    t = advance(plan, t, dt)
    remaining -= dt
  }
  return t
}

// How long a Race lasts on screen, from race-started to the end of the run-on,
// countdown and slow motion included. The server uses it to know when a Race
// is over without waiting for any one screen to say so.
export function raceDurationMs(plan: RacePlan) {
  let t = 0
  let ms = COUNTDOWN_MS
  const step = 1 / 60
  while (t < plan.tEnd) {
    t = advance(plan, t, step)
    ms += step * 1000
  }
  return Math.ceil(ms)
}

export type Expression = "normal" | "pushing" | "tired" | "joy" | "sad"

export function expressionFor(h: HorseState, t: number): Expression {
  if (h.finished) return h.rank <= 2 ? "joy" : "sad"
  if (t > 0.55 && h.gained >= 2) return "pushing"
  if (t > 0.55 && h.gained <= -2) return "tired"
  if (t > 0.85 && h.rank <= 2) return "pushing"
  return "normal"
}
