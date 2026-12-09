"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { pusher } from "@/lib/pusher"
import { simulateRace } from "@/lib/race/simulate"
import type { RaceSimulation } from "@/lib/race/types"
import { planInputFrom } from "@/lib/race/race-plan"
import {
  BAILOUT_AMOUNT, MIN_STAKE, needsBailout, settleEachWay, summariseRace, toPublicHorse, type SettledBet,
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
  if (!user) return "You must be signed in."

  const game = await prisma.game.findUnique({ where: { id: gameId } })
  if (!game) return "Game not found."
  if (game.hostId !== user.id) return "Only the host can start the game."
  if (game.status !== "LOBBY") return "Game has already started."

  const playerCount = await prisma.gamePlayer.count({ where: { gameId } })
  const minPlayers = process.env.NEXT_PUBLIC_SOLO_START === "true" ? 1 : 2
  if (playerCount < minPlayers) return "You need at least 2 players to start."

  const started = await prisma.game.updateMany({ where: { id: gameId, status: "LOBBY" }, data: { status: "ACTIVE" } })
  if (started.count === 0) return null
  await pusher.trigger(channel(game.code), "game-started", { raceCount: game.raceCount })
  return null
}

export async function openBettingAction(gameId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const game = await prisma.game.findUnique({ where: { id: gameId } })
  if (!game) return "Game not found."
  if (game.hostId !== user.id) return "Only the host can open betting."
  if (game.status !== "ACTIVE") return "Game is not active."

  const existingRaces = await prisma.race.findMany({ where: { gameId } })
  if (existingRaces.some((r) => r.status !== "COMPLETE")) return "A race is already in progress."
  const raceNumber = existingRaces.length + 1
  if (raceNumber > game.raceCount) return "All races have been run."

  const usedNames = existingRaces.flatMap((r) => (r.horses as unknown as RaceSimulation).horses.map((h) => h.name))
  const simulation = simulateRace(usedNames)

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
    race: { id: raceId, raceNumber, horses: simulation.horses.map(toPublicHorse) },
  })
  return null
}

async function recordBet(
  raceId: string,
  bet: { horseId: string; stake: number; passed: boolean },
): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "Race not found."
  if (race.status !== "BETTING_OPEN") return "Betting is not open."

  const gamePlayer = await prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId: race.gameId, userId: user.id } },
  })
  if (!gamePlayer) return "You are not in this game."

  if (!bet.passed) {
    const horse = (race.horses as unknown as RaceSimulation).horses.find((h) => h.id === bet.horseId)
    if (!horse) return "Invalid horse selection."
    if (!Number.isInteger(bet.stake) || bet.stake < MIN_STAKE) return "Minimum bet is £10."
    if (bet.stake > gamePlayer.balance) return "Insufficient balance."
  }

  let createdId: string
  try {
    const created = await prisma.bet.create({ data: { raceId, gamePlayerId: gamePlayer.id, ...bet } })
    createdId = created.id
  } catch (err) {
    if (isDuplicate(err)) return bet.passed ? "You have already acted on this race." : "You have already placed a bet."
    throw err
  }

  // Betting may have closed between our check and the insert: undo if so
  const after = await prisma.race.findUnique({ where: { id: raceId }, select: { status: true } })
  if (after?.status !== "BETTING_OPEN") {
    await prisma.bet.delete({ where: { id: createdId } })
    return "Betting has closed."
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

export async function closeBettingAction(raceId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "Race not found."
  if (race.game.hostId !== user.id) return "Only the host can close betting."
  if (race.status !== "BETTING_OPEN") return "Betting is not open."

  await doCloseBetting(raceId, race.game.code)
  return null
}

export async function startRaceAction(raceId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "Race not found."
  if (race.game.hostId !== user.id) return "Only the host can start the race."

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

// Called by every screen when its animation ends; only the first call settles.
export async function completeRaceAction(raceId: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const check = await prisma.race.findUnique({ where: { id: raceId }, select: { gameId: true } })
  if (!check) return "Race not found."
  const member = await prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId: check.gameId, userId: user.id } },
  })
  if (!member) return "You are not in this game."

  const updated = await prisma.race.updateMany({
    where: { id: raceId, status: "RACING" },
    data: { status: "COMPLETE", completedAt: new Date() },
  })
  if (updated.count === 0) return null

  const race = await prisma.race.findUnique({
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
      await prisma.bet.update({ where: { id: bet.id }, data: { winPayout, placePayout, settled: true } })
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

  await Promise.all(
    race.game.players
      .filter((p) => balances[p.id] !== p.balance)
      .map((p) => prisma.gamePlayer.update({ where: { id: p.id }, data: { balance: balances[p.id] } })),
  )

  await pusher.trigger(channel(race.game.code), "race-completed", {
    ...summariseRace(simulation, settled),
    updatedBalances: balances,
    bailedOut,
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
