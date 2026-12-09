import { expect, it } from "vitest"
import { textOn } from "./look"
import { LANE_COLOURS } from "./names"

it("saddle numbers are dark on light lane colours and white on dark ones", () => {
  expect(textOn("#ffffff")).toBe("#111827")
  expect(textOn("#f59e0b")).toBe("#111827") // amber
  expect(textOn("#3b82f6")).toBe("#ffffff") // blue
  expect(textOn("#111827")).toBe("#ffffff")
  for (const c of LANE_COLOURS) expect(["#111827", "#ffffff"]).toContain(textOn(c))
})
