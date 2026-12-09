"use client"

import { useId, useState } from "react"
import { placeBetAction, passBetAction, changeBetAction, cancelBetAction } from "../../actions"
import { formatMoney } from "@/lib/format"
import { MIN_STAKE, type PublicHorse } from "@/lib/race/settlement"
import { STYLE_ICON, conditionsLine, describeHorse, type Fit } from "@/lib/race/card"
import type { Conditions } from "@/lib/race/stable"
import HorsePortrait from "./HorsePortrait"
import HorseCardSheet from "./HorseCard"
import Odds from "./Odds"

const FIT_CLASS: Record<Fit, string> = { suits: "text-emerald-300", neutral: "text-white/75", against: "text-rose-300" }

export type MyBet = { horseId: string; stake: number; passed: boolean }

type Props = {
  raceId: string
  horses: PublicHorse[]
  conditions?: Conditions | null
  playerBalance: number
  myBet: MyBet | null
  onMyBetChange: (bet: MyBet | null) => void
}

export default function BettingPanel({ raceId, horses, conditions, playerBalance, myBet, onMyBetChange }: Props) {
  const [editing, setEditing] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [stakeInput, setStakeInput] = useState("10")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cardIndex, setCardIndex] = useState<number | null>(null) // which horse's card is open
  const stakeId = useId()

  async function run(action: () => Promise<string | null>, onSuccess: () => void) {
    setSubmitting(true)
    setError(null)
    const err = await action()
    setSubmitting(false)
    if (err) setError(err)
    else onSuccess()
  }

  function startChange() {
    setSelectedId(myBet && !myBet.passed ? myBet.horseId : null)
    setStakeInput(myBet && !myBet.passed ? String(myBet.stake / 100) : "10")
    setError(null)
    setEditing(true)
  }

  // Already acted: show the Bet with Change and Cancel
  if (myBet && !editing) {
    const horse = horses.find((h) => h.id === myBet.horseId)
    return (
      <div className="bg-white/10 rounded-2xl p-5 text-center space-y-3">
        <p className="text-3xl">{myBet.passed ? "🙈" : "✅"}</p>
        {myBet.passed ? (
          <p className="text-white font-semibold">You&apos;re sitting this one out</p>
        ) : (
          <>
          {horse && (
            <span className="flex justify-center">
              <HorsePortrait name={horse.name} colour={horse.colour} size={72} />
            </span>
          )}
          <p className="text-white font-semibold">
            {formatMoney(myBet.stake)} each-way on{" "}
            <span>{horse?.name}</span>{" "}
            {horse && <Odds value={horse.odds} className="text-amber-400" />}
          </p>
          </>
        )}
        <p className="text-emerald-400 text-xs">Waiting for all players... You can change your mind until betting closes.</p>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <div className="flex gap-2 justify-center">
          <button
            onClick={startChange}
            disabled={submitting}
            className="min-h-11 px-5 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-sm rounded-xl transition-colors"
          >
            {myBet.passed ? "Place a Bet instead" : "Change"}
          </button>
          <button
            onClick={() => run(() => cancelBetAction(raceId), () => onMyBetChange(null))}
            disabled={submitting}
            className="min-h-11 px-5 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-sm rounded-xl transition-colors"
          >
            {submitting ? "..." : myBet.passed ? "Undo Pass" : "Cancel Bet"}
          </button>
        </div>
      </div>
    )
  }

  const stakePence = Math.round(parseFloat(stakeInput) * 100) || 0
  const canBet = selectedId !== null && stakePence >= MIN_STAKE && stakePence <= playerBalance

  function handleBet() {
    if (!selectedId || !canBet) return
    const horseId = selectedId
    run(
      () => (myBet ? changeBetAction(raceId, horseId, stakePence) : placeBetAction(raceId, horseId, stakePence)),
      () => { onMyBetChange({ horseId, stake: stakePence, passed: false }); setEditing(false) },
    )
  }

  return (
    <div className="space-y-4">
      {conditions && (
        <p className="text-center text-sm text-emerald-200">
          Today: <span className="font-semibold text-white">{conditionsLine(conditions)}</span>
        </p>
      )}
      <div className="space-y-2">
        {horses.map((horse, index) => {
          const card = describeHorse(horse, conditions)
          return (
          <div
            key={horse.id}
            className={`flex items-stretch rounded-xl border transition-all ${
              selectedId === horse.id
                ? "border-amber-400 bg-amber-400/10"
                : "border-white/10 bg-white/5 hover:bg-white/10"
            }`}
          >
          <button
            onClick={() => setSelectedId(horse.id)}
            disabled={submitting}
            aria-pressed={selectedId === horse.id}
            className="flex-1 min-w-0 flex items-center gap-3 p-3 pr-2 text-left"
          >
            <HorsePortrait name={horse.name} colour={horse.colour} size={48} />
            <span className="flex-1 min-w-0">
              <span className="text-white font-medium block">{horse.name}</span>
              {card && (
                <>
                  <span className="block text-xs leading-snug mt-0.5 text-white/70">
                    <span aria-hidden>{STYLE_ICON[horse.runningStyle!]}</span> {card.style} · <span className={FIT_CLASS[card.distanceFit]}>{card.stamina}</span>
                  </span>
                  <span className="block text-xs leading-snug text-white/70">
                    <span className={FIT_CLASS[card.goingFit]}>{card.likes}</span> ·{" "}
                    {card.form === "First run" ? card.form : <>Form <span className="text-white/80 tabular-nums">{card.form}</span></>}
                  </span>
                </>
              )}
            </span>
            <Odds value={horse.odds} className="text-amber-400 font-bold text-sm tabular-nums" />
          </button>
          <button
            type="button"
            onClick={() => setCardIndex(index)}
            aria-label={`${horse.name}'s card`}
            className="w-11 shrink-0 grid place-items-center text-white/70 hover:text-white border-l border-white/10 rounded-r-xl"
          >
            <span aria-hidden className="text-lg">🃏</span>
          </button>
          </div>
          )
        })}
      </div>
      {cardIndex !== null && horses[cardIndex] && (
        <HorseCardSheet
          horse={horses[cardIndex]}
          number={cardIndex + 1}
          conditions={conditions}
          onClose={() => setCardIndex(null)}
          onBack={() => { setSelectedId(horses[cardIndex].id); setCardIndex(null) }}
        />
      )}
      <p className="text-xs text-white/70 text-center">Tap 🃏 for a horse&apos;s card.</p>
      {conditions && (
        <p className="text-xs text-white/70 text-center">
          <span className="text-emerald-300">Green</span> suits today,{" "}<span className="text-rose-300">red</span>{" "}doesn&apos;t.
        </p>
      )}

      <div className="bg-white/10 rounded-2xl p-4 space-y-3">
        <div>
          <label htmlFor={stakeId} className="text-emerald-300 text-xs font-medium block mb-1.5">Stake (each-way)</label>
          <div className="flex items-center gap-2">
            <span className="text-white font-bold text-lg">£</span>
            <input
              id={stakeId}
              type="number"
              inputMode="numeric"
              min="10"
              step="1"
              value={stakeInput}
              onChange={(e) => setStakeInput(e.target.value)}
              disabled={submitting}
              className="flex-1 min-h-11 bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white text-lg font-semibold focus:border-amber-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
          </div>
          <p className="text-emerald-400 text-xs mt-1">Balance: {formatMoney(playerBalance)}</p>
        </div>

        {error && (
          <p className="text-sm text-red-300 bg-red-900/30 border border-red-700 rounded-lg px-3 py-2">{error}</p>
        )}

        <div className="flex gap-2">
          <button
            onClick={handleBet}
            disabled={!canBet || submitting}
            className="flex-1 min-h-11 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-950 font-bold rounded-xl transition-colors"
          >
            {submitting ? "Saving..." : myBet ? "Save changes" : "Place Bet"}
          </button>
          {myBet ? (
            <button
              onClick={() => { setEditing(false); setError(null) }}
              disabled={submitting}
              className="min-h-11 px-4 py-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white rounded-xl transition-colors text-sm"
            >
              Back
            </button>
          ) : (
            <button
              onClick={() => run(() => passBetAction(raceId), () => onMyBetChange({ horseId: "", stake: 0, passed: true }))}
              disabled={submitting}
              className="min-h-11 px-4 py-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white rounded-xl transition-colors text-sm"
            >
              Pass
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
