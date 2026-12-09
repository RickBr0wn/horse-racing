"use client"

import Link from "next/link"
import { signOutAction } from "@/app/auth/actions"
import { useEffect, useState } from "react"
import { getPusherClient } from "@/lib/pusher-client"
import { startGameAction } from "../actions"
import { formatMoney } from "@/lib/format"
import { ui } from "@/app/ui"
import ConnectTv from "@/app/components/ConnectTv"

type Player = { id: string; userId: string; name: string }

type Props = {
  game: {
    id: string
    code: string
    raceCount: number
    startingMoney: number
    bailoutEnabled: boolean
    hostId: string
  }
  initialPlayers: Player[]
  currentUserId: string
  currentUserName: string
}

export default function LobbyPanel({ game, initialPlayers, currentUserId, currentUserName }: Props) {
  const [players, setPlayers] = useState<Player[]>(initialPlayers)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const isHost = currentUserId === game.hostId

  useEffect(() => {
    const pusher = getPusherClient()
    const channel = pusher.subscribe(`game-${game.code}`)

    channel.bind("player-joined", (data: { player: Player }) => {
      setPlayers((prev) => {
        if (prev.find((p) => p.id === data.player.id)) return prev
        return [...prev, data.player]
      })
    })

    channel.bind("game-started", () => {
      window.location.href = `/game/${game.code}/race`
    })

    return () => {
      channel.unbind_all()
      pusher.unsubscribe(`game-${game.code}`)
    }
  }, [game.code])

  async function handleStart() {
    setStarting(true)
    setError(null)
    const err = await startGameAction(game.id)
    if (err) {
      setError(err)
      setStarting(false)
    }
  }

  function copyCode() {
    navigator.clipboard.writeText(game.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <main className="min-h-screen bg-emerald-950 px-4 py-10">
      <div className="max-w-md mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <Link href="/lobby" className="inline-flex items-center min-h-11 text-emerald-400 hover:text-emerald-300 text-sm transition-colors">
            ← Lobby
          </Link>
          <form action={signOutAction}>
            <button type="submit" className="min-h-11 px-2 text-emerald-400 hover:text-emerald-300 text-sm transition-colors">
              Sign out
            </button>
          </form>
        </div>

        <div className="text-center">
          <p className="text-emerald-400 text-xs uppercase tracking-widest mb-1">Signed in as</p>
          <p className="text-white text-4xl font-bold">{currentUserName}</p>
        </div>

        {/* Game code */}
        <div className="bg-white/10 rounded-2xl p-6 text-center">
          <p className="text-emerald-300 text-sm font-medium mb-2">Share this code</p>
          <div className="text-5xl font-mono font-bold text-white tracking-widest mb-4">
            {game.code}
          </div>
          <button
            onClick={copyCode}
            className="min-h-11 px-5 bg-white/20 hover:bg-white/30 text-white text-sm rounded-xl transition-colors"
          >
            {copied ? "Copied!" : "Copy code"}
          </button>
        </div>

        {/* Game config */}
        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { label: "Races", value: game.raceCount },
            { label: "Starting Balance", value: formatMoney(game.startingMoney) },
            { label: "Bailout", value: game.bailoutEnabled ? "On" : "Off" },
          ].map(({ label, value }) => (
            <div key={label} className="bg-white/10 rounded-xl p-3">
              <p className="text-white font-semibold text-sm">{value}</p>
              <p className="text-emerald-400 text-xs mt-0.5">{label}</p>
            </div>
          ))}
        </div>

        {/* The shared screen: the Host pairs a TV, or opens it on a laptop */}
        {currentUserId === game.hostId ? (
          <ConnectTv gameId={game.id} gameCode={game.code} />
        ) : (
          <a
            href={`/game/${game.code}/tv`}
            target="_blank"
            rel="noopener"
            className="flex items-center justify-between gap-3 bg-white/10 hover:bg-white/20 rounded-2xl p-4 text-white transition-colors"
          >
            <span>
              <span className="block font-semibold">📺 Open the TV screen</span>
              <span className="block text-emerald-300 text-sm">Shows the join code, the parade ring and the races for the whole room.</span>
            </span>
            <span aria-hidden className="text-emerald-300">↗</span>
          </a>
        )}

        {/* How it works */}
        <div className="bg-white/10 rounded-2xl p-5 space-y-2 text-sm text-emerald-100">
          <p className="text-emerald-300 font-medium">How it works</p>
          <p>Everyone starts with the same pot of pretend pounds. <b className="text-white">No real money, ever.</b></p>
          <p>Each Race, pick one horse and a Stake. Bets are each-way: half your Stake is on the win, half on a top-3 place.</p>
          <p>The Host opens and closes betting and starts each Race. Richest Player after the last Race wins.</p>
        </div>

        {/* Player list */}
        <div className="bg-white/10 rounded-2xl p-5">
          <p className="text-emerald-300 text-sm font-medium mb-4">
            Players ({players.length})
          </p>
          <ul className="space-y-2">
            {players.map((player) => (
              <li key={player.id} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center text-emerald-950 text-sm font-bold flex-shrink-0">
                  {player.name[0].toUpperCase()}
                </div>
                <span className="text-white text-sm font-medium">{player.name}</span>
                {player.userId === game.hostId && (
                  <span className="ml-auto text-amber-400 text-xs font-semibold">HOST</span>
                )}
              </li>
            ))}
          </ul>
          {players.length < (process.env.NEXT_PUBLIC_SOLO_START === 'true' ? 1 : 2) && (
            <p className="mt-4 text-emerald-400 text-xs text-center">
              Share the code to invite more Players.
            </p>
          )}
        </div>

        {/* Host controls */}
        {isHost && (
          <div className="space-y-3">
            {error && (
              <p className={`${ui.error} text-center`}>
                {error}
              </p>
            )}
            <button
              onClick={handleStart}
              disabled={starting || players.length < (process.env.NEXT_PUBLIC_SOLO_START === 'true' ? 1 : 2)}
              className={`${ui.primaryButton} text-lg`}
            >
              {starting ? "Starting…" : "Start Race Night 🏇"}
            </button>
          </div>
        )}

        {!isHost && (
          <p className="text-center text-emerald-400 text-sm">
            Waiting for the Host to start Race Night…
          </p>
        )}
      </div>
    </main>
  )
}
