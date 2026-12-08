"use client"

import { useEffect, useRef, useState } from "react"
import { getPusherClient } from "@/lib/pusher-client"
import { openBettingAction, closeBettingAction, startRaceAction, completeRaceAction } from "../../actions"
import { formatMoney } from "@/lib/format"
import BettingPanel from "./BettingPanel"
import PlayerBetStatus from "./PlayerBetStatus"
import RaceTrack from "./RaceTrack"
import ResultsPanel from "./ResultsPanel"
import BettingHistory, { type BetHistoryEntry } from "./BettingHistory"
import type { RacePlanInput } from "@/lib/race/race-plan"

type HorsePublic = { id: string; name: string; colour: string; odds: string; decimalOdds: number }
type BetSummary = {
  gamePlayerId: string; playerName: string; horseId: string; horseName: string
  horseOdds: string; stake: number; passed: boolean
}
type RaceData = { id: string; raceNumber: number; status: string; horses: HorsePublic[] }
type Player = { id: string; userId: string; name: string; balance: number }
type RunningRace = { plan: RacePlanInput; elapsedMs: number }
type HorseFinish = { position: number; horseId: string; horseName: string; colour: string }
type ResultSummary = {
  gamePlayerId: string; playerName: string; horseId: string; horseName: string
  finishPosition: number; stake: number; winPayout: number; placePayout: number; passed: boolean
}
type ResultData = {
  finishOrderHorses: HorseFinish[]
  results: ResultSummary[]
  updatedBalances: Record<string, number>
}

type Phase = "waiting" | "betting-open" | "betting-closed" | "racing" | "results"

type Props = {
  game: { id: string; code: string; raceCount: number; hostId: string }
  currentPlayer: { id: string; userId: string; name: string; balance: number }
  players: Player[]
  isHost: boolean
  initialRace: RaceData | null
  initialBettedIds: string[]
  initialBetSummaries: BetSummary[] | null
  initialBettingHistory: BetHistoryEntry[]
  initialRunningRace: RunningRace | null
}

export default function RaceRoom({
  game, currentPlayer, players: initialPlayers, isHost,
  initialRace, initialBettedIds, initialBetSummaries, initialBettingHistory, initialRunningRace,
}: Props) {
  const [phase, setPhase] = useState<Phase>(() => {
    if (!initialRace) return "waiting"
    if (initialRace.status === "BETTING_OPEN") return "betting-open"
    if (initialRace.status === "BETTING_CLOSED") return "betting-closed"
    if (initialRace.status === "RACING") return "racing"
    return "waiting"
  })
  const [race, setRace] = useState<RaceData | null>(initialRace)
  const [bettedIds, setBettedIds] = useState<Set<string>>(new Set(initialBettedIds))
  const [betSummaries, setBetSummaries] = useState<BetSummary[] | null>(initialBetSummaries)
  const [runningRace, setRunningRace] = useState<RunningRace | null>(initialRunningRace)
  const [resultData, setResultData] = useState<ResultData | null>(null)
  const [players, setPlayers] = useState<Player[]>(initialPlayers)
  const [myBalance, setMyBalance] = useState(currentPlayer.balance)
  const [bettingHistory, setBettingHistory] = useState<BetHistoryEntry[]>(initialBettingHistory)
  const raceRef = useRef(race)
  const [openingBetting, setOpeningBetting] = useState(false)
  const [closingBetting, setClosingBetting] = useState(false)
  const [startingRace, setStartingRace] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => { raceRef.current = race }, [race])

  useEffect(() => {
    const pusher = getPusherClient()
    const channel = pusher.subscribe(`game-${game.code}`)

    channel.bind("betting-open", (data: { race: RaceData }) => {
      setRace(data.race)
      setBettedIds(new Set())
      setBetSummaries(null)
      setRunningRace(null)
      setResultData(null)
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

    channel.bind("race-started", (data: { plan: RacePlanInput }) => {
      setRunningRace({ plan: data.plan, elapsedMs: 0 })
      setPhase("racing")
      setStartingRace(false)
    })

    channel.bind("race-completed", (data: ResultData) => {
      setResultData(data)
      setPhase("results")
      const newBal = data.updatedBalances[currentPlayer.id]
      if (newBal !== undefined) setMyBalance(newBal)
      setPlayers((prev) =>
        prev.map((p) => ({ ...p, balance: data.updatedBalances[p.id] ?? p.balance }))
      )
      const currentRace = raceRef.current
      const myResult = data.results.find((r) => r.gamePlayerId === currentPlayer.id)
      if (myResult && currentRace) {
        const horse = currentRace.horses.find((h) => h.id === myResult.horseId)
        setBettingHistory((prev) => [...prev, {
          raceNumber: currentRace.raceNumber,
          horseName: myResult.horseName,
          horseColour: horse?.colour ?? "",
          odds: horse?.odds ?? "",
          stake: myResult.stake,
          winPayout: myResult.winPayout,
          placePayout: myResult.placePayout,
          passed: myResult.passed,
        }])
      }
    })

    return () => {
      channel.unbind_all()
      pusher.unsubscribe(`game-${game.code}`)
    }
  }, [game.code, currentPlayer.id])

  async function handleOpenBetting() {
    setOpeningBetting(true)
    setActionError(null)
    const err = await openBettingAction(game.id, game.code)
    if (err) { setActionError(err); setOpeningBetting(false) }
  }

  async function handleCloseBetting() {
    if (!race) return
    setClosingBetting(true)
    setActionError(null)
    const err = await closeBettingAction(race.id, game.code)
    if (err) { setActionError(err); setClosingBetting(false) }
  }

  async function handleStartRace() {
    if (!race) return
    setStartingRace(true)
    setActionError(null)
    const err = await startRaceAction(race.id, game.code)
    if (err) { setActionError(err); setStartingRace(false) }
  }

  async function handleRaceComplete() {
    if (!race) return
    await completeRaceAction(race.id, game.code)
  }

  const raceLabel = race
    ? `Race ${race.raceNumber} of ${game.raceCount}`
    : `Race Night (${game.raceCount} races)`

  return (
    <main className="min-h-screen bg-emerald-950 px-4 py-10">
      <div className={`${phase === "racing" ? "max-w-6xl" : "max-w-md"} mx-auto space-y-6`}>
        <div className="flex justify-between items-center">
          <span className="text-emerald-400 text-sm">{raceLabel}</span>
          <span className="text-white text-sm font-medium">{currentPlayer.name}</span>
        </div>

        <div className="text-center">
          <p className="text-emerald-400 text-xs uppercase tracking-widest mb-1">Balance</p>
          <p className="text-white text-4xl font-bold">{formatMoney(myBalance)}</p>
        </div>

        {actionError && (
          <p className="text-sm text-red-300 bg-red-900/30 border border-red-700 rounded-lg px-4 py-3 text-center">
            {actionError}
          </p>
        )}

        {/* WAITING */}
        {phase === "waiting" && (
          isHost ? (
            <div className="text-center space-y-4">
              <p className="text-emerald-300 text-sm">When everyone is ready, open betting for Race 1.</p>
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
          )
        )}

        {/* BETTING OPEN */}
        {phase === "betting-open" && race && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-white font-bold text-lg">{raceLabel}</h2>
                <p className="text-amber-400 text-xs font-medium uppercase tracking-wide">Betting Open</p>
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
              playerBalance={myBalance}
              hasBet={bettedIds.has(currentPlayer.id)}
              code={game.code}
            />

            <PlayerBetStatus
              players={players.map((p) => ({ id: p.id, name: p.name }))}
              bettedPlayerIds={[...bettedIds]}
            />
          </>
        )}

        {/* BETTING CLOSED */}
        {phase === "betting-closed" && race && betSummaries && (
          <>
            <div>
              <h2 className="text-white font-bold text-lg">{raceLabel}</h2>
              <p className="text-emerald-400 text-xs font-medium uppercase tracking-wide">Betting Closed</p>
            </div>

            <div className="bg-white/10 rounded-2xl p-5 space-y-3">
              <p className="text-emerald-300 text-sm font-medium">The field</p>
              {betSummaries.map((s) => (
                <div key={s.gamePlayerId} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center text-emerald-950 text-sm font-bold flex-shrink-0">
                    {s.playerName[0].toUpperCase()}
                  </div>
                  <span className="text-white text-sm font-medium flex-1">{s.playerName}</span>
                  {s.passed ? (
                    <span className="text-white/40 text-sm">Passed</span>
                  ) : (
                    <span className="text-right text-sm">
                      <span className="text-white font-medium">{s.horseName}</span>
                      <span className="text-emerald-400"> {s.horseOdds}</span>
                      <span className="text-amber-400 font-semibold"> {formatMoney(s.stake)}</span>
                    </span>
                  )}
                </div>
              ))}
            </div>

            {isHost && (
              <button
                onClick={handleStartRace}
                disabled={startingRace}
                className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-950 font-bold rounded-xl transition-colors text-lg"
              >
                {startingRace ? "Starting..." : "Start Race 🏇"}
              </button>
            )}

            {!isHost && (
              <p className="text-center text-emerald-400 text-sm">
                Waiting for the host to start the race...
              </p>
            )}
          </>
        )}

        {/* RACING */}
        {phase === "racing" && race && (
          <>
            <div>
              <h2 className="text-white font-bold text-lg">{raceLabel}</h2>
              <p className="text-amber-400 text-xs font-medium uppercase tracking-wide animate-pulse">
                Racing!
              </p>
            </div>

            {runningRace ? (
              <RaceTrack
                horses={race.horses}
                planInput={runningRace.plan}
                elapsedMsAtMount={runningRace.elapsedMs}
                yourHorseId={(() => {
                  const mine = betSummaries?.find((b) => b.gamePlayerId === currentPlayer.id)
                  return mine && !mine.passed ? mine.horseId : null
                })()}
                onComplete={handleRaceComplete}
              />
            ) : (
              <div className="text-center py-8">
                <p className="text-6xl mb-3 animate-bounce">🏇</p>
                <p className="text-emerald-300">Race in progress...</p>
              </div>
            )}

            {(() => {
              const myBet = betSummaries?.find((b) => b.gamePlayerId === currentPlayer.id)
              if (!myBet) return null
              const horseColour = race.horses.find((h) => h.id === myBet.horseId)?.colour
              return (
                <div className="bg-white/10 rounded-2xl px-4 py-3 flex items-center gap-3">
                  {myBet.passed ? (
                    <p className="text-white/50 text-sm">You passed this race</p>
                  ) : (
                    <>
                      {horseColour && (
                        <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: horseColour }} />
                      )}
                      <span className="text-white text-sm font-medium flex-1">{myBet.horseName}</span>
                      <span className="text-emerald-400 text-sm">{myBet.horseOdds}</span>
                      <span className="text-amber-400 text-sm font-semibold">{formatMoney(myBet.stake)}</span>
                    </>
                  )}
                </div>
              )
            })()}
          </>
        )}

        {/* RESULTS */}
        {phase === "results" && race && resultData && (
          <ResultsPanel
            raceNumber={race.raceNumber}
            raceCount={game.raceCount}
            finishOrderHorses={resultData.finishOrderHorses}
            results={resultData.results}
            updatedBalances={resultData.updatedBalances}
            players={players}
            currentPlayerId={currentPlayer.id}
            isHost={isHost}
            onOpenNextRace={handleOpenBetting}
            openingNextRace={openingBetting}
          />
        )}
        <BettingHistory history={bettingHistory} />
      </div>
    </main>
  )
}
