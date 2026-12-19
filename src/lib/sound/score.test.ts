import { describe, expect, it } from "vitest"
import { buildRacePlan, advance, type RacePlanInput } from "@/lib/race/race-plan"
import { crowdExcitement, crowdMix, cuesBetween, hoofRate } from "./score"

const input: RacePlanInput = {
  finishOrder: ["a", "b", "c", "d", "e", "f", "g", "h"],
  script: "wire-to-wire",
  seed: 7,
}

// Walk the race in real time, like a screen does
function timeline(plan: ReturnType<typeof buildRacePlan>) {
  const ts: number[] = []
  let t = 0.0001
  while (t < plan.tEnd) {
    ts.push(t)
    t = advance(plan, t, 1 / 30)
  }
  return ts
}

describe("crowd excitement", () => {
  const plan = buildRacePlan(input)
  const ts = timeline(plan)

  it("is silent before the off and stays between 0 and 1", () => {
    expect(crowdExcitement(plan, 0)).toBe(0)
    for (const t of ts) {
      const x = crowdExcitement(plan, t)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(1)
    }
  })

  it("builds through the Race: the last furlong is louder than the first", () => {
    const early = ts.filter((t) => t < 0.15).map((t) => crowdExcitement(plan, t))
    const late = ts.filter((t) => t > 0.9 && t < 1).map((t) => crowdExcitement(plan, t))
    expect(Math.min(...late)).toBeGreaterThan(Math.max(...early))
  })

  it("is silent through the early part of the Race", () => {
    for (const t of ts.filter((t) => t < 0.4)) expect(crowdExcitement(plan, t)).toBe(0)
  })

  it("roars at the line, then fades to silence by the end of the run-on", () => {
    expect(crowdExcitement(plan, 1)).toBe(1)
    expect(crowdExcitement(plan, plan.tEnd)).toBe(0)
  })
})

describe("crowd mix", () => {
  it("is silent at zero excitement", () => {
    expect(crowdMix(0)).toEqual({ soft: 0, strong: 0 })
  })
  it("starts with soft cheering and hands over to strong cheering", () => {
    const building = crowdMix(0.3)
    expect(building.soft).toBeGreaterThan(0)
    expect(building.strong).toBe(0)
    const roar = crowdMix(1)
    expect(roar.strong).toBeGreaterThan(roar.soft)
  })
  it("gets louder overall as excitement rises", () => {
    let last = -1
    for (let x = 0; x <= 1; x += 0.05) {
      const { soft, strong } = crowdMix(x)
      expect(soft + strong).toBeGreaterThanOrEqual(last)
      last = soft + strong
    }
  })
})

describe("hoof rate", () => {
  const plan = buildRacePlan(input)
  it("is silent before the off and after the run-on", () => {
    expect(hoofRate(plan, 0)).toBe(0)
    expect(hoofRate(plan, plan.tEnd)).toBe(0)
  })
  it("gallops mid-race and slows down in slow motion", () => {
    const mid = hoofRate(plan, 0.5)
    expect(mid).toBeGreaterThan(1.5)
    const slow = timeline(plan).filter((t) => t > 0.95 && t < 1).map((t) => hoofRate(plan, t))
    expect(Math.min(...slow)).toBeLessThan(mid)
  })
})

describe("cues", () => {
  it("fires the off and the finish once, only when crossed", () => {
    expect(cuesBetween(0, 0.01)).toEqual(["off"])
    expect(cuesBetween(0.99, 1.01)).toEqual(["finish"])
    expect(cuesBetween(0.4, 0.5)).toEqual([])
    // Rejoining mid-Race: the first reading is already past the off
    expect(cuesBetween(0.5, 0.52)).toEqual([])
  })
})
