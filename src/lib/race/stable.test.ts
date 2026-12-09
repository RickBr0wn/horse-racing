import { describe, expect, it } from "vitest"
import { createRng } from "./rng"
import { castStats, drawCast } from "./cast"
import { SCRIPTS, pickScriptFor } from "./scripts"
import { simulateStableRace, stableHistory } from "./simulate"
import { toPublicHorse, settleEachWay } from "./settlement"
import { buildRacePlan, planInputFrom } from "./race-plan"
import { describeHorse } from "./card"
import {
  TUNING, distanceFit, goingFit, winChances, type StableHorseStats,
} from "./stable"

function stableFrom(seed: number): StableHorseStats[] {
  const rand = createRng(seed)
  return castStats(rand, drawCast(rand)).map((h, i) => ({ id: `s${i}`, ...h }))
}

// Play many nights of 6 Races. One Player reads the card the way the
// prototype's "sharp reader" does; one picks at random.
function playNights(nights: number) {
  const rand = createRng(99)
  let races = 0, favWins = 0, longshotWins = 0, goingLoverWins = 0
  const returned = { sharp: 0, random: 0, favourite: 0 }
  let sharpNightWins = 0
  for (let n = 0; n < nights; n++) {
    const stable = stableFrom(n + 1)
    const byId = Object.fromEntries(stable.map((h) => [h.id, h]))
    const done: { status: string; horses: unknown }[] = []
    const balance = { sharp: 0, random: 0 }
    for (let r = 0; r < 6; r++) {
      const sim = simulateStableRace(stable, stableHistory(done), n * 10 + r + 1)
      const c = sim.conditions!
      races++
      const winner = sim.horses.find((h) => h.finishPosition === 1)!
      const fav = sim.horses.reduce((a, b) => (b.decimalOdds < a.decimalOdds ? b : a))
      if (winner.id === fav.id) favWins++
      if (winner.decimalOdds >= 11) longshotWins++
      if (winner.preferredGoing === c.going) goingLoverWins++

      // Sharp: start from the odds, add back what the bookie underrates
      const adjusted = sim.horses.map((h) => {
        const s = byId[h.stableHorseId!]
        return TUNING.luck * Math.log(1 / h.decimalOdds) +
          TUNING.bookieMissesGoing * TUNING.going * goingFit(s, c) +
          TUNING.bookieMissesDistance * TUNING.distance * distanceFit(s, c)
      })
      const p = winChances(adjusted, TUNING.luck)
      const sharp = sim.horses[p.reduce((bi, pi, i) => (pi * sim.horses[i].decimalOdds > p[bi] * sim.horses[bi].decimalOdds ? i : bi), 0)]
      const random = sim.horses[Math.floor(rand() * sim.horses.length)]
      const favEw = settleEachWay(5000, fav.decimalOdds, fav.finishPosition!)
      returned.favourite += favEw.winPayout + favEw.placePayout
      for (const [who, h] of [["sharp", sharp], ["random", random]] as const) {
        const { winPayout, placePayout } = settleEachWay(5000, h.decimalOdds, h.finishPosition!)
        returned[who] += winPayout + placePayout
        balance[who] += winPayout + placePayout - 5000
      }
      done.push({ status: "COMPLETE", horses: sim })
    }
    if (balance.sharp > balance.random) sharpNightWins++
  }
  const staked = races * 5000
  return {
    favouriteWinRate: favWins / races,
    longshotWinRate: longshotWins / races,
    goingLoverWinRate: goingLoverWins / races,
    sharpReturn: returned.sharp / staked,
    randomReturn: returned.random / staked,
    favouriteReturn: returned.favourite / staked,
    sharpBeatsRandom: sharpNightWins / nights,
  }
}

describe("Stable balance (targets from the stable-stats prototype, preset B)", () => {
  const r = playNights(1500)

  it("favourites win about a third of Races, not most of them", () => {
    expect(r.favouriteWinRate).toBeGreaterThan(0.22)
    expect(r.favouriteWinRate).toBeLessThan(0.42)
  })

  it("outsiders still win: 10/1 or longer wins at least one Race in ten", () => {
    expect(r.longshotWinRate).toBeGreaterThan(0.1)
  })

  it("the going visibly matters (25% would mean it doesn't)", () => {
    expect(r.goingLoverWinRate).toBeGreaterThan(0.32)
  })

  it("blindly backing the favourite loses money: the bookie's margin reaches short prices too", () => {
    expect(r.favouriteReturn).toBeLessThan(1)
  })

  it("reading the card gives an edge, not a lock", () => {
    expect(r.sharpReturn).toBeGreaterThan(r.randomReturn + 0.15)
    expect(r.sharpBeatsRandom).toBeGreaterThan(0.55)
    expect(r.sharpBeatsRandom).toBeLessThan(0.85)
  })
})

describe("simulateStableRace", () => {
  const stable = stableFrom(5)

  it("is the same Race for the same seed (apart from per-Race runner ids)", () => {
    const a = simulateStableRace(stable, { runs: {}, form: {} }, 42)
    const b = simulateStableRace(stable, { runs: {}, form: {} }, 42)
    const names = (s: typeof a) => s.finishOrder.map((id) => s.horses.find((h) => h.id === id)!.name)
    expect(names(a)).toEqual(names(b))
    expect(a.conditions).toEqual(b.conditions)
    expect(a.horses.map((h) => h.odds)).toEqual(b.horses.map((h) => h.odds))
  })

  it("runs 8 horses with consistent finishing positions and odds within 1/2 to 25/1", () => {
    const sim = simulateStableRace(stable, { runs: {}, form: {} }, 7)
    expect(sim.horses).toHaveLength(8)
    sim.finishOrder.forEach((id, i) => expect(sim.horses.find((h) => h.id === id)!.finishPosition).toBe(i + 1))
    for (const h of sim.horses) {
      expect(h.decimalOdds).toBeGreaterThanOrEqual(1.5)
      expect(h.decimalOdds).toBeLessThanOrEqual(26)
    }
  })

  it("gives every horse a turn: over 6 Races of 8 from 16, everyone runs 3 times", () => {
    const done: { status: string; horses: unknown }[] = []
    for (let r = 0; r < 6; r++) done.push({ status: "COMPLETE", horses: simulateStableRace(stable, stableHistory(done), r + 1) })
    const { runs, form } = stableHistory(done)
    expect(Object.values(runs).sort()).toEqual(Array(16).fill(3))
    expect(Object.values(form).every((f) => f.length === 3)).toBe(true)
  })

  it("carries form from earlier Races onto the card", () => {
    const first = simulateStableRace(stable, { runs: {}, form: {} }, 1)
    const history = stableHistory([{ status: "COMPLETE", horses: first }])
    const second = simulateStableRace(stable, history, 2)
    for (const h of second.horses) expect(h.form).toEqual(history.form[h.stableHorseId!] ?? [])
  })

  it("never puts hidden stats on the Race or the public horse", () => {
    const sim = simulateStableRace(stable, { runs: {}, form: {} }, 3)
    const json = JSON.stringify(sim)
    expect(json).not.toContain("ability")
    expect(json).not.toContain("consistency")
    expect(Object.keys(toPublicHorse(sim.horses[0])).sort()).toEqual(
      ["colour", "decimalOdds", "form", "id", "name", "odds", "preferredGoing", "runningStyle", "stamina"],
    )
  })

  it("builds a valid race plan with style shaping", () => {
    const sim = simulateStableRace(stable, { runs: {}, form: {} }, 11)
    const input = planInputFrom(sim)
    expect(input.styles).toHaveLength(8)
    const plan = buildRacePlan(input)
    const crossed = [...sim.finishOrder].sort((a, b) => plan.finishTime[a] - plan.finishTime[b])
    expect(crossed).toEqual(sim.finishOrder)
  })
})

describe("pickScriptFor", () => {
  const count = (styles: string[], key: string) => {
    const rand = createRng(3)
    let n = 0
    for (let i = 0; i < 3000; i++) if (pickScriptFor(rand, styles).key === key) n++
    return n / 3000
  }
  const field = (winner: string) => [winner, "stalker", "stalker", "stalker", "stalker", "stalker", "stalker", "stalker"]

  it("closers win from behind far more often than front-runners do", () => {
    expect(count(field("closer"), "comeback")).toBeGreaterThan(3 * count(field("front-runner"), "comeback"))
  })

  it("front-runners lead all the way far more often than closers do", () => {
    expect(count(field("front-runner"), "wire-to-wire")).toBeGreaterThan(3 * count(field("closer"), "wire-to-wire"))
  })

  it("still uses every script", () => {
    const rand = createRng(8)
    const seen = new Set(Array.from({ length: 3000 }, () => pickScriptFor(rand, field("stalker")).key))
    expect(seen.size).toBe(SCRIPTS.length)
  })
})

describe("describeHorse", () => {
  it("says whether the going and distance suit today", () => {
    const card = describeHorse(
      { runningStyle: "closer", stamina: "stayer", preferredGoing: "soft", form: [3, 1] },
      { going: "soft", distance: "sprint" },
    )
    expect(card).toMatchObject({ style: "Comes from behind", goingFit: "suits", distanceFit: "against", form: "3-1" })
  })

  it("returns nothing for horses from before the Stable", () => {
    expect(describeHorse({}, null)).toBeNull()
  })
})
