import { auth } from "@/auth"
import { redirect } from "next/navigation"

type Props = { params: Promise<{ code: string }> }

export default async function RacePage({ params }: Props) {
  const { code } = await params

  let session = null
  try { session = await auth() } catch { /* stale cookie */ }
  if (!session) redirect("/auth/login")

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="text-center">
        <span className="text-6xl">🏇</span>
        <h1 className="mt-4 text-3xl font-bold text-white">Game {code}</h1>
        <p className="mt-2 text-emerald-300">Race room coming in the next step.</p>
      </div>
    </main>
  )
}
