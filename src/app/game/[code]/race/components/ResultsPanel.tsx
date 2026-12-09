import { formatMoney } from "@/lib/format"
import { BAILOUT_AMOUNT } from "@/lib/race/settlement"
import HorsePortrait from "./HorsePortrait"

type HorseFinish = { position: number; horseId: string; horseName: string; colour: string }
type ResultSummary = {
  gamePlayerId: string; playerName: string; horseId: string; horseName: string
  finishPosition: number; stake: number; winPayout: number; placePayout: number; passed: boolean
}
type Player = { id: string; name: string; balance: number }

type Props = {
  raceNumber: number
  raceCount: number
  finishOrderHorses: HorseFinish[]
  results: ResultSummary[]
  updatedBalances: Record<string, number>
  bailedOut: string[]
  players: Player[]
  currentPlayerId: string
  isHost: boolean
  onOpenNextRace: () => void
  openingNextRace: boolean
  gameComplete: boolean
  onRevealWinner: () => void
  revealing: boolean
}

function ordinal(n: number) {
  return ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n] ?? `${n}th`
}

export default function ResultsPanel({
  raceNumber, raceCount, finishOrderHorses, results, updatedBalances, bailedOut,
  players, currentPlayerId, isHost, onOpenNextRace, openingNextRace,
  gameComplete, onRevealWinner, revealing,
}: Props) {
  const myResult = results.find((r) => r.gamePlayerId === currentPlayerId)
  const myNet = myResult && !myResult.passed
    ? myResult.winPayout + myResult.placePayout - myResult.stake
    : 0

  const leaderboard = [...players].sort((a, b) => {
    const bA = updatedBalances[a.id] ?? a.balance
    const bB = updatedBalances[b.id] ?? b.balance
    return bB - bA
  })

  function getChange(playerId: string) {
    const bailout = bailedOut.includes(playerId) ? BAILOUT_AMOUNT : 0
    const r = results.find((res) => res.gamePlayerId === playerId)
    if (!r || r.passed) return bailout
    return r.winPayout + r.placePayout - r.stake + bailout
  }

  const isLastRace = raceNumber >= raceCount

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-bold text-lg">Race {raceNumber} of {raceCount}</h2>
        <p className="text-emerald-400 text-xs uppercase tracking-wide font-medium">Results</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2 items-start">
      {/* Finish order */}
      <div className="bg-white/10 rounded-2xl p-5">
        <p className="text-emerald-300 text-sm font-medium mb-3">Finish order</p>
        <div className="space-y-2">
          {finishOrderHorses.map((h) => (
            <div key={h.horseId} className="flex items-center gap-3">
              <span className={`text-sm w-7 flex-shrink-0 ${h.position <= 3 ? "text-amber-400 font-semibold" : "text-white/70"}`}>
                {ordinal(h.position)}
              </span>
              <HorsePortrait name={h.horseName} colour={h.colour} size={h.position === 1 ? 44 : 32} />
              <span className={`text-sm flex-1 ${h.position === 1 ? "text-white font-semibold" : "text-white/70"}`}>
                {h.horseName}
              </span>
              {h.position === 1 && (
                <span className="text-amber-400 text-xs font-bold">WINNER</span>
              )}
              {(h.position === 2 || h.position === 3) && (
                <span className="text-emerald-400 text-xs">place</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-5">
      {/* My result */}
      {myResult && (
        <div className={`rounded-2xl p-5 ${
          myNet > 0
            ? "bg-emerald-900/50 border border-emerald-600/30"
            : myNet < 0
            ? "bg-red-900/20 border border-red-700/20"
            : "bg-white/10"
        }`}>
          <p className="text-emerald-300 text-sm font-medium mb-2">Your result</p>
          {myResult.passed ? (
            <p className="text-white/70 text-sm">You passed this race</p>
          ) : (
            <>
              <p className="text-white/70 text-sm">
                {myResult.horseName}: {ordinal(myResult.finishPosition)}
              </p>
              <p className={`text-3xl font-bold mt-1 ${myNet > 0 ? "text-emerald-400" : "text-red-400"}`}>
                {myNet >= 0 ? "+" : ""}{formatMoney(myNet)}
              </p>
              <div className="mt-1 space-y-0.5">
                {myResult.winPayout > 0 && (
                  <p className="text-emerald-400 text-xs">Win: {formatMoney(myResult.winPayout)}</p>
                )}
                {myResult.placePayout > 0 && (
                  <p className="text-emerald-400 text-xs">Place: {formatMoney(myResult.placePayout)}</p>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {bailedOut.includes(currentPlayerId) && (
        <p className="text-sm text-amber-200 bg-amber-400/10 border border-amber-400/30 rounded-xl px-4 py-3 text-center">
          Bailout! {formatMoney(BAILOUT_AMOUNT)} added so you can keep betting.
        </p>
      )}

      {/* Leaderboard */}
      <div className="bg-white/10 rounded-2xl p-5">
        <p className="text-emerald-300 text-sm font-medium mb-3">Leaderboard</p>
        <div className="space-y-2.5">
          {leaderboard.map((player, i) => {
            const balance = updatedBalances[player.id] ?? player.balance
            const change = getChange(player.id)
            const isMe = player.id === currentPlayerId
            return (
              <div key={player.id} className={`flex items-center gap-3 rounded-lg -mx-2 px-2 py-1 ${isMe ? "ring-1 ring-amber-400/70" : ""}`}>
                <span className="text-white/70 text-sm w-5 flex-shrink-0">{i + 1}.</span>
                <div className="w-7 h-7 rounded-full bg-amber-400 flex items-center justify-center text-emerald-950 text-xs font-bold flex-shrink-0">
                  {player.name[0].toUpperCase()}
                </div>
                <span className="text-white text-sm font-medium flex-1">{player.name}</span>
                {change !== 0 && (
                  <span className={`text-xs tabular-nums ${change > 0 ? "text-emerald-300" : "text-red-300"}`}>
                    {change > 0 ? "+" : ""}{formatMoney(change)}
                  </span>
                )}
                <span className="text-white font-semibold text-sm tabular-nums">{formatMoney(balance)}</span>
              </div>
            )
          })}
        </div>
      </div>

      </div>
      </div>

      {/* Game end: the Host reveals the winner on every screen */}
      {isLastRace && isHost && (
        <button
          onClick={onRevealWinner}
          disabled={revealing || !gameComplete}
          className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-950 font-bold rounded-xl transition-colors text-lg"
        >
          {revealing ? "Drumroll..." : "Reveal the winner 🏆"}
        </button>
      )}
      {isLastRace && !isHost && (
        <p className="text-center text-amber-300 text-sm">That was the final race. Waiting for the host to reveal the winner...</p>
      )}

      {/* Host: next race or done */}
      {isHost && !isLastRace && (
        <button
          onClick={onOpenNextRace}
          disabled={openingNextRace}
          className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-950 font-bold rounded-xl transition-colors text-lg"
        >
          {openingNextRace ? "Opening..." : `Open Betting: Race ${raceNumber + 1}`}
        </button>
      )}

      {!isHost && !isLastRace && (
        <p className="text-center text-emerald-400 text-sm">
          Waiting for the host to open the next race...
        </p>
      )}
    </div>
  )
}
