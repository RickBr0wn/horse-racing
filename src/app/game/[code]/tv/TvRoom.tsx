"use client"

// The TV's live view. It listens to the same Pusher events as the phones and
// lays each phase out for a room: big type, no buttons (the Host runs the
// night from their phone). It never calls a server action.
import { useEffect, useState } from "react"
import { getPusherClient } from "@/lib/pusher-client"
import { finishRaceAction } from "../actions"
import { buildRacePlan, raceDurationMs } from "@/lib/race/race-plan"
import { formatMoney } from "@/lib/format"
import { artUrls } from "@/lib/race/cast"
import { conditionsLine } from "@/lib/race/card"
import type { RacePlanInput } from "@/lib/race/race-plan"
import { BAILOUT_AMOUNT, type Standing } from "@/lib/race/settlement"
import { usePreloadImages } from "@/lib/hooks/usePreloadImages"
import RaceTrack from "../race/components/RaceTrack"
import HorsePortrait from "../race/components/HorsePortrait"
import { WinnerScreen, FinalStandings } from "../race/components/GameEnd"
import type { ResultData } from "../race/components/RaceRoom"
import type { BetSummary, RoomState } from "../race/load"
import ParadeRing from "./ParadeRing"
import SoundToggle from "@/app/components/SoundToggle"
import { usePhaseSounds } from "@/lib/sound/usePhaseSounds"
import { sound } from "@/lib/sound/engine"

type Player = { id: string; name: string; balance: number }
type Phase = "lobby" | "waiting" | "betting-open" | "betting-closed" | "racing" | "results" | "winner" | "standings"

type Props = {
  game: { id: string; code: string; raceCount: number; startingMoney: number; status: string }
  initialPlayers: Player[]
  room: RoomState
  initialStandings: Standing[] | null
  joinUrl: string
  qrSvg: string
}

function initialPhase(status: string, room: RoomState, standings: Standing[] | null): Phase {
  // A finished Game with a last result shows that result: the winner is only
  // revealed when the Host taps reveal, never by a refresh
  if (standings && !room.revealPending) return "standings"
  if (status === "LOBBY") return "lobby"
  switch (room.race?.status) {
    case "BETTING_OPEN": return "betting-open"
    case "BETTING_CLOSED": return "betting-closed"
    case "RACING": return "racing"
    case "COMPLETE": return room.result ? "results" : "waiting"
    default: return "waiting"
  }
}

const ORDINAL = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"]

export default function TvRoom({ game, initialPlayers, room, initialStandings, joinUrl, qrSvg }: Props) {
  const [phase, setPhase] = useState<Phase>(() => initialPhase(game.status, room, initialStandings))
  const [players, setPlayers] = useState(initialPlayers)
  const [race, setRace] = useState(room.race)
  const [bettedIds, setBettedIds] = useState(new Set(room.bettedIds))
  const [betSummaries, setBetSummaries] = useState<BetSummary[] | null>(room.betSummaries)
  const [running, setRunning] = useState(room.runningRace)
  const [result, setResult] = useState<ResultData | null>(room.result)
  const [standings, setStandings] = useState<Standing[] | null>(initialStandings)
  const [lastChange, setLastChange] = useState<Record<string, number>>({})

  usePreloadImages(artUrls(race?.horses.map((h) => h.name) ?? []))
  usePhaseSounds(phase)

  useEffect(() => {
    const pusher = getPusherClient()
    const channel = pusher.subscribe(`game-${game.code}`)
    channel.bind("player-joined", (d: { player: { id: string; name: string } }) =>
      setPlayers((prev) => (prev.some((p) => p.id === d.player.id) ? prev : [...prev, { ...d.player, balance: game.startingMoney }])))
    channel.bind("game-started", () => setPhase("waiting"))
    channel.bind("betting-open", (d: { race: NonNullable<RoomState["race"]> }) => {
      setRace(d.race)
      setBettedIds(new Set())
      setBetSummaries(null)
      setRunning(null)
      setResult(null)
      setPhase("betting-open")
    })
    channel.bind("bet-placed", (d: { gamePlayerId: string }) => {
      setBettedIds((prev) => new Set([...prev, d.gamePlayerId]))
      sound.play("ching")
    })
    channel.bind("bet-cancelled", (d: { gamePlayerId: string }) =>
      setBettedIds((prev) => { const next = new Set(prev); next.delete(d.gamePlayerId); return next }))
    channel.bind("betting-closed", (d: { betSummaries: BetSummary[] }) => {
      setBetSummaries(d.betSummaries)
      setPhase("betting-closed")
    })
    channel.bind("race-started", (d: { plan: RacePlanInput }) => {
      setRunning({ plan: d.plan, elapsedMs: 0 })
      setPhase("racing")
    })
    channel.bind("race-completed", (d: ResultData) => {
      setResult(d)
      setPlayers((prev) => prev.map((p) => ({ ...p, balance: d.updatedBalances[p.id] ?? p.balance })))
      const change: Record<string, number> = {}
      for (const r of d.results) if (!r.passed) change[r.gamePlayerId] = r.winPayout + r.placePayout - r.stake
      for (const id of d.bailedOut) change[id] = (change[id] ?? 0) + BAILOUT_AMOUNT
      setLastChange(change)
      setPhase("results")
    })
    channel.bind("winner-revealed", (d: { standings: Standing[] }) => { setStandings(d.standings); setPhase("winner") })
    channel.bind("final-standings", (d: { standings: Standing[] }) => { setStandings(d.standings); setPhase("standings") })
    return () => {
      channel.unbind_all()
      pusher.unsubscribe(`game-${game.code}`)
    }
  }, [game.code, game.startingMoney])

  // When the Race has run, the TV asks the server to settle it, so results
  // never wait on a phone that went to sleep in someone's pocket
  const raceId = race?.id
  useEffect(() => {
    if (phase !== "racing" || !running || !raceId) return
    const remaining = raceDurationMs(buildRacePlan(running.plan)) - running.elapsedMs
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    let tries = 0
    const attempt = async () => {
      if (stopped) return
      const outcome = await finishRaceAction(raceId).catch(() => "not-yet" as const)
      if (stopped) return
      if (outcome === "not-yet") {
        if (++tries < 120) timer = setTimeout(attempt, 1000) // give up after two minutes
      } else {
        // Settled, by us or another screen. If the result hasn't arrived
        // (a missed Pusher message), reload to pick it up from the server.
        timer = setTimeout(() => window.location.reload(), 5000)
      }
    }
    timer = setTimeout(attempt, Math.max(0, remaining) + 500)
    return () => { stopped = true; clearTimeout(timer) }
  }, [phase, running, raceId])

  const raceLabel = race ? `Race ${race.raceNumber} of ${game.raceCount}` : `${game.raceCount} ${game.raceCount === 1 ? "Race" : "Races"} tonight`
  const leaderboard = [...players].sort((a, b) => b.balance - a.balance)

  return (
    <main className="min-h-screen bg-emerald-950 text-white px-[3vw] py-[3vh] flex flex-col gap-[2vh]">
      <header className="flex items-baseline justify-between">
        <h1 className="font-black tracking-tight text-[clamp(1.5rem,3vw,3.5rem)]">🏇 Race Night</h1>
        <div className="flex items-baseline gap-[1.5vw]">
          <p className="text-emerald-300 text-[clamp(1rem,1.6vw,2rem)]">
            {raceLabel}
            {phase !== "lobby" && <> · join with code <span className="font-mono font-black text-amber-300 tracking-widest">{game.code}</span></>}
          </p>
          <SoundToggle defaultOn big />
        </div>
      </header>

      {phase === "lobby" && <Lobby code={game.code} joinUrl={joinUrl} qrSvg={qrSvg} players={players} />}

      {phase === "waiting" && (
        <Centre>
          <p className="text-[clamp(2rem,5vw,6rem)] font-black">{race ? "Next race coming up" : "Under starter's orders"}</p>
          <p className="text-emerald-300 text-[clamp(1rem,2vw,2.5rem)]">The Host opens betting from their phone.</p>
          <Leaderboard players={leaderboard} startingMoney={game.startingMoney} />
        </Centre>
      )}

      {phase === "betting-open" && race && (
        <div className="grid grid-cols-[1fr_auto] gap-[2vw] items-start">
          <div className="space-y-[1.5vh]">
            {race.conditions && (
              <p className="text-center text-[clamp(1.2rem,2.2vw,2.8rem)]">
                Today: <span className="font-black">{conditionsLine(race.conditions)}</span>
              </p>
            )}
            <ParadeRing horses={race.horses} />
          </div>
          <aside className="w-[22vw] space-y-[1.5vh]">
            <p className="text-amber-300 font-black uppercase tracking-widest text-[clamp(1rem,1.8vw,2.2rem)]">Betting open</p>
            <p className="text-emerald-200 text-[clamp(0.9rem,1.3vw,1.6rem)]">Bet on your phone. Each-way: half to win, half to finish in the top 3.</p>
            <ul className="space-y-[1vh]">
              {players.map((p) => (
                <li key={p.id} className="flex items-center gap-3 text-[clamp(1rem,1.6vw,2rem)]">
                  <span className={bettedIds.has(p.id) ? "text-emerald-400" : "text-white/70"}>{bettedIds.has(p.id) ? "✓" : "…"}</span>
                  <span className={bettedIds.has(p.id) ? "font-bold" : "text-white/60"}>{p.name}</span>
                </li>
              ))}
            </ul>
            <p className="text-white/70 text-[clamp(0.9rem,1.2vw,1.4rem)]">{bettedIds.size} of {players.length} in</p>
          </aside>
        </div>
      )}

      {phase === "betting-closed" && race && betSummaries && (
        <Centre>
          <p className="text-amber-300 font-black uppercase tracking-widest text-[clamp(1.5rem,3vw,4rem)]">Betting closed</p>
          <div className="grid grid-cols-2 gap-x-[4vw] gap-y-[2vh] text-[clamp(1.2rem,2vw,2.6rem)]">
            {betSummaries.map((b) => {
              const horse = race.horses.find((h) => h.id === b.horseId)
              return (
                <div key={b.gamePlayerId} className="flex items-center gap-4">
                  <span className="font-bold">{b.playerName}</span>
                  {b.passed || !horse ? (
                    <span className="text-white/70">is sitting this one out</span>
                  ) : (
                    <>
                      <HorsePortrait name={horse.name} colour={horse.colour} size={56} />
                      <span>{horse.name} <span className="text-amber-300">{horse.odds}</span> <span className="text-emerald-300">{formatMoney(b.stake)}</span></span>
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <p className="text-emerald-300 text-[clamp(1rem,1.6vw,2rem)]">The Host starts the race from their phone.</p>
        </Centre>
      )}

      {phase === "racing" && race && running && (
        <RaceTrack horses={race.horses} planInput={running.plan} elapsedMsAtMount={running.elapsedMs} yourHorseId={null} onComplete={() => {}} />
      )}

      {phase === "results" && result && (
        <div className="grid grid-cols-2 gap-[3vw] items-start">
          <section className="bg-white/10 rounded-3xl p-[2vw] space-y-[1.2vh]">
            <h2 className="text-emerald-300 font-bold text-[clamp(1.2rem,2vw,2.6rem)]">Result</h2>
            {result.finishOrderHorses.map((h) => (
              <div
                key={h.horseId}
                className={`flex items-center gap-4 ${h.position <= 3 ? "" : "text-white/80"}`}
                style={{ fontSize: h.position === 1 ? "clamp(1.4rem, 2.6vw, 3.4rem)" : "clamp(1rem, 1.6vw, 2rem)" }}
              >
                <span className={`w-[3ch] font-black ${h.position <= 3 ? "text-amber-300" : ""}`}>{ORDINAL[h.position]}</span>
                <HorsePortrait name={h.horseName} colour={h.colour} size={h.position === 1 ? 88 : 48} />
                <span className={h.position === 1 ? "font-black" : "font-semibold"}>{h.horseName}</span>
              </div>
            ))}
          </section>
          <section className="space-y-[2vh]">
            <div className="bg-white/10 rounded-3xl p-[2vw] space-y-[1vh]">
              <h2 className="text-emerald-300 font-bold text-[clamp(1.2rem,2vw,2.6rem)]">Who won what</h2>
              {result.results.map((r) => {
                const net = r.passed ? 0 : r.winPayout + r.placePayout - r.stake
                return (
                  <div key={r.gamePlayerId} className="flex items-center justify-between text-[clamp(1rem,1.6vw,2rem)]">
                    <span>{r.playerName}{!r.passed && <span className="text-white/70"> on {r.horseName}</span>}</span>
                    <span className={`font-black tabular-nums ${net > 0 ? "text-emerald-400" : net < 0 ? "text-rose-400" : "text-white/70"}`}>
                      {r.passed ? "passed" : `${net > 0 ? "+" : ""}${formatMoney(net)}`}
                    </span>
                  </div>
                )
              })}
              {result.bailedOut.length > 0 && (
                <p className="text-amber-200 text-[clamp(0.9rem,1.3vw,1.6rem)]">
                  Bailout: {result.bailedOut.map((id) => players.find((p) => p.id === id)?.name).join(", ")} get {formatMoney(BAILOUT_AMOUNT)} to keep going.
                </p>
              )}
            </div>
            <Leaderboard players={leaderboard} startingMoney={game.startingMoney} change={lastChange} />
          </section>
        </div>
      )}

      {phase === "winner" && standings && (
        <div className="text-[1.5em]"><WinnerScreen standings={standings} isHost={false} onShowStandings={() => {}} busy={false} /></div>
      )}
      {phase === "standings" && standings && (
        <div className="max-w-3xl w-full mx-auto text-[1.4em]"><FinalStandings standings={standings} startingMoney={game.startingMoney} currentPlayerId="" /></div>
      )}
    </main>
  )
}

function Centre({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 flex flex-col items-center justify-center gap-[3vh] text-center">{children}</div>
}

function Leaderboard({ players, startingMoney, change }: { players: Player[]; startingMoney: number; change?: Record<string, number> }) {
  return (
    <div className="bg-white/10 rounded-3xl p-[2vw] space-y-[1vh] min-w-[30vw] text-left">
      <h2 className="text-emerald-300 font-bold text-[clamp(1.2rem,2vw,2.6rem)]">🏆 Leaderboard</h2>
      {players.map((p, i) => (
        <div key={p.id} className="flex items-center gap-4 text-[clamp(1rem,1.8vw,2.2rem)]">
          <span className="w-[2ch] text-white/70 font-bold">{i + 1}.</span>
          <span className="flex-1 font-semibold">{p.name}</span>
          {change?.[p.id] ? (
            <span className={`text-[0.7em] tabular-nums ${change[p.id] > 0 ? "text-emerald-400" : "text-rose-400"}`}>
              {change[p.id] > 0 ? "+" : ""}{formatMoney(change[p.id])}
            </span>
          ) : null}
          <span className={`font-black tabular-nums ${p.balance >= startingMoney ? "" : "text-white/70"}`}>{formatMoney(p.balance)}</span>
        </div>
      ))}
    </div>
  )
}

function Lobby({ code, joinUrl, qrSvg, players }: { code: string; joinUrl: string; qrSvg: string; players: Player[] }) {
  return (
    <div className="flex-1 grid grid-cols-[auto_1fr] gap-[5vw] items-center">
      <div className="space-y-[2vh] text-center">
        <div className="bg-white rounded-3xl p-[1.5vw] w-[28vw] max-w-[480px] mx-auto [&_svg]:w-full [&_svg]:h-auto" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <p className="text-emerald-300 text-[clamp(1rem,1.5vw,1.8rem)] break-all">{joinUrl.replace(/^https?:\/\//, "")}</p>
      </div>
      <div className="space-y-[3vh]">
        <div>
          <p className="text-emerald-300 uppercase tracking-[0.3em] text-[clamp(1rem,1.6vw,2rem)]">Join tonight&apos;s Game</p>
          <p className="font-mono font-black tracking-[0.2em] text-amber-300 text-[clamp(4rem,10vw,12rem)] leading-none">{code}</p>
        </div>
        <ol className="space-y-[1.2vh] text-[clamp(1.2rem,2vw,2.6rem)] list-decimal pl-[1.2em] marker:text-amber-300 marker:font-black">
          <li>Scan the code with your phone camera, or open Race Night and tap <b>Join a Game</b>.</li>
          <li>Make an account (a name, an email and a password) and enter the code.</li>
          <li>Everyone gets the same pot of pretend pounds. <b>No real money, ever.</b></li>
          <li>Bet each-way: half your Stake on the win, half on a top-3 place.</li>
        </ol>
        <div>
          <p className="text-emerald-300 text-[clamp(1rem,1.6vw,2rem)]">In the Game ({players.length})</p>
          <p className="text-[clamp(1.4rem,2.4vw,3rem)] font-bold">{players.map((p) => p.name).join(" · ") || "Nobody yet"}</p>
        </div>
      </div>
    </div>
  )
}
