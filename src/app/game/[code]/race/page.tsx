import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { redirect, notFound } from "next/navigation"
import RaceRoom from "./components/RaceRoom"
import type { RaceSimulation } from "@/lib/race/types"
import { planInputFrom, type RacePlanInput } from "@/lib/race/race-plan"
import { summariseRace, toPublicHorse, type PublicHorse } from "@/lib/race/settlement"
import type { Conditions } from "@/lib/race/stable"
import type { ResultData } from "./components/RaceRoom"
import type { BetHistoryEntry } from "./components/BettingHistory"

type Props = { params: Promise<{ code: string }> }

export default async function RacePage({ params }: Props) {
  const { code } = await params

  let session = null
  try { session = await auth() } catch { /* stale cookie */ }
  if (!session?.user?.email) redirect("/auth/login")

  const user = await prisma.user.findUnique({ where: { email: session!.user!.email! } })
  if (!user) redirect("/auth/login")

  const game = await prisma.game.findUnique({
    where: { code: code.toUpperCase() },
    include: { players: { include: { user: true } } },
  })
  if (!game) notFound()

  const gamePlayer = game.players.find((p) => p.userId === user.id)
  if (!gamePlayer) redirect(`/game/join?code=${code}`)

  if (game.status === "LOBBY") redirect(`/game/${code}`)

  const players = game.players.map((p) => ({
    id: p.id,
    userId: p.userId,
    name: p.user.name,
    balance: p.balance,
  }))

  // The latest Race, finished or not, so a refresh after a result shows that result
  const currentRace = await prisma.race.findFirst({
    where: { gameId: game.id },
    orderBy: { raceNumber: "desc" },
  })

  type BetSummary = {
    gamePlayerId: string
    playerName: string
    horseId: string
    horseName: string
    horseOdds: string
    stake: number
    passed: boolean
  }

  let initialRace: {
    id: string; raceNumber: number; status: string; horses: PublicHorse[]; conditions: Conditions | null
  } | null = null
  let initialBettedIds: string[] = []
  let initialBetSummaries: BetSummary[] | null = null
  let initialRunningRace: { plan: RacePlanInput; elapsedMs: number } | null = null
  let initialResult: ResultData | null = null
  let initialMyBet: { horseId: string; stake: number; passed: boolean } | null = null

  if (currentRace) {
    const simulation = currentRace.horses as unknown as RaceSimulation
    const publicHorses = simulation.horses.map(toPublicHorse)

    initialRace = {
      id: currentRace.id,
      raceNumber: currentRace.raceNumber,
      status: currentRace.status,
      horses: publicHorses,
      conditions: simulation.conditions ?? null,
    }

    // Refreshing mid-race rejoins the animation at the right moment
    if (currentRace.status === "RACING") {
      initialRunningRace = {
        plan: planInputFrom(simulation),
        elapsedMs: currentRace.startedAt ? new Date().getTime() - currentRace.startedAt.getTime() : 0,
      }
    }

    const bets = await prisma.bet.findMany({
      where: { raceId: currentRace.id },
      include: { player: { include: { user: true } } },
    })

    initialBettedIds = bets.map((b) => b.gamePlayerId)
    const mine = bets.find((b) => b.gamePlayerId === gamePlayer.id)
    if (mine) initialMyBet = { horseId: mine.horseId, stake: mine.stake, passed: mine.passed }

    if (currentRace.status !== "BETTING_OPEN") {
      initialBetSummaries = bets.map((bet) => {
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
      initialResult = {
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
  }

  const completedRaces = await prisma.race.findMany({
    where: { gameId: game.id, status: "COMPLETE" },
    include: { bets: { where: { gamePlayerId: gamePlayer.id } } },
    orderBy: { raceNumber: "asc" },
  })

  const initialBettingHistory: BetHistoryEntry[] = completedRaces.flatMap((race) => {
    const bet = race.bets[0]
    if (!bet) return []
    const simulation = race.horses as unknown as RaceSimulation
    const horse = simulation.horses.find((h) => h.id === bet.horseId)
    return [{
      raceNumber: race.raceNumber,
      horseName: horse?.name ?? "",
      horseColour: horse?.colour ?? "",
      odds: horse?.odds ?? "",
      stake: bet.stake,
      winPayout: bet.winPayout ?? 0,
      placePayout: bet.placePayout ?? 0,
      passed: bet.passed,
    }]
  })

  return (
    <RaceRoom
      game={{ id: game.id, code: game.code, raceCount: game.raceCount, hostId: game.hostId, startingMoney: game.startingMoney }}
      currentPlayer={{ id: gamePlayer.id, userId: gamePlayer.userId, name: user.name, balance: gamePlayer.balance }}
      players={players}
      isHost={game.hostId === user.id}
      initialRace={initialRace}
      initialBettedIds={initialBettedIds}
      initialBetSummaries={initialBetSummaries}
      initialBettingHistory={initialBettingHistory}
      initialRunningRace={initialRunningRace}
      initialResult={initialResult}
      initialMyBet={initialMyBet}
      initialGameComplete={game.status === "COMPLETE"}
    />
  )
}
