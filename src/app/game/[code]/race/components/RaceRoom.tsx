"use client"

import { useEffect, useState } from "react"
import { getPusherClient } from "@/lib/pusher-client"
import { openBettingAction, closeBettingAction } from "../../actions"
import { formatMoney } from "@/lib/format"
import BettingPanel from "./BettingPanel"
import PlayerBetStatus from "./PlayerBetStatus"

type HorsePublic = {
  id: string
  name: string
  colour: string
  odds: string
  decimalOdds: number
}

type BetSummary = {
  gamePlayerId: string
  playerName: string
  horseId: string
  horseName: string
  horseOdds: string
  stake: number
  passed: boolean
}

type RaceData = {
  id: string
  raceNumber: number
  status: string
  horses: HorsePublic[]
}

type Player = {
  id: string
  userId: string
  name: string
  balance: number
}

type Props = {
  game: { id: string; code: string; raceCount: number; hostId: string }
  currentPlayer: { id: string; userId: string; name: string; balance: number }
  players: Player[]
  isHost: boolean
  initialRace: RaceData | null
  initialBettedIds: string[]
  initialBetSummaries: BetSummary[] | null
}

type Phase = "waiting" | "betting-open" | "betting-closed"

export default function RaceRoom({
  game,
  currentPlayer,
  players,
  isHost,
  initialRace,
  initialBettedIds,
  initialBetSummaries,
}: Props) {
  const [phase, setPhase] = useState<Phase>(() => {
    if (!initialRace) return "waiting"
    if (initialRace.status === "BETTING_OPEN") return "betting-open"
    return "betting-closed"
  })
  const [race, setRace] = useState<RaceData | null>(initialRace)
  const [bettedIds, setBettedIds] = useState<Set<string>>(new Set(initialBettedIds))
  const [betSummaries, setBetSummaries] = useState<BetSummary[] | null>(initialBetSummaries)
  const [openingBetting, setOpeningBetting] = useState(false)
  const [closingBetting, setClosingBetting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    const pusher = getPusherClient()
    const channel = pusher.subscribe(`game-${game.code}`)

    channel.bind("betting-open", (data: { race: RaceData }) => {
      setRace(data.race)
      setBettedIds(new Set())
      setBetSummaries(null)
      setPhase("betting-open")
      setOpeningBetting(false)
    })

    channel.bind("bet-placed", (data: { gamePlayerId: string }) => {
      setBettedIds((prev) => new Set([...prev, data.gamePlayerId]))
    })

    channel.bind("betting-closed", (data: { betSummaries: BetSummary[] }) => {
      setBetSummaries(data.betSummaries)
      setPhase("betting-closed")
      setClosingBetting(false)
    })

    return () => {
      channel.unbind_all()
      pusher.unsubscribe(`game-${game.code}`)
    }
  }, [game.code])

  async function handleOpenBetting() {
    setOpeningBetting(true)
    setActionError(null)
    const err = await openBettingAction(game.id, game.code)
    if (err) {
      setActionError(err)
      setOpeningBetting(false)
    }
  }

  async function handleCloseBetting() {
    if (!race) return
    setClosingBetting(true)
    setActionError(null)
    const err = await closeBettingAction(race.id, game.code)
    if (err) {
      setActionError(err)
      setClosingBetting(false)
    }
  }

  const myBet = betSummaries?.find((b) => b.gamePlayerId === currentPlayer.id) ?? null
  const myBetDuringWindow = bettedIds.has(currentPlayer.id)
    ? (betSummaries?.find((b) => b.gamePlayerId === currentPlayer.id) ?? null)
    : null

  const raceLabel = race
    ? `Race ${race.raceNumber} of ${game.raceCount}`
    : `Race Night (${game.raceCount} races)`

  return (
    <main className="min-h-screen bg-emerald-950 px-4 py-10">
      <div className="max-w-md mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <span className="text-emerald-400 text-sm">{raceLabel}</span>
          <span className="text-white text-sm font-medium">{currentPlayer.name}</span>
        </div>

        <div className="text-center">
          <p className="text-emerald-400 text-xs uppercase tracking-widest mb-1">Balance</p>
          <p className="text-white text-4xl font-bold">{formatMoney(currentPlayer.balance)}</p>
        </div>

        {actionError && (
          <p className="text-sm text-red-300 bg-red-900/30 border border-red-700 rounded-lg px-4 py-3 text-center">
            {actionError}
          </p>
        )}

        {phase === "waiting" && (
          <>
            {isHost ? (
              <div className="text-center space-y-4">
                <p className="text-emerald-300 text-sm">
                  When everyone is ready, open betting for Race 1.
                </p>
                <button
                  onClick={handleOpenBetting}
                  disabled={openingBetting}
                  className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-950 font-bold rounded-xl transition-colors text-lg"
                >
                  {openingBetting ? "Opening..." : "Open Betting"}
                </button>
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-6xl mb-4">🏇</p>
                <p className="text-emerald-300">Waiting for the host to open betting...</p>
              </div>
            )}
          </>
        )}

        {phase === "betting-open" && race && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-white font-bold text-lg">{raceLabel}</h2>
                <p className="text-amber-400 text-xs font-medium uppercase tracking-wide">
                  Betting Open
                </p>
              </div>
              {isHost && (
                <button
                  onClick={handleCloseBetting}
                  disabled={closingBetting}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-sm rounded-xl transition-colors"
                >
                  {closingBetting ? "Closing..." : "Close Betting"}
                </button>
              )}
            </div>

            <BettingPanel
              raceId={race.id}
              horses={race.horses}
              playerBalance={currentPlayer.balance}
              myBet={myBetDuringWindow}
              code={game.code}
            />

            <PlayerBetStatus
              players={players.map((p) => ({ id: p.id, name: p.name }))}
              bettedPlayerIds={[...bettedIds]}
            />
          </>
        )}

        {phase === "betting-closed" && race && betSummaries && (
          <>
            <div>
              <h2 className="text-white font-bold text-lg">{raceLabel}</h2>
              <p className="text-emerald-400 text-xs font-medium uppercase tracking-wide">
                Betting Closed
              </p>
            </div>

            <div className="bg-white/10 rounded-2xl p-5 space-y-3">
              <p className="text-emerald-300 text-sm font-medium">The field</p>
              {betSummaries.map((summary) => (
                <div key={summary.gamePlayerId} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center text-emerald-950 text-sm font-bold flex-shrink-0">
                    {summary.playerName[0].toUpperCase()}
                  </div>
                  <span className="text-white text-sm font-medium flex-1">
                    {summary.playerName}
                  </span>
                  {summary.passed ? (
                    <span className="text-emerald-500 text-sm">Passed</span>
                  ) : (
                    <span className="text-right text-sm">
                      <span className="text-white font-medium">{summary.horseName}</span>
                      <span className="text-emerald-400"> {summary.horseOdds}</span>
                      <span className="text-amber-400 font-semibold">
                        {" "}
                        {formatMoney(summary.stake)}
                      </span>
                    </span>
                  )}
                </div>
              ))}
            </div>

            {isHost && (
              <div className="text-center">
                <p className="text-emerald-400 text-sm mb-3">
                  Race animation coming in the next step.
                </p>
              </div>
            )}

            {!isHost && (
              <p className="text-center text-emerald-400 text-sm">
                Waiting for the host to start the race...
              </p>
            )}
          </>
        )}
      </div>
    </main>
  )
}
