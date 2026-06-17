"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { pusher } from "@/lib/pusher"
import { redirect } from "next/navigation"

export async function joinGameAction(
  _prevState: string | null,
  formData: FormData
): Promise<string | null> {
  const session = await auth()
  if (!session?.user?.email) return "You must be signed in."
  const user = await prisma.user.findUnique({ where: { email: session.user.email } })
  if (!user) return "You must be signed in."

  const code = (formData.get("code") as string)?.trim().toUpperCase()
  if (!code || code.length !== 6) return "Please enter a valid 6-character game code."

  const game = await prisma.game.findUnique({
    where: { code },
    include: { players: { where: { userId: user.id } } },
  })

  if (!game) return "Game not found. Check the code and try again."
  if (game.status !== "LOBBY") return "This game has already started."

  if (game.players.length > 0) {
    redirect(`/game/${code}`)
  }

  const gamePlayer = await prisma.gamePlayer.create({
    data: { gameId: game.id, userId: user.id, balance: game.startingMoney },
    include: { user: true },
  })

  await pusher.trigger(`game-${code}`, "player-joined", {
    player: { id: gamePlayer.id, userId: gamePlayer.userId, name: gamePlayer.user.name },
  })

  redirect(`/game/${code}`)
}
