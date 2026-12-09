import { describe, expect, it } from "vitest"
import { spokenForm } from "./voice"

describe("spokenForm", () => {
  it("lowercases shouted lines so voices don't spell them out", () => {
    expect(spokenForm("AND THEY'RE OFF!")).toBe("and they're off!")
  })
  it("leaves ordinary lines, names and all, alone", () => {
    expect(spokenForm("Halfway, and it's Iron Duke from Mulled Wine.")).toBe("Halfway, and it's Iron Duke from Mulled Wine.")
  })
  it("reads an ellipsis as a pause", () => {
    expect(spokenForm("Under starter's orders…")).toBe("Under starter's orders...")
  })
})
