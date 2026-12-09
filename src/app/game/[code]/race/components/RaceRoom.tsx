"use client"

import { useEffect, useRef, useState } from "react"
import { getPusherClient } from "@/lib/pusher-client"
import {
  openBettingAction, closeBettingAction, startRaceAction, completeRaceAction, revealWinnerAction, showStandingsAction,
} from "../../actions"
import { formatMoney } from "@/lib/format"
import BettingPanel, { type MyBet } from "./BettingPanel"
import { WinnerScreen, FinalStandings } from "./GameEnd"
import LeaderboardOverlay from "./LeaderboardOverlay"
import PlayerBetStatus from "./PlayerBetStatus"
import RaceTrack from "./RaceTrack"
import ResultsPanel from "./ResultsPanel"
import BettingHistory, { type BetHistoryEntry } from "./BettingHistory"
import type { RacePlanInput } from "@/lib/race/race-plan"
import {
  BAILOUT_AMOUNT, finalStandings, type HorseFinish, type PublicHorse, type ResultSummary, type Standing,
} from "@/lib/race/settlement"
import type { Conditions } from "@/lib/race/stable"
import HorsePortrait from "./HorsePortrait"
import { artUrls } from "@/lib/race/cast"
import { usePreloadImages } from "@/lib/hooks/usePreloadImages"
import { ui } from "@/app/ui"
import SoundToggle from "@/app/components/SoundToggle"
import ConnectTv from "@/app/components/ConnectTv"
import { usePhaseSounds } from "@/lib/sound/usePhaseSounds"

type HorsePublic = PublicHorse
type BetSummary = {
  gamePlayerId: string; playerName: string; horseId: string; horseName: string
  horseOdds: string; stake: number; passed: boolean
}
type RaceData = { id: string; raceNumber: number; status: string; horses: HorsePublic[]; conditions?: Conditions | null }
type Player = { id: string; userId: string; name: string; balance: number }
type RunningRace = { plan: RacePlanInput; elapsedMs: number }
export type ResultData = {
  finishOrderHorses: HorseFinish[]
  results: ResultSummary[]
  updatedBalances: Record<string, number>
  bailedOut: string[] // gamePlayerIds topped up after this Race
  gameComplete?: boolean
}

type Phase = "waiting" | "betting-open" | "betting-closed" | "racing" | "results" | "winner" | "standings"

type Props = {
  game: { id: string; code: string; raceCount: number; hostId: string; startingMoney: number }
  currentPlayer: { id: string; userId: string; name: string; balance: number }
  players: Player[]
  isHost: boolean
  initialRace: RaceData | null
  initialBettedIds: string[]
  initialBetSummaries: BetSummary[] | null
  initialBettingHistory: BetHistoryEntry[]
  initialRunningRace: RunningRace | null
  initialResult: ResultData | null
  // The last Race just finished and the winner may not be revealed yet
  revealPending: boolean
  initialMyBet: MyBet | null
  initialGameComplete: boolean
}

export default function RaceRoom({
  game, currentPlayer, players: initialPlayers, isHost,
  initialRace, initialBettedIds, initialBetSummaries, initialBettingHistory, initialRunningRace, initialResult,
  initialMyBet, initialGameComplete, revealPending,
}: Props) {
  const [phase, setPhase] = useState<Phase>(() => {
    // After the last Race, a refresh shows the last result (where the Host
    // can reveal the winner), so a reload never spoils the reveal
    if (initialGameComplete && !revealPending) return "standings"
    if (!initialRace) return "waiting"
    if (initialRace.status === "BETTING_OPEN") return "betting-open"
    if (initialRace.status === "BETTING_CLOSED") return "betting-closed"
    if (initialRace.status === "RACING") return "racing"
    if (initialRace.status === "COMPLETE" && initialResult) return "results"
    return "waiting"
  })
  const [race, setRace] = useState<RaceData | null>(initialRace)
  // Fetch the Field's art while betting is open, so the race starts with it loaded
  usePreloadImages(artUrls(race?.horses.map((h) => h.name) ?? []))
  usePhaseSounds(phase)
  const [bettedIds, setBettedIds] = useState<Set<string>>(new Set(initialBettedIds))
  const [betSummaries, setBetSummaries] = useState<BetSummary[] | null>(initialBetSummaries)
  const [runningRace, setRunningRace] = useState<RunningRace | null>(initialRunningRace)
  const [resultData, setResultData] = useState<ResultData | null>(initialResult)
  const [players, setPlayers] = useState<Player[]>(initialPlayers)
  const [myBalance, setMyBalance] = useState(currentPlayer.balance)
  const [bettingHistory, setBettingHistory] = useState<BetHistoryEntry[]>(initialBettingHistory)
  const raceRef = useRef(race)
  const [openingBetting, setOpeningBetting] = useState(false)
  const [closingBetting, setClosingBetting] = useState(false)
  const [startingRace, setStartingRace] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [myBet, setMyBet] = useState<MyBet | null>(initialMyBet)
  const [gameComplete, setGameComplete] = useState(initialGameComplete)
  const [standings, setStandings] = useState<Standing[] | null>(() =>
    initialGameComplete ? finalStandings(initialPlayers) : null,
  )
  const [showLeaderboard, setShowLeaderboard] = useState(false)
  const [showConnectTv, setShowConnectTv] = useState(false)
  const [endingBusy, setEndingBusy] = useState(false)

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
      setMyBet(null)
      setPhase("betting-open")
      setOpeningBetting(false)
    })

    channel.bind("bet-placed", (data: { gamePlayerId: string }) => {
      setBettedIds((prev) => new Set([...prev, data.gamePlayerId]))
    })

    channel.bind("bet-cancelled", (data: { gamePlayerId: string }) => {
      setBettedIds((prev) => {
        const next = new Set(prev)
        next.delete(data.gamePlayerId)
        return next
      })
    })

    channel.bind("winner-revealed", (data: { standings: Standing[] }) => {
      setStandings(data.standings)
      setPhase("winner")
      setEndingBusy(false)
    })

    channel.bind("final-standings", (data: { standings: Standing[] }) => {
      setStandings(data.standings)
      setPhase("standings")
      setEndingBusy(false)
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
      if (data.gameComplete) setGameComplete(true)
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
    const err = await openBettingAction(game.id)
    if (err) { setActionError(err); setOpeningBetting(false) }
  }

  async function handleCloseBetting() {
    if (!race) return
    setClosingBetting(true)
    setActionError(null)
    const err = await closeBettingAction(race.id)
    if (err) { setActionError(err); setClosingBetting(false) }
  }

  async function handleStartRace() {
    if (!race) return
    setStartingRace(true)
    setActionError(null)
    const err = await startRaceAction(race.id)
    if (err) { setActionError(err); setStartingRace(false) }
  }

  async function handleRaceComplete() {
    if (!race) return
    // The server settles only once its clock agrees the Race is over. A thrown
    // call (a settlement that rolled back, a dropped connection) is retried too:
    // the Race is still RACING, and some screen has to finish the job.
    for (let tries = 0; tries < 10; tries++) {
      const outcome = await completeRaceAction(race.id).catch(() => "not-yet" as const)
      if (outcome !== "not-yet") return
      await new Promise((r) => setTimeout(r, 1000))
    }
  }

  async function runEnding(action: (gameId: string) => Promise<string | null>) {
    setEndingBusy(true)
    setActionError(null)
    const err = await action(game.id)
    if (err) { setActionError(err); setEndingBusy(false) }
  }

  // Change from the most recent Race, for the Leaderboard
  const lastChange: Record<string, number> = {}
  for (const r of resultData?.results ?? []) {
    if (!r.passed) lastChange[r.gamePlayerId] = r.winPayout + r.placePayout - r.stake
  }
  for (const id of resultData?.bailedOut ?? []) lastChange[id] = (lastChange[id] ?? 0) + BAILOUT_AMOUNT

  const wide = phase === "racing" ? "max-w-6xl" : phase === "results" || phase === "winner" ? "max-w-4xl" : "max-w-md"

  const raceLabel = race
    ? `Race ${race.raceNumber} of ${game.raceCount}`
    : `Race Night (${game.raceCount} races)`

  return (
    <main className="min-h-screen bg-emerald-950 px-4 py-10">
      <div className={`${wide} mx-auto space-y-6`}>
        <div className="flex justify-between items-center gap-3">
          <span className="text-emerald-400 text-sm">{raceLabel}</span>
          <div className="flex items-center gap-3">
            {isHost && (
              <button
                type="button"
                aria-expanded={showConnectTv}
                onClick={() => setShowConnectTv((v) => !v)}
                className="inline-flex items-center min-h-11 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-full px-4"
              >
                📺 TV
              </button>
            )}
            <SoundToggle defaultOn={false} compact />
            <button
              onClick={() => setShowLeaderboard(true)}
              className="min-h-11 text-xs font-semibold text-emerald-950 bg-amber-400 hover:bg-amber-300 rounded-full px-4"
            >
              🏆 Leaderboard
            </button>
            <span className="text-white text-sm font-medium">{currentPlayer.name}</span>
          </div>
        </div>
        {isHost && showConnectTv && <ConnectTv gameId={game.id} gameCode={game.code} />}
        {showLeaderboard && (
          <LeaderboardOverlay
            players={players}
            lastChange={lastChange}
            currentPlayerId={currentPlayer.id}
            onClose={() => setShowLeaderboard(false)}
          />
        )}

        <div className="text-center">
          <p className="text-emerald-400 text-xs uppercase tracking-widest mb-1">Balance</p>
          <p className="text-white text-4xl font-bold">{formatMoney(myBalance)}</p>
        </div>

        {actionError && (
          <p className={`${ui.error} text-center`}>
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
                className={`${ui.primaryButton} text-lg`}
              >
                {openingBetting ? "Opening…" : "Open Betting"}
              </button>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-6xl mb-4">🏇</p>
              <p className="text-emerald-300">Waiting for the Host to open betting…</p>
            </div>
          )
        )}

        {/* BETTING OPEN */}
        {phase === "betting-open" && race && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-white font-bold text-lg">{raceLabel}</h2>
                <p className="text-amber-400 text-xs font-medium uppercase tracking-widest">Betting Open</p>
              </div>
              {isHost && (
                <button
                  onClick={handleCloseBetting}
                  disabled={closingBetting}
                  className="min-h-11 px-4 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-sm rounded-xl transition-colors"
                >
                  {closingBetting ? "Closing…" : "Close Betting"}
                </button>
              )}
            </div>

            <BettingPanel
              raceId={race.id}
              horses={race.horses}
              conditions={race.conditions}
              playerBalance={myBalance}
              myBet={myBet}
              onMyBetChange={setMyBet}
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
              <p className="text-emerald-400 text-xs font-medium uppercase tracking-widest">Betting Closed</p>
            </div>

            <div className="bg-white/10 rounded-2xl p-5 space-y-3">
              <p className="text-emerald-300 text-sm font-medium">The Field</p>
              {betSummaries.map((s) => (
                <div key={s.gamePlayerId} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center text-emerald-950 text-sm font-bold flex-shrink-0">
                    {s.playerName[0].toUpperCase()}
                  </div>
                  <span className="text-white text-sm font-medium flex-1">{s.playerName}</span>
                  {s.passed ? (
                    <span className="text-white/70 text-sm">Passed</span>
                  ) : (
                    <span className="text-right text-sm flex items-center gap-2">
                      <HorsePortrait name={s.horseName} colour={race.horses.find((h) => h.id === s.horseId)?.colour ?? "#64748b"} size={28} />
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
                className={`${ui.primaryButton} text-lg`}
              >
                {startingRace ? "Starting…" : "Start Race 🏇"}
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
              <p className="text-amber-400 text-xs font-medium uppercase tracking-widest">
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
                <p className="text-emerald-300">Race in progress…</p>
              </div>
            )}

            {(() => {
              const myBet = betSummaries?.find((b) => b.gamePlayerId === currentPlayer.id)
              if (!myBet) return null
              const horseColour = race.horses.find((h) => h.id === myBet.horseId)?.colour
              return (
                <div className="bg-white/10 rounded-2xl px-4 py-3 flex items-center gap-3">
                  {myBet.passed ? (
                    <p className="text-white/70 text-sm">You passed this race</p>
                  ) : (
                    <>
                      {horseColour && <HorsePortrait name={myBet.horseName} colour={horseColour} size={36} />}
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
            bailedOut={resultData.bailedOut ?? []}
            players={players}
            currentPlayerId={currentPlayer.id}
            isHost={isHost}
            onOpenNextRace={handleOpenBetting}
            openingNextRace={openingBetting}
            gameComplete={gameComplete}
            onRevealWinner={() => runEnding(revealWinnerAction)}
            revealing={endingBusy}
          />
        )}

        {/* GAME END */}
        {phase === "winner" && standings && (
          <WinnerScreen
            standings={standings}
            isHost={isHost}
            busy={endingBusy}
            onShowStandings={() => runEnding(showStandingsAction)}
          />
        )}
        {phase === "standings" && standings && (
          <FinalStandings standings={standings} startingMoney={game.startingMoney} currentPlayerId={currentPlayer.id} />
        )}

        {phase !== "winner" && <BettingHistory history={bettingHistory} />}
      </div>
    </main>
  )
}
