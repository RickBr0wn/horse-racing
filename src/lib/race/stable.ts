// The Stable engine: who is strong today, how the bookie prices it, and who
// wins. Pure functions over plain data, seeded so a Race can be rebuilt.
//
// Tuned in the stable-stats prototype (draft PR #9), preset B "small edge":
// reading the card wins the night about a third of the time with four Players
// (a quarter would be pure luck), favourites win about a third of Races, and a
// 10/1 or longer shot wins about one Race in six. Change TUNING to rebalance.
import type { Rng } from "./rng"

export const RUNNING_STYLES = ["front-runner", "stalker", "closer"] as const
export const STAMINAS = ["sprinter", "all-rounder", "stayer"] as const
export const GOINGS = ["firm", "good", "soft", "heavy"] as const
export const DISTANCES = ["sprint", "mile", "marathon"] as const

export type RunningStyle = (typeof RUNNING_STYLES)[number]
export type Stamina = (typeof STAMINAS)[number]
export type Going = (typeof GOINGS)[number]
export type Distance = (typeof DISTANCES)[number]
export type Conditions = { going: Going; distance: Distance }

// What every Player can read on the card
export type VisibleStats = { runningStyle: RunningStyle; stamina: Stamina; preferredGoing: Going }

// A member of tonight's Stable. ability and consistency are hidden: they are
// stored server-side only and never sent to a client.
export type StableHorseStats = VisibleStats & {
  id: string
  name: string
  ability: number // 0..1
  consistency: number // 0.75..1.25, how much luck swings this horse
}

export const TUNING = {
  luck: 0.85, // spread of race-day luck
  abilitySpread: 2.4, // how far apart the best and worst horses are
  going: 0.5, // effect of liking today's going
  distance: 0.35, // effect of stamina against today's distance
  bookieMissesGoing: 0.6, // share of the going effect the bookie ignores
  bookieMissesDistance: 0.6,
  bookieNoise: 0.06, // the bookie's random error about ability
  overround: 1.15, // bookie's margin: odds about 15% shorter than fair
}
export type Tuning = typeof TUNING

export const STABLE_SIZE = 16
export const FIELD_SIZE = 8

// Fractional odds the bookie can offer, shortest first: [display, decimal]
const LADDER: [string, number][] = [
  ["6/4", 2.5], ["7/4", 2.75], ["2/1", 3], ["9/4", 3.25], ["5/2", 3.5], ["11/4", 3.75], ["3/1", 4], ["7/2", 4.5],
  ["4/1", 5], ["9/2", 5.5], ["5/1", 6], ["11/2", 6.5], ["6/1", 7], ["13/2", 7.5], ["7/1", 8], ["8/1", 9], ["9/1", 10],
  ["10/1", 11], ["12/1", 13], ["14/1", 15], ["16/1", 17], ["20/1", 21], ["25/1", 26],
]

const pick = <T>(rand: Rng, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]
const gumbel = (rand: Rng) => -Math.log(-Math.log(rand() * 0.999998 + 0.000001))
const normal = (rand: Rng) => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand())

export function makeStableStats(rand: Rng, names: string[]): Omit<StableHorseStats, "id">[] {
  return names.map((name) => ({
    name,
    runningStyle: pick(rand, RUNNING_STYLES),
    stamina: pick(rand, STAMINAS),
    preferredGoing: pick(rand, GOINGS),
    ability: rand(),
    consistency: 0.75 + rand() * 0.5,
  }))
}

export function makeConditions(rand: Rng): Conditions {
  return { going: pick(rand, GOINGS), distance: pick(rand, DISTANCES) }
}

// +1 on its favourite going, down to -1.5 three steps away
export function goingFit(h: VisibleStats, c: Conditions) {
  const steps = Math.abs(GOINGS.indexOf(h.preferredGoing) - GOINGS.indexOf(c.going))
  return [1, 0, -1, -1.5][steps]
}

// Sprinters like sprints, stayers like marathons, all-rounders don't mind
export function distanceFit(h: VisibleStats, c: Conditions) {
  const table = [[1, 0, -1], [0, 0.5, 0], [-1, 0, 1]]
  return table[STAMINAS.indexOf(h.stamina)][DISTANCES.indexOf(c.distance)]
}

export function strength(h: StableHorseStats, c: Conditions, t: Tuning = TUNING) {
  return t.abilitySpread * h.ability + t.going * goingFit(h, c) + t.distance * distanceFit(h, c)
}

// Win chances implied by strengths, given Gumbel luck (exact for that noise)
export function winChances(strengths: number[], luck: number) {
  const max = Math.max(...strengths)
  const e = strengths.map((s) => Math.exp((s - max) / luck))
  const total = e.reduce((a, b) => a + b, 0)
  return e.map((v) => v / total)
}

function toLadder(decimal: number): { odds: string; decimalOdds: number } {
  let best = LADDER[0]
  for (const step of LADDER) if (Math.abs(step[1] - decimal) < Math.abs(best[1] - decimal)) best = step
  return { odds: best[0], decimalOdds: best[1] }
}

// The bookie sees ability (roughly) but underrates going and distance. That
// gap is the value a Player who reads the card can find.
export function priceField(field: StableHorseStats[], c: Conditions, rand: Rng, t: Tuning = TUNING) {
  const perceived = field.map((h) =>
    t.abilitySpread * (h.ability + normal(rand) * t.bookieNoise) +
    (1 - t.bookieMissesGoing) * t.going * goingFit(h, c) +
    (1 - t.bookieMissesDistance) * t.distance * distanceFit(h, c))
  return winChances(perceived, t.luck).map((p) => toLadder(1 / (p * t.overround)))
}

// Finish order, as horse ids from first to last
export function runRace(field: StableHorseStats[], c: Conditions, rand: Rng, t: Tuning = TUNING): string[] {
  return field
    .map((h) => ({ id: h.id, score: strength(h, c, t) + gumbel(rand) * t.luck * h.consistency }))
    .sort((a, b) => b.score - a.score)
    .map((p) => p.id)
}

// Eight runners, favouring horses that have run least tonight so everyone
// gets a turn and form builds up across the Stable
export function pickField<T extends { id: string }>(stable: T[], runs: Record<string, number>, rand: Rng): T[] {
  return stable
    .map((h) => ({ h, key: (runs[h.id] ?? 0) + rand() * 0.5 }))
    .sort((a, b) => a.key - b.key)
    .slice(0, FIELD_SIZE)
    .map(({ h }) => h)
}

