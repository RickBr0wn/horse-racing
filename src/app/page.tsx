import { auth } from "@/auth"
import { redirect } from "next/navigation"
import Link from "next/link"

export default async function HomePage() {
  let session = null
  try {
    session = await auth()
  } catch {
    // stale or invalid session cookie — treat as logged out
  }

  if (session) redirect("/lobby")

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="text-center">
        <span className="text-7xl">🏇</span>
        <h1 className="mt-6 text-4xl font-bold text-white tracking-tight">Race Night</h1>
        <p className="mt-3 text-emerald-300 text-lg max-w-sm mx-auto">
          Bet fake money on simulated horse races with friends and family.
        </p>
        <p className="mt-2 text-emerald-400 text-sm">No real money. Just bragging rights.</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/auth/register"
            className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold rounded-xl transition-colors"
          >
            Create account
          </Link>
          <Link
            href="/auth/login"
            className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl transition-colors"
          >
            Sign in
          </Link>
        </div>
      </div>
    </main>
  )
}
