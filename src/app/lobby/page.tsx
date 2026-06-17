import { auth } from "@/auth"
import { redirect } from "next/navigation"

export default async function LobbyPage() {
  const session = await auth()

  if (!session) redirect("/auth/login")

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="text-center">
        <span className="text-6xl">🏇</span>
        <h1 className="mt-4 text-3xl font-bold text-white">Welcome, {session.user?.name}</h1>
        <p className="mt-2 text-emerald-300">Lobby coming soon.</p>
      </div>
    </main>
  )
}
