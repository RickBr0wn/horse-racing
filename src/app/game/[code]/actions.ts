"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { pusher } from "@/lib/pusher"
import { simulateRace } from "@/lib/race/simulate"
import type { RaceSimulation } from "@/lib/race/types"
import { planInputFrom } from "@/lib/race/race-plan"

async function getCurrentUser() {
  const session = await auth()
  if (!session?.user?.email) return null
  return prisma.user.findUnique({ where: { email: session.user.email } })
}

export async function startGameAction(gameId: string, code: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const game = await prisma.game.findUnique({ where: { id: gameId } })
  if (!game) return "Game not found."
  if (game.hostId !== user.id) return "Only the host can start the game."
  if (game.status !== "LOBBY") return "Game has already started."

  const playerCount = await prisma.gamePlayer.count({ where: { gameId } })
  const minPlayers = process.env.NEXT_PUBLIC_SOLO_START === 'true' ? 1 : 2
  if (playerCount < minPlayers) return "You need at least 2 players to start."

  await prisma.game.update({ where: { id: gameId }, data: { status: "ACTIVE" } })
  await pusher.trigger(`game-${code}`, "game-started", { raceCount: game.raceCount })

  return null
}

export async function openBettingAction(gameId: string, code: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const game = await prisma.game.findUnique({ where: { id: gameId } })
  if (!game) return "Game not found."
  if (game.hostId !== user.id) return "Only the host can open betting."
  if (game.status !== "ACTIVE") return "Game is not active."

  const existingRaces = await prisma.race.findMany({ where: { gameId } })
  const raceNumber = existingRaces.length + 1
  if (raceNumber > game.raceCount) return "All races have been run."

  const usedNames = existingRaces.flatMap((r) => {
    const sim = r.horses as unknown as RaceSimulation
    return sim.horses.map((h) => h.name)
  })

  const simulation = simulateRace(usedNames)

  const newRace = await prisma.race.create({
    data: {
      gameId,
      raceNumber,
      horses: simulation as unknown as object,
      status: "BETTING_OPEN",
    },
  })

  const publicHorses = simulation.horses.map(({ finishPosition: _fp, ...rest }) => rest)
  await pusher.trigger(`game-${code}`, "betting-open", {
    race: { id: newRace.id, raceNumber, horses: publicHorses },
  })

  return null
}

export async function placeBetAction(
  raceId: string,
  horseId: string,
  stake: number,
  code: string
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

  const existing = await prisma.bet.findFirst({ where: { raceId, gamePlayerId: gamePlayer.id } })
  if (existing) return "You have already placed a bet."

  const simulation = race.horses as unknown as RaceSimulation
  const horse = simulation.horses.find((h) => h.id === horseId)
  if (!horse) return "Invalid horse selection."

  if (stake < 1000) return "Minimum bet is £10."
  if (stake > gamePlayer.balance) return "Insufficient balance."

  await prisma.bet.create({
    data: { raceId, gamePlayerId: gamePlayer.id, horseId, stake },
  })

  await pusher.trigger(`game-${code}`, "bet-placed", { gamePlayerId: gamePlayer.id })

  const totalPlayers = await prisma.gamePlayer.count({ where: { gameId: race.gameId } })
  const totalBets = await prisma.bet.count({ where: { raceId } })
  if (totalBets >= totalPlayers) {
    await doCloseBetting(raceId, code)
  }

  return null
}

export async function passBetAction(raceId: string, code: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "Race not found."
  if (race.status !== "BETTING_OPEN") return "Betting is not open."

  const gamePlayer = await prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId: race.gameId, userId: user.id } },
  })
  if (!gamePlayer) return "You are not in this game."

  const existing = await prisma.bet.findFirst({ where: { raceId, gamePlayerId: gamePlayer.id } })
  if (existing) return "You have already acted on this race."

  await prisma.bet.create({
    data: { raceId, gamePlayerId: gamePlayer.id, horseId: "", stake: 0, passed: true },
  })

  await pusher.trigger(`game-${code}`, "bet-placed", { gamePlayerId: gamePlayer.id })

  const totalPlayers = await prisma.gamePlayer.count({ where: { gameId: race.gameId } })
  const totalBets = await prisma.bet.count({ where: { raceId } })
  if (totalBets >= totalPlayers) {
    await doCloseBetting(raceId, code)
  }

  return null
}

export async function closeBettingAction(raceId: string, code: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "Race not found."
  if (race.game.hostId !== user.id) return "Only the host can close betting."
  if (race.status !== "BETTING_OPEN") return "Betting is not open."

  await doCloseBetting(raceId, code)
  return null
}

export async function startRaceAction(raceId: string, code: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  const race = await prisma.race.findUnique({ where: { id: raceId }, include: { game: true } })
  if (!race) return "Race not found."
  if (race.game.hostId !== user.id) return "Only the host can start the race."
  if (race.status !== "BETTING_CLOSED") return "Betting must be closed first."

  await prisma.race.update({ where: { id: raceId }, data: { status: "RACING", startedAt: new Date() } })

  // Three small values; every screen rebuilds the identical race from them.
  // Betting is closed by now, so revealing the finish order here is safe.
  const simulation = race.horses as unknown as RaceSimulation
  await pusher.trigger(`game-${code}`, "race-started", { plan: planInputFrom(simulation) })

  return null
}

export async function completeRaceAction(raceId: string, code: string): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return "You must be signed in."

  // Atomic guard: only one concurrent call proceeds
  const updated = await prisma.race.updateMany({
    where: { id: raceId, status: "RACING" },
    data: { status: "COMPLETE", completedAt: new Date() },
  })
  if (updated.count === 0) return null

  const race = await prisma.race.findUnique({
    where: { id: raceId },
    include: {
      game: true,
      bets: { include: { player: { include: { user: true } } } },
    },
  })
  if (!race) return null

  const simulation = race.horses as unknown as RaceSimulation
  const finishOrder = simulation.finishOrder

  type ResultSummary = {
    gamePlayerId: string; playerName: string; horseId: string; horseName: string
    finishPosition: number; stake: number; winPayout: number; placePayout: number; passed: boolean
  }

  const results: ResultSummary[] = []
  const balanceUpdates: { id: string; balance: number }[] = []

  for (const bet of race.bets) {
    if (bet.passed) {
      results.push({
        gamePlayerId: bet.gamePlayerId, playerName: bet.player.user.name,
        horseId: "", horseName: "", finishPosition: 0,
        stake: 0, winPayout: 0, placePayout: 0, passed: true,
      })
      continue
    }

    const horse = simulation.horses.find((h) => h.id === bet.horseId)
    if (!horse) continue

    const position = finishOrder.indexOf(bet.horseId) + 1
    const halfStake = Math.floor(bet.stake / 2)
    const placeDecimal = (horse.decimalOdds - 1) / 4 + 1

    let winPayout = 0
    let placePayout = 0

    if (position === 1) {
      winPayout = Math.round(halfStake * horse.decimalOdds)
      placePayout = Math.round(halfStake * placeDecimal)
    } else if (position <= 3) {
      placePayout = Math.round(halfStake * placeDecimal)
    }

    await prisma.bet.update({
      where: { id: bet.id },
      data: { winPayout, placePayout, settled: true },
    })

    let newBalance = bet.player.balance - bet.stake + winPayout + placePayout
    if (newBalance <= 0 && race.game.bailoutEnabled) newBalance += 5000

    balanceUpdates.push({ id: bet.gamePlayerId, balance: newBalance })
    results.push({
      gamePlayerId: bet.gamePlayerId, playerName: bet.player.user.name,
      horseId: bet.horseId, horseName: horse.name, finishPosition: position,
      stake: bet.stake, winPayout, placePayout, passed: false,
    })
  }

  await Promise.all(
    balanceUpdates.map(({ id, balance }) =>
      prisma.gamePlayer.update({ where: { id }, data: { balance } })
    )
  )

  const updatedBalances: Record<string, number> = Object.fromEntries(
    balanceUpdates.map(({ id, balance }) => [id, balance])
  )

  const finishOrderHorses = finishOrder.map((horseId, i) => {
    const horse = simulation.horses.find((h) => h.id === horseId)!
    return { position: i + 1, horseId, horseName: horse.name, colour: horse.colour }
  })

  await pusher.trigger(`game-${code}`, "race-completed", {
    finishOrderHorses,
    results,
    updatedBalances,
  })

  return null
}

async function doCloseBetting(raceId: string, code: string) {
  const race = await prisma.race.update({
    where: { id: raceId },
    data: { status: "BETTING_CLOSED" },
    include: {
      bets: { include: { player: { include: { user: true } } } },
    },
  })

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

  await pusher.trigger(`game-${code}`, "betting-closed", { betSummaries })
}
