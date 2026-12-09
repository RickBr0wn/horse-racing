"use client"

import { useActionState } from "react"
import { createGameAction } from "./actions"
import Link from "next/link"
import { ui } from "@/app/ui"

export default function NewGamePage() {
  const [error, formAction, isPending] = useActionState(createGameAction, null)

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="w-full max-w-sm">
        <Link href="/lobby" className={ui.backLink}>
          ← Lobby
        </Link>
        <div className="text-center mt-2 mb-8">
          <h1 className={ui.pageTitle}>Create a Game</h1>
          <p className={ui.pageSubtitle}>Set up tonight&apos;s Race Night</p>
        </div>

        <div className={ui.card}>
          <form action={formAction} className="space-y-5">
            {error && (
              <p className={ui.error}>
                {error}
              </p>
            )}

            <div>
              <label htmlFor="raceCount" className={ui.label}>
                Number of Races
              </label>
              <input
                id="raceCount"
                name="raceCount"
                type="number"
                min={1}
                max={20}
                defaultValue={6}
                required
                className={ui.input}
              />
              <p className={ui.hint}>Between 1 and 20</p>
            </div>

            <div>
              <label htmlFor="startingMoney" className={ui.label}>
                Starting Balance (£)
              </label>
              <input
                id="startingMoney"
                name="startingMoney"
                type="number"
                min={100}
                max={10000}
                defaultValue={1000}
                required
                className={ui.input}
              />
              <p className={ui.hint}>Every Player starts with this much</p>
            </div>

            {/* The whole row is the tap target, not just the small box */}
            <label htmlFor="bailoutEnabled" className="flex items-center gap-3 min-h-11 cursor-pointer">
              <input
                id="bailoutEnabled"
                name="bailoutEnabled"
                type="checkbox"
                defaultChecked
                aria-describedby="bailoutHint"
                className="w-5 h-5 rounded accent-amber-400"
              />
              <span>
                <span className="block text-sm font-medium text-white">Bailout</span>
                <span id="bailoutHint" className="block text-xs text-white/70">Anyone left under £10 after a Race gets £50 to keep betting</span>
              </span>
            </label>

            <button
              type="submit"
              disabled={isPending}
              className={ui.primaryButton}
            >
              {isPending ? "Creating…" : "Create Game"}
            </button>
          </form>
        </div>
      </div>
    </main>
  )
}
