"use client"

import { useActionState } from "react"
import { joinGameAction } from "./actions"
import Link from "next/link"
import { ui } from "@/app/ui"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

function JoinForm() {
  const [error, formAction, isPending] = useActionState(joinGameAction, null)
  const params = useSearchParams()
  const defaultCode = params.get("code") ?? ""

  return (
    <form action={formAction} className="space-y-4">
      {error && (
        <p className={ui.error}>
          {error}
        </p>
      )}
      <div>
        <label htmlFor="code" className={ui.label}>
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
          className={`${ui.input} uppercase tracking-widest font-mono`}
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className={ui.primaryButton}
      >
        {isPending ? "Joining…" : "Join Game"}
      </button>
    </form>
  )
}

export default function JoinGamePage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="w-full max-w-sm">
        <Link href="/lobby" className={ui.backLink}>
          ← Lobby
        </Link>
        <div className="text-center mt-2 mb-8">
          <h1 className={ui.pageTitle}>Join a Game</h1>
          <p className={ui.pageSubtitle}>Enter the code from your Host</p>
        </div>
        <div className={ui.card}>
          <Suspense>
            <JoinForm />
          </Suspense>
        </div>
      </div>
    </main>
  )
}
