"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { pusher } from "@/lib/pusher"
import { normalisePairCode } from "@/lib/tv-pairing"
import { pairChannelFor } from "@/lib/tv-pairing-server"
import { simulateStableRace, stableHistory } from "@/lib/race/simulate"
import { type StableHorseStats } from "@/lib/race/stable"
import { castStats, drawCast } from "@/lib/race/cast"
import { createRng } from "@/lib/race/rng"
import type { RaceSimulation } from "@/lib/race/types"
import { buildRacePlan, planInputFrom, raceDurationMs } from "@/lib/race/race-plan"
import {
  BAILOUT_AMOUNT, MIN_STAKE, finalStandings, needsBailout, settleEachWay, summariseRace, toPublicHorse, type SettledBet,
} from "@/lib/race/settlement"

// Every status change below is a conditional update ("only if it's still in
// state X"). If two taps arrive together, only one changes the row; the other
// sees count 0 and does nothing. Events go to the channel of the Game as stored
// in the database, never a code supplied by the browser.

async function getCurrentUser() {
  const session = await auth()
  if (!session?.user?.email) return null
  return prisma.user.findUnique({ where: { email: session.user.email } })
}

// Prisma's error code for a unique-constraint violation
function isDuplicate(err: unknown) {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "P2002"
}

const channel = (code: string) => `game-${code}`

export async function startGameAction(gameId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."

  const game = await prisma.game.findUnique({ where: { id: gameId } })
  if (!game) return "We can't find that Game."
  if (game.hostId !== user.id) return "Only the Host can start the Game."
  if (game.status !== "LOBBY") return "The Game has already started."

  const playerCount = await prisma.gamePlayer.count({ where: { gameId } })
  const minPlayers = process.env.NEXT_PUBLIC_SOLO_START === "true" ? 1 : 2
  if (playerCount < minPlayers) return "You need at least 2 Players to start."

  const started = await prisma.game.updateMany({ where: { id: gameId, status: "LOBBY" }, data: { status: "ACTIVE" } })
  if (started.count === 0) return null
  await pusher.trigger(channel(game.code), "game-started", { raceCount: game.raceCount })
  return null
}

// The Host typed the code a TV is showing at /tv: send that TV into the Game.
// Only the Host can, and only to a TV that's actually there, which Pusher
// tells us by whether anyone is listening on that code's channel. The channel
// name is secret (see tv-pairing-server.ts), so nobody else hears the Game code.
export async function connectTvAction(gameId: string, typed: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."
  const code = normalisePairCode(typed)
  if (!code) return "TV codes are 4 letters, like KMTX."

  const game = await prisma.game.findUnique({ where: { id: gameId } })
  if (!game) return "We can't find that Game."
  if (game.hostId !== user.id) return "Only the Host can connect a TV."

  const channelName = pairChannelFor(code)
  const info = await pusher.get({ path: `/channels/${channelName}`, params: {} }).catch(() => null)
  if (!info?.ok) {
    console.error("TV pairing: Pusher channel lookup failed", info?.status)
    return "We couldn't reach the TV just now. Try again in a moment."
  }
  const { occupied } = (await info.json()) as { occupied?: boolean }
  if (!occupied) return `No TV is showing ${code}. Check the letters on the TV.`

  await pusher.trigger(channelName, "paired", { gameCode: game.code })
  return null
}

export async function openBettingAction(gameId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."

  const game = await prisma.game.findUnique({ where: { id: gameId } })
  if (!game) return "We can't find that Game."
  if (game.hostId !== user.id) return "Only the Host can open betting."
  if (game.status !== "ACTIVE") return "This Game isn't running."

  const existingRaces = await prisma.race.findMany({ where: { gameId }, orderBy: { raceNumber: "asc" } })
  if (existingRaces.some((r) => r.status !== "COMPLETE")) return "A Race is already under way."
  const raceNumber = existingRaces.length + 1
  if (raceNumber > game.raceCount) return "All the Races have been run."

  const stable = await ensureStable(gameId)
  const simulation = simulateStableRace(stable, stableHistory(existingRaces))

  let raceId: string
  try {
    const created = await prisma.race.create({
      data: { gameId, raceNumber, horses: simulation as unknown as object, status: "BETTING_OPEN" },
    })
    raceId = created.id
  } catch (err) {
    if (isDuplicate(err)) return null // a second tap: the first one already opened this Race
    throw err
  }

  await pusher.trigger(channel(game.code), "betting-open", {
    race: { id: raceId, raceNumber, horses: simulation.horses.map(toPublicHorse), conditions: simulation.conditions ?? null },
  })
  return null
}

// Tonight's Stable: 16 of the fixed cast, created the first time betting
// opens. Two calls at once (a double tap, a retry) would each draw their own
// random 16, so the check and the insert run in one transaction behind a lock
// per Game: the second call waits, then finds the first call's Stable.
// Hidden stats stay here, server-side.
async function ensureStable(gameId: string): Promise<StableHorseStats[]> {
  const existing = await prisma.stableHorse.findMany({ where: { gameId } })
  if (existing.length > 0) return existing.map(toStats)
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${gameId}))`
    const already = await tx.stableHorse.findMany({ where: { gameId } })
    if (already.length > 0) return already.map(toStats)
    const rand = createRng(Math.floor(Math.random() * 2 ** 31))
    await tx.stableHorse.createMany({ data: castStats(rand, drawCast(rand)).map((h) => ({ gameId, ...h })) })
    return (await tx.stableHorse.findMany({ where: { gameId } })).map(toStats)
  }, SETTLE_TX)
}

function toStats(h: { id: string; name: string; runningStyle: string; stamina: string; preferredGoing: string; ability: number; consistency: number }): StableHorseStats {
  return {
    ...h,
    runningStyle: h.runningStyle as StableHorseStats["runningStyle"],
    stamina: h.stamina as StableHorseStats["stamina"],
    preferredGoing: h.preferredGoing as StableHorseStats["preferredGoing"],
  }
}

async function recordBet(
  raceId: string,
  bet: { horseId: string; stake: number; passed: boolean },
): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "That Race doesn't exist."
  if (race.status !== "BETTING_OPEN") return "Betting isn't open."

  const gamePlayer = await prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId: race.gameId, userId: user.id } },
  })
  if (!gamePlayer) return "You're not in this Game."

  if (!bet.passed) {
    const horse = (race.horses as unknown as RaceSimulation).horses.find((h) => h.id === bet.horseId)
    if (!horse) return "That horse isn't running in this Race."
    if (!Number.isInteger(bet.stake) || bet.stake < MIN_STAKE) return "The minimum Stake is £10."
    if (bet.stake > gamePlayer.balance) return "That's more than your Balance."
  }

  let createdId: string
  try {
    const created = await prisma.bet.create({ data: { raceId, gamePlayerId: gamePlayer.id, ...bet } })
    createdId = created.id
  } catch (err) {
    if (isDuplicate(err)) return bet.passed ? "You've already bet or passed on this Race." : "You've already placed a Bet."
    throw err
  }

  // Betting may have closed between our check and the insert: undo if so
  const after = await prisma.race.findUnique({ where: { id: raceId }, select: { status: true } })
  if (after?.status !== "BETTING_OPEN") {
    await prisma.bet.delete({ where: { id: createdId } })
    return "Too late: betting has closed."
  }

  await pusher.trigger(channel(race.game.code), "bet-placed", { gamePlayerId: gamePlayer.id })

  const totalPlayers = await prisma.gamePlayer.count({ where: { gameId: race.gameId } })
  const totalBets = await prisma.bet.count({ where: { raceId } })
  if (totalBets >= totalPlayers) await doCloseBetting(raceId, race.game.code)
  return null
}

export async function placeBetAction(raceId: string, horseId: string, stake: number) {
  return recordBet(raceId, { horseId, stake, passed: false })
}

export async function passBetAction(raceId: string) {
  return recordBet(raceId, { horseId: "", stake: 0, passed: true })
}

// Change a Bet (or turn a Pass into a Bet) while the Betting Window is open.
// The status filter makes the check and the change one database operation.
export async function changeBetAction(raceId: string, horseId: string, stake: number): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."
  const race = await prisma.race.findUnique({ where: { id: raceId } })
  if (!race) return "That Race doesn't exist."
  const gamePlayer = await prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId: race.gameId, userId: user.id } },
  })
  if (!gamePlayer) return "You're not in this Game."
  const horse = (race.horses as unknown as RaceSimulation).horses.find((h) => h.id === horseId)
  if (!horse) return "That horse isn't running in this Race."
  if (!Number.isInteger(stake) || stake < MIN_STAKE) return "The minimum Stake is £10."
  if (stake > gamePlayer.balance) return "That's more than your Balance."

  const changed = await prisma.bet.updateMany({
    where: { raceId, gamePlayerId: gamePlayer.id, race: { status: "BETTING_OPEN" } },
    data: { horseId, stake, passed: false },
  })
  return changed.count === 0 ? "Too late: betting has closed." : null
}

// Withdraw a Bet or Pass. The Player's tick disappears and they can act again.
export async function cancelBetAction(raceId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."
  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "That Race doesn't exist."
  const gamePlayer = await prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId: race.gameId, userId: user.id } },
  })
  if (!gamePlayer) return "You're not in this Game."

  const removed = await prisma.bet.deleteMany({
    where: { raceId, gamePlayerId: gamePlayer.id, race: { status: "BETTING_OPEN" } },
  })
  if (removed.count === 0) return "Too late: betting has closed."
  await pusher.trigger(channel(race.game.code), "bet-cancelled", { gamePlayerId: gamePlayer.id })
  return null
}

export async function closeBettingAction(raceId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "That Race doesn't exist."
  if (race.game.hostId !== user.id) return "Only the Host can close betting."
  if (race.status !== "BETTING_OPEN") return "Betting isn't open."

  await doCloseBetting(raceId, race.game.code)
  return null
}

export async function startRaceAction(raceId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "That Race doesn't exist."
  if (race.game.hostId !== user.id) return "Only the Host can start the Race."

  const started = await prisma.race.updateMany({
    where: { id: raceId, status: "BETTING_CLOSED" },
    data: { status: "RACING", startedAt: new Date() },
  })
  if (started.count === 0) return race.status === "RACING" ? null : "Betting must be closed first."

  // Three small values; every screen rebuilds the identical race from them.
  // Betting is closed by now, so revealing the finish order here is allowed.
  const simulation = race.horses as unknown as RaceSimulation
  await pusher.trigger(channel(race.game.code), "race-started", { plan: planInputFrom(simulation) })
  return null
}

// Called by every phone when its animation ends; only the first call settles.
// Returns "not-yet" if the server's clock says the Race is still running.
export async function completeRaceAction(raceId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."

  const check = await prisma.race.findUnique({ where: { id: raceId }, select: { gameId: true } })
  if (!check) return "That Race doesn't exist."
  const member = await prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId: check.gameId, userId: user.id } },
  })
  if (!member) return "You're not in this Game."
  // Same clock check as the TV: a screen can't settle a Race before it's run
  return (await finishRaceAction(raceId)) === "not-yet" ? "not-yet" : null
}

// How long to allow for a Race whose plan can't be rebuilt (bad or old data)
const FALLBACK_RACE_MS = 60_000
// Screens' animations run a frame or two differently from the server's sum
const FINISH_TOLERANCE_MS = 1500

function raceLengthMs(horses: unknown) {
  try {
    return raceDurationMs(buildRacePlan(planInputFrom(horses as RaceSimulation)))
  } catch {
    return FALLBACK_RACE_MS
  }
}

// Settle a Race once it has had time to run, for screens without a sign-in
// (the TV). Calling it early does nothing, so it's safe to leave open: it can
// only do what the clock already says should have happened.
export async function finishRaceAction(raceId: string): Promise<"done" | "not-yet"> {
  const race = await prisma.race.findUnique({ where: { id: raceId }, select: { status: true, startedAt: true, horses: true } })
  if (!race || race.status !== "RACING") return "done"
  if (!race.startedAt) return "not-yet"
  if (Date.now() < race.startedAt.getTime() + raceLengthMs(race.horses) - FINISH_TOLERANCE_MS) return "not-yet"
  // "busy": another screen is settling it right now. Come back shortly: if
  // that attempt rolls back, this caller is the one who finishes it.
  return (await settleRace(raceId)) === "busy" ? "not-yet" : "done"
}

// Settlement makes a few dozen small writes over Neon's WebSocket; Prisma's
// 5 second default is tight on a slow night, so allow more before giving up.
const SETTLE_TX = { maxWait: 10_000, timeout: 20_000 }

// Pay out a Race exactly once, apply Bailouts, end the Game after the last
// Race, and tell every screen. Every write happens in one transaction: if any
// of them fails, none of them stick and the Race stays RACING, so the next
// screen to finish simply tries again. A lock on the Race row decides who
// settles. A second caller doesn't wait for it (that would hold a pooled
// connection per phone): SKIP LOCKED hands it nothing straight away, and it
// reports "busy".
async function settleRace(raceId: string): Promise<"settled" | "busy" | "already"> {
  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Race" WHERE id = ${raceId} AND status = 'RACING' FOR UPDATE SKIP LOCKED`
    if (claimed.length === 0) return null

    const updated = await tx.race.updateMany({
      where: { id: raceId, status: "RACING" },
      data: { status: "COMPLETE", completedAt: new Date() },
    })
    if (updated.count === 0) return null

    const race = await tx.race.findUnique({
      where: { id: raceId },
      include: { game: { include: { players: true } }, bets: { include: { player: { include: { user: true } } } } },
    })
    if (!race) return null

    const simulation = race.horses as unknown as RaceSimulation
    const balances: Record<string, number> = Object.fromEntries(race.game.players.map((p) => [p.id, p.balance]))
    const settled: SettledBet[] = []

    for (const bet of race.bets) {
      let winPayout = 0
      let placePayout = 0
      if (!bet.passed) {
        const horse = simulation.horses.find((h) => h.id === bet.horseId)
        const position = simulation.finishOrder.indexOf(bet.horseId) + 1
        if (horse) ({ winPayout, placePayout } = settleEachWay(bet.stake, horse.decimalOdds, position))
        balances[bet.gamePlayerId] += winPayout + placePayout - bet.stake
        await tx.bet.update({ where: { id: bet.id }, data: { winPayout, placePayout, settled: true } })
      }
      settled.push({
        gamePlayerId: bet.gamePlayerId, playerName: bet.player.user.name, horseId: bet.horseId,
        stake: bet.stake, passed: bet.passed, winPayout, placePayout,
      })
    }

    // Bailout for anyone who can no longer afford the minimum Stake, bettor or not
    const bailedOut: string[] = []
    for (const [id, balance] of Object.entries(balances)) {
      if (needsBailout(balance, race.game.bailoutEnabled)) {
        balances[id] = balance + BAILOUT_AMOUNT
        bailedOut.push(id)
      }
    }

    // One after another: a transaction runs on a single connection anyway
    for (const p of race.game.players) {
      if (balances[p.id] !== p.balance) {
        await tx.gamePlayer.update({ where: { id: p.id }, data: { balance: balances[p.id] } })
      }
    }

    // After the final Race the Game is over; the Host reveals the winner next
    const gameComplete = race.raceNumber >= race.game.raceCount
    if (gameComplete) {
      await tx.game.updateMany({ where: { id: race.gameId, status: "ACTIVE" }, data: { status: "COMPLETE" } })
    }

    return {
      code: race.game.code,
      payload: { ...summariseRace(simulation, settled), updatedBalances: balances, bailedOut, gameComplete },
    }
  }, SETTLE_TX)

  if (!result) {
    // Nothing claimed: either it's settled already, or someone holds the lock
    const now = await prisma.race.findUnique({ where: { id: raceId }, select: { status: true } })
    return now?.status === "RACING" ? "busy" : "already"
  }

  // Only after the commit: screens must never hear about a payout that rolled back
  await pusher.trigger(channel(result.code), "race-completed", result.payload)
  return "settled"
}

// Returns the Game, or an error message for the Host to see
async function hostOfCompleteGame(gameId: string) {
  const user = await getCurrentUser()
  if (!user) return "Sign in first."
  const game = await prisma.game.findUnique({ where: { id: gameId }, include: { players: { include: { user: true } } } })
  if (!game) return "We can't find that Game."
  if (game.hostId !== user.id) return "Only the Host can do that."
  if (game.status !== "COMPLETE") return "The Game isn't over yet."
  return game
}

// Host's big moment: every screen shows the winner, with confetti
export async function revealWinnerAction(gameId: string): Promise<string | null> {
  const game = await hostOfCompleteGame(gameId)
  if (typeof game === "string") return game
  // Recorded so a screen that refreshes later goes to the standings, not back
  // to waiting. Only the first reveal's time is kept.
  await prisma.game.updateMany({ where: { id: gameId, winnerRevealedAt: null }, data: { winnerRevealedAt: new Date() } })
  await pusher.trigger(channel(game.code), "winner-revealed", {
    standings: finalStandings(game.players.map((p) => ({ id: p.id, name: p.user.name, balance: p.balance }))),
  })
  return null
}

// Host dismisses the winner screen: everyone moves to the final standings
export async function showStandingsAction(gameId: string): Promise<string | null> {
  const game = await hostOfCompleteGame(gameId)
  if (typeof game === "string") return game
  await pusher.trigger(channel(game.code), "final-standings", {
    standings: finalStandings(game.players.map((p) => ({ id: p.id, name: p.user.name, balance: p.balance }))),
  })
  return null
}

async function doCloseBetting(raceId: string, code: string) {
  const closed = await prisma.race.updateMany({
    where: { id: raceId, status: "BETTING_OPEN" },
    data: { status: "BETTING_CLOSED" },
  })
  if (closed.count === 0) return // already closed by another request

  const race = await prisma.race.findUnique({
    where: { id: raceId },
    include: { bets: { include: { player: { include: { user: true } } } } },
  })
  if (!race) return

  const simulation = race.horses as unknown as RaceSimulation
  const betSummaries = race.bets.map((bet) => {
    const horse = simulation.horses.find((h) => h.id === bet.horseId)
    return {
      gamePlayerId: bet.gamePlayerId,
      playerName: bet.player.user.name,
      horseId: bet.horseId,
      horseName: horse?.name ?? "",
      horseOdds: horse?.odds ?? "",
      stake: bet.stake,
      passed: bet.passed,
    }
  })

  await pusher.trigger(channel(code), "betting-closed", { betSummaries })
}
