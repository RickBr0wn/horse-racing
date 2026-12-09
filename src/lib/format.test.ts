import { describe, expect, it } from "vitest"
import { formatMoney, spokenOdds } from "./format"

it("formats pence as pounds, sign first for losses", () => {
  expect(formatMoney(245000)).toBe("£2,450")
  expect(formatMoney(-2000)).toBe("-£20")
  expect(formatMoney(1050)).toBe("£10.50")
  expect(formatMoney(0)).toBe("£0")
})

describe("spokenOdds", () => {
  it("reads fractional odds the way a bookie says them", () => {
    expect(spokenOdds("8/1")).toBe("8 to 1")
    expect(spokenOdds("11/2")).toBe("11 to 2")
    expect(spokenOdds("1/1")).toBe("evens")
  })
  it("leaves anything else alone", () => {
    expect(spokenOdds("")).toBe("")
    expect(spokenOdds("SP")).toBe("SP")
  })
})
