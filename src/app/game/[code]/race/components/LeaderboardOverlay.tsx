"use client"

import { formatMoney } from "@/lib/format"
import { finalStandings } from "@/lib/race/settlement"

type Props = {
  players: { id: string; name: string; balance: number }[]
  lastChange: Record<string, number> // change from the most recent Race
  currentPlayerId: string
  onClose: () => void
}

// The Leaderboard, available at any time from the header
export default function LeaderboardOverlay({ players, lastChange, currentPlayerId, onClose }: Props) {
  const standings = finalStandings(players)
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md bg-emerald-950 border border-white/10 rounded-2xl p-5 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Leaderboard"
      >
        <div className="flex items-center justify-between">
          <p className="text-white font-bold text-lg">Leaderboard</p>
          <button onClick={onClose} className="text-white/60 hover:text-white text-sm">Close</button>
        </div>
        {standings.map((s) => {
          const change = lastChange[s.id] ?? 0
          return (
            <div key={s.id} className={`flex items-center gap-3 ${s.id === currentPlayerId ? "" : "opacity-70"}`}>
              <span className="text-white/40 text-sm w-5 tabular-nums">{s.rank}.</span>
              <div className="w-7 h-7 rounded-full bg-amber-400 flex items-center justify-center text-emerald-950 text-xs font-bold">
                {s.name[0]?.toUpperCase()}
              </div>
              <span className="text-white text-sm font-medium flex-1">{s.name}</span>
              {change !== 0 && (
                <span className={`text-xs tabular-nums ${change > 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {change > 0 ? "+" : ""}{formatMoney(change)}
                </span>
              )}
              <span className="text-white font-semibold text-sm tabular-nums">{formatMoney(s.balance)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
