import { describe, expect, it } from "vitest"
import { settleEachWay, needsBailout, summariseRace, toPublicHorse, finalStandings, MIN_STAKE } from "./settlement"
import type { RaceSimulation } from "./types"

describe("each-way settlement", () => {
  // CONTEXT.md example: £50 each-way at 8/1 (decimal 9)
  it("winner pays win and place", () => {
    expect(settleEachWay(5000, 9, 1)).toEqual({ winPayout: 22500, placePayout: 7500 })
  })
  it("2nd and 3rd pay place only", () => {
    expect(settleEachWay(5000, 9, 2)).toEqual({ winPayout: 0, placePayout: 7500 })
    expect(settleEachWay(5000, 9, 3)).toEqual({ winPayout: 0, placePayout: 7500 })
  })
  it("4th and worse pay nothing", () => {
    expect(settleEachWay(5000, 9, 4)).toEqual({ winPayout: 0, placePayout: 0 })
    expect(settleEachWay(5000, 9, 0)).toEqual({ winPayout: 0, placePayout: 0 })
  })
})

describe("bailout", () => {
  it("tops up anyone who can't afford the minimum stake", () => {
    expect(needsBailout(0, true)).toBe(true)
    expect(needsBailout(500, true)).toBe(true)
    expect(needsBailout(MIN_STAKE, true)).toBe(false)
  })
  it("never when the Host turned it off", () => {
    expect(needsBailout(0, false)).toBe(false)
  })
})

it("public horses never include the finish position", () => {
  const pub = toPublicHorse({ id: "a", name: "A", colour: "#000", odds: "2/1", decimalOdds: 3, finishPosition: 1 })
  expect(pub).not.toHaveProperty("finishPosition")
})

it("summarises results, including passes", () => {
  const sim: RaceSimulation = {
    horses: [
      { id: "a", name: "Alpha", colour: "red", odds: "2/1", decimalOdds: 3, finishPosition: 2 },
      { id: "b", name: "Bravo", colour: "blue", odds: "5/1", decimalOdds: 6, finishPosition: 1 },
    ],
    finishOrder: ["b", "a"],
  }
  const { finishOrderHorses, results } = summariseRace(sim, [
    { gamePlayerId: "p1", playerName: "Rick", horseId: "a", stake: 2000, passed: false, winPayout: 0, placePayout: 1500 },
    { gamePlayerId: "p2", playerName: "Sam", horseId: "", stake: 0, passed: true, winPayout: 0, placePayout: 0 },
  ])
  expect(finishOrderHorses.map((h) => h.horseName)).toEqual(["Bravo", "Alpha"])
  expect(results[0]).toMatchObject({ horseName: "Alpha", finishPosition: 2, placePayout: 1500 })
  expect(results[1]).toMatchObject({ passed: true, finishPosition: 0 })
})

describe("final standings", () => {
  it("ranks by balance with one winner", () => {
    const s = finalStandings([
      { id: "a", name: "Ann", balance: 500 },
      { id: "b", name: "Bob", balance: 900 },
      { id: "c", name: "Cat", balance: 100 },
    ])
    expect(s.map((p) => [p.name, p.rank, p.winner])).toEqual([["Bob", 1, true], ["Ann", 2, false], ["Cat", 3, false]])
  })
  it("ties share a rank and both win", () => {
    const s = finalStandings([
      { id: "a", name: "Ann", balance: 900 },
      { id: "b", name: "Bob", balance: 900 },
      { id: "c", name: "Cat", balance: 100 },
    ])
    expect(s.map((p) => [p.rank, p.winner])).toEqual([[1, true], [1, true], [3, false]])
  })
})
