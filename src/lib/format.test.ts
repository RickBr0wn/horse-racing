import { expect, it } from "vitest"
import { formatMoney } from "./format"

it("formats pence as pounds, sign first for losses", () => {
  expect(formatMoney(245000)).toBe("£2,450")
  expect(formatMoney(-2000)).toBe("-£20")
  expect(formatMoney(1050)).toBe("£10.50")
  expect(formatMoney(0)).toBe("£0")
})
