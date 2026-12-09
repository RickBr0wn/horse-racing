"use client"

import Link from "next/link"
import { formatMoney } from "@/lib/format"
import type { Standing } from "@/lib/race/settlement"

const CONFETTI_COLOURS = ["#fbbf24", "#f87171", "#60a5fa", "#34d399", "#a78bfa", "#f472b6"]

// CSS-only confetti. Positions come from the index, so every render matches.
function Confetti() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-40" aria-hidden>
      {Array.from({ length: 90 }, (_, i) => {
        const left = (i * 37) % 100
        const delay = ((i * 53) % 40) / 10
        const duration = 3 + ((i * 29) % 30) / 10
        const size = 6 + (i % 4) * 3
        return (
          <span
            key={i}
            className="absolute top-[-20px] block animate-confetti-fall"
            style={{
              left: `${left}%`,
              width: size,
              height: size * 0.5,
              background: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
              animationDuration: `${duration}s`,
              animationDelay: `${delay}s`,
            }}
          />
        )
      })}
    </div>
  )
}

type WinnerProps = {
  standings: Standing[]
  isHost: boolean
  onShowStandings: () => void
  busy: boolean
}

export function WinnerScreen({ standings, isHost, onShowStandings, busy }: WinnerProps) {
  const winners = standings.filter((s) => s.winner)
  return (
    <>
      <Confetti />
      <div className="text-center py-10 space-y-6 relative z-50">
        <p className="text-7xl sm:text-9xl animate-bounce">🏆</p>
        <p className="text-emerald-300 uppercase tracking-[0.3em] text-sm">
          {winners.length > 1 ? "It's a tie! Tonight's winners" : "Tonight's winner"}
        </p>
        <h1 className="text-white font-black text-5xl sm:text-7xl leading-tight">
          {winners.map((w) => w.name).join(" & ")}
        </h1>
        <p className="text-amber-400 text-3xl sm:text-4xl font-bold">{formatMoney(winners[0]?.balance ?? 0)}</p>
        {isHost ? (
          <button
            onClick={onShowStandings}
            disabled={busy}
            className="py-3 px-8 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-emerald-950 font-bold rounded-xl text-lg"
          >
            {busy ? "…" : "Final standings"}
          </button>
        ) : (
          <p className="text-emerald-400 text-sm">Take a bow.</p>
        )}
      </div>
    </>
  )
}

type StandingsProps = { standings: Standing[]; startingMoney: number; currentPlayerId: string }

export function FinalStandings({ standings, startingMoney, currentPlayerId }: StandingsProps) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-emerald-400 text-xs uppercase tracking-widest mb-1">Race Night complete</p>
        <h2 className="text-white font-black text-3xl">Final standings</h2>
      </div>
      <div className="bg-white/10 rounded-2xl p-5 space-y-3">
        {standings.map((s) => {
          const profit = s.balance - startingMoney
          return (
            <div key={s.id} className={`flex items-center gap-3 rounded-lg -mx-2 px-2 py-1 ${currentPlayerId && s.id === currentPlayerId ? "ring-1 ring-amber-400/70" : ""}`}>
              <span className="text-white/70 font-bold w-6 tabular-nums">{s.rank}.</span>
              <span className="text-xl">{s.winner ? "🏆" : s.rank === 2 ? "🥈" : s.rank === 3 ? "🥉" : ""}</span>
              <span className="text-white font-semibold flex-1">{s.name}</span>
              <span className={`text-xs tabular-nums ${profit > 0 ? "text-emerald-300" : profit < 0 ? "text-red-300" : "text-white/70"}`}>
                {profit === 0 ? "Broke even" : `${profit > 0 ? "+" : ""}${formatMoney(profit)}`}
              </span>
              <span className="text-white font-bold tabular-nums">{formatMoney(s.balance)}</span>
            </div>
          )
        })}
      </div>
      <Link
        href="/lobby"
        className="block text-center py-3 px-4 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl"
      >
        Back to the lobby
      </Link>
    </div>
  )
}
