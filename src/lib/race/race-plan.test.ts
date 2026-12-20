import { describe, expect, it } from "vitest"
import {
  buildRacePlan, distanceAt, speedAt, stateAt, playbackRate, raceTimeAfter, COUNTDOWN_MS, RACE_SECONDS, type RacePlan,
} from "./race-plan"
import { SCRIPTS, pickScript } from "./scripts"
import { buildCommentary, yourHorseCommentary } from "./commentary"
import { createRng } from "./rng"

const ORDER = ["a", "b", "c", "d", "e", "f", "g", "h"]
const NAMES = Object.fromEntries(ORDER.map((id) => [id, `Horse ${id.toUpperCase()}`]))
const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 1)

const plan = (script: string, seed: number) => buildRacePlan({ finishOrder: ORDER, script, seed })
const rankAt = (p: RacePlan, id: string, t: number) => stateAt(p, t).find((h) => h.id === id)!.rank
const marginAtLine = (p: RacePlan, rank: number) =>
  distanceAt(p, p.finishOrder[rank - 1], 1) - distanceAt(p, p.finishOrder[rank], 1)

describe("every script, many seeds", () => {
  for (const script of SCRIPTS) {
    it(`${script.key}: horses finish in the planned order and never run backwards`, () => {
      for (const seed of SEEDS) {
        const p = plan(script.key, seed)

        // finish order respected, everyone finishes before the race ends
        for (let r = 1; r < ORDER.length; r++) {
          expect(p.finishTime[ORDER[r]]).toBeGreaterThan(p.finishTime[ORDER[r - 1]])
        }
        expect(p.finishTime[ORDER.at(-1)!]).toBeLessThan(p.tEnd)

        // when the winner hits the line, everyone else is behind, in order
        expect(distanceAt(p, ORDER[0], 1)).toBeCloseTo(1, 3)
        for (let r = 1; r < ORDER.length; r++) {
          expect(marginAtLine(p, r)).toBeGreaterThan(0)
        }

        // no horse stops dead mid-race (faders slow to a jog, about 30% pace, never a halt)
        for (const id of ORDER) {
          for (let t = 0.15; t < 1; t += 0.01) expect(speedAt(p, id, t)).toBeGreaterThan(0.25)
        }

        // no horse ever moves backwards
        for (const id of ORDER) {
          const s = p.samples[id]
          for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThanOrEqual(s[i - 1])
        }
      }
    })
  }
})

describe("scripts tell their story", () => {
  it("wire-to-wire: the winner leads at every stage", () => {
    for (const seed of SEEDS) {
      const p = plan("wire-to-wire", seed)
      for (const t of [0.3, 0.5, 0.7, 0.85, 0.95]) expect(rankAt(p, "a", t)).toBe(0)
    }
  })

  it("comeback: the winner is near the back at halfway", () => {
    for (const seed of SEEDS) expect(rankAt(plan("comeback", seed), "a", 0.5)).toBeGreaterThanOrEqual(5)
  })

  it("comeback-fails: the runner-up storms from the back but is beaten narrowly", () => {
    for (const seed of SEEDS) {
      const p = plan("comeback-fails", seed)
      expect(rankAt(p, "b", 0.5)).toBeGreaterThanOrEqual(5)
      expect(marginAtLine(p, 1)).toBeLessThan(0.01)
    }
  })

  it("leader-fades: a horse from the back half of the result leads at halfway", () => {
    for (const seed of SEEDS) {
      const p = plan("leader-fades", seed)
      const leader = stateAt(p, 0.5).find((h) => h.rank === 0)!.id
      expect(ORDER.indexOf(leader)).toBeGreaterThanOrEqual(4)
    }
  })

  it("caught-on-the-line: the runner-up leads with 10% to go", () => {
    for (const seed of SEEDS) expect(rankAt(plan("caught-on-the-line", seed), "b", 0.9)).toBe(0)
  })

  it("photo and blanket finishes are decided by a whisker", () => {
    for (const seed of SEEDS) {
      expect(marginAtLine(plan("photo-finish", seed), 1)).toBeLessThan(0.006)
      const blanket = plan("blanket-finish", seed)
      expect(marginAtLine(blanket, 1)).toBeLessThan(0.006)
      expect(marginAtLine(blanket, 2)).toBeLessThan(0.006)
    }
  })

  it("the same script plays out differently with a different seed", () => {
    const a = plan("comeback", 1)
    const b = plan("comeback", 2)
    expect(distanceAt(a, "a", 0.5)).not.toBeCloseTo(distanceAt(b, "a", 0.5), 4)
  })
})

describe("determinism (every screen must build the same race)", () => {
  it("same input gives identical positions and commentary", () => {
    const p1 = plan("duel", 42)
    const p2 = plan("duel", 42)
    for (const id of ORDER) expect(Array.from(p1.samples[id])).toEqual(Array.from(p2.samples[id]))
    expect(buildCommentary(p1, NAMES)).toEqual(buildCommentary(p2, NAMES))
  })

  it("an unknown script (older Races) falls back instead of crashing", () => {
    expect(() => plan("does-not-exist", 1)).not.toThrow()
  })
})

describe("timing", () => {
  it("runs at full speed early and slows right down near the line", () => {
    const p = plan("photo-finish", 3)
    expect(playbackRate(p, 0.5)).toBe(1)
    expect(playbackRate(p, 0.99)).toBeLessThan(0.45)
  })

  it("a late joiner lands at the right point in the race", () => {
    const p = plan("comeback", 5)
    expect(raceTimeAfter(p, COUNTDOWN_MS - 500)).toBe(0)
    // Halfway through the race at normal speed
    expect(raceTimeAfter(p, COUNTDOWN_MS + RACE_SECONDS * 500)).toBeCloseTo(0.5, 2)
    expect(raceTimeAfter(p, 120_000)).toBe(p.tEnd)
  })
})

describe("commentary", () => {
  it("starts at the off, stays in time order, and ends naming the winner", () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const lines = buildCommentary(plan("leader-fades", seed), NAMES)
      expect(lines[0].time).toBe(0)
      for (let i = 1; i < lines.length; i++) expect(lines[i].time).toBeGreaterThanOrEqual(lines[i - 1].time)
      expect(lines.at(-1)!.text.toUpperCase()).toContain("HORSE A")
      expect(lines.length).toBeGreaterThanOrEqual(4)
    }
  })

  it("tells you how your horse finished", () => {
    const p = plan("place-thief", 9)
    expect(yourHorseCommentary(p, "c", "Horse C").at(-1)!.text).toContain("places 3rd")
    expect(yourHorseCommentary(p, "h", "Horse H").at(-1)!.text).toContain("8th")
    expect(yourHorseCommentary(p, "nope", "Nobody")).toEqual([])
  })
})

it("the script pool draws every script", () => {
  const rand = createRng(1)
  const seen = new Set(Array.from({ length: 2000 }, () => pickScript(rand).key))
  expect(seen.size).toBe(SCRIPTS.length)
})

describe("raceDurationMs", () => {
  it("is when the replayed race clock reaches the end, countdown included", async () => {
    const { raceDurationMs } = await import("./race-plan")
    const p = plan("wire-to-wire", 7)
    const ms = raceDurationMs(p)
    expect(ms).toBeGreaterThan(COUNTDOWN_MS + 20_000)
    expect(raceTimeAfter(p, ms)).toBeCloseTo(p.tEnd, 6)
    expect(raceTimeAfter(p, ms - 1000)).toBeLessThan(p.tEnd)
  })
})

describe("distance and stamina", () => {
  const mixed = ["stayer", "all-rounder", "sprinter", "stayer", "all-rounder", "stayer", "sprinter", "sprinter"]
  const withStamina = (script: string, seed: number, distance: string, staminas = mixed) =>
    buildRacePlan({ finishOrder: ORDER, script, seed, distance, staminas })
  const avgRank = (make: (seed: number) => RacePlan, id: string, t: number) =>
    SEEDS.reduce((sum, seed) => sum + rankAt(make(seed), id, t), 0) / SEEDS.length

  it("a sprint is shorter on screen than a mile, and a marathon longer", async () => {
    const { raceDurationMs } = await import("./race-plan")
    const secs = ["sprint", "mile", "marathon"].map((d) => raceDurationMs(withStamina("wire-to-wire", 7, d)) / 1000)
    expect(secs[0]).toBeGreaterThan(33)
    expect(secs[0]).toBeLessThan(43)
    expect(secs[1]).toBeGreaterThan(43)
    expect(secs[1]).toBeLessThan(53)
    expect(secs[2]).toBeGreaterThan(55)
    expect(secs[2]).toBeLessThan(65)
  })

  it("Races stored without a Distance run at the mile's length", async () => {
    const { raceDurationMs } = await import("./race-plan")
    expect(raceDurationMs(plan("wire-to-wire", 7))).toBe(raceDurationMs(withStamina("wire-to-wire", 7, "mile")))
  })

  it("a sprinter in a marathon runs well early, then tires", () => {
    // g finishes 7th. Running evenly it sits near the back throughout.
    const even = avgRank(
      (seed) => withStamina("wire-to-wire", seed, "marathon", mixed.map((s, i) => (i === 6 ? "all-rounder" : s))), "g", 0.45)
    const tiring = avgRank((seed) => withStamina("wire-to-wire", seed, "marathon"), "g", 0.45)
    expect(tiring).toBeLessThan(even - 1.5)
  })

  it("a stayer in a sprint is outpaced early", () => {
    // f finishes 6th
    const even = avgRank(
      (seed) => withStamina("wire-to-wire", seed, "sprint", mixed.map((s, i) => (i === 5 ? "all-rounder" : s))), "f", 0.3)
    const outpaced = avgRank((seed) => withStamina("wire-to-wire", seed, "sprint"), "f", 0.3)
    expect(outpaced).toBeGreaterThan(even + 0.5)
  })

  it("never changes the result, and no horse stops dead, on any script or Distance", () => {
    for (const script of SCRIPTS) {
      for (const distance of ["sprint", "mile", "marathon"]) {
        for (const seed of SEEDS.slice(0, 10)) {
          const p = withStamina(script.key, seed, distance)
          for (let r = 1; r < ORDER.length; r++) {
            expect(p.finishTime[ORDER[r]]).toBeGreaterThan(p.finishTime[ORDER[r - 1]])
          }
          for (const id of ORDER) {
            for (let t = 0.15; t < 1; t += 0.02) expect(speedAt(p, id, t)).toBeGreaterThan(0.25)
          }
        }
      }
    }
  })

  it("the commentator says when a sprinter has run out of stamina", () => {
    const said = SEEDS.flatMap((seed) => buildCommentary(withStamina("leader-fades", seed, "marathon"), NAMES).map((l) => l.text))
    expect(said.some((text) => /sprinter|stamina/.test(text))).toBe(true)
    expect(said.some((text) => text.includes("marathon"))).toBe(true)
  })
})

describe("planInputFrom", () => {
  it("carries each runner's stamina, by finishing rank, and today's Distance", async () => {
    const { planInputFrom } = await import("./race-plan")
    const input = planInputFrom({
      finishOrder: ["y", "x"],
      script: "wire-to-wire",
      seed: 1,
      horses: [{ id: "x", stamina: "stayer" }, { id: "y", stamina: "sprinter" }],
      conditions: { distance: "marathon" },
    })
    expect(input.staminas).toEqual(["sprinter", "stayer"])
    expect(input.distance).toBe("marathon")
  })
})
