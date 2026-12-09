"use client"

import { useActionState } from "react"
import { loginAction } from "./actions"
import Link from "next/link"
import { ui } from "@/app/ui"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

function LoginForm() {
  const [error, formAction, isPending] = useActionState(loginAction, null)
  const params = useSearchParams()
  const justRegistered = params.get("registered") === "true"

  return (
    <form action={formAction} className="space-y-4">
      {justRegistered && (
        <p className={ui.notice}>
          Account created. Sign in to continue.
        </p>
      )}
      {error && (
        <p className={ui.error}>
          {error}
        </p>
      )}
      <div>
        <label htmlFor="email" className={ui.label}>
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className={ui.input}
        />
      </div>
      <div>
        <label htmlFor="password" className={ui.label}>
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={ui.input}
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className={ui.primaryButton}
      >
        {isPending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm text-white/70">
        No account?{" "}
        <Link href="/auth/register" className={ui.link}>
          Create one
        </Link>
      </p>
    </form>
  )
}

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="text-5xl">🏇</span>
          <h1 className={`mt-3 ${ui.pageTitle}`}>Race Night</h1>
          <p className={ui.pageSubtitle}>Sign in and get to the races</p>
        </div>
        <div className={ui.card}>
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  )
}
