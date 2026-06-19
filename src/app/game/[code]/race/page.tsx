import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { redirect, notFound } from "next/navigation"
import RaceRoom from "./components/RaceRoom"
import type { RaceSimulation } from "@/lib/race/types"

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

  const currentRace = await prisma.race.findFirst({
    where: { gameId: game.id, status: { not: "COMPLETE" } },
    orderBy: { raceNumber: "desc" },
  })

  type HorsePublic = { id: string; name: string; colour: string; odds: string; decimalOdds: number }
  type BetSummary = {
    gamePlayerId: string
    playerName: string
    horseId: string
    horseName: string
    horseOdds: string
    stake: number
    passed: boolean
  }

  let initialRace: { id: string; raceNumber: number; status: string; horses: HorsePublic[] } | null = null
  let initialBettedIds: string[] = []
  let initialBetSummaries: BetSummary[] | null = null

  if (currentRace) {
    const simulation = currentRace.horses as unknown as RaceSimulation
    const publicHorses: HorsePublic[] = simulation.horses.map(
      ({ finishPosition: _fp, ...rest }) => rest
    )

    initialRace = {
      id: currentRace.id,
      raceNumber: currentRace.raceNumber,
      status: currentRace.status,
      horses: publicHorses,
    }

    const bets = await prisma.bet.findMany({
      where: { raceId: currentRace.id },
      include: { player: { include: { user: true } } },
    })

    initialBettedIds = bets.map((b) => b.gamePlayerId)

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
  }

  return (
    <RaceRoom
      game={{ id: game.id, code: game.code, raceCount: game.raceCount, hostId: game.hostId }}
      currentPlayer={{ id: gamePlayer.id, userId: gamePlayer.userId, name: user.name, balance: gamePlayer.balance }}
      players={players}
      isHost={game.hostId === user.id}
      initialRace={initialRace}
      initialBettedIds={initialBettedIds}
      initialBetSummaries={initialBetSummaries}
    />
  )
}
