// The current Race as every screen should see it after a load or a refresh.
// Shared by the phone race page and the TV page, so both get the same
// allow-listed data: finishing positions only once the Race has started.
import { prisma } from "@/lib/prisma"
import type { RaceSimulation } from "@/lib/race/types"
import { planInputFrom, type RacePlanInput } from "@/lib/race/race-plan"
import { summariseRace, toPublicHorse, type PublicHorse } from "@/lib/race/settlement"
import type { Conditions } from "@/lib/race/stable"
import type { ResultData } from "./components/RaceRoom"

export type BetSummary = {
  gamePlayerId: string
  playerName: string
  horseId: string
  horseName: string
  horseOdds: string
  stake: number
  passed: boolean
}

export type RoomState = {
  race: { id: string; raceNumber: number; status: string; horses: PublicHorse[]; conditions: Conditions | null } | null
  bettedIds: string[]
  betSummaries: BetSummary[] | null
  runningRace: { plan: RacePlanInput; elapsedMs: number } | null
  result: ResultData | null
  myBet: { horseId: string; stake: number; passed: boolean } | null
  // The latest Race is finished and the Host hasn't revealed the winner yet:
  // after the last Race, screens show its result rather than the standings
  revealPending: boolean
}

export async function loadRoomState(
  game: { id: string; winnerRevealedAt: Date | null; players: { id: string; balance: number }[] },
  gamePlayerId: string | null,
): Promise<RoomState> {
  const state: RoomState = { race: null, bettedIds: [], betSummaries: null, runningRace: null, result: null, myBet: null, revealPending: false }

  // The latest Race, finished or not, so a refresh after a result shows that result
  const currentRace = await prisma.race.findFirst({ where: { gameId: game.id }, orderBy: { raceNumber: "desc" } })
  if (!currentRace) return state

  const simulation = currentRace.horses as unknown as RaceSimulation
  state.race = {
    id: currentRace.id,
    raceNumber: currentRace.raceNumber,
    status: currentRace.status,
    horses: simulation.horses.map(toPublicHorse),
    conditions: simulation.conditions ?? null,
  }

  // Refreshing mid-race rejoins the animation at the right moment
  if (currentRace.status === "RACING") {
    state.runningRace = {
      plan: planInputFrom(simulation),
      elapsedMs: currentRace.startedAt ? Date.now() - currentRace.startedAt.getTime() : 0,
    }
  }

  const bets = await prisma.bet.findMany({
    where: { raceId: currentRace.id },
    include: { player: { include: { user: true } } },
  })
  state.bettedIds = bets.map((b) => b.gamePlayerId)
  const mine = gamePlayerId ? bets.find((b) => b.gamePlayerId === gamePlayerId) : undefined
  if (mine) state.myBet = { horseId: mine.horseId, stake: mine.stake, passed: mine.passed }

  // Who backed what is only revealed once betting has closed
  if (currentRace.status !== "BETTING_OPEN") {
    state.betSummaries = bets.map((bet) => {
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
  }

  if (currentRace.status === "COMPLETE") {
    state.revealPending = game.winnerRevealedAt === null
    state.result = {
      ...summariseRace(simulation, bets.map((bet) => ({
        gamePlayerId: bet.gamePlayerId,
        playerName: bet.player.user.name,
        horseId: bet.horseId,
        stake: bet.stake,
        passed: bet.passed,
        winPayout: bet.winPayout ?? 0,
        placePayout: bet.placePayout ?? 0,
      }))),
      updatedBalances: Object.fromEntries(game.players.map((p) => [p.id, p.balance])),
      bailedOut: [],
    }
  }
  return state
}
