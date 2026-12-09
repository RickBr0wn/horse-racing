/* eslint-disable @next/next/no-img-element -- pre-sized WebP from `pnpm art` */
import { auth, signOut } from "@/auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ui } from "@/app/ui"
import { artFor } from "@/lib/race/cast"

export default async function LobbyPage() {
  let session = null
  try { session = await auth() } catch { /* stale cookie */ }
  if (!session) redirect("/auth/login")

  return (
    <main className={ui.page}>
      <div className="w-full max-w-sm mx-auto">
        <div className="flex items-center justify-between">
          <p className="font-display text-2xl text-amber-300">Race Night</p>
          <form
            action={async () => {
              "use server"
              await signOut({ redirectTo: "/" })
            }}
          >
            <button type="submit" className="min-h-11 px-2 -mr-2 text-emerald-400 hover:text-emerald-300 text-sm transition-colors cursor-pointer">
              Sign out
            </button>
          </form>
        </div>

        <h1 className="mt-8 text-3xl font-bold text-white">Evening, {session.user?.name}.</h1>
        <p className={ui.pageSubtitle}>Running the night, or joining one?</p>

        <div className="mt-8 space-y-4">
          <MenuCard
            href="/game/new"
            horse="Iron Duke"
            title="Create a Game"
            line="You're the Host: you get the code, open betting and start each Race."
            primary
          />
          <MenuCard
            href="/game/join"
            horse="Christmas Cracker"
            title="Join a Game"
            line="Got a code from the Host? Jump in."
          />
        </div>
      </div>
    </main>
  )
}

// One of the two ways into a night, fronted by a member of the cast
function MenuCard({ href, horse, title, line, primary }: { href: string; horse: string; title: string; line: string; primary?: boolean }) {
  const art = artFor(horse)
  return (
    <Link
      href={href}
      className={`group flex items-center gap-4 rounded-2xl p-4 pr-5 transition-colors ${
        primary ? "bg-amber-400 hover:bg-amber-300 text-emerald-950" : "bg-white/10 hover:bg-white/15 text-white"
      }`}
    >
      <span className={`shrink-0 grid place-items-center w-20 h-20 rounded-full ${primary ? "bg-emerald-950/15" : "bg-emerald-950/60"}`}>
        {art ? (
          <img src={art.portrait} alt="" width={80} height={80} className="w-[4.5rem] h-[4.5rem] transition-transform group-hover:-rotate-6 motion-reduce:transition-none" />
        ) : (
          <span className="text-3xl font-black">{title.charAt(0)}</span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block text-xl font-bold">{title}</span>
        <span className={`block mt-1 text-sm leading-snug ${primary ? "text-emerald-950/80" : "text-white/75"}`}>{line}</span>
      </span>
    </Link>
  )
}
