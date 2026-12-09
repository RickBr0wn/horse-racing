// Settling Bets after a Race. Pure functions, all money in pence.
import type { Horse, RaceSimulation } from "./types"

export const MIN_STAKE = 1000 // £10
export const BAILOUT_AMOUNT = 5000 // £50

// What a Player may see about a horse before the race is run. An explicit
// allow-list, so finishPosition can never leak while the Betting Window is open.
export type PublicHorse = Pick<
  Horse,
  "id" | "name" | "colour" | "odds" | "decimalOdds" | "runningStyle" | "stamina" | "preferredGoing" | "form"
>
export function toPublicHorse(h: Horse): PublicHorse {
  const { id, name, colour, odds, decimalOdds, runningStyle, stamina, preferredGoing, form } = h
  return { id, name, colour, odds, decimalOdds, runningStyle, stamina, preferredGoing, form }
}

// Each-way: half the Stake on Win, half on Place. Place pays 1/4 of the win
// odds for the top 3 of an 8-runner Field.
export function settleEachWay(stake: number, decimalOdds: number, position: number) {
  const half = Math.floor(stake / 2)
  const placeDecimal = (decimalOdds - 1) / 4 + 1
  const winPayout = position === 1 ? Math.round(half * decimalOdds) : 0
  const placePayout = position >= 1 && position <= 3 ? Math.round(half * placeDecimal) : 0
  return { winPayout, placePayout }
}

// A Player who can no longer afford the minimum Stake gets a Bailout, so
// nobody sits out the rest of the night.
export function needsBailout(balance: number, bailoutEnabled: boolean) {
  return bailoutEnabled && balance < MIN_STAKE
}

export type SettledBet = {
  gamePlayerId: string
  playerName: string
  horseId: string
  stake: number
  passed: boolean
  winPayout: number
  placePayout: number
}

export type ResultSummary = {
  gamePlayerId: string
  playerName: string
  horseId: string
  horseName: string
  finishPosition: number
  stake: number
  winPayout: number
  placePayout: number
  passed: boolean
}

export type HorseFinish = { position: number; horseId: string; horseName: string; colour: string }

// The shape sent with race-completed, and rebuilt when the page is refreshed.
export function summariseRace(simulation: RaceSimulation, bets: SettledBet[]) {
  const horseById = Object.fromEntries(simulation.horses.map((h) => [h.id, h]))
  const finishOrderHorses: HorseFinish[] = simulation.finishOrder.map((horseId, i) => ({
    position: i + 1,
    horseId,
    horseName: horseById[horseId]?.name ?? "",
    colour: horseById[horseId]?.colour ?? "",
  }))
  const results: ResultSummary[] = bets.map((bet) => ({
    gamePlayerId: bet.gamePlayerId,
    playerName: bet.playerName,
    horseId: bet.passed ? "" : bet.horseId,
    horseName: bet.passed ? "" : horseById[bet.horseId]?.name ?? "",
    finishPosition: bet.passed ? 0 : simulation.finishOrder.indexOf(bet.horseId) + 1,
    stake: bet.passed ? 0 : bet.stake,
    winPayout: bet.winPayout,
    placePayout: bet.placePayout,
    passed: bet.passed,
  }))
  return { finishOrderHorses, results }
}

export type Standing = { id: string; name: string; balance: number; rank: number; winner: boolean }

// Players ranked by Balance. Equal Balances share a rank; everyone on the top
// Balance is a winner (ties happen).
export function finalStandings(players: { id: string; name: string; balance: number }[]): Standing[] {
  const sorted = [...players].sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name))
  const top = sorted[0]?.balance
  return sorted.map((p) => ({
    ...p,
    rank: sorted.findIndex((q) => q.balance === p.balance) + 1,
    winner: p.balance === top,
  }))
}
