// Race Scripts: the story a Race tells on screen.
//
// The finish order is decided first (weighted by odds). A Script then decides
// *how* the race gets there: who leads early, who fades, who storms home.
// Scripts are picked at random from this pool, and every script has random
// variation, so the same script never plays out identically twice.
//
// Offsets are track fractions relative to the front of the field at each
// keyframe in race-plan.ts (KEYFRAMES[1..6] = 12%, 30%, 50%, 70%, 85%, 95%).
// Positive = further ahead. 0.01 is roughly half a length on screen.
import { between, pickWith, type Rng } from "./rng"

// styles: each runner's running style by finishing rank, when the Race came
// from the Stable. Lets the story match the card (front-runners lead and fade).
// tiring: by finishing rank, a sprinter running a marathon (see race-plan.ts).
export type ScriptContext = { n: number; rand: Rng; styles?: (string | null)[]; tiring?: boolean[] }

export type ScriptResult = {
  // finishing rank (0 = winner) -> offsets at the six keyframes
  offsets: Record<number, number[]>
  // finishing rank -> distance behind the horse one place ahead, at the line
  gaps?: Record<number, number>
}

export type RaceScript = {
  key: string
  label: string
  weight: number
  build: (ctx: ScriptContext) => ScriptResult
}

// Rank of an "also-ran" chosen at random from the back half of the finish order
// Prefers a sprinter running a marathon, then a front-runner, so the horse that
// leads early and fades is one the card said would.
const backHalfRank = ({ n, rand, styles, tiring }: ScriptContext) => {
  const r = rand()
  const backHalf = Array.from({ length: n }, (_, i) => i).filter((i) => i >= Math.ceil(n / 2))
  const tired = backHalf.filter((i) => tiring?.[i])
  if (tired.length > 0) return tired[Math.floor(r * tired.length)]
  const front = styles ? backHalf.filter((i) => styles[i] === "front-runner") : []
  if (front.length > 0) return front[Math.floor(r * front.length)]
  return Math.floor(Math.ceil(n / 2) + r * (n - Math.ceil(n / 2)))
}

const FADER = [0.022, 0.05, 0.062, 0.06, 0.03, -0.01]
const STORMER = [-0.012, -0.045, -0.065, -0.05, -0.005, 0.04]

export const SCRIPTS: RaceScript[] = [
  {
    key: "wire-to-wire",
    label: "Leads all the way",
    weight: 1,
    build: () => ({ offsets: { 0: [0.02, 0.045, 0.055, 0.06, 0.06, 0.055] } }),
  },
  {
    key: "holds-on",
    label: "Leader holds off a late charge",
    weight: 1,
    build: ({ rand }) => ({
      offsets: {
        0: [0.02, 0.045, 0.055, 0.055, 0.045, 0.03],
        1: [-0.01, -0.03, -0.04, -0.015, 0.02, 0.026],
      },
      gaps: { 1: between(rand, 0.004, 0.008) },
    }),
  },
  {
    key: "comeback",
    label: "Back-marker storms through to win",
    weight: 1,
    build: (ctx) => ({
      offsets: {
        0: STORMER,
        [Math.max(2, backHalfRank(ctx) - 2)]: [0.02, 0.045, 0.058, 0.055, 0.04, 0.012],
      },
    }),
  },
  {
    key: "comeback-fails",
    label: "Back-marker storms but can't pip the winner",
    weight: 1,
    build: ({ rand }) => ({
      offsets: {
        0: [0.015, 0.035, 0.045, 0.05, 0.045, 0.036],
        1: [-0.012, -0.045, -0.065, -0.045, 0.0, 0.03],
      },
      gaps: { 1: between(rand, 0.003, 0.006) },
    }),
  },
  {
    key: "leader-fades",
    label: "Early leader runs out of puff",
    weight: 1,
    build: (ctx) => ({
      offsets: {
        0: [0, 0, 0.012, 0.026, 0.042, 0.04],
        [backHalfRank(ctx)]: FADER,
      },
    }),
  },
  {
    key: "two-leaders-fade",
    label: "Two early leaders both fade",
    weight: 1,
    build: (ctx) => {
      const a = backHalfRank(ctx)
      const b = a === ctx.n - 1 ? a - 1 : a + 1
      return {
        offsets: {
          0: [-0.005, 0.0, 0.01, 0.03, 0.045, 0.042],
          [a]: FADER,
          [b]: [0.02, 0.048, 0.06, 0.055, 0.025, -0.015],
        },
      }
    },
  },
  {
    key: "caught-on-the-line",
    label: "Leader caught in the final strides",
    weight: 1,
    build: ({ rand }) => ({
      offsets: {
        0: [0.0, 0.015, 0.03, 0.04, 0.045, 0.04],
        1: [0.02, 0.045, 0.055, 0.058, 0.05, 0.042],
      },
      gaps: { 1: between(rand, 0.002, 0.004) },
    }),
  },
  {
    key: "photo-finish",
    label: "Two horses level, decided on the nod",
    weight: 1,
    build: () => ({
      offsets: {
        0: [0.004, 0.02, 0.03, 0.04, 0.046, 0.044],
        1: [0.01, 0.024, 0.03, 0.041, 0.049, 0.047],
      },
      gaps: { 1: 0.0025 },
    }),
  },
  {
    key: "blanket-finish",
    label: "Three across the line together",
    weight: 0.7,
    build: () => ({
      offsets: {
        0: [0.005, 0.02, 0.03, 0.04, 0.045, 0.044],
        1: [0.01, 0.024, 0.03, 0.041, 0.047, 0.046],
        2: [0.0, 0.018, 0.028, 0.039, 0.046, 0.045],
      },
      gaps: { 1: 0.002, 2: 0.0025 },
    }),
  },
  {
    key: "duel",
    label: "Two pull clear and slug it out",
    weight: 1,
    build: ({ rand }) => ({
      offsets: {
        0: [0.01, 0.03, 0.05, 0.062, 0.07, 0.068],
        1: [0.012, 0.032, 0.052, 0.06, 0.072, 0.07],
      },
      gaps: { 1: between(rand, 0.004, 0.01) },
    }),
  },
  {
    key: "place-thief",
    label: "Late charge from last to snatch a place",
    weight: 1,
    build: () => ({
      offsets: {
        0: [0.01, 0.03, 0.04, 0.05, 0.05, 0.045],
        2: [-0.012, -0.045, -0.06, -0.04, 0.0, 0.03],
      },
    }),
  },
  {
    key: "slow-start",
    label: "Winner misses the break, then wins anyway",
    weight: 1,
    build: () => ({ offsets: { 0: [-0.03, -0.03, -0.01, 0.02, 0.04, 0.045] } }),
  },
  {
    key: "free-for-all",
    label: "No story, just jostling",
    weight: 0.5,
    build: () => ({ offsets: {} }),
  },
]

export const FALLBACK_SCRIPT = "free-for-all"

export function getScript(key: string): RaceScript {
  return SCRIPTS.find((s) => s.key === key) ?? SCRIPTS.find((s) => s.key === FALLBACK_SCRIPT)!
}

export function pickScript(rand: Rng): RaceScript {
  const total = SCRIPTS.reduce((sum, s) => sum + s.weight, 0)
  let r = rand() * total
  for (const s of SCRIPTS) {
    r -= s.weight
    if (r <= 0) return s
  }
  return pickWith(rand, SCRIPTS)
}

// How much more (or less) likely each script is, given who finished where.
// Closers win from behind, front-runners win from the front. Unlisted = 1.
const WINNER_STYLE_WEIGHTS: Record<string, Record<string, number>> = {
  closer: { comeback: 3, "slow-start": 2, "caught-on-the-line": 2, "wire-to-wire": 0.2, "holds-on": 0.3, "comeback-fails": 0.5 },
  "front-runner": { "wire-to-wire": 3, "holds-on": 2.5, "comeback-fails": 2, comeback: 0.2, "slow-start": 0.2, "caught-on-the-line": 0.3 },
}

// Picks a script that fits the card. styles and tiring are by finishing rank.
export function pickScriptFor(rand: Rng, styles: (string | null)[], tiring: boolean[] = []): RaceScript {
  const n = styles.length
  const hasLateFader = styles.some((st, i) => i >= Math.ceil(n / 2) && (st === "front-runner" || tiring[i]))
  const weightOf = (s: RaceScript) => {
    let w = s.weight * (WINNER_STYLE_WEIGHTS[styles[0] ?? ""]?.[s.key] ?? 1)
    if (s.key === "caught-on-the-line" && styles[1] === "front-runner") w *= 2
    if (s.key === "comeback-fails" && styles[1] === "closer") w *= 2
    if (s.key === "place-thief" && styles[2] === "closer") w *= 2.5
    if ((s.key === "leader-fades" || s.key === "two-leaders-fade") && hasLateFader) w *= 2
    return w
  }
  const total = SCRIPTS.reduce((sum, s) => sum + weightOf(s), 0)
  let r = rand() * total
  for (const s of SCRIPTS) {
    r -= weightOf(s)
    if (r <= 0) return s
  }
  return SCRIPTS[SCRIPTS.length - 1]
}
