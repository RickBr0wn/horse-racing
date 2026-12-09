"use client"

import { useActionState } from "react"
import { registerAction } from "./actions"
import Link from "next/link"
import { ui } from "@/app/ui"

export default function RegisterPage() {
  const [error, formAction, isPending] = useActionState(registerAction, null)

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-950 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="text-5xl">🏇</span>
          <h1 className={`mt-3 ${ui.pageTitle}`}>Race Night</h1>
          <p className={ui.pageSubtitle}>Create your account</p>
        </div>
        <div className={ui.card}>
          <form action={formAction} className="space-y-4">
            {error && (
              <p className={ui.error}>
                {error}
              </p>
            )}
            <div>
              <label htmlFor="name" className={ui.label}>
                Your name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                autoComplete="name"
                placeholder="e.g. Rick"
                className={ui.input}
              />
            </div>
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
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className={ui.input}
              />
            </div>
            <div>
              <label htmlFor="confirmPassword" className={ui.label}>
                Confirm password
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                autoComplete="new-password"
                className={ui.input}
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className={ui.primaryButton}
            >
              {isPending ? "Creating account…" : "Create account"}
            </button>
            <p className="text-center text-sm text-white/70">
              Already have an account?{" "}
              <Link href="/auth/login" className={ui.link}>
                Sign in
              </Link>
            </p>
          </form>
        </div>
      </div>
    </main>
  )
}
