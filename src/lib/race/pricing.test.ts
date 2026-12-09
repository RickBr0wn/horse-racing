// Odds pricing: how the bookie turns tonight's Field into fractional odds.
import { describe, expect, it } from "vitest"
import { createRng } from "./rng"
import { FIELD_SIZE, TUNING, priceField, winChances, type Conditions, type StableHorseStats } from "./stable"

const LADDER_DISPLAY = new Set([
  "1/2", "4/6", "4/5", "10/11", "11/10", "5/4", "6/4", "7/4", "2/1", "9/4", "5/2", "11/4", "3/1", "7/2", "4/1", "9/2", "5/1", "11/2", "6/1", "13/2",
  "7/1", "8/1", "9/1", "10/1", "12/1", "14/1", "16/1", "20/1", "25/1",
])

const GOOD_MILE: Conditions = { going: "good", distance: "mile" }

function horse(id: string, ability: number, extra: Partial<StableHorseStats> = {}): StableHorseStats {
  return {
    id, name: id, ability, consistency: 1,
    runningStyle: "stalker", stamina: "all-rounder", preferredGoing: "good",
    ...extra,
  }
}

const field = (abilities: number[]) => abilities.map((a, i) => horse(`h${i}`, a))

// What the decimal odds say each horse's chance is (before the bookie's margin)
const impliedTotal = (prices: { decimalOdds: number }[]) => prices.reduce((sum, p) => sum + 1 / p.decimalOdds, 0)

describe("priceField", () => {
  it("only ever offers odds from the ladder, with matching decimal odds", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const rand = createRng(seed)
      const abilities = Array.from({ length: FIELD_SIZE }, () => rand())
      for (const p of priceField(field(abilities), GOOD_MILE, rand)) {
        expect(LADDER_DISPLAY.has(p.odds)).toBe(true)
        const [num, den] = p.odds.split("/").map(Number)
        expect(p.decimalOdds).toBeCloseTo(num / den + 1, 10)
      }
    }
  })

  it("the strongest horse is never a longer price than the weakest", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const prices = priceField(field([0.95, 0.6, 0.5, 0.45, 0.4, 0.3, 0.2, 0.05]), GOOD_MILE, createRng(seed))
      expect(prices[0].decimalOdds).toBeLessThanOrEqual(prices[7].decimalOdds)
    }
  })

  it("an even Field averages the fair price less the bookie's margin", () => {
    // 8 equal runners: fair decimal 8.0, less a 15% margin is about 7.0 (6/1).
    // The bookie's noise moves single prices, so average over many Fields.
    let sum = 0, n = 0
    for (let seed = 1; seed <= 200; seed++) {
      for (const p of priceField(field(Array(FIELD_SIZE).fill(0.5)), GOOD_MILE, createRng(seed))) {
        sum += p.decimalOdds
        n++
      }
    }
    expect(sum / n).toBeGreaterThan(6.5)
    expect(sum / n).toBeLessThan(8)
  })

  it("the book is overround: the bookie keeps a margin across a typical Field", () => {
    // Ladder rounding moves individual prices, so check the average over many Fields
    let total = 0
    const fields = 200
    for (let seed = 1; seed <= fields; seed++) {
      const rand = createRng(seed)
      total += impliedTotal(priceField(field(Array.from({ length: FIELD_SIZE }, () => rand())), GOOD_MILE, rand))
    }
    expect(total / fields).toBeGreaterThan(1)
  })

  it("the bookie underrates the going, so a going-lover is priced longer than its true chance", () => {
    // Two equal horses, one loving today's heavy going. The bookie only sees part of that edge.
    const heavy: Conditions = { going: "heavy", distance: "mile" }
    const lover = horse("lover", 0.5, { preferredGoing: "heavy" })
    const hater = horse("hater", 0.5, { preferredGoing: "firm" })
    const rest = Array.from({ length: 6 }, (_, i) => horse(`r${i}`, 0.5, { preferredGoing: "soft" }))
    const runners = [lover, hater, ...rest]

    const s = (h: StableHorseStats) =>
      TUNING.abilitySpread * h.ability +
      TUNING.going * (h.preferredGoing === "heavy" ? 1 : h.preferredGoing === "firm" ? -1.5 : 0)
    const trueChance = winChances(runners.map(s), TUNING.luck)[0]

    // The chance the odds imply, with the bookie's margin taken back out (1/decimal
    // includes the margin, so it overstates the chance), averaged over many books
    const fairQuoted = (t: typeof TUNING) => {
      let sum = 0
      const trials = 200
      for (let seed = 1; seed <= trials; seed++) sum += 1 / priceField(runners, heavy, createRng(seed), t)[0].decimalOdds
      return sum / trials / t.overround
    }

    expect(fairQuoted(TUNING)).toBeLessThan(trueChance * 0.9)
    // Guard the guard: a bookie who sees the going in full prices it near its true chance
    expect(fairQuoted({ ...TUNING, bookieMissesGoing: 0 })).toBeGreaterThan(trueChance * 0.9)
  })
})
