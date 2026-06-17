"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { generateCode } from "@/lib/game-code"
import { redirect } from "next/navigation"

export async function createGameAction(
  _prevState: string | null,
  formData: FormData
): Promise<string | null> {
  const session = await auth()
  if (!session?.user?.email) return "You must be signed in."
  const user = await prisma.user.findUnique({ where: { email: session.user.email } })
  if (!user) return "You must be signed in."

  const raceCount = parseInt(formData.get("raceCount") as string) || 6
  const startingMoneyPounds = parseInt(formData.get("startingMoney") as string) || 1000
  const bailoutEnabled = formData.get("bailoutEnabled") === "on"

  if (raceCount < 1 || raceCount > 20) return "Race count must be between 1 and 20."
  if (startingMoneyPounds < 100 || startingMoneyPounds > 10000)
    return "Starting money must be between £100 and £10,000."

  let code = ""
  for (let i = 0; i < 10; i++) {
    const candidate = generateCode()
    const existing = await prisma.game.findUnique({ where: { code: candidate } })
    if (!existing) { code = candidate; break }
  }
  if (!code) return "Could not generate a unique game code. Please try again."

  const startingMoney = startingMoneyPounds * 100

  const game = await prisma.game.create({
    data: {
      code,
      hostId: user.id,
      raceCount,
      startingMoney,
      bailoutEnabled,
      players: {
        create: { userId: user.id, balance: startingMoney },
      },
    },
  })

  redirect(`/game/${game.code}`)
}
