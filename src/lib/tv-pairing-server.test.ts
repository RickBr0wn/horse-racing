import { beforeEach, describe, expect, it, vi } from "vitest"
import { pairChannelFor } from "./tv-pairing-server"

describe("pairing channel names", () => {
  beforeEach(() => vi.stubEnv("AUTH_SECRET", "secret-one"))

  it("don't contain the code, so knowing a code doesn't say where to listen", () => {
    const name = pairChannelFor("KMTX")
    expect(name).toMatch(/^tv-pair-[0-9a-f]{32}$/)
    expect(name).not.toContain("KMTX")
  })

  it("are the same for the same code, so the Host's phone and the TV meet", () => {
    expect(pairChannelFor("KMTX")).toBe(pairChannelFor("KMTX"))
    expect(pairChannelFor("KMTX")).not.toBe(pairChannelFor("KMTY"))
  })

  it("depend on the server's secret, so they can't be worked out without it", () => {
    const withOne = pairChannelFor("KMTX")
    vi.stubEnv("AUTH_SECRET", "secret-two")
    expect(pairChannelFor("KMTX")).not.toBe(withOne)
  })
})
