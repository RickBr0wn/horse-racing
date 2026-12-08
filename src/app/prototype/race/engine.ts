// PROTOTYPE: throwaway race motion engine. Not production code.
//
// Question this answers: "Does the race feel exciting?"
//
// Idea: the finish order is decided up front (as in the real game), so the
// race can be *scripted* for drama. Each script places horses relative to the
// pack at a few keyframes; smooth curves join them up; every horse runs
// through the finish line; commentary is derived from what is on screen.

export type Character = {
  id: string
  name: string
  tagline: string
  vest: string // primary colour (vest)
  shorts: string
  fur: string
  mane: string
  number: number
}

export const CAST: Character[] = [
  { id: "biscuit", name: "Biscuit", tagline: "Loves a snack. Hates a hill.", vest: "#ef4444", shorts: "#1e3a8a", fur: "#c68642", mane: "#5a3216", number: 1 },
  { id: "derek", name: "Big Derek", tagline: "Built like a wardrobe.", vest: "#3b82f6", shorts: "#111827", fur: "#8d5524", mane: "#2b1608", number: 2 },
  { id: "kate", name: "Clip Clop Kate", tagline: "Never late. Never.", vest: "#f59e0b", shorts: "#7c2d12", fur: "#e8c39e", mane: "#b45309", number: 3 },
  { id: "neville", name: "Neigh-ville", tagline: "Quietly confident.", vest: "#10b981", shorts: "#064e3b", fur: "#9ca3af", mane: "#374151", number: 4 },
  { id: "duchess", name: "The Duchess", tagline: "Has never been told no.", vest: "#8b5cf6", shorts: "#fbbf24", fur: "#f5f5f4", mane: "#a8a29e", number: 5 },
  { id: "trotsky", name: "Trotsky", tagline: "Runs for the people.", vest: "#f97316", shorts: "#14532d", fur: "#6b3e26", mane: "#1c1917", number: 6 },
  { id: "pickles", name: "Mr Pickles", tagline: "Nobody knows how he got in.", vest: "#ec4899", shorts: "#1f2937", fur: "#d6a77a", mane: "#78350f", number: 7 },
  { id: "dash", name: "Dash Hound", tagline: "Probably a dog. Still fast.", vest: "#06b6d4", shorts: "#831843", fur: "#3f3f46", mane: "#09090b", number: 8 },
]

export type ScriptName = "wire-to-wire" | "comeback" | "photo-finish" | "favourite-fades" | "free-for-all"

export const SCRIPTS: { key: ScriptName; label: string; blurb: string }[] = [
  { key: "comeback", label: "Comeback", blurb: "Winner is last at halfway, then flies" },
  { key: "photo-finish", label: "Photo finish", blurb: "Two horses level, decided on the nod" },
  { key: "wire-to-wire", label: "Wire to wire", blurb: "Leads all the way, just holds on" },
  { key: "favourite-fades", label: "Leader fades", blurb: "Early leader runs out of puff" },
  { key: "free-for-all", label: "Free for all", blurb: "No script, just jostling" },
]

// Keyframe times in race units (winner crosses the line at t = 1)
const KT = [0, 0.12, 0.3, 0.5, 0.7, 0.85, 0.95, 1]
const DT = 1 / 600

export type RacePlan = {
  script: ScriptName
  order: string[] // finish order, character ids
  samples: Record<string, Float32Array> // distance (0..~1.1) sampled every DT
  finishTime: Record<string, number> // race-time each horse crosses 1.0
  tEnd: number
}

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Pack centre: accelerates out of the gate, then cruises; pack(1) = 1
function pack(t: number) {
  const raw = t < 0.1 ? 5 * t * t : t - 0.05
  return raw / 0.95
}

// Monotone cubic (Fritsch-Carlson) so curves never overshoot between keyframes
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
    const a = m[i] / d[i], b = m[i + 1] / d[i]
    const s = a * a + b * b
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i] }
  }
  return (x: number) => {
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const u = (x - xs[i]) / h
    const u2 = u * u, u3 = u2 * u
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] +
      (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1]
  }
}

export function planRace(script: ScriptName, seed: number): RacePlan {
  const rand = rng(seed)
  const shuffled = [...CAST].sort(() => rand() - 0.5)
  const order = shuffled.map((c) => c.id)
  const n = order.length

  // Gaps behind the winner at the line
  const gaps: number[] = [0]
  for (let r = 1; r < n; r++) {
    const step = script === "photo-finish" && r === 1 ? 0.0025 : 0.006 + rand() * 0.022
    gaps.push(gaps[r - 1] + step)
  }

  // Field spread and how strongly horses drift toward their final order
  const spread = [0.012, 0.026, 0.036, 0.044, 0.05, 0.05]
  const settle = [0.1, 0.2, 0.35, 0.55, 0.75, 0.9]

  const offsetsByRank: number[][] = order.map((_, r) => {
    const ordered = 1 - (2 * r) / (n - 1) // +1 winner ... -1 last
    return spread.map((s, k) => {
      const jitter = rand() * 2 - 1
      return s * (jitter * (1 - settle[k]) + ordered * settle[k])
    })
  })

  // Script overrides (6 values at KT[1..6])
  const o = offsetsByRank
  if (script === "wire-to-wire") {
    o[0] = [0.02, 0.045, 0.055, 0.058, 0.05, 0.035]
    o[1] = [0.0, 0.01, 0.02, 0.035, 0.042, 0.03]
  } else if (script === "comeback") {
    o[0] = [-0.012, -0.045, -0.065, -0.05, -0.005, 0.04]
    o[3] = [0.02, 0.045, 0.058, 0.055, 0.04, 0.012]
  } else if (script === "photo-finish") {
    o[0] = [0.004, 0.02, 0.03, 0.04, 0.046, 0.044]
    o[1] = [0.01, 0.024, 0.03, 0.041, 0.049, 0.047]
  } else if (script === "favourite-fades") {
    o[5] = [0.022, 0.05, 0.062, 0.06, 0.03, -0.01]
    o[0] = [0, 0.0, 0.012, 0.026, 0.042, 0.04]
  }

  // Re-base so offsets are measured from the front of the field, which runs at
  // pack speed. Otherwise leaders decelerate into the final keyframe (offset 0).
  for (let k = 0; k < spread.length; k++) {
    const front = Math.max(...o.map((row) => row[k]))
    for (const row of o) row[k] -= front
  }

  const samples: Record<string, Float32Array> = {}
  const finishTime: Record<string, number> = {}
  const maxGap = gaps[n - 1]
  const tEnd = 1 + maxGap / 1.0 + 0.35
  const count = Math.ceil(tEnd / DT) + 1

  order.forEach((id, r) => {
    const ys = [0, ...o[r], -gaps[r]]
    const curve = monotoneCubic(KT, ys)
    const freq = 2 + rand() * 3
    const phase = rand() * Math.PI * 2
    const arr = new Float32Array(count)
    let d = 0
    let v = 1.0
    let crossed = r === 0 ? 1 : Infinity
    for (let i = 0; i < count; i++) {
      const t = i * DT
      if (t <= 1) {
        const wobble = 0.004 * Math.sin(2 * Math.PI * freq * t + phase) * Math.sin(Math.PI * t)
        const target = pack(t) + curve(t) + wobble
        d = Math.max(d, target)
      } else {
        // after the winner's finish: keep running until across the line, then ease off
        if (d >= 1 && crossed === Infinity) crossed = t
        if (t > crossed) v = Math.max(0, v - DT * 7) // pull up past the line
        d += v * DT
      }
      arr[i] = d
    }
    samples[id] = arr
    finishTime[id] = r === 0 ? 1 : crossed
  })

  return { script, order, samples, finishTime, tEnd }
}

export function distanceAt(plan: RacePlan, id: string, t: number) {
  const arr = plan.samples[id]
  const f = Math.max(0, t) / DT
  const i = Math.min(arr.length - 2, Math.floor(f))
  const u = Math.min(1, f - i)
  return arr[i] * (1 - u) + arr[i + 1] * u
}

export function speedAt(plan: RacePlan, id: string, t: number) {
  return (distanceAt(plan, id, t + 0.01) - distanceAt(plan, id, t - 0.01)) / 0.02
}

export type HorseState = {
  id: string
  d: number
  speed: number
  rank: number // 0-based, by distance (or finish order once finished)
  finished: boolean
  gained: number // places gained over the last ~0.12 race units
}

export function stateAt(plan: RacePlan, t: number): HorseState[] {
  const now = plan.order.map((id) => ({ id, d: distanceAt(plan, id, t), finished: t >= plan.finishTime[id] }))
  const before = plan.order.map((id) => ({ id, d: distanceAt(plan, id, t - 0.12) }))
  const rankOf = (list: { id: string; d: number }[]) => {
    const sorted = [...list].sort((a, b) => b.d - a.d)
    return Object.fromEntries(sorted.map((h, i) => [h.id, i]))
  }
  const finishedIds = plan.order.filter((id) => t >= plan.finishTime[id])
  const runningSorted = now.filter((h) => !h.finished).sort((a, b) => b.d - a.d).map((h) => h.id)
  const finalRanks = Object.fromEntries([...finishedIds, ...runningSorted].map((id, i) => [id, i]))
  const prev = rankOf(before)
  return now.map((h) => ({
    id: h.id,
    d: h.d,
    speed: speedAt(plan, h.id, t),
    rank: finalRanks[h.id],
    finished: h.finished,
    gained: prev[h.id] - finalRanks[h.id],
  }))
}

// Slow motion as the leader nears the line, until the winner crosses
export function playbackRate(plan: RacePlan, t: number) {
  const leaderD = distanceAt(plan, plan.order[0], t)
  if (t > 1) return Math.min(1, 0.35 + (t - 1) * 6)
  if (leaderD < 0.9) return 1
  const k = Math.min(1, (leaderD - 0.9) / 0.04)
  return 1 - 0.65 * k
}

export type Expression = "normal" | "pushing" | "tired" | "joy" | "sad"

export function expressionFor(h: HorseState, t: number): Expression {
  if (h.finished) return h.rank <= 2 ? "joy" : "sad"
  if (t > 0.55 && h.gained >= 2) return "pushing"
  if (t > 0.55 && h.gained <= -2) return "tired"
  if (t > 0.85 && h.rank <= 2) return "pushing"
  return "normal"
}

// ---------- Live commentary, derived from the on-screen state ----------

export type CommentaryLine = { id: number; text: string; tone: "normal" | "big" | "you" }

export type CommentaryMemo = {
  leader: string | null
  leaderSince: number
  marks: Set<string>
  lastLineAt: number // real ms
  lastMover: Record<string, number>
  youRank: number | null
}

export function newMemo(): CommentaryMemo {
  return { leader: null, leaderSince: 0, marks: new Set(), lastLineAt: -1e9, lastMover: {}, youRank: null }
}

const nameOf = (id: string) => CAST.find((c) => c.id === id)!.name
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

export function commentate(
  plan: RacePlan, t: number, states: HorseState[], memo: CommentaryMemo, nowMs: number, youId: string | null,
): Omit<CommentaryLine, "id">[] {
  const out: Omit<CommentaryLine, "id">[] = []
  const byRank = [...states].sort((a, b) => a.rank - b.rank)
  const [first, second] = byRank
  const throttled = nowMs - memo.lastLineAt < 1600
  const say = (text: string, tone: CommentaryLine["tone"] = "normal", force = false) => {
    if (!force && (throttled || out.length)) return
    out.push({ text, tone })
    memo.lastLineAt = nowMs
  }

  if (!memo.marks.has("off") && t > 0) {
    memo.marks.add("off")
    say(pick(["AND THEY'RE OFF!", "THE GATES FLY OPEN!", "THEY'RE AWAY!"]), "big", true)
    memo.leader = first.id
    return out
  }

  // Finish
  if (!memo.marks.has("finish") && t >= 1) {
    memo.marks.add("finish")
    const gap = distanceAt(plan, plan.order[0], 1) - distanceAt(plan, plan.order[1], 1)
    if (gap < 0.006) say(`PHOTO FINISH! ...and it's ${nameOf(plan.order[0])} by a nose!`, "big", true)
    else say(`${nameOf(plan.order[0]).toUpperCase()} WINS IT!`, "big", true)
    return out
  }
  if (t >= 1) {
    if (youId && !memo.marks.has("you-finish") && t >= plan.finishTime[youId]) {
      memo.marks.add("you-finish")
      const pos = plan.order.indexOf(youId) + 1
      const msg = pos === 1 ? "Your horse WON! 🎉" : pos <= 3 ? `Your horse placed ${["", "1st", "2nd", "3rd"][pos]}! Each-way pays out.` : `Your horse finished ${pos}th. Unlucky.`
      say(msg, "you", true)
    }
    return out
  }

  // Neck and neck at the death
  if (!memo.marks.has("neck") && first.d > 0.94 && first.d - second.d < 0.008) {
    memo.marks.add("neck")
    say(`It's ${nameOf(first.id)} and ${nameOf(second.id)}, NECK AND NECK!`, "big", true)
    return out
  }

  // Distance markers
  if (!memo.marks.has("half") && first.d > 0.5) {
    memo.marks.add("half")
    say(`Halfway, and it's ${nameOf(first.id)} from ${nameOf(second.id)}.`, "normal", true)
    return out
  }
  if (!memo.marks.has("furlong") && first.d > 0.82) {
    memo.marks.add("furlong")
    say(pick(["Into the final furlong!", "Here they come, the business end!", "They're in the home straight!"]), "big", true)
    return out
  }

  // Lead change (with hysteresis so a wobble doesn't trigger it)
  if (first.id !== memo.leader && first.d - second.d > 0.003) {
    memo.leader = first.id
    say(pick([
      `${nameOf(first.id)} hits the front!`,
      `${nameOf(first.id)} takes the lead!`,
      `And now it's ${nameOf(first.id)} in front!`,
    ]), "normal")
    if (out.length) return out
  }

  // Big movers
  const mover = byRank.find((h) => h.gained >= 2 && t - (memo.lastMover[h.id] ?? -1) > 0.25)
  if (mover && t > 0.3) {
    memo.lastMover[mover.id] = t
    say(pick([
      `${nameOf(mover.id)} is FLYING on the outside!`,
      `Look at ${nameOf(mover.id)} go!`,
      `${nameOf(mover.id)} making a big move!`,
    ]))
    if (out.length) return out
  }
  const fader = byRank.find((h) => h.gained <= -2 && h.rank >= 2 && t > 0.6 && t - (memo.lastMover[h.id] ?? -1) > 0.3)
  if (fader) {
    memo.lastMover[fader.id] = t
    say(pick([`${nameOf(fader.id)} is running out of puff!`, `${nameOf(fader.id)} is going backwards!`]))
    if (out.length) return out
  }

  // Your horse
  if (youId) {
    const you = states.find((h) => h.id === youId)!
    if (memo.youRank !== null && you.rank < memo.youRank && you.rank <= 2 && t > 0.4) {
      say(`${nameOf(youId)} up to ${["1st", "2nd", "3rd"][you.rank]}. Come on!`, "you")
    }
    memo.youRank = you.rank
  }

  return out
}
