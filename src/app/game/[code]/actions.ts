"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { pusher } from "@/lib/pusher"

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
  if (playerCount < 2) return "You need at least 2 players to start."

  await prisma.game.update({ where: { id: gameId }, data: { status: "ACTIVE" } })
  await pusher.trigger(`game-${code}`, "game-started", { raceCount: game.raceCount })

  return null
}
