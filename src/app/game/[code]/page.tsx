import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { redirect, notFound } from "next/navigation"
import LobbyPanel from "./components/LobbyPanel"

type Props = { params: Promise<{ code: string }> }

export default async function GamePage({ params }: Props) {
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

  const isPlayer = game.players.some((p) => p.userId === user.id)
  if (!isPlayer) redirect(`/game/join?code=${code}`)

  if (game.status === "ACTIVE" || game.status === "COMPLETE") {
    redirect(`/game/${code}/race`)
  }

  const players = game.players.map((p) => ({ id: p.id, userId: p.userId, name: p.user.name }))

  return (
    <LobbyPanel
      game={{
        id: game.id,
        code: game.code,
        raceCount: game.raceCount,
        startingMoney: game.startingMoney,
        bailoutEnabled: game.bailoutEnabled,
        hostId: game.hostId,
      }}
      initialPlayers={players}
      currentUserId={user.id}
      currentUserName={user.name}
    />
  )
}
