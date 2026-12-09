"use client"

import { useActionState } from "react"
import { joinGameAction } from "./actions"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

function JoinForm() {
  const [error, formAction, isPending] = useActionState(joinGameAction, null)
  const params = useSearchParams()
  const defaultCode = params.get("code") ?? ""

  return (
    <form action={formAction} className="space-y-4">
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          {error}
        </p>
      )}
      <div>
        <label htmlFor="code" className="block text-sm font-medium text-gray-700 mb-1">
          Game code
        </label>
        <input
          id="code"
          name="code"
          type="text"
          maxLength={6}
          defaultValue={defaultCode}
          required
          autoFocus
          autoComplete="off"
          placeholder="e.g. XMAS42"
          className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder:text-gray-500 uppercase tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="w-full min-h-11 py-2.5 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-emerald-950 text-sm font-bold rounded-lg transition-colors cursor-pointer"
      >
        {isPending ? "Joining..." : "Join Game"}
      </button>
    </form>
  )
}

export default function JoinGamePage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/lobby" className="text-emerald-400 text-sm hover:text-emerald-300">
            ← Back
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-white">Join a Game</h1>
          <p className="mt-1 text-sm text-emerald-300">Enter the code from your host</p>
        </div>
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <Suspense>
            <JoinForm />
          </Suspense>
        </div>
      </div>
    </main>
  )
}
