"use server"

import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { redirect } from "next/navigation"

export async function registerAction(
  _prevState: string | null,
  formData: FormData
): Promise<string | null> {
  const name = (formData.get("name") as string)?.trim()
  const email = (formData.get("email") as string)?.trim().toLowerCase()
  const password = formData.get("password") as string
  const confirmPassword = formData.get("confirmPassword") as string

  if (!name || !email || !password) return "Fill in every box."
  if (password.length < 8) return "Password must be at least 8 characters."
  if (password !== confirmPassword) return "Those passwords don't match."

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) return "There's already an account with that email."

  const passwordHash = await bcrypt.hash(password, 12)
  await prisma.user.create({ data: { name, email, passwordHash } })

  redirect("/auth/login?registered=true")
}
