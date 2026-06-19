"use client"

import { useState } from "react"
import { placeBetAction, passBetAction } from "../../actions"
import { formatMoney } from "@/lib/format"

type HorsePublic = {
  id: string
  name: string
  colour: string
  odds: string
  decimalOdds: number
}

type Props = {
  raceId: string
  horses: HorsePublic[]
  playerBalance: number
  myBet: { horseId: string; horseName: string; stake: number; passed: boolean } | null
  code: string
}

export default function BettingPanel({ raceId, horses, playerBalance, myBet, code }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [stakeInput, setStakeInput] = useState("10")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (myBet) {
    return (
      <div className="bg-white/10 rounded-2xl p-5 text-center space-y-2">
        {myBet.passed ? (
          <>
            <p className="text-2xl">🙅</p>
            <p className="text-white font-semibold">You passed this race</p>
          </>
        ) : (
          <>
            <p className="text-2xl">✅</p>
            <p className="text-white font-semibold">Bet placed</p>
            <p className="text-emerald-300 text-sm">
              {myBet.horseName} — {formatMoney(myBet.stake)} each-way
            </p>
          </>
        )}
        <p className="text-emerald-500 text-xs mt-2">Waiting for all players to bet...</p>
      </div>
    )
  }

  async function handleBet() {
    if (!selectedId) return
    const stake = Math.round(parseFloat(stakeInput) * 100)
    if (isNaN(stake) || stake < 1000) {
      setError("Minimum bet is £10.")
      return
    }
    setSubmitting(true)
    setError(null)
    const err = await placeBetAction(raceId, selectedId, stake, code)
    if (err) {
      setError(err)
      setSubmitting(false)
    }
  }

  async function handlePass() {
    setSubmitting(true)
    setError(null)
    const err = await passBetAction(raceId, code)
    if (err) {
      setError(err)
      setSubmitting(false)
    }
  }

  const stakeNum = parseFloat(stakeInput) || 0
  const stakePence = Math.round(stakeNum * 100)
  const canBet = selectedId !== null && stakePence >= 1000 && stakePence <= playerBalance

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {horses.map((horse) => (
          <button
            key={horse.id}
            onClick={() => setSelectedId(horse.id)}
            disabled={submitting}
            className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
              selectedId === horse.id
                ? "border-amber-400 bg-amber-400/10"
                : "border-white/10 bg-white/5 hover:bg-white/10"
            }`}
          >
            <span
              className="w-4 h-4 rounded-full flex-shrink-0"
              style={{ backgroundColor: horse.colour }}
            />
            <span className="text-white font-medium flex-1">{horse.name}</span>
            <span className="text-amber-400 font-bold text-sm tabular-nums">{horse.odds}</span>
          </button>
        ))}
      </div>

      <div className="bg-white/10 rounded-2xl p-4 space-y-3">
        <div>
          <label className="text-emerald-300 text-xs font-medium block mb-1.5">
            Stake (each-way)
          </label>
          <div className="flex items-center gap-2">
            <span className="text-white font-bold text-lg">£</span>
            <input
              type="number"
              min="10"
              step="1"
              value={stakeInput}
              onChange={(e) => setStakeInput(e.target.value)}
              disabled={submitting}
              className="flex-1 bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white text-lg font-semibold focus:outline-none focus:border-amber-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
          </div>
          <p className="text-emerald-500 text-xs mt-1">
            Balance: {formatMoney(playerBalance)}
          </p>
        </div>

        {error && (
          <p className="text-sm text-red-300 bg-red-900/30 border border-red-700 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            onClick={handleBet}
            disabled={!canBet || submitting}
            className="flex-1 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-950 font-bold rounded-xl transition-colors"
          >
            {submitting ? "Placing..." : "Place Bet"}
          </button>
          <button
            onClick={handlePass}
            disabled={submitting}
            className="px-4 py-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl transition-colors text-sm"
          >
            Pass
          </button>
        </div>
      </div>
    </div>
  )
}
