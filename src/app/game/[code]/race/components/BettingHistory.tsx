import { formatMoney } from "@/lib/format"

export type BetHistoryEntry = {
  raceNumber: number
  horseName: string
  horseColour: string
  odds: string
  stake: number
  winPayout: number
  placePayout: number
  passed: boolean
}

type Props = { history: BetHistoryEntry[] }

export default function BettingHistory({ history }: Props) {
  if (history.length === 0) return null

  return (
    <div className="space-y-3 pt-4 border-t border-white/10">
      <p className="text-emerald-400 text-xs uppercase tracking-widest font-medium">Your history</p>
      <div className="space-y-2">
        {[...history].reverse().map((entry) => {
          const net = entry.passed ? 0 : entry.winPayout + entry.placePayout - entry.stake
          return (
            <div key={entry.raceNumber} className="flex items-center gap-3 bg-white/5 rounded-xl px-4 py-2.5">
              <span className="text-white/30 text-xs font-mono w-6 flex-shrink-0">R{entry.raceNumber}</span>
              {entry.passed ? (
                <span className="text-white/40 text-sm flex-1">Passed</span>
              ) : (
                <>
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: entry.horseColour }}
                  />
                  <span className="text-white text-sm flex-1">{entry.horseName}</span>
                  <span className="text-white/40 text-xs">{entry.odds}</span>
                </>
              )}
              <span className={`text-sm font-semibold tabular-nums ${
                net > 0 ? "text-emerald-400" : net < 0 ? "text-red-400" : "text-white/30"
              }`}>
                {net > 0 ? "+" : ""}{net === 0 ? "£0" : formatMoney(net)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
