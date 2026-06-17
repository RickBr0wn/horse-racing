"use client"

import { useActionState } from "react"
import { createGameAction } from "./actions"
import Link from "next/link"

export default function NewGamePage() {
  const [error, formAction, isPending] = useActionState(createGameAction, null)

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/lobby" className="text-emerald-400 text-sm hover:text-emerald-300">
            ← Back
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-white">Create a Game</h1>
          <p className="mt-1 text-sm text-emerald-300">Set up tonight&apos;s race night</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8">
          <form action={formAction} className="space-y-5">
            {error && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                {error}
              </p>
            )}

            <div>
              <label htmlFor="raceCount" className="block text-sm font-medium text-gray-700 mb-1">
                Number of races
              </label>
              <input
                id="raceCount"
                name="raceCount"
                type="number"
                min={1}
                max={20}
                defaultValue={6}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
              <p className="mt-1 text-xs text-gray-400">Between 1 and 20</p>
            </div>

            <div>
              <label htmlFor="startingMoney" className="block text-sm font-medium text-gray-700 mb-1">
                Starting balance (£)
              </label>
              <input
                id="startingMoney"
                name="startingMoney"
                type="number"
                min={100}
                max={10000}
                defaultValue={1000}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
              <p className="mt-1 text-xs text-gray-400">Each player starts with this amount</p>
            </div>

            <div className="flex items-center gap-3">
              <input
                id="bailoutEnabled"
                name="bailoutEnabled"
                type="checkbox"
                defaultChecked
                className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <label htmlFor="bailoutEnabled" className="text-sm font-medium text-gray-700">
                  Enable bailout
                </label>
                <p className="text-xs text-gray-400">Players who go bust get £50 to continue</p>
              </div>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full py-2.5 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-emerald-950 text-sm font-bold rounded-lg transition-colors cursor-pointer"
            >
              {isPending ? "Creating..." : "Create Game"}
            </button>
          </form>
        </div>
      </div>
    </main>
  )
}
