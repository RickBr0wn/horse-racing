import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { redirect, notFound } from "next/navigation"
import RaceRoom from "./components/RaceRoom"
import type { RaceSimulation } from "@/lib/race/types"
import { loadRoomState } from "./load"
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

  const room = await loadRoomState(game, gamePlayer.id)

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
      initialRace={room.race}
      initialBettedIds={room.bettedIds}
      initialBetSummaries={room.betSummaries}
      initialBettingHistory={initialBettingHistory}
      initialRunningRace={room.runningRace}
      initialResult={room.result}
      revealPending={room.revealPending}
      initialMyBet={room.myBet}
      initialGameComplete={game.status === "COMPLETE"}
    />
  )
}
