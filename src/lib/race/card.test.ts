import { describe, expect, it } from "vitest"
import { describeHorse, formLine, tipFor, type Fit } from "./card"

describe("the tipster's line", () => {
  const fits: Fit[] = ["suits", "neutral", "against"]
  it("has something to say for every combination, with no em dashes", () => {
    for (const g of fits) for (const d of fits) {
      const tip = tipFor(g, d)
      expect(tip.length).toBeGreaterThan(5)
      expect(tip).not.toContain("—")
    }
  })
  it("calls out a horse the day suits on both counts, and one it's against on both", () => {
    expect(tipFor("suits", "suits")).toMatch(/one to watch/i)
    expect(tipFor("against", "against")).toMatch(/miracle/i)
  })
  it("mentions both sides when the ground and the trip disagree", () => {
    expect(tipFor("suits", "against")).toMatch(/ground.*trip/i)
    expect(tipFor("against", "suits")).toMatch(/trip.*ground/i)
  })
})

describe("card text", () => {
  it("reads the going and distance against today's conditions", () => {
    const card = describeHorse({ runningStyle: "closer", stamina: "stayer", preferredGoing: "soft", form: [3, 1] }, { going: "soft", distance: "sprint" })!
    expect(card).toMatchObject({ style: "Comes from behind", likes: "Likes soft", form: "3-1", goingFit: "suits", distanceFit: "against" })
  })
  it("has nothing for Races from before the Stable", () => {
    expect(describeHorse({}, null)).toBeNull()
    expect(formLine(undefined)).toBe("First run")
  })
})
