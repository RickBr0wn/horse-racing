import { auth } from "@/auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ui } from "@/app/ui"
import GallopStrip from "@/app/components/GallopStrip"

export default async function HomePage() {
  let session = null
  try {
    session = await auth()
  } catch {
    // stale or invalid session cookie: treat as logged out
  }

  if (session) redirect("/lobby")

  return (
    <main className="min-h-screen bg-emerald-950 flex flex-col">
      <GallopStrip />
      {/* Bottom-weighted: the buttons sit where a thumb reaches */}
      <div className="flex-1 flex flex-col justify-end w-full max-w-sm mx-auto px-5 pb-10 pt-6">
        <h1 className="font-display text-6xl leading-[0.95] text-amber-300 drop-shadow-[0_3px_0_rgba(0,0,0,0.35)]">
          Race Night
        </h1>
        <p className="mt-4 text-lg leading-snug text-emerald-50 max-w-[30ch]">
          Pick a horse, bet pretend pounds and cheer the whole room home.
        </p>
        <div className="mt-8 space-y-3">
          <Link href="/auth/register" className={`${ui.primaryButton} flex items-center justify-center text-lg`}>
            Create account
          </Link>
          <Link href="/auth/login" className={`${ui.secondaryButton} w-full min-h-12 flex items-center justify-center font-semibold`}>
            Sign in
          </Link>
        </div>
        <p className="mt-5 text-sm text-emerald-300">No real money, ever. Just bragging rights.</p>
        <Link href="/tv" className={`${ui.link} mt-4 inline-flex min-h-11 items-center text-sm`}>
          📺 Setting up the TV? Open the TV screen
        </Link>
        <p className="mt-6 text-xs text-emerald-400">
          Crowd sounds by{" "}
          <a href="https://opengameart.org/content/free-crowd-cheering-sounds" className="underline">
            Gregor Quendel
          </a>
          ,{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" className="underline">
            CC BY 4.0
          </a>
        </p>
      </div>
    </main>
  )
}
