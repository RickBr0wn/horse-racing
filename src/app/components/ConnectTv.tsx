"use client"

// The Host's half of TV pairing: type the code the TV is showing at /tv.
import { useId, useState, useSyncExternalStore } from "react"
import { connectTvAction } from "@/app/game/[code]/actions"
import { PAIR_LENGTH } from "@/lib/tv-pairing"
import { ui } from "@/app/ui"

type Props = { gameId: string; gameCode: string }

// This site's address, read in the browser (the server can't know it for sure)
const noSubscribe = () => () => {}
const siteHost = () => window.location.host

export default function ConnectTv({ gameId, gameCode }: Props) {
  const host = useSyncExternalStore(noSubscribe, siteHost, () => "")
  const inputId = useId()
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)

  async function connect(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const result = await connectTvAction(gameId, typed).catch(() => "That didn't work. Try again.")
    setBusy(false)
    if (result) {
      setError(result)
    } else {
      setConnected(true)
      setTyped("")
    }
  }

  return (
    <form onSubmit={connect} className="bg-white/10 rounded-2xl p-4 space-y-3">
      <div>
        <label htmlFor={inputId} className="block font-semibold text-white">📺 Connect a TV</label>
        <p className="text-emerald-300 text-sm">
          On the TV, go to <b className="text-white">{host}/tv</b> and type the letters it shows.
        </p>
      </div>
      <div className="flex gap-2">
        <input
          id={inputId}
          value={typed}
          onChange={(e) => { setTyped(e.target.value); setConnected(false) }}
          placeholder="KMTX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={PAIR_LENGTH + 2}
          className={`${ui.input} flex-1 min-w-0 font-mono uppercase tracking-[0.3em] text-lg`}
        />
        <button type="submit" disabled={busy || typed.trim().length < PAIR_LENGTH} className={`${ui.primaryButton.replace("w-full ", "")} shrink-0`}>
          {busy ? "Connecting…" : "Connect"}
        </button>
      </div>
      {error && <p className={ui.error} role="alert">{error}</p>}
      {connected && <p className={ui.notice} role="status">Connected. The TV is showing your Game.</p>}
      <a href={`/game/${gameCode}/tv`} target="_blank" rel="noopener" className={ui.link + " text-sm inline-flex min-h-11 items-center"}>
        Or open the TV screen in this browser ↗
      </a>
    </form>
  )
}
