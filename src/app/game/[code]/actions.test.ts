// Server action rules, with the database mocked at the Prisma boundary.
// Each test sets up only the Prisma calls its action makes.
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RaceSimulation } from "@/lib/race/types"
import { BAILOUT_AMOUNT } from "@/lib/race/settlement"
import { buildRacePlan, planInputFrom, raceDurationMs } from "@/lib/race/race-plan"

const db = vi.hoisted(() => {
  const model = () => ({
    findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), createMany: vi.fn(),
    update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(),
  })
  const models = { user: model(), game: model(), gamePlayer: model(), race: model(), bet: model(), stableHorse: model() }
  // An interactive transaction runs its callback with a client; here, the same mocks.
  // inTx lets tests check which writes happened inside it.
  const tx = { inTx: false, locked: false }
  // The row claim at the start of settlement (SELECT ... FOR UPDATE SKIP LOCKED)
  const $queryRaw = vi.fn()
  // The per-Game lock taken before creating a Stable
  const $executeRaw = vi.fn(async () => { tx.locked = tx.inTx; return 1 })
  const $transaction = vi.fn(async (fn: (client: typeof models & { $queryRaw: typeof $queryRaw; $executeRaw: typeof $executeRaw }) => Promise<unknown>) => {
    tx.inTx = true
    try {
      return await fn({ ...models, $queryRaw, $executeRaw })
    } finally {
      tx.inTx = false
    }
  })
  return { ...models, $transaction, $queryRaw, $executeRaw, tx }
})
const trigger = vi.hoisted(() => vi.fn())
const session = vi.hoisted(() => ({ current: { user: { email: "host@example.com" } } as unknown }))

vi.mock("@/lib/prisma", () => ({ prisma: db }))
// Pusher's channel info: is a TV listening on this pairing channel?
const channelInfo = vi.hoisted(() => vi.fn())
vi.mock("@/lib/pusher", () => ({ pusher: { trigger, get: channelInfo } }))
vi.mock("@/auth", () => ({ auth: async () => session.current }))

process.env.AUTH_SECRET ??= "test-secret"
const actions = await import("./actions")
const { pairChannelFor } = await import("@/lib/tv-pairing-server")

const HOST = { id: "u-host", email: "host@example.com" }
const SAM = { id: "u-sam", email: "sam@example.com" }

const simulation: RaceSimulation = {
  horses: [
    { id: "a", name: "Alpha", colour: "red", odds: "8/1", decimalOdds: 9, finishPosition: 1 },
    { id: "b", name: "Bravo", colour: "blue", odds: "2/1", decimalOdds: 3, finishPosition: 2 },
    { id: "c", name: "Charlie", colour: "green", odds: "5/1", decimalOdds: 6, finishPosition: 3 },
    { id: "d", name: "Delta", colour: "gold", odds: "10/1", decimalOdds: 11, finishPosition: 4 },
  ],
  finishOrder: ["a", "b", "c", "d"],
  script: "wire-to-wire",
  seed: 1,
}

const game = (over: Record<string, unknown> = {}) => ({
  id: "g1", code: "ABC123", hostId: HOST.id, status: "ACTIVE", raceCount: 6, bailoutEnabled: true, ...over,
})
const race = (over: Record<string, unknown> = {}) => ({
  id: "r1", gameId: "g1", raceNumber: 1, status: "BETTING_OPEN", horses: simulation, game: game(), ...over,
})

function signInAs(user: { id: string; email: string }) {
  session.current = { user: { email: user.email } }
  db.user.findUnique.mockResolvedValue(user)
}

const events = () => trigger.mock.calls.map((c) => c[1])
const payloadOf = (event: string) => trigger.mock.calls.find((c) => c[1] === event)?.[2]

beforeEach(() => {
  vi.clearAllMocks()
  for (const [name, model] of Object.entries(db)) {
    if (name === "$transaction" || name === "tx") continue
    if (name === "$queryRaw") { db.$queryRaw.mockReset(); continue }
    if (name === "$executeRaw") { db.$executeRaw.mockClear(); db.tx.locked = false; continue }
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset()
  }
  signInAs(SAM)
  db.gamePlayer.findUnique.mockResolvedValue({ id: "gp-sam", balance: 10000 })
})

describe("placing a Bet", () => {
  beforeEach(() => {
    db.race.findUnique.mockResolvedValue(race())
    db.bet.create.mockResolvedValue({ id: "bet1" })
    db.gamePlayer.count.mockResolvedValue(3)
    db.bet.count.mockResolvedValue(1)
  })

  it("rejects a Stake under £10", async () => {
    expect(await actions.placeBetAction("r1", "a", 999)).toBe("The minimum Stake is £10.")
    expect(db.bet.create).not.toHaveBeenCalled()
  })

  it("rejects fractional pence and a Stake above the Balance", async () => {
    expect(await actions.placeBetAction("r1", "a", 1000.5)).toBe("The minimum Stake is £10.")
    expect(await actions.placeBetAction("r1", "a", 10001)).toBe("That's more than your Balance.")
  })

  it("rejects a horse not in the Field", async () => {
    expect(await actions.placeBetAction("r1", "zzz", 1000)).toBe("That horse isn't running in this Race.")
  })

  it("rejects a Bet once the Betting Window has closed", async () => {
    db.race.findUnique.mockResolvedValue(race({ status: "BETTING_CLOSED" }))
    expect(await actions.placeBetAction("r1", "a", 1000)).toBe("Betting isn't open.")
  })

  it("records a Bet and tells the room, without revealing the horse", async () => {
    db.race.findUnique.mockResolvedValueOnce(race()).mockResolvedValueOnce({ status: "BETTING_OPEN" })
    expect(await actions.placeBetAction("r1", "a", 2000)).toBeNull()
    expect(db.bet.create).toHaveBeenCalledWith({
      data: { raceId: "r1", gamePlayerId: "gp-sam", horseId: "a", stake: 2000, passed: false },
    })
    expect(payloadOf("bet-placed")).toEqual({ gamePlayerId: "gp-sam" })
    expect(events()).not.toContain("betting-closed")
  })

  it("a second Bet on the same Race is refused", async () => {
    db.bet.create.mockRejectedValue({ code: "P2002" })
    expect(await actions.placeBetAction("r1", "a", 1000)).toBe("You've already placed a Bet.")
  })

  it("undoes the Bet if betting closed between the check and the insert", async () => {
    db.race.findUnique.mockResolvedValueOnce(race()).mockResolvedValueOnce({ status: "BETTING_CLOSED" })
    expect(await actions.placeBetAction("r1", "a", 1000)).toBe("Too late: betting has closed.")
    expect(db.bet.delete).toHaveBeenCalledWith({ where: { id: "bet1" } })
    expect(events()).not.toContain("bet-placed")
  })

  it("the last Player to act closes betting automatically, still without finishing positions", async () => {
    db.race.findUnique
      .mockResolvedValueOnce(race())
      .mockResolvedValueOnce({ status: "BETTING_OPEN" })
      .mockResolvedValueOnce({ ...race(), bets: [] })
    db.bet.count.mockResolvedValue(3)
    db.race.updateMany.mockResolvedValue({ count: 1 })
    expect(await actions.passBetAction("r1")).toBeNull()
    expect(db.race.updateMany).toHaveBeenCalledWith({
      where: { id: "r1", status: "BETTING_OPEN" }, data: { status: "BETTING_CLOSED" },
    })
    expect(events()).toEqual(["bet-placed", "betting-closed"])
    expect(JSON.stringify(trigger.mock.calls)).not.toMatch(/finish/i)
  })

  it("a Pass skips the Stake checks", async () => {
    db.race.findUnique.mockResolvedValueOnce(race()).mockResolvedValueOnce({ status: "BETTING_OPEN" })
    db.gamePlayer.findUnique.mockResolvedValue({ id: "gp-sam", balance: 0 })
    expect(await actions.passBetAction("r1")).toBeNull()
    expect(db.bet.create.mock.calls[0][0].data).toMatchObject({ passed: true, stake: 0 })
  })
})

describe("changing a Bet", () => {
  beforeEach(() => db.race.findUnique.mockResolvedValue(race()))

  it("applies the same Stake rules as placing one", async () => {
    expect(await actions.changeBetAction("r1", "a", 500)).toBe("The minimum Stake is £10.")
    expect(await actions.changeBetAction("r1", "a", 20000)).toBe("That's more than your Balance.")
    expect(await actions.changeBetAction("r1", "nope", 1000)).toBe("That horse isn't running in this Race.")
    expect(db.bet.updateMany).not.toHaveBeenCalled()
  })

  it("only changes the Bet while the Betting Window is open, in one database operation", async () => {
    db.bet.updateMany.mockResolvedValue({ count: 1 })
    expect(await actions.changeBetAction("r1", "b", 3000)).toBeNull()
    expect(db.bet.updateMany).toHaveBeenCalledWith({
      where: { raceId: "r1", gamePlayerId: "gp-sam", race: { status: "BETTING_OPEN" } },
      data: { horseId: "b", stake: 3000, passed: false },
    })
  })

  it("reports that betting closed if the change lost the race", async () => {
    db.bet.updateMany.mockResolvedValue({ count: 0 })
    expect(await actions.changeBetAction("r1", "b", 3000)).toBe("Too late: betting has closed.")
  })

  it("refuses someone who isn't in the Game", async () => {
    db.gamePlayer.findUnique.mockResolvedValue(null)
    expect(await actions.changeBetAction("r1", "b", 3000)).toBe("You're not in this Game.")
  })
})

describe("cancelling a Bet", () => {
  beforeEach(() => db.race.findUnique.mockResolvedValue(race()))

  it("removes the Bet and tells the room", async () => {
    db.bet.deleteMany.mockResolvedValue({ count: 1 })
    expect(await actions.cancelBetAction("r1")).toBeNull()
    expect(db.bet.deleteMany).toHaveBeenCalledWith({
      where: { raceId: "r1", gamePlayerId: "gp-sam", race: { status: "BETTING_OPEN" } },
    })
    expect(payloadOf("bet-cancelled")).toEqual({ gamePlayerId: "gp-sam" })
  })

  it("can't cancel after betting closes", async () => {
    db.bet.deleteMany.mockResolvedValue({ count: 0 })
    expect(await actions.cancelBetAction("r1")).toBe("Too late: betting has closed.")
    expect(trigger).not.toHaveBeenCalled()
  })
})

describe("starting a Race", () => {
  beforeEach(() => signInAs(HOST))

  it("only the Host can start it", async () => {
    signInAs(SAM)
    db.race.findUnique.mockResolvedValue(race({ status: "BETTING_CLOSED" }))
    expect(await actions.startRaceAction("r1")).toBe("Only the Host can start the Race.")
  })

  it("needs betting closed first", async () => {
    db.race.findUnique.mockResolvedValue(race())
    db.race.updateMany.mockResolvedValue({ count: 0 })
    expect(await actions.startRaceAction("r1")).toBe("Betting must be closed first.")
    expect(trigger).not.toHaveBeenCalled()
  })

  it("sends the finish order for the first time at race-started", async () => {
    db.race.findUnique.mockResolvedValue(race({ status: "BETTING_CLOSED" }))
    db.race.updateMany.mockResolvedValue({ count: 1 })
    expect(await actions.startRaceAction("r1")).toBeNull()
    expect(payloadOf("race-started").plan.finishOrder).toEqual(["a", "b", "c", "d"])
  })
})

describe("completing a Race", () => {
  const players = [
    { id: "gp-sam", balance: 10000 },
    { id: "gp-ann", balance: 1000 },
    { id: "gp-joe", balance: 500 },
  ]
  const bet = (over: Record<string, unknown>) => ({
    id: "x", horseId: "", stake: 0, passed: false, player: { user: { name: "?" } }, ...over,
  })
  const settledRace = (over: Record<string, unknown> = {}, gameOver: Record<string, unknown> = {}) => ({
    ...race({ status: "COMPLETE" }),
    game: { ...game(gameOver), players },
    bets: [
      // £50 each-way on the 8/1 winner: win 225, place 75, Stake 50: +£250
      bet({ id: "b1", gamePlayerId: "gp-sam", horseId: "a", stake: 5000, player: { user: { name: "Sam" } } }),
      // £10 each-way on the 4th: loses the lot and drops below £10
      bet({ id: "b2", gamePlayerId: "gp-ann", horseId: "d", stake: 1000, player: { user: { name: "Ann" } } }),
      // Joe passed with £5 left
      bet({ id: "b3", gamePlayerId: "gp-joe", passed: true, player: { user: { name: "Joe" } } }),
    ],
    ...over,
  })

  function setUp(over: Record<string, unknown> = {}, gameOver: Record<string, unknown> = {}) {
    db.race.findUnique
      .mockResolvedValueOnce({ gameId: "g1" })
      .mockResolvedValueOnce({ status: "RACING", startedAt: new Date(Date.now() - 120_000), horses: simulation })
      .mockResolvedValueOnce(settledRace(over, gameOver))
    db.$queryRaw.mockResolvedValue([{ id: "r1" }])
    db.race.updateMany.mockResolvedValue({ count: 1 })
    db.game.updateMany.mockResolvedValue({ count: 1 })
  }

  it("settles each-way Bets and updates Balances", async () => {
    setUp()
    expect(await actions.completeRaceAction("r1")).toBeNull()
    expect(db.bet.update).toHaveBeenCalledWith({ where: { id: "b1" }, data: { winPayout: 22500, placePayout: 7500, settled: true } })
    expect(db.bet.update).toHaveBeenCalledWith({ where: { id: "b2" }, data: { winPayout: 0, placePayout: 0, settled: true } })
    expect(payloadOf("race-completed").updatedBalances["gp-sam"]).toBe(10000 + 30000 - 5000)
  })

  it("bails out everyone below the minimum Stake, including a Player who passed", async () => {
    setUp()
    await actions.completeRaceAction("r1")
    const payload = payloadOf("race-completed")
    expect(payload.bailedOut.sort()).toEqual(["gp-ann", "gp-joe"])
    expect(payload.updatedBalances["gp-ann"]).toBe(0 + BAILOUT_AMOUNT)
    expect(payload.updatedBalances["gp-joe"]).toBe(500 + BAILOUT_AMOUNT)
  })

  it("no Bailout when the Host turned it off", async () => {
    setUp({}, { bailoutEnabled: false })
    await actions.completeRaceAction("r1")
    const payload = payloadOf("race-completed")
    expect(payload.bailedOut).toEqual([])
    expect(payload.updatedBalances["gp-ann"]).toBe(0)
  })

  it("only the first screen to finish settles the Race", async () => {
    db.race.findUnique
      .mockResolvedValueOnce({ gameId: "g1" })
      .mockResolvedValueOnce({ status: "RACING", startedAt: new Date(Date.now() - 120_000), horses: simulation })
      .mockResolvedValueOnce({ status: "COMPLETE" })
    db.$queryRaw.mockResolvedValue([])
    expect(await actions.completeRaceAction("r1")).toBeNull()
    expect(db.race.updateMany).not.toHaveBeenCalled()
    expect(db.bet.update).not.toHaveBeenCalled()
    expect(trigger).not.toHaveBeenCalled()
  })

  it("a screen that arrives while another is settling is told to come back, not made to wait", async () => {
    db.race.findUnique
      .mockResolvedValueOnce({ gameId: "g1" })
      .mockResolvedValueOnce({ status: "RACING", startedAt: new Date(Date.now() - 120_000), horses: simulation })
      .mockResolvedValueOnce({ status: "RACING" })
    db.$queryRaw.mockResolvedValue([])
    // "not-yet" keeps it retrying: if the other attempt rolls back, this one finishes the job
    expect(await actions.completeRaceAction("r1")).toBe("not-yet")
    expect(db.bet.update).not.toHaveBeenCalled()
    expect(trigger).not.toHaveBeenCalled()
  })

  it("a Player can't settle a Race that's still running", async () => {
    db.race.findUnique
      .mockResolvedValueOnce({ gameId: "g1" })
      .mockResolvedValueOnce({ status: "RACING", startedAt: new Date(Date.now() - 2000), horses: simulation })
    expect(await actions.completeRaceAction("r1")).toBe("not-yet")
    expect(db.race.updateMany).not.toHaveBeenCalled()
    expect(trigger).not.toHaveBeenCalled()
  })

  it("someone outside the Game can't settle it", async () => {
    db.race.findUnique.mockResolvedValueOnce({ gameId: "g1" })
    db.gamePlayer.findUnique.mockResolvedValue(null)
    expect(await actions.completeRaceAction("r1")).toBe("You're not in this Game.")
  })

  it("the Game carries on after a Race that isn't the last", async () => {
    setUp({ raceNumber: 3 })
    await actions.completeRaceAction("r1")
    expect(db.game.updateMany).not.toHaveBeenCalled()
    expect(payloadOf("race-completed").gameComplete).toBe(false)
  })

  it("makes every settlement write inside one transaction", async () => {
    setUp({ raceNumber: 6 })
    const writes: [string, boolean][] = []
    const record = (name: string, result: unknown) => () => {
      writes.push([name, db.tx.inTx])
      return Promise.resolve(result)
    }
    db.race.updateMany.mockImplementation(record("race", { count: 1 }))
    db.bet.update.mockImplementation(record("bet", {}))
    db.gamePlayer.update.mockImplementation(record("balance", {}))
    db.game.updateMany.mockImplementation(record("game", { count: 1 }))
    trigger.mockImplementation(() => {
      writes.push(["pusher", db.tx.inTx])
      return Promise.resolve()
    })
    await actions.completeRaceAction("r1")
    expect(db.$transaction).toHaveBeenCalledTimes(1)
    expect(writes.map(([name]) => name)).toEqual(["race", "bet", "bet", "balance", "balance", "balance", "game", "pusher"])
    // Everything but the Pusher event is inside; the event waits for the commit
    expect(writes.filter(([, inTx]) => !inTx).map(([name]) => name)).toEqual(["pusher"])
  })

  it("a failure partway through tells no screen, so nothing half-paid is shown", async () => {
    setUp()
    db.bet.update.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("connection dropped"))
    await expect(actions.completeRaceAction("r1")).rejects.toThrow("connection dropped")
    expect(db.gamePlayer.update).not.toHaveBeenCalled()
    expect(trigger).not.toHaveBeenCalled()
  })

  it("the final Race ends the Game", async () => {
    setUp({ raceNumber: 6 })
    await actions.completeRaceAction("r1")
    expect(db.game.updateMany).toHaveBeenCalledWith({ where: { id: "g1", status: "ACTIVE" }, data: { status: "COMPLETE" } })
    expect(payloadOf("race-completed").gameComplete).toBe(true)
  })
})

describe("game end", () => {
  const finished = (over: Record<string, unknown> = {}) => ({
    ...game({ status: "COMPLETE" }),
    players: [
      { id: "gp-sam", balance: 9000, user: { name: "Sam" } },
      { id: "gp-ann", balance: 12000, user: { name: "Ann" } },
    ],
    ...over,
  })

  it("the Host reveals the winner with final standings", async () => {
    signInAs(HOST)
    db.game.findUnique.mockResolvedValue(finished())
    expect(await actions.revealWinnerAction("g1")).toBeNull()
    const { standings } = payloadOf("winner-revealed")
    expect(standings[0]).toMatchObject({ name: "Ann", rank: 1, winner: true })
    // Recorded once, so a later refresh goes to the standings instead of waiting
    expect(db.game.updateMany).toHaveBeenCalledWith({
      where: { id: "g1", winnerRevealedAt: null }, data: { winnerRevealedAt: expect.any(Date) },
    })
  })

  it("can't reveal a winner before the Game is over", async () => {
    signInAs(HOST)
    db.game.findUnique.mockResolvedValue(finished({ status: "ACTIVE" }))
    expect(await actions.revealWinnerAction("g1")).toBe("The Game isn't over yet.")
  })

  it("only the Host can reveal the winner or show standings", async () => {
    db.game.findUnique.mockResolvedValue(finished())
    expect(await actions.revealWinnerAction("g1")).toBe("Only the Host can do that.")
    expect(await actions.showStandingsAction("g1")).toBe("Only the Host can do that.")
    expect(trigger).not.toHaveBeenCalled()
  })

  it("no more betting once every Race has been run", async () => {
    signInAs(HOST)
    db.game.findUnique.mockResolvedValue(game({ raceCount: 2 }))
    db.race.findMany.mockResolvedValue([{ status: "COMPLETE" }, { status: "COMPLETE" }])
    expect(await actions.openBettingAction("g1")).toBe("All the Races have been run.")
  })
})

describe("opening betting", () => {
  beforeEach(() => signInAs(HOST))

  it("never sends finishing positions while the Betting Window is open", async () => {
    db.game.findUnique.mockResolvedValue(game())
    db.race.findMany.mockResolvedValue([])
    const stable = Array.from({ length: 16 }, (_, i) => ({
      id: `s${i}`, name: `Horse ${i}`, runningStyle: "stalker", stamina: "stayer", preferredGoing: "good",
      ability: i / 16, consistency: 1,
    }))
    db.stableHorse.findMany.mockResolvedValue(stable)
    db.race.create.mockResolvedValue({ id: "r1" })
    expect(await actions.openBettingAction("g1")).toBeNull()
    const sent = payloadOf("betting-open")
    expect(sent.race.horses).toHaveLength(8)
    expect(JSON.stringify(sent)).not.toMatch(/finishPosition|finishOrder|ability|consistency|seed|script/)
  })

  const STABLE = Array.from({ length: 16 }, (_, i) => ({
    id: `s${i}`, name: `Horse ${i}`, runningStyle: "stalker", stamina: "stayer", preferredGoing: "good",
    ability: i / 16, consistency: 1,
  }))

  it("creates tonight's Stable once, inside a transaction, behind a lock per Game", async () => {
    db.game.findUnique.mockResolvedValue(game())
    db.race.findMany.mockResolvedValue([])
    db.race.create.mockResolvedValue({ id: "r1" })
    // No Stable yet, then none after taking the lock, then the new one
    db.stableHorse.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValue(STABLE)
    let createdInLockedTx = false
    db.stableHorse.createMany.mockImplementation(async () => { createdInLockedTx = db.tx.inTx && db.tx.locked; return { count: 16 } })
    expect(await actions.openBettingAction("g1")).toBeNull()
    expect(db.stableHorse.createMany).toHaveBeenCalledTimes(1)
    expect(createdInLockedTx).toBe(true)
  })

  it("a second caller waiting on the lock uses the Stable the first one made", async () => {
    db.game.findUnique.mockResolvedValue(game())
    db.race.findMany.mockResolvedValue([])
    db.race.create.mockResolvedValue({ id: "r1" })
    // Saw no Stable at first, but by the time it holds the lock there is one
    db.stableHorse.findMany.mockResolvedValueOnce([]).mockResolvedValue(STABLE)
    expect(await actions.openBettingAction("g1")).toBeNull()
    expect(db.stableHorse.createMany).not.toHaveBeenCalled()
  })

  it("won't open a second Race while one is in progress", async () => {
    db.game.findUnique.mockResolvedValue(game())
    db.race.findMany.mockResolvedValue([{ status: "RACING" }])
    expect(await actions.openBettingAction("g1")).toBe("A Race is already under way.")
  })
})

describe("finishing a Race by the clock (the TV, no sign-in)", () => {
  const duration = raceDurationMs(buildRacePlan(planInputFrom(simulation)))
  const racing = (msAgo: number) => ({ status: "RACING", startedAt: new Date(Date.now() - msAgo), horses: simulation })

  beforeEach(() => {
    session.current = null
    db.$queryRaw.mockResolvedValue([{ id: "r1" }])
  })

  it("does nothing before the Race has had time to run", async () => {
    db.race.findUnique.mockResolvedValueOnce(racing(duration - 3000))
    expect(await actions.finishRaceAction("r1")).toBe("not-yet")
    expect(db.race.updateMany).not.toHaveBeenCalled()
    expect(trigger).not.toHaveBeenCalled()
  })

  it("settles once the Race is over, without anyone signed in", async () => {
    db.race.findUnique
      .mockResolvedValueOnce(racing(duration + 100))
      .mockResolvedValueOnce({ ...race({ status: "COMPLETE" }), game: { ...game(), players: [{ id: "gp-sam", balance: 10000 }] }, bets: [] })
    db.race.updateMany.mockResolvedValue({ count: 1 })
    expect(await actions.finishRaceAction("r1")).toBe("done")
    expect(db.race.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "r1", status: "RACING" } }))
    expect(events()).toContain("race-completed")
  })

  it("a Race with unreadable plan data still settles, after a fixed minute", async () => {
    db.race.findUnique.mockResolvedValueOnce({ status: "RACING", startedAt: new Date(Date.now() - 30_000), horses: {} })
    expect(await actions.finishRaceAction("r1")).toBe("not-yet")
    db.race.findUnique
      .mockResolvedValueOnce({ status: "RACING", startedAt: new Date(Date.now() - 61_000), horses: {} })
      .mockResolvedValueOnce({ ...race({ status: "COMPLETE" }), game: { ...game(), players: [] }, bets: [] })
    db.race.updateMany.mockResolvedValue({ count: 1 })
    expect(await actions.finishRaceAction("r1")).toBe("done")
  })

  it("is a no-op for a Race that's already settled", async () => {
    db.race.findUnique.mockResolvedValueOnce({ status: "COMPLETE", startedAt: new Date(0), horses: simulation })
    expect(await actions.finishRaceAction("r1")).toBe("done")
    expect(db.race.updateMany).not.toHaveBeenCalled()
  })
})

describe("connecting a TV", () => {
  const tvOn = (occupied: boolean) =>
    channelInfo.mockResolvedValue({ ok: true, json: async () => ({ occupied }) })

  beforeEach(() => {
    signInAs(HOST)
    db.game.findUnique.mockResolvedValue(game())
  })

  it("sends the TV showing that code into the Host's Game, on the code's secret channel", async () => {
    tvOn(true)
    const channelName = pairChannelFor("KMTX")
    expect(await actions.connectTvAction("g1", " km-tx ")).toBeNull()
    expect(channelInfo).toHaveBeenCalledWith({ path: `/channels/${channelName}`, params: {} })
    expect(trigger).toHaveBeenCalledWith(channelName, "paired", { gameCode: game().code })
  })

  it("says when Pusher can't be reached, rather than blaming the letters", async () => {
    channelInfo.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    expect(await actions.connectTvAction("g1", "KMTX")).toBe("We couldn't reach the TV just now. Try again in a moment.")
    channelInfo.mockRejectedValue(new Error("network down"))
    expect(await actions.connectTvAction("g1", "KMTX")).toBe("We couldn't reach the TV just now. Try again in a moment.")
    expect(trigger).not.toHaveBeenCalled()
  })

  it("only lets the Host do it", async () => {
    signInAs(SAM)
    tvOn(true)
    expect(await actions.connectTvAction("g1", "KMTX")).toBe("Only the Host can connect a TV.")
    expect(trigger).not.toHaveBeenCalled()
  })

  it("says so when the letters can't be a code", async () => {
    expect(await actions.connectTvAction("g1", "KM")).toBe("TV codes are 4 letters, like KMTX.")
    expect(trigger).not.toHaveBeenCalled()
  })

  it("says so when no TV is showing that code", async () => {
    tvOn(false)
    expect(await actions.connectTvAction("g1", "KMTX")).toBe("No TV is showing KMTX. Check the letters on the TV.")
    expect(trigger).not.toHaveBeenCalled()
  })
})
