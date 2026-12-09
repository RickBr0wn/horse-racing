// What a fresh load (phone or TV) is allowed to see, by Race status.
// Finishing positions must not leave the server while betting is open.
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RaceSimulation } from "@/lib/race/types"

const db = vi.hoisted(() => ({ race: { findFirst: vi.fn() }, bet: { findMany: vi.fn() } }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))
const { loadRoomState, REVEAL_WINDOW_MS } = await import("./load")

const simulation: RaceSimulation = {
  horses: [
    { id: "a", name: "Alpha", colour: "red", odds: "8/1", decimalOdds: 9, finishPosition: 1 },
    { id: "b", name: "Bravo", colour: "blue", odds: "2/1", decimalOdds: 3, finishPosition: 2 },
    { id: "c", name: "Charlie", colour: "green", odds: "5/1", decimalOdds: 6, finishPosition: 3 },
  ],
  finishOrder: ["a", "b", "c"],
  script: "wire-to-wire",
  seed: 1,
}
const game = { id: "g1", players: [{ id: "gp-sam", balance: 10000 }, { id: "gp-host", balance: 9000 }] }
const bets = [
  { gamePlayerId: "gp-sam", horseId: "b", stake: 2000, passed: false, winPayout: null, placePayout: null, player: { user: { name: "Sam" } } },
  { gamePlayerId: "gp-host", horseId: "a", stake: 0, passed: true, winPayout: null, placePayout: null, player: { user: { name: "Hosty" } } },
]
const race = (status: string, completedMsAgo = 1000) => ({
  id: "r1", raceNumber: 2, status, horses: simulation, startedAt: new Date(Date.now() - 3000),
  completedAt: status === "COMPLETE" ? new Date(Date.now() - completedMsAgo) : null,
})

beforeEach(() => {
  db.race.findFirst.mockReset()
  db.bet.findMany.mockReset().mockResolvedValue(bets)
})

describe("loadRoomState", () => {
  it("is empty before the first Race", async () => {
    db.race.findFirst.mockResolvedValue(null)
    const s = await loadRoomState(game, null)
    expect(s.race).toBeNull()
    expect(s.bettedIds).toEqual([])
  })

  it("while betting is open: no finishing positions and no one else's picks", async () => {
    db.race.findFirst.mockResolvedValue(race("BETTING_OPEN"))
    const s = await loadRoomState(game, null)
    const text = JSON.stringify(s)
    expect(text).not.toContain("finishPosition")
    expect(text).not.toContain("finishOrder")
    expect(s.runningRace).toBeNull()
    expect(s.result).toBeNull()
    expect(s.betSummaries).toBeNull()
    expect(s.bettedIds).toEqual(["gp-sam", "gp-host"])
  })

  it("gives a Player their own Bet, and the TV (no Player) none", async () => {
    db.race.findFirst.mockResolvedValue(race("BETTING_OPEN"))
    expect((await loadRoomState(game, "gp-sam")).myBet).toEqual({ horseId: "b", stake: 2000, passed: false })
    expect((await loadRoomState(game, null)).myBet).toBeNull()
  })

  it("once betting closes: who backed what, still no result", async () => {
    db.race.findFirst.mockResolvedValue(race("BETTING_CLOSED"))
    const s = await loadRoomState(game, null)
    expect(s.betSummaries?.map((b) => [b.playerName, b.horseName, b.passed])).toEqual([["Sam", "Bravo", false], ["Hosty", "Alpha", true]])
    expect(JSON.stringify(s)).not.toContain("finishOrder")
    expect(s.runningRace).toBeNull()
  })

  it("mid-race: the plan to rejoin the animation, with time already run", async () => {
    db.race.findFirst.mockResolvedValue(race("RACING"))
    const s = await loadRoomState(game, null)
    expect(s.runningRace?.plan).toBeDefined()
    expect(s.runningRace!.elapsedMs).toBeGreaterThanOrEqual(3000)
  })

  it("after the Race: the result and current balances", async () => {
    db.race.findFirst.mockResolvedValue(race("COMPLETE"))
    const s = await loadRoomState(game, null)
    expect(s.result?.finishOrderHorses.map((h) => h.horseName)).toEqual(["Alpha", "Bravo", "Charlie"])
    expect(s.result?.updatedBalances).toEqual({ "gp-sam": 10000, "gp-host": 9000 })
  })

  it("just after a Race the winner may still be unrevealed; ten minutes on, it's settled history", async () => {
    db.race.findFirst.mockResolvedValue(race("COMPLETE", 60_000))
    expect((await loadRoomState(game, null)).revealPending).toBe(true)
    db.race.findFirst.mockResolvedValue(race("COMPLETE", REVEAL_WINDOW_MS + 1000))
    expect((await loadRoomState(game, null)).revealPending).toBe(false)
    db.race.findFirst.mockResolvedValue(race("BETTING_OPEN"))
    expect((await loadRoomState(game, null)).revealPending).toBe(false)
  })
})
