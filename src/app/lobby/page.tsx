import { auth, signOut } from "@/auth"
import { redirect } from "next/navigation"
import Link from "next/link"

export default async function LobbyPage() {
  let session = null
  try { session = await auth() } catch { /* stale cookie */ }
  if (!session) redirect("/auth/login")

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="text-6xl">🏇</span>
          <h1 className="mt-4 text-3xl font-bold text-white">Race Night</h1>
          <p className="mt-1 text-emerald-300 text-sm">
            Welcome back, <span className="text-white font-semibold">{session.user?.name}</span>
          </p>
        </div>

        <div className="space-y-3">
          <Link
            href="/game/new"
            className="flex flex-col items-center justify-center w-full py-6 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold rounded-2xl transition-colors"
          >
            <span className="text-2xl mb-1">🎩</span>
            <span className="text-lg">Create a Game</span>
            <span className="text-xs font-normal opacity-70 mt-0.5">You&apos;ll be the host</span>
          </Link>

          <Link
            href="/game/join"
            className="flex flex-col items-center justify-center w-full py-6 bg-white/10 hover:bg-white/20 text-white font-bold rounded-2xl transition-colors"
          >
            <span className="text-2xl mb-1">🎟️</span>
            <span className="text-lg">Join a Game</span>
            <span className="text-xs font-normal opacity-70 mt-0.5">Enter a code from your host</span>
          </Link>
        </div>

        <form
          action={async () => {
            "use server"
            await signOut({ redirectTo: "/" })
          }}
          className="mt-8 text-center"
        >
          <button type="submit" className="min-h-11 px-4 text-emerald-400 hover:text-emerald-300 text-sm transition-colors cursor-pointer">
            Sign out
          </button>
        </form>
      </div>
    </main>
  )
}
