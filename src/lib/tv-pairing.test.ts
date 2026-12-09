import { describe, expect, it } from "vitest"
import { PAIR_ALPHABET, PAIR_LENGTH, newPairCode, normalisePairCode } from "./tv-pairing"

describe("TV pairing codes", () => {
  it("are four letters, none of them easy to misread", () => {
    for (let i = 0; i < 200; i++) {
      const code = newPairCode()
      expect(code).toHaveLength(PAIR_LENGTH)
      expect([...code].every((c) => PAIR_ALPHABET.includes(c))).toBe(true)
      expect(code).not.toMatch(/[ILOQBGSZ0-9]/)
    }
  })

  it("accept what the Host types: lower case, spaces, a dash", () => {
    expect(normalisePairCode("kmtx")).toBe("KMTX")
    expect(normalisePairCode(" km tx ")).toBe("KMTX")
    expect(normalisePairCode("KM-TX")).toBe("KMTX")
  })

  it("refuse anything that can't be a code", () => {
    expect(normalisePairCode("KMT")).toBeNull()
    expect(normalisePairCode("KMTXA")).toBeNull()
    expect(normalisePairCode("KMTO")).toBeNull()
    expect(normalisePairCode("")).toBeNull()
  })
})
